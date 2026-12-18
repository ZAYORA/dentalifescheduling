import React, { useId } from 'react';
import { CLINIC_INFO } from '../../data/seedData';
import { APPOINTMENT_DURATIONS, addVisitDuration, detectConflict, generatePracticeSlots, isAllowedAppointmentDuration } from '../../utils/scheduleUtils';
import { SlotAvailabilityCheck } from '../SlotAvailabilityCheck';
// Visit schedule styles are loaded from the application-wide src/index.css.

// One controlled picker for new bookings, doctor edits, and FO adjustment suggestions.
export function VisitSchedulePicker({
  appointments = [], doctorId, excludeId, date, onDateChange,
  startTime, onStartTimeChange, chosenDuration, onDurationChange,
  durationEnabled = true, disabled = false, minDate, embedded = false, title = 'Jadwal Kunjungan',
}) {
  const titleId = useId();
  const duration = durationEnabled && isAllowedAppointmentDuration(chosenDuration) ? chosenDuration : null;
  const endTime = addVisitDuration(startTime, duration);
  const expectedEnd = endTime;
  // Slot mulai per 30 menit. Jeda istirahat ditampilkan sebagai satu informasi
  // terpisah, sedangkan slot yang tidak memuat durasi tetap dinonaktifkan.
  const hasDuration = isAllowedAppointmentDuration(duration);
  const slotSummary = generatePracticeSlots(
    hasDuration ? duration : 30, 30, { includeUnavailable: true }
  ).map((slot) => {
    return {
      ...slot,
      conflict: !hasDuration || slot.reason
        ? { hasConflict: false }
        : detectConflict({
            appointments, doctorId, date,
            startTime: slot.startTime, endTime: slot.endTime,
            excludeId,
          }),
    };
  });

  const visitGroups = [
    {
      key: 'morning', title: 'Pagi', hours: `${CLINIC_INFO.practiceStart}–${CLINIC_INFO.breakStart}`,
      slots: slotSummary.filter((slot) => slot.startTime < CLINIC_INFO.breakStart),
    },
    {
      key: 'afternoon', title: 'Siang', hours: `${CLINIC_INFO.breakEnd}–${CLINIC_INFO.practiceEnd}`,
      slots: slotSummary.filter((slot) => slot.startTime >= CLINIC_INFO.breakEnd && slot.startTime < CLINIC_INFO.practiceEnd),
    },
    {
      key: 'overtime', title: 'Lembur', hours: `${CLINIC_INFO.practiceEnd}–${CLINIC_INFO.overtimeEnd}`,
      slots: slotSummary.filter((slot) => slot.startTime >= CLINIC_INFO.practiceEnd),
    },
  ];

  const conflict = detectConflict({ appointments, doctorId, date, startTime, endTime, excludeId });

  return (
    <section className={`form-section visit-schedule${embedded ? ' visit-schedule-embedded' : ' card'}`} aria-labelledby={titleId}>
      <div className="form-section-heading">
        <h2 id={titleId}>{title}</h2>
        <span className="visit-hours">Jam praktik {CLINIC_INFO.practiceStart}–{CLINIC_INFO.practiceEnd} WIB</span>
      </div>

      <div className="visit-fields">
        <label className="form-group">
          <span className="form-label">Tanggal Kunjungan</span>
          <input type="date" className="form-control" value={date} onChange={(event) => onDateChange(event.target.value)} min={minDate} disabled={disabled} required />
        </label>
        <fieldset className="visit-duration form-group" disabled={!durationEnabled || disabled}>
          <legend className="form-label">Durasi Kunjungan *</legend>
          <div className="visit-duration-options">
            {APPOINTMENT_DURATIONS.map((value) => (
              <label key={value} className="visit-duration-choice">
                <input type="radio" name={`visit-duration-${titleId}`} value={value} required
                  checked={chosenDuration === value} onChange={() => onDurationChange(value)} />
                <span>{value} <small>menit</small></span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="form-group">
          <span className="form-label">Jam Mulai</span>
          <input type="time" className="form-control" value={startTime} min={CLINIC_INFO.practiceStart} max={CLINIC_INFO.overtimeEnd} onChange={(event) => onStartTimeChange(event.target.value)} disabled={disabled} required />
        </label>
        <label className="form-group">
          <span className="form-label">Jam Selesai</span>
          <input type="time" className="form-control" value={endTime} readOnly disabled={disabled} required />
        </label>
      </div>

      <div className="visit-slots">
        <div className="visit-slots-heading">
          <div>
            <h3>Pilih Slot Jam Praktik</h3>
            <p>Interval 30 menit · Istirahat {CLINIC_INFO.breakStart}–{CLINIC_INFO.breakEnd}</p>
          </div>
          <div className="visit-legend" aria-label="Keterangan warna slot">
            <span><i className="visit-dot available" /> Tersedia</span>
            <span><i className="visit-dot selected" /> Dipilih</span>
            <span><i className="visit-dot blocked" /> Tidak tersedia</span>
          </div>
        </div>
        <div className="visit-groups">
          {visitGroups.map((group) => (
            <div key={group.key} className={`visit-period visit-period--${group.key}`}>
              <div className="visit-period-heading">
                <h4>{group.title}</h4>
                <span>{group.hours} WIB</span>
              </div>
              <div className="visit-slot-grid">
                {group.slots.map((slot) => {
                  const unavailable = disabled || !hasDuration || !!slot.reason || slot.conflict.hasConflict || !doctorId || !date || !slot.endTime;
                  const selected = startTime === slot.startTime && endTime === slot.endTime && !unavailable;
                  const status = slot.reason === 'Melewati jam istirahat' ? 'Lewat jeda'
                    : slot.reason === 'Melewati jam tutup' ? 'Lewat tutup'
                    : slot.reason || (!hasDuration ? 'Pilih durasi' : !doctorId || !date ? 'Pilih dokter/tgl' : slot.conflict.hasConflict ? 'Terisi' : selected ? 'Dipilih' : slot.isOvertime && group.key !== 'overtime' ? 'Termasuk lembur' : 'Tersedia');
                  const range = slot.endTime && !slot.reason && hasDuration ? `${slot.startTime}–${slot.endTime}` : slot.startTime;
                  return (
                    <button type="button" key={slot.startTime}
                      className={`visit-slot${selected ? ' is-selected' : ''}${slot.isOvertime ? ' is-overtime' : ''}`}
                      disabled={unavailable} aria-pressed={selected} aria-label={`${range}, ${status}`}
                      title={slot.reason || (hasDuration && slot.conflict.hasConflict ? 'Tidak tersedia untuk dokter dan tanggal ini' : status)}
                      onClick={() => onStartTimeChange(slot.startTime)}>
                      <strong>{range}</strong>
                      <small>{status}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      {hasDuration && expectedEnd > CLINIC_INFO.practiceEnd && !conflict.hasConflict && (
        <div className="alert-box info">Jadwal ini memasuki jam lembur. Pastikan dokter tersedia setelah {CLINIC_INFO.practiceEnd} WIB.</div>
      )}
      {duration && expectedEnd ? <SlotAvailabilityCheck appointments={appointments} doctorId={doctorId} date={date}
        startTime={startTime} endTime={endTime} excludeId={excludeId} /> : <div className="alert-box info">{!durationEnabled ? 'Pilih tindakan dan durasi kunjungan.' : 'Pilih jam mulai untuk melihat ketersediaan slot.'}</div>}
    </section>
  );
}
