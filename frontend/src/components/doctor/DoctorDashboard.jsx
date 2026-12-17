import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarPlus,
  Clock,
  Edit3,
  Plus,
  Stethoscope,
} from 'lucide-react';
import { getLocalDateStr } from '../../data/seedData';
import {
  buildDoctorDailyTimeline,
  formatIndonesianDate,
  timeToMinutes,
} from '../../utils/scheduleUtils';

export function DoctorDashboard({
  doctor,
  appointments,
  onNavigate,
  onOpenProposalModal,
  onSelectAppointment,
}) {
  const today = getLocalDateStr(0);
  const todayFormatted = formatIndonesianDate(today);

  const timeline = buildDoctorDailyTimeline({
    appointments,
    doctor,
    date: today,
    statusFilter: 'all',
  });

  const todayAppointments = appointments
    .filter(
      (a) =>
        a.doctorId === doctor.id &&
        a.date === today &&
        (a.status === 'confirmed' || a.status === 'pending')
    )
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const firstEmptySlot = timeline.items.find((item) => item.kind === 'empty')?.slot || null;
  const nextSession = todayAppointments.find((a) => a.status === 'confirmed') || todayAppointments[0] || null;
  const remainingToday = todayAppointments.filter((a) => a.id !== nextSession?.id);

  // Status pengajuan milik dokter ini
  const myProposals = appointments.filter(
    (a) => a.doctorId === doctor.id && a.createdByRole === 'doctor'
  );
  const pendingProposals = myProposals.filter((a) => a.status === 'pending');
  const revisionProposals = myProposals.filter((a) => a.status === 'needs_revision');
  const approvedProposals = myProposals.filter((a) => a.status === 'confirmed');

  return (
    <div className="doctor-dashboard">
      <div className="eyebrow">
        <Stethoscope size={13} />
        <span>
          PORTAL DOKTER PRAKTIK • {todayFormatted.toUpperCase()}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h1 className="page-heading">{doctor.name}</h1>
        {doctor.isByCall && <span className="badge badge-bycall">By Call</span>}
      </div>
      <p className="page-subheading">
        {doctor.specialization} • {timeline.stats.confirmed + timeline.stats.pending} Sesi Praktik Terjadwal Hari Ini
      </p>

      <div className="dashboard-grid">
        {/* Kolom Kiri: Agenda Pasien / Jadwal Hari Ini */}
        <div>
          <div className="section-header">
            <div>
              <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
                AGENDA PASIEN
              </div>
              <h2 className="section-title">Jadwal Hari Ini</h2>
            </div>
            <button type="button" className="link-action" onClick={() => onNavigate('schedule')}>
              <span>Lihat Jadwal Saya</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="slot-list">
            {nextSession ? (
              <div
                className="slot-card highlight-next"
                onClick={() => onSelectAppointment(nextSession)}
                style={{ cursor: 'pointer', flexDirection: 'column', alignItems: 'stretch' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-confirmed">
                    • {nextSession.status === 'confirmed' ? 'Sesi Terjadwal Berikutnya' : 'Menunggu Konfirmasi FO'}
                  </span>
                  <strong style={{ fontSize: 15, color: 'var(--text-main)' }}>
                    {nextSession.startTime} - {nextSession.endTime}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginTop: 6 }}>
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-main)' }}>
                      {nextSession.patientName}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {nextSession.purpose}
                    </div>
                  </div>
                  <span className={`badge ${nextSession.status === 'confirmed' ? 'badge-confirmed' : 'badge-pending'}`}>
                    • {nextSession.status === 'confirmed' ? 'Terkonfirmasi' : 'Menunggu FO'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                Belum ada sesi praktik terjadwal untuk hari ini.
              </div>
            )}

            {remainingToday.map((item) => (
              <div
                key={item.id}
                className={`slot-card status-${item.status}`}
                onClick={() => onSelectAppointment(item)}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                  <div style={{ minWidth: 94 }}>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>
                      {item.startTime} - {item.endTime}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {item.room || doctor.roomShort}
                    </div>
                  </div>
                  <div style={{ width: 1, height: 32, background: 'var(--border-light)' }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{item.patientName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.purpose}</div>
                  </div>
                </div>
                <span className={`badge ${item.status === 'confirmed' ? 'badge-confirmed' : 'badge-pending'}`}>
                  • {item.status === 'confirmed' ? 'Terkonfirmasi' : 'Menunggu FO'}
                </span>
              </div>
            ))}

            {firstEmptySlot && (
              <div className="slot-card slot-empty">
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ minWidth: 94 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {firstEmptySlot.startTime} - {firstEmptySlot.endTime}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{doctor.roomShort}</div>
                  </div>
                  <div style={{ width: 1, height: 32, background: 'var(--border-light)' }} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Slot Kosong Praktik
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Tersedia untuk pengajuan janji konsultasi baru
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() =>
                    onOpenProposalModal({
                      date: today,
                      startTime: firstEmptySlot.startTime,
                      endTime: firstEmptySlot.endTime,
                    })
                  }
                >
                  <Plus size={14} />
                  <span>Ajukan Janji</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Kolom Kanan: Status Pengajuan Saya */}
        <div>
          <div className="section-header">
            <div>
              <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
                STATUS DELEGASI
              </div>
              <h2 className="section-title">Status Pengajuan Saya</h2>
            </div>
            <button type="button" className="link-action" onClick={() => onNavigate('proposals')}>
              <span>Lihat Semua</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="mini-stats-grid">
            <div className="mini-stat-box" onClick={() => onNavigate('proposals')}>
              <div className="mini-stat-num" style={{ color: '#c49400' }}>
                {pendingProposals.length}
              </div>
              <div className="mini-stat-label" style={{ color: 'var(--text-secondary)' }}>
                Menunggu
              </div>
            </div>
            <div className="mini-stat-box alert" onClick={() => onNavigate('proposals')}>
              <div className="mini-stat-num" style={{ color: 'var(--danger-text)' }}>
                {revisionProposals.length}
              </div>
              <div className="mini-stat-label" style={{ color: 'var(--danger-text)' }}>
                Penyesuaian
              </div>
            </div>
            <div className="mini-stat-box" onClick={() => onNavigate('proposals')}>
              <div className="mini-stat-num" style={{ color: 'var(--sage-primary)' }}>
                {approvedProposals.length}
              </div>
              <div className="mini-stat-label" style={{ color: 'var(--text-secondary)' }}>
                Disetujui
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-muted)', margin: '10px 0 14px' }}>
            Klik untuk membuka Pengajuan Janji Saya
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {revisionProposals.map((rev) => (
              <div
                key={rev.id}
                className="card"
                style={{
                  padding: 16,
                  border: '1.5px solid var(--brand-rose)',
                  background: '#fffafb',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--danger-text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: '#de7680' }} />
                    PERLU PENYESUAIAN
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {formatIndonesianDate(rev.date, { withDay: false, shortMonth: true })}
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800 }}>Pasien: {rev.patientName}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={13} />
                  <span>
                    Rencana: {rev.startTime} • {rev.purpose}
                  </span>
                </div>
                <div className="alert-box danger" style={{ marginTop: 10, padding: '10px 12px', fontSize: 12 }}>
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <strong>Catatan Admin FO:</strong>
                    <div style={{ marginTop: 2 }}>"{rev.revisionReason}"</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ width: '100%', marginTop: 12 }}
                  onClick={() => onOpenProposalModal(rev)}
                >
                  <CalendarPlus size={15} />
                  <span>Perbaiki</span>
                </button>
              </div>
            ))}

            {pendingProposals.map((pend) => (
              <div key={pend.id} className="card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--sage-primary)' }}>
                    MENUNGGU PERSETUJUAN FO
                  </span>
                  <span className="badge badge-pending">• Ditinjau</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{pend.patientName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {pend.purpose} • Diajukan {pend.startTime}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenProposalModal(pend)}
                  >
                    <Edit3 size={13} />
                    <span>Ubah</span>
                  </button>
                </div>
              </div>
            ))}

            {revisionProposals.length === 0 && pendingProposals.length === 0 && (
              <div className="card" style={{ padding: 18, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                Tidak ada pengajuan yang sedang menunggu persetujuan atau penyesuaian.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
