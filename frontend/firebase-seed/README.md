# Seed Firestore Dentalife

Skrip ini mengisi Cloud Firestore project `dentalife-scheduling` dengan **data dummy lama** dari `data-science/data/janji_dummy.csv`. Struktur koleksinya mengikuti ERD: `users`, `doctors`, `doctor_schedules`, `services`, `patients`, `appointments`, dan `appointment_history`. Karena datanya sama dengan yang dipakai notebook dan dasbor DS, angka di halaman Analitik aplikasi nanti akan cocok dengan analisis DS (920 janji sampai 2 Desember 2026, tingkat batal 12,6%).

## Isi data

| Koleksi | Jumlah | Keterangan |
|---|---|---|
| `users` | 6 | 1 admin dan 5 dokter. ID dokumen sama dengan UID akun Firebase Authentication |
| `doctors` | 5 | Dokter D1–D5 di data lama dipasangkan ke dokter aplikasi (lihat `DOKTER` di `seed.js`) |
| `doctor_schedules` | 14 | Jadwal praktik sama dengan asumsi data lama. `hari`: 1 = Senin sampai 7 = Minggu |
| `services` | 13 | 13 jenis keperluan dengan durasi 30–90 menit |
| `patients` | 316 | Nama dari data lama, field lain (no. RM, WhatsApp, dan sebagainya) dibuat sebagai dummy |
| `appointments` | 978 | 1.002 janji lama dikurangi 24 baris uji bentrok |
| `appointment_history` | 1.521 | Dibuat otomatis dari status tiap janji |

Koleksi `appointment_predictions` dan `genai_history` tidak diisi. Keduanya terisi nanti dari fitur model DS dan draf pesan AE.

## Cara menjalankan

1. Pasang Node.js, lalu dari folder ini jalankan `npm install`.
2. Unduh kunci service account dari Firebase Console → Project settings → Service accounts → **Generate new private key**. Simpan sebagai `serviceAccountKey.json` di folder ini. **File ini tidak boleh di-push ke GitHub** (sudah ada di `.gitignore`).
3. Cek hasil konversi dulu tanpa menulis apa pun ke Firebase:

   ```powershell
   npm run cek
   ```

4. Isi password akun demo lewat variabel lingkungan, lalu jalankan seed. Perintah ini **menghapus isi 7 koleksi di atas** sebelum menulis data baru, supaya tidak tercampur dengan data dummy sebelumnya.

   ```powershell
   $env:SEED_PASSWORD="isi-password-minimal-8-karakter"
   npm run seed
   ```

5. Setelah selesai, hapus kunci service account yang tadi dipakai di Firebase Console, lalu buat yang baru kalau masih dibutuhkan.

## Yang perlu disepakati dengan tim

- **Nama status.** Saat ini memakai `terkonfirmasi`, `dibatalkan`, `menunggu`, dan `perlu_penyesuaian` (lihat `STATUS` di `seed.js`). Samakan dengan kode front-end sebelum dijalankan.
- **Padanan dokter.** D4 di data lama adalah dokter bedah mulut, sedangkan di aplikasi tidak ada dokter bedah mulut, jadi sementara dipasangkan ke `doc_pros`. Padanan ini bisa diubah di bagian `DOKTER`.
- **Durasi janji.** Janji punya durasi 30, 45, 60, atau 90 menit. Pastikan tampilan kalender bisa menampilkan durasi selain 45 menit.
- **Hari Minggu.** Data lama tidak memiliki jadwal di hari Minggu.
- **Rentang tanggal.** Data berakhir pada 19 Desember 2026, dan setelah 2 Desember jumlah janjinya sudah sedikit.
