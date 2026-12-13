import React from 'react';
import Icon from './Icon';
export const navigation = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'schedule', label: 'Jadwal Praktik', icon: 'calendar' },
  { id: 'requests', label: 'Pengajuan Janji', icon: 'requests' },
  { id: 'patients', label: 'Riwayat & Pasien', icon: 'users' },
  { id: 'analytics', label: 'Analitik Klinik', icon: 'chart' },
];
export default function Sidebar({ page, onNavigate, open, onClose, pending }) {
  return <>
    {open && <button className="sidebar-overlay" aria-label="Tutup menu" onClick={onClose}/>}
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-icon"><Icon name="tooth" size={25}/></div><div><strong>dentalife.</strong><small>KLINIK GIGI TERPADU</small></div><button className="mobile-close icon-button" onClick={onClose} aria-label="Tutup menu"><Icon name="close"/></button></div>
      <div className="nav-section">MENU OPERASIONAL</div>
      <nav aria-label="Menu operasional">{navigation.map(item => <button key={item.id} type="button" className={`nav-item ${page === item.id ? 'active' : ''}`} aria-current={page === item.id ? 'page' : undefined} onClick={() => {onNavigate(item.id); onClose();}}><Icon name={item.icon}/><span>{item.label}</span>{item.id === 'schedule' && <small className="today-badge">Hari ini</small>}{item.id === 'requests' && pending > 0 && <small className="pending-badge">{pending}</small>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="profile"><div className="avatar"><Icon name="user" size={20}/></div><div><strong>Admin Klinik</strong><small>Front Office</small></div></div><div className="profile-actions"><button type="button" disabled title="Pengaturan belum tersedia"><Icon name="settings" size={15}/> Pengaturan</button><button type="button" disabled title="Login belum diterapkan"><Icon name="logout" size={15}/> Keluar</button></div></div>
    </aside>
  </>;
}
