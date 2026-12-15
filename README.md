# Dentalife Scheduling — versi kosong

## Menjalankan pratinjau
Gunakan Node.js 24.12+ sesuai kebutuhan dependency Firebase pada lockfile.

```sh
npm ci
npm run dev
```

Buka URL Vite yang muncul. Tanpa konfigurasi database, aplikasi membuka dashboard Admin dalam mode pratinjau, tanpa login, tanpa data dokter/pasien/janji, tanpa akun demo, dan tanpa penyimpanan. Navigasi dan desain dipertahankan. Formulir dapat dilihat tetapi penyimpanan tidak tersedia. Mode ini tidak membaca data localStorage dari versi lama.

## Menyambungkan Firebase baru nanti
1. Buat project Firebase baru dan aplikasi Web, aktifkan Firestore (production mode) dan Authentication Email/Password.
2. Salin `.env.example` ke `.env.local`, isi empat nilai konfigurasi aplikasi Web yang baru. Jangan gunakan konfigurasi project lama. Restart Vite.
3. Deploy `firestore.rules` ke project baru yang dipilih dengan benar. Jangan gunakan aturan publik. Pastikan project target sebelum deploy.
4. Buat akun admin di Firebase Authentication, kemudian dokumen `staff/{UID}` melalui console dengan `role: "admin"`, `name`, dan opsional `initials`. Login akan aktif pada mode Firebase.
5. Saat siap memasukkan dokter sungguhan, buat dokumen `doctors/{doctorId}` berisi `name`, `shortName`, `initials`, `specialization`, `room`, `roomShort`, `practiceHours`, `isByCall` (boolean). ID hanya huruf, angka, underscore, atau strip. Untuk akun dokter, buat akun Authentication dan dokumen `staff/{UID}` dengan `role: "doctor"`, `doctorId` yang sama dengan ID dokumen dokter, dan opsional `name`.
6. Aplikasi memakai `appointments` dan `bookedDays` untuk janji dan reservasi. Collection baru muncul ketika dokumen pertama disimpan. Riwayat pasien dan analitik dihitung dari janji; collection terpisah pada contoh database lama (patients, services, appointment_history, doctor_schedules, users) belum diintegrasikan.

Tidak ada kredensial Firebase atau data operasional lama di paket. Jangan masukkan data pasien nyata sebelum aturan dan akses diverifikasi.

## Pengujian
`npm test` menjalankan uji utilitas kosong dan fixture terisolasi. `scripts/seed-emulators.mjs` hanya membuat akun/dokter uji pada emulator localhost apabila dijalankan manual; tidak digunakan saat menjalankan aplikasi. `tests/firebase.integration.mjs` membutuhkan emulator yang aktif dan fixture tersebut. Jangan gunakan fixture untuk Firebase produksi.
