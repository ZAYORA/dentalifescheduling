import React, { useState } from 'react';
import { AlertTriangle, CalendarDays, Check, Eye, MessageSquare, Stethoscope } from 'lucide-react';
import { DOCTORS } from '../../data/seedData';
import { detectConflict, formatIndonesianDate, getStatusBadgeClass, getStatusLabel } from '../../utils/scheduleUtils';

const statusOptions = [
  ['all', 'Semua'],
  ['pending', 'Menunggu Validasi'],
  ['confirmed', 'Disetujui'],
  ['needs_revision', 'Perlu Penyesuaian'],
  ['cancelled', 'Dibatalkan'],
];

export function AdminApprovalsPage({ appointments, onApproveProposal, onRequestRevision, onSelectAppointment }) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [doctorFilter, setDoctorFilter] = useState('all');

  const proposals = appointments
    .filter((item) => item.createdByRole === 'doctor' && (doctorFilter === 'all' || item.doctorId === doctorFilter))
    .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') ||
      (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const visible = proposals.filter((item) => statusFilter === 'all' || item.status === statusFilter);

  return (
    <section className="approvals-page">
      <header className="page-intro">
        <h1 className="page-heading">Pengajuan Janji</h1>
        <p className="page-subheading">Tinjau pengajuan dokter, setujui jadwal, atau kirim catatan penyesuaian.</p>
      </header>
      <div className="toolbar-card">
        <div className="toolbar-row">
          <div className="filter-chips" aria-label="Status pengajuan">
            {statusOptions.map(([status, label]) => (
              <button key={status} type="button" className={`filter-chip ${statusFilter === status ? 'active' : ''}`}
                aria-pressed={statusFilter === status} onClick={() => setStatusFilter(status)}>
                {label} ({status === 'all' ? proposals.length : proposals.filter((item) => item.status === status).length})
              </button>
            ))}
          </div>
          <select className="form-control filter-select" value={doctorFilter} aria-label="Filter Dokter"
            onChange={(event) => setDoctorFilter(event.target.value)}>
            <option value="all">Semua Dokter</option>
            {DOCTORS.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
          </select>
        </div>
      </div>

      <div className="slot-list approval-list">
        {visible.map((item) => {
          const doctor = DOCTORS.find(({ id }) => id === item.doctorId);
          const isPending = item.status === 'pending';
          const conflict = isPending && detectConflict({
            appointments, doctorId: item.doctorId, date: item.date,
            startTime: item.startTime, endTime: item.endTime, excludeId: item.id,
          });
          return (
            <article key={item.id} className={`slot-card approval-card status-${item.status}`}>
              <div className="approval-content">
                <div className="approval-meta">
                  <span className={`badge ${getStatusBadgeClass(item.status)}`}>• {getStatusLabel(item.status)}</span>
                  <small>Diajukan oleh {item.createdByName || doctor?.name || 'dokter'}</small>
                </div>
                <div className="approval-patient">
                  <h2>{item.patientName}</h2>
                  {item.patientRecordNo && <small>{item.patientRecordNo}</small>}
                </div>
                <div className="approval-meta">
                  <span><Stethoscope size={15} />{item.purpose}</span>
                  <span><CalendarDays size={15} />{formatIndonesianDate(item.date)} · {item.startTime}–{item.endTime} WIB</span>
                </div>
                {conflict?.hasConflict && (
                  <div className="alert-box danger" role="status"><AlertTriangle size={16} />{conflict.reason}</div>
                )}
                {item.revisionReason && (
                  <div className="alert-box danger"><MessageSquare size={16} /><span><strong>Catatan Admin </strong>{item.revisionReason}</span></div>
                )}
                {item.cancellationReason && (
                  <div className="alert-box danger"><MessageSquare size={16} /><span><strong>Alasan Pembatalan </strong>{item.cancellationReason}</span></div>
                )}
              </div>
              <div className="approval-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSelectAppointment(item)}>
                  <Eye size={14} /> Detail
                </button>
                {isPending && (
                  <>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onRequestRevision(item)}>
                      Minta Penyesuaian
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onApproveProposal(item.id)}>
                      <Check size={14} /> Setujui
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
        {visible.length === 0 && <div className="card empty-state">Tidak ada pengajuan yang sesuai dengan filter.</div>}
      </div>
    </section>
  );
}
