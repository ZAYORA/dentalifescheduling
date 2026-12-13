# Dentalife Scheduling — Starter

React + Vite (JavaScript) + Firebase Web SDK. Tidak berisi akun, data dummy, halaman admin/dokter, atau data pasien. Folder disiapkan untuk kerja kelompok.

## Jalankan (Windows PowerShell)

Ekstrak isi ZIP ke root repository `dentalifescheduling` yang sudah di-clone, di samping folder `.git` (jangan hapus `.git`). Kemudian buka terminal di root repository.

```powershell
npm.cmd install
npm.cmd run dev
```

Buka URL localhost yang ditampilkan Vite. Untuk build: `npm.cmd run build`.

## Konfigurasi Firebase

1. Di Firebase Console, buka Project settings > General > Your apps, pilih aplikasi Web.
2. Salin `.env.example` menjadi `.env.local` (`Copy-Item .env.example .env.local` di PowerShell).
3. Buka `.env.local` dan isi API key dan app ID dari SDK configuration. Cocokkan juga semua nilai lainnya.
4. Restart Vite setelah mengubah env.
5. `src/services/firebase.js` mengekspor `app`, `auth`, dan `db`. Ketika config belum lengkap, ketiganya bernilai `null`. Cek sebelum menggunakan.
6. Aktifkan Email/Password di Authentication dan buat Firestore Standard dalam Production mode ketika diperlukan. Jangan gunakan data pasien nyata sebelum aturan akses sesuai peran siap.

File `firestore.rules` hanya contoh aturan deny-all awal, tidak otomatis terpasang pada Firebase. Aplikasi tidak membaca atau menulis data. Status konfigurasi di halaman bukan tes koneksi server.

Variabel `VITE_` masuk ke bundle browser; konfigurasi Firebase Web bukan kredensial server. Jangan memasukkan private key, service account, atau password ke variabel tersebut. `.env.local` tidak ikut Git. Setiap anggota dapat mengambil konfigurasi Web dari project Firebase bersama.

## GitHub

```powershell
git add .
git commit -m "Initialize React Vite Firebase starter"
git branch -M main
git push -u origin main
```

Perintah ini digunakan pada repository baru yang benar-benar kosong. Tidak perlu `git init` ulang. Skema data, aturan akses berdasarkan role, dan UI dapat disepakati setelah data dummy diterima.
