import React from 'react';
import { AdminAppointmentForm } from '../admin/AdminAppointmentForm';

export function ProposalFormModal({ isOpen, doctor, appointments, initialData, onClose, onSubmit, loadFormData, readOnly = true }) {
  if (!isOpen || !doctor) return null;
  return (
    <div className="modal-backdrop">
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="proposal-modal-title" style={{ width:'min(960px, 100%)', maxWidth:960, maxHeight:'92vh', overflowY:'auto' }}>
        <AdminAppointmentForm key={initialData?.id || 'new'} doctor={doctor} appointments={appointments} initialData={initialData} onClose={onClose} onSubmit={onSubmit} loadFormData={loadFormData} readOnly={readOnly} />
      </div>
    </div>
  );
}
