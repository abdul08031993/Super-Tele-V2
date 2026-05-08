import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Send, Paperclip, Clock, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

const API = 'http://localhost:5000/api';

export default function Blast() {
  const [accounts, setAccounts] = useState([]);
  const [selAcc, setSelAcc] = useState('');
  const [targets, setTargets] = useState('');
  const [message, setMessage] = useState('');
  const [media, setMedia] = useState(null);
  const [minD, setMinD] = useState(3);
  const [maxD, setMaxD] = useState(8);
  const [blasting, setBlasting] = useState(false);
  const [logs, setLogs] = useState([]);
  const [prog, setProg] = useState({ c: 0, t: 0 });
  const logRef = useRef(null);
  const wsRef = useRef(null);

  useEffect(() => { axios.get(`${API}/accounts`).then(r => setAccounts(r.data.filter(a => a.connected))).catch(() => {}); connectWS(); return () => wsRef.current?.close(); }, []);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [logs]);

  function connectWS() {
    const ws = new WebSocket('ws://localhost:5000');
    ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.type === 'blast_progress') { const p = d.data; setProg({ c: p.index, t: p.total }); const tm = new Date().toLocaleTimeString(); setLogs(prev => [...prev, { text: p.status === 'sent' ? `[${tm}] ✅ ${p.target}` : `[${tm}] ❌ ${p.target}: ${p.error}`, type: p.status === 'sent' ? 'success' : 'error' }]); } };
    ws.onclose = () => setTimeout(connectWS, 3000);
    wsRef.current = ws;
  }

  async function handleBlast(e) {
    e.preventDefault();
    setBlasting(true);
    setLogs([{ text: `[${new Date().toLocaleTimeString()}] 🚀 Memulai blast...`, type: 'info' }]);
    setProg({ c: 0, t: targets.split('\n').filter(t => t.trim()).length });
    try {
      const fd = new FormData(); fd.append('targets', targets); fd.append('message', message); fd.append('minDelay', minD * 1000); fd.append('maxDelay', maxD * 1000); if (media) fd.append('media', media);
      const r = await axios.post(`${API}/accounts/${selAcc}/blast`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const s = r.data.results.filter(x => x.status === 'sent').length, f = r.data.results.filter(x => x.status === 'failed').length;
      setLogs(prev => [...prev, { text: `[${new Date().toLocaleTimeString()}] 🏁 Selesai! ✅${s} ❌${f}`, type: 'info' }]);
    } catch (err) { setLogs(prev => [...prev, { text: `❌ ${err.response?.data?.error || err.message}`, type: 'error' }]); }
    setBlasting(false);
  }

  const pct = prog.t > 0 ? Math.round((prog.c / prog.t) * 100) : 0;

  return (
    <div>
      <div className="page-header"><h2>Blast Message</h2><p>Kirim pesan broadcast ke banyak target</p></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <div className="card">
          <div className="card-header"><h3><Send size={18} style={{ display: 'inline', marginRight: 8 }} />Pengaturan</h3></div>
          <form onSubmit={handleBlast}>
            <div className="form-group"><label>Akun Pengirim</label><select className="form-select" value={selAcc} onChange={e => setSelAcc(e.target.value)} required><option value="">-- Pilih --</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.phone})</option>)}</select></div>
            <div className="form-group"><label>Target (1/baris)</label><textarea className="form-textarea" placeholder={"@username1\n+628xxx"} value={targets} onChange={e => setTargets(e.target.value)} required rows={5} /></div>
            <div className="form-group"><label>Pesan</label><textarea className="form-textarea" placeholder="Pesan broadcast..." value={message} onChange={e => setMessage(e.target.value)} required rows={3} /></div>
            <div className="form-group"><label><Paperclip size={13} style={{ display: 'inline', marginRight: 4 }} />Media (Opsional)</label><div className="file-upload" onClick={() => document.getElementById('bf').click()}><input id="bf" type="file" accept="image/*,video/*,.pdf,.doc" onChange={e => setMedia(e.target.files[0])} />{media ? <p className="file-name">{media.name}</p> : <p>Klik untuk upload</p>}</div></div>
            <div className="form-row"><div className="form-group"><label><Clock size={13} style={{ display: 'inline', marginRight: 4 }} />Min (dtk)</label><input className="form-input" type="number" min="1" max="60" value={minD} onChange={e => setMinD(+e.target.value||1)} /></div><div className="form-group"><label><Clock size={13} style={{ display: 'inline', marginRight: 4 }} />Max (dtk)</label><input className="form-input" type="number" min="1" max="120" value={maxD} onChange={e => setMaxD(+e.target.value||1)} /></div></div>
            <div style={{ padding: '10px 14px', background: 'var(--warning-bg)', borderRadius: 'var(--radius)', marginBottom: 16 }}><p className="text-sm" style={{ color: 'var(--warning)' }}><AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} />Gunakan delay minimal 3 detik.</p></div>
            <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={blasting || !selAcc}>{blasting ? `⏳ Mengirim (${prog.c}/${prog.t})` : <><Send size={18} /> Mulai Blast</>}</button>
          </form>
        </div>
        <div className="card">
          <div className="card-header"><h3>📊 Progress</h3>{prog.t > 0 && <span className="badge badge-info">{pct}%</span>}</div>
          {prog.t > 0 && <div><div className="flex items-center justify-between mb-8"><span className="text-sm text-muted">{prog.c}/{prog.t}</span></div><div className="progress-bar-container"><div className="progress-bar" style={{ width: `${pct}%` }} /></div></div>}
          <div className="log-list mt-16" ref={logRef}>{logs.length === 0 ? <p className="text-muted text-center" style={{ padding: 40 }}>Log akan muncul di sini...</p> : logs.map((l, i) => <div key={i} className={`log-entry ${l.type}`}>{l.text}</div>)}</div>
          {logs.length > 0 && <div className="flex items-center gap-16 mt-16"><div className="flex items-center gap-8"><CheckCircle size={14} style={{ color: 'var(--success)' }} /><span className="text-sm">{logs.filter(l => l.type === 'success').length} Terkirim</span></div><div className="flex items-center gap-8"><XCircle size={14} style={{ color: 'var(--danger)' }} /><span className="text-sm">{logs.filter(l => l.type === 'error').length} Gagal</span></div></div>}
        </div>
      </div>
    </div>
  );
}
