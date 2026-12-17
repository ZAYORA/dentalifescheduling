import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, ChevronLeft, Sparkles, Send, Stethoscope, Search, X } from 'lucide-react';
import { DOCTORS, getLocalDateStr, STANDARD_PRACTICE_SLOTS } from '../../data/seedData';
import { detectConflict, validateAppointmentInput } from '../../utils/scheduleUtils';
import { SlotAvailabilityCheck } from '../SlotAvailabilityCheck';

function addDuration(start, duration) {
  if (!/^\d{2}:\d{2}$/.test(start || '') || !Number.isInteger(duration) || duration <= 0) return '';
  const [hour, minute] = start.split(':').map(Number);
  const total = hour * 60 + minute + duration;
  if (hour > 23 || minute > 59 || total >= 1440) return '';
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const emptyDetails = { patientId: '', patientType: '', birthDate: '', phone: '', gender: '', allergies: '', address: '', guardianName: '' };
function detailsOf(item = {}) {
  return Object.fromEntries(Object.keys(emptyDetails).map((key) => [key, item[key] || '']));
}

export function AdminAppointmentForm({ appointments = [], initialData, onClose, onSubmit, onParseWhatsApp, readOnly = false, doctor, loadFormData }) {
  const isDoctor = Boolean(doctor);
  const [details, setDetails] = useState(() => detailsOf(initialData || {}));
  const [serviceId, setServiceId] = useState(initialData?.serviceId || '');
  const [complaint, setComplaint] = useState(initialData?.complaint || '');
  const [master, setMaster] = useState({ patients: [], services: [], warnings: [] });
  const [loadingMaster, setLoadingMaster] = useState(Boolean(loadFormData));
  const [selectedPatient, setSelectedPatient] = useState(initialData?.patientId || initialData?.patientRecordNo || '');
  const [patientSearch, setPatientSearch] = useState('');
  const setDetail = (key, value) => setDetails((previous) => ({ ...previous, [key]: value }));
  useEffect(() => {
    let active = true;
    if (!loadFormData) { setLoadingMaster(false); return; }
    setLoadingMaster(true);
    Promise.resolve().then(loadFormData).then((result) => {
      if (active) setMaster(result);
    }).catch((error) => {
      if (active) setMaster({ patients: [], services: [], warnings: [error.message || 'Gagal membaca data master.'] });
    }).finally(() => { if (active) setLoadingMaster(false); });
    return () => { active = false; };
  }, [loadFormData]);
  const isEdit = Boolean(initialData?.id);
  const [patientName, setPatientName] = useState(initialData?.patientName || '');
  const [patientRecordNo, setPatientRecordNo] = useState(initialData?.patientRecordNo || '');
  const [patientMode, setPatientMode] = useState(initialData?.patientId || initialData?.patientRecordNo ? 'existing' : 'new');
  const [chosenDoctorId, setDoctorId] = useState(initialData?.doctorId || DOCTORS[0]?.id || '');
  const doctorId = isDoctor ? doctor.id : chosenDoctorId;
  const [date, setDate] = useState(initialData?.date || getLocalDateStr());
  const [defaultSlot] = useState(() => STANDARD_PRACTICE_SLOTS.find((slot) =>
    !detectConflict({ appointments, doctorId, date, ...slot }).hasConflict
  ) || STANDARD_PRACTICE_SLOTS[0]);
  const [startTime, setStartTime] = useState(initialData?.startTime || defaultSlot.startTime);
  const [endTime, setEndTime] = useState(initialData?.endTime || defaultSlot.endTime);
  const [purpose, setPurpose] = useState(initialData?.purpose || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showExtractor, setShowExtractor] = useState(false);
  const [waText, setWaText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const patients = useMemo(() => {
    const byKey = new Map();
    for (const item of [...appointments, ...master.patients]) {
      if (isDoctor && !master.patients.includes(item) && item.doctorId !== doctor.id) continue;
      const key = item.patientId || item.patientRecordNo;
      if (!key || !item.patientName) continue;
      const previous = byKey.get(key) || {};
      byKey.set(key, { ...previous, ...Object.fromEntries(Object.entries(item).filter(([, value]) => value !== '' && value != null)), key });
    }
    return [...byKey.values()].sort((a, b) => a.patientName.localeCompare(b.patientName, 'id'));
  }, [appointments, master.patients, isDoctor, doctor?.id]);
  const filteredPatients = useMemo(() => {
    const term = patientSearch.trim().toLocaleLowerCase('id-ID');
    if (!term) return [];
    return patients.filter((patient) =>
      String(patient.patientName || '').toLocaleLowerCase('id-ID').includes(term)
    );
  }, [patients, patientSearch]);

  useEffect(() => {
    if (!isEdit || !selectedPatient) return;
    const item = master.patients.find((patient) => patient.patientId === selectedPatient || patient.patientRecordNo === selectedPatient);
    if (!item) return;
    setDetails((previous) => ({ ...previous, ...Object.fromEntries(Object.entries(detailsOf(item)).filter(([,value]) => value !== '')) }));
    if (item.patientRecordNo) setPatientRecordNo(item.patientRecordNo);
    if (item.patientName) setPatientName(item.patientName);
  }, [master.patients, isEdit, selectedPatient]);
  const services = master.services;
  const selectedService = services.find(item => item.id === serviceId);
  const duration = selectedService?.duration;
  const expectedEnd = addDuration(startTime, duration);
  useEffect(() => {
    if (duration) setEndTime(addDuration(startTime, duration));
  }, [duration, startTime]);
  useEffect(() => {
    if (selectedService) setPurpose(selectedService.name);
  }, [selectedService]);
  const durationInvalid = !duration || !expectedEnd || endTime !== expectedEnd;
  const slotSummary = STANDARD_PRACTICE_SLOTS.map((slot) => {
    const end = addDuration(slot.startTime, duration);
    return { startTime: slot.startTime, endTime: end, conflict: detectConflict({ appointments, doctorId, date, startTime: slot.startTime, endTime: end, excludeId: initialData?.id }) };
  });

  const conflict = detectConflict({
    appointments, doctorId, date, startTime, endTime, excludeId: initialData?.id,
  });

  const changePatientMode = (mode) => {
    if (mode === patientMode) return;
    setPatientMode(mode);
    setPatientRecordNo('');
    setPatientName('');
    setSelectedPatient('');
    setPatientSearch('');
    setDetails({ ...emptyDetails });
  };

  const selectPatient = (key) => {
    const item = patients.find((patient) => patient.key === key);
    setSelectedPatient(key);
    setPatientSearch(item?.patientName || '');
    setError('');
    setPatientRecordNo(item?.patientRecordNo || '');
    setPatientName(item?.patientName || '');
    setDetails(detailsOf(item || {}));
  };

  const handlePatientSearch = (value) => {
    setPatientSearch(value);
    // Nama yang diketik belum menjadi pasien terpilih.
    setSelectedPatient('');
    setPatientName('');
    setPatientRecordNo('');
    setDetails({ ...emptyDetails });
    setError('');
  };

  const handleExtractWa = async () => {
    const text = waText.trim();
    if (!text) {
      setAiResult({ error: 'Masukkan isi pesan WhatsApp terlebih dahulu.' });
      return;
    }
    setExtracting(true);
    setAiResult(null);
    try {
      const result = await onParseWhatsApp(text);
      if (!result.ok || !result.extracted) {
        throw new Error(result.error || 'Data janji belum ditemukan dalam pesan.');
      }

      if (result.intent === 'pembatalan' || result.intent === 'ubah_jadwal' || result.intent === 'batal_janji') {
        throw new Error('Buka janji yang sudah ada untuk mengubah atau membatalkan jadwal.');
      }
      const extracted = result.extracted;
      if (extracted.patientName) {
        setPatientName(extracted.patientName);
        setPatientMode('new');
        setPatientRecordNo('');
        setSelectedPatient('');
        setPatientSearch('');
        setDetails({ ...emptyDetails });
      }
      if (DOCTORS.some((doctor) => doctor.id === extracted.doctorId)) setDoctorId(extracted.doctorId);
      if (extracted.date) setDate(extracted.date);
      if (extracted.startTime) setStartTime(extracted.startTime);
      if (extracted.endTime) setEndTime(extracted.endTime);
      else if (extracted.startTime && result.source === 'Aturan lokal') setEndTime('');
      if (extracted.purpose) {
        const matchedService = findMatchingService(extracted.purpose, services);
        if (matchedService) {
          setServiceId(matchedService.id);
          setPurpose(matchedService.name);
          if (extracted.startTime) {
            setEndTime(addDuration(extracted.startTime, matchedService.duration));
          }
        } else {
          setPurpose(extracted.purpose);
          setServiceId('');
          setEndTime(extracted.startTime ? '' : endTime);
        }
      }
      const missingFields = Array.isArray(result.missingFields) ? result.missingFields : [];
      const modelWarning = result.warning ? ` ${result.warning}` : '';
      const missingText = missingFields.length ? ` Field yang masih perlu dilengkapi: ${missingFields.join(', ')}.` : '';
      setAiResult({
        message: `Data dari pesan sudah ditambahkan. Periksa isian sebelum menyimpan.${missingText}${modelWarning}`,
      });
    } catch (err) {
      setAiResult({ error: err.message || 'Pesan gagal diproses. Silakan isi jadwal secara manual.' });
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (event = {}) => {
    event.preventDefault();
    if (readOnly || !doctorId || submitting || extracting || conflict.hasConflict) return;
    if (durationInvalid) { setError('Pilih layanan dan jam mulai yang valid.'); return; }
    const check = validateAppointmentInput({ patientName, doctorId, date, startTime, endTime, purpose });
    if (!check.valid) { setError(check.message); return; }
    if (patientMode === 'existing' && !isEdit && !selectedPatient) { setError('Pilih pasien terlebih dahulu.'); return; }
    if (patientMode === 'new' && details.patientType === 'child' && !details.guardianName.trim()) {
      setError('Nama orang tua atau wali wajib diisi untuk pasien anak-anak.'); return;
    }
    if (patientMode === 'new' && (!details.patientType || !details.birthDate || details.birthDate > getLocalDateStr() || !details.gender || !/^\+?[0-9\s-]{8,18}$/.test(details.phone.trim()))) {
      setError('Lengkapi jenis pasien, tanggal lahir, jenis kelamin, dan nomor HP.'); return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        ...details, guardianName: details.patientType === 'child' ? details.guardianName.trim() : '',
        patientMode, patientName, doctorId, date, startTime, endTime, purpose, serviceId, complaint,
        ...(patientRecordNo && { patientRecordNo }),
      }, initialData?.id);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan janji.');
    } finally {
      setSubmitting(false);
    }
  };

  function normalizeTreatmentName(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function findMatchingService(extractedPurpose, services) {
    const normalizedPurpose = normalizeTreatmentName(extractedPurpose);
    if (!normalizedPurpose) return null;

    return services.find((service) => {
      const normalizedName = normalizeTreatmentName(service.name);
      return normalizedName === normalizedPurpose
        || normalizedName.includes(normalizedPurpose)
        || normalizedPurpose.includes(normalizedName);
    }) || null;
  }

  return (
    <section className="appointment-page shared-appointment-form">
      <style>{`
        .shared-appointment-form .patient-extra-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
        .shared-appointment-form .patient-choice-row { display:flex; flex-wrap:wrap; gap:8px; }
        .shared-appointment-form .patient-choice-row .btn { flex:1 1 120px; justify-content:center; }
        .shared-appointment-form .locked-doctor { display:flex; align-items:center; gap:12px; padding:12px; border-radius:9px; background:#edf2eb; color:#465e47; }
        .shared-appointment-form .locked-doctor small { display:block; margin-top:3px; }
        .shared-appointment-form .form-group textarea { min-height:80px; resize:vertical; }
        .shared-appointment-form .patient-search-field {position:relative; width:100%;}
        .shared-appointment-form .patient-search-field > svg {position:absolute; left:13px; top:50%; transform:translateY(-50%); color:#718174; pointer-events:none;}
        .shared-appointment-form .patient-search-field input {width:100%; box-sizing:border-box; padding-left:39px;}
        .shared-appointment-form .patient-search-hint {display:block; font-size:12px; color:var(--text-muted,#64748b); margin-top:5px;}
        .shared-appointment-form .patient-search-selected {display:flex; align-items:center; gap:5px; font-size:12px; color:#47664a;}
        .shared-appointment-form .patient-search-results {max-height:200px; overflow-y:auto; border:1px solid #dfe6df; border-radius:9px; background:#fff;}
        .shared-appointment-form .patient-search-result {display:flex; width:100%; align-items:center; justify-content:space-between; gap:12px; padding:10px 13px; text-align:left; background:#fff; border:0; border-bottom:1px solid #eef1ee; cursor:pointer; font:inherit; color:var(--text-main,#25332a);}
        .shared-appointment-form .patient-search-result:last-child {border-bottom:0;}
        .shared-appointment-form .patient-search-result:hover, .shared-appointment-form .patient-search-result:focus-visible {background:#edf2eb;}
        .shared-appointment-form .patient-search-result strong {font-size:13px; font-weight:600;}
        .shared-appointment-form .patient-search-result small {display:block; margin-top:3px; font-size:11px; color:#68766c;}
        .shared-appointment-form .patient-search-arrow {transform:rotate(180deg); color:#577358; flex-shrink:0;}
        .shared-appointment-form .patient-search-more {padding:8px 13px;}
        @media(max-width:600px) { .shared-appointment-form .patient-extra-grid {grid-template-columns:1fr;} }
      `}</style>
      <header className="page-intro">
        <button type="button" className="link-action appointment-back" onClick={onClose} disabled={submitting}>
          {isDoctor ? <X size={15} /> : <ChevronLeft size={15} />} {isDoctor ? 'Tutup' : 'Kembali'}
        </button>
        <h1 className="page-heading" id={isDoctor ? 'proposal-modal-title' : undefined}>{isDoctor ? (isEdit ? 'Perbaiki Pengajuan Janji' : 'Formulir Ajukan Janji') : (isEdit ? 'Ubah Janji Temu Pasien' : 'Form Janji Temu Pasien')}</h1>
        <p className="page-subheading">Isi data pasien, layanan, dan waktu kunjungan.</p>
      </header>
      {initialData?.status === 'needs_revision' && initialData.revisionReason && <div className="alert-box danger"><AlertCircle size={17} />Catatan FO: {initialData.revisionReason}</div>}
      <form className="appointment-form" onSubmit={handleSubmit}>
        {loadingMaster && <div className="alert-box info" role="status">Memuat data pasien dan layanan…</div>}
        {master.warnings.map((warning) => <div className="alert-box info" key={warning} role="status">{warning}</div>)}
        <section className="card form-section" aria-labelledby="appointment-patient-title">
          <div className="form-section-heading">
            <h2 id="appointment-patient-title">1. Data Pasien</h2>
            {!isEdit && (
              <div className="segmented-control" aria-label="Pilihan pasien">
                <button type="button" className={`segmented-btn ${patientMode === 'existing' ? 'active' : ''}`}
                  aria-pressed={patientMode === 'existing'} onClick={() => changePatientMode('existing')}>Pasien Terdaftar</button>
                <button type="button" className={`segmented-btn ${patientMode === 'new' ? 'active' : ''}`}
                  aria-pressed={patientMode === 'new'} onClick={() => changePatientMode('new')}>Pasien Baru</button>
              </div>
            )}
          </div>
          {!isEdit && patientMode === 'existing' && (
            <div className="form-group">
              <label className="form-label" htmlFor="appointment-patient-record">Cari Pasien</label>
              <div className="patient-search-field">
                <Search size={17} aria-hidden="true" />
                <input id="appointment-patient-record" type="search" className="form-control"
                  value={patientSearch} placeholder="Ketik nama pasien..." autoComplete="off"
                  aria-describedby="patient-search-hint"
                  onChange={(event) => handlePatientSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !selectedPatient) {
                      event.preventDefault();
                      if (filteredPatients.length === 1) selectPatient(filteredPatients[0].key);
                    }
                  }} />
              </div>
              {selectedPatient ? (
                <small className="patient-search-selected" id="patient-search-hint"><Check size={14} /> Pasien dipilih. Ketik ulang untuk mengganti pasien.</small>
              ) : (
                <>
                  <small id="patient-search-hint" role="status" className="patient-search-hint">
                    {!patientSearch.trim() ? 'Ketik nama pasien yang ingin dicari.'
                      : loadingMaster ? 'Memuat data pasien…'
                      : filteredPatients.length ? `${filteredPatients.length} pasien ditemukan. Pilih salah satu.`
                      : 'Nama pasien tidak ditemukan pada data yang dapat diakses.'}
                  </small>
                  {filteredPatients.length > 0 && (
                    <div className="patient-search-results" aria-label="Hasil pencarian pasien">
                      {filteredPatients.slice(0, 30).map((patient) => (
                        <button type="button" key={patient.key} className="patient-search-result" onClick={() => selectPatient(patient.key)}>
                          <span><strong>{patient.patientName}</strong>{patient.patientRecordNo && <small>{patient.patientRecordNo}</small>}</span>
                          <ChevronLeft className="patient-search-arrow" size={16} aria-hidden="true" />
                        </button>
                      ))}
                      {filteredPatients.length > 30 && <small className="patient-search-hint patient-search-more">Perjelas nama untuk melihat hasil lainnya.</small>}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <div className="form-group">
            <span className="form-label">Jenis Pasien {patientMode === 'new' && '*'}</span>
            <div className="patient-choice-row" aria-label="Jenis pasien">
              {[['adult','Pasien Dewasa'],['child','Pasien Anak-anak']].map(([value,label]) => <button type="button" key={value} className={`btn btn-sm ${details.patientType === value ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={details.patientType === value} disabled={patientMode === 'existing'} onClick={() => setDetails((previous) => ({ ...previous, patientType: value, guardianName: value === 'adult' ? '' : previous.guardianName }))}>{label}</button>)}
            </div>
          </div>
          <div className="form-row-2">
            <label className="form-group">
              <span className="form-label">Nama Pasien</span>
              <input type="text" className="form-control" value={patientName} placeholder="Nama lengkap pasien"
                onChange={(event) => setPatientName(event.target.value)} readOnly={patientMode === 'existing'} required />
            </label>
            <label className="form-group">
              <span className="form-label">Nomor Pasien</span>
              <input type="text" className="form-control" value={patientRecordNo}
                placeholder="Dibuat saat janji disimpan" readOnly />
            </label>
          </div>

          {details.patientType === 'child' && (
            <label className="form-group">
              <span className="form-label">Nama Orang Tua / Wali *</span>
              <input type="text" className="form-control" value={details.guardianName}
                placeholder="Masukkan nama lengkap orang tua atau wali"
                onChange={(event) => setDetail('guardianName', event.target.value)} readOnly={patientMode === 'existing'} required={patientMode === 'new'} />
              <small style={{ color: 'var(--text-muted)' }}>
                {patientMode === 'existing' ? 'Nama wali mengikuti data master pasien.' : 'Wajib diisi untuk pasien anak-anak.'}
              </small>
            </label>
          )}
          <div className="patient-extra-grid">
            <label className="form-group"><span className="form-label">Tanggal Lahir {patientMode === 'new' && '*'}</span><input type="date" className="form-control" value={details.birthDate} max={getLocalDateStr()} readOnly={patientMode === 'existing'} required={patientMode === 'new'} onChange={(e)=>setDetail('birthDate',e.target.value)} /></label>
            <label className="form-group"><span className="form-label">Nomor WhatsApp / HP {patientMode === 'new' && '*'}</span><input type="tel" className="form-control" value={details.phone} readOnly={patientMode === 'existing'} required={patientMode === 'new'} onChange={(e)=>setDetail('phone',e.target.value)} placeholder="Contoh: 081234567890" /></label>
            <div className="form-group"><span className="form-label">Jenis Kelamin {patientMode === 'new' && '*'}</span><div className="patient-choice-row" aria-label="Jenis kelamin">{[['male','Laki-laki'],['female','Perempuan']].map(([value,label])=><button key={value} type="button" className={`btn btn-sm ${details.gender === value ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={details.gender === value} disabled={patientMode === 'existing'} onClick={()=>setDetail('gender',value)}>{label}</button>)}</div></div>
            <label className="form-group"><span className="form-label">Riwayat Alergi (Opsional)</span><input className="form-control" value={details.allergies} readOnly={patientMode === 'existing'} onChange={(e)=>setDetail('allergies',e.target.value)} placeholder="Contoh: Penisilin" /></label>
            <label className="form-group"><span className="form-label">Alamat Domisili (Opsional)</span><input className="form-control" value={details.address} readOnly={patientMode === 'existing'} onChange={(e)=>setDetail('address',e.target.value)} placeholder="Kota / Kecamatan" /></label>
          </div>
          {patientMode === 'existing' && <small style={{color:'var(--text-muted)'}}>Identitas mengikuti data pasien yang tersedia. Kolom kosong berarti data belum tersedia; perubahan master pasien tidak dilakukan dari formulir ini.</small>}

          {!isDoctor && !isEdit && onParseWhatsApp && (
            <div className="extractor">
              <button type="button" className="link-action" onClick={() => setShowExtractor(!showExtractor)}
                aria-expanded={showExtractor}>
                <Sparkles size={16} /> Isi dari Pesan WhatsApp
              </button>
              {showExtractor && (
                <div className="extractor-body">
                  <label className="form-group">
                    <span className="form-label">Pesan WhatsApp</span>
                    <textarea className="form-control" rows={3} value={waText}
                      onChange={(event) => setWaText(event.target.value)} placeholder="Tempel pesan pasien di sini" />
                  </label>
                  <div className="form-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleExtractWa} disabled={extracting}>
                      {extracting ? 'Memproses…' : 'Ekstrak ke Formulir'}
                    </button>
                  </div>
                  {aiResult && (
                    <div className={`alert-box ${aiResult.error ? 'danger' : 'success'}`} role="status">
                      {aiResult.error || aiResult.message}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="card form-section" aria-labelledby="appointment-doctor-title">
          <div className="form-section-heading"><h2 id="appointment-doctor-title">2. Layanan &amp; Dokter</h2></div>
          {isDoctor ? <div className="locked-doctor"><Stethoscope size={22}/><div><strong>{doctor.name}</strong><small>Otomatis dari akun login</small></div></div> : <fieldset className="doctor-options">
            <legend className="form-label">Dokter Pemeriksa</legend>
            {DOCTORS.length === 0 && <p className="page-subheading">Belum ada data dokter.</p>}
            <div className="doctor-option-grid">
              {DOCTORS.map((doctor) => (
                <label className={`doctor-option ${doctorId === doctor.id ? 'selected' : ''}`} key={doctor.id}>
                  <span className="avatar-circle light">{doctor.initials}</span>
                  <span><strong>{doctor.shortName}</strong><small>{doctor.specialization}</small></span>
                  <input type="radio" name="doctor" value={doctor.id} checked={doctorId === doctor.id}
                    onChange={() => setDoctorId(doctor.id)} />
                </label>
              ))}
            </div>
          </fieldset>}
          <label className="form-group">
            <span className="form-label">Tindakan / Prosedur *</span>
            {services.length ? <select className="form-control" value={serviceId} required onChange={(event) => {const id = event.target.value; setServiceId(id); setPurpose(services.find((item)=>item.id===id)?.name || '');}}>
              <option value="">Pilih tindakan atau prosedur</option>
              {serviceId && !services.some((item)=>item.id===serviceId) && <option value={serviceId}>{purpose || serviceId} (layanan sebelumnya)</option>}
              {services.map((item)=><option key={item.id} value={item.id}>{item.name} · {item.duration} menit</option>)}
            </select> : <input type="text" className="form-control" value={purpose} placeholder="Contoh: Pembersihan karang gigi" onChange={(event) => { setPurpose(event.target.value); setServiceId(''); }} required />}
          </label>
        </section>

        <section className="card form-section" aria-labelledby="appointment-time-title">
          <div className="form-section-heading"><h2 id="appointment-time-title">3. Jadwal Kunjungan</h2></div>
          <div className="appointment-time-grid">
            <div className="appointment-time-inputs">
              <label className="form-group">
                <span className="form-label">Tanggal Kunjungan</span>
                <input type="date" className="form-control" value={date} onChange={(event) => setDate(event.target.value)} required />
              </label>
              <div className="form-row-2">
                <label className="form-group">
                  <span className="form-label">Jam Mulai</span>
                  <input type="time" className="form-control" value={startTime} onChange={(event) => setStartTime(event.target.value)} required />
                </label>
                <label className="form-group">
                  <span className="form-label">Jam Selesai</span>
                  <input type="time" className="form-control" value={endTime} readOnly required />
                </label>
              </div>
            </div>
            <div>
              <div className="form-label">Slot Jam Praktik</div>
              <div className="appointment-slot-grid">
                {slotSummary.map((slot) => {
                  const unavailable = slot.conflict.hasConflict || !date || !slot.endTime;
                  const selected = startTime === slot.startTime && endTime === slot.endTime && !unavailable;
                  return (
                    <button type="button" key={slot.startTime} className={`appointment-slot ${selected ? 'selected' : ''}`}
                      disabled={unavailable} aria-pressed={selected}
                      onClick={() => { setStartTime(slot.startTime); setEndTime(slot.endTime); }}>
                      <strong>{slot.startTime}–{slot.endTime}</strong>
                      <small>{!slot.endTime ? 'Pilih layanan' : slot.conflict.hasConflict ? 'Tidak tersedia' : selected ? 'Dipilih' : 'Tersedia'}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {duration && expectedEnd ? <SlotAvailabilityCheck appointments={appointments} doctorId={doctorId} date={date}
            startTime={startTime} endTime={endTime} excludeId={initialData?.id} /> : <div className="alert-box info">Pilih layanan terlebih dahulu untuk menentukan durasi dan slot.</div>}
        </section>

        <section className="card form-section"><label className="form-group"><span className="form-label">4. Catatan Khusus / Keluhan Pasien (Opsional)</span><textarea className="form-control" value={complaint} onChange={(e)=>setComplaint(e.target.value)} placeholder="Tuliskan keluhan utama pasien atau catatan khusus..." /></label></section>
        {isDoctor && <div className="alert-box info">Pengajuan menunggu persetujuan Admin FO sebelum menjadi jadwal terkonfirmasi.</div>}
        {readOnly && <div className="alert-box info" role="status">Penyimpanan hanya tersedia ketika Firebase terhubung.</div>}
        {error && <div className="alert-box danger" role="alert"><AlertCircle size={17} />{error}</div>}
        <div className="form-actions form-submit">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={readOnly || !doctorId || submitting || extracting || conflict.hasConflict || durationInvalid}>
            {isDoctor ? <Send size={16}/> : <Check size={16}/>}
            {submitting ? 'Menyimpan…' : isDoctor ? (isEdit ? 'Kirim Ulang Pengajuan' : 'Kirim Pengajuan') : isEdit ? 'Simpan Perubahan' : 'Simpan Janji Terkonfirmasi'}
          </button>
        </div>
      </form>
    </section>
  );
}
