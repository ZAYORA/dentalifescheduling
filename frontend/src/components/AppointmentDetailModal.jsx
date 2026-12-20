import React from 'react';
import { AlertCircle, Edit3, MessageSquare, X, XCircle } from 'lucide-react';
import { DOCTORS } from '../data/seedData';
import { canFinish, formatIndonesianDate, getOriginLabel } from '../utils/scheduleUtils';
import { StatusBadge } from './StatusBadge';

export function AppointmentDetailModal({
  appointment,
  currentUser,
  onClose,
  onFinish, savingOutcome,
  onEditByAdmin,
  onCancelByAdmin,
  onOpenDraftWA,
  onFixProposal,
}) {
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    if (!appointment || !onFinish) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [appointment?.id, Boolean(onFinish)]);
  if (!appointment) return null;
  const doctor = DOCTORS.find((d) => d.id === appointment.doctorId);
  const isAdmin = currentUser?.role === 'admin';
  const canDoctorFix =
    currentUser?.role === 'doctor' &&
    appointment.doctorId === currentUser.id &&
    (appointment.status === 'pending' || appointment.status === 'needs_revision');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="appointment-detail-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="badge badge-neutral">ID: {appointment.id}</span>
              <StatusBadge status={appointment.status} />
            </div>
            <h3 className="modal-title" id="appointment-detail-title">Detail Janji Temu Pasien</h3>
            <p className="modal-subtitle">
              Asal pencatatan: <strong>{getOriginLabel(appointment)}</strong>
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {appointment.status === 'needs_revision' && appointment.revisionReason && (
            <div className="alert-box danger">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: 11, textTransform: 'uppercase' }}>
                  Catatan Penolakan / Revisi Admin FO:
                </div>
                <div style={{ marginTop: 3 }}>"{appointment.revisionReason}"</div>
              </div>
            </div>
          )}

          {appointment.status === 'cancelled' && appointment.cancellationReason && (
            <div className="alert-box danger">
              <XCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: 11, textTransform: 'uppercase' }}>
                  Alasan Pembatalan:
                </div>
                <div style={{ marginTop: 3 }}>"{appointment.cancellationReason}"</div>
                <div style={{ fontSize: 12, marginTop: 4, fontWeight: 600 }}>
                  Slot waktu ini telah dibebaskan dan tersedia kembali.
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-light)',
              borderRadius: 12,
              padding: 16,
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Nama Pasien</span>
              <strong style={{ fontSize: 14 }}>
                {appointment.patientName}{' '}
                {appointment.patientRecordNo && (
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                    ({appointment.patientRecordNo})
                  </span>
                )}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Dokter Pemeriksa</span>
              <strong style={{ fontSize: 14, textAlign: 'right' }}>
                {doctor?.name || '-'}
                {doctor?.isByCall && (
                  <span className="badge badge-bycall" style={{ marginLeft: 6 }}>
                    By Call
                  </span>
                )}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tanggal & Waktu</span>
              <strong style={{ fontSize: 14 }}>
                {formatIndonesianDate(appointment.date)} • {appointment.startTime} – {appointment.endTime} WIB
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Ruang / Bilik</span>
              <strong style={{ fontSize: 14 }}>{appointment.room || doctor?.roomShort || 'Bilik 01'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Keperluan / Tindakan</span>
              <strong style={{ fontSize: 14, textAlign: 'right' }}>{appointment.purpose}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Asal Pencatatan</span>
              <span className="badge badge-neutral">{getOriginLabel(appointment)}</span>
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 8,
            marginTop: 20,
          }}
        >
          {isAdmin && onFinish && appointment.status === 'confirmed' && (
            <>
              {!canFinish(appointment, now) && <small style={{width:'100%'}}>Status kunjungan dapat diubah mulai pukul {appointment.startTime} WIB pada tanggal janji.</small>}
              {['completed','no_show'].map(status => (
                <button key={status} type="button" disabled={savingOutcome || !canFinish(appointment, now)}
                  className={status === 'completed' ? 'btn btn-primary' : 'btn btn-secondary'}
                  onClick={() => onFinish(appointment, status)}>
                  {status === 'completed' ? 'Selesai' : 'Tidak Hadir'}
                </button>
              ))}
            </>
          )}
          {isAdmin && appointment.status === 'confirmed' && (
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => onOpenDraftWA(appointment)}
            >
              <MessageSquare size={15} />
              <span>Buat Draf WA</span>
            </button>
          )}
          {isAdmin && appointment.status === 'confirmed' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onEditByAdmin(appointment)}
              >
                <Edit3 size={15} />
                <span>Ubah Janji</span>
              </button>
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => onCancelByAdmin(appointment)}
              >
                <XCircle size={15} />
                <span>Batalkan Janji</span>
              </button>
            </>
          )}
          {canDoctorFix && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onFixProposal(appointment)}
            >
              <Edit3 size={15} />
              <span>{appointment.status === 'needs_revision' ? 'Perbaiki Pengajuan' : 'Ubah Pengajuan'}</span>
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
