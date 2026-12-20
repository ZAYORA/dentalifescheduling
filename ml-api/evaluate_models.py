"""Evaluasi ulang model Gen AI Dentalife pada data uji (split == "test").

Jalankan dari folder ml-api (virtualenv dari requirements.txt, scikit-learn==1.6.1):
    python eval/evaluate_models.py

Skrip ini membaca ../data-science/data/pesan_pasien_dummy.csv, memakai pembagian
train/validasi/test yang sama dengan pelatihan, dan mencetak:
  1. Perbandingan intent: TF-IDF + Logistic Regression vs TF-IDF + Linear SVM (metrik sama).
  2. Evaluasi ekstraksi entitas: CRF saja (F1 span) dan alur serving penuh extract() (akurasi per field).
Hasil juga disimpan ke eval/hasil_evaluasi.json.
"""
import json
import re
import sys
from pathlib import Path

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import entity_extractor as ee  # noqa: E402
from app.ml.intent import preprocess_text  # noqa: E402

DATA = ROOT.parent / "data-science" / "data" / "pesan_pasien_dummy.csv"
MODELS = ROOT / "models"
df = pd.read_csv(DATA)
train, val, test = (df[df.split == s] for s in ("train", "validasi", "test"))

# ---------- 1. Intent ----------
artifact = joblib.load(MODELS / "dentalife_intent_model.joblib")
kamus = artifact["kamus_normalisasi"]
prep = lambda s: [preprocess_text(t, kamus) for t in s.teks]  # noqa: E731
Xtr, Xva, Xte = prep(train), prep(val), prep(test)

def make(clf):
    return Pipeline([("tfidf", TfidfVectorizer(sublinear_tf=True)), ("clf", clf)])

candidates = {
    "TF-IDF + Logistic Regression": make(LogisticRegression(max_iter=1000, random_state=42)),
    "TF-IDF + Linear SVM": make(LinearSVC(C=0.5, random_state=42)),
}
intent = {}
for name, pipe in candidates.items():
    pipe.fit(Xtr, train.intent)
    row = {}
    for split, X, y in (("validasi", Xva, val.intent), ("test", Xte, test.intent)):
        p = pipe.predict(X)
        row[split] = {"macro_f1": round(f1_score(y, p, average="macro"), 4),
                      "accuracy": round(accuracy_score(y, p), 4)}
    intent[name] = row
shipped = artifact["pipeline"].predict(Xte)
intent["model terkirim (joblib) - uji"] = {"macro_f1": round(f1_score(test.intent, shipped, average="macro"), 4),
                                           "accuracy": round(accuracy_score(test.intent, shipped), 4)}

# ---------- 2. Entitas ----------
FIELDS = {"PATIENT_NAME": "nama_pasien", "DATE": "tanggal_ekspresi", "OLD_DATE": "tanggal_lama_ekspresi",
          "TIME": "jam_ekspresi", "PURPOSE": "keperluan_ekspresi", "DOCTOR": "dokter_ekspresi"}
norm = lambda s: re.sub(r"\s+", " ", str(s).lower()).strip(" .,")  # noqa: E731
ext = ee.DentalifeExtractor(str(MODELS), intent_path=str(MODELS / "dentalife_intent_model.joblib"))

def gold(row):
    return {(lab, norm(row[col])) for lab, col in FIELDS.items() if pd.notna(row[col])}

def crf_only(text):
    tokens = ee.tokenize(text)
    return ee.bio_to_spans(tokens, ext.model.predict([ee.crf_features(tokens, text)])[0]) if tokens else []

def score(predict):
    tp = fp = fn = 0
    per = {l: [0, 0, 0] for l in FIELDS}
    for _, r in test.iterrows():
        g = gold(r)
        p = {(lab, norm(r.teks[s:e])) for s, e, lab in predict(r.teks)}
        for lab in FIELDS:
            gl, pl = {x for x in g if x[0] == lab}, {x for x in p if x[0] == lab}
            per[lab][0] += len(gl & pl); per[lab][1] += len(pl - gl); per[lab][2] += len(gl - pl)
    out = {}
    for lab, (a, b, c) in per.items():
        pr, rc = a / (a + b) if a + b else 0, a / (a + c) if a + c else 0
        out[lab] = round(2 * pr * rc / (pr + rc), 4) if pr + rc else 0.0
        tp, fp, fn = tp + a, fp + b, fn + c
    pr, rc = tp / (tp + fp), tp / (tp + fn)
    out["micro_f1"] = round(2 * pr * rc / (pr + rc), 4)
    return out

# Evaluasi alur serving penuh (extract()): kecocokan per field pada tingkat pesan.
# Field dianggap benar jika nilai terekstrak sama dengan label emas (termasuk sama-sama kosong).
def field_accuracy():
    cols = {"nama_pasien": "nama_pasien", "tanggal": "tanggal_ekspresi", "tanggal_lama": "tanggal_lama_ekspresi",
            "jam": "jam_ekspresi", "keperluan": "keperluan_ekspresi"}
    ok = {k: 0 for k in [*cols, "dokter"]}
    for _, r in test.iterrows():
        e = ext.extract(r.teks)["entities"]
        for f, c in cols.items():
            g = norm(r[c]) if pd.notna(r[c]) else None
            p = norm(e[f]) if e[f] else None
            if f == "jam":  # abaikan kata penunjuk ("jam", "pukul", "sekitar") yang dibuang pembersih nilai
                strip = lambda x: re.sub(r"^(?:(?:jam|pukul|sekitar|sktr)\s+)+", "", x) if x else x  # noqa: E731
                g, p = strip(g), strip(p)
            ok[f] += int(g == p)
        gd = re.sub(r"\D", "", str(r.id_dokter)) if pd.notna(r.id_dokter) else None
        pd_ = re.sub(r"\D", "", e["dokter"]) if e["dokter"] else None
        ok["dokter"] += int((gd or None) == (pd_ or None))
    return {f: round(v / len(test), 4) for f, v in ok.items()}

entity = {
    "CRF saja (kecocokan span persis, F1)": score(crf_only),
    "Alur serving penuh extract() (akurasi per field, tingkat pesan)": field_accuracy(),
}

result = {"jumlah_data_uji": len(test), "intent": intent, "entitas": entity}
(ROOT / "eval" / "hasil_evaluasi.json").write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
print(json.dumps(result, indent=2, ensure_ascii=False))
