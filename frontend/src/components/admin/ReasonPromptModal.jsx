import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { addVisitDuration, appointmentDuration, defaultAppointmentDuration, detectConflict, formatIndonesianDate, formatRevisionSchedule } from '../../utils/scheduleUtils';
import { getLocalDateStr } from '../../data/seedData';
import { VisitSchedulePicker } from './VisitSchedulePicker';
import { StatusBadge } from '../StatusBadge';

export function ReasonPromptModal({
  isOpen,
  target,
  appointments = [],
  isRevision,
  title,
  subtitle,
  placeholder,
  confirmLabel,
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const today = getLocalDateStr();
  const [includeSchedule, setIncludeSchedule] = useState(true);
  const [date, setDate] = useState(today);
  const [duration, setDuration] = useState(30);
  const [startTime, setStartTime] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError('');
      setIncludeSchedule(true);
      setDate(target?.date && target.date >= today ? target.date : today);
      setDuration(defaultAppointmentDuration(appointmentDuration(target?.startTime, target?.endTime)));
      setStartTime('');
    }
  }, [isOpen, target?.id, isRevision, today]);

  if (!isOpen) return null;

  const endTime = addVisitDuration(startTime, duration);
  const conflict = detectConflict({
    appointments, doctorId: target?.doctorId, date, startTime, endTime, excludeId: target?.id,
  });
  const canSuggest = !!(target?.doctorId && date >= today && startTime && endTime && !conflict.hasConflict);
  const changeDate = (value) => { setDate(value); setStartTime(''); setError(''); };
  const changeDuration = (value) => { setDuration(value); setStartTime(''); setError(''); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Alasan wajib diisi sebelum melanjutkan.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      let message = reason.trim();
      if (isRevision && includeSchedule) {
        if (!canSuggest) throw new Error(conflict.reason || 'Pilih tanggal dan slot usulan yang tersedia.');
        message = formatRevisionSchedule({ date, startTime, duration }, message);
      }
      await onConfirm(message);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal memproses aksi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={submitting ? undefined : onClose}>
      <div className={`modal-panel${isRevision ? ' revision-reason-panel' : ''}`} role="dialog" aria-modal="true" aria-labelledby="reason-modal-title" style={isRevision ? { maxWidth: 1050, width: 'min(1050px, 100%)', maxHeight: '92vh', overflowY: 'auto' } : { maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title" id="reason-modal-title">{title}</h3>
            <p className="modal-subtitle">{subtitle}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={submitting} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>

        {target && (
          <div className="reason-summary">
            <StatusBadge status={target.status} />
            <strong>{target.purpose}</strong>
            <span>{isRevision ? 'Jadwal awal: ' : ''}{formatIndonesianDate(target.date)} · {target.startTime}–{target.endTime} WIB</span>
          </div>
        )}

        {error && (
          <div className="alert-box danger" style={{ marginBottom: 12 }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {isRevision && (
            <>
              <label className="revision-schedule-toggle">
                <input type="checkbox" checked={includeSchedule} disabled={submitting}
                  onChange={(e) => { setIncludeSchedule(e.target.checked); setError(''); }} />
                Sertakan usulan jadwal baru
              </label>
              {includeSchedule && (
                <>
                  <VisitSchedulePicker embedded title="Usulan Jadwal Baru"
                    appointments={appointments} doctorId={target?.doctorId} excludeId={target?.id}
                    date={date} onDateChange={changeDate} minDate={today}
                    startTime={startTime} onStartTimeChange={(value) => { setStartTime(value); setError(''); }}
                    chosenDuration={duration} onDurationChange={changeDuration}
                    disabled={submitting} />
                  <p className="revision-schedule-note">Usulan dikirim ke dokter untuk diperiksa dan diajukan ulang. Slot belum dikunci sampai jadwal disetujui FO.</p>
                </>
              )}
            </>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="reason-modal-input">Alasan (Wajib Diisi)</label>
            <textarea
              id="reason-modal-input"
              rows={3}
              className="form-control"
              placeholder={isRevision ? 'Contoh: Jadwal awal bentrok dengan pasien lain.' : placeholder}
              value={reason}
              disabled={submitting}
              required
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Batal
            </button>
            <button type="submit" className={isRevision ? 'btn btn-primary' : 'btn btn-danger'} disabled={submitting || (isRevision && includeSchedule && !canSuggest)}>
              <span>{submitting ? 'Memproses...' : confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
