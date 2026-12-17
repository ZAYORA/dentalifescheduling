import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Wrench,
} from 'lucide-react';
import { formatIndonesianDate, getStatusBadgeClass, getStatusLabel } from '../../utils/scheduleUtils';

function getInitials(name) {
  return (name || 'PS')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export function DoctorProposalsPage({
  doctor,
  appointments,
  onOpenProposalModal,
  onSelectAppointment,
  onGoToSchedule,
}) {
  const [filter, setFilter] = useState('all');

  const proposals = appointments
    .filter((a) => a.doctorId === doctor.id && a.createdByRole === 'doctor')
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const pendingList = proposals.filter((p) => p.status === 'pending');
  const revisionList = proposals.filter((p) => p.status === 'needs_revision');
  const confirmedList = proposals.filter((p) => p.status === 'confirmed');

  const visibleProposals = proposals.filter((p) => {
    if (filter === 'all') return true;
    return p.status === filter;
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="eyebrow">PORTAL DOKTER • PENGAJUAN JANJI SAYA</div>
          <h1 className="page-heading">Pengajuan Janji Saya</h1>
          <p className="page-subheading">
            Pantau pengajuan dan tindak lanjuti catatan penyesuaian dari admin.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => onOpenProposalModal(null)}>
          <Plus size={16} />
          <span>+ Ajukan Janji Baru</span>
        </button>
      </div>

      {/* 3 Kartu Ringkasan */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 14,
          marginTop: 20,
        }}
      >
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-pending">{pendingList.length} Menunggu</span>
            <Clock size={18} color="#c49400" />
          </div>
          <div style={{ fontSize: 16, fontWeight: 800, marginTop: 12 }}>Menunggu Persetujuan</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Sedang ditinjau oleh Admin FO untuk slot bilik.
          </div>
        </div>

        <div className="card" style={{ padding: 18, borderColor: revisionList.length > 0 ? 'var(--brand-rose)' : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-revision">{revisionList.length} Revisi Masuk</span>
            <AlertCircle size={18} color="#de7680" />
          </div>
          <div style={{ fontSize: 16, fontWeight: 800, marginTop: 12 }}>Perlu Penyesuaian</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Ada catatan FO terkait jadwal bentrok atau sterilisasi bilik.
          </div>
          {revisionList.length > 0 && (
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger-text)', marginTop: 8 }}>
              ! Perlu tindakan dokter segera
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-confirmed">{confirmedList.length} Terkonfirmasi</span>
            <CheckCircle2 size={18} color="#577256" />
          </div>
          <div style={{ fontSize: 16, fontWeight: 800, marginTop: 12 }}>Disetujui</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Otomatis masuk ke kalender Jadwal Saya & antrean tindakan.
          </div>
        </div>
      </div>

      {/* Filter Bar & List */}
      <div className="card" style={{ padding: 18, marginTop: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div className="filter-chips">
            <button
              type="button"
              className={`filter-chip ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Semua ({proposals.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'pending' ? 'active' : ''}`}
              onClick={() => setFilter('pending')}
            >
              Menunggu Persetujuan ({pendingList.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'needs_revision' ? 'active' : ''}`}
              onClick={() => setFilter('needs_revision')}
            >
              Perlu Penyesuaian ({revisionList.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'confirmed' ? 'active' : ''}`}
              onClick={() => setFilter('confirmed')}
            >
              Disetujui ({confirmedList.length})
            </button>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} />
            <span>
              Jadwal Praktik: <strong>{doctor.name}</strong>
            </span>
          </div>
        </div>

        <div className="slot-list">
          {visibleProposals.map((item) => {
            return (
              <div
                key={item.id}
                className={`slot-card status-${item.status}`}
                style={{ flexDirection: 'column', alignItems: 'stretch' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      className="avatar-circle light"
                      style={{
                        background: item.status === 'needs_revision' ? 'var(--danger-bg)' : undefined,
                        color: item.status === 'needs_revision' ? 'var(--danger-text)' : undefined,
                      }}
                    >
                      {getInitials(item.patientName)}
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 15 }}>{item.patientName}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {item.patientRecordNo || item.id}
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: 13 }}>
                    <div style={{ fontWeight: 700 }}>
                      {formatIndonesianDate(item.date, { withDay: false, shortMonth: true })}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {item.startTime} - {item.endTime} WIB
                    </div>
                  </div>

                  <div style={{ minWidth: 180 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>
                      KEPERLUAN
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{item.purpose}</div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className={`badge ${getStatusBadgeClass(item.status)}`}>• {getStatusLabel(item.status)}</span>

                    {item.status === 'needs_revision' && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => onOpenProposalModal(item)}
                      >
                        <Wrench size={13} />
                        <span>Perbaiki Pengajuan</span>
                      </button>
                    )}

                    {item.status === 'pending' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenProposalModal(item)}
                      >
                        <Edit3 size={13} />
                        <span>Ubah Pengajuan</span>
                      </button>
                    )}

                    {(item.status === 'confirmed' || item.status === 'cancelled') && (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => {
                          onSelectAppointment(item);
                        }}
                      >
                        <span>Lihat Janji</span>
                        <ArrowRight size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {item.status === 'needs_revision' && item.revisionReason && (
                  <div className="alert-box danger" style={{ marginTop: 10 }}>
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <strong style={{ fontSize: 11, textTransform: 'uppercase' }}>
                        Alasan dari Admin FO:
                      </strong>
                      <div style={{ marginTop: 2 }}>"{item.revisionReason}"</div>
                    </div>
                  </div>
                )}

                {item.status === 'cancelled' && item.cancellationReason && (
                  <div className="alert-box danger" style={{ marginTop: 10 }}>
                    <AlertCircle size={16} />
                    <div><strong>Alasan Pembatalan</strong><div>{item.cancellationReason}</div></div>
                  </div>
                )}

                {item.status === 'confirmed' && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: 'var(--bg-sage-tint)',
                      color: 'var(--sage-dark)',
                      borderRadius: 8,
                      padding: '8px 12px',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <span>
                      ✓ Disetujui FO • Masuk Jadwal Utama {doctor.name}
                    </span>
                    <button
                      type="button"
                      className="link-action"
                      style={{ fontSize: 12 }}
                      onClick={onGoToSchedule}
                    >
                      Buka Jadwal Saya →
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {visibleProposals.length === 0 && (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)', fontSize: 13 }}>
              Belum ada pengajuan pada kategori ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
