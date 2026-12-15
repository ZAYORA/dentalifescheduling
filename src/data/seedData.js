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
  practiceEnd: '17:00',
};

// Daftar dokter berasal dari Firestore, bukan data bawaan.
export const USERS = [];
export let DOCTORS = [];
export function setDoctors(items) { DOCTORS = items; }

// Standard 45-menit slot praktik reguler (jeda 12:00-13:00 istirahat & sterilisasi)
export const STANDARD_PRACTICE_SLOTS = [
  { startTime: '09:00', endTime: '09:45' },
  { startTime: '10:00', endTime: '10:45' },
  { startTime: '11:00', endTime: '11:45' },
  { startTime: '13:00', endTime: '13:45' },
  { startTime: '14:00', endTime: '14:45' },
  { startTime: '15:30', endTime: '16:15' },
];

export function createInitialAppointments() { return []; }
