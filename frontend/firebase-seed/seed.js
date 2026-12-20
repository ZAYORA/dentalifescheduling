/**
 * Seed Firestore Dentalife dari data dummy lama (data-science/data/janji_dummy.csv).
 * Struktur koleksi mengikuti ERD: users, doctors, doctor_schedules, services,
 * patients, appointments, appointment_history.
 *
 * Cara pakai (lihat README.md):
 *   node seed.js --cek                   -> hanya mengecek hasil konversi, TIDAK menulis ke Firebase
 *   node seed.js --hapus-dulu            -> hapus isi 7 koleksi lama, lalu tulis data baru
 *   node seed.js                         -> tulis data baru tanpa menghapus (dokumen lama tetap ada)
 * Opsi tambahan:
 *   --csv path/ke/janji_dummy.csv        -> lokasi CSV (bawaan: janji_dummy.csv di folder ini)
 *   --jumlah 60                          -> jumlah janji temu yang diambil dari CSV (bawaan: 60)
 *   --pasien 30                          -> jumlah pasien yang diambil (bawaan: 30)
 *   --jumlah 0                           -> ambil SEMUA baris CSV (tidak disarankan, kuota Firebase cepat habis)
 *
 * Password akun dibaca dari variabel lingkungan SEED_PASSWORD (tidak ditulis di kode).
 */
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const MODE_CEK = args.includes("--cek");
const HAPUS_DULU = args.includes("--hapus-dulu");
const nilaiArg = (nama, bawaan) => (args.includes(nama) ? args[args.indexOf(nama) + 1] : bawaan);
const CSV_PATH = nilaiArg("--csv", path.join(__dirname, "janji_dummy.csv"));
const JUMLAH_JANJI = Number(nilaiArg("--jumlah", 60));    // 60 janji temu (sesuai rekomendasi demo)
const JUMLAH_PASIEN = Number(nilaiArg("--pasien", 30));   // 30 pasien
if (!Number.isInteger(JUMLAH_JANJI) || JUMLAH_JANJI < 0 || !Number.isInteger(JUMLAH_PASIEN) || JUMLAH_PASIEN < 1) {
  console.error("Nilai --jumlah dan --pasien harus bilangan bulat (--jumlah 0 = ambil semua).");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1. Pengaturan padanan (ubah di sini kalau tim sepakat lain)
// ---------------------------------------------------------------------------

// Akun login. Document ID koleksi users = UID Firebase Authentication.
const USERS = [
  { uid: "admin_fo", email: "admin@dentalife.test", username: "admin_fo", role: "admin" },
  { uid: "dokter_nadhifa", email: "nadhifa@dentalife.test", username: "nadhifa", role: "dokter" },
  { uid: "dokter_pradita", email: "pradita@dentalife.test", username: "pradita", role: "dokter" },
  { uid: "dokter_natasya", email: "natasya@dentalife.test", username: "natasya", role: "dokter" },
  { uid: "dokter_ort", email: "ort@dentalife.test", username: "sp_ort", role: "dokter" },
  { uid: "dokter_pros", email: "pros@dentalife.test", username: "sp_pros", role: "dokter" },
];

// Dokter di data lama (D1-D5) -> dokter di aplikasi.
// Dipasangkan berdasarkan kemiripan bidang. D4 (Bedah Mulut) tidak punya padanan yang pas.
const DOKTER = {
  D1: { id: "doc_nadhifa", id_user: "dokter_nadhifa", nama_dokter: "drg. Nadhifa Salma", spesialisasi: "Dokter Gigi Umum" },
  D2: { id: "doc_ort", id_user: "dokter_ort", nama_dokter: "drg. Sp. Ort (by call)", spesialisasi: "Ortodonti" },
  D3: { id: "doc_natasya", id_user: "dokter_natasya", nama_dokter: "drg. Natasya Oktaviani P.", spesialisasi: "Dokter Gigi Umum" },
  D4: { id: "doc_pros", id_user: "dokter_pros", nama_dokter: "drg. Sp. Pros (by call)", spesialisasi: "Prostodonti" },
  D5: { id: "doc_pradita", id_user: "dokter_pradita", nama_dokter: "drg. Pradita A. K.", spesialisasi: "Kedokteran Gigi Anak (Sp. KGA)" },
};

// Jadwal praktik sama dengan asumsi data lama (notebook 01). hari: 1 = Senin ... 7 = Minggu.
const JADWAL_PRAKTIK = {
  D1: { hari: [1, 3, 5], jam_mulai: "09:00", jam_selesai: "17:00" },
  D2: { hari: [2, 4, 6], jam_mulai: "13:00", jam_selesai: "20:00" },
  D3: { hari: [1, 4, 6], jam_mulai: "09:00", jam_selesai: "16:00" },
  D4: { hari: [2, 5], jam_mulai: "10:00", jam_selesai: "18:00" },
  D5: { hari: [1, 3, 6], jam_mulai: "10:00", jam_selesai: "17:00" },
};

// Keperluan di data lama -> koleksi services (durasi sama dengan data lama).
const LAYANAN = {
  "Konsultasi": { id: "svc_konsultasi", durasi_menit: 30 },
  "Scaling": { id: "svc_scaling", durasi_menit: 60 },
  "Tambal gigi": { id: "svc_tambal", durasi_menit: 60 },
  "Pencabutan gigi": { id: "svc_pencabutan", durasi_menit: 45 },
  "Kontrol behel": { id: "svc_kontrol_behel", durasi_menit: 30 },
  "Pemasangan behel": { id: "svc_pemasangan_behel", durasi_menit: 90 },
  "Pelepasan behel": { id: "svc_pelepasan_behel", durasi_menit: 60 },
  "Perawatan saluran akar": { id: "svc_psa", durasi_menit: 90 },
  "Bleaching": { id: "svc_bleaching", durasi_menit: 90 },
  "Odontektomi": { id: "svc_odontektomi", durasi_menit: 90 },
  "Pemeriksaan gigi anak": { id: "svc_periksa_gigi_anak", durasi_menit: 30 },
  "Tambal gigi anak": { id: "svc_tambal_gigi_anak", durasi_menit: 45 },
  "Aplikasi fluoride": { id: "svc_fluoride", durasi_menit: 30 },
};

// Status data lama -> status di Firebase. Samakan dengan kode front-end sebelum dijalankan.
const STATUS = {
  terkonfirmasi: "terkonfirmasi",
  dibatalkan: "dibatalkan",
  menunggu_persetujuan: "menunggu",
  perlu_penyesuaian: "perlu_penyesuaian",
};

const KELUHAN = {
  "Konsultasi": ["Gigi terasa ngilu", "Ingin cek kondisi gigi", "Gusi bengkak"],
  "Scaling": ["Karang gigi", "Gusi mudah berdarah"],
  "Tambal gigi": ["Gigi berlubang", "Tambalan lama lepas"],
  "Pencabutan gigi": ["Gigi goyang", "Gigi sakit dan rusak parah"],
  "Kontrol behel": ["Kontrol rutin behel"],
  "Pemasangan behel": ["Gigi tidak rata"],
  "Pelepasan behel": ["Perawatan behel selesai"],
  "Perawatan saluran akar": ["Sakit gigi berdenyut", "Gigi berlubang dalam"],
  "Bleaching": ["Ingin memutihkan gigi"],
  "Odontektomi": ["Gigi bungsu tumbuh miring"],
  "Pemeriksaan gigi anak": ["Pemeriksaan rutin anak"],
  "Tambal gigi anak": ["Gigi anak berlubang"],
  "Aplikasi fluoride": ["Pencegahan gigi berlubang pada anak"],
};
const LAYANAN_ANAK = new Set(["Pemeriksaan gigi anak", "Tambal gigi anak", "Aplikasi fluoride"]);

// ---------------------------------------------------------------------------
// 2. Fungsi bantu
// ---------------------------------------------------------------------------
function acak(seed) { // mulberry32: hasil selalu sama setiap kali dijalankan
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = acak(42);
const pilih = (arr) => arr[Math.floor(rand() * arr.length)];
const pad = (n, w = 2) => String(n).padStart(w, "0");

function bacaCsv(file) {
  const teks = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
  const baris = [];
  let kolom = [], nilai = "", dalamKutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (dalamKutip) {
      if (c === '"' && teks[i + 1] === '"') { nilai += '"'; i++; }
      else if (c === '"') dalamKutip = false;
      else nilai += c;
    } else if (c === '"') dalamKutip = true;
    else if (c === ",") { kolom.push(nilai); nilai = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && teks[i + 1] === "\n") i++;
      kolom.push(nilai); nilai = "";
      if (kolom.some((v) => v !== "")) baris.push(kolom);
      kolom = [];
    } else nilai += c;
  }
  if (nilai !== "" || kolom.length) { kolom.push(nilai); baris.push(kolom); }
  const [header, ...isi] = baris;
  return isi.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

// Waktu WIB (UTC+7) -> objek Date
const wib = (tanggal, jam = "00:00") => new Date(`${tanggal}T${jam}:00+07:00`);
const tambahMenit = (d, m) => new Date(d.getTime() + m * 60000);
const tambahHari = (tanggal, n) => {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const menitDari = (jam) => Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3, 5));
const keJam = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// Ambil sebagian baris CSV supaya jumlah dokumen di Firebase kecil.
// Cara kerja (hasil selalu sama setiap kali dijalankan):
//  1. Pilih `jumlahPasien` pasien secara acak (yang punya cukup banyak janji).
//  2. Setiap pasien terpilih pasti kebagian minimal 1 janji.
//  3. Sisanya diambil merata di sepanjang tanggal, sehingga proporsi status/dokter tetap mirip data asli.
function ambilSampel(janji, jumlah, jumlahPasien) {
  if (jumlah === 0 || jumlah >= janji.length) return janji;
  const r = acak(7);
  const acakArr = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const perPasien = new Map();
  for (const b of janji) {
    if (!perPasien.has(b.id_pasien)) perPasien.set(b.id_pasien, []);
    perPasien.get(b.id_pasien).push(b);
  }
  // Utamakan pasien dengan >= 2 janji supaya data terlihat wajar (ada pasien yang kembali)
  const urut = acakArr([...perPasien.keys()]);
  const kandidat = [...urut.filter((k) => perPasien.get(k).length >= 2), ...urut.filter((k) => perPasien.get(k).length < 2)];
  const terpilih = [];
  let pool = 0;
  for (const k of kandidat) {
    if (terpilih.length >= jumlahPasien && pool >= jumlah) break;
    terpilih.push(k);
    pool += perPasien.get(k).length;
  }
  const hasil = terpilih.map((k) => acakArr(perPasien.get(k))[0]);        // 1 janji per pasien
  const dipakai = new Set(hasil);
  const sisa = terpilih.flatMap((k) => perPasien.get(k)).filter((b) => !dipakai.has(b))
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.jam_mulai.localeCompare(b.jam_mulai));
  const butuh = Math.max(0, jumlah - hasil.length);
  if (sisa.length <= butuh) hasil.push(...sisa);
  else for (let i = 0; i < butuh; i++) hasil.push(sisa[Math.floor(((i + 0.5) * sisa.length) / butuh)]);
  return hasil.slice(0, jumlah).sort((a, b) => a.id_janji.localeCompare(b.id_janji));
}

// ---------------------------------------------------------------------------
// 3. Konversi data lama
// ---------------------------------------------------------------------------
function susunData() {
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`File ${CSV_PATH} tidak ditemukan. Salin janji_dummy.csv dari data-science/data/ repo lama.`);
  }
  const semua = bacaCsv(CSV_PATH);
  // Baris uji bentrok tidak dimasukkan supaya kalender aplikasi tidak menampilkan jadwal bertumpuk
  const tanpaBentrok = semua.filter((r) => r.catatan_dummy !== "bentrok_sengaja");
  const janji = ambilSampel(tanpaBentrok, JUMLAH_JANJI, JUMLAH_PASIEN);

  const users = USERS.map((u) => ({ id: u.uid, username: u.username, role: u.role, is_active: true }));
  const doctors = Object.values(DOKTER).map(({ id, ...d }) => ({ id, ...d }));

  const doctor_schedules = [];
  for (const [kode, j] of Object.entries(JADWAL_PRAKTIK)) {
    for (const hari of j.hari) {
      doctor_schedules.push({ id: `${DOKTER[kode].id}_h${hari}`, id_dokter: DOKTER[kode].id, hari,
        jam_mulai: j.jam_mulai, jam_selesai: j.jam_selesai });
    }
  }

  const services = Object.entries(LAYANAN).map(([nama, l]) => ({
    id: l.id, nama_layanan: nama, durasi_menit: l.durasi_menit, is_active: true,
  }));

  // Pasien: diambil dari id_pasien & nama_pasien data lama, field lain dibuat sebagai dummy
  const pasienMap = new Map();
  for (const r of janji) {
    if (!pasienMap.has(r.id_pasien)) pasienMap.set(r.id_pasien, { nama: r.nama_pasien, anak: true });
    if (!LAYANAN_ANAK.has(r.keperluan)) pasienMap.get(r.id_pasien).anak = false;
  }
  const idPasien = (kode) => `pas_${pad(Number(kode.slice(1)), 3)}`;
  const patients = [...pasienMap.entries()].sort().map(([kode, p]) => {
    const nomor = Number(kode.slice(1));
    const tahun = p.anak ? 2013 + Math.floor(rand() * 9) : 1965 + Math.floor(rand() * 42);
    return {
      id: idPasien(kode), no_rm: `RM-${pad(nomor, 4)}`, nama_pasien: p.nama,
      tanggal_lahir: `${tahun}-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}`,
      no_whatsapp: `0812${pad(nomor, 8)}`, jenis_kelamin: rand() < 0.5 ? "L" : "P",
      riwayat_alergi: rand() < 0.9 ? "Tidak ada" : pilih(["Penisilin", "Lateks"]),
      alamat_domisili: pilih(["Surabaya", "Sidoarjo", "Gresik"]),
    };
  });

  const appointments = [], appointment_history = [];
  for (const r of janji) {
    const dok = DOKTER[r.id_dokter];
    const layanan = LAYANAN[r.keperluan];
    if (!dok || !layanan) throw new Error(`Dokter/keperluan tidak dikenal di ${r.id_janji}`);
    const status = STATUS[r.status];
    if (!status) throw new Error(`Status tidak dikenal di ${r.id_janji}: ${r.status}`);

    const id = `apt_${r.id_janji.slice(1)}`;                 // J0001 -> apt_0001
    const pencatat = r.asal_pencatatan === "admin" ? "admin_fo" : dok.id_user;
    const lead = Number(r.lead_time_hari);

    // Waktu janji dibuat: tanggal dari data lama, jam acak 08.00-19.59 (selalu sebelum jam janji)
    let menitBuat = 8 * 60 + Math.floor(rand() * 12 * 60);
    if (lead === 0) menitBuat = Math.max(7 * 60, menitDari(r.jam_mulai) - 60 - Math.floor(rand() * 120));
    const dibuat = wib(r.tanggal_dibuat, keJam(menitBuat));
    const mulaiJanji = wib(r.tanggal, r.jam_mulai);

    appointments.push({
      id, id_pasien: idPasien(r.id_pasien), id_dokter: dok.id, id_layanan: layanan.id, id_user_pencatat: pencatat,
      nama_pasien: r.nama_pasien, nama_dokter: dok.nama_dokter,
      tanggal_dibuat: dibuat, tanggal: r.tanggal, jam_mulai: r.jam_mulai, jam_selesai: r.jam_selesai,
      durasi_menit: Number(r.durasi_menit), pasien_baru: r.pasien_baru === "ya", status,
      asal_pencatatan: r.asal_pencatatan, alasan_batal: r.alasan_batal || "",
      alasan_penyesuaian: status === "perlu_penyesuaian" ? "Jam yang diajukan sudah terisi, mohon pilih jam lain" : "",
      catatan_keluhan: pilih(KELUHAN[r.keperluan]), catatan_dummy: "data dummy",
    });

    // Riwayat perubahan status, urut waktu dan selalu sebelum jam janji
    let n = 0, waktu = dibuat;
    const catat = (aksi, sebelum, sesudah, oleh, ket, jedaMenit) => {
      n++;
      waktu = tambahMenit(waktu, jedaMenit);
      if (waktu >= mulaiJanji) waktu = tambahMenit(mulaiJanji, -5 * (5 - Math.min(n, 4)));
      appointment_history.push({ id: `his_${id}_${n}`, id_janji: id, id_user: oleh, aksi,
        status_sebelum: sebelum, status_sesudah: sesudah, keterangan: ket, created_at: waktu });
    };
    if (r.asal_pencatatan === "admin") {
      catat("buat", "", "terkonfirmasi", "admin_fo", "Janji dibuat admin", 0);
    } else {
      catat("ajukan", "", "menunggu", dok.id_user, "Pengajuan dari dokter", 0);
      if (status === "perlu_penyesuaian") {
        catat("minta_penyesuaian", "menunggu", "perlu_penyesuaian", "admin_fo",
          "Jam yang diajukan sudah terisi, mohon pilih jam lain", 30 + Math.floor(rand() * 180));
      } else if (status !== "menunggu") {
        catat("setujui", "menunggu", "terkonfirmasi", "admin_fo", "Disetujui admin", 30 + Math.floor(rand() * 180));
      }
    }
    if (status === "dibatalkan") {
      const hariBatal = lead >= 2 ? Math.floor(rand() * lead) : 0;           // dibatalkan di antara hari dibuat dan hari-H
      const kandidat = wib(tambahHari(r.tanggal_dibuat, hariBatal), keJam(9 * 60 + Math.floor(rand() * 8 * 60)));
      const jeda = Math.max(60, Math.round((kandidat - waktu) / 60000));
      catat("batal", "terkonfirmasi", "dibatalkan", "admin_fo", r.alasan_batal, jeda);
    }
  }

  return { users, doctors, doctor_schedules, services, patients, appointments, appointment_history,
    _info: { baris_csv: semua.length, dilewati_uji_bentrok: semua.length - tanpaBentrok.length,
      tidak_diambil: tanpaBentrok.length - janji.length } };
}

const KOLEKSI_DATA = ["users", "doctors", "doctor_schedules", "services", "patients", "appointments", "appointment_history"];

// ---------------------------------------------------------------------------
// 4. Ringkasan untuk mode --cek
// ---------------------------------------------------------------------------
function ringkas(data) {
  const apt = data.appointments;
  const hitung = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
  const final = apt.filter((a) => a.tanggal <= "2026-12-02");
  const lead = apt.map((a) => Math.round((wib(a.tanggal) - wib(a.tanggal_dibuat.toISOString().slice(0, 10))) / 864e5));
  const urutRiwayat = data.appointment_history.every((h, i, arr) =>
    i === 0 || arr[i - 1].id_janji !== h.id_janji || arr[i - 1].created_at <= h.created_at);
  const sebelumJanji = data.appointment_history.every((h) => {
    const a = apt.find((x) => x.id === h.id_janji);
    return h.created_at < wib(a.tanggal, a.jam_mulai);
  });
  console.log("=== Ringkasan hasil konversi (belum ada yang ditulis ke Firebase) ===");
  console.log(`Baris CSV: ${data._info.baris_csv} | baris uji bentrok dilewati: ${data._info.dilewati_uji_bentrok} | tidak diambil karena --jumlah: ${data._info.tidak_diambil}`);
  console.log(`TOTAL dokumen yang akan ditulis: ${KOLEKSI_DATA.reduce((n, k) => n + data[k].length, 0)}`);
  for (const k of KOLEKSI_DATA) {
    console.log(`- ${k}: ${data[k].length} dokumen`);
  }
  console.log("Status janji:", hitung(apt, (a) => a.status));
  console.log("Janji per dokter:", hitung(apt, (a) => a.id_dokter));
  console.log(`Janji s.d. 2 Des 2026: ${final.length}, dibatalkan ${final.filter((a) => a.status === "dibatalkan").length} ` +
    `(${final.length ? (100 * final.filter((a) => a.status === "dibatalkan").length / final.length).toFixed(1) : "0.0"}%)`);
  console.log(`Rentang tanggal janji: ${apt.map((a) => a.tanggal).sort()[0]} s.d. ${apt.map((a) => a.tanggal).sort().slice(-1)[0]}`);
  console.log(`Pasien baru: ${apt.filter((a) => a.pasien_baru).length} janji | lead time ${Math.min(...lead)}-${Math.max(...lead)} hari`);
  console.log(`Riwayat urut waktu: ${urutRiwayat} | semua riwayat sebelum jam janji: ${sebelumJanji}`);
  console.log("Contoh appointments:", JSON.stringify(apt[0]));
  console.log("Contoh appointment_history:", JSON.stringify(data.appointment_history[0]));
}

// ---------------------------------------------------------------------------
// 5. Tulis ke Firebase
// ---------------------------------------------------------------------------
async function tulisFirebase(data) {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("Isi dulu variabel SEED_PASSWORD (minimal 8 karakter). Lihat README.md.");
  }
  const { initializeApp, cert } = require("firebase-admin/app");
  const { getFirestore, Timestamp } = require("firebase-admin/firestore");
  const { getAuth } = require("firebase-admin/auth");
  const serviceAccount = require("./serviceAccountKey.json");

  initializeApp({ credential: cert(serviceAccount) });
  const db = getFirestore();
  const auth = getAuth();
  const KOLEKSI = KOLEKSI_DATA;

  // Commit dengan percobaan ulang kalau Firebase sedang membatasi kecepatan/kuota sesaat
  const komit = async (buatBatch) => {
    for (let percobaan = 1; ; percobaan++) {
      try { return await buatBatch().commit(); }
      catch (e) {
        const sementara = /RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|ABORTED/.test(`${e.code} ${e.message}`);
        if (!sementara || percobaan >= 4) throw e;
        console.log(`  (Firebase membatasi, coba lagi dalam ${3 * percobaan} detik...)`);
        await new Promise((res) => setTimeout(res, 3000 * percobaan));
      }
    }
  };

  if (HAPUS_DULU) {
    for (const nama of KOLEKSI) {
      let total = 0;
      for (;;) {
        const snap = await db.collection(nama).limit(200).get();
        if (snap.empty) break;
        await komit(() => {
          const batch = db.batch();
          snap.docs.forEach((d) => batch.delete(d.ref));
          return batch;
        });
        total += snap.size;
      }
      console.log(`- ${nama}: ${total} dokumen lama dihapus`);
    }
  }

  // Akun Authentication (UID = ID dokumen users)
  for (const u of USERS) {
    try {
      await auth.createUser({ uid: u.uid, email: u.email, password });
    } catch (e) {
      if (e.code === "auth/uid-already-exists") await auth.updateUser(u.uid, { email: u.email, password });
      else if (e.code !== "auth/email-already-exists") throw e;
      else console.log(`  (email ${u.email} sudah dipakai akun lain, dilewati)`);
    }
  }

  const keTimestamp = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) =>
    [k, v instanceof Date ? Timestamp.fromDate(v) : v]));

  for (const nama of KOLEKSI) {
    const items = data[nama];
    for (let i = 0; i < items.length; i += 200) {
      await komit(() => {
        const batch = db.batch();
        for (const { id, ...isi } of items.slice(i, i + 200)) batch.set(db.collection(nama).doc(id), keTimestamp(isi));
        return batch;
      });
    }
    console.log(`✓ ${nama}: ${items.length} dokumen`);
  }
  console.log("Selesai.");
}

// ---------------------------------------------------------------------------
const data = susunData();
if (MODE_CEK) {
  ringkas(data);
} else {
  ringkas(data);
  tulisFirebase(data).catch((e) => { console.error("Gagal:", e.message); process.exit(1); });
}