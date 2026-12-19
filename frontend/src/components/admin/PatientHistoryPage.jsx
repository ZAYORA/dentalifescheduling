import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ChevronDown, Search, Users } from 'lucide-react';
import { DOCTORS } from '../../data/seedData';
import { scheduleService } from '../../services/scheduleService';
import {
  formatIndonesianDate,
  getStatusBadgeClass,
  getStatusLabel,
  groupPatientAppointments,
} from '../../utils/scheduleUtils';

const HISTORY_FILTER_STYLES = `
  .history-page .toolbar-card.history-toolbar.history-toolbar-with-doctors {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
  }
  .history-filter-search-row {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 12px;
  }
  .history-filter-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex: 1 1 160px;
    min-width: 0;
  }
  .history-filter-name {
    flex: 2 1 275px;
  }
  .history-filter-field .search-field {
    width: 100%;
  }
  .history-filter-field > span {
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 700;
  }
  .history-filter-field .form-control {
    min-height: 39px;
    padding: 7px 10px;
    font-size: 13px;
    border-color: var(--border-light);
    border-radius: 8px;
  }
  .history-filter-reset {
    min-height: 39px;
  }
  .history-filter-error {
    font-size: 12px;
    color: var(--text-muted);
    margin: 0;
  }
  .history-filter-count {
    color: var(--text-muted);
    font-size: 13px;
    white-space: nowrap;
    align-self: flex-end;
    margin-bottom: 10px;
  }
  .history-doctor-filters {
    padding-top: 14px;
    border-top: 1px solid var(--border-light);
    width: 100%;
  }
  .history-doctor-filters .filter-chip {
    flex: 1 1 auto;
    justify-content: center;
    align-items: center;
    text-align: center;
    white-space: nowrap;
  }
  @media (max-width: 600px) {
    .history-filter-field { flex-basis: 100%; }
    .history-filter-name { flex-basis: 100%; }
    .history-doctor-filters .filter-chip {
      flex: 1 1 45%;
      white-space: normal;
    }
  }
`;

// ID layanan mengidentifikasi tindakan secara akurat; purpose dapat berisi keluhan,
// sehingga tidak boleh dijadikan nama tindakan untuk data Firebase.
function historyServiceKey(appointment) {
  const id = String(appointment.serviceId || '').trim();
  if (id) return `id:${id}`;
  const name = String(appointment.serviceName || appointment.treatmentName || '').trim();
  if (name) return `name:${name}`;
  return 'missing';
}

// Urutkan berdasarkan tanggal janji, lalu jam mulai (terbaru terlebih dahulu).
// Waktu pembuatan dipakai hanya jika dua janji mempunyai tanggal dan jam yang sama.
function compareHistoryNewest(a, b) {
  const dateOrder = String(b?.date || '').localeCompare(String(a?.date || ''));
  if (dateOrder) return dateOrder;

  const minutes = (value) => {
    const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
    return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
  };
  const timeOrder = minutes(b?.startTime) - minutes(a?.startTime);
  if (timeOrder) return timeOrder;

  const createdTime = (item) => Date.parse(item?.createdAt || '') || 0;
  const createdOrder = createdTime(b) - createdTime(a);
  if (createdOrder) return createdOrder;
  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

export function PatientHistoryPage({ currentUser, appointments, query = '', onQueryChange, onSelectAppointment }) {
  const isDoctor = currentUser?.role === 'doctor';
  // Batasi data di halaman, selain pembatasan query Firestore di level service.
  const scopedAppointments = useMemo(() => {
    if (currentUser?.role === 'admin') return appointments;
    if (currentUser?.role === 'doctor' && currentUser.id) {
      return appointments.filter((item) => item.doctorId === currentUser.id);
    }
    return [];
  }, [appointments, currentUser?.role, currentUser?.id]);
  const [expandedKey, setExpandedKey] = useState(null);
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [treatmentFilter, setTreatmentFilter] = useState('all');
  const [services, setServices] = useState([]);
  const [serviceLoading, setServiceLoading] = useState(true);
  const [serviceError, setServiceError] = useState(false);

  useEffect(() => {
    let active = true;
    scheduleService.listHistoryServices()
      .then((items) => {
        if (active) setServices(items);
      })
      .catch(() => {
        if (active) setServiceError(true);
      })
      .finally(() => {
        if (active) setServiceLoading(false);
      });
    return () => { active = false; };
  }, []);

  const serviceOptions = useMemo(() => {
    const master = new Map(services.map((item) => [`id:${item.id}`, item.name]));
    const found = new Map();
    for (const appointment of scopedAppointments) {
      const key = historyServiceKey(appointment);
      const id = String(appointment.serviceId || '').trim();
      const explicitName = String(appointment.serviceName || appointment.treatmentName || '').trim();
      const name = master.get(key) || explicitName ||
        (id ? `ID Tindakan: ${id}` : 'Tindakan belum tercatat');
      if (master.has(key) || explicitName || !found.has(key)) found.set(key, name);
    }
    return [...found].map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));
  }, [scopedAppointments, services]);

  const serviceLabels = useMemo(() => new Map(serviceOptions.map(({ value, label }) => [value, label])), [serviceOptions]);

  // Filter janji sebelum pengelompokan: detail, jumlah janji, dan tanggal
  // terakhir pasien selalu sesuai kombinasi dokter, tanggal, dan tindakan.
  const filteredAppointments = useMemo(() => scopedAppointments.filter((item) =>
    (isDoctor || doctorFilter === 'all' || item.doctorId === doctorFilter) &&
    (!dateFilter || item.date === dateFilter) &&
    (treatmentFilter === 'all' || historyServiceKey(item) === treatmentFilter)
  ), [scopedAppointments, isDoctor, doctorFilter, dateFilter, treatmentFilter]);

  const patients = useMemo(() => (
    groupPatientAppointments([...filteredAppointments])
      .filter((patient) => patient.appointments.length > 0)
      .map((patient) => ({
        ...patient,
        appointments: [...patient.appointments].sort(compareHistoryNewest),
      }))
      .sort((a, b) =>
        compareHistoryNewest(a.appointments[0], b.appointments[0]) ||
        String(a.name || '').localeCompare(String(b.name || ''), 'id-ID')
      )
  ), [filteredAppointments]);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visible = patients.filter((patient) => patient.appointments.some((item) => {
    const searchable = [patient.name, patient.recordNo, item.patientName, item.patientRecordNo]
      .join(' ').toLowerCase();
    return terms.every((term) => searchable.includes(term));
  }));

  const hasFilters = Boolean(query.trim() || dateFilter || doctorFilter !== 'all' || treatmentFilter !== 'all');
  const resetFilters = () => {
    onQueryChange('');
    setDateFilter('');
    setDoctorFilter('all');
    setTreatmentFilter('all');
    setExpandedKey(null);
  };

  const doctorOptions = [{ id: 'all', shortName: 'Semua Dokter' }, ...DOCTORS];

  return (
    <section className="history-page">
      <style>{HISTORY_FILTER_STYLES}</style>
      <header className="page-intro">
        <h1 className="page-heading">{isDoctor ? 'Riwayat Pasien' : 'Riwayat & Pasien'}</h1>
        <p className="page-subheading">{isDoctor ? 'Telusuri riwayat janji pasien yang Anda tangani.' : 'Telusuri pasien dan lihat riwayat janji mereka.'}</p>
      </header>

      <div className="toolbar-card history-toolbar history-toolbar-with-doctors">
        <div className="history-filter-search-row">
          <div className="history-filter-field history-filter-name">
            <span>Nama Pasien</span>
            <label className="search-field">
              <Search size={17} aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)}
                aria-label="Cari nama atau nomor pasien" placeholder="Cari nama atau nomor pasien" />
            </label>
          </div>
          <label className="history-filter-field">
            <span>Tanggal Janji{dateFilter ? ` · ${new Date(`${dateFilter}T12:00:00`).toLocaleDateString('id-ID', { weekday: 'long' })}` : ''}</span>
            <input
              type="date"
              className="form-control"
              value={dateFilter}
              aria-label="Filter tanggal janji"
              title={dateFilter ? formatIndonesianDate(dateFilter) : 'Semua tanggal'}
              onChange={(event) => { setDateFilter(event.target.value); setExpandedKey(null); }}
            />
          </label>
          <label className="history-filter-field">
            <span>Jenis Tindakan</span>
            <select
              className="form-control"
              aria-label="Filter jenis tindakan"
              value={treatmentFilter}
              onChange={(event) => { setTreatmentFilter(event.target.value); setExpandedKey(null); }}
            >
              <option value="all">Semua Tindakan</option>
              {serviceOptions.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
              {treatmentFilter !== 'all' && !serviceLabels.has(treatmentFilter) && (
                <option value={treatmentFilter}>Tindakan tidak tersedia</option>
              )}
            </select>
          </label>
          <button type="button" className="btn btn-secondary btn-sm history-filter-reset"
            disabled={!hasFilters} onClick={resetFilters}>
            Reset Filter
          </button>
          <span className="history-filter-count" aria-live="polite">{visible.length} pasien</span>
        </div>

        {serviceLoading && <p className="history-filter-error" role="status">Memuat nama tindakan...</p>}
        {serviceError && <p className="history-filter-error" role="status">Nama master tindakan belum dapat dimuat. Filter tetap menggunakan ID tindakan.</p>}

        {!isDoctor && (
          <div className="filter-chips history-doctor-filters" role="group" aria-label="Filter dokter riwayat pasien">
          {doctorOptions.map((doctor) => (
            <button
              type="button"
              key={doctor.id}
              className={`filter-chip ${doctorFilter === doctor.id ? 'active' : ''}`}
              aria-pressed={doctorFilter === doctor.id}
              onClick={() => {
                if (doctorFilter !== doctor.id) {
                  setDoctorFilter(doctor.id);
                  setExpandedKey(null);
                }
              }}
            >
              {doctor.shortName || doctor.name || doctor.id}
            </button>
          ))}
          </div>
        )}
      </div>

      <div className="history-table">
        <div className="history-columns" aria-hidden="true">
          <span>Pasien</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            Janji Terakhir
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                color: 'var(--sage-primary, #577256)',
                fontSize: 11,
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
              title="Diurutkan dari tanggal dan jam janji terbaru ke terlama"
            >
              <ArrowDown size={12} aria-hidden="true" /> Terbaru
            </span>
          </span>
          <span>Jumlah Janji</span>
          <span>Riwayat</span>
        </div>
        {visible.map((patient) => {
          const latest = patient.appointments[0];
          const isExpanded = expandedKey === patient.key;
          const initials = patient.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
          return (
            <article className="card history-patient" key={patient.key}>
              <div className="history-columns">
                <div className="history-name">
                  <span className="avatar-circle light" aria-hidden="true">{initials}</span>
                  <div><strong>{patient.name}</strong><small>{patient.recordNo || 'Nomor pasien belum tercatat'}</small></div>
                </div>
                <div>{formatIndonesianDate(latest.date, { withDay: false, shortMonth: true })}</div>
                <div>{patient.appointments.length} janji</div>
                <button type="button" className="btn btn-soft btn-sm" aria-expanded={isExpanded}
                  aria-label={`Riwayat ${patient.name}`}
                  onClick={() => setExpandedKey(isExpanded ? null : patient.key)}>
                  <ChevronDown size={14} /> Riwayat
                </button>
              </div>
              {isExpanded && (
                <ul className="history-visits">
                  {patient.appointments.map((item) => (
                    <li key={item.id}>
                      <div>
                        <strong>{serviceLabels.get(historyServiceKey(item)) || item.purpose || 'Tindakan belum tercatat'}</strong>
                        <small>{formatIndonesianDate(item.date)} · {item.startTime} WIB</small>
                        {item.purpose && item.purpose !== serviceLabels.get(historyServiceKey(item)) && (
                          <small>{item.purpose}</small>
                        )}
                      </div>
                      <span className={`badge ${getStatusBadgeClass(item.status)}`}>{getStatusLabel(item.status)}</span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSelectAppointment(item)}>
                        Detail Janji
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          );
        })}
        {visible.length === 0 && (
          <div className="card empty-state">
            <Users size={24} aria-hidden="true" />
            <p>{hasFilters
              ? 'Tidak ada pasien yang cocok dengan filter yang dipilih.'
              : 'Belum ada pasien dalam data janji.'}</p>
          </div>
        )}
      </div>
    </section>
  );
}
