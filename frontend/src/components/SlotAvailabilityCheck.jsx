import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { detectConflict, timeToMinutes } from '../utils/scheduleUtils';

export function SlotAvailabilityCheck({ appointments, doctorId, date, startTime, endTime, excludeId }) {
  if (!doctorId || !date || !startTime || !endTime) return null;

  const sMin = timeToMinutes(startTime);
  const eMin = timeToMinutes(endTime);
  if (Number.isNaN(sMin) || Number.isNaN(eMin) || eMin <= sMin) {
    return (
      <div className="alert-box danger">
        <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Jam tidak valid:</strong> Jam selesai harus lebih lambat daripada jam mulai.
        </div>
      </div>
    );
  }

  const conflict = detectConflict({ appointments, doctorId, date, startTime, endTime, excludeId });
  if (conflict.hasConflict) {
    return (
      <div className="alert-box danger">
        <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Peringatan Jadwal Bentrok:</strong> {conflict.reason}
        </div>
      </div>
    );
  }

  return (
    <div className="alert-box success">
      <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>
        <strong>Slot {startTime} – {endTime} Tersedia</strong>
        <div style={{ fontSize: 12, marginTop: 2 }}>
          Tidak ada bentrok jadwal dengan pasien lain atau jam sterilisasi bilik.
        </div>
      </div>
    </div>
  );
}
