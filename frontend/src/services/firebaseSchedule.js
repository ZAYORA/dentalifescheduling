import {
  browserLocalPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { canFinish, detectConflict, isAllowedAppointmentDuration, validateAppointmentInput } from '../utils/scheduleUtils.js';

// ==========================================
// NORMALISASI STATUS JANJI TEMU
// ==========================================

function normalizeStatus(status) {
  const value = String(status || '').trim().toLowerCase();

  const statusMap = {
    terkonfirmasi: 'confirmed',
    dikonfirmasi: 'confirmed',
    confirmed: 'confirmed',

    menunggu: 'pending',
    menunggu_konfirmasi: 'pending',
    pending: 'pending',

    perlu_revisi: 'needs_revision',
    perlu_penyesuaian: 'needs_revision',
    needs_revision: 'needs_revision',

    batal: 'cancelled',
    dibatalkan: 'cancelled',
    cancelled: 'cancelled',

    tidak_hadir: 'no_show',
    'tidak hadir': 'no_show',
    no_show: 'no_show',
    selesai: 'completed',
    completed: 'completed',
  };

  return statusMap[value] || value || 'unknown';
}

// ==========================================
// NORMALISASI TANGGAL
// ==========================================

function normalizeDate(value) {
  if (!value) return '';

  if (typeof value === 'string') {
    const date = value.slice(0, 10);

    return /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? date
      : '';
  }

  const date = typeof value.toDate === 'function'
    ? value.toDate()
    : value instanceof Date
      ? value
      : null;

  if (!date || Number.isNaN(date.getTime())) {
    return '';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const get = (type) =>
    parts.find((part) => part.type === type)?.value;

  return `${get('year')}-${get('month')}-${get('day')}`;
}

// ==========================================
// NORMALISASI DATA DOKTER
// ==========================================

function normalizeDoctor(snapshot) {
  const data = snapshot.data();

  const name =
    data.nama_dokter ||
    data.nama ||
    data.name ||
    snapshot.id;

  const initials =
    data.initials ||
    name
      .replace(/^drg?\.?\s+/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('');

  return {
    id: snapshot.id,

    name,

    shortName:
      data.nama_singkat ||
      data.shortName ||
      name,

    initials,

    specialization:
      data.spesialisasi ||
      data.specialization ||
      '',

    room:
      data.ruangan ||
      data.room ||
      '',

    roomShort:
      data.roomShort ||
      data.ruangan ||
      data.room ||
      '',

    practiceHours:
      data.jam_praktik ||
      data.practiceHours ||
      '',

    isByCall:
      data.is_by_call === true ||
      data.isByCall === true,

    isActive:
      data.is_active !== false,
  };
}

// ==========================================
// NORMALISASI DATA JANJI TEMU
// ==========================================

function normalizeAppointment(snapshot) {
  const data = snapshot.data();

  const origin = String(
    data.asal_pencatatan ||
    data.createdByRole ||
    ''
  ).toLowerCase();

  const patientId =
    data.id_pasien ||
    data.patientId ||
    '';

  return {
    id: snapshot.id,

    doctorId:
      data.id_dokter ||
      data.doctorId ||
      '',

    patientId,

    serviceId:
      data.id_layanan ||
      data.serviceId ||
      '',

    patientName:
      data.nama_pasien ||
      data.patientName ||
      (patientId
        ? `ID Pasien: ${patientId}`
        : 'Pasien belum diketahui'),

    patientRecordNo:
      data.no_rekam_medis ||
      data.patientRecordNo ||
      '',

    date: normalizeDate(
      // Field tanggal ditulis oleh transaksi; tanggal_janji adalah fallback data lama.
      data.tanggal ||
      data.tanggal_janji ||
      data.date
    ),

    startTime:
      data.jam_mulai ||
      data.startTime ||
      '',

    endTime:
      data.jam_selesai ||
      data.endTime ||
      '',

    duration:
      data.durasi_menit ||
      data.duration ||
      0,

    purpose: data.purpose || data.catatan_keluhan || '',
    complaint: data.catatan_keluhan || '',

    room:
      data.ruangan ||
      data.room ||
      '',

    status: normalizeStatus(
      // Utamakan field status yang baru ditulis.
      data.status ||
      data.status_janji
    ),

    createdByRole:
      origin === 'dokter' ? 'doctor' : origin,

    createdByName:
      data.id_user_pencatat ||
      data.createdByName ||
      '',

    revisionReason:
      data.alasan_penyesuaian ??
      data.revisionReason ??
      '',

    cancellationReason:
      data.alasan_batal ??
      data.cancellationReason ??
      '',

    createdAt:
      data.tanggal_dibuat?.toDate?.().toISOString() ||
      data.created_at?.toDate?.().toISOString() ||
      data.createdAt ||
      '',

    updatedAt:
      data.updated_at?.toDate?.().toISOString() ||
      data.updatedAt ||
      '',

    isDummy:
      data.catatan_dummy === 'data dummy' ||
      data.isDummy === true,
  };
}

// ==========================================
// FIREBASE SERVICE
// ==========================================

export function createFirebaseSchedule({ auth, db }) {
  const appointments = collection(db, 'appointments');

  // ========================================
  // MENGAMBIL DATA DOKTER
  // ========================================

  async function getDoctor(id) {
    if (!id) return null;

    const snapshot = await getDoc(
      doc(db, 'doctors', id)
    );

    return snapshot.exists()
      ? normalizeDoctor(snapshot)
      : null;
  }

  // ========================================
  // PROFIL PENGGUNA DARI COLLECTION USERS
  // ========================================

  async function staffProfile(account) {
    if (!account) return null;

    const snapshot = await getDoc(
      doc(db, 'users', account.uid)
    );

    if (!snapshot.exists()) {
      throw new Error(
        'Profil pengguna tidak ditemukan di Firestore.'
      );
    }

    const profile = snapshot.data();

    if (profile.is_active !== true) {
      throw new Error(
        'Akun Anda tidak aktif. Hubungi administrator.'
      );
    }

    const role = String(profile.role || '')
      .trim()
      .toLowerCase();

    // ======================================
    // LOGIN ADMIN
    // ======================================

    if (role === 'admin') {
      return {
        id: account.uid,
        uid: account.uid,
        email: account.email,
        username: profile.username || '',
        role: 'admin',
        name:
          profile.nama ||
          profile.name ||
          'Admin Front Office',
        initials: 'FO',
      };
    }

    // ======================================
    // LOGIN DOKTER
    // ======================================

    if (role === 'doctor' || role === 'dokter') {
      // Sementara menggunakan pola UID dokter_pros
      // menjadi Document ID doc_pros apabila profil
      // tidak menyimpan id_dokter secara langsung.

      const doctorId =
        profile.id_dokter ||
        profile.doctorId ||
        account.uid.replace(/^dokter_/, 'doc_');

      const doctor = await getDoctor(doctorId);

      if (!doctor) {
        throw new Error(
          'Profil dokter tidak ditemukan di Firestore.'
        );
      }

      if (!doctor.isActive) {
        throw new Error('Profil dokter tidak aktif.');
      }

      return {
        ...doctor,

        id: doctor.id,
        uid: account.uid,
        email: account.email,
        username: profile.username || '',
        role: 'doctor',
      };
    }

    throw new Error(
      'Role pengguna tidak dikenali oleh sistem.'
    );
  }

  // ========================================
  // FILTER DATA JANJI TEMU
  // ========================================

  function appointmentQuery(user) {
    if (!user) {
      throw new Error('Pengguna belum login.');
    }

    if (user.role === 'doctor') {
      return query(
        appointments,
        where('id_dokter', '==', user.id)
      );
    }

    if (user.role === 'admin') {
      return appointments;
    }

    throw new Error('Akses pengguna ditolak.');
  }

  function list(snapshot) {
    return snapshot.docs.map(normalizeAppointment);
  }

  // Data master hanya dibaca dengan izin Firestore yang sudah berlaku.
  function normalizePatient(snapshot) {
    const d = snapshot.data();
    const gender = String(d.jenis_kelamin ?? d.gender ?? '').toLowerCase();
    const type = String(d.jenis_pasien ?? d.tipe_pasien ?? d.patientType ?? '').toLowerCase();
    return {
      patientId: snapshot.id,
      patientName: d.nama_pasien || d.nama_lengkap || d.nama || d.name || '',
      patientRecordNo: d.no_rekam_medis || d.nomor_rekam_medis || d.no_rm || d.patientRecordNo || '',
      patientType: ['dewasa','adult'].includes(type) ? 'adult' : ['anak','anak-anak','child'].includes(type) ? 'child' : '',
      birthDate: normalizeDate(d.tanggal_lahir || d.birthDate),
      phone: String(d.no_whatsapp || d.no_hp || d.nomor_hp || d.no_wa || d.nomor_whatsapp || d.phone || ''),
      gender: ['l','laki-laki','laki_laki','male'].includes(gender) ? 'male' : ['p','perempuan','female'].includes(gender) ? 'female' : '',
      allergies: Array.isArray(d.riwayat_alergi) ? d.riwayat_alergi.join(', ') : String(d.riwayat_alergi || d.alergi || d.allergies || ''),
      address: String(d.alamat_domisili || d.alamat || d.address || ''),
      guardianName: String(d.nama_wali || d.nama_orang_tua || d.guardianName || ''),
    };
  }

  async function loadFormData(user) {
    const account = auth.currentUser;
    if (!account || !user || !['admin','doctor'].includes(user.role)) throw new Error('Pengguna belum login.');
    const verified = await staffProfile(account);
    if (verified.role !== user.role || verified.id !== user.id) throw new Error('Sesi pengguna berubah.');
    const warnings = [];
    let patients = [];
    let services = [];
    const loadPatients = async () => {
      if (verified.role === 'admin') {
        const result = await getDocs(collection(db, 'patients'));
        patients = result.docs.map(normalizePatient).filter((item) => item.patientName);
        if (result.size && !patients.length) warnings.push('Nama pasien belum cocok dengan struktur field database.');
        return;
      }
      // Dokter tidak melakukan list seluruh master pasien. ID berasal dari
      // janji dokter yang dibaca melalui query miliknya, bukan dari input bebas.
      const ownAppointments = await getDocs(appointmentQuery(verified));
      const ids = [...new Set(ownAppointments.docs.map((item) => normalizeAppointment(item).patientId).filter((id) => typeof id === 'string' && id && !id.includes('/')))];
      let denied = false;
      for (let i = 0; i < ids.length; i += 8) {
        const batch = await Promise.allSettled(ids.slice(i,i+8).map((id) => getDoc(doc(db,'patients',id))));
        for (const result of batch) {
          if (result.status === 'rejected') { denied = true; continue; }
          if (result.value.exists()) {
            const item = normalizePatient(result.value);
            if (item.patientName) patients.push(item);
          }
        }
      }
      if (denied) warnings.push('Sebagian profil pasien tidak dapat dibaca. Daftar menggunakan riwayat yang tersedia bagi dokter.');
    };
    const loadServices = async () => {
      const result = await getDocs(collection(db,'services'));
      services = result.docs.map((item) => {
        const d = item.data();
        return { id: item.id, name: d.nama_layanan || d.nama || d.name || d.nama_tindakan || '', active: d.is_active === true, duration: Number(d.durasi_menit) };
      }).filter((item) => item.active && item.name);
      if (result.size && !services.length) warnings.push('Nama layanan belum cocok dengan struktur field database atau layanan tidak aktif.');
    };
    const results = await Promise.allSettled([loadPatients(),loadServices()]);
    if (results[0].status === 'rejected') warnings.push('Master pasien belum dapat dimuat. Periksa izin baca dan struktur Firestore.');
    if (results[1].status === 'rejected') warnings.push('Master layanan belum dapat dimuat. Periksa izin baca dan struktur Firestore.');
    if (auth.currentUser?.uid !== account.uid) throw new Error('Sesi pengguna berubah.');
    return { patients, services, warnings };
  }

  // Aksi admin dan dokter; perubahan status tercatat secara atomik.
  // ERD: ID utama menggunakan ID dokumen Firestore (seperti data yang ada).
  const clean = (v) => typeof v === 'string' ? v.trim() : '';
  const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]+$/.test(v);
  const validDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') &&
    Number.isFinite(Date.parse(`${v}T00:00:00+07:00`)) &&
    normalizeDate(new Date(`${v}T00:00:00+07:00`)) === v;
  const minutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

  async function write(action, user, input = {}) {
    const doctorAction = ['submit', 'resubmit'].includes(action);
    const newAppointment = ['submit', 'create'].includes(action);
    const scheduleEdit = newAppointment || ['edit', 'resubmit'].includes(action);
    const transitions = { approve: ['pending'], revise: ['pending'], resubmit: ['pending', 'needs_revision'], edit: ['confirmed'], complete: ['confirmed'], noShow: ['confirmed'], cancel: ['confirmed'] };
    if (!newAppointment && !Object.hasOwn(transitions, action)) throw new Error('Aksi tidak dikenali.');
    const account = auth.currentUser;
    if (!account || !user) throw new Error('Silakan login kembali.');
    const verified = await staffProfile(account);
    if (verified.role !== (doctorAction ? 'doctor' : 'admin') || verified.role !== user.role || verified.id !== user.id) throw new Error('Akses aksi ditolak.');
    if (!newAppointment && !validId(input.id)) throw new Error('ID janji tidak valid.');
    const reference = newAppointment ? doc(appointments) : doc(appointments, input.id);
    const reason = clean(input.reason);
    if (['revise', 'cancel'].includes(action) && !reason) throw new Error('Alasan wajib diisi.');
    const data = { ...input, doctorId: doctorAction ? verified.id : input.doctorId, patientName: clean(input.patientName), purpose: clean(input.purpose) };
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    const validateTime = (a) => {
      if (!validId(a.doctorId) || !validDay(a.date) || !time.test(a.startTime) || !time.test(a.endTime) || a.startTime >= a.endTime) throw new Error('Tanggal atau jam kunjungan tidak valid.');
    };
    if (scheduleEdit) {
      const validation = validateAppointmentInput(data);
      if (!validation.valid) throw new Error(validation.message);
      validateTime(data);
      if (!validId(data.serviceId)) throw new Error('Pilih tindakan dari daftar layanan Firebase.');
    }
    const isNewPatient = newAppointment && data.patientMode === 'new';
    if (newAppointment && !['existing','new'].includes(data.patientMode)) throw new Error('Pilih jenis pendaftaran pasien.');
    if (isNewPatient && (!['adult','child'].includes(data.patientType) || !validDay(data.birthDate) || data.birthDate > normalizeDate(new Date()) || !['male','female'].includes(data.gender) || !/^\+?[0-9\s-]{8,18}$/.test(clean(data.phone)))) throw new Error('Lengkapi identitas pasien baru.');
    if (isNewPatient && data.patientType === 'child' && !clean(data.guardianName)) throw new Error('Nama orang tua/wali wajib diisi.');
    if (newAppointment && !isNewPatient && !validId(data.patientId)) throw new Error('Pilih pasien terdaftar dari Firestore.');

    // Query server sebelum transaksi. Baca ulang seluruh dokumen relevan di transaksi
    // untuk mendeteksi perubahan paralel pada janji yang sudah ada. Dokumen baru
    // yang dibuat bersamaan belum terkunci; gunakan untuk uji coba satu operator.
    const finishing = ['complete', 'noShow'].includes(action);
    const current = finishing ? { docs: [] } : await getDocsFromServer(appointmentQuery(verified));
    const raw = current.docs.map(d => d.data());
    const statusValue = (canonical, fallback) => raw.find(d => normalizeStatus(d.status) === canonical)?.status || fallback;
    const statuses = { completed: statusValue('completed','selesai'), no_show: statusValue('no_show','tidak_hadir'), pending: statusValue('pending','menunggu'), confirmed: statusValue('confirmed','terkonfirmasi'), needs_revision: statusValue('needs_revision','perlu_penyesuaian'), cancelled: statusValue('cancelled','dibatalkan') };
    const origin = doctorAction ? raw.find(d => ['doctor','dokter'].includes(String(d.asal_pencatatan).toLowerCase()))?.asal_pencatatan || 'dokter' : 'admin';
    const patientNewRef = isNewPatient ? doc(collection(db,'patients')) : null;
    const historyRef = doc(collection(db,'appointment_history'));
    const profileRef = doc(db,'users',account.uid);
    const actionNames = { create:'buat', submit:'buat', approve:'setujui', revise:'minta_penyesuaian', resubmit:'ajukan_ulang', edit:'ubah', complete:'selesai', noShow:'tidak_hadir', cancel:'batal' };
    const nextStatuses = { create:'confirmed', submit:'pending', approve:'confirmed', revise:'needs_revision', resubmit:'pending', edit:'confirmed', complete:'completed', noShow:'no_show', cancel:'cancelled' };
    const labels = { create:'Janji dibuat admin', submit:'Pengajuan janji dibuat dokter', approve:'Pengajuan disetujui admin', revise:reason, resubmit:'Pengajuan dikirim ulang oleh dokter', complete:'Kunjungan selesai', noShow:'Pasien tidak hadir', edit:'Jadwal diperbarui admin', cancel:reason };
    try {
      return await runTransaction(db, async tx => {
        const profile = await tx.get(profileRef);
        const p = profile.data();
        const role = String(p?.role || '').toLowerCase();
        if (auth.currentUser?.uid !== account.uid || p?.is_active !== true || (doctorAction ? !['doctor','dokter'].includes(role) : role !== 'admin')) throw new Error('Akun tidak aktif atau akses berubah.');
        if (doctorAction && (p.id_dokter || p.doctorId || account.uid.replace(/^dokter_/,'doc_')) !== verified.id) throw new Error('Profil dokter tidak cocok.');
        const previousSnap = newAppointment ? null : await tx.get(reference);
        const previousRaw = previousSnap?.data();
        const previous = previousSnap?.exists() ? normalizeAppointment(previousSnap) : null;
        if (!newAppointment) {
          if (!previous || !transitions[action].includes(previous.status)) throw new Error('Status janji sudah berubah atau janji tidak ditemukan. Muat ulang halaman.');
          if (['approve','revise','resubmit'].includes(action) && previous.createdByRole !== 'doctor') throw new Error('Janji ini bukan pengajuan dokter.');
          if (doctorAction && previous.doctorId !== verified.id) throw new Error('Pengajuan bukan milik dokter ini.');
        }
        if (finishing) {
          if (!canFinish(previous)) throw new Error('Waktu mulai janji belum tercapai atau tidak valid.');
          if (['date','startTime','endTime','doctorId','patientId'].some(k => previous[k] !== input.expected?.[k])) {
            throw new Error('Jadwal berubah. Periksa kembali detail janji.');
          }
        }
        const schedule = scheduleEdit ? data : previous;
        const checkSlot = scheduleEdit || action === 'approve';
        let doctor, service, patient, patientRef;
        if (checkSlot) {
          validateTime(schedule);
          if (scheduleEdit) {
            doctor = await tx.get(doc(db,'doctors',schedule.doctorId));
            if (!doctor.exists() || doctor.data()?.is_active === false || (doctorAction && doctor.data()?.id_user && doctor.data().id_user !== account.uid)) throw new Error('Profil dokter tidak valid atau tidak aktif.');
            service = await tx.get(doc(db,'services',schedule.serviceId));
            if (!service.exists() || service.data()?.is_active !== true) throw new Error('Layanan tidak tersedia.');
            // Durasi aktual boleh dipilih: 30, 60, atau 90 menit. Master layanan
            // hanya memberikan saran awal; data master tidak diubah.
            const duration = minutes(schedule.endTime) - minutes(schedule.startTime);
            if (!isAllowedAppointmentDuration(duration)) throw new Error('Pilih durasi kunjungan 30, 60, atau 90 menit.');
            // Perubahan jadwal tidak mengganti identitas atau master pasien lama.
            const patientId = newAppointment ? data.patientId : previous.patientId;
            if (!isNewPatient && !validId(patientId)) throw new Error('Referensi pasien tidak valid.');
            patientRef = isNewPatient ? patientNewRef : doc(db,'patients',patientId);
            if (!isNewPatient) {
              patient = await tx.get(patientRef);
              if (!patient.exists()) throw new Error('Pasien terdaftar tidak ditemukan.');
              const master = normalizePatient(patient);
              if (master.patientType === 'child' && !master.guardianName) throw new Error('Nama wali belum tercatat di master pasien. Hubungi admin.');
            }
          }
          // Termasuk pengajuan pending lain pada hari yang sama, sehingga dua approval
          // atas dokumen yang sudah ada dapat saling mendeteksi lewat retry transaksi.
          const relevant = current.docs.filter(d => {
            const a = normalizeAppointment(d);
            return d.id !== reference.id && a.doctorId === schedule.doctorId && a.date === schedule.date;
          });
          const latest = await Promise.all(relevant.map(d => tx.get(d.ref)));
          const conflict = detectConflict({ ...schedule, excludeId:reference.id, appointments:latest.filter(d=>d.exists()).map(normalizeAppointment) });
          if (conflict.hasConflict) throw new Error(conflict.reason);
        }
        const nextStatus = finishing && previousRaw.status === 'confirmed'
          ? nextStatuses[action] : statuses[nextStatuses[action]];
        let patch = { status:nextStatus };
        let savedPatient = null;
        if (scheduleEdit) {
          const patientName = isNewPatient ? data.patientName : normalizePatient(patient).patientName;
          if (!patientName) throw new Error('Nama pasien pada master kosong.');
          patch = { ...patch, id_dokter:schedule.doctorId, id_layanan:schedule.serviceId, nama_dokter:normalizeDoctor(doctor).name,
            tanggal:schedule.date, jam_mulai:schedule.startTime, jam_selesai:schedule.endTime, durasi_menit:minutes(schedule.endTime)-minutes(schedule.startTime),
            catatan_keluhan:clean(data.complaint) };
          if (newAppointment) Object.assign(patch, { id_pasien:patientRef.id, nama_pasien:patientName, id_user_pencatat:account.uid, tanggal_dibuat:serverTimestamp(), pasien_baru:isNewPatient, asal_pencatatan:origin, alasan_batal:'', alasan_penyesuaian:'', catatan_dummy:'' });
          if (isNewPatient) {
            const newPatientData = { no_rm:`RM-${patientRef.id}`, nama_pasien:patientName, tanggal_lahir:data.birthDate, no_whatsapp:clean(data.phone), jenis_kelamin:data.gender === 'male' ? 'L' : 'P', riwayat_alergi:clean(data.allergies), alamat_domisili:clean(data.address), jenis_pasien:data.patientType === 'child' ? 'anak' : 'dewasa', nama_wali:data.patientType === 'child' ? clean(data.guardianName) : '' };
            tx.set(patientRef, newPatientData);
            savedPatient = normalizePatient({ id: patientRef.id, data: () => newPatientData });
          } else {
            savedPatient = normalizePatient(patient);
          }
        }
        if (action === 'revise') patch.alasan_penyesuaian = reason;
        if (['approve','resubmit'].includes(action)) patch.alasan_penyesuaian = '';
        if (action === 'cancel') patch.alasan_batal = reason;
        if (newAppointment) tx.set(reference,patch); else tx.update(reference,patch);
        tx.set(historyRef,{ id_janji:reference.id, id_user:account.uid, aksi:actionNames[action], status_sebelum:previousRaw?.status || '', status_sesudah:nextStatus, keterangan:labels[action], created_at:serverTimestamp() });
        // Hasil transaksi baru diterima setelah commit sukses. Bentuk record
        // untuk React dari data yang benar-benar ditulis, bukan payload mentah.
        const saved = normalizeAppointment({
          id: reference.id,
          data: () => ({ ...previousRaw, ...patch }),
        });
        const committedFields = {
          status: saved.status,
          revisionReason: saved.revisionReason,
          cancellationReason: saved.cancellationReason,
        };
        if (scheduleEdit) {
          Object.assign(committedFields, savedPatient || {}, {
            doctorId: saved.doctorId,
            serviceId: saved.serviceId,
            date: saved.date,
            startTime: saved.startTime,
            endTime: saved.endTime,
            duration: saved.duration,
            complaint: saved.complaint,
            purpose: saved.purpose || service?.data()?.nama_layanan || saved.serviceId || '',
          });
        }
        const committedAppointment = { ...saved, ...committedFields, id: reference.id };
        // Format lama dipertahankan untuk caller lain.
        return { ...previous, ...data, id:reference.id, status:nextStatuses[action], committedAppointment, committedFields };
      });
    } catch (error) {
      if (error.code === 'permission-denied') throw new Error('Firestore menolak aksi ini. Periksa Rules untuk appointments, patients, dan appointment_history. Transaksi tidak tersimpan.');
      throw error;
    }
  }

  // ERD memakai referensi id_pasien dan id_layanan, bukan duplikasi nama.
  // Hanya baca dokumen terkait janji yang diizinkan Rules; tidak mengubah akses.
  async function loadAppointmentNames(items) {
    const patientIds = [...new Set(items.filter(a => a.patientId && (!a.patientRecordNo || a.patientName.startsWith('ID Pasien:'))).map(a => a.patientId))].filter(validId);
    const serviceIds = [...new Set(items.filter(a => a.serviceId && !a.purpose).map(a => a.serviceId))].filter(validId);
    const people = new Map(); const services = new Map();
    const load = async (ids, col, destination, mapper) => {
      for (let i = 0; i < ids.length; i += 12) {
        await Promise.all(ids.slice(i, i+12).map(async id => {
          try { const snap = await getDoc(doc(db,col,id)); if (snap.exists()) destination.set(id, mapper(snap)); } catch { /* tampilkan ID apabila tidak memiliki izin */ }
        }));
      }
    };
    await Promise.all([load(patientIds, 'patients', people, normalizePatient), load(serviceIds, 'services', services, snap => snap.data().nama_layanan || '')]);
    return { people, services };
  }

  function mergeAppointmentNames(items, people, services) {
    return items.map(a => {
      const person = people.get(a.patientId);
      return { ...a, ...(person || {}), id: a.id, patientId: a.patientId, patientName: person?.patientName || a.patientName,
        patientRecordNo: person?.patientRecordNo || a.patientRecordNo,
        purpose: a.purpose || services.get(a.serviceId) || a.serviceId || '' };
    });
  }

  async function listWithNames(snapshot) {
    const items = list(snapshot);
    const { people, services } = await loadAppointmentNames(items);
    return mergeAppointmentNames(items, people, services);
  }

  // ========================================
  // PUBLIC SERVICE
  // ========================================

  return {
    // LOGIN
    async login({ identifier, password, remember }) {
      const email = String(identifier || '')
        .trim()
        .toLowerCase();

      if (!email || !password) {
        throw new Error(
          'Email dan kata sandi wajib diisi.'
        );
      }

      if (!email.includes('@')) {
        throw new Error(
          'Gunakan alamat email akun Firebase.'
        );
      }

      try {
        await setPersistence(
          auth,
          remember
            ? browserLocalPersistence
            : browserSessionPersistence
        );

        const { user } =
          await signInWithEmailAndPassword(
            auth,
            email,
            password
          );

        try {
          return await staffProfile(user);
        } catch (error) {
          await signOut(auth);
          throw error;
        }

      } catch (error) {
        const code = error.code;

        if (
          [
            'auth/invalid-credential',
            'auth/wrong-password',
            'auth/user-not-found',
            'auth/invalid-login-credentials',
          ].includes(code)
        ) {
          throw new Error(
            'Email atau kata sandi salah.'
          );
        }

        if (code === 'auth/invalid-email') {
          throw new Error(
            'Masukkan alamat email yang valid.'
          );
        }

        if (code === 'auth/user-disabled') {
          throw new Error(
            'Akun pengguna telah dinonaktifkan.'
          );
        }

        if (code === 'auth/too-many-requests') {
          throw new Error(
            'Terlalu banyak percobaan login. Coba lagi nanti.'
          );
        }

        if (code === 'auth/network-request-failed') {
          throw new Error(
            'Tidak dapat terhubung ke Firebase. Periksa internet.'
          );
        }

        if (code === 'permission-denied') {
          throw new Error(
            'Akses Firestore ditolak. Periksa Firebase Rules.'
          );
        }

        throw error;
      }
    },

    // LOGOUT
    logout() {
      return signOut(auth);
    },

    // MEMANTAU SESI LOGIN
    watchSession(onUser, onError) {
      return onAuthStateChanged(
        auth,
        (account) => {
          staffProfile(account)
            .then((profile) => {
              if (
                auth.currentUser?.uid === account?.uid
              ) {
                onUser(profile);
              }
            })
            .catch((error) => {
              if (
                auth.currentUser?.uid === account?.uid
              ) {
                onError(error);
              }
            });
        },
        onError
      );
    },

    // Master tindakan untuk filter riwayat admin/dokter, tanpa membaca master pasien.
    async listHistoryServices() {
      const account = auth.currentUser;
      if (!account) throw new Error('Pengguna belum login.');
      const verified = await staffProfile(account);
      if (!['admin', 'doctor'].includes(verified.role)) throw new Error('Akses filter riwayat ditolak.');
      const snapshot = await getDocs(collection(db, 'services'));
      if (auth.currentUser?.uid !== account.uid) throw new Error('Sesi pengguna berubah.');
      return snapshot.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          name: String(data.nama_layanan || data.nama || data.name || data.nama_tindakan || '').trim(),
        };
      }).filter((item) => item.name);
    },

    // MENGAMBIL DATA JANJI TEMU
    async listAppointments(user) {
      // Refresh eksplisit setelah write harus membaca keadaan server terbaru.
      const snapshot = await getDocsFromServer(
        appointmentQuery(user)
      );

      return listWithNames(snapshot);
    },

    // MEMANTAU DATA DOKTER SECARA REALTIME
    watchDoctors(user, onData, onError) {
      if (user.role === 'doctor') {
        return onSnapshot(
          doc(db, 'doctors', user.id),
          (snapshot) => {
            onData(
              snapshot.exists()
                ? [normalizeDoctor(snapshot)]
                : []
            );
          },
          onError
        );
      }

      if (user.role === 'admin') {
        return onSnapshot(
          collection(db, 'doctors'),
          (snapshot) => {
            onData(
              snapshot.docs.map(normalizeDoctor)
            );
          },
          onError
        );
      }

      onError(new Error('Akses ditolak.'));

      return () => {};
    },

    // MEMANTAU JANJI TEMU SECARA REALTIME
    watchAppointments(user, onData, onError) {
      let active = true;
      let revision = 0;
      let people = new Map();
      let services = new Map();
      const stop = onSnapshot(appointmentQuery(user), (snapshot) => {
        if (!active) return;
        const current = ++revision;
        const items = list(snapshot);

        // Kirim perubahan status/jam/jumlah janji segera, tanpa menunggu seluruh
        // data master. Nama yang sudah berhasil dibaca digunakan sementara.
        const baseItems = mergeAppointmentNames(items, people, services);
        onData(baseItems);

        loadAppointmentNames(items).then((names) => {
          if (!active || current !== revision) return;
          people = names.people;
          services = names.services;
          // Parameter kedua membuat App hanya menerapkan enrichment jika
          // state masih berasal dari snapshot ini (bukan hasil read terbaru).
          onData(mergeAppointmentNames(items, people, services), baseItems);
        }).catch(err => { if (active && current === revision) onError(err); });
      }, (err) => {
        if (!active) return;
        revision += 1;
        onError(err);
      });
      return () => { active = false; revision += 1; stop(); };
    },

    loadFormData,
    write,
  };
}