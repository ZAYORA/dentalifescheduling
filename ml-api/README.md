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
