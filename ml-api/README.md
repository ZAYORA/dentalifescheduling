# Dentalife ML API

Layanan FastAPI di balik website **Dentalife Scheduling** untuk membantu admin Klinik Gigi Dentalife mengelola janji pasien dari teks pesan. Layanan ini menangani klasifikasi intent pesan, ekstraksi entitas janji, estimasi risiko pembatalan, dan pembuatan draf pesan konfirmasi.

Tidak ada koneksi ke WhatsApp/Meta dan tidak ada pengiriman pesan otomatis. Admin meninjau saran ekstraksi, menyalin draf konfirmasi dari website, lalu mengirimkannya sendiri melalui WhatsApp[cite: 30].

---

## Permasalahan yang Diselesaikan Model

Sebelumnya, admin Klinik Gigi Dentalife mencatat janji pasien secara manual dari chat WhatsApp ke kalender terpisah[cite: 16, 17]. Pendekatan ini rawan keterlambatan pembaruan jadwal dan kesalahan input. Layanan `ml-api` menyelesaikan tiga permasalahan utama:

1. **Klasifikasi Intent Pesan (`dentalife_intent_model.joblib`):** membedakan maksud pesan pasien ke dalam 6 kategori (`buat_janji`, `ubah_jadwal`, `batal_janji`, `tanya_ketersediaan`, `tanya_info`, dan `lainnya`) untuk menentukan apakah pesan perlu diarahkan ke pengisian formulir janji[cite: 30].
2. **Ekstraksi Entitas Janji (`crf_model.joblib` + post-processing):** mengambil informasi terstruktur dari teks bebas (`PATIENT_NAME`, `DATE`, `OLD_DATE`, `TIME`, `PURPOSE`, dan `DOCTOR`) beserta normalisasi tanggal/jam dan peringatan jika ada data yang masih kurang atau ambigu[cite: 30].
3. **Estimasi Risiko Pembatalan (`model_prediksi_batal.joblib`) & Draf Konfirmasi (Gemini API):** memberi skor risiko pembatalan sebagai prioritas konfirmasi ulang, serta menyusun draf pesan konfirmasi dengan cadangan templat lokal apabila layanan Gemini gagal atau kuota habis[cite: 30].

---

## Struktur Folder dan Kegunaan File

### Root `ml-api/`

| File/folder | Kegunaan |
|---|---|
| `app/` | Kode aplikasi FastAPI dan modul pemrosesan. |
| `models/` | Artefak model terlatih, konfigurasi ekstraktor, dan prompt pack yang dibaca saat startup. Jangan mengganti artefak tanpa memeriksa kompatibilitas versi. |
| `tests/` | Tes endpoint ML API dan perilaku generator. Tes alur website orchestrator berada di `../orchestrator/test_website_flow.py`. |
| `Dockerfile` | Membuat image layanan ML API berbasis Python dengan dependensi dari `requirements.txt`, menyalin `app/` dan `models/`, lalu menjalankan Uvicorn. |
| `requirements.txt` | Daftar dependensi Python layanan (`fastapi`, `pydantic`, `scikit-learn==1.6.1`, `sklearn-crfsuite`, `google-genai`, dll.). |
| `README_GEN_AI.md` | Catatan khusus mengenai generator Gemini dan artefak `gen_ai_prompt_pack.joblib`. |
| `build_gen_ai_prompt_pack.py` | Membuat ulang `models/gen_ai_prompt_pack.joblib` dari prompt/config di dalam skrip (tidak melatih atau menyimpan bobot LLM). |
| `cek_model.py` | Skrip diagnostik untuk memuat artefak intent dan risiko serta menampilkan metadata/contoh prediksi. |
| `cek_versi.py` | Skrip pemeriksaan versi `scikit-learn` yang tersimpan di artefak `.joblib`. |
| `.env.example` | Contoh konfigurasi environment (`GEMINI_API_KEY`, `GEMINI_MODEL`, `KLINIK_NAMA`, `LLM_TIMEOUT_MS`, `CORS_ORIGINS`). Salin menjadi `.env` lokal; jangan commit rahasia. |
| `.gitignore` / `.dockerignore` | Mengecualikan environment virtual, cache, file `.env`, dan metadata lokal dari Git/Docker. |

### `app/`

| File/folder | Kegunaan |
|---|---|
| `main.py` | Titik masuk FastAPI. Memuat model saat startup (`lifespan`), mengatur CORS, error handler, health check, dan seluruh endpoint ML API. |
| `schemas.py` | Kontrak request/response dan validasi field dengan Pydantic (batas panjang pesan, format tanggal/jam, kategori risiko). |
| `config.py` | Membaca environment (`GEMINI_API_KEY`, `GEMINI_MODEL`, `KLINIK_NAMA`, `LLM_TIMEOUT_MS`, `CORS_ORIGINS`). |
| `errors.py` | Mengubah input tidak valid menjadi respons HTTP 422 berbahasa Indonesia dan menangani error tak terduga (HTTP 500) tanpa membocorkan detail internal. |
| `entity_extractor.py` | Ekstraksi entitas dengan model CRF + aturan pola + post-processing/normalisasi tanggal-jam, deteksi `missing_fields`, dan daftar peringatan. |
| `ml/intent.py` | Memuat model intent, menjalankan preprocessing yang sama dengan saat pelatihan (`preprocess_text`), lalu mengembalikan label intent dan confidence. |
| `ml/cancel_risk.py` | Memuat model risiko pembatalan dan memetakan probabilitas ke kategori `Tinggi` / `Sedang` / `Rendah` sesuai ambang pada metadata. |
| `ml/ml_client.py` | Modul klien HTTP untuk memanggil ML API. *(Catatan: orchestrator menggunakan implementasinya sendiri di `../orchestrator/ml_client.py`; pastikan kontrak diselaraskan bila ada perubahan).* |
| `gen/generator.py` | Membuat draf konfirmasi melalui Gemini dan otomatis beralih ke templat lokal jika API gagal, timeout, kuota habis, atau belum dikonfigurasi. |
| `gen/prompts.py` | Memuat `gen_ai_prompt_pack.joblib`, menyediakan prompt fallback, dan menyusun user prompt dari data janji. |
| `test_penanganan_error.py` | Tes fallback generator, validasi input, risiko pembatalan, dan format respons error. |

### `models/`

| File | Kegunaan |
|---|---|
| `dentalife_intent_model.joblib` | Pipeline klasifikasi intent (`TF-IDF + Linear SVM`), kamus normalisasi, label, dan metadata (`buat_janji`, `ubah_jadwal`, `batal_janji`, `tanya_ketersediaan`, `tanya_info`, `lainnya`). |
| `model_prediksi_batal.joblib` | Model prediksi probabilitas pembatalan janji (`Logistic Regression - fitur B`). |
| `model_prediksi_batal_info.json` | Metadata model risiko: fitur (`pasien_baru`, `lead_time_hari`), ambang kategori (`Tinggi: 0.173`, `Sedang: 0.0998`), metrik evaluasi, dan catatan data dummy. |
| `crf_model.joblib` | Model CRF untuk ekstraksi 6 entitas booking. |
| `config.json` | Konfigurasi backend ekstraksi, daftar dokter (`doctors`), dan pemetaan istilah keperluan ke nama kanonik (`purpose_map`). |
| `gen_ai_prompt_pack.joblib` | Paket prompt sistem dan parameter generasi untuk Gemini (bukan bobot LLM). |

---

## Sumber Data, Library, dan API

### Sumber Data
Seluruh dataset yang digunakan bersifat **dummy/sintetis** buatan tim (bukan data operasional nyata Klinik Dentalife)[cite: 30]:
* `../data-science/data/pesan_pasien_dummy.csv` — **600 pesan pasien sintetis** untuk pelatihan dan evaluasi model klasifikasi intent (`416 latih`, `92 validasi`, `92 uji`)[cite: 22, 30].
* `../data-science/data/janji_dummy.csv` & `../data-science/dashboard/janji_bersih.csv` — **1.002 janji dummy** (periode 1 Sep – 19 Des 2026); **920 janji bersih** tanpa bentrok sengaja (116 batal) digunakan pada model risiko pembatalan[cite: 23, 30].

### Library & API Eksternal
* **Web & Validasi:** FastAPI, Uvicorn, Pydantic, python-dotenv, httpx, requests[cite: 30].
* **Machine Learning & NLP:** `scikit-learn==1.6.1`, `sklearn-crfsuite==0.5.0`, `joblib==1.6.0`, `numpy`, `pandas`[cite: 30].
* **AI Generatif:** Google GenAI SDK (`google-genai`) mengakses model proprietary **Gemini** menggunakan `GEMINI_API_KEY` di sisi server[cite: 30].

---

## Evaluasi dan Perbandingan Model

### 1. Klasifikasi Intent (`pesan_pasien_dummy.csv`, 6 kelas)
Data dibagi menjadi **416 latih, 92 validasi, dan 92 uji** tanpa kebocoran data (*data leakage*). Kedua model menggunakan vektorisasi **TF-IDF** dan preprocessing yang sama (`app/ml/intent.py`)[cite: 22, 30].

### Pemeriksaan Keseimbangan Kelas (`pesan_pasien_dummy.csv`)

Distribusi kelas pada 600 pesan pasien sintetis (dibagi `416 train`, `92 validasi`, `92 test`) bersifat **tidak seimbang ringan hingga sedang** dengan rasio kelas terbanyak dibanding kelas tersedikit **3 : 1** (`180` vs `60`):

| Intent | Train | Validasi | Test | Total | Persentase |
|---|---:|---:|---:|---:|---:|
| `buat_janji` | 125 | 28 | 27 | 180 | 30,0% |
| `tanya_ketersediaan` | 75 | 16 | 17 | 108 | 18,0% |
| `tanya_info` | 62 | 14 | 14 | 90 | 15,0% |
| `ubah_jadwal` | 62 | 14 | 14 | 90 | 15,0% |
| `batal_janji` | 50 | 11 | 11 | 72 | 12,0% |
| `lainnya` | 42 | 9 | 9 | 60 | 10,0% |
| **Total** | **416** | **92** | **92** | **600** | **100,0%** |

**Penanganan:**
* Proporsi tiap kelas dipertahankan konsisten di ketiga split (`train`, `validasi`, `test`) agar kelas minoritas (`lainnya` dan `batal_janji`) tetap terwakili pada evaluasi.
* Evaluasi model menggunakan **Macro F1-Score** (bukan hanya *accuracy*), karena Macro F1 memberi bobot yang sama untuk setiap kelas sehingga performa kelas minoritas ikut terukur dengan adil.
* Pada model akhir **TF-IDF + Linear SVM**, seluruh 6 kelas pada data uji sintetis mencapai **Macro F1-Score 1,00**.

| Model | Fitur | Macro F1-Score (Data Uji) | Status |
|---|---|---|---|
| TF-IDF + Logistic Regression | Teks pesan setelah normalisasi | *[Isi angka Macro F1 dari notebook]* | Pembanding |
| **TF-IDF + Linear SVM** | Teks pesan setelah normalisasi | **1,00** | **Dipilih**[cite: 22] |

* **Alasan pemilihan:** TF-IDF + Linear SVM dipilih sebagai model akhir karena menghasilkan performa Macro F1 tertinggi/konsisten pada 6 kelas intent dan ringan dijalankan di FastAPI (`dentalife_intent_model.joblib`)[cite: 22, 30].
* **Keterbatasan:** skor `1,00` diperoleh pada **92 data uji sintetis**, sehingga belum menggambarkan variasi bahasa, typo, dan kalimat majemuk pada chat pasien nyata Klinik Dentalife[cite: 22].

### Teknik Peningkatan Kinerja Model (Augmentasi Data)

Pada ekstraksi entitas booking (`crf_model.joblib`), tim menerapkan **augmentasi data** pada konfigurasi model akhir **`C. CRF + augmentasi`** untuk memperkaya variasi pola kalimat, nama, tanggal, jam, keperluan, dan dokter dibandingkan data latih awal.

| Konfigurasi Model | Keterangan | F1-Score (Data Uji) | Pengaruh |
|---|---|---|---|
| CRF (tanpa augmentasi) | Data latih dasar | *[Isi angka F1 dari notebook]* | Baseline ekstraksi entitas |
| **C. CRF + augmentasi** | Data latih + augmentasi pola | *[Isi angka F1 dari notebook]* | *[Contoh: Meningkat +X,XX pada entitas langka/variasi kalimat]* |

*(Selain augmentasi, pada tahap serving di `app/entity_extractor.py` ditambahkan lapisan rule-based, normalisasi tanggal/jam, serta peringatan `missing_fields` untuk menangani input ambigu.)*

### 2. Ekstraksi Entitas Booking
Model akhir menggunakan backend **`C. CRF + augmentasi`** (`crf_model.joblib`) dengan **6 label** (`PATIENT_NAME`, `DATE`, `OLD_DATE`, `TIME`, `PURPOSE`, `DOCTOR`), dilengkapi lapisan *rule-based*, normalisasi tanggal/jam, dan daftar peringatan di `app/entity_extractor.py`[cite: 30].

### 3. Model Risiko Pembatalan (`janji_bersih.csv`, 920 janji, 116 batal)
Evaluasi pada data uji periode `>= 2026-11-14` menggunakan model **Logistic Regression (fitur `pasien_baru` dan `lead_time_hari`)**, dipilih dari 6 konfigurasi termasuk Random Forest[cite: 24, 30]:
* **AUC:** `0.686`[cite: 30]
* **PR-AUC:** `0.367`[cite: 30]
* **Brier Score:** `0.092`[cite: 30]
* **Ambang kategori:** `Tinggi >= 0.173`, `Sedang >= 0.0998`, `Rendah < 0.0998`[cite: 30].

---

## Endpoint ML API

Alamat lokal default: `http://127.0.0.1:8000`. Dokumentasi interaktif (Swagger) tersedia di `/docs`[cite: 30].

| Method & Path | Fungsi | Catatan Kontrak |
|---|---|---|
| `GET /health` | Status service dan status muat model (`intent_model`, `cancel_risk_model`, `entity_extractor`). | `true` berarti komponen berhasil dimuat. |
| `POST /predict-intent` | Klasifikasi intent pesan. | Request: `{"text": "..."}`. Respons: `intent`, `confidence`, `input_bersih`, `model_name`. |
| `POST /predict-cancel-risk` | Estimasi probabilitas pembatalan. | Wajib: `pasien_baru`, `lead_time_hari` (0–365), `jam_mulai` (`HH:MM`), `hari`, `keperluan`. Respons: `skor` (0–1), `kategori`. |
| `POST /generate-confirmation` | Membuat draf konfirmasi untuk ditinjau admin. | Wajib: `nama_pasien`, `tanggal` (ISO), `jam_mulai`, `nama_dokter`, `keperluan`. Respons menyertakan `draft`, `sumber` (`llm`/`template`), `pengiriman: "manual"`, `pesan_dikirim: false`. |
| `POST /api/v1/extract-booking` | Ekstraksi data janji dari teks bebas. | Request: `text` (1–3.000 karakter), `message_datetime` (opsional, ISO 8601). Respons: `intent`, `entities`, `normalisasi`, `form`, `missing_fields`, `isi_form_otomatis`, `status`, `peringatan`. |

Contoh request `POST /api/v1/extract-booking`:

```json
{
  "text": "Nama saya Budi Santoso, saya ingin scaling besok pukul 10 pagi",
  "message_datetime": "2026-12-17T09:00:00+07:00"
}
```

* Input tidak valid mengembalikan **HTTP 422** dengan struktur `error`, `pesan`, dan `detail` berbahasa Indonesia[cite: 30].
* Error internal mengembalikan **HTTP 500** dengan pesan generik[cite: 30].
* Saat Gemini gagal/timeout/kuota habis, `/generate-confirmation` tetap mengembalikan **HTTP 200** dengan `sumber: "template"`, `kode_peringatan`, dan `peringatan`[cite: 30].

---

## Menjalankan Lokal & Pengujian

Dari direktori `ml-api` dengan virtual environment Python aktif:

```powershell
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Menjalankan tes internal ML API:

```powershell
python -m pytest tests/test_api.py app/test_penanganan_error.py -q
```

Konfigurasi deployment cloud (Render) tersedia di **`../render.yaml`**, yang mendefinisikan layanan `dentalife-ml-api` dan `dentalife-orchestrator` beserta environment variable (`GEMINI_API_KEY`, `GEMINI_MODEL`, `KLINIK_NAMA`, `LLM_TIMEOUT_MS`, `ML_API_TIMEOUT`, `CORS_ORIGINS`)[cite: 30]. Pastikan `ML_API_TIMEOUT` di orchestrator lebih besar daripada `LLM_TIMEOUT_MS` di ML API agar fallback templat sempat dikirim[cite: 30].

---

## Setup Lokal (Docker + Auto-Restart)

Bagian ini digunakan untuk menjalankan `ml-api` dan `orchestrator` secara lokal di komputer admin klinik agar fitur AI tetap tersedia tanpa harus melakukan setup ulang setiap hari.

### Prasyarat
- **Docker Desktop** sudah terpasang di Windows.
- Repositori sudah di-clone ke komputer lokal.

### 1. Aktifkan Auto-Start Docker Desktop
1. Buka **Docker Desktop** -> **Settings** -> **General**.
2. Centang **Start Docker Desktop when you sign in to your computer**.
3. Simpan perubahan.

### 2. Siapkan File `.env` (Di Luar Git)
Salin file contoh ke `.env` di masing-masing layanan sebelum menjalankan container:

```powershell
# Di folder ml-api
Copy-Item .env.example .env

# Di folder orchestrator (jika tersedia .env.example)
Copy-Item .env.example .env

# ml-api (port 8000)
cd ml-api
docker build -t genai-ml-api .
docker run -d --name genai-ml-api-1 -p 8000:8000 --restart unless-stopped --env-file .env genai-ml-api

# orchestrator (port 8001)
cd ..\orchestrator
docker build -t genai-orchestrator .
docker run -d --name genai-orchestrator-1 -p 8001:8001 --restart unless-stopped --env-file .env genai-orchestrator

- Cek status layanan (health check):
  - `ml-api`: http://127.0.0.1:8000/health (Swagger: http://127.0.0.1:8000/docs)
  - `orchestrator`: http://127.0.0.1:8001/health (Swagger: http://127.0.0.1:8001/docs)

# jika nantinya sudah bisa di cek status, maka pada bagian frontend .env.local, jangan gunakan ../health atau ../docs, cukup hingga 8000 atau 8001 saja
# Pilih salah satu sesuai target integrasi

VITE_API_BASE_URL=[http://127.0.0.1:8000](http://127.0.0.1:8000)
# VITE_API_BASE_URL=[http://127.0.0.1:8001](http://127.0.0.1:8001)

---

## Panduan Integrasi Frontend (FS)

1. Untuk autofill formulir janji, panggil `POST /api/v1/extract-booking` pada ML API; setelah admin meninjau dan mengoreksi hasil, panggil `POST /api/website/appointments/evaluate` pada orchestrator untuk menyiapkan draf[cite: 30].
2. Perlakukan hasil ekstraksi sebagai **saran**, bukan konfirmasi otomatis; selalu tampilkan `missing_fields` dan `peringatan` (termasuk tanggal/jam ambigu atau dokter di luar daftar)[cite: 30].
3. Sediakan tombol salin draf dan keterangan bahwa pesan dikirim **manual** oleh admin melalui WhatsApp; jangan menampilkan status “terkirim” otomatis[cite: 30].
4. Tangani respons HTTP 422 menggunakan `pesan`/`detail`, dan sediakan opsi coba lagi untuk error 5xx/timeout[cite: 30].
5. Daftarkan origin frontend yang sesuai pada `CORS_ORIGINS` dan jangan menyimpan `GEMINI_API_KEY` di frontend[cite: 30].

---

## Batasan dan Keamanan

* **Data dummy:** seluruh evaluasi model intent, CRF, dan risiko pembatalan menggunakan data sintetis; belum layak dijadikan dasar keputusan operasional otomatis tanpa validasi ulang pada data klinik nyata[cite: 30].
* **Artefak `.joblib`:** menggunakan deserialisasi Python; muat hanya artefak buatan tim yang tepercaya[cite: 30].
* **Kredensial:** `GEMINI_API_KEY` hanya disimpan di environment backend/Render dan tidak boleh di-commit ke Git atau dikirim ke browser[cite: 30].
* **Human-in-the-loop:** confidence intent dan skor risiko bukan kepastian; setiap keputusan jadwal dan pengiriman pesan tetap berada di tangan admin[cite: 30].
