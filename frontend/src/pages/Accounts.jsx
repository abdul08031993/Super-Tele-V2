import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { UserPlus, Trash2, Wifi, WifiOff, X, Shield, Smartphone, QrCode, Key } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';

const API = 'http://localhost:5000/api';

export default function Accounts() {
  const [accounts, setAccounts] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [method, setMethod] = useState('phone'); // phone | qr
  const [step, setStep] = useState('credentials'); // credentials | phone | otp | 2fa | qr-wait | qr-2fa
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [hasCredentials, setHasCredentials] = useState(false);
  const [pendingId, setPendingId] = useState('');
  const [qrUri, setQrUri] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const wsRef = useRef(null);

  useEffect(() => { 
    fetchAccounts(); 
    checkCredentials();
    connectWS();
    return () => wsRef.current?.close();
  }, []);

  function connectWS() {
    const ws = new WebSocket('ws://localhost:5000');
    ws.onmessage = (e) => { 
      const d = JSON.parse(e.data);
      if (d.type === 'qr_update') {
        setQrUri(d.data.uri);
      } else if (d.type === 'qr_requires_2fa') {
        setStep('qr-2fa');
      } else if (d.type === 'qr_success') {
        setShowModal(false);
        fetchAccounts();
      } else if (d.type === 'qr_error') {
        setError(d.data.error || 'Terjadi kesalahan pada QR Code');
      }
    };
    ws.onclose = () => setTimeout(connectWS, 3000); 
    wsRef.current = ws;
  }

  async function fetchAccounts() { 
    try { const r = await axios.get(`${API}/accounts`); setAccounts(r.data); } catch {} 
  }

  async function checkCredentials() {
    try { 
      const r = await axios.get(`${API}/settings/credentials`); 
      if (r.data && r.data.apiId) {
        setHasCredentials(true);
      }
    } catch {}
  }

  async function saveCredentials(e) {
    e.preventDefault(); setLoading(true); setError('');
    try {
      await axios.post(`${API}/settings/credentials`, { apiId, apiHash });
      setHasCredentials(true);
      setStep('phone');
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal menyimpan kredensial');
    }
    setLoading(false);
  }

  async function handleSendCode(e) {
    e.preventDefault(); setLoading(true); setError('');
    try { const r = await axios.post(`${API}/auth/send-code`, { phone }); setPendingId(r.data.accountId); setStep('otp'); }
    catch (err) { setError(err.response?.data?.error || 'Gagal mengirim kode'); }
    setLoading(false);
  }

  async function handleSignIn(e) {
    e.preventDefault(); setLoading(true); setError('');
    try {
      const r = await axios.post(`${API}/auth/sign-in`, { accountId: pendingId, code, password: password || undefined });
      if (r.data.requires2FA) { setStep('2fa'); }
      else if (r.data.success) { setShowModal(false); setStep('phone'); setPhone(''); setCode(''); setPassword(''); setPendingId(''); fetchAccounts(); }
    } catch (err) { setError(err.response?.data?.error || 'Gagal login'); }
    setLoading(false);
  }
  
  async function startQrLogin() {
    setLoading(true); setError(''); setQrUri('');
    try {
      const r = await axios.post(`${API}/auth/qr-start`);
      setPendingId(r.data.accountId);
      setStep('qr-wait');
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal generate QR Code');
    }
    setLoading(false);
  }

  async function handleQrSignIn(e) {
    e.preventDefault(); setLoading(true); setError('');
    try {
      await axios.post(`${API}/auth/qr-sign-in`, { accountId: pendingId, password });
      setShowModal(false);
      fetchAccounts();
    } catch (err) { setError(err.response?.data?.error || 'Gagal login'); }
    setLoading(false);
  }

  async function handleDelete(id) { if (!confirm('Hapus akun?')) return; try { await axios.delete(`${API}/accounts/${id}`); fetchAccounts(); } catch {} }

  function openModal() {
    setStep(hasCredentials ? 'phone' : 'credentials'); 
    setMethod('phone'); setPhone(''); setCode(''); setPassword(''); setError(''); setQrUri(''); 
    setShowModal(true);
  }

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center justify-between">
          <div><h2>Accounts</h2><p>Kelola akun Telegram yang terhubung</p></div>
          <button className="btn btn-primary" onClick={openModal}><UserPlus size={18} /> Tambah Akun</button>
        </div>
      </div>
      {accounts.length === 0 ? (
        <div className="empty-state" style={{ height: '50vh' }}><UserPlus size={64} /><h3>Belum Ada Akun</h3><p>Klik "Tambah Akun" untuk memulai.</p></div>
      ) : accounts.map(a => (
        <div key={a.id} className="account-card">
          <div className="account-info">
            <div className="account-avatar">{(a.name?.[0] || '?').toUpperCase()}</div>
            <div className="account-details"><h4>{a.name}</h4><p>{a.phone} {a.username && `· @${a.username}`}</p></div>
          </div>
          <div className="account-actions">
            <span className={`badge ${a.connected ? 'badge-success' : 'badge-danger'}`}>{a.connected ? <><Wifi size={12} /> Online</> : <><WifiOff size={12} /> Offline</>}</span>
            <button className="btn btn-danger btn-sm" onClick={() => handleDelete(a.id)}><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-24">
              <h3 style={{ margin: 0 }}>
                {step === 'credentials' && '🔑 API Credentials'}
                {step === 'phone' && '📱 Tambah Akun'}
                {step === 'otp' && '🔐 Kode OTP'}
                {(step === '2fa' || step === 'qr-2fa') && '🛡️ Password 2FA'}
                {step === 'qr-wait' && '📷 Scan QR Code'}
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            {error && <div style={{ padding: '12px', background: 'var(--danger-bg)', border: '1px solid var(--danger)', borderRadius: 'var(--radius)', marginBottom: 16, color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
            
            {step === 'credentials' && (
              <form onSubmit={saveCredentials}>
                <p className="text-sm text-muted mb-16">Anda perlu memasukkan API ID dan API Hash dari <b>my.telegram.org</b> terlebih dahulu sebelum bisa login. Ini hanya perlu dilakukan sekali.</p>
                <div className="form-group">
                  <label>API ID</label>
                  <input className="form-input" placeholder="Misal: 1234567" value={apiId} onChange={e => setApiId(e.target.value)} required autoFocus />
                </div>
                <div className="form-group">
                  <label>API HASH</label>
                  <input className="form-input" placeholder="Misal: a1b2c3d4e5f6..." value={apiHash} onChange={e => setApiHash(e.target.value)} required />
                </div>
                <button className="btn btn-primary btn-block" type="submit" disabled={loading}>{loading ? 'Menyimpan...' : 'Simpan & Lanjutkan'}</button>
              </form>
            )}

            {step === 'phone' && (
              <>
                <div className="flex gap-12 mb-24">
                  <button className={`btn flex-1 ${method === 'phone' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setMethod('phone')}><Smartphone size={16}/> Telepon</button>
                  <button className={`btn flex-1 ${method === 'qr' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setMethod('qr')}><QrCode size={16}/> QR Code</button>
                </div>

                {method === 'phone' ? (
                  <form onSubmit={handleSendCode}>
                    <div className="form-group">
                      <label>Nomor (format internasional)</label>
                      <input className="form-input" placeholder="+628123456789" value={phone} onChange={e => setPhone(e.target.value)} required autoFocus />
                    </div>
                    <button className="btn btn-primary btn-block" type="submit" disabled={loading}>{loading ? 'Mengirim...' : 'Kirim Kode OTP'}</button>
                  </form>
                ) : (
                  <div className="text-center">
                    <p className="text-sm text-muted mb-16">Scan QR Code langsung dari aplikasi Telegram Anda di HP.</p>
                    <button className="btn btn-primary btn-block" onClick={startQrLogin} disabled={loading}>{loading ? 'Menyiapkan...' : 'Tampilkan QR Code'}</button>
                  </div>
                )}
              </>
            )}

            {step === 'otp' && <form onSubmit={handleSignIn}><div className="form-group"><label>Kode OTP dari Telegram</label><input className="form-input" placeholder="12345" value={code} onChange={e => setCode(e.target.value)} required autoFocus maxLength={6} style={{ textAlign: 'center', fontSize: 24, letterSpacing: 8 }} /></div><button className="btn btn-primary btn-block" type="submit" disabled={loading}>{loading ? 'Memverifikasi...' : 'Verifikasi'}</button></form>}
            {step === '2fa' && <form onSubmit={handleSignIn}><div className="form-group"><label><Shield size={14} style={{ display: 'inline', marginRight: 6 }} />Password 2FA</label><input className="form-input" type="password" placeholder="Password 2FA" value={password} onChange={e => setPassword(e.target.value)} required autoFocus /></div><button className="btn btn-primary btn-block" type="submit" disabled={loading}>{loading ? 'Memverifikasi...' : 'Login'}</button></form>}
            {step === 'qr-2fa' && <form onSubmit={handleQrSignIn}><div className="form-group"><label><Shield size={14} style={{ display: 'inline', marginRight: 6 }} />Password 2FA</label><input className="form-input" type="password" placeholder="Password 2FA akun ini" value={password} onChange={e => setPassword(e.target.value)} required autoFocus /></div><button className="btn btn-primary btn-block" type="submit" disabled={loading}>{loading ? 'Memverifikasi...' : 'Login'}</button></form>}
            
            {step === 'qr-wait' && (
              <div className="text-center">
                {qrUri ? (
                  <div style={{ background: 'white', padding: '16px', borderRadius: '12px', display: 'inline-block', marginBottom: '16px' }}>
                    <QRCodeCanvas value={qrUri} size={200} />
                  </div>
                ) : (
                  <div style={{ height: 232, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span className="animate-pulse">Loading QR...</span>
                  </div>
                )}
                <p className="text-sm">Buka Telegram di HP Anda:<br/><b>Settings &gt; Devices &gt; Link Desktop Device</b></p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
