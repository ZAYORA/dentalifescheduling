import React, { useMemo, useState } from 'react';
import { AlertCircle, BarChart3, Clock, Lightbulb } from 'lucide-react';
import { DOCTORS } from '../../data/seedData';
import { computeClinicAnalytics } from '../../utils/scheduleUtils';

export function ClinicAnalyticsPage({ appointments }) {
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const doctors = DOCTORS;
  const records = appointments;
  const analytics = useMemo(
    () => computeClinicAnalytics(records, doctors, { doctorFilter, statusFilter, includeRisk: false }),
    [records, doctors, doctorFilter, statusFilter]
  );

  const maxWorkload = Math.max(1, ...analytics.doctorWorkload.map((d) => d.total));
  const maxHourCount = Math.max(1, ...analytics.peakHours.map((h) => h.count));

  return (
    <div>
      <div className="eyebrow">
        <BarChart3 size={13} />
        <span>DASBOR ANALITIK KLINIK</span>
      </div>
      <h1 className="page-heading">Analitik Operasional & Beban Praktik</h1>
      <p className="page-subheading">
        Lihat jam sibuk, distribusi beban dokter, dan pembatalan.
      </p>

      <div className="alert-box info" style={{ marginTop: 16 }}>
        <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          Angka dihitung dari data jadwal yang tersedia di aplikasi.
        </div>
      </div>

      {/* Filter Analitik */}
      <div className="toolbar-card">
        <div className="toolbar-row">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: 230, padding: '8px 12px', fontSize: 13 }}
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              aria-label="Filter Analitik Dokter"
            >
              <option value="all">Semua Dokter</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              className="form-control"
              style={{ width: 'auto', minWidth: 190, padding: '8px 12px', fontSize: 13 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter Analitik Status"
            >
              <option value="all">Semua Status Janji</option>
              <option value="confirmed">Terkonfirmasi</option>
              <option value="pending">Menunggu Persetujuan</option>
              <option value="needs_revision">Perlu Penyesuaian</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
          </div>

          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Menampilkan analisis dari <strong>{analytics.total}</strong> catatan jadwal
          </span>
        </div>
      </div>

      {/* KPI Ringkas */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Catatan Jadwal</div>
          <div className="kpi-value">{analytics.total}</div>
          <div className="kpi-note">{analytics.confirmed} Terkonfirmasi</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Jam Paling Sibuk</div>
          <div className="kpi-value" style={{ color: 'var(--sage-primary)' }}>
            {analytics.busiestHour ? analytics.busiestHour.hour : '-'}
          </div>
          <div className="kpi-note">
            {analytics.busiestHour ? `${analytics.busiestHour.count} janji aktif` : 'Belum ada data'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Rasio Pembatalan</div>
          <div className="kpi-value" style={{ color: 'var(--danger-text)' }}>
            {analytics.cancellationRate}%
          </div>
          <div className="kpi-note">{analytics.cancelled} janji dibatalkan</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Menunggu & Revisi</div>
          <div className="kpi-value" style={{ color: 'var(--warning-text)' }}>
            {analytics.pending + analytics.needsRevision}
          </div>
          <div className="kpi-note">
            {analytics.pending} menunggu • {analytics.needsRevision} revisi
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        {/* Beban per Dokter (5 Dokter) */}
        <div className="card" style={{ padding: 20 }}>
          <h2 className="section-title" style={{ marginBottom: 4 }}>
            Beban Praktik per Dokter
          </h2>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 18px' }}>
            Perbandingan jumlah janji terkonfirmasi, menunggu, dan dibatalkan untuk setiap dokter.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {analytics.doctorWorkload.length === 0 && <p className="page-subheading">Belum ada data dokter.</p>}
            {analytics.doctorWorkload.map((item) => {
              const pct = Math.round((item.total / maxWorkload) * 100);
              return (
                <div key={item.doctorId}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong>{item.name}</strong>
                      {item.isByCall && <span className="badge badge-bycall">By Call</span>}
                    </div>
                    <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {item.total} janji ({item.confirmed} aktif)
                    </span>
                  </div>
                  <div
                    style={{
                      height: 10,
                      borderRadius: 999,
                      background: 'var(--bg-subtle)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: item.isByCall ? '#9ecdee' : '#577256',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Jam Sibuk Klinik */}
        <div className="card" style={{ padding: 20 }}>
          <h2 className="section-title" style={{ marginBottom: 4 }}>
            Pola Jam Sibuk Klinik
          </h2>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 18px' }}>
            Distribusi kepadatan janji pasien berdasarkan jam mulai praktik.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {analytics.peakHours.map((h) => {
              const pct = Math.round((h.count / maxHourCount) * 100);
              const isPeak = analytics.busiestHour && h.hour === analytics.busiestHour.hour;
              return (
                <div key={h.hour} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 58, fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={13} color="#576d55" />
                    <span>{h.hour}</span>
                  </div>
                  <div style={{ flex: 1, height: 12, background: 'var(--bg-subtle)', borderRadius: 999, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: isPeak ? '#ffcb2f' : '#87a085',
                      }}
                    />
                  </div>
                  <div style={{ width: 64, fontSize: 12, fontWeight: 700, textAlign: 'right' }}>
                    {h.count} sesi
                  </div>
                </div>
              );
            })}
            {analytics.peakHours.length === 0 && (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Tidak ada sesi aktif pada filter ini.</div>
            )}
          </div>
        </div>
      </div>

      {/* Dasbor DS dan rekomendasi */}
      <div className="dashboard-grid">
        <div className="card" style={{ padding: 20 }}>
          <h2 className="section-title">Dasbor Data Science</h2>
          <p className="page-subheading">Lihat hasil analisis lengkap dan simulasi risiko pembatalan dari tim DS.</p>
          <a
	    href="https://dentalifescheduling.streamlit.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            style={{ marginTop: 12, textDecoration: 'none' }}
          >
            <BarChart3 size={16} />
            Buka Dashboard Data Science
          </a>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Lightbulb size={18} color="#576d55" />
            <h2 className="section-title" style={{ margin: 0 }}>
              Rekomendasi Operasional Klinik
            </h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.55 }}>
            {analytics.total === 0 ? <p>Belum ada data untuk menghasilkan rekomendasi.</p> : (
              <div className="alert-box info">Tinjau distribusi jadwal dan rasio pembatalan untuk menyesuaikan kapasitas praktik.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
