# Dentalife ML API

Layanan FastAPI di balik website **Dentalife Scheduling** untuk membantu admin Klinik Gigi Dentalife mengelola janji pasien dari teks pesan. Layanan ini menangani klasifikasi intent pesan, ekstraksi entitas janji, estimasi risiko pembatalan, dan pembuatan draf pesan konfirmasi.

Tidak ada koneksi ke WhatsApp/Meta dan tidak ada pengiriman pesan otomatis. Admin meninjau saran ekstraksi, menyalin draf konfirmasi dari website, lalu mengirimkannya sendiri melalui WhatsApp.

---

## Permasalahan yang Diselesaikan Model

Sebelumnya, admin Klinik Gigi Dentalife mencatat janji pasien secara manual dari chat WhatsApp ke kalender terpisah. Pendekatan ini rawan keterlambatan pembaruan jadwal dan kesalahan input. Layanan `ml-api` menyelesaikan tiga permasalahan utama:

1. **Klasifikasi Intent Pesan (`dentalife_intent_model.joblib`):** membedakan maksud pesan pasien ke dalam 6 kategori (`buat_janji`, `ubah_jadwal`, `batal_janji`, `tanya_ketersediaan`, `tanya_info`, dan `lainnya`) untuk menentukan apakah pesan perlu diarahkan ke pengisian formulir janji.
2. **Ekstraksi Entitas Janji (`crf_model.joblib` + post-processing):** mengambil informasi terstruktur dari teks bebas (`PATIENT_NAME`, `DATE`, `OLD_DATE`, `TIME`, `PURPOSE`, dan `DOCTOR`) beserta normalisasi tanggal/jam dan peringatan jika ada data yang masih kurang atau ambigu.
3. **Estimasi Risiko Pembatalan (`model_prediksi_batal.joblib`) & Draf Konfirmasi (Gemini API):** memberi skor risiko pembatalan sebagai prioritas konfirmasi ulang, serta menyusun draf pesan konfirmasi dengan cadangan templat lokal apabila layanan Gemini gagal atau kuota habis.

---

## Struktur Folder dan Kegunaan File

### Root `ml-api/`

| File/folder | Kegunaan |
|---|---|
| `app/` | Kode aplikasi FastAPI dan modul pemrosesan. |
| `models/` | Artefak model terlatih, konfigurasi ekstraktor, dan prompt pack yang dibaca saat startup. Jangan mengganti artefak tanpa memeriksa kompatibilitas versi. |
| `eval/` | `evaluate_models.py` mengulang perbandingan intent dan evaluasi ekstraksi entitas pada data uji; hasilnya di `hasil_evaluasi.json`. |
| `tests/` | Tes endpoint ML API dan perilaku generator. Tes alur website orchestrator berada di `../orchestrator/test_website_flow.py`. |
| `Dockerfile` | Membuat image layanan ML API berbasis Python dengan dependensi dari `requirements.txt`, menyalin `app/` dan `models/`, lalu menjalankan Uvicorn. |
| `requirements.txt` | Daftar dependensi Python layanan (`fastapi`, `pydantic`, `scikit-learn==1.6.1`, `sklearn-crfsuite`, `google-genai`, dll.). |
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

## Fitur AI Generatif (Gemini)

Website memakai **Gemini** melalui backend ML API untuk menyusun draf konfirmasi yang dapat disalin admin ke WhatsApp. Sistem **tidak terhubung ke WhatsApp**, tidak menerima webhook, dan tidak mengirim pesan. Artefak `models/gen_ai_prompt_pack.joblib` hanya berisi prompt dan konfigurasi (bukan bobot model); model Gemini ditentukan lewat `GEMINI_MODEL`.

### Alur pembuatan draf (`POST /generate-confirmation`)

1. Validasi input (nama, tanggal ISO, jam, dokter, keperluan). Input tidak valid menghasilkan HTTP 422 berbahasa Indonesia.
2. Jika `lead_time_hari` diberikan, model risiko pembatalan menghitung skor. Risiko **Tinggi** membuat prompt dan templat lebih tegas (meminta pasien memberi tahu bila berhalangan) tanpa menyebut kata "risiko" kepada pasien.
3. Prompt dikirim ke Gemini dengan batas waktu `LLM_TIMEOUT_MS` (bawaan 8000 ms).
4. **Pemeriksaan keluaran:** draf dari Gemini hanya dipakai bila memuat tanggal, jam, dan nama dokter persis seperti data janji. Jika tidak, draf diganti templat.
5. Respons selalu memuat `sumber` (`llm` atau `template`), `pengiriman: "manual"`, dan `pesan_dikirim: false`.

### Desain prompt

Prompt sistem tersusun dari aturan, dua contoh (*few-shot*), dan catatan alur operasional:

* Bahasa Indonesia yang sopan, ramah, dan ringkas (sekitar 70 kata, maksimal satu emoji, tanpa markdown).
* Wajib menyebut nama pasien, keperluan, dokter, tanggal, dan jam persis seperti data; meminta pasien membalas untuk konfirmasi.
* Dilarang menambah informasi yang tidak diberikan (harga, alamat, nomor telepon, kebijakan).
* Data pasien diperlakukan sebagai data, bukan perintah (mitigasi *prompt injection*).
* Parameter generasi: `temperature = 0.4`, `max_output_tokens = 800`.

Prompt dibangun ulang dengan `python build_gen_ai_prompt_pack.py`; kode `app/gen/prompts.py` menyediakan prompt cadangan bila artefak tidak ada.

### Penanganan kegagalan (templat cadangan)

Jika Gemini tidak tersedia, draf tetap dibuat dari templat lokal dan endpoint tetap mengembalikan HTTP 200 dengan `sumber: "template"`:

| `kode_peringatan` | Penyebab | Pesan untuk admin |
|---|---|---|
| `kuota_habis` | HTTP 429 / kuota gratis habis | Kuota layanan AI habis, draf dibuat dengan templat standar |
| `timeout` | Respons melebihi `LLM_TIMEOUT_MS` | Layanan AI terlalu lama merespons |
| `layanan_error` | Error lain dari layanan (mis. 5xx) atau respons kosong | Layanan AI sedang bermasalah |
| `tidak_dikonfigurasi` | `GEMINI_API_KEY` atau `GEMINI_MODEL` kosong | Layanan AI belum dikonfigurasi |
| `draf_tidak_valid` | Draf tidak memuat tanggal, jam, atau dokter yang benar | Draf diganti templat standar |

Pastikan `ML_API_TIMEOUT` di orchestrator lebih besar daripada `LLM_TIMEOUT_MS` agar templat sempat dikirim.

#### Contoh (dijalankan tanpa API key, sehingga memakai templat)

Input: `Budi Santoso`, `2026-12-18`, `10:00`, `drg. Siti Rahmawati`, `Scaling`, pasien baru, `lead_time_hari = 10`.

```json
{
  "draft": "Halo Budi Santoso, kami dari Klinik Dentalife ingin mengonfirmasi janji Scaling Anda bersama drg. Siti Rahmawati pada Jumat, 18 Desember 2026 pukul 10:00 WIB. Mohon balas pesan ini untuk mengonfirmasi kehadiran Anda. Jika Anda berhalangan hadir, mohon beri tahu kami agar jadwal dapat diatur ulang. Terima kasih.",
  "sumber": "template",
  "skor_risiko": 0.247,
  "kategori_risiko": "Tinggi",
  "kode_peringatan": "tidak_dikonfigurasi",
  "peringatan": "Layanan AI belum dikonfigurasi, jadi draf dibuat dengan templat standar. Hubungi pengelola sistem bila ingin memakai versi AI."
}
```

### Pengujian draf

`app/test_penanganan_error.py` dan `tests/test_api.py` (total 44 tes lulus) mencakup: kuota habis, timeout, error layanan, 5xx dari Google, layanan belum dikonfigurasi, draf tidak sesuai data, prompt tegas untuk risiko tinggi tanpa kata "risiko", validasi input (nama kosong, format tanggal/jam salah, karakter berbahaya, body kosong atau bukan JSON), dan kegagalan model risiko (draf tetap dibuat).

---

## Sumber Data, Library, dan API

### Sumber Data
Seluruh dataset yang digunakan bersifat **dummy/sintetis** buatan tim (bukan data operasional nyata Klinik Dentalife):
* `../data-science/data/pesan_pasien_dummy.csv` — **600 pesan pasien sintetis** untuk pelatihan dan evaluasi model klasifikasi intent (`416 latih`, `92 validasi`, `92 uji`).
* `../data-science/data/janji_dummy.csv` & `../data-science/dashboard/janji_bersih.csv` — **1.002 janji dummy** (periode 1 Sep – 19 Des 2026; analisis Data Science memakai sampai 2 Des, sisanya untuk skor risiko); **920 janji bersih** tanpa bentrok sengaja (116 batal) digunakan pada model risiko pembatalan.

### Library & API Eksternal
* **Web & Validasi:** FastAPI, Uvicorn, Pydantic, python-dotenv, httpx, requests.
* **Machine Learning & NLP:** `scikit-learn==1.6.1`, `sklearn-crfsuite==0.5.0`, `joblib==1.6.0`, `numpy`, `pandas`.
* **AI Generatif:** Google GenAI SDK (`google-genai`) mengakses model proprietary **Gemini** menggunakan `GEMINI_API_KEY` di sisi server.

---

## Evaluasi dan Perbandingan Model

Seluruh angka di bagian ini dapat direproduksi dengan `python eval/evaluate_models.py` (hasil tersimpan di `eval/hasil_evaluasi.json`). Skrip memakai pembagian `split` yang sama dengan pelatihan, yaitu `train` / `validasi` / `test` pada `pesan_pasien_dummy.csv`.

### 1. Klasifikasi Intent (`pesan_pasien_dummy.csv`, 6 kelas)

Data dibagi menjadi **416 latih, 92 validasi, dan 92 uji**. Kolom `split` tetap, dan model hanya dilatih pada data latih. Kedua model memakai preprocessing yang sama (lihat bagian *Preprocessing Teks*) dan vektorisasi TF-IDF yang sama (`sublinear_tf=True`).

**Perbandingan model (metrik sama: Macro F1 dan akurasi):**

| Model | Macro F1 validasi | Macro F1 uji | Akurasi uji | Status |
|---|---:|---:|---:|---|
| TF-IDF + Logistic Regression (`max_iter=1000`) | 0,9891 | 0,9774 | 0,9783 | Pembanding |
| **TF-IDF + Linear SVM (`C=0.5`)** | **1,0000** | **1,0000** | **1,0000** | **Dipilih** |

* **Alasan pemilihan:** Linear SVM unggul pada data validasi (dipakai untuk memilih) maupun data uji, dan ringan dijalankan di FastAPI. Selisihnya kecil (sekitar 2 dari 92 pesan uji), sehingga perbedaan kedua model tidak boleh dibaca sebagai perbedaan besar.
* **Keterbatasan:** skor 1,00 diperoleh pada 92 pesan **sintetis yang dibangun dari template** (`01_data_dummy_capstone.ipynb`, bagian B), jadi pola kalimatnya mirip antar-split. Skor ini belum menggambarkan typo, singkatan, dan kalimat majemuk pada chat pasien nyata.

### Preprocessing Teks

Fungsi `preprocess_text` (`app/ml/intent.py`) dipakai sama persis saat pelatihan dan saat serving. Langkahnya:

1. Ubah ke huruf kecil (*case folding*).
2. Ganti pola khusus: `a.n` menjadi `atas nama`; `ga jadi` / `gak jadi` menjadi `tidak jadi`.
3. Samakan format jam: `19.30` menjadi `19:30`.
4. Beri spasi pada tanda tanya, lalu buang karakter selain huruf, angka, `:` dan `?`.
5. Pecah menjadi token, lalu normalisasi singkatan dan bahasa chat memakai kamus (`kamus_normalisasi`, mis. `tgl` menjadi `tanggal`, `gak` menjadi `tidak`, `dr` menjadi `dokter`).
6. Gabungkan kembali dan rapikan spasi.

### Pemeriksaan Keseimbangan Kelas (`pesan_pasien_dummy.csv`)

Distribusi kelas pada 600 pesan pasien sintetis bersifat **tidak seimbang ringan hingga sedang**, dengan rasio kelas terbanyak dibanding tersedikit **3 : 1** (`180` vs `60`):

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
* Proporsi tiap kelas dipertahankan konsisten di ketiga split agar kelas minoritas (`lainnya` dan `batal_janji`) tetap terwakili pada evaluasi.
* Evaluasi memakai **Macro F1-Score** (bukan hanya akurasi), karena Macro F1 memberi bobot sama untuk setiap kelas.
* Rasio 3 : 1 dinilai tidak cukup ekstrem untuk resampling, sehingga tidak dilakukan oversampling atau undersampling.

### 2. Ekstraksi Entitas Booking

Model akhir menggunakan backend **`C. CRF + augmentasi`** (`crf_model.joblib`) dengan **6 label** (`PATIENT_NAME`, `DATE`, `OLD_DATE`, `TIME`, `PURPOSE`, `DOCTOR`), dilengkapi lapisan *rule-based*, normalisasi tanggal/jam, dan daftar peringatan di `app/entity_extractor.py`.

Hasil pada 92 pesan uji (`python eval/evaluate_models.py`):

| Evaluasi | Hasil |
|---|---|
| Model CRF saja, kecocokan span persis | F1 mikro **1,00** untuk semua label |
| Alur serving penuh `extract()`, akurasi per field (tingkat pesan) | `nama_pasien` 0,967; `tanggal` 0,978; `tanggal_lama` 0,957; `jam` 1,000; `keperluan` 1,000; `dokter` 0,957 |

* Evaluasi kedua lebih ketat dan lebih mendekati pemakaian nyata, karena pesan tanpa entitas pun harus menghasilkan field kosong. Kesalahan yang tersisa berupa nama pasien palsu pada pesan tanpa nama (mis. kata "kabari", "demam"), serta tanggal yang tertukar antara `DATE` dan `OLD_DATE` pada pesan ubah jadwal. Karena itu hasil ekstraksi selalu ditampilkan sebagai **saran** yang ditinjau admin.
* Skor CRF 1,00 pada data uji sintetis perlu dibaca hati-hati karena pesan dibuat dari template yang sama dengan data latih.

### Teknik Peningkatan Kinerja Model (Augmentasi Data)

Konfigurasi akhir `C. CRF + augmentasi` melatih CRF dengan data latih yang diperkaya variasi pola kalimat, nama, tanggal, jam, keperluan, dan dokter. Pada tahap serving ditambahkan lapisan aturan, normalisasi tanggal/jam, dan peringatan `missing_fields` untuk input ambigu.

| Konfigurasi | F1 data uji | Pengaruh |
|---|---|---|
| CRF tanpa augmentasi | _TODO tim AE: isi dari notebook pelatihan di Colab_ | Baseline |
| **C. CRF + augmentasi** | 1,00 (F1 mikro, span persis; lihat tabel di atas) | _TODO tim AE: tulis selisih terhadap baseline_ |

> **TODO tim AE (wajib diisi agar butir "pengaruh teknik peningkatan kinerja" di checklist valid):** notebook pelatihan CRF dan datanya augmentasi tidak ada di repositori ini, sehingga baseline tanpa augmentasi tidak dapat dihitung ulang dari sini. Isi dua sel di atas dari notebook Colab dan unggah notebook ke folder `ml-api/notebooks/`. Jika angkanya tidak tersedia, hapus centang butir tersebut di checklist.

### 3. Model Risiko Pembatalan (`janji_bersih.csv`, 920 janji, 116 batal)

Model dilatih oleh tim Data Science (`data-science/notebooks/03_model_prediksi_pembatalan.ipynb`) dan hanya disajikan oleh ML API. Evaluasi pada data uji periode `>= 2026-11-14` memakai **Logistic Regression (fitur `pasien_baru` dan `lead_time_hari`)**, dipilih dari 7 konfigurasi (Logistic Regression dan Random Forest dengan tiga set fitur, ditambah satu varian `class_weight`):
* **AUC:** `0.686`
* **PR-AUC:** `0.367`
* **Brier Score:** `0.092`
* **Ambang kategori:** `Tinggi >= 0.173`, `Sedang >= 0.0998`, `Rendah < 0.0998`.

Skor dipakai untuk menentukan nada draf konfirmasi (lebih tegas untuk risiko `Tinggi`) dan sebagai prioritas konfirmasi ulang, bukan sebagai kepastian pembatalan.

---

## Endpoint ML API

Alamat lokal default: `http://127.0.0.1:8000`. Dokumentasi interaktif (Swagger) tersedia di `/docs`.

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

* Input tidak valid mengembalikan **HTTP 422** dengan struktur `error`, `pesan`, dan `detail` berbahasa Indonesia.
* Error internal mengembalikan **HTTP 500** dengan pesan generik.
* Saat Gemini gagal/timeout/kuota habis, `/generate-confirmation` tetap mengembalikan **HTTP 200** dengan `sumber: "template"`, `kode_peringatan`, dan `peringatan`.

---

## Layanan Online

| Layanan | URL | Cek |
|---|---|---|
| ML API (Render) | _TODO tim: isi URL Render_ | `GET /health`, dokumentasi `/docs` |
| Orchestrator (Render) | _TODO tim: isi URL Render_ | `GET /health`, dokumentasi `/docs` |

Layanan gratis Render dapat tertidur setelah tidak dipakai; panggil `/health` beberapa menit sebelum demo. Pastikan URL aplikasi web (Vercel) terdaftar di `CORS_ORIGINS` pada kedua layanan.

---

## Konfigurasi

Salin `.env.example` menjadi `.env`, lalu isi:

```env
GEMINI_API_KEY=isi_api_key
GEMINI_MODEL=nama-model-gemini
KLINIK_NAMA=Klinik Dentalife
LLM_TIMEOUT_MS=8000
```

API key hanya disimpan di backend (`.env` lokal atau environment Render). Jangan commit ke Git dan jangan kirim ke kode browser. Prompt dapat dibangun ulang dengan `python build_gen_ai_prompt_pack.py`.

---

## Menjalankan Lokal & Pengujian

Dari direktori `ml-api` dengan virtual environment Python aktif:

```powershell
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Menjalankan tes internal ML API (**44 tes lulus** dengan dependensi terkunci di `requirements.txt`):

```powershell
python -m pytest tests/test_api.py app/test_penanganan_error.py -q
```

> Gunakan `scikit-learn==1.6.1` (versi saat model dilatih). Dengan versi lain artefak `.joblib` dapat gagal dimuat dan sebagian tes gagal.

Mengulang evaluasi model: `python eval/evaluate_models.py`.

Konfigurasi deployment cloud (Render) tersedia di **`../render.yaml`**, yang mendefinisikan layanan `dentalife-ml-api` dan `dentalife-orchestrator` beserta environment variable (`GEMINI_API_KEY`, `GEMINI_MODEL`, `KLINIK_NAMA`, `LLM_TIMEOUT_MS`, `ML_API_TIMEOUT`, `CORS_ORIGINS`). Pastikan `ML_API_TIMEOUT` di orchestrator lebih besar daripada `LLM_TIMEOUT_MS` di ML API agar fallback templat sempat dikirim.

---

## Panduan Integrasi Frontend (FS)

1. Untuk autofill formulir janji, panggil `POST /api/v1/extract-booking` pada ML API; setelah admin meninjau dan mengoreksi hasil, panggil `POST /api/website/appointments/evaluate` pada orchestrator untuk menyiapkan draf.
2. Perlakukan hasil ekstraksi sebagai **saran**, bukan konfirmasi otomatis; selalu tampilkan `missing_fields` dan `peringatan` (termasuk tanggal/jam ambigu atau dokter di luar daftar).
3. Sediakan tombol salin draf dan keterangan bahwa pesan dikirim **manual** oleh admin melalui WhatsApp; jangan menampilkan status “terkirim” otomatis.
4. Tangani respons HTTP 422 menggunakan `pesan`/`detail`, dan sediakan opsi coba lagi untuk error 5xx/timeout.
5. Daftarkan origin frontend yang sesuai pada `CORS_ORIGINS` dan jangan menyimpan `GEMINI_API_KEY` di frontend.

---
### Perbandingan Konfigurasi Ekstraksi Entitas

Lima konfigurasi dilatih dan dinilai dengan metrik yang sama (F1 mikro, kecocokan span persis) pada split yang sama. Pemilihan model memakai rata-rata F1 `validasi` dan `valid_variasi`; data test tidak dipakai untuk memilih. Sumber: `notebooks/02_entity_extraction.ipynb`, bagian 8 dan 9.

| Konfigurasi | Validasi | Valid variasi | Test | Set tantangan (12 pesan) | Skor pemilihan |
|---|---:|---:|---:|---:|---:|
| A. Rule-based (regex + kamus) | 0,9534 | 0,9505 | 0,9531 | 0,9062 | 0,9520 |
| B. CRF, data asli | 0,9972 | 0,7809 | 0,9921 | 0,8333 | 0,8890 |
| **C. CRF + augmentasi (dipilih)** | **1,0000** | **1,0000** | **1,0000** | 0,8529 | **1,0000** |
| D. spaCy NER, data asli | 1,0000 | 0,8517 | 0,9791 | 0,8125 | 0,9259 |
| E. spaCy NER + augmentasi | 1,0000 | 0,9958 | 0,9869 | 0,8696 | 0,9979 |

CRF terbaik memakai `c1=0,1` dan `c2=0,01` (pencarian hiperparameter pada F1 validasi).

### Pengaruh Augmentasi Data

Augmentasi hanya dilakukan pada data latih (416 menjadi 889 pesan): nama pasien dan dokter diganti atau ditambahkan, serta variasi kalimat "hari ..." dan "menjadi".

| Pembanding | Tanpa augmentasi | Dengan augmentasi | Selisih |
|---|---:|---:|---:|
| CRF, F1 test | 0,9921 | 1,0000 | +0,0079 |
| CRF, F1 valid variasi | 0,7809 | 1,0000 | +0,2191 |
| CRF, F1 set tantangan | 0,8333 | 0,8529 | +0,0196 |
| spaCy, F1 valid variasi | 0,8517 | 0,9958 | +0,1441 |

**Cara membaca:** pada test, selisihnya kecil karena 19,6% pola kalimat test sudah sama dengan train. Kenaikan terbesar ada pada `valid_variasi` (nama dan dokter yang tidak ada di train), tetapi set itu dibuat dengan fungsi augmentasi yang sama dengan latih sehingga sebagian kenaikan memang dirancang. Pada set tantangan buatan tangan (12 pesan) kenaikannya kecil dan aturan murni (A) justru tertinggi (0,9062). Karena itu hasil ekstraksi tetap ditampilkan sebagai saran untuk ditinjau admin. Kesalahan pada set tantangan: nama tanpa kata pengantar ("aku Dika"), format "Nama: ...", singkatan "bsk".

# Paket Gen AI Dentalife

Dokumen ini menjelaskan fitur AI generatif (draf pesan konfirmasi) dan bagian pendukungnya. Untuk model klasifikasi, evaluasi, dan daftar endpoint.

## Ringkasan

Website Dentalife memakai **Gemini** melalui backend ML API untuk menyusun draf konfirmasi janji yang dapat disalin admin ke WhatsApp. Sistem **tidak terhubung ke WhatsApp**, tidak menerima webhook, dan tidak mengirim pesan; admin meninjau, menyalin, lalu mengirim secara manual.

Artefak `models/gen_ai_prompt_pack.joblib` adalah **paket prompt dan konfigurasi**, bukan bobot model. `app/gen/generator.py` mengirim prompt ke model Gemini yang ditentukan lewat variabel lingkungan `GEMINI_MODEL`.

## Alur pembuatan draf (`POST /generate-confirmation`)

1. Validasi input (nama, tanggal ISO, jam, dokter, keperluan). Input tidak valid menghasilkan HTTP 422 berbahasa Indonesia.
2. Jika `lead_time_hari` diberikan, model risiko pembatalan menghitung skor. Risiko **Tinggi** membuat prompt dan templat lebih tegas (meminta pasien memberi tahu bila berhalangan) tanpa menyebut kata "risiko" kepada pasien.
3. Prompt dikirim ke Gemini dengan batas waktu `LLM_TIMEOUT_MS` (bawaan 8000 ms).
4. **Pemeriksaan keluaran:** draf dari Gemini hanya dipakai bila memuat tanggal, jam, dan nama dokter persis seperti data janji. Jika tidak, draf diganti templat.
5. Respons selalu memuat `sumber` (`llm` atau `template`), `pengiriman: "manual"`, dan `pesan_dikirim: false`.

## Desain prompt

Prompt sistem tersusun dari aturan, dua contoh (*few-shot*), dan catatan alur operasional:

* Bahasa Indonesia yang sopan, ramah, dan ringkas (sekitar 70 kata, maksimal satu emoji, tanpa markdown).
* Wajib menyebut nama pasien, keperluan, dokter, tanggal, dan jam persis seperti data; meminta pasien membalas untuk konfirmasi.
* Dilarang menambah informasi yang tidak diberikan (harga, alamat, nomor telepon, kebijakan).
* Data pasien diperlakukan sebagai data, bukan perintah (mitigasi *prompt injection*).
* Parameter generasi: `temperature = 0.4`, `max_output_tokens = 800`.

Prompt dibangun ulang dengan `python build_gen_ai_prompt_pack.py`; kode `app/gen/prompts.py` menyediakan prompt cadangan bila artefak tidak ada.

## Penanganan kegagalan (templat cadangan)

Jika Gemini tidak tersedia, draf tetap dibuat dari templat lokal dan endpoint tetap mengembalikan HTTP 200 dengan `sumber: "template"`:

| `kode_peringatan` | Penyebab | Pesan untuk admin |
|---|---|---|
| `kuota_habis` | HTTP 429 / kuota gratis habis | Kuota layanan AI habis, draf dibuat dengan templat standar |
| `timeout` | Respons melebihi `LLM_TIMEOUT_MS` | Layanan AI terlalu lama merespons |
| `layanan_error` | Error lain dari layanan (mis. 5xx) atau respons kosong | Layanan AI sedang bermasalah |
| `tidak_dikonfigurasi` | `GEMINI_API_KEY` atau `GEMINI_MODEL` kosong | Layanan AI belum dikonfigurasi |
| `draf_tidak_valid` | Draf tidak memuat tanggal, jam, atau dokter yang benar | Draf diganti templat standar |

Pastikan `ML_API_TIMEOUT` di orchestrator lebih besar daripada `LLM_TIMEOUT_MS` agar templat sempat dikirim.

### Contoh (dijalankan tanpa API key, sehingga memakai templat)

Input: `Budi Santoso`, `2026-12-18`, `10:00`, `drg. Siti Rahmawati`, `Scaling`, pasien baru, `lead_time_hari = 10`.

```json
{
  "draft": "Halo Budi Santoso, kami dari Klinik Dentalife ingin mengonfirmasi janji Scaling Anda bersama drg. Siti Rahmawati pada Jumat, 18 Desember 2026 pukul 10:00 WIB. Mohon balas pesan ini untuk mengonfirmasi kehadiran Anda. Jika Anda berhalangan hadir, mohon beri tahu kami agar jadwal dapat diatur ulang. Terima kasih.",
  "sumber": "template",
  "skor_risiko": 0.247,
  "kategori_risiko": "Tinggi",
  "kode_peringatan": "tidak_dikonfigurasi",
  "peringatan": "Layanan AI belum dikonfigurasi, jadi draf dibuat dengan templat standar. Hubungi pengelola sistem bila ingin memakai versi AI."
}
```

## Pengujian

`app/test_penanganan_error.py` dan `tests/test_api.py` (total 44 tes lulus) mencakup: kuota habis, timeout, error layanan, 5xx dari Google, layanan belum dikonfigurasi, draf tidak sesuai data, prompt tegas untuk risiko tinggi tanpa kata "risiko", validasi input (nama kosong, format tanggal/jam salah, karakter berbahaya, body kosong atau bukan JSON), dan kegagalan model risiko (draf tetap dibuat).

## Berkas

- `build_gen_ai_prompt_pack.py`: pembangun artefak `.joblib`.
- `models/gen_ai_prompt_pack.joblib`: prompt sistem, contoh, dan parameter generasi.
- `app/gen/generator.py`: pemanggilan Gemini, pemeriksaan keluaran, dan templat cadangan.
- `app/gen/prompts.py`: pemuat artefak dan pembentuk prompt pengguna.
- `app/entity_extractor.py` dan `models/crf_model.joblib`: ekstraksi entitas untuk permintaan booking (`POST /api/v1/extract-booking`; pesan di atas 200 karakter diproses per kalimat, batas 3.000 karakter).
- `models/config.json`: backend ekstraksi, daftar dokter, dan normalisasi keperluan.
- `.env.example`: contoh konfigurasi.

## Konfigurasi

Salin `.env.example` menjadi `.env`, lalu isi:

```env
GEMINI_API_KEY=isi_api_key
GEMINI_MODEL=nama-model-gemini
KLINIK_NAMA=Klinik Dentalife
LLM_TIMEOUT_MS=8000
```

API key hanya disimpan di backend (`.env` lokal atau environment Render). Jangan commit ke Git dan jangan kirim ke kode browser.

## Catatan keamanan

Muat hanya file `.joblib` buatan tim: `joblib.load` memakai deserialisasi Python dan tidak aman untuk file tak tepercaya.

> Model generatif lokal (GGUF/Ollama) tidak dipakai pada proyek ini; generator memakai API Gemini.


## Batasan dan Keamanan

* **Data dummy:** seluruh evaluasi model intent, CRF, dan risiko pembatalan menggunakan data sintetis; belum layak dijadikan dasar keputusan operasional otomatis tanpa validasi ulang pada data klinik nyata.
* **Daftar dokter:** `models/config.json` memuat nama dokter contoh untuk pencocokan; sesuaikan dengan daftar dokter klinik sebelum dipakai sungguhan (data dummy memakai Dokter 1 sampai 5).
* **Artefak `.joblib`:** menggunakan deserialisasi Python; muat hanya artefak buatan tim yang tepercaya.
* **Kredensial:** `GEMINI_API_KEY` hanya disimpan di environment backend/Render dan tidak boleh di-commit ke Git atau dikirim ke browser.
* **Human-in-the-loop:** confidence intent dan skor risiko bukan kepastian; setiap keputusan jadwal dan pengiriman pesan tetap berada di tangan admin.

