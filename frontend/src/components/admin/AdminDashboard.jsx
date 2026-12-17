import React from 'react';
import { CalendarDays, CalendarX2, Hourglass, Stethoscope } from 'lucide-react';
import { DOCTORS, getLocalDateStr } from '../../data/seedData';
import { formatIndonesianDate } from '../../utils/scheduleUtils';
import { ScheduleView } from '../ScheduleView';

export function AdminDashboard({ onNavigate, ...scheduleProps }) {
  const { appointments } = scheduleProps;
  const today = getLocalDateStr();
  const todayAppointments = appointments.filter((item) => item.date === today);
  const pendingCount = appointments.filter((item) => item.status === 'pending').length;
  const cancelledCount = todayAppointments.filter((item) => item.status === 'cancelled').length;

  return (
    <div className="admin-dashboard">
      <section className="page-intro">
        <h1 className="page-heading">Selamat datang, Admin Klinik</h1>
        <p className="page-subheading">
          Kelola jadwal praktik dan janji pasien untuk <strong>{formatIndonesianDate(today)}</strong>.
        </p>
      </section>

      <div className="kpi-grid admin-kpis">
        <SummaryCard icon={CalendarDays} label="Janji Hari Ini" value={todayAppointments.length}>
          {todayAppointments.filter((item) => item.status === 'confirmed').length} terkonfirmasi
        </SummaryCard>
        <SummaryCard icon={Stethoscope} label="Dokter Praktik" value={DOCTORS.length}>
          <span className="avatar-stack" aria-label="Dokter klinik">
            {DOCTORS.map((doctor) => (
              <span className="avatar-circle" key={doctor.id} title={doctor.name}>{doctor.initials}</span>
            ))}
          </span>
        </SummaryCard>
        <SummaryCard icon={Hourglass} label="Pengajuan Menunggu" value={pendingCount} tone="warning">
          <button type="button" className="link-action" onClick={() => onNavigate('approvals')}>
            Tinjau pengajuan
          </button>
        </SummaryCard>
        <SummaryCard icon={CalendarX2} label="Janji Dibatalkan" value={cancelledCount} tone="danger">
          Pembatalan hari ini
        </SummaryCard>
      </div>

      <ScheduleView {...scheduleProps} inDashboard />
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, tone, children }) {
  return (
    <div className="kpi-card summary-card">
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">{value}</div>
        <div className="kpi-note">{children}</div>
      </div>
      <div className={`summary-icon ${tone || ''}`}><Icon size={20} /></div>
    </div>
  );
}
