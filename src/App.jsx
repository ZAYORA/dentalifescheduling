import React, { useState } from 'react';
import Sidebar, { navigation } from './components/Sidebar';
import Icon from './components/Icon';
import Dashboard from './pages/admin/Dashboard';
import { appointments } from './data/clinicData';
export default function App(){
  const [page,setPage]=useState('dashboard');
  const [search,setSearch]=useState('');
  const [open,setOpen]=useState(false);
  const current=navigation.find(x=>x.id===page);
  const pending=appointments.filter(a=>a.status==='pending').length;
  return <div className="app-shell"><Sidebar page={page} onNavigate={p=>{setPage(p);setSearch('')}} open={open} onClose={()=>setOpen(false)} pending={pending}/><div className="main-area"><header className="topbar"><button className="mobile-menu icon-button" aria-label="Buka menu" onClick={()=>setOpen(true)}><Icon name="menu" size={22}/></button><label className="search-box"><Icon name="search" size={17}/><input aria-label="Cari pasien, dokter, atau tanggal" placeholder="Cari pasien, dokter, atau tanggal..." value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="top-actions"><button className="primary-button" disabled title="Menunggu integrasi data"><Icon name="plus" size={17}/> Tambah Janji</button><button className="icon-button notification" disabled aria-label="Notifikasi belum tersedia"><Icon name="bell" size={20}/></button><div className="avatar top-avatar" title="Admin Klinik"><Icon name="user" size={17}/></div></div></header><main className="main-content">{page==='dashboard'||page==='schedule'?<Dashboard search={search} scheduleOnly={page==='schedule'}/>:<section className="placeholder-page"><h1>{current.label}</h1><div className="empty-state"><div className="empty-icon"><Icon name={current.icon} size={28}/></div><h3>Belum ada data</h3><p>Halaman ini disiapkan untuk pengembangan selanjutnya.</p></div></section>}</main></div></div>
}
