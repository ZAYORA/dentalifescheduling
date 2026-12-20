import { CLINIC_INFO, STANDARD_PRACTICE_SLOTS } from '../data/seedData.js';

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const BULAN_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function parseDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr, delta) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return formatDateStr(d);
}

export function formatIndonesianDate(dateStr, { withDay = true, shortMonth = false } = {}) {
  if (!dateStr) return '-';
  const d = parseDateStr(dateStr);
  const dayName = HARI_ID[d.getDay()];
  const monthName = shortMonth ? BULAN_SHORT_ID[d.getMonth()] : BULAN_ID[d.getMonth()];
  const base = `${d.getDate()} ${monthName} ${d.getFullYear()}`;
  return withDay ? `${dayName}, ${base}` : base;
}

export function getWeekDates(anchorDateStr) {
  const anchor = parseDateStr(anchorDateStr);
  const dayOfWeek = anchor.getDay(); // 0 = Min, 1 = Sen
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() + diffToMonday);

  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      dateStr: formatDateStr(d),
      dayName: HARI_ID[d.getDay()],
      shortLabel: `${d.getDate()} ${BULAN_SHORT_ID[d.getMonth()]}`,
    };
  });
}

export function timeToMinutes(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return NaN;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return NaN;
  return h * 60 + m;
}

export function timesOverlap(startA, endA, startB, endB) {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  if ([a1, a2, b1, b2].some(Number.isNaN)) return false;
  return a1 < b2 && b1 < a2;
}

// Interval 30 menit dari jam buka hingga batas lembur; durasi dipilih per kunjungan.
export function generatePracticeSlots(duration, interval = 30, { includeUnavailable = false } = {}) {
  if (!Number.isInteger(duration) || duration <= 0 ||
      !Number.isInteger(interval) || interval <= 0) return [];
  const opening = timeToMinutes(CLINIC_INFO.practiceStart);
  const regularClosing = timeToMinutes(CLINIC_INFO.practiceEnd);
  const closing = timeToMinutes(CLINIC_INFO.overtimeEnd);
  const breakStart = timeToMinutes(CLINIC_INFO.breakStart);
  const breakEnd = timeToMinutes(CLINIC_INFO.breakEnd);
  const toTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const slots = [];

  for (let start = opening; start < closing; start += interval) {
    const finish = start + duration;
    let reason = '';
    if (start >= breakStart && start < breakEnd) {
      reason = 'Istirahat';
    } else if (finish > closing) {
      reason = 'Melewati jam tutup';
    } else if (start < breakEnd && finish > breakStart) {
      reason = 'Melewati jam istirahat';
    }
    if (reason && !includeUnavailable) continue;

    const startTime = toTime(start);
    const endTime = finish <= closing ? toTime(finish) : '';
    const slot = { startTime, endTime };
    // Dalam formulir, opsi yang tidak valid tetap terlihat dan dinonaktifkan.
    if (includeUnavailable) {
      slot.reason = reason;
      slot.isOvertime = start >= regularClosing || finish > regularClosing;
    }
    slots.push(slot);
  }
  return slots;
}

function isValidClock(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// Durasi kunjungan dipilih per janji, bukan dikunci pada durasi master layanan.
export const APPOINTMENT_DURATIONS = Object.freeze([30, 60, 90]);

export function isAllowedAppointmentDuration(duration) {
  return APPOINTMENT_DURATIONS.includes(duration);
}

export function appointmentDuration(startTime, endTime) {
  if (!isValidClock(startTime) || !isValidClock(endTime)) return NaN;
  return timeToMinutes(endTime) - timeToMinutes(startTime);
}

export function defaultAppointmentDuration(preferred) {
  return isAllowedAppointmentDuration(preferred) ? preferred : 30;
}

// Shared calculation for both the booking and revision picker.
export function addVisitDuration(startTime, duration) {
  if (!isValidClock(startTime) || !isAllowedAppointmentDuration(duration)) return '';
  const total = timeToMinutes(startTime) + duration;
  if (total >= 24 * 60) return '';
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function isValidVisitDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = parseDateStr(date);
  return !Number.isNaN(parsed.getTime()) && formatDateStr(parsed) === date;
}

// Use the existing alasan_penyesuaian field; no Firestore schema migration.
export function formatRevisionSchedule({ date, startTime, duration }, reason) {
  const endTime = addVisitDuration(startTime, duration);
  if (!isValidVisitDate(date) || !isWithinClinicHours(startTime, endTime) ||
      timesOverlap(startTime, endTime, CLINIC_INFO.breakStart, CLINIC_INFO.breakEnd)) {
    throw new Error('Usulan jadwal tidak valid.');
  }
  const [year, month, day] = date.split('-');
  return `Usulan jadwal FO: ${day}/${month}/${year} · ${startTime}–${endTime} WIB (${duration} menit).\nAlasan: ${String(reason || '').trim()}`;
}

// When a doctor edits a returned proposal, prefill the suggested schedule only.
export function parseRevisionSchedule(reason) {
  if (typeof reason !== 'string') return null;
  const match = reason.match(/^Usulan jadwal FO: (\d{2})\/(\d{2})\/(\d{4}) · (\d{2}:\d{2})–(\d{2}:\d{2}) WIB \((30|60|90) menit\)\.(?:\r?\n|$)/);
  if (!match) return null;
  const [, day, month, year, startTime, endTime, minutes] = match;
  const date = `${year}-${month}-${day}`;
  const duration = Number(minutes);
  if (!isValidVisitDate(date) || addVisitDuration(startTime, duration) !== endTime ||
      !isWithinClinicHours(startTime, endTime) ||
      timesOverlap(startTime, endTime, CLINIC_INFO.breakStart, CLINIC_INFO.breakEnd)) return null;
  return { date, startTime, endTime, duration };
}

function isWithinClinicHours(startTime, endTime) {
  return isValidClock(startTime) && isValidClock(endTime) &&
    timeToMinutes(startTime) >= timeToMinutes(CLINIC_INFO.practiceStart) &&
    timeToMinutes(endTime) <= timeToMinutes(CLINIC_INFO.overtimeEnd);
}

function clinicHoursMessage() {
  return `Jadwal harus berada dalam rentang ${CLINIC_INFO.practiceStart}–${CLINIC_INFO.overtimeEnd} WIB (jam reguler sampai ${CLINIC_INFO.practiceEnd}, berikutnya lembur).`;
}

export function validateAppointmentInput({ patientName, doctorId, date, startTime, endTime, purpose }) {
  if (!patientName || !patientName.trim()) {
    return { valid: false, message: 'Nama pasien wajib diisi.' };
  }
  if (!doctorId) {
    return { valid: false, message: 'Dokter pemeriksa wajib dipilih.' };
  }
  if (!date) {
    return { valid: false, message: 'Tanggal praktik wajib diisi.' };
  }
  if (!startTime || !endTime) {
    return { valid: false, message: 'Jam mulai dan jam selesai wajib diisi.' };
  }
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (Number.isNaN(startMin) || Number.isNaN(endMin) || endMin <= startMin) {
    return { valid: false, message: 'Jam selesai harus lebih lambat daripada jam mulai.' };
  }
  if (!isWithinClinicHours(startTime, endTime)) {
    return { valid: false, message: clinicHoursMessage() };
  }
  if (timesOverlap(startTime, endTime, CLINIC_INFO.breakStart, CLINIC_INFO.breakEnd)) {
    return { valid: false, message: `Jadwal tidak boleh melintasi jam istirahat (${CLINIC_INFO.breakStart}–${CLINIC_INFO.breakEnd} WIB).` };
  }
  if (!isAllowedAppointmentDuration(appointmentDuration(startTime, endTime))) {
    return { valid: false, message: 'Pilih durasi kunjungan 30, 60, atau 90 menit.' };
  }
  if (!purpose || !purpose.trim()) {
    return { valid: false, message: 'Keperluan atau tindakan medis wajib diisi.' };
  }
  return { valid: true, message: '' };
}

/**
 * Deteksi bentrok jadwal untuk dokter yang sama pada tanggal yang sama.
 * Janji terkonfirmasi dan riwayat kunjungan final tetap menempati slot dokter.
 */
export function detectConflict({ appointments, doctorId, date, startTime, endTime, excludeId = null }) {
  if (!doctorId || !date || !startTime || !endTime) {
    return { hasConflict: false, reason: '', conflictAppointment: null, isBreakConflict: false };
  }

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (Number.isNaN(startMin) || Number.isNaN(endMin) || endMin <= startMin) {
    return { hasConflict: false, reason: '', conflictAppointment: null, isBreakConflict: false };
  }

  // Blokir juga jam manual yang berada di luar jam operasional.
  if (!isWithinClinicHours(startTime, endTime)) {
    return {
      hasConflict: true,
      isBreakConflict: false,
      conflictAppointment: null,
      reason: clinicHoursMessage(),
    };
  }

  // Cek jam istirahat & sterilisasi klinik (12:00 - 13:00)
  if (timesOverlap(startTime, endTime, CLINIC_INFO.breakStart, CLINIC_INFO.breakEnd)) {
    return {
      hasConflict: true,
      isBreakConflict: true,
      conflictAppointment: null,
      reason: `Bentrok dengan ${CLINIC_INFO.breakLabel} (${CLINIC_INFO.breakStart} - ${CLINIC_INFO.breakEnd} WIB).`,
    };
  }

  const conflict = appointments.find(
    (item) =>
      item.id !== excludeId &&
      item.doctorId === doctorId &&
      item.date === date &&
      ['confirmed', 'completed', 'no_show'].includes(item.status) &&
      timesOverlap(startTime, endTime, item.startTime, item.endTime)
  );

  if (conflict) {
    return {
      hasConflict: true,
      isBreakConflict: false,
      conflictAppointment: conflict,
      reason: `Jadwal bentrok dengan pasien ${conflict.patientName} (${conflict.startTime} - ${conflict.endTime} WIB).`,
    };
  }

  return { hasConflict: false, reason: '', conflictAppointment: null, isBreakConflict: false };
}

/**
 * Menyusun daftar timeline harian untuk satu dokter pada tanggal tertentu,
 * menggabungkan janji yang ada + slot praktik kosong + jeda sterilisasi 12:00-13:00.
 */
export function buildDoctorDailyTimeline({ appointments, doctor, date, statusFilter = 'all' }) {
  const dayAppointments = appointments
    .filter((a) => a.doctorId === doctor.id && a.date === date)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const activeBlocking = dayAppointments.filter((a) => ['confirmed', 'pending', 'completed', 'no_show'].includes(a.status));

  const emptySlots = doctor.isByCall
    ? STANDARD_PRACTICE_SLOTS.filter(
        (slot) => !activeBlocking.some((a) => timesOverlap(slot.startTime, slot.endTime, a.startTime, a.endTime))
      )
    : STANDARD_PRACTICE_SLOTS.filter(
        (slot) => !activeBlocking.some((a) => timesOverlap(slot.startTime, slot.endTime, a.startTime, a.endTime))
      );

  const items = [];

  dayAppointments.forEach((appt) => {
    if (statusFilter === 'all' || appt.status === statusFilter) {
      const slotStillFree =
        appt.status === 'cancelled' &&
        !activeBlocking.some((a) => timesOverlap(appt.startTime, appt.endTime, a.startTime, a.endTime));
      items.push({
        kind: 'appointment',
        sortKey: timeToMinutes(appt.startTime),
        appointment: appt,
        slotStillFree,
      });
    }
  });

  if (statusFilter === 'all') {
    emptySlots.forEach((slot) => {
      // Hindari duplikasi slot kosong jika sudah ditampilkan lewat kartu cancelled yang membebaskan slot tersebut
      const alreadyShownByCancelled = dayAppointments.some(
        (a) => a.status === 'cancelled' && a.startTime === slot.startTime && a.endTime === slot.endTime
      );
      if (!alreadyShownByCancelled) {
        items.push({
          kind: 'empty',
          sortKey: timeToMinutes(slot.startTime),
          slot,
        });
      }
    });

    items.push({
      kind: 'break',
      sortKey: timeToMinutes(CLINIC_INFO.breakStart),
      startTime: CLINIC_INFO.breakStart,
      endTime: CLINIC_INFO.breakEnd,
      label: CLINIC_INFO.breakLabel,
    });
  }

  items.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
    if (a.kind === 'appointment' && b.kind !== 'appointment') return -1;
    return 1;
  });

  return {
    items,
    stats: {
      total: dayAppointments.length,
      confirmed: dayAppointments.filter((a) => a.status === 'confirmed').length,
      pending: dayAppointments.filter((a) => a.status === 'pending').length,
      cancelled: dayAppointments.filter((a) => a.status === 'cancelled').length,
      availableSlots: emptySlots.length,
    },
  };
}

export function getStatusBadgeClass(status) {
  return {
    confirmed: 'badge-confirmed',
    pending: 'badge-pending',
    needs_revision: 'badge-revision',
    completed: 'badge-confirmed',
    no_show: 'badge-neutral',
    cancelled: 'badge-cancelled',
  }[status] || 'badge-neutral';
}

export function getStatusLabel(status) {
  switch (status) {
    case 'confirmed':
      return 'Terkonfirmasi';
    case 'pending':
      return 'Menunggu Persetujuan FO';
    case 'needs_revision':
      return 'Perlu Penyesuaian';
    case 'completed': return 'Selesai';
    case 'no_show': return 'Tidak Hadir';
    case 'cancelled':
      return 'Dibatalkan Admin FO';
    default:
      return status;
  }
}

export function getOriginLabel(appointment) {
  if (appointment.createdByRole === 'admin') {
    return 'Dicatat oleh admin';
  }
  if (['confirmed', 'completed', 'no_show'].includes(appointment.status)) {
    return 'Diajukan oleh dokter - disetujui FO';
  }
  return 'Diajukan oleh dokter';
}

/**
 * Simulasi layanan pemroses pesan WhatsApp pasien (kontrak AE FastAPI + fallback aman)
 */
export function parseWhatsAppMessageLocal(rawText, doctors, { simulateError = false, allowDefaults = true } = {}) {
  if (simulateError) {
    return {
      ok: false,
      error: 'Layanan AI sedang lambat atau kuota API habis. Silakan isi formulir janji secara manual.',
    };
  }
  const text = (rawText || '').trim();
  if (!text || text.length < 8) {
    return {
      ok: false,
      error: 'Teks pesan pasien kosong atau terlalu singkat. Tempel pesan WhatsApp pasien yang lengkap.',
    };
  }

  const lower = text.toLowerCase();
  let intent = 'buat_janji';
  if (lower.includes('batal') || lower.includes('cancel')) intent = 'pembatalan';
  else if (lower.includes('ubah') || lower.includes('reschedule') || lower.includes('geser')) intent = 'ubah_jadwal';

  // Ekstraksi dokter
  const normalizeName = (name = '') => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const normalizedMessage = normalizeName(text);
  const matched = doctors.filter((doctor) => [doctor.name, doctor.shortName]
    .filter(Boolean).some((name) => {
      const normalized = normalizeName(name).replace(/^(drg|dr|dokter)\s+/, '');
      return normalized.length > 2 && (` ${normalizedMessage} `).includes(` ${normalized} `);
    }));
  const matchedDoctorId = matched.length === 1 ? matched[0].id : '';

  // Ekstraksi jam (mis. 10.00, 10:00, jam 14)
  const timeMatch = text.match(/(\d{1,2})[:.](\d{2})/);
  let startTime = allowDefaults ? '10:00' : null;
  let endTime = allowDefaults ? '10:30' : null;
  if (timeMatch) {
    const parsedHours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    if (allowDefaults || (parsedHours < 24 && minutes < 60)) {
      const hours = allowDefaults ? Math.min(16, Math.max(9, parsedHours)) : parsedHours;
      startTime = `${String(hours).padStart(2, '0')}:${timeMatch[2]}`;
      if (allowDefaults) {
        const endTotal = hours * 60 + minutes + 30;
        endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
      }
    }
  }

  // Ekstraksi nama pasien
  let patientName = '';
  const nameMatch = text.match(/(?:saya|nama|pasien|an\.|a\/n)\s+([A-Z]?[a-z]+(?:\s+[A-Z]?[a-z]+){0,2})/i);
  if (nameMatch && nameMatch[1]) {
    patientName = nameMatch[1]
      .replace(/\b(mau|ingin|daftar|periksa|ke|dokter|besok|hari)\b/gi, '')
      .trim();
  }

  // Ekstraksi tanggal relatif
  const today = new Date();
  if (lower.includes('besok')) {
    today.setDate(today.getDate() + 1);
  } else if (lower.includes('lusa')) {
    today.setDate(today.getDate() + 2);
  }
  const date = allowDefaults || /\b(hari ini|besok|lusa)\b/.test(lower)
    ? formatDateStr(today)
    : text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] || null;

  // Ekstraksi keperluan
  let purpose = allowDefaults ? 'Konsultasi & Pemeriksaan Gigi' : null;
  if (lower.includes('karang gigi') || lower.includes('scaling')) purpose = 'Pembersihan Karang Gigi (Scaling)';
  else if (lower.includes('tambal')) purpose = 'Penambalan Gigi';
  else if (lower.includes('cabut')) purpose = 'Pencabutan Gigi';
  else if (lower.includes('behel') || lower.includes('kawat')) purpose = 'Kontrol / Konsultasi Ortodonti (Behel)';
  else if (lower.includes('gigi tiruan') || lower.includes('mahkota')) purpose = 'Konsultasi Prostodonsia / Gigi Tiruan';
  else if (lower.includes('anak')) purpose = 'Pemeriksaan Gigi Anak';

  const matchedDoctor = doctors.find((d) => d.id === matchedDoctorId);

  return {
    ok: true,
    intent,
    extracted: {
      patientName: patientName || (allowDefaults ? 'Pasien WhatsApp' : null),
      doctorId: matchedDoctorId || (allowDefaults ? doctors[0]?.id || '' : null),
      doctorName: matchedDoctor?.name || (allowDefaults ? doctors[0]?.name || '' : null),
      date,
      startTime,
      endTime,
      purpose,
    },
    source: allowDefaults ? 'Ekstraktor Lokal / Fallback AE' : 'Aturan lokal',
  };
}

/**
 * Draf pesan konfirmasi WhatsApp (AI generatif + template fallback)
 */
export function buildWhatsAppDraft(appointment, doctor, { useFallbackOnly = false } = {}) {
  const dateLabel = formatIndonesianDate(appointment.date);
  const doctorLabel = doctor ? doctor.name : 'Dokter Klinik Dentalife';
  const modeLabel = useFallbackOnly
    ? 'Draf dari Template Konfirmasi'
    : 'Draf Generatif Siap Kirim';

  const text = [
    `Halo Kak ${appointment.patientName},`,
    `Berikut konfirmasi jadwal pemeriksaan gigi Anda di *${CLINIC_INFO.branch}* (${CLINIC_INFO.address}):`,
    ``,
    `• Dokter: ${doctorLabel}`,
    `• Hari/Tanggal: ${dateLabel}`,
    `• Waktu: ${appointment.startTime} – ${appointment.endTime} WIB`,
    `• Keperluan: ${appointment.purpose}`,
    `• Ruang: ${appointment.room || doctor?.roomShort || 'Bilik Praktik'}`,
    ``,
    `Mohon hadir 10 menit sebelum jadwal dimulai. Jika berhalangan hadir atau ingin mengubah jadwal, silakan balas pesan ini. Terima kasih!`,
  ].join('\n');

  return {
    modeLabel,
    text,
  };
}

/**
 * Analitik Operasional Klinik (berbasis data jadwal dummy/tersimpan untuk Admin & DS)
 */
export function computeClinicAnalytics(appointments, doctors, { doctorFilter = 'all', statusFilter = 'all', includeRisk = true } = {}) {
  const filtered = appointments.filter((a) => {
    const matchDoc = doctorFilter === 'all' || a.doctorId === doctorFilter;
    const matchStatus = statusFilter === 'all' || a.status === statusFilter;
    return matchDoc && matchStatus;
  });

  const total = filtered.length;
  const confirmed = filtered.filter((a) => a.status === 'confirmed').length;
  const pending = filtered.filter((a) => a.status === 'pending').length;
  const needsRevision = filtered.filter((a) => a.status === 'needs_revision').length;
  const cancelled = filtered.filter((a) => a.status === 'cancelled').length;
  const cancellationRate = total > 0 ? Math.round((cancelled / total) * 100) : 0;

  // Beban per dokter
  const doctorWorkload = doctors.map((doc) => {
    const docAppts = filtered.filter((a) => a.doctorId === doc.id);
    return {
      doctorId: doc.id,
      name: doc.name,
      isByCall: doc.isByCall,
      total: docAppts.length,
      confirmed: docAppts.filter((a) => a.status === 'confirmed').length,
      pending: docAppts.filter((a) => a.status === 'pending').length,
      cancelled: docAppts.filter((a) => a.status === 'cancelled').length,
    };
  });

  // Jam sibuk (berdasarkan jam mulai)
  const hourBuckets = {};
  filtered
    .filter((a) => a.status !== 'cancelled')
    .forEach((a) => {
      const hour = a.startTime.slice(0, 2) + ':00';
      hourBuckets[hour] = (hourBuckets[hour] || 0) + 1;
    });

  const peakHours = Object.entries(hourBuckets)
    .map(([hour, count]) => ({ hour, count }))
    .sort((a, b) => a.hour.localeCompare(b.hour));

  const busiestHour =
    peakHours.length > 0
      ? peakHours.reduce((best, cur) => (cur.count > best.count ? cur : best), peakHours[0])
      : null;

  // Prediksi risiko pembatalan sederhana pada data dummy (Tambahan DS)
  const riskPredictions = includeRisk ? filtered
    .filter((a) => a.status === 'confirmed' || a.status === 'pending')
    .map((a) => {
      const doc = doctors.find((d) => d.id === a.doctorId);
      let score = 15;
      const reasons = [];
      if (doc?.isByCall) {
        score += 25;
        reasons.push('Jadwal dokter By Call');
      }
      if (a.startTime >= '14:00') {
        score += 18;
        reasons.push('Sesi sore hari');
      }
      if (a.createdByRole === 'doctor' && a.status === 'pending') {
        score += 22;
        reasons.push('Menunggu konfirmasi FO');
      }
      const level = score >= 50 ? 'Tinggi' : score >= 35 ? 'Sedang' : 'Rendah';
      return {
        id: a.id,
        patientName: a.patientName,
        doctorName: doc?.name || '-',
        date: a.date,
        startTime: a.startTime,
        score,
        level,
        reasons: reasons.length > 0 ? reasons.join(', ') : 'Pola jadwal stabil',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5) : [];

  return {
    total,
    confirmed,
    pending,
    needsRevision,
    cancelled,
    cancellationRate,
    doctorWorkload,
    peakHours,
    busiestHour,
    riskPredictions,
  };
}

export function groupPatientAppointments(appointments) {
  const byPatient = new Map();
  const ordered = [...appointments].sort(
    (a, b) => b.date.localeCompare(a.date) || timeToMinutes(b.startTime) - timeToMinutes(a.startTime)
  );

  for (const appointment of ordered) {
    const recordNo = appointment.patientRecordNo?.trim() || '';
    const key = recordNo || `name:${appointment.patientName.trim().toLocaleLowerCase('id')}`;
    if (!byPatient.has(key)) {
      byPatient.set(key, { key, name: appointment.patientName, recordNo, appointments: [] });
    }
    byPatient.get(key).appointments.push(appointment);
  }
  return [...byPatient.values()];
}

export function clinicClock(now = Date.now()) {
  const iso = new Date(Number(now) + 7 * 3600000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function canFinish(item, now = Date.now()) {
  if (item?.status !== 'confirmed') return false;
  const start = Date.parse(item.date + 'T' + item.startTime + ':00+07:00');
  return Number.isFinite(start) && now >= start;
}

export function liveSchedule(items, clock) {
  const today = items.filter(a => a.date === clock.date && a.status === 'confirmed');
  const current = today.filter(a => a.startTime <= clock.time && clock.time < a.endTime);
  const upcoming = today.filter(a => a.startTime > clock.time)
    .sort((a,b) => a.startTime.localeCompare(b.startTime));
  return { current, next: upcoming.filter(a => a.startTime === upcoming[0].startTime) };
}

export function appointmentChanges(previous, items) {
  const changes = [];
  for (const a of items) {
    const old = previous.get(a.id);
    let title;
    if (!old) title = a.status === 'pending' ? 'Pengajuan baru' : 'Janji baru';
    else if (old.status !== a.status) {
      title = a.status === 'confirmed' ? 'Pengajuan disetujui' :
        a.status === 'pending' ? 'Pengajuan ulang' : getStatusLabel(a.status);
    } else if (['date','startTime','endTime','doctorId'].some(k => old[k] !== a[k])) {
      title = 'Jadwal diubah';
    }
    if (title) changes.push({ id: a.id, title, date: a.date, time: a.startTime, read: false });
  }
  return changes;
}
