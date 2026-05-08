import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { UserPlus, Clock, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

const API = 'http://localhost:5000/api';

export default function Inviter() {
  const [accounts, setAccounts] = useState([]);
  const [selAcc, setSelAcc] = useState('');
  const [group, setGroup] = useState('');
  const [userIds, setUserIds] = useState('');
  const [minD, setMinD] = useState(5);
  const [maxD, setMaxD] = useState(15);
  const [inviting, setInviting] = useState(false);
  const [logs, setLogs] = useState([]);
  const [prog, setProg] = useState({ c: 0, t: 0 });
  const logRef = useRef(null);
  const wsRef = useRef(null);

  useEffect(() => { axios.get(`${API}/accounts`).then(r => setAccounts(r.data.filter(a => a.connected))).catch(() => {}); connectWS(); return () => wsRef.current?.close(); }, []);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [logs]);

  function connectWS() {
    const ws = new WebSocket('ws://localhost:5000');
    ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.type === 'invite_progress') { const p = d.data; setProg({ c: p.index, t: p.total }); const tm = new Date().toLocaleTimeString(); setLogs(prev => [...prev, { text: p.status === 'invited' ? `[${tm}] ✅ ${p.userId}` : `[${tm}] ❌ ${p.userId}: ${p.error}`, type: p.status === 'invited' ? 'success' : 'error' }]); } };
    ws.onclose = () => setTimeout(connectWS, 3000); wsRef.current = ws;
  }

  async function handleInvite(e) {
    e.preventDefault(); setInviting(true);
    setLogs([{ text: `[${new Date().toLocaleTimeString()}] 🚀 Memulai invite...`, type: 'info' }]);
    setProg({ c: 0, t: userIds.split('\n').filter(u => u.trim()).length });
    try {
      const r = await axios.post(`${API}/accounts/${selAcc}/invite`, { groupUsername: group, userIds, minDelay: minD*1000, maxDelay: maxD*1000 });
      const s = r.data.results.filter(x => x.status === 'invited').length, f = r.data.results.filter(x => x.status === 'failed').length;
      setLogs(prev => [...prev, { text: `[${new Date().toLocaleTimeString()}] 🏁 Selesai! ✅${s} ❌${f}`, type: 'info' }]);
    } catch (err) { setLogs(prev => [...prev, { text: `❌ ${err.response?.data?.error || err.message}`, type: 'error' }]); }
    setInviting(false);
  }

  const pct = prog.t > 0 ? Math.round((prog.c / prog.t) * 100) : 0;

  return (
    <div>
      <div className="page-header"><h2>Auto Invite</h2><p>Undang user ke grup secara otomatis</p></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <div className="card">
          <div className="card-header"><h3><UserPlus size={18} style={{ display: 'inline', marginRight: 8 }} />Pengaturan</h3></div>
          <form onSubmit={handleInvite}>
            <div className="form-group"><label>Akun</label><select className="form-select" value={selAcc} onChange={e => setSelAcc(e.target.value)} required><option value="">-- Pilih --</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="form-group"><label>Grup Tujuan</label><input className="form-input" placeholder="@groupname" value={group} onChange={e => setGroup(e.target.value)} required /></div>
            <div className="form-group"><label>Daftar User (1/baris)</label><textarea className="form-textarea" placeholder={"@user1\n@user2"} value={userIds} onChange={e => setUserIds(e.target.value)} required rows={6} /></div>
            <div className="form-row"><div className="form-group"><label><Clock size={13} style={{ display: 'inline', marginRight: 4 }} />Min (dtk)</label><input className="form-input" type="number" min="3" max="60" value={minD} onChange={e => setMinD(+e.target.value||3)} /></div><div className="form-group"><label><Clock size={13} style={{ display: 'inline', marginRight: 4 }} />Max (dtk)</label><input className="form-input" type="number" min="5" max="120" value={maxD} onChange={e => setMaxD(+e.target.value||5)} /></div></div>
            <div style={{ padding: '10px 14px', background: 'var(--warning-bg)', borderRadius: 'var(--radius)', marginBottom: 16 }}><p className="text-sm" style={{ color: 'var(--warning)' }}><AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} />Telegram membatasi ~50 invite/hari.</p></div>
            <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={inviting || !selAcc}>{inviting ? `⏳ Inviting (${prog.c}/${prog.t})` : <><UserPlus size={18} /> Mulai Invite</>}</button>
          </form>
        </div>
        <div className="card">
          <div className="card-header"><h3>📊 Progress</h3>{prog.t > 0 && <span className="badge badge-info">{pct}%</span>}</div>
          {prog.t > 0 && <div><div className="progress-bar-container"><div className="progress-bar" style={{ width: `${pct}%` }} /></div></div>}
          <div className="log-list mt-16" ref={logRef}>{logs.length === 0 ? <p className="text-muted text-center" style={{ padding: 40 }}>Log invite akan muncul di sini...</p> : logs.map((l, i) => <div key={i} className={`log-entry ${l.type}`}>{l.text}</div>)}</div>
          {logs.length > 0 && <div className="flex items-center gap-16 mt-16"><div className="flex items-center gap-8"><CheckCircle size={14} style={{ color: 'var(--success)' }} /><span className="text-sm">{logs.filter(l => l.type === 'success').length} OK</span></div><div className="flex items-center gap-8"><XCircle size={14} style={{ color: 'var(--danger)' }} /><span className="text-sm">{logs.filter(l => l.type === 'error').length} Gagal</span></div></div>}
        </div>
      </div>
    </div>
  );
}
