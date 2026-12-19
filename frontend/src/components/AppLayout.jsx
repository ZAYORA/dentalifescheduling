import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  UsersRound,
  X,
} from 'lucide-react';
import { ClinicLogo } from './ClinicLogo';
import { formatIndonesianDate, getStatusLabel } from '../utils/scheduleUtils';

export function AppLayout({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  onPrimaryAction,
  appointments = [],
  doctors = [],
  onSearchResult,
  pendingBadgeCount = 0,
  revisionBadgeCount = 0,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAdmin = user.role === 'admin';


  const doctorNav = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'schedule', label: 'Jadwal Saya', icon: Calendar },
    {
      id: 'proposals',
      label: 'Pengajuan Janji Saya',
      icon: ClipboardCheck,
      badge: revisionBadgeCount,
    },
    { id: 'history', label: 'Riwayat Pasien', icon: UsersRound },
  ];

  const adminNav = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'schedule', label: 'Jadwal Praktik', icon: Calendar },
    {
      id: 'approvals',
      label: 'Pengajuan Janji',
      icon: ClipboardCheck,
      badge: pendingBadgeCount,
    },
    { id: 'history', label: 'Riwayat & Pasien', icon: UsersRound },
    { id: 'analytics', label: 'Analitik Klinik', icon: BarChart3 },
  ];

  const navItems = isAdmin ? adminNav : doctorNav;
  const portalSubtitle = isAdmin ? 'KLINIK GIGI TERPADU' : 'PORTAL DOKTER';

  const handleNavClick = (id) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className={`app-shell ${isAdmin ? 'admin-shell' : 'doctor-shell'}`}>
      {mobileMenuOpen && (
        <div className="mobile-backdrop" onClick={() => setMobileMenuOpen(false)} />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div>
          <div className="sidebar-brand" style={{ justifyContent: 'space-between' }}>
            <ClinicLogo subtitle={portalSubtitle} />
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
            >
              <X size={18} />
            </button>
          </div>

          {isAdmin && <div className="nav-caption">Menu Operasional</div>}
          <nav className="sidebar-nav" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                >
                  <span className="nav-item-left">
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar-circle">{user.initials}</div>
            <div style={{ minWidth: 0 }}>
              <div className="user-card-name">{user.name}</div>
              <div className="user-card-role">
                {user.role === 'admin' ? 'Admin Front Office' : user.specialization}
              </div>
            </div>
          </div>

          {onLogout && <button type="button" className="btn-logout" onClick={onLogout}>
            <LogOut size={16} />
            <span>Keluar</span>
          </button>}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
            >
              <Menu size={20} />
            </button>
            <GlobalSearch
              user={user}
              appointments={appointments}
              doctors={doctors}
              activeTab={activeTab}
              onSelect={onSearchResult}
            />
          </div>

          <div className="topbar-right">
            <button type="button" className="btn btn-primary" onClick={onPrimaryAction}>
              <Plus size={16} />
              <span>{isAdmin ? 'Tambah Janji' : 'Ajukan Janji'}</span>
            </button>
            <div className="avatar-circle light" title={user.name}>
              {user.initials}
            </div>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}


const cleanSearch = (value) => String(value ?? '').toLocaleLowerCase('id-ID')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

export function findGlobalAppointments({ user, appointments = [], doctors = [], query }) {
  const words = cleanSearch(query).split(' ').filter(Boolean);
  if (!words.length || !['admin', 'doctor'].includes(user?.role)) return [];
  const doctorMap = new Map(doctors.map((doctor) => [doctor.id, doctor]));
  return appointments.filter((item) => user.role === 'admin' || item.doctorId === user.id)
    .map((item) => {
      const doctor = doctorMap.get(item.doctorId);
      const doctorName = doctor?.name || doctor?.shortName || item.doctorName || (user.role === 'doctor' ? user.name : item.doctorId);
      const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? formatIndonesianDate(item.date) : '';
      const dateParts = String(item.date || '').split('-');
      const numericDate = dateParts.length === 3 ? dateParts.slice().reverse().join('/') : '';
      const shortNumeric = dateParts.length === 3 ? `${Number(dateParts[2])}/${Number(dateParts[1])}/${dateParts[0]}` : '';
      const statusLabel = getStatusLabel(item.status) || item.status || '';
      const haystack = cleanSearch([item.patientName, item.patientRecordNo, doctorName, doctor?.shortName,
        item.date, dateLabel, numericDate, shortNumeric, numericDate.replaceAll('/', '-'), item.startTime,
        item.purpose, statusLabel].join(' '));
      return { item, doctorName, dateLabel, statusLabel, haystack };
    }).filter((result) => words.every((word) => result.haystack.includes(word)))
    .sort((a, b) => String(b.item.date || '').localeCompare(String(a.item.date || '')) ||
      String(a.item.startTime || '').localeCompare(String(b.item.startTime || '')));
}

function GlobalSearch({ user, appointments, doctors, activeTab, onSelect }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapper = useRef(null);
  const input = useRef(null);
  const results = findGlobalAppointments({ user, appointments, doctors, query });
  const visible = results.slice(0, 30);
  const shown = open && Boolean(query.trim());
  useEffect(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, [activeTab]);
  useEffect(() => {
    function outside(event) {
      if (!wrapper.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  useEffect(() => {
    if (shown && activeIndex >= 0) document.getElementById(`dl-global-result-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, shown]);
  function choose(result) {
    if (!result) return;
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
    input.current?.blur();
    onSelect?.(result.item);
  }
  return (
    <form ref={wrapper} className="topbar-search dl-global-search" role="search"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onSubmit={(event) => { event.preventDefault(); if (shown && visible.length) choose(visible[Math.max(0, Math.min(activeIndex, visible.length - 1))]); else setOpen(true); }}>
      <style>{`
        .dl-global-search {position:relative; flex:1 1 360px; min-width:0; max-width:420px;}
        .dl-global-search .search-field input {flex:1; min-width:0;}
        .dl-global-search input::-webkit-search-cancel-button {display:none;}
        .dl-global-clear {display:flex; align-items:center; justify-content:center; flex-shrink:0; border:0; background:transparent; color:var(--text-muted,#64748b); padding:4px; cursor:pointer;}
        .dl-global-results {position:absolute; top:calc(100% + 8px); left:0; width:min(440px,calc(100vw - 32px)); border:1px solid var(--border-light,#e0e5e1); border-radius:12px; background:var(--bg-surface,#fff); box-shadow:0 12px 28px #1c302322; overflow:hidden; z-index:24;}
        .dl-global-summary {padding:11px 14px; background:var(--bg-canvas,#f5f7f5); color:var(--text-muted,#64748b); font-size:12px; font-weight:600;}
        .dl-global-list {max-height:min(360px,55vh); overflow:auto; overscroll-behavior:contain;}
        .dl-global-result {width:100%; display:flex; align-items:center; gap:10px; text-align:left; padding:11px 14px; border:0; border-bottom:1px solid var(--border-light,#e0e5e1); background:transparent; color:var(--text-main,#192920); cursor:pointer; font:inherit;}
        .dl-global-result:last-child {border-bottom:0;}
        .dl-global-result:hover,.dl-global-result[aria-selected="true"] {background:#edf3eb;}
        .dl-global-result-copy {flex:1; min-width:0; display:grid; gap:3px;}
        .dl-global-name {font-size:13px; font-weight:700; overflow-wrap:anywhere;}
        .dl-global-meta {font-size:11px; color:var(--text-muted,#64748b); overflow-wrap:anywhere;}
        .dl-global-icon {display:grid; place-items:center; width:34px; height:34px; flex:none; background:#e8eee6; color:#577358; border-radius:9px;}
        .dl-global-empty {padding:18px 14px; font-size:13px; color:var(--text-muted,#64748b);}
        @media(max-width:600px) {.dl-global-results {position:fixed; left:12px; right:12px; top:62px; width:auto;} .dl-global-search .search-field {padding-inline:7px; gap:5px;} }
      `}</style>
      <div className="search-field">
        <Search size={17} aria-hidden="true" />
        <input ref={input} type="search" role="combobox" autoComplete="off" aria-autocomplete="list"
          aria-label="Cari pasien, dokter, nomor RM, atau tanggal" aria-expanded={shown}
          aria-controls={shown ? 'dl-global-list' : undefined}
          aria-activedescendant={shown && activeIndex >= 0 && activeIndex < visible.length ? `dl-global-result-${activeIndex}` : undefined}
          placeholder="Cari pasien, dokter, atau tanggal..." value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActiveIndex(-1); }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') { setOpen(false); setActiveIndex(-1); return; }
            if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !visible.length) return;
            event.preventDefault(); setOpen(true);
            setActiveIndex((index) => event.key === 'ArrowDown' ? (index + 1) % visible.length : (index <= 0 ? visible.length - 1 : index - 1));
          }} />
        {query && <button type="button" className="dl-global-clear" aria-label="Hapus pencarian"
          onClick={() => { setQuery(''); setActiveIndex(-1); input.current?.focus(); }}><X size={15} /></button>}
      </div>
      {shown && <div className="dl-global-results">
        <div className="dl-global-summary" role="status">{results.length ? `${results.length} janji ditemukan${results.length > 30 ? ' · menampilkan 30 terbaru, perjelas pencarian' : ''}` : '0 hasil ditemukan'}</div>
        <div id="dl-global-list" role="listbox" aria-label="Hasil pencarian janji" className="dl-global-list">
          {visible.map((result, index) => <div key={result.item.id} id={`dl-global-result-${index}`} role="option" aria-selected={index === activeIndex}
            className="dl-global-result" onMouseDown={(event) => event.preventDefault()} onClick={() => choose(result)}>
            <span className="dl-global-icon"><UsersRound size={17} /></span>
            <span className="dl-global-result-copy">
              <span className="dl-global-name">{result.item.patientName || 'Pasien'}{result.item.patientRecordNo && <span className="dl-global-meta"> · {result.item.patientRecordNo}</span>}</span>
              <span className="dl-global-meta">{result.doctorName}</span>
              <span className="dl-global-meta">{[result.dateLabel, result.item.startTime, result.statusLabel].filter(Boolean).join(' · ')}</span>
            </span>
          </div>)}
        </div>
        {!visible.length && <div className="dl-global-empty">Tidak ada janji yang cocok. Coba nama, nomor RM, dokter, atau tanggal lain.</div>}
      </div>}
    </form>
  );
}
