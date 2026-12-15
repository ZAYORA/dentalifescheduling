import axios from 'axios';
import { createInitialAppointments, DOCTORS, USERS } from '../data/seedData.js';
import {
  buildWhatsAppDraft,
  detectConflict,
  parseWhatsAppMessageLocal,
  validateAppointmentInput,
} from '../utils/scheduleUtils.js';

const STORAGE_APPT_KEY = 'dentalife_clean_appointments_v1';
const STORAGE_SESSION_KEY = 'dentalife_clean_session_v1';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
const firebaseEnabled = import.meta.env.VITE_FIREBASE_EMULATORS === 'true' ||
  Boolean(import.meta.env.VITE_FIREBASE_PROJECT_ID);

// Klien Axios siap pakai untuk endpoint Express /api/v1 & PostgreSQL
export const apiClient = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function loadLocalAppointments() {
  try {
    const raw = localStorage.getItem(STORAGE_APPT_KEY);
    if (!raw) {
      const seeded = createInitialAppointments();
      localStorage.setItem(STORAGE_APPT_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw);
  } catch {
    return createInitialAppointments();
  }
}

function saveLocalAppointments(list) {
  localStorage.setItem(STORAGE_APPT_KEY, JSON.stringify(list));
}

function generateNextId(list) {
  const nums = list
    .map((a) => {
      const m = String(a.id).match(/DNT-(\d+)/);
      return m ? Number(m[1]) : 440;
    })
    .filter((n) => !Number.isNaN(n));
  const max = nums.length > 0 ? Math.max(...nums) : 450;
  return `DNT-${max + 1}`;
}

function generatePatientRecordNo(appointments) {
  const prefix = `RM-${new Date().getFullYear()}-`;
  const latest = appointments.reduce((max, appointment) => {
    const recordNo = appointment.patientRecordNo || '';
    const number = recordNo.startsWith(prefix) ? Number(recordNo.slice(prefix.length)) : NaN;
    return Number.isInteger(number) ? Math.max(max, number) : max;
  }, 999);
  return `${prefix}${latest + 1}`;
}

let firebaseService;
function firebase() {
  firebaseService ||= Promise.all([
    import('./firebaseClient.js'),
    import('./firebaseSchedule.js'),
  ]).then(([client, service]) => service.createFirebaseSchedule(client.firebaseClients()));
  return firebaseService;
}

function subscribeToFirebase(start, onError) {
  let active = true;
  let stop;
  firebase().then((service) => {
    if (active) stop = start(service);
  }).catch((err) => {
    if (active) onError(err);
  });
  return () => {
    active = false;
    stop?.();
  };
}

export const scheduleService = {
  isFirebaseMode() {
    return firebaseEnabled;
  },

  watchFirebaseSession(onUser, onError) {
    return subscribeToFirebase((service) => service.watchSession(onUser, onError), onError);
  },

  watchFirebaseDoctors(user, onData, onError) {
    return subscribeToFirebase((service) => service.watchDoctors(user, onData, onError), onError);
  },

  watchFirebaseAppointments(user, onData, onError) {
    return subscribeToFirebase((service) => service.watchAppointments(user, onData, onError), onError);
  },

  async loadAppointmentFormData(user) {
    if (firebaseEnabled) return (await firebase()).loadFormData(user);
    return { patients: [], services: [], warnings: ['Data master Firebase belum terhubung.'] };
  },

  isRemoteMode() {
    return !firebaseEnabled && Boolean(API_BASE_URL);
  },

  getDoctors() {
    return DOCTORS;
  },

  getSavedSession() {
    if (firebaseEnabled) return null;
    try {
      const raw = localStorage.getItem(STORAGE_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (this.isRemoteMode()) {
        const user = parsed.user || parsed;
        return user.id && ['admin', 'doctor'].includes(user.role) ? user : null;
      }
      return USERS.find((u) => u.id === parsed.id) || null;
    } catch {
      return null;
    }
  },

  async login({ identifier, password, remember }) {
    const cleanId = (identifier || '').trim().toLowerCase();
    if (!cleanId || !password) {
      throw new Error('ID Staf/Surel Klinis dan kata sandi wajib diisi.');
    }

    if (firebaseEnabled) return (await firebase()).login({ identifier: cleanId, password, remember });

    if (this.isRemoteMode()) {
      const { data } = await apiClient.post('/auth/login', { identifier: cleanId, password });
      if (remember) {
        localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({ user: data.user }));
      } else {
        localStorage.removeItem(STORAGE_SESSION_KEY);
      }
      return data.user;
    }

    const user = USERS.find(
      (u) => u.email.toLowerCase() === cleanId || u.staffId.toLowerCase() === cleanId
    );
    if (!user) {
      throw new Error('Akun staf atau dokter tidak ditemukan. Periksa ID Staf / Surel Klinis Anda.');
    }
    if (user.password !== password) {
      throw new Error('Kata sandi salah. Silakan coba lagi.');
    }

    if (remember) {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({ id: user.id }));
    } else {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    }
    return user;
  },

  async logout() {
    if (firebaseEnabled) return (await firebase()).logout();
    localStorage.removeItem(STORAGE_SESSION_KEY);
  },

  async listAppointments(currentUser) {
    if (!['admin', 'doctor'].includes(currentUser?.role)) return [];
    if (firebaseEnabled) return (await firebase()).listAppointments(currentUser);
    const all = this.isRemoteMode()
      ? (await apiClient.get('/appointments')).data.appointments
      : loadLocalAppointments();
    if (currentUser?.role === 'doctor') {
      // Dokter hanya boleh melihat jadwal dan pengajuannya sendiri
      return all.filter((a) => a.doctorId === currentUser.id);
    }
    return all;
  },

  async createByAdmin(payload, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('create', currentUser, payload);
    if (currentUser?.role !== 'admin') {
      throw new Error('Hanya Admin Front Office yang dapat langsung menyimpan janji terkonfirmasi.');
    }

    const validation = validateAppointmentInput(payload);
    if (!validation.valid) {
      throw new Error(validation.message);
    }

    if (this.isRemoteMode()) {
      const { data } = await apiClient.post('/appointments', payload);
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const conflict = detectConflict({
      appointments: all,
      doctorId: payload.doctorId,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
    });
    if (conflict.hasConflict) {
      throw new Error(conflict.reason);
    }

    const doc = DOCTORS.find((d) => d.id === payload.doctorId);
    const now = new Date().toISOString();
    const newAppt = {
      id: generateNextId(all),
      patientName: payload.patientName.trim(),
      patientRecordNo: payload.patientRecordNo?.trim() || generatePatientRecordNo(all),
      doctorId: payload.doctorId,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      purpose: payload.purpose.trim(),
      room: payload.room || doc?.roomShort || 'Bilik 01',
      status: 'confirmed',
      createdByRole: 'admin',
      createdByName: currentUser.name,
      revisionReason: '',
      cancellationReason: '',
      isDummy: false,
      createdAt: now,
      updatedAt: now,
    };

    const updated = [newAppt, ...all];
    saveLocalAppointments(updated);
    return newAppt;
  },

  async submitDoctorProposal(payload, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('submit', currentUser, payload);
    if (currentUser?.role !== 'doctor') {
      throw new Error('Hanya akun dokter yang dapat mengajukan janji dokter.');
    }

    const doctorPayload = {
      ...payload,
      doctorId: currentUser.id,
    };

    const validation = validateAppointmentInput(doctorPayload);
    if (!validation.valid) {
      throw new Error(validation.message);
    }

    if (this.isRemoteMode()) {
      const { data } = await apiClient.post('/proposals', doctorPayload);
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const conflict = detectConflict({
      appointments: all,
      doctorId: currentUser.id,
      date: doctorPayload.date,
      startTime: doctorPayload.startTime,
      endTime: doctorPayload.endTime,
    });
    if (conflict.hasConflict) {
      throw new Error(conflict.reason);
    }

    const now = new Date().toISOString();
    const newProposal = {
      id: generateNextId(all),
      patientName: doctorPayload.patientName.trim(),
      patientRecordNo:
        doctorPayload.patientRecordNo?.trim() || generatePatientRecordNo(all),
      doctorId: currentUser.id,
      date: doctorPayload.date,
      startTime: doctorPayload.startTime,
      endTime: doctorPayload.endTime,
      purpose: doctorPayload.purpose.trim(),
      room: currentUser.roomShort || 'Bilik 01',
      status: 'pending',
      createdByRole: 'doctor',
      createdByName: currentUser.name,
      revisionReason: '',
      cancellationReason: '',
      isDummy: false,
      createdAt: now,
      updatedAt: now,
    };

    saveLocalAppointments([newProposal, ...all]);
    return newProposal;
  },

  async updateDoctorProposal(id, payload, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('resubmit', currentUser, { ...payload, id });
    if (currentUser?.role !== 'doctor') {
      throw new Error('Akses ditolak.');
    }
    const nextData = { ...payload, doctorId: currentUser.id };
    const validation = validateAppointmentInput(nextData);
    if (!validation.valid) {
      throw new Error(validation.message);
    }
    nextData.patientName = nextData.patientName.trim();
    nextData.purpose = nextData.purpose.trim();

    if (this.isRemoteMode()) {
      const { data } = await apiClient.put(`/proposals/${id}`, nextData);
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const target = all.find((a) => a.id === id);
    if (!target || target.doctorId !== currentUser.id) {
      throw new Error('Pengajuan tidak ditemukan pada akun dokter ini.');
    }
    if (target.status !== 'pending' && target.status !== 'needs_revision') {
      throw new Error('Hanya pengajuan berstatus Menunggu atau Perlu Penyesuaian yang dapat diubah.');
    }

    const conflict = detectConflict({
      appointments: all,
      doctorId: currentUser.id,
      date: nextData.date,
      startTime: nextData.startTime,
      endTime: nextData.endTime,
      excludeId: id,
    });
    if (conflict.hasConflict) {
      throw new Error(conflict.reason);
    }

    const updatedItem = {
      ...target,
      ...nextData,
      status: 'pending',
      revisionReason: '',
      updatedAt: new Date().toISOString(),
    };
    saveLocalAppointments(all.map((a) => (a.id === id ? updatedItem : a)));
    return updatedItem;
  },

  async approveProposal(id, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('approve', currentUser, { id });
    if (currentUser?.role !== 'admin') {
      throw new Error('Hanya Admin Front Office yang dapat menyetujui pengajuan.');
    }
    if (this.isRemoteMode()) {
      const { data } = await apiClient.post(`/proposals/${id}/approve`);
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const target = all.find((a) => a.id === id);
    if (!target || target.createdByRole !== 'doctor' || target.status !== 'pending') {
      throw new Error('Pengajuan ini sudah diproses atau tidak lagi tersedia.');
    }

    const conflict = detectConflict({
      appointments: all,
      doctorId: target.doctorId,
      date: target.date,
      startTime: target.startTime,
      endTime: target.endTime,
      excludeId: id,
    });
    if (conflict.hasConflict) {
      throw new Error(
        `Tidak dapat menyetujui pengajuan: ${conflict.reason} Gunakan "Minta Penyesuaian" agar dokter memilih waktu lain.`
      );
    }

    const updatedItem = {
      ...target,
      status: 'confirmed',
      approvedBy: currentUser.name,
      revisionReason: '',
      updatedAt: new Date().toISOString(),
    };
    saveLocalAppointments(all.map((a) => (a.id === id ? updatedItem : a)));
    return updatedItem;
  },

  async requestRevision(id, reason, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('revise', currentUser, { id, reason });
    if (currentUser?.role !== 'admin') {
      throw new Error('Hanya Admin Front Office yang dapat meminta penyesuaian.');
    }
    if (!reason || !reason.trim()) {
      throw new Error('Alasan penyesuaian wajib diisi agar dokter mengetahui bagian yang perlu diperbaiki.');
    }
    if (this.isRemoteMode()) {
      const { data } = await apiClient.post(`/proposals/${id}/request-revision`, { reason: reason.trim() });
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const target = all.find((a) => a.id === id);
    if (!target || target.createdByRole !== 'doctor' || target.status !== 'pending') {
      throw new Error('Pengajuan ini sudah diproses atau tidak lagi tersedia.');
    }

    const updatedItem = {
      ...target,
      status: 'needs_revision',
      revisionReason: reason.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveLocalAppointments(all.map((a) => (a.id === id ? updatedItem : a)));
    return updatedItem;
  },

  async updateAppointmentByAdmin(id, payload, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('edit', currentUser, { ...payload, id });
    if (currentUser?.role !== 'admin') {
      throw new Error('Hanya Admin Front Office yang dapat mengubah jadwal janji.');
    }
    const validation = validateAppointmentInput(payload);
    if (!validation.valid) {
      throw new Error(validation.message);
    }
    if (this.isRemoteMode()) {
      const { data } = await apiClient.put(`/appointments/${id}`, payload);
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const target = all.find((a) => a.id === id);
    if (!target || target.status !== 'confirmed') {
      throw new Error('Hanya janji terkonfirmasi yang dapat diubah.');
    }

    const conflict = detectConflict({
      appointments: all,
      doctorId: payload.doctorId,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      excludeId: id,
    });
    if (conflict.hasConflict) {
      throw new Error(conflict.reason);
    }

    const doc = DOCTORS.find((d) => d.id === payload.doctorId);
    const updatedItem = {
      ...target,
      patientName: payload.patientName.trim(),
      doctorId: payload.doctorId,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      purpose: payload.purpose.trim(),
      room: payload.room || doc?.roomShort || target.room,
      updatedAt: new Date().toISOString(),
    };
    saveLocalAppointments(all.map((a) => (a.id === id ? updatedItem : a)));
    return updatedItem;
  },

  async cancelAppointment(id, reason, currentUser) {
    if (firebaseEnabled) return (await firebase()).write('cancel', currentUser, { id, reason });
    if (currentUser?.role !== 'admin') {
      throw new Error('Hanya Admin Front Office yang dapat membatalkan janji.');
    }
    if (!reason || !reason.trim()) {
      throw new Error('Alasan pembatalan wajib diisi.');
    }
    if (this.isRemoteMode()) {
      const { data } = await apiClient.post(`/appointments/${id}/cancel`, { reason: reason.trim() });
      return data.appointment;
    }

    const all = loadLocalAppointments();
    const target = all.find((a) => a.id === id);
    if (!target || target.status !== 'confirmed') {
      throw new Error('Hanya janji terkonfirmasi yang dapat dibatalkan.');
    }

    const updatedItem = {
      ...target,
      status: 'cancelled',
      cancellationReason: reason.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveLocalAppointments(all.map((a) => (a.id === id ? updatedItem : a)));
    return updatedItem;
  },

  async parseWhatsAppMessage(rawText, options = {}) {
    if (this.isRemoteMode()) {
      try {
        const { data } = await apiClient.post('/ai/parse-message', { text: rawText });
        return data;
      } catch (err) {
        const message = err.response?.data?.message;
        return {
          ok: false,
          error: typeof message === 'string'
            ? message
            : 'Layanan ekstraksi tidak tersedia. Coba lagi atau isi formulir secara manual.',
        };
      }
    }
    return parseWhatsAppMessageLocal(rawText, DOCTORS, { ...options, allowDefaults: false });
  },

  async generateConfirmationDraft(appointment, { useFallbackOnly = false } = {}) {
    const doctor = DOCTORS.find((d) => d.id === appointment.doctorId);
    if (this.isRemoteMode() && !useFallbackOnly) {
      const { data } = await apiClient.post('/ai/draft-confirmation', { appointmentId: appointment.id });
      if (!data.text?.trim()) throw new Error('Layanan tidak menghasilkan draf pesan.');
      return data;
    }
    return buildWhatsAppDraft(appointment, doctor, { useFallbackOnly: true });
  },

  subscribeLocalChanges(callback) {
    if (this.isRemoteMode()) return undefined;
    const onStorage = (event) => {
      if (event.key === STORAGE_APPT_KEY) callback();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  },

  resetDemoData() {
    const fresh = createInitialAppointments();
    saveLocalAppointments(fresh);
    return fresh;
  },
};
