const authEndpoint = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts';
const firestoreEndpoint = 'http://127.0.0.1:8181/v1/projects/demo-dentalife/databases/(default)/documents';
const password = 'DentalifeDemo!2026';
const doctors = [1, 2, 3, 4, 5].map((number) => ({
  email: `dokter${number}@dentalife.test`,
  role: 'doctor',
  doctorId: `dok-${number}`,
}));

async function authRequest(operation, email) {
  const response = await fetch(`${authEndpoint}:${operation}?key=demo-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  return response.json();
}

// Hanya untuk pengujian emulator secara manual; tidak dijalankan saat npm run dev.
for (const { email, ...profile } of [
  { email: 'admin@dentalife.test', role: 'admin', name: 'Admin FO Demo', initials: 'FO' },
  ...doctors,
]) {
  let account = await authRequest('signUp', email);
  if (account.error?.message === 'EMAIL_EXISTS') {
    account = await authRequest('signInWithPassword', email);
  }
  if (!account.localId) throw new Error(account.error?.message || 'Akun emulator gagal dibuat.');

  const fields = Object.fromEntries(
    Object.entries(profile).map(([key, value]) => [key, { stringValue: value }])
  );
  const response = await fetch(`${firestoreEndpoint}/staff/${account.localId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields }),
  });
  if (!response.ok) throw new Error(await response.text());
  if (profile.role === 'doctor') {
    const response = await fetch(`${firestoreEndpoint}/doctors/${profile.doctorId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({fields: {
        name: {stringValue: `Dokter Uji ${profile.doctorId}`},
        roomShort: {stringValue: 'Ruang Uji'},
      }}),
    });
    if (!response.ok) throw new Error(await response.text());
  }
  console.log(`${email} · ${profile.role}`);
}
console.log(`Kata sandi akun emulator: ${password}`);
