import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, terminate, updateDoc } from 'firebase/firestore';
import { createFirebaseSchedule } from '../src/services/firebaseSchedule.js';

const config = { projectId: 'demo-dentalife', apiKey: 'demo-key' };
const sessions = [];
const runId = Date.now();

async function session(name, role, id) {
  const app = initializeApp(config, name);
  const auth = getAuth(app);
  const db = getFirestore(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8181);
  sessions.push({ app, db });
  const { user } = await signInWithEmailAndPassword(auth, `${name}@dentalife.test`, 'DentalifeDemo!2026');
  return { service: createFirebaseSchedule({ auth, db }), actor: { name, role, id: id || user.uid }, db, uid: user.uid };
}

try {
  const admin = await session('admin', 'admin');
  const doctor = await session('dokter1', 'doctor', 'dok-1');
  const other = await session('dokter2', 'doctor', 'dok-2');
  const date = new Date(Date.now() + (10 + Math.floor(Math.random() * 650)) * 86400000).toISOString().slice(0, 10);
  const base = {
    doctorId: 'dok-1', date, patientName: `Pasien Uji ${runId}`, purpose: 'Pemeriksaan',
    startTime: '09:00', endTime: '09:45',
  };

  const results = await Promise.allSettled([
    admin.service.write('create', admin.actor, base),
    admin.service.write('create', admin.actor, { ...base, startTime: '09:15', endTime: '10:00' }),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1, JSON.stringify(results));
  assert.match(results.find((result) => result.status === 'rejected').reason.message, /Jadwal bentrok/);
  const confirmed = results.find((result) => result.status === 'fulfilled').value;
  assert.equal((await doctor.service.listAppointments(doctor.actor)).some(({ id }) => id === confirmed.id), true);
  assert.equal((await other.service.listAppointments(other.actor)).some(({ id }) => id === confirmed.id), false);
  await assert.rejects(getDoc(doc(other.db, 'appointments', confirmed.id)), { code: 'permission-denied' });
  await assert.rejects(updateDoc(doc(doctor.db, 'staff', doctor.uid), { role: 'admin' }), { code: 'permission-denied' });

  const proposalDraft = { ...base, startTime: '10:00', endTime: '10:45' };
  const pending = await doctor.service.write('submit', doctor.actor, proposalDraft);
  await assert.rejects(updateDoc(doc(doctor.db, 'appointments', pending.id), { status: 'confirmed' }), { code: 'permission-denied' });
  const revision = await admin.service.write('revise', admin.actor, { id: pending.id, reason: 'Geser sedikit.' });
  assert.equal(revision.status, 'needs_revision');
  await doctor.service.write('resubmit', doctor.actor, { ...proposalDraft, id: pending.id, startTime: '10:15' });
  const approved = await admin.service.write('approve', admin.actor, { id: pending.id });
  assert.equal(approved.status, 'confirmed');
  assert.equal(approved.createdByRole, 'doctor');

  await admin.service.write('edit', admin.actor, { ...base, id: approved.id, date, startTime: '13:00', endTime: '13:45' });
  const cancelled = await admin.service.write('cancel', admin.actor, { id: confirmed.id, reason: 'Minta jadwal ulang.' });
  assert.equal(cancelled.status, 'cancelled');
  const reopened = await admin.service.write('create', admin.actor, base);
  assert.equal(reopened.status, 'confirmed');

  console.log('Firebase Emulator lulus: hak akses, transaksi bentrok bersamaan, revisi, persetujuan, pemindahan, dan pembatalan.');
} finally {
  for (const { db, app } of sessions) {
    await terminate(db);
    await deleteApp(app);
  }
}
