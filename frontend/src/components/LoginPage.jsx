import React, { useState } from 'react';
import { AlertCircle, Contact, Eye, EyeOff, LockKeyhole, MapPin } from 'lucide-react';
import { CLINIC_INFO } from '../data/seedData';
import { ClinicLogo } from './ClinicLogo';

export function LoginPage({ onLogin, emailOnly = false }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await onLogin({ identifier, password, remember });
    } catch (err) {
      setError(err.message || 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-visual">
        <span className="clinic-tag"><MapPin size={15} /> Klinik Pusat</span>
        <div className="clinic-location">
          <ClinicLogo variant="mark" />
          <div><strong>{CLINIC_INFO.branch}</strong><span>{CLINIC_INFO.address}</span></div>
        </div>
      </div>
      <div className="login-form-side">
        <header className="login-top"><ClinicLogo subtitle="" /></header>
        <div className="login-form-box">
          <div className="login-intro">
            <ClinicLogo variant="hero" />
            <h1>Selamat Datang Kembali</h1>
            <p>Portal penjadwalan Klinik Gigi Dentalife</p>
          </div>
          <form className="login-form" onSubmit={handleSubmit}>
            {error && <div className="alert-box danger" role="alert"><AlertCircle size={17} />{error}</div>}
            <label className="form-group">
              <span className="form-label">{emailOnly ? 'Email staf' : 'ID Staf atau Surel Klinis'}</span>
              <span className="login-input">
                <Contact size={18} aria-hidden="true" />
                <input type={emailOnly ? 'email' : 'text'} className="form-control"
                  placeholder={emailOnly ? 'Masukkan email akun Firebase' : 'Masukkan ID staf atau surel'}
                  autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required />
              </span>
            </label>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">Kata Sandi</label>
              <div className="login-input">
                <LockKeyhole size={18} aria-hidden="true" />
                <input id="login-password" type={showPassword ? 'text' : 'password'} className="form-control"
                  placeholder="Masukkan kata sandi" autoComplete="current-password" value={password}
                  onChange={(event) => setPassword(event.target.value)} required />
                <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <label className="login-remember">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              Ingat saya di perangkat ini
            </label>
            <button type="submit" className="btn btn-primary login-submit" disabled={loading}>
              <LockKeyhole size={17} /> {loading ? 'Sedang Masuk…' : 'Masuk ke Sistem'}
            </button>
          </form>


        </div>
        <footer className="login-footer">© 2026 Klinik Gigi Dentalife · A26-CS287</footer>
      </div>
    </main>
  );
}
