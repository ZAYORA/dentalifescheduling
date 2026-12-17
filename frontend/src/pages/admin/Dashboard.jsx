import React, { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { doctors, appointments } from '../../data/clinicData';
const dateLabel = (d, opts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) => d.toLocaleDateString('id-ID', opts);
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays = (d,n) => new Date(d.getFullYear(), d.getMonth(), d.getDate()+n);
const weekStart = d => addDays(d, -((d.getDay()+6)%7)); // Monday
const statusOptions = [ ['all','Semua','calendar'],['confirmed','Terkonfirmasi','check'],['pending','Menunggu','hourglass'],['needs_revision','Perlu Penyesuaian','clock'],['cancelled','Dibatalkan','cancel'] ];
const count = (list,status) => status === 'all' ? list.length : list.filter(a=>a.status===status).length;
function SummaryCard({ title, number, note, icon, tone }) {return <article className="summary-card"><div><p>{title}</p><strong>{number}</strong><small>{note}</small></div><div className={`summary-icon ${tone}`}><Icon name={icon} size={21}/></div></article>}
export default function Dashboard({ search = '', scheduleOnly = false }) {
  const [selected,setSelected] = useState(()=>new Date());
  const [mode,setMode] = useState('daily');
  const [status,setStatus] = useState('all');
  const [doctor,setDoctor] = useState('all');
  const today = new Date();
  const todayItems = appointments.filter(a=>a.date===dateKey(today));
  const week = weekStart(selected);
  const days = useMemo(()=> mode==='monthly' ? Array.from({length:new Date(selected.getFullYear(),selected.getMonth()+1,0).getDate()},(_,i)=>new Date(selected.getFullYear(),selected.getMonth(),i+1)) : Array.from({length:7},(_,i)=>addDays(weekStart(selected),i)),[selected,mode]);
  const period = appointments.filter(a=>{
    const date = a.date || '';
    const matchesDate = mode==='daily'?date===dateKey(selected):mode==='weekly'?date>=dateKey(week)&&date<=dateKey(addDays(week,6)):date.startsWith(dateKey(selected).slice(0,7));
    return matchesDate && (doctor==='all'||a.doctorId===doctor);
  });
  const visible = period.filter(a=>(status==='all'||a.status===status)&&`${a.patientName||''} ${a.doctorName||''} ${a.date||''}`.toLowerCase().includes(search.toLowerCase()));
  function move(n){setSelected(d=>mode==='monthly'?new Date(d.getFullYear(),d.getMonth()+n,1):addDays(d,n*(mode==='weekly'?7:1)))}
  return <div className="dashboard">
    <section className="welcome"><h1>{scheduleOnly?'Jadwal Praktik':'Selamat datang, Admin Klinik'}</h1><p>{scheduleOnly?'Kelola jadwal dan agenda pasien.':'Kelola jadwal praktik dokter gigi dan reservasi pasien hari ini,'} <b>{dateLabel(today)}.</b></p></section>
    {!scheduleOnly && <section className="summary-grid" aria-label="Ringkasan klinik">
      <SummaryCard title="Janji Hari Ini" number={todayItems.length} note={`${count(todayItems,'confirmed')} terkonfirmasi`} icon="calendar" tone="green"/>
      <SummaryCard title="Dokter Praktik" number={doctors.length} note="Dokter terdaftar" icon="doctor" tone="green"/>
      <SummaryCard title="Pengajuan Menunggu" number={count(appointments,'pending')} note="Perlu ditinjau" icon="hourglass" tone="yellow"/>
      <SummaryCard title="Janji Dibatalkan" number={count(todayItems,'cancelled')} note="Pembatalan hari ini" icon="cancel" tone="red"/>
    </section>}
    <section className="calendar-panel"><div className="calendar-top">
      <div className="calendar-header"><div className="calendar-title"><div className="summary-icon green"><Icon name="calendar" size={21}/></div><div><h2>Kalender Jadwal Praktik</h2><p>{mode==='monthly'?dateLabel(selected,{month:'long',year:'numeric'}):mode==='weekly'?`${dateLabel(week,{day:'numeric',month:'short'})} – ${dateLabel(addDays(week,6),{day:'numeric',month:'short',year:'numeric'})}`:dateLabel(selected)}</p></div></div><div className="calendar-controls"><div className="segments" aria-label="Mode kalender">{[['daily','Harian'],['weekly','Mingguan'],['monthly','Bulanan']].map(([key,label])=><button key={key} className={mode===key?'active':''} aria-pressed={mode===key} onClick={()=>setMode(key)}>{label}</button>)}</div><div className="date-controls"><button className="outline-button" aria-label="Sebelumnya" onClick={()=>move(-1)}><Icon name="left" size={15}/></button><button className="outline-button today" onClick={()=>setSelected(new Date())}>Hari Ini</button><button className="outline-button" aria-label="Berikutnya" onClick={()=>move(1)}><Icon name="right" size={15}/></button></div></div></div>
      <div className={`days ${mode==='monthly'?'month-days':''}`}>{days.map(d=>{const key=dateKey(d);const selectedDay=key===dateKey(selected);const total=appointments.filter(a=>a.date===key&&(doctor==='all'||a.doctorId===doctor)).length;return <button key={key} className={`day ${selectedDay?'active':''}`} aria-pressed={selectedDay} onClick={()=>{setSelected(d);setMode('daily')}}><span>{dateLabel(d,{weekday:'short'}).toUpperCase()}</span><strong>{d.getDate()}</strong><small>{total?`${total} janji`:'—'}</small></button>})}</div>
      <div className="filter-section"><h3>Status Janji Pasien</h3><div className="status-filters">{statusOptions.map(([id,label,icon])=><button key={id} className={`status-filter ${id} ${status===id?'active':''}`} aria-pressed={status===id} onClick={()=>setStatus(id)}><Icon name={icon} size={15}/><span>{label}</span><b>{count(period,id)}</b></button>)}</div></div>
      <div className="doctor-section"><h3>Filter Dokter</h3><div className="doctor-filters"><button className={doctor==='all'?'active':''} aria-pressed={doctor==='all'} onClick={()=>setDoctor('all')}>Semua Dokter ({doctors.length})</button>{doctors.map(d=><button key={d.id} className={doctor===d.id?'active':''} aria-pressed={doctor===d.id} onClick={()=>setDoctor(d.id)}>{d.name}</button>)}</div></div>
    </div><div className="agenda"><div className="agenda-heading"><h3>Timeline Agenda Pasien</h3><span>{visible.length} janji</span></div>{visible.length===0?<div className="empty-state"><div className="empty-icon"><Icon name="calendar" size={29}/></div><h3>Belum ada jadwal pasien</h3><p>Agenda akan muncul setelah data tersedia.</p></div>:visible.map(a=><article className="appointment" key={a.id}><div className="appointment-time"><b>{a.startTime}</b><small>{a.endTime} WIB</small></div><div><strong>{a.patientName}</strong><p>{a.purpose} · {a.doctorName}</p></div><span className={`appointment-status ${a.status}`}>{statusOptions.find(s=>s[0]===a.status)?.[1]||a.status}</span></article>)}</div><footer className="calendar-footer"><span>Status:</span><span><i className="dot confirmed"/> Terkonfirmasi</span><span><i className="dot pending"/> Menunggu</span><span><i className="dot needs_revision"/> Perlu Penyesuaian</span><span><i className="dot cancelled"/> Dibatalkan</span></footer></section>
  </div>
}
