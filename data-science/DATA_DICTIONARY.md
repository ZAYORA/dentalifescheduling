# Data Dictionary - Capstone A26-CS287 Klinik Dentalife

## Ringkasan

Dokumen ini menjelaskan isi setiap dataset yang kami pakai di capstone, supaya teman-teman FS dan AE tidak bingung waktu memakai datanya. Semua data di sini adalah data dummy yang kami buat sendiri di notebook 01, karena data pasien asli klinik tidak bisa dibagikan. Nama-nama pasiennya juga fiktif.

| File | Isi | Ukuran | Dibuat di | Dipakai untuk |
| --- | --- | --- | --- | --- |
| `janji_dummy.csv` | Data janji temu pasien dari 1 September sampai 19 Desember 2026 | 1.002 baris, 19 kolom | Notebook 01 | Analisis di notebook 02 dan data awal database aplikasi |
| `janji_bersih.csv` | Isi `janji_dummy.csv` ditambah 8 kolom hasil cleaning | 1.002 baris, 27 kolom | Notebook 02 | Model di notebook 03 dan dasbor Streamlit |
| `pesan_pasien_dummy.csv` | Pesan WhatsApp pasien yang sudah diberi label intent dan entitas | 600 baris, 12 kolom | Notebook 01 | Model intent dan ekstraksi data janji (tim AE) |
| `agg_*.csv` dan `skenario_uji_bentrok.csv` | Ringkasan hasil analisis dan skenario uji bentrok | dijelaskan di bagian File turunan | Notebook 02 | Dasbor, slide, dan pengujian aplikasi (tim FS) |
| `prediksi_janji_mendatang.csv` dan `model_prediksi_batal_info.json` | Skor risiko pembatalan dan keterangan model | dijelaskan di bagian File turunan | Notebook 03 | Dasbor dan API model (tim AE) |

Semua angka dan rentang nilai di tabel-tabel bawah kami hitung langsung dari file versi terakhir, per 6 Desember 2026.

## janji_dummy.csv (data janji temu)

Setiap baris mewakili satu janji temu antara pasien dan dokter. Hampir semua kolom selalu terisi. Yang boleh kosong hanya `alasan_batal`, karena kolom ini cuma diisi untuk 121 janji yang batal, dan `catatan_dummy` yang hanya ada di 24 baris.

| Kolom | Tipe | Keterangan | Nilai yang muncul |
| --- | --- | --- | --- |
| `id_janji` | teks | Nomor unik tiap janji | J0001 sampai J1002, urut berdasarkan tanggal dan jam |
| `tanggal_dibuat` | tanggal (YYYY-MM-DD) | Kapan janji dicatat | 12 Agustus sampai 2 Desember 2026 |
| `tanggal` | tanggal (YYYY-MM-DD) | Hari pelaksanaan janji | 1 September sampai 19 Desember 2026, ada 95 tanggal |
| `hari` | teks | Nama hari dari kolom `tanggal` | Senin sampai Sabtu, karena klinik tidak praktik hari Minggu |
| `jam_mulai` | teks (HH:MM) | Jam mulai janji | 09:00 sampai 19:30 |
| `jam_selesai` | teks (HH:MM) | Jam selesai janji | paling lambat 20:00 |
| `durasi_menit` | angka | Lama tindakan, selisih jam selesai dan jam mulai | 30, 45, 60, atau 90, tergantung keperluan |
| `id_dokter` | teks | Kode dokter | D1 sampai D5 |
| `nama_dokter` | teks | Nama samaran dokter | Dokter 1 sampai Dokter 5 |
| `spesialisasi` | teks | Bidang dokter (asumsi kami) | D1 Gigi Umum, D2 Ortodonti, D3 Konservasi Gigi, D4 Bedah Mulut, D5 Gigi Anak |
| `id_pasien` | teks | Kode pasien fiktif | P0001 sampai P0380, tapi yang benar-benar muncul 318 pasien |
| `nama_pasien` | teks | Nama pasien fiktif, satu nama untuk satu kode | misalnya Indah Syahputra |
| `pasien_baru` | teks | Apakah ini janji pertama pasien tersebut | ya (318 janji) atau tidak (684 janji) |
| `keperluan` | teks | Jenis tindakan | Ada 13: Konsultasi, Scaling, Tambal gigi, Pencabutan gigi, Kontrol behel, Pemasangan behel, Pelepasan behel, Perawatan saluran akar, Bleaching, Odontektomi, Pemeriksaan gigi anak, Tambal gigi anak, Aplikasi fluoride |
| `status` | teks | Status janji saat ini | terkonfirmasi (868), dibatalkan (121), menunggu_persetujuan (11), perlu_penyesuaian (2) |
| `asal_pencatatan` | teks | Siapa yang mencatat janji | admin (554) atau dokter (448, dari pengajuan dokter) |
| `lead_time_hari` | angka | Jarak hari antara janji dicatat dan hari pelaksanaannya | 0 sampai 30 |
| `alasan_batal` | teks, boleh kosong | Alasan pembatalan, hanya untuk janji yang batal | Pasien berhalangan, Lupa jadwal, Pindah jadwal, Bentrok jadwal pribadi, Pasien sakit, Dokter berhalangan |
| `catatan_dummy` | teks, boleh kosong | Penanda baris uji | bentrok_sengaja, yaitu 24 baris yang sengaja kami buat bertumpuk untuk menguji deteksi bentrok |

Durasi tiap tindakan kami tentukan sendiri. Konsultasi, kontrol behel, pemeriksaan gigi anak, dan aplikasi fluoride butuh 30 menit. Pencabutan gigi dan tambal gigi anak 45 menit. Scaling, tambal gigi, dan pelepasan behel 60 menit. Sisanya, yaitu pemasangan behel, perawatan saluran akar, bleaching, dan odontektomi, 90 menit.

Jadwal praktik dokter juga masih asumsi kami dan belum dikonfirmasi ke klinik:

| Dokter | Hari praktik | Jam praktik |
| --- | --- | --- |
| D1 | Senin, Rabu, Jumat | 09.00 - 17.00 |
| D2 | Selasa, Kamis, Sabtu | 13.00 - 20.00 |
| D3 | Senin, Kamis, Sabtu | 09.00 - 16.00 |
| D4 | Selasa, Jumat | 10.00 - 18.00 |
| D5 | Senin, Rabu, Sabtu | 10.00 - 17.00 |

## janji_bersih.csv (hasil cleaning)

Isi file ini sama dengan `janji_dummy.csv`, hanya ditambah 8 kolom dari proses cleaning di notebook 02. Kami tidak menghapus baris apa pun. Baris yang bentrok atau keluar dari jam praktik cukup kami beri tanda, karena tim FS masih butuh baris-baris itu untuk menguji fitur deteksi bentrok.

| Kolom | Tipe | Keterangan | Nilai yang muncul |
| --- | --- | --- | --- |
| `mulai` | tanggal dan jam | Waktu mulai janji | misalnya 2026-09-01 10:30:00 |
| `selesai` | tanggal dan jam | Waktu selesai janji | misalnya 2026-09-01 11:15:00 |
| `jam` | angka | Jam mulai saja, tanpa menit | 9 sampai 19 |
| `is_bentrok_sengaja` | True/False | True kalau baris ini termasuk 24 baris uji bentrok | True di 24 baris |
| `bertumpuk` | True/False | True kalau janji ini mulai sebelum janji sebelumnya di dokter dan tanggal yang sama selesai | True di 25 baris |
| `di_luar_jam_praktik` | True/False | True kalau janji keluar dari jam praktik dokternya | True di 1 baris, yaitu J0709 |
| `periode` | teks | Apakah status janjinya sudah pasti | final untuk janji sampai 2 Desember 2026 (944 baris), mendatang untuk sesudahnya (58 baris) |
| `batal` | 0/1 | 1 kalau janji dibatalkan, dipakai sebagai target model | 1 di 121 baris |

Kalau ingin hasilnya sama dengan analisis kami, pakai filter `periode == "final"` dan `is_bentrok_sengaja == False`. Hasilnya 920 janji, dan 116 di antaranya batal (12,6%). Untuk menghitung jam sibuk dan beban dokter, janji yang batal juga dibuang dulu (`status != "dibatalkan"`), sehingga tersisa 804 janji.

## pesan_pasien_dummy.csv (pesan WhatsApp pasien)

Dataset ini kami siapkan untuk tim AE. Isinya 600 pesan chat pasien yang sudah diberi label intent dan entitas data janji. Pesannya kami susun dari template, lalu kami beri variasi gaya chat sehari-hari, misalnya huruf kecil semua atau singkatan seperti "ga", "bsa", dan "ka". Panjang pesannya 5 sampai 115 karakter, dan tidak ada pesan yang sama.

| Kolom | Tipe | Keterangan | Contoh | Jumlah terisi |
| --- | --- | --- | --- | --- |
| `id_pesan` | teks | Nomor unik tiap pesan | M0001 sampai M0600 | 600 |
| `teks` | teks | Isi pesan pasien, ini yang jadi input model | "hai min, slot tgl 19 sekitar jam 19 masih available ga?" | 600 |
| `intent` | teks | Maksud pesan, ada 6 kelas | lihat tabel intent di bawah | 600 |
| `nama_pasien` | teks, boleh kosong | Nama yang disebut di pesan, ditulis sama seperti di teks | "anisa nugroho" | 102 |
| `tanggal_ekspresi` | teks, boleh kosong | Tanggal yang diminta pasien, ditulis sama seperti di teks | "rabu depan", "tgl 19", "besok" | 435 |
| `tanggal_lama_ekspresi` | teks, boleh kosong | Tanggal janji lama yang mau dipindah, hanya ada di intent ubah_jadwal | "selasa", "29 november" | 90 |
| `jam_ekspresi` | teks, boleh kosong | Jam yang diminta pasien, ditulis sama seperti di teks | "pukul 13.00", "jam 7 sore", "pagi" | 200 |
| `keperluan_ekspresi` | teks, boleh kosong | Keperluan sesuai cara pasien menulisnya | "cabut gigi", "psa", "olesin fluor" | 276 |
| `keperluan_kanonik` | teks, boleh kosong | Nama keperluan yang baku, sama dengan kolom `keperluan` di data janji | "Pencabutan gigi" (13 nilai) | 276 |
| `dokter_ekspresi` | teks, boleh kosong | Dokter sesuai cara pasien menyebutnya | "dr 2", "dokter ortho", "dokter gigi anak" | 110 |
| `id_dokter` | teks, boleh kosong | Kode dokter yang baku | D1 sampai D5 | 110 |
| `split` | teks | Bagian data untuk melatih dan menguji model | train 416, validasi 92, test 92 | 600 |

### Daftar intent

| Intent | Maksudnya | Jumlah | Contoh pesan |
| --- | --- | --- | --- |
| `buat_janji` | Pasien mau membuat janji baru | 180 | "saya mau periksa, ada gigi berlubang. bisa rabu depan pukul 13.00?" |
| `tanya_ketersediaan` | Pasien menanyakan slot atau jadwal dokter yang masih kosong | 108 | "selasa ada jadwal kosong buat tambal gigi anak?" |
| `tanya_info` | Pertanyaan umum soal klinik, misalnya lokasi, biaya, jam buka, BPJS, atau cara bayar | 90 | "lokasi klinik di mana ya?" |
| `ubah_jadwal` | Pasien mau memindahkan janji yang sudah ada | 90 | "min jadwal saya selasa bisa dimundurin ke tgl 17 jam 12 siang?" |
| `batal_janji` | Pasien mau membatalkan janji | 72 | "kak saya batalin janji tgl 2 ya, ada urusan mendadak" |
| `lainnya` | Salam, ucapan terima kasih, atau balasan singkat | 60 | "oke admin makasih ya" |

### Jumlah entitas per intent

Tabel ini membantu melihat label mana yang datanya masih sedikit.

| Intent | nama | tanggal | tanggal lama | jam | keperluan | dokter |
| --- | --- | --- | --- | --- | --- | --- |
| `buat_janji` | 61 | 180 | 0 | 114 | 147 | 42 |
| `tanya_ketersediaan` | 0 | 108 | 0 | 24 | 49 | 35 |
| `ubah_jadwal` | 21 | 75 | 90 | 31 | 28 | 26 |
| `batal_janji` | 20 | 72 | 0 | 31 | 17 | 7 |
| `tanya_info` | 0 | 0 | 0 | 0 | 35 | 0 |
| `lainnya` | 0 | 0 | 0 | 0 | 0 | 0 |

### Catatan untuk tim AE

- Isi kolom entitas (`nama_pasien` dan semua kolom yang berakhiran `_ekspresi`) selalu bisa ditemukan di dalam `teks`, tanpa memperhatikan huruf besar atau kecil. Ini sudah kami cek di notebook 01, jadi kolom-kolom ini bisa dipakai untuk mencari posisi kata saat melatih ekstraksi.
- Tanggal dan jam masih berupa ungkapan seperti "rabu depan" atau "jam 7 sore". Supaya bisa jadi tanggal dan jam yang pasti, perlu tanggal saat pesan diterima sebagai patokan.
- Sebaiknya kolom `split` dipakai apa adanya. Pembagiannya 70/15/15 untuk tiap intent, jadi kalau dibagi ulang, hasil modelnya bisa beda dengan yang kami laporkan.
- Jumlah kelasnya belum seimbang: `buat_janji` ada 180, sedangkan `lainnya` cuma 60. Tolong dicek pengaruhnya ke model dan ditulis di README.

## File turunan

Selain dua dataset utama, notebook 02 dan 03 juga menghasilkan beberapa file untuk dasbor, slide, dan pengujian aplikasi. Kecuali disebutkan lain, semuanya memakai filter yang sama dengan analisis kami (janji final, tanpa baris uji bentrok). Persentase ditulis dalam skala 0 sampai 100.

| File | Jumlah baris | Kolom | Satu baris berarti |
| --- | --- | --- | --- |
| `agg_jam_sibuk.csv` | 11 | `jam`, `janji_mulai`, `menit_tersedia`, `menit_terpakai`, `utilisasi_%` | Satu jam praktik, misalnya jam 9 untuk 09.00 sampai 09.59. Utilisasi adalah menit yang terpakai dibagi menit yang tersedia menurut jadwal praktik. |
| `agg_hari.csv` | 6 | `hari`, `janji`, `jumlah_tanggal`, `dokter_praktik`, `janji_per_tanggal`, `janji_per_dokter_per_hari`, `utilisasi_%` | Satu hari, Senin sampai Sabtu |
| `agg_beban_dokter.csv` | 5 | `id_dokter`, `spesialisasi`, `jumlah_janji`, `hari_praktik_per_minggu`, `jam_terpakai`, `jam_tersedia`, `utilisasi_%`, `janji_per_hari_praktik` | Satu dokter |
| `agg_pembatalan.csv` | 34 | `faktor`, `nilai`, `n`, `batal`, `tingkat_batal_%`, `CI95_bawah`, `CI95_atas` | Satu kelompok, misalnya faktor pasien_baru dengan nilai ya. CI95 adalah selang kepercayaan 95% (metode Wilson). |
| `skenario_uji_bentrok.csv` | 25 | `id_dokter`, `tanggal`, `janji_1`, `jam_1`, `label_1`, `janji_2`, `jam_2`, `label_2`, `langkah_uji`, `hasil_yang_diharapkan` | Satu pasangan janji yang bertumpuk. File ini memakai semua janji aktif, termasuk baris uji bentrok. Waktu diuji di aplikasi, janji_2 seharusnya ditolak dan muncul peringatan. |
| `prediksi_janji_mendatang.csv` | 53 | `id_janji`, `tanggal`, `jam_mulai`, `id_dokter`, `nama_pasien`, `pasien_baru`, `lead_time_hari`, `status`, `skor_risiko`, `kategori_risiko` | Satu janji setelah 2 Desember 2026 yang belum dibatalkan. `skor_risiko` adalah perkiraan peluang batal (0 sampai 1), sedangkan `kategori_risiko` berisi Tinggi, Sedang, atau Rendah. |

### Isi model_prediksi_batal_info.json

File ini harus selalu ikut bersama `model_prediksi_batal.joblib`, karena isinya dibutuhkan saat membuat endpoint prediksi.

| Kunci | Isi |
| --- | --- |
| `nama_model` | Logistic Regression dengan fitur B |
| `versi_scikit_learn` | 1.6.1. Server API harus memakai versi yang sama supaya model bisa dimuat. |
| `kolom_input` dan `kolom_input_dipakai_model` | Kolom yang boleh dikirim dan kolom yang benar-benar dipakai model, yaitu `pasien_baru` ("ya" atau "tidak") dan `lead_time_hari` (0 sampai 30) |
| `ambang_kategori` | Tinggi kalau skor minimal 0,173, Sedang kalau skor minimal 0,0998, selain itu Rendah |
| `evaluasi_data_uji` | AUC 0,686, PR-AUC 0,367, dan Brier 0,092 pada data uji 14 November sampai 2 Desember 2026 |
| `arti_skor`, `data_latih`, `catatan` | Penjelasan arti skor, data yang dipakai untuk melatih (920 janji, 116 batal), dan keterangan bahwa datanya dummy |

## Asumsi dan keterbatasan

Perlu diingat, semua data di dokumen ini adalah data dummy buatan kami. Jadi angka-angkanya tidak boleh ditampilkan seolah-olah itu data asli Klinik Dentalife.

Ada beberapa hal yang masih berupa asumsi kami dan belum dikonfirmasi ke klinik:

- Jadwal praktik, spesialisasi dokter, dan durasi tiap tindakan. Contoh jadwal asli yang kami dapat dari wawancara (Selasa, 27 Oktober 2026) hanya berisi jam sore sampai malam, sedangkan data dummy memakai jam 09.00 sampai 20.00.
- Seberapa padat jadwal klinik (parameter `F_OKUPANSI` di notebook 01) dan pola pembatalannya. Keduanya kami atur sendiri lewat rumus di notebook 01.
- Daftar keperluan, istilah yang biasa dipakai pasien di chat, dan template pesan.

Keterbatasan datanya:

- 24 baris `bentrok_sengaja` selalu berstatus terkonfirmasi dan tidak pernah batal. Karena itu baris-baris ini perlu dikeluarkan dulu sebelum menghitung beban dokter atau pembatalan.
- 58 janji setelah 2 Desember 2026 statusnya belum final, jadi tidak kami pakai untuk analisis maupun melatih model.
- Pesan pasien dibuat dari template, jadi bentuknya lebih seragam daripada chat WhatsApp sungguhan. Kemungkinan model intent akan lebih sulit menebak pesan asli.
- Data ini tidak mencatat apakah pasien sudah diberi pengingat sebelum janjinya.

Hal yang perlu diperhatikan waktu memakai data ini:

- Setiap kali angka dari dataset ini muncul di dasbor, slide, README, atau Project Brief, tuliskan bahwa datanya dummy.
- Jangan mengubah isi `janji_dummy.csv` atau `pesan_pasien_dummy.csv` secara manual. Kalau butuh data baru, ubah parameternya di notebook 01, lalu jalankan ulang notebook 01 sampai 03 supaya semua angka tetap nyambung.
- Data pasien asli dari klinik tidak boleh diunggah ke repositori atau dipakai tanpa izin dari PIC, dan identitas pasiennya harus disamarkan dulu.
