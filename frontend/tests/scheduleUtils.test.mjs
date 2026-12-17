import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCTORS, USERS, createInitialAppointments, getLocalDateStr } from '../src/data/seedData.js';
import { computeClinicAnalytics, detectConflict, validateAppointmentInput, parseWhatsAppMessageLocal } from '../src/utils/scheduleUtils.js';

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
