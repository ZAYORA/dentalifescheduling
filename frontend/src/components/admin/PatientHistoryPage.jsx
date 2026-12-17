import React, { useMemo, useState } from 'react';
import { ChevronDown, Search, Users } from 'lucide-react';
import { DOCTORS } from '../../data/seedData';
import {
  formatIndonesianDate,
  getStatusBadgeClass,
  getStatusLabel,
  groupPatientAppointments,
} from '../../utils/scheduleUtils';

export function PatientHistoryPage({ appointments, query, onQueryChange, onSelectAppointment }) {
  const [expandedKey, setExpandedKey] = useState(null);
  const patients = useMemo(() => groupPatientAppointments(appointments), [appointments]);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visible = patients.filter((patient) => patient.appointments.some((item) => {
    const doctor = DOCTORS.find(({ id }) => id === item.doctorId);
    const searchable = [
      patient.name, patient.recordNo, item.patientName, item.date, formatIndonesianDate(item.date), doctor?.name,
    ].join(' ').toLowerCase();
    return terms.every((term) => searchable.includes(term));
  }));

  return (
    <section className="history-page">
      <header className="page-intro">
        <h1 className="page-heading">Riwayat &amp; Pasien</h1>
        <p className="page-subheading">Telusuri pasien dan lihat riwayat janji mereka.</p>
      </header>

      <div className="toolbar-card history-toolbar">
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)}
            aria-label="Cari riwayat pasien" placeholder="Cari nama, nomor pasien, dokter, atau tanggal" />
        </label>
        <span>{visible.length} pasien</span>
      </div>

      <div className="history-table">
        <div className="history-columns" aria-hidden="true">
          <span>Pasien</span><span>Janji Terakhir</span><span>Jumlah Janji</span><span>Riwayat</span>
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
                        <strong>{item.purpose}</strong>
                        <small>{formatIndonesianDate(item.date)} · {item.startTime} WIB</small>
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
            <p>{query.trim() ? 'Tidak ada pasien yang cocok dengan pencarian.' : 'Belum ada pasien dalam data janji.'}</p>
          </div>
        )}
      </div>
    </section>
  );
}
