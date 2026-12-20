import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { DOCTORS, setDoctors } from './data/seedData';
import { scheduleService } from './services/scheduleService';
import { LoginPage } from './components/LoginPage';
import { AppLayout } from './components/AppLayout';
import { DoctorDashboard } from './components/doctor/DoctorDashboard';
import { DoctorProposalsPage } from './components/doctor/DoctorProposalsPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminApprovalsPage } from './components/admin/AdminApprovalsPage';
import { PatientHistoryPage } from './components/admin/PatientHistoryPage';
import { ClinicAnalyticsPage } from './components/admin/ClinicAnalyticsPage';
import { ScheduleView } from './components/ScheduleView';
import { AppointmentDetailModal } from './components/AppointmentDetailModal';
import { ProposalFormModal } from './components/doctor/ProposalFormModal';
import { AdminAppointmentForm } from './components/admin/AdminAppointmentForm';
import { ReasonPromptModal } from './components/admin/ReasonPromptModal';
import { WhatsAppDraftModal } from './components/admin/WhatsAppDraftModal';

const isFirebase = scheduleService.isFirebaseMode();
const isPreview = !isFirebase && !scheduleService.isRemoteMode();
const previewUser = { id: null, role: 'admin', name: 'Pratinjau Admin', initials: '' };

export default function App() {
  const [user, setUser] = useState(() => isPreview ? previewUser : scheduleService.getSavedSession());
  const [, setDoctorVersion] = useState(0);
  const [checkingSession, setCheckingSession] = useState(isFirebase);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [historyQuery, setHistoryQuery] = useState('');
  const [readyForAlerts, setReadyForAlerts] = useState(false);
  const [savingOutcome, setSavingOutcome] = useState(false);
  const [appointments, setAppointments] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const latestScheduleRead = useRef(0);
  const currentUserRef = useRef(user);
  currentUserRef.current = user;

  // Toast status (berhasil / gagal / proses)
  const [toasts, setToasts] = useState([]);

  // Modal states
  const [detailAppointment, setDetailAppointment] = useState(null);
  const [proposalModalState, setProposalModalState] = useState({ open: false, initialData: null });
  const [adminModalState, setAdminModalState] = useState({ open: false, initialData: null });
  const [reasonPromptState, setReasonPromptState] = useState({
    open: false,
    mode: null, // 'revision' | 'cancel'
    target: null,
  });
  const [draftState, setDraftState] = useState({
    appointment: null,
    data: null,
    useFallbackOnly: false,
  });

  const pushToast = useCallback((type, title, message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshAppointments = useCallback(
    async (activeUser = user) => {
      const isCurrentUser = () => {
        const current = currentUserRef.current;
        return current && activeUser &&
          current.id === activeUser.id &&
          current.uid === activeUser.uid &&
          current.role === activeUser.role;
      };
      if (isPreview || !isCurrentUser()) return;
      const requestId = ++latestScheduleRead.current;
      // Firebase sudah punya listener; pembacaan ulang pasca-aksi berjalan di latar belakang.
      if (!isFirebase) setLoadingData(true);
      try {
        const data = await scheduleService.listAppointments(activeUser);
        if (isCurrentUser() && requestId === latestScheduleRead.current) setAppointments(data);
      } catch (err) {
        if (isCurrentUser() && requestId === latestScheduleRead.current) {
          pushToast('error', 'Gagal Memuat Jadwal', err.message || 'Terjadi kesalahan saat mengambil data.');
        }
      } finally {
        if (isCurrentUser() && requestId === latestScheduleRead.current) setLoadingData(false);
      }
    },
    [user, pushToast]
  );

  useEffect(() => {
    if (!isFirebase) return undefined;
    let active = true;
    const stop = scheduleService.watchFirebaseSession((profile) => {
      if (!active) return;
      setUser((current) => current?.id === profile?.id ? current : profile);
      if (!profile) setAppointments([]);
      setCheckingSession(false);
    }, (err) => {
      if (!active) return;
      setUser(null);
      setAppointments([]);
      setCheckingSession(false);
      pushToast('error', 'Sesi Firebase Gagal Dimuat', err.message);
    });
    return () => { active = false; stop?.(); };
  }, [pushToast]);

  useEffect(() => {
    if (!user || isPreview) return undefined;
    if (isFirebase) {
      let active = true;
      setLoadingData(true);
      setReadyForAlerts(false);
      const stop = scheduleService.watchFirebaseAppointments(user, (items, baseItems) => {
        if (!active) return;
        if (baseItems) {
          // Enrichment yang terlambat tidak boleh menimpa snapshot/read yang lebih baru.
          const baseById = new Map(baseItems.map((item) => [item.id, item]));
          const hydratedById = new Map(items.map((item) => [item.id, item]));
          setAppointments((current) => current.map((item) =>
            baseById.get(item.id) === item ? hydratedById.get(item.id) || item : item
          ));
          return;
        }
        latestScheduleRead.current += 1;
        setAppointments(items);
        setReadyForAlerts(true);
        setLoadingData(false);
      }, (err) => {
        if (!active) return;
        latestScheduleRead.current += 1;
        setReadyForAlerts(false);
        setAppointments([]);
        setLoadingData(false);
        pushToast('error', 'Gagal Memuat Jadwal', err.message);
      });
      return () => {
        active = false;
        latestScheduleRead.current += 1;
        stop?.();
      };
    }
    refreshAppointments(user);
    const stop = scheduleService.subscribeLocalChanges(() => refreshAppointments(user));
    return () => {
      latestScheduleRead.current += 1;
      stop?.();
    };
  }, [user, refreshAppointments, pushToast]);

  useEffect(() => {
    setDoctors([]);
    setDoctorVersion((v) => v + 1);
    if (!isFirebase || !user) return undefined;
    return scheduleService.watchFirebaseDoctors(user, (items) => {
      setDoctors(items);
      setDoctorVersion((v) => v + 1);
    }, (err) => pushToast('error', 'Gagal Memuat Dokter', err.message));
  }, [user, pushToast]);

  const loadAppointmentFormData = useCallback(() => scheduleService.loadAppointmentFormData(user), [user]);

  const handleLogin = async (credentials) => {
    const loggedInUser = await scheduleService.login(credentials);
    setUser(loggedInUser);
    setActiveTab('dashboard');
    window.scrollTo(0, 0);
    pushToast('success', 'Berhasil Masuk', `Selamat datang, ${loggedInUser.name}`);
  };

  const closeAdminForm = () => setAdminModalState({ open: false, initialData: null });

  const openAdminForm = (initialData = null) => {
    setAdminModalState({ open: true, initialData });
    window.scrollTo(0, 0);
  };

  const handleNavigate = (tab) => {
    closeAdminForm();
    setActiveTab(tab);
  };

  const handleLogout = async () => {
    if (isPreview) { setActiveTab('dashboard'); return; }
    try {
      await scheduleService.logout();
    } catch (err) {
      pushToast('error', 'Gagal Keluar', err.message);
      return;
    }
    currentUserRef.current = null;
    latestScheduleRead.current += 1;
    setLoadingData(false);
    setToasts([]);
    setUser(null);
    setAppointments([]);
    setDetailAppointment(null);
    setProposalModalState({ open: false, initialData: null });
    closeAdminForm();
    setReasonPromptState({ open: false, mode: null, target: null });
    setDraftState({ appointment: null, data: null, useFallbackOnly: false });
    setHistoryQuery('');
    pushToast('info', 'Keluar Sistem', 'Anda telah keluar dari portal Dentalife.');
  };

  // Terapkan hasil write yang sudah dikonfirmasi Firestore langsung ke state.
  // Tidak melakukan reload atau getDocs ulang untuk setiap tindakan yang sukses.
  const applyCommittedAppointment = (result, actor) => {
    if (!isFirebase || !result?.committedAppointment?.id) return false;
    const currentUser = currentUserRef.current;
    if (!currentUser || !actor ||
        currentUser.id !== actor.id || currentUser.role !== actor.role ||
        currentUser.uid !== actor.uid) return true;

    const saved = result.committedAppointment;
    const changes = result.committedFields;
    latestScheduleRead.current += 1;
    setAppointments((current) => {
      const index = current.findIndex((item) => item.id === saved.id);
      // Jangan tampilkan janji dokter lain apabila janji berpindah dokter.
      if (actor.role === 'doctor' && saved.doctorId !== actor.id) {
        return index < 0 ? current : current.filter((item) => item.id !== saved.id);
      }
      if (index < 0) return [saved, ...current];
      return current.map((item, i) => i === index ? { ...item, ...changes } : item);
    });
    setLoadingData(false);
    return true;
  };

  const syncAfterWrite = (result, actor) => {
    if (applyCommittedAppointment(result, actor)) return;
    // Kompatibilitas untuk non-Firebase atau service lama yang belum di-replace.
    return refreshAppointments(actor);
  };

  // Aksi Dokter: kirim atau perbaiki pengajuan
  const handleDoctorProposalSubmit = async (payload, editId) => {
    const result = editId
      ? await scheduleService.updateDoctorProposal(editId, payload, user)
      : await scheduleService.submitDoctorProposal(payload, user);
    const sync = syncAfterWrite(result, user);
    if (editId) {
      pushToast('success', 'Pengajuan Diperbarui', 'Perubahan pengajuan telah dikirim ulang ke Admin FO.');
    } else {
      pushToast('success', 'Pengajuan Terkirim', 'Pengajuan janji masuk antrean persetujuan Admin FO.');
    }
    if (!isFirebase) await sync;
  };

  // Aksi Admin: tambah atau ubah janji
  const handleAdminAppointmentSubmit = async (payload, editId) => {
    if (isPreview) throw new Error('Database belum terhubung. Penyimpanan dinonaktifkan.');
    const result = editId
      ? await scheduleService.updateAppointmentByAdmin(editId, payload, user)
      : await scheduleService.createByAdmin(payload, user);
    const sync = syncAfterWrite(result, user);
    if (editId) {
      pushToast('success', 'Janji Diperbarui', 'Perubahan jadwal langsung tersinkron ke dokter.');
    } else {
      pushToast('success', 'Janji Tersimpan', 'Janji baru tersimpan dengan status Terkonfirmasi.');
    }
    if (!isFirebase) await sync;
  };

  // Aksi Admin: setujui pengajuan dokter
  const handleApproveProposal = async (id) => {
    try {
      const result = await scheduleService.approveProposal(id, user);
      const sync = syncAfterWrite(result, user);
      pushToast('success', 'Pengajuan Disetujui', 'Jadwal berubah menjadi Terkonfirmasi dan muncul di jadwal dokter.');
      if (!isFirebase) await sync;
    } catch (err) {
      pushToast('error', 'Pengajuan Gagal Disetujui', err.message);
    }
  };

  // Aksi Admin: minta penyesuaian atau batalkan (wajib alasan)
  const handleConfirmReasonPrompt = async (reason) => {
    const { mode, target } = reasonPromptState;
    if (!target) return;

    let result;
    if (mode === 'revision') {
      result = await scheduleService.requestRevision(target.id, reason, user);
    } else if (mode === 'cancel') {
      result = await scheduleService.cancelAppointment(target.id, reason, user);
    } else {
      return;
    }
    const sync = syncAfterWrite(result, user);
    if (mode === 'revision') {
      pushToast('warning', 'Dikembalikan untuk Penyesuaian', `Catatan dikirim ke dokter terkait pasien ${target.patientName}.`);
    } else if (mode === 'cancel') {
      pushToast('success', 'Janji Dibatalkan', `Slot ${target.startTime}–${target.endTime} kembali tersedia.`);
    }
    setDetailAppointment(null);
    if (!isFirebase) await sync;
  };

  const handleOpenDraftWA = async (appointment, useFallbackOnly = false) => {
    if (!appointment) return;
    try {
      const data = await scheduleService.generateConfirmationDraft(appointment, { useFallbackOnly });
      setDetailAppointment(null);
      setDraftState({ appointment, data, useFallbackOnly });
    } catch {
      const data = await scheduleService.generateConfirmationDraft(appointment, { useFallbackOnly: true });
      setDetailAppointment(null);
      setDraftState({ appointment, data, useFallbackOnly: true });
      pushToast('warning', 'Layanan AI Tidak Tersedia', 'Draf dibuat dari template. Periksa pesan sebelum menyalinnya.');
    }
  };

  const handleQuickAdd = (slotPreset) => {
    if (user?.role === 'admin') {
      openAdminForm(slotPreset);
    } else {
      setProposalModalState({ open: true, initialData: slotPreset });
    }
  };

  if (checkingSession) {
    return <main className="page-content" role="status">Memeriksa sesi Firebase…</main>;
  }

  if (!user) {
    return (
      <>
        <LoginPage onLogin={handleLogin} emailOnly={isFirebase} />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </>
    );
  }

  const pendingBadgeCount =
    user.role === 'admin' ? appointments.filter((a) => a.status === 'pending').length : 0;
  const revisionBadgeCount =
    user.role === 'doctor'
      ? appointments.filter((a) => a.doctorId === user.id && a.status === 'needs_revision').length
      : 0;

  return (
    <>
      <AppLayout
        user={user}
        activeTab={adminModalState.open ? 'schedule' : activeTab}
        onSelectTab={handleNavigate}
        key={`${user.role}:${user.id}`}
        appointments={appointments}
        doctors={DOCTORS}
        readyForAlerts={readyForAlerts}
        onSearchResult={setDetailAppointment}
        onLogout={isPreview ? undefined : handleLogout}
        onPrimaryAction={() =>
          user.role === 'admin'
            ? openAdminForm()
            : setProposalModalState({ open: true, initialData: null })
        }
        pendingBadgeCount={pendingBadgeCount}
        revisionBadgeCount={revisionBadgeCount}
      >
        {isPreview && <div className="alert-box info" style={{ marginBottom: 16 }}><Info size={16} />Mode pratinjau — database belum terhubung. Data masih kosong dan penyimpanan dinonaktifkan.</div>}
        {loadingData && (
          <div className="alert-box info" style={{ marginBottom: 16 }}>
            <Info size={16} />
            <span>Memuat data jadwal praktik...</span>
          </div>
        )}

        {user.role === 'doctor' && activeTab === 'dashboard' && (
          <DoctorDashboard
            doctor={user}
            appointments={appointments}
            onNavigate={setActiveTab}
            onOpenProposalModal={(data) => setProposalModalState({ open: true, initialData: data })}
            onSelectAppointment={setDetailAppointment}
          />
        )}

        {user.role === 'doctor' && activeTab === 'schedule' && (
          <ScheduleView
            currentUser={user}
            appointments={appointments}
            onSelectAppointment={setDetailAppointment}
            onQuickAdd={handleQuickAdd}
          />
        )}

        {user.role === 'doctor' && activeTab === 'proposals' && (
          <DoctorProposalsPage
            doctor={user}
            appointments={appointments}
            onOpenProposalModal={(data) => setProposalModalState({ open: true, initialData: data })}
            onSelectAppointment={setDetailAppointment}
            onGoToSchedule={() => setActiveTab('schedule')}
          />
        )}

        {user.role === 'doctor' && activeTab === 'history' && (
          <PatientHistoryPage
            currentUser={user}
            appointments={appointments.filter((item) => item.doctorId === user.id)}
            query={historyQuery}
            onQueryChange={setHistoryQuery}
            onSelectAppointment={(item) => {
              if (item.doctorId === user.id) setDetailAppointment(item);
            }}
          />
        )}

        {user.role === 'admin' && (
          <div hidden={adminModalState.open}>
            {activeTab === 'dashboard' && (
              <AdminDashboard
                appointments={appointments}
                onNavigate={setActiveTab}
                currentUser={user}
                onQuickAdd={handleQuickAdd}
                onSelectAppointment={setDetailAppointment}
                onApproveProposal={handleApproveProposal}
                onRequestRevision={(target) =>
                  setReasonPromptState({ open: true, mode: 'revision', target })
                }
                onOpenDraftWA={(appt) => handleOpenDraftWA(appt, false)}
              />
            )}

            {activeTab === 'schedule' && (
              <ScheduleView
                currentUser={user}
                appointments={appointments}
                onSelectAppointment={setDetailAppointment}
                onQuickAdd={handleQuickAdd}
                onApproveProposal={handleApproveProposal}
                onRequestRevision={(target) => setReasonPromptState({ open: true, mode: 'revision', target })}
                onOpenDraftWA={handleOpenDraftWA}
              />
            )}

            {activeTab === 'approvals' && (
              <AdminApprovalsPage
                appointments={appointments}
                onApproveProposal={handleApproveProposal}
                onRequestRevision={(target) =>
                  setReasonPromptState({ open: true, mode: 'revision', target })
                }
                onSelectAppointment={setDetailAppointment}
              />
            )}

            {activeTab === 'analytics' && (
              <ClinicAnalyticsPage appointments={appointments} />
            )}
            {activeTab === 'history' && (
              <PatientHistoryPage currentUser={user} appointments={appointments} query={historyQuery} onQueryChange={setHistoryQuery}
                onSelectAppointment={setDetailAppointment} />
            )}
          </div>
        )}

        {user.role === 'admin' && adminModalState.open && (
          <AdminAppointmentForm key={adminModalState.initialData?.id || 'new'}
            appointments={appointments} initialData={adminModalState.initialData} onClose={closeAdminForm}
            onSubmit={handleAdminAppointmentSubmit} onParseWhatsApp={(text) => scheduleService.parseWhatsAppMessage(text)}
            loadFormData={loadAppointmentFormData} readOnly={!isFirebase} />
        )}
      </AppLayout>

      {/* Modals */}
      <AppointmentDetailModal
        appointment={reasonPromptState.open ? null :
          appointments.find((item) => item.id === detailAppointment?.id &&
            (user.role === 'admin' || item.doctorId === user.id)) || null}
        currentUser={user}
        onClose={() => setDetailAppointment(null)}
        savingOutcome={savingOutcome}
        onFinish={isFirebase ? async (item, status) => {
          const label = status === 'completed' ? 'Selesai' : 'Tidak Hadir';
          if (savingOutcome || !window.confirm(`Tandai janji ${item.patientName} pukul ${item.startTime} sebagai ${label}? Status ini bersifat final.`)) return;
          setSavingOutcome(true);
          try {
            const result = await scheduleService.finishAppointment(item, status, user);
            await syncAfterWrite(result, user);
            setDetailAppointment(current => current?.id === item.id ? null : current);
            pushToast('success', 'Status tersimpan', label);
          } catch (err) {
            pushToast('error', 'Gagal menyimpan status', err.message);
          } finally {
            setSavingOutcome(false);
          }
        } : undefined}
        onEditByAdmin={(appt) => {
          setDetailAppointment(null);
          openAdminForm(appt);
        }}
        onCancelByAdmin={(appt) => {
          setReasonPromptState({ open: true, mode: 'cancel', target: appt });
        }}
        onOpenDraftWA={(appt) => handleOpenDraftWA(appt, false)}
        onFixProposal={(appt) => {
          setDetailAppointment(null);
          setProposalModalState({ open: true, initialData: appt });
        }}
      />

      {user.role === 'doctor' && (
        <ProposalFormModal
          isOpen={proposalModalState.open}
          doctor={user}
          appointments={appointments}
          initialData={proposalModalState.initialData}
          onClose={() => setProposalModalState({ open: false, initialData: null })}
          onSubmit={handleDoctorProposalSubmit}
          loadFormData={loadAppointmentFormData}
          readOnly={!isFirebase}
        />
      )}

      <ReasonPromptModal
        appointments={appointments}
        target={reasonPromptState.target}
        isRevision={reasonPromptState.mode === 'revision'}
        isOpen={reasonPromptState.open}
        title={
          reasonPromptState.mode === 'revision'
            ? `Minta Penyesuaian — ${reasonPromptState.target?.patientName || ''}`
            : `Batalkan Janji — ${reasonPromptState.target?.patientName || ''}`
        }
        subtitle={
          reasonPromptState.mode === 'revision'
            ? 'Pilih waktu pengganti dan tulis alasan penyesuaian untuk dokter.'
            : 'Pembatalan akan mengosongkan kembali slot praktik dan menampilkan alasan kepada dokter.'
        }
        placeholder={
          reasonPromptState.mode === 'revision'
            ? 'Contoh: Jam 10.00 sudah terisi pasien lain. Mohon geser ke slot 15:30.'
            : 'Contoh: Pasien demam, reschedule ke pekan depan.'
        }
        confirmLabel={reasonPromptState.mode === 'revision' ? 'Kirim Catatan Penyesuaian' : 'Konfirmasi Batalkan Janji'}
        onClose={() => setReasonPromptState({ open: false, mode: null, target: null })}
        onConfirm={handleConfirmReasonPrompt}
      />

      <WhatsAppDraftModal
        appointment={draftState.appointment}
        draftData={draftState.data}
        onToggleFallback={scheduleService.isRemoteMode()
          ? () => handleOpenDraftWA(draftState.appointment, !draftState.useFallbackOnly)
          : null}
        usesTemplate={draftState.useFallbackOnly}
        onClose={() => setDraftState({ appointment: null, data: null, useFallbackOnly: false })}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />
    </>
  );
}

function ToastContainer({ toasts, onDismiss }) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          {t.type === 'error' ? (
            <AlertCircle size={18} color="#de7680" style={{ flexShrink: 0, marginTop: 1 }} />
          ) : t.type === 'warning' ? (
            <AlertCircle size={18} color="#ffcb2f" style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <CheckCircle2 size={18} color="#577256" style={{ flexShrink: 0, marginTop: 1 }} />
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{t.title}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{t.message}</div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#7d887d', padding: 2 }}
            aria-label="Tutup notifikasi"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
