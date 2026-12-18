import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCTORS, USERS, STANDARD_PRACTICE_SLOTS, createInitialAppointments, getLocalDateStr } from '../src/data/seedData.js';
import { addVisitDuration, formatRevisionSchedule, parseRevisionSchedule, APPOINTMENT_DURATIONS, appointmentDuration, defaultAppointmentDuration, computeClinicAnalytics, detectConflict, generatePracticeSlots, validateAppointmentInput, parseWhatsAppMessageLocal } from '../src/utils/scheduleUtils.js';

test('Tidak ada akun, dokter, atau janji bawaan', () => {
  assert.deepEqual(USERS, []);
  assert.deepEqual(DOCTORS, []);
  assert.deepEqual(createInitialAppointments(), []);
});
test('Analitik kosong menghasilkan nol tanpa jam tersibuk palsu', () => {
  const data = computeClinicAnalytics([], []);
  assert.equal(data.total, 0);
  assert.equal(data.cancellationRate, 0);
  assert.equal(data.busiestHour, null);
  assert.deepEqual(data.doctorWorkload, []);
  assert.deepEqual(data.peakHours, []);
});
test('Validasi menolak formulir kosong', () => {
  assert.equal(validateAppointmentInput({patientName:'', doctorId:'', date:'', startTime:'', endTime:'', purpose:''}).valid, false);
});
test('Deteksi bentrok tetap bekerja dengan fixture uji terisolasi', () => {
  const date = getLocalDateStr();
  const appointments = [{id:'test', doctorId:'test-doctor', date, startTime:'09:00', endTime:'09:45', status:'confirmed'}];
  assert.equal(detectConflict({appointments, doctorId:'test-doctor', date, startTime:'09:15', endTime:'10:00'}).hasConflict, true);
  assert.equal(detectConflict({appointments, doctorId:'other', date, startTime:'09:15', endTime:'10:00'}).hasConflict, false);
  assert.equal(detectConflict({appointments:[], doctorId:'test-doctor', date, startTime:'12:00', endTime:'12:45'}).hasConflict, true);
});
test('Ekstraktor menolak pesan kosong', () => {
  assert.equal(parseWhatsAppMessageLocal('', []).ok, false);
});

test('Semua slot 30 menit terlihat dari 09:00 sampai batas lembur 20:00', () => {
  const slots = generatePracticeSlots(30, 30, { includeUnavailable: true });
  assert.equal(slots.length, 22);
  assert.deepEqual(slots[0], { startTime: '09:00', endTime: '09:30', reason: '', isOvertime: false });
  assert.deepEqual(slots[1], { startTime: '09:30', endTime: '10:00', reason: '', isOvertime: false });
  assert.deepEqual(slots.at(-1), { startTime: '19:30', endTime: '20:00', reason: '', isOvertime: true });
  assert.equal(slots[6].reason, 'Istirahat');
  assert.equal(slots[7].reason, 'Istirahat');
  assert.equal(slots[8].startTime, '13:00');
  assert.equal(slots[8].reason, '');
  assert.equal(slots.find(s => s.startTime === '17:30').isOvertime, false);
  assert.equal(slots.find(s => s.startTime === '18:00').isOvertime, true);
  assert.equal(slots.filter(s => s.isOvertime).length, 4);
});

test('Durasi 60 menit: slot yang melewati jam reguler ditandai lembur, batas 20:00 mutlak', () => {
  const slots = generatePracticeSlots(60, 30, { includeUnavailable: true });
  assert.equal(slots.length, 22);
  assert.equal(slots.find(s => s.startTime === '11:30').reason, 'Melewati jam istirahat');
  assert.deepEqual(slots.find(s => s.startTime === '17:30'), { startTime: '17:30', endTime: '18:30', reason: '', isOvertime: true });
  assert.equal(slots.at(-1).startTime, '19:30');
  assert.equal(slots.at(-1).reason, 'Melewati jam tutup');
  assert.equal(slots.at(-1).endTime, '');
  assert.deepEqual(generatePracticeSlots(60).at(-1), { startTime: '19:00', endTime: '20:00' });
});

test('Durasi kunjungan 60 dan 90 menit tidak melintasi jeda maupun batas lembur', () => {
  for (const duration of [15, 30, 60, 90, 120, 240]) {
    const slots = generatePracticeSlots(duration);
    for (const { startTime, endTime } of slots) {
      assert.ok(startTime >= '09:00' && endTime <= '20:00');
      assert.ok(endTime <= '12:00' || startTime >= '13:00');
    }
  }
  assert.deepEqual(generatePracticeSlots(60).at(-1), { startTime: '19:00', endTime: '20:00' });
  assert.deepEqual(generatePracticeSlots(90).at(-1), { startTime: '18:30', endTime: '20:00' });
  assert.deepEqual(generatePracticeSlots(421), []);
  assert.deepEqual(generatePracticeSlots(0), []);
});

test('Input manual sebelum buka, setelah tutup, dan saat istirahat ditolak', () => {
  const base = { patientName: 'Pasien Uji', doctorId: 'dokter-uji', date: '2026-12-18', purpose: 'Layanan uji' };
  for (const [startTime, endTime] of [['08:45','09:15'], ['19:30','20:15'], ['11:45','12:15'], ['12:15','12:30'], ['09:60','10:30']]) {
    assert.equal(validateAppointmentInput({ ...base, startTime, endTime }).valid, false);
    assert.equal(detectConflict({ ...base, appointments: [], startTime, endTime }).hasConflict, true);
  }
  assert.equal(validateAppointmentInput({ ...base, startTime: '19:00', endTime: '20:00' }).valid, true);
});

test('Slot dokter yang terisi dinonaktifkan, tetapi dokter atau tanggal lain tetap bebas', () => {
  const slot = generatePracticeSlots(30)[1];
  const base = { doctorId: 'dokter-uji', date: '2026-12-18', ...slot };
  const appointments = [{ id: 'janji-uji', doctorId: 'dokter-uji', date: '2026-12-18', startTime: '09:30', endTime: '10:00', patientName: 'Pasien Uji', status: 'confirmed' }];
  assert.equal(detectConflict({ ...base, appointments }).hasConflict, true);
  assert.equal(detectConflict({ ...base, appointments, excludeId: 'janji-uji' }).hasConflict, false);
  assert.equal(detectConflict({ ...base, appointments, doctorId: 'dokter-lain' }).hasConflict, false);
  assert.equal(detectConflict({ ...base, appointments, date: '2026-12-19' }).hasConflict, false);
});

test('Durasi kunjungan hanya 30, 60, atau 90 menit dan dapat ditentukan terpisah dari master', () => {
  assert.deepEqual(APPOINTMENT_DURATIONS, [30, 60, 90]);
  assert.equal(defaultAppointmentDuration(45), 30);
  assert.equal(defaultAppointmentDuration(60), 60);
  assert.equal(defaultAppointmentDuration(NaN), 30);
  const base = { patientName: 'Pasien Uji', doctorId: 'dokter-uji', date: '2026-12-18', purpose: 'Layanan uji' };
  for (const [startTime, endTime, minutes] of [['09:00','09:30',30], ['09:00','10:00',60], ['09:00','10:30',90], ['09:15','09:45',30]]) {
    assert.equal(appointmentDuration(startTime, endTime), minutes);
    assert.equal(validateAppointmentInput({ ...base, startTime, endTime }).valid, true);
  }
  assert.equal(validateAppointmentInput({ ...base, startTime: '09:00', endTime: '09:45' }).valid, false);
  assert.equal(validateAppointmentInput({ ...base, startTime: '09:00', endTime: '11:00' }).valid, false);
});

test('Janji 60/90 menit mengisi seluruh slot dokter; overlap 15 menit tidak diizinkan lagi', () => {
  const base = { doctorId: 'dokter-uji', date: '2026-12-18' };
  const appointments = [{ id: '1', ...base, startTime: '09:00', endTime: '10:30', status: 'confirmed', patientName: 'Pasien Uji' }];
  for (const startTime of ['09:00', '09:30', '10:00']) {
    const slot = generatePracticeSlots(30).find(s => s.startTime === startTime);
    assert.equal(detectConflict({ ...base, appointments, ...slot }).hasConflict, true);
  }
  assert.equal(detectConflict({ ...base, appointments, startTime: '10:30', endTime: '11:00' }).hasConflict, false);
  assert.equal(detectConflict({ ...base, appointments, doctorId: 'dokter-lain', startTime: '09:30', endTime: '10:00' }).hasConflict, false);
  // Slot kalender tetap konsisten sampai batas lembur.
  assert.equal(STANDARD_PRACTICE_SLOTS.length, 20);
  assert.deepEqual(STANDARD_PRACTICE_SLOTS.at(-1), { startTime: '19:30', endTime: '20:00' });
});

test('FO dapat mengirim usulan tanggal dan slot dengan alasan tanpa mengubah jadwal asli', () => {
  const original = { id: 'janji-uji', date: '2026-12-18', startTime: '09:00', endTime: '10:00', status: 'pending' };
  const message = formatRevisionSchedule({ date: '2026-12-19', startTime: '15:30', duration: 60 }, 'Pasien meminta perubahan waktu.');
  assert.equal(message, 'Usulan jadwal FO: 19/12/2026 · 15:30–16:30 WIB (60 menit).\nAlasan: Pasien meminta perubahan waktu.');
  assert.deepEqual(parseRevisionSchedule(message), { date: '2026-12-19', startTime: '15:30', endTime: '16:30', duration: 60 });
  assert.equal(original.date, '2026-12-18');
  assert.equal(original.status, 'pending');
  assert.equal(parseRevisionSchedule('Alasan lama tanpa usulan jadwal'), null);
});

test('Usulan jadwal tidak boleh melintasi istirahat, jam tutup, atau tanggal tidak valid', () => {
  assert.equal(addVisitDuration('09:15', 90), '10:45');
  assert.equal(addVisitDuration('09:00', 45), '');
  for (const data of [
    { date: '2026-12-19', startTime: '11:30', duration: 60 },
    { date: '2026-12-19', startTime: '19:30', duration: 60 },
    { date: '2026-12-19', startTime: '08:30', duration: 30 },
    { date: '2026-02-30', startTime: '10:00', duration: 30 },
    { date: '2026-12-19', startTime: '13:00', duration: 45 }
  ]) assert.throws(() => formatRevisionSchedule(data, 'Uji'), /Usulan jadwal tidak valid/);
  assert.equal(parseRevisionSchedule('Usulan jadwal FO: 19/12/2026 · 11:30–12:30 WIB (60 menit).\nAlasan: Uji'), null);
  assert.equal(parseRevisionSchedule('Usulan jadwal FO: 19/12/2026 · 10:00–11:00 WIB (30 menit).\nAlasan: Uji'), null);
});

test('Usulan tetap harus diperiksa terhadap bentrok terkini sebelum pengajuan ulang', () => {
  const choice = parseRevisionSchedule(formatRevisionSchedule({ date: '2026-12-19', startTime: '13:00', duration: 90 }, 'Uji'));
  const confirmed = { id: 'lain', doctorId: 'doc-1', date: '2026-12-19', startTime: '14:00', endTime: '14:30', status: 'confirmed' };
  assert.equal(detectConflict({ ...choice, doctorId: 'doc-1', appointments: [confirmed] }).hasConflict, true);
  assert.equal(detectConflict({ ...choice, doctorId: 'doc-2', appointments: [confirmed] }).hasConflict, false);
});
