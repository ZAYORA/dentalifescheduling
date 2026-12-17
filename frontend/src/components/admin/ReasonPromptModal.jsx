import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { formatIndonesianDate } from '../../utils/scheduleUtils';
import { StatusBadge } from '../StatusBadge';

export function ReasonPromptModal({
  isOpen,
  target,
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

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Alasan wajib diisi sebelum melanjutkan.');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal memproses aksi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="reason-modal-title" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title" id="reason-modal-title">{title}</h3>
            <p className="modal-subtitle">{subtitle}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {target && (
          <div className="reason-summary">
            <StatusBadge status={target.status} />
            <strong>{target.purpose}</strong>
            <span>{formatIndonesianDate(target.date)} · {target.startTime}–{target.endTime} WIB</span>
          </div>
        )}

        {error && (
          <div className="alert-box danger" style={{ marginBottom: 12 }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="reason-modal-input">Alasan (Wajib Diisi)</label>
            <textarea
              id="reason-modal-input"
              rows={3}
              className="form-control"
              placeholder={placeholder}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className={isRevision ? 'btn btn-primary' : 'btn btn-danger'} disabled={submitting}>
              <span>{submitting ? 'Memproses...' : confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
