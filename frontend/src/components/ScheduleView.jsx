import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  MessageSquare,
  Plus,
  Utensils,
} from 'lucide-react';
import { DOCTORS } from '../data/seedData';
import {
  clinicClock, liveSchedule,
  addDays,
  buildDoctorDailyTimeline,
  detectConflict,
  formatIndonesianDate,
  getOriginLabel,
  getStatusBadgeClass,
  getStatusLabel,
  getWeekDates,
  timeToMinutes,
} from '../utils/scheduleUtils';


/* Style khusus filter status; tidak mengubah filter dokter atau halaman lain. */
const STATUS_FILTER_STYLES = `
  .dl-status-filter { width: 100%; min-width: 0; }
  .dl-status-label {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 700;
    color: var(--text-main, #222e22);
  }
  .dl-status-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(123px, 1fr));
    gap: 8px;
    width: 100%;
  }
  .dl-status-button {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    min-height: 34px;
    padding: 5px 8px;
    border: 1px solid var(--border-light, #e2e8e1);
    border-radius: 7px;
    background: var(--bg-subtle, #eff3ee);
    color: var(--text-secondary, #536253);
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.2;
    text-align: center;
    cursor: pointer;
    transition: background-color .15s, border-color .15s, filter .15s;
  }
  .dl-status-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 4px;
    background: rgba(0, 0, 0, .07);
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .dl-status-confirmed { background: #e8f2e7; border-color: #d5e5d2; color: #41683d; }
  .dl-status-pending { background: #fff4d8; border-color: #f5e4b5; color: #946613; }
  .dl-status-needs_revision { background: #fff0df; border-color: #f4dcc0; color: #a65e24; }
  .dl-status-completed { background:#e1f0ff; color:#185381; }
  .dl-status-no_show { background:#edf0f4; color:#414c5c; }
  .dl-status-cancelled { background: #fce9e9; border-color: #f2d1d1; color: #a43b3b; }
  .dl-status-button.active {
    background: var(--sage-primary, #577256);
    border-color: var(--sage-primary, #577256);
    color: #fff;
  }
  .dl-status-button.active .dl-status-count { background: rgba(255, 255, 255, .2); }
  .dl-status-button:hover { filter: brightness(.97); }
  .dl-status-button:focus-visible { outline: 2px solid var(--sage-primary, #577256); outline-offset: 2px; }
  .dl-calendar-month {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-left: auto;
    flex-shrink: 0;
    max-width: 100%;
  }
  .dl-calendar-month-icon {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    border-radius: 9px;
    background: #e8eee6;
    color: var(--sage-primary, #577358);
  }
  .dl-calendar-month-title {
    color: var(--sage-primary, #577358);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.3;
  }
  .dl-calendar-month-subtitle {
    color: var(--text-muted, #64748b);
    font-size: 11px;
    margin-top: 3px;
    line-height: 1.3;
  }
  @media (max-width: 768px) {
    .dl-calendar-month { margin-left: 0; }
    .dl-calendar-month-title { font-size: 14px; }
  }
  @media (max-width: 1024px) {
    .dl-status-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (max-width: 540px) {
    .dl-status-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .dl-status-button { min-height: 36px; padding: 6px; font-size: 11px; }
    .dl-status-button:last-child { grid-column: 1 / -1; }
  }
    .filter-chips[aria-label="Filter dokter"] {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}

.filter-chips[aria-label="Filter dokter"] .filter-chip {
  flex: 1 1 auto;
  text-align: center;
  white-space: nowrap;
}

@media (max-width: 600px) {
  .filter-chips[aria-label="Filter dokter"] .filter-chip {
    flex: 1 1 45%;
    white-space: normal;
  }
}
`;

function AppointmentCardRow({
  appointment, marker, doctor, isAdmin, slotStillFree, onViewDetail, onQuickAdd,
  onApproveProposal, onRequestRevision, onOpenDraftWA,
}) {
  const isCancelled = appointment.status === 'cancelled';
  const badgeCls = getStatusBadgeClass(appointment.status);

  return (
    <div className={`slot-card status-${appointment.status}`}
      style={marker(appointment) ? {borderLeft:'4px solid #267864',background:'#f0f8f4'} : undefined}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0, flex: 1 }}>
        <div className="time-pill">
          <div className="time-pill-start">{appointment.startTime}</div>
          <div className="time-pill-end">{appointment.endTime} WIB</div>
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong
              style={{
                fontSize: 15,
                textDecoration: isCancelled ? 'line-through' : 'none',
                color: isCancelled ? 'var(--text-muted)' : 'var(--text-main)',
              }}
            >
              {appointment.patientName}
            </strong>
            {marker(appointment) && <strong style={{color:'#22634f'}}>{marker(appointment)}</strong>}
            <span className={`badge ${badgeCls}`}>• {getStatusLabel(appointment.status)}</span>
            {isAdmin && doctor && (
              <span className="badge badge-neutral">
                {doctor.name}
                {doctor.isByCall ? ' (By Call)' : ''}
              </span>
            )}
          </div>

          <div className="agenda-row-meta">
            <span>{appointment.purpose}</span>
            {appointment.room && <span className="badge badge-neutral">{appointment.room}</span>}
            <span className="agenda-origin">{getOriginLabel(appointment)}</span>
          </div>
          {appointment.revisionReason && <div className="agenda-reason">{appointment.revisionReason}</div>}
          {isCancelled && appointment.cancellationReason && (
            <div className="agenda-reason">Alasan pembatalan · {appointment.cancellationReason}</div>
          )}

          {isCancelled && slotStillFree && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--success-text)',
                marginTop: 6,
              }}
            >
              <CheckCircle2 size={14} />
              <span>Jam slot ini kembali tersedia!</span>
            </div>
          )}
        </div>
      </div>

      <div className="agenda-actions">
        {isCancelled && slotStillFree && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              onQuickAdd({
                doctorId: appointment.doctorId,
                date: appointment.date,
                startTime: appointment.startTime,
                endTime: appointment.endTime,
              })
            }
          >
            <Plus size={14} />
            <span>{isAdmin ? 'Isi Slot Janji' : 'Ajukan Janji'}</span>
          </button>
        )}
        {isAdmin && appointment.status === 'pending' && onRequestRevision && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onRequestRevision(appointment)}>
            Minta Penyesuaian
          </button>
        )}
        {isAdmin && appointment.status === 'pending' && onApproveProposal && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onApproveProposal(appointment.id)}>
            Setujui
          </button>
        )}
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onViewDetail(appointment)}>
          <Eye size={14} />
          <span>Detail</span>
        </button>
        {isAdmin && appointment.status === 'confirmed' && onOpenDraftWA && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenDraftWA(appointment)}
            aria-label={`Draf WhatsApp untuk ${appointment.patientName}`}>
            <MessageSquare size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export function ScheduleView({
  currentUser,
  appointments,
  onSelectAppointment,
  onQuickAdd,
  onApproveProposal,
  onRequestRevision,
  onOpenDraftWA,
  inDashboard = false,
}) {
  const isAdmin = currentUser.role === 'admin';
  const [clock, setClock] = useState(() => clinicClock());
  React.useEffect(() => {
    const tick = () => setClock(clinicClock());
    const timer = setInterval(tick, 10000);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, []);
  const today = clock.date;

  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'weekly'
  const [dailyDisplay, setDailyDisplay] = useState('agenda'); // 'agenda' | 'slots' (dokter terpilih)
  const [selectedDate, setSelectedDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'confirmed' | 'pending' | 'cancelled'
  const [doctorFilter, setDoctorFilter] = useState(isAdmin ? 'all' : currentUser.id);

  const activeDoctor = useMemo(() => {
    if (!isAdmin) return currentUser;
    if (doctorFilter === 'all') return null;
    return DOCTORS.find((d) => d.id === doctorFilter) || null;
  }, [isAdmin, currentUser, doctorFilter, DOCTORS]);

  const weekDays = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const selectedCalendarDate = new Date(`${selectedDate}T00:00:00`);
  const monthYearLabel = selectedCalendarDate.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
  const firstWeekDate = new Date(`${weekDays[0].dateStr}T00:00:00`);
  const lastWeekDate = new Date(`${weekDays[6].dateStr}T00:00:00`);
  const sameWeekMonth = firstWeekDate.getMonth() === lastWeekDate.getMonth()
    && firstWeekDate.getFullYear() === lastWeekDate.getFullYear();
  const sameWeekYear = firstWeekDate.getFullYear() === lastWeekDate.getFullYear();
  const weekRangeLabel = sameWeekMonth
    ? `${firstWeekDate.getDate()} – ${lastWeekDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}`
    : `${firstWeekDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', ...(!sameWeekYear ? { year: 'numeric' } : {}) })} – ${lastWeekDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', ...(!sameWeekYear ? { year: 'numeric' } : {}) })}`;

  const matchingDoctor = appointments.filter((item) => !activeDoctor || item.doctorId === activeDoctor.id);
  const matchingPeriod = matchingDoctor.filter((item) =>
    viewMode === 'weekly'
      ? item.date >= weekDays[0].dateStr && item.date <= weekDays[6].dateStr
      : item.date === selectedDate
  );
  const statusOptions = [
    ['all', 'Semua'],
    ['confirmed', 'Terkonfirmasi'],
    ['pending', 'Menunggu'],
    ['needs_revision', 'Perlu Penyesuaian'],
    ['completed', 'Selesai'],
    ['no_show', 'Tidak Hadir'],
    ['cancelled', 'Dibatalkan'],
  ];
  const live = liveSchedule(matchingPeriod, clock);
  const marker = item => live.current.includes(item) ? 'Sedang berlangsung' :
    live.next.includes(item) ? 'Berikutnya' : '';
  const rowActions = { marker, onApproveProposal, onRequestRevision, onOpenDraftWA };

  // Untuk mode Harian dengan 1 dokter terpilih (selalu true untuk role dokter)
  const singleDoctorTimeline = useMemo(() => {
    if (!activeDoctor) return null;
    return buildDoctorDailyTimeline({
      appointments,
      doctor: activeDoctor,
      date: selectedDate,
      statusFilter,
    });
  }, [appointments, activeDoctor, selectedDate, statusFilter]);

  // Agenda menjadi tampilan utama saat satu dokter dipilih, untuk admin maupun dokter.
  // Data diambil dari appointments agar janji di luar jam praktik tetap terlihat.
  const singleDoctorDailyItems = useMemo(() => {
    if (!singleDoctorTimeline || !activeDoctor || viewMode !== 'daily') return [];
    if (dailyDisplay === 'slots') return singleDoctorTimeline.items;

    return appointments
      .filter((appointment) =>
        appointment.doctorId === activeDoctor.id &&
        appointment.date === selectedDate &&
        (statusFilter === 'all' || appointment.status === statusFilter)
      )
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
      .map((appointment) => ({
        kind: 'appointment',
        appointment,
        slotStillFree: appointment.status === 'cancelled' && !detectConflict({
          appointments,
          doctorId: appointment.doctorId,
          date: appointment.date,
          startTime: appointment.startTime,
          endTime: appointment.endTime,
        }).hasConflict,
      }));
  }, [appointments, activeDoctor, selectedDate, statusFilter, viewMode, dailyDisplay, singleDoctorTimeline]);

  // Untuk mode Harian Admin saat memilih "Semua Dokter"
  const allDoctorsDailyList = useMemo(() => {
    if (!isAdmin || activeDoctor) return [];
    return appointments
      .filter((a) => {
        const matchDate = a.date === selectedDate;
        const matchStatus = statusFilter === 'all' || a.status === statusFilter;
        return matchDate && matchStatus;
      })
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [isAdmin, activeDoctor, appointments, selectedDate, statusFilter]);

  const calendarMonthHeader = (
    <div
      className="dl-calendar-month"
      style={{ marginLeft: 0, marginRight: 'auto' }}
      aria-live="polite"
    >
      <div className="dl-calendar-month-icon" aria-hidden="true">
        <CalendarDays size={20} />
      </div>
      <div>
        <div className="dl-calendar-month-title">{monthYearLabel}</div>
        <div className="dl-calendar-month-subtitle">
          {viewMode === 'weekly' ? weekRangeLabel : formatIndonesianDate(selectedDate)}
        </div>
      </div>
    </div>
  );

  return (
    <section className={inDashboard ? 'calendar-panel' : 'schedule-page'}>
      <style>{STATUS_FILTER_STYLES}
        
      </style>
      {!inDashboard && (
        <header className="page-intro">
          <h1 className="page-heading">{isAdmin ? 'Jadwal Praktik' : 'Jadwal Saya'}</h1>
          <p className="page-subheading">
            {isAdmin
              ? 'Lihat janji dan ketersediaan slot tiap dokter.'
              : `${currentUser.name} · ${currentUser.specialization}`}
          </p>
        </header>
      )}

      <div className="toolbar-card calendar-toolbar">
        <div className="toolbar-row">
          {inDashboard && (
            <div className="calendar-heading">
              <span className="summary-icon"><CalendarDays size={20} /></span>
              <div>
                <h2 className="section-title">Kalender Jadwal Praktik</h2>
                <p>{formatIndonesianDate(selectedDate)}</p>
              </div>
            </div>
          )}
          {!inDashboard && calendarMonthHeader}
          <div className="calendar-controls">
            <div className="segmented-control" aria-label="Tampilan jadwal">
              <button type="button" className={`segmented-btn ${viewMode === 'daily' ? 'active' : ''}`}
                aria-pressed={viewMode === 'daily'} onClick={() => setViewMode('daily')}>
                <Calendar size={14} /> Harian
              </button>
              <button type="button" className={`segmented-btn ${viewMode === 'weekly' ? 'active' : ''}`}
                aria-pressed={viewMode === 'weekly'} onClick={() => setViewMode('weekly')}>
                <CalendarDays size={14} /> Mingguan
              </button>
            </div>
            <div className="calendar-controls">
              <button type="button" className="btn btn-secondary btn-sm"
                onClick={() => setSelectedDate((value) => addDays(value, viewMode === 'weekly' ? -7 : -1))}
                aria-label="Tanggal sebelumnya">
                <ChevronLeft size={16} />
              </button>
              <input type="date" className="form-control date-control" value={selectedDate}
                aria-label="Tanggal jadwal" onChange={(event) => event.target.value && setSelectedDate(event.target.value)} />
              <button type="button" className="btn btn-secondary btn-sm"
                onClick={() => setSelectedDate((value) => addDays(value, viewMode === 'weekly' ? 7 : 1))}
                aria-label="Tanggal berikutnya">
                <ChevronRight size={16} />
              </button>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setSelectedDate(today)}>Hari Ini</button>
            </div>
          </div>
        </div>

        {isAdmin && (
          <>
            <div className="calendar-day-strip" aria-label="Tanggal dalam minggu ini">
              {weekDays.map((day) => {
                const count = matchingDoctor.filter((item) => item.date === day.dateStr && item.status === 'confirmed').length;
                return (
                  <button type="button" key={day.dateStr}
                    className={`calendar-day ${day.dateStr === selectedDate ? 'active' : ''}`}
                    aria-pressed={day.dateStr === selectedDate}
                    onClick={() => { setSelectedDate(day.dateStr); setViewMode('daily'); }}>
                    <span>{day.dayName.slice(0, 3)}</span>
                    <strong>{Number(day.dateStr.slice(-2))}</strong>
                    <small>{count ? `${count} janji` : '—'}</small>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Status janji: full width, ringkas, di atas filter dokter */}
        <div className="dl-status-filter" role="group" aria-label="Status Janji Temu">
          <div className="dl-status-label">Status Janji Temu</div>
          <div className="dl-status-grid">
            {statusOptions.map(([status, label]) => {
              const count = status === 'all'
                ? matchingPeriod.length
                : matchingPeriod.filter((item) => item.status === status).length;

              return (
                <button
                  type="button"
                  key={status}
                  className={`dl-status-button dl-status-${status} ${statusFilter === status ? 'active' : ''}`}
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                >
                  <span>{label}</span>
                  <span className="dl-status-count">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter dokter: pertahankan desain oval sebelumnya */}
        {isAdmin && (
          <div className="filter-chips" aria-label="Filter dokter">
            {[{ id: 'all', shortName: 'Semua Dokter' }, ...DOCTORS].map((doctor) => (
              <button type="button" key={doctor.id} className={`filter-chip ${doctorFilter === doctor.id ? 'active' : ''}`}
                aria-pressed={doctorFilter === doctor.id} onClick={() => setDoctorFilter(doctor.id)}>
                {doctor.shortName}
              </button>
            ))}
          </div>
        )}
      </div>

      {(viewMode === 'daily' ? selectedDate === today : weekDays.some(d => d.dateStr === today)) &&
        ['all','confirmed'].includes(statusFilter) && (
          <section aria-label="Jadwal saat ini" style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center',
            width: 'clamp(min(100%, 520px), 74%, 900px)', maxWidth: '100%', boxSizing: 'border-box',
            margin: '10px auto 0', padding: '11px 16px', gap: '6px 12px', textAlign: 'center',
            borderRadius: 10, background: '#fff0ee', border: '1px solid #f5c1bb', color: '#982e31',
            fontSize: 15, lineHeight: '20px'
          }}>
            <strong style={{display:'inline-flex',alignItems:'center',gap:7,whiteSpace:'nowrap'}}>
              <Clock size={17} />Sekarang {clock.time} WIB
            </strong>
            {[...live.current, ...live.next].map(item => (
              <button key={item.id} type="button" className="btn btn-secondary btn-sm"
                style={{whiteSpace:'normal',height:'auto',maxWidth:'100%',overflowWrap:'anywhere',color:'#902e32',background:'#fff',borderColor:'#edb7b3'}} onClick={() => onSelectAppointment(item)}>
                {marker(item)} · {item.startTime} · {item.patientName}
                {isAdmin && !activeDoctor && ' · ' + (DOCTORS.find(d => d.id === item.doctorId)?.shortName || item.doctorId)}
              </button>
            ))}
            {!live.next.length && <small style={{fontSize:13,color:'#763e40'}}>Tidak ada janji berikutnya hari ini.</small>}
          </section>
        )}
      <div className="calendar-agenda">
        {/* Konten Harian */}
        {viewMode === 'daily' && activeDoctor && singleDoctorTimeline && (
          <div style={{ marginTop: 18 }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                marginBottom: 14,
                fontSize: 13,
                color: 'var(--text-secondary)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Clock size={15} />
                <strong>Praktik: {activeDoctor.practiceHours}</strong>
                <span>•</span>
                <span>{activeDoctor.room}</span>
                {activeDoctor.isByCall && <span className="badge badge-bycall">Dokter By Call</span>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, fontWeight: 700 }}>
                <span style={{ color: 'var(--success-text)' }}>• {singleDoctorTimeline.stats.confirmed} Terjadwal</span>
                <span style={{ color: 'var(--warning-text)' }}>• {singleDoctorTimeline.stats.pending} Menunggu</span>
                <span style={{ color: 'var(--text-muted)' }}>• {singleDoctorTimeline.stats.availableSlots} Slot Luang</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', marginBottom: 14 }}>
              <div className="segmented-control" role="group" aria-label="Tampilan agenda harian">
                <button
                  type="button"
                  className={`segmented-btn ${dailyDisplay === 'agenda' ? 'active' : ''}`}
                  aria-pressed={dailyDisplay === 'agenda'}
                  onClick={() => setDailyDisplay('agenda')}
                >
                  Agenda Pasien
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${dailyDisplay === 'slots' ? 'active' : ''}`}
                  aria-pressed={dailyDisplay === 'slots'}
                  onClick={() => {
                    setDailyDisplay('slots');
                    setStatusFilter('all');
                  }}
                >
                  Semua Slot
                </button>
              </div>
            </div>

            <div className="slot-list">
              {singleDoctorDailyItems.map((item, idx) => {
                if (item.kind === 'break') {
                  return (
                    <div key={`break-${idx}`} className="break-banner">
                      <Utensils size={15} />
                      <span>
                        {item.startTime} - {item.endTime} WIB — {item.label}
                      </span>
                    </div>
                  );
                }

                if (item.kind === 'empty') {
                  return (
                    <div key={`empty-${item.slot.startTime}`} className="slot-card slot-empty">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div className="time-pill">
                          <div className="time-pill-start">{item.slot.startTime}</div>
                          <div className="time-pill-end">{item.slot.endTime} WIB</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--success-text)' }}>
                            • Slot Kosong (Tersedia)
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            Durasi praktik {timeToMinutes(item.slot.endTime) - timeToMinutes(item.slot.startTime)} menit siap untuk reservasi pasien.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          onQuickAdd({
                            doctorId: activeDoctor.id,
                            date: selectedDate,
                            startTime: item.slot.startTime,
                            endTime: item.slot.endTime,
                          })
                        }
                      >
                        <Plus size={14} />
                        <span>{isAdmin ? 'Isi Slot Janji' : 'Ajukan Janji'}</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <AppointmentCardRow
                    key={item.appointment.id}
                    appointment={item.appointment}
                    doctor={activeDoctor}
                    isAdmin={isAdmin}
                    slotStillFree={item.slotStillFree}
                    onViewDetail={onSelectAppointment}
                    onQuickAdd={onQuickAdd}
                    {...rowActions}
                  />
                );
              })}

              {singleDoctorDailyItems.length === 0 && (
                <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Tidak ada janji yang cocok dengan filter status pada tanggal ini.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Konten Harian Admin - Semua 5 Dokter */}
        {viewMode === 'daily' && isAdmin && !activeDoctor && (
          <div style={{ marginTop: 18 }}>
            <div className="agenda-title">
              <h3>Agenda Pasien</h3>
              <span>Pilih dokter untuk melihat slot tersedia</span>
            </div>

            <div className="slot-list">
              {allDoctorsDailyList.map((appt) => {
                const doc = DOCTORS.find((d) => d.id === appt.doctorId);
                return (
                  <AppointmentCardRow
                    key={appt.id}
                    appointment={appt}
                    doctor={doc}
                    isAdmin
                    slotStillFree={appt.status === 'cancelled' && !detectConflict({
                      appointments, doctorId: appt.doctorId, date: appt.date, startTime: appt.startTime, endTime: appt.endTime,
                    }).hasConflict}
                    onViewDetail={onSelectAppointment}
                    onQuickAdd={onQuickAdd}
                    {...rowActions}
                  />
                );
              })}
              {allDoctorsDailyList.length === 0 && (
                <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Belum ada janji temu pada tanggal ini sesuai filter yang dipilih.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Konten Mingguan */}
        {viewMode === 'weekly' && (
          <div style={{ marginTop: 18 }}>
            <div className="week-grid">
              {weekDays.map((day) => {
                const dayItems = appointments
                  .filter((a) => {
                    const matchDate = a.date === day.dateStr;
                    const matchDoc = isAdmin
                      ? doctorFilter === 'all' || a.doctorId === doctorFilter
                      : a.doctorId === currentUser.id;
                    const matchStatus = statusFilter === 'all' || a.status === statusFilter;
                    return matchDate && matchDoc && matchStatus;
                  })
                  .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

                return (
                  <div key={day.dateStr} className={`week-col ${day.dateStr === today ? 'is-today' : ''}`}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderBottom: '1px solid var(--border-light)',
                        paddingBottom: 6,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-main)' }}>
                          {day.dayName}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{day.shortLabel}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        style={{ padding: '4px 7px' }}
                        title="Buat janji di tanggal ini"
                        onClick={() =>
                          onQuickAdd({
                            doctorId: activeDoctor?.id || DOCTORS[0]?.id || '',
                            date: day.dateStr,
                            startTime: '09:00',
                            endTime: '09:45',
                          })
                        }
                      >
                        <Plus size={12} />
                      </button>
                    </div>

                    {dayItems.map((item) => {
                      const doc = DOCTORS.find((d) => d.id === item.doctorId);
                      const borderColor =
                        item.status === 'completed' ? '#3478a8' :
                        item.status === 'no_show' ? '#8592a3' :
                        item.status === 'confirmed'
                          ? 'var(--sage-primary)'
                          : item.status === 'pending'
                          ? 'var(--warning-border)'
                          : 'var(--danger-border)';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectAppointment(item)}
                          style={{
                            textAlign: 'left',
                            background: 'var(--bg-canvas)',
                            border: '1px solid var(--border-light)',
                            borderLeft: `3px solid ${borderColor}`,
                            borderRadius: 8,
                            padding: '7px 8px',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--sage-primary)' }}>
                            {item.startTime} - {item.endTime}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 700,
                              marginTop: 2,
                              textDecoration: item.status === 'cancelled' ? 'line-through' : 'none',
                            }}
                          >
                            {item.patientName}
                          </div>
                          <small>{marker(item) || getStatusLabel(item.status)}</small>
                          {isAdmin && (
                            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                              {doc?.shortName}
                            </div>
                          )}
                        </button>
                      );
                    })}

                    {dayItems.length === 0 && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', margin: 'auto 0' }}>
                        Kosong
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
