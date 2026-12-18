// Helper tanggal relatif terhadap hari ini agar data demo selalu tampil relevan
export function getLocalDateStr(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const CLINIC_INFO = {
  name: 'Klinik Gigi Dentalife',
  branch: 'Dentalife Grand Harvest',
  address: 'Ruko HD-27 Grand Harvest, Surabaya',
  breakStart: '12:00',
  breakEnd: '13:00',
  breakLabel: 'Jam Istirahat & Sterilisasi Instrumen Medis',
  practiceStart: '09:00',
  practiceEnd: '18:00',
  overtimeEnd: '20:00',
};

// Daftar dokter berasal dari Firestore, bukan data bawaan.
export const USERS = [];
export let DOCTORS = [];
export function setDoctors(items) { DOCTORS = items; }

// Kisi kalender praktik 30 menit, termasuk lembur; istirahat tidak dapat dipesan.
const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const toTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const openMinutes = toMinutes(CLINIC_INFO.practiceStart);
const endMinutes = toMinutes(CLINIC_INFO.overtimeEnd);
const breakStart = toMinutes(CLINIC_INFO.breakStart);
const breakEnd = toMinutes(CLINIC_INFO.breakEnd);
export const STANDARD_PRACTICE_SLOTS = Array.from(
  { length: Math.floor((endMinutes - openMinutes) / 30) },
  (_, index) => openMinutes + index * 30
).filter(start => start + 30 <= breakStart || start >= breakEnd)
 .map(start => ({ startTime: toTime(start), endTime: toTime(start + 30) }));

export function createInitialAppointments() { return []; }
