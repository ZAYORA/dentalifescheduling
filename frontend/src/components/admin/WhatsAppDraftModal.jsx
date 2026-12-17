import React, { useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';

export function WhatsAppDraftModal({ appointment, draftData, onToggleFallback, usesTemplate, onClose }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    setCopied(false);
    setCopyError(false);
  }, [draftData]);

  if (!appointment || !draftData) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftData.text);
      setCopyError(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="draft-modal-title" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title" id="draft-modal-title">Draf Pesan Konfirmasi WhatsApp</h3>
            <p className="modal-subtitle">{draftData.modeLabel}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <textarea
          readOnly
          rows={9}
          className="form-control"
          aria-label="Teks draf WhatsApp"
          value={draftData.text}
          style={{ lineHeight: 1.5, fontSize: 13 }}
        />

        {(draftData.source || draftData.warning) && (
          <div className={`alert-box ${draftData.source === 'llm' ? 'info' : 'warning'}`} role="status" style={{ marginTop: 12, marginBottom: 0 }}>
            <strong>{draftData.source === 'llm' ? 'Draf dari Gen AI' : 'Draf dari Template'}</strong>
            {draftData.warning && <div style={{ marginTop: 3 }}>{draftData.warning}</div>}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginTop: 14,
            flexWrap: 'wrap',
          }}
        >
          {onToggleFallback && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleFallback}>
              {usesTemplate ? 'Coba Layanan AI' : 'Gunakan Template'}
            </button>
          )}
          {copyError && <span role="status">Salin teks secara manual dari kolom di atas.</span>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary" onClick={handleCopy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? 'Tersalin!' : 'Salin Pesan'}</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
