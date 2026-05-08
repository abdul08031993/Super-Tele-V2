import { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, Download, Users, Database } from 'lucide-react';

const API = 'http://localhost:5000/api';

export default function Scraper() {
  const [accounts, setAccounts] = useState([]);
  const [selAcc, setSelAcc] = useState('');
  const [group, setGroup] = useState('');
  const [limit, setLimit] = useState(200);
  const [scraping, setScraping] = useState(false);
  const [results, setResults] = useState([]);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => { axios.get(`${API}/accounts`).then(r => setAccounts(r.data.filter(a => a.connected))).catch(() => {}); axios.get(`${API}/scrape-history`).then(r => setHistory(r.data)).catch(() => {}); }, []);

  async function handleScrape(e) {
    e.preventDefault(); setScraping(true); setError(''); setResults([]);
    try { const r = await axios.post(`${API}/accounts/${selAcc}/scrape`, { groupUsername: group, limit }); setResults(r.data.members); axios.get(`${API}/scrape-history`).then(r => setHistory(r.data)); }
    catch (err) { setError(err.response?.data?.error || err.message); }
    setScraping(false);
  }

  return (
    <div>
      <div className="page-header"><h2>Scraper</h2><p>Kumpulkan data member dari grup Telegram</p></div>
      <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: 24 }}>
        <div>
          <div className="card mb-24">
            <div className="card-header"><h3><Search size={18} style={{ display: 'inline', marginRight: 8 }} />Scrape Grup</h3></div>
            <form onSubmit={handleScrape}>
              <div className="form-group"><label>Akun</label><select className="form-select" value={selAcc} onChange={e => setSelAcc(e.target.value)} required><option value="">-- Pilih --</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
              <div className="form-group"><label>Username Grup</label><input className="form-input" placeholder="@groupname" value={group} onChange={e => setGroup(e.target.value)} required /></div>
              <div className="form-group"><label>Limit</label><input className="form-input" type="number" min="10" max="10000" value={limit} onChange={e => setLimit(+e.target.value)} /></div>
              <button className="btn btn-primary btn-block" type="submit" disabled={scraping}>{scraping ? '⏳ Scraping...' : <><Search size={16} /> Mulai Scrape</>}</button>
            </form>
            {error && <div style={{ padding: 10, background: 'var(--danger-bg)', borderRadius: 'var(--radius)', marginTop: 12, color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
          </div>
          <div className="card">
            <div className="card-header"><h3><Database size={18} style={{ display: 'inline', marginRight: 8 }} />Riwayat</h3></div>
            {history.length === 0 ? <p className="text-sm text-muted">Belum ada</p> : <div style={{ maxHeight: 300, overflowY: 'auto' }}>{history.map((h, i) => <div key={i} style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => axios.get(`${API}/scrape-data/${h.id}`).then(r => setResults(r.data))}><div className="flex items-center justify-between"><span className="text-sm" style={{ fontWeight: 600 }}>{h.group}</span><span className="badge badge-info">{h.memberCount}</span></div><p className="text-sm text-muted">{new Date(h.date).toLocaleString()}</p></div>)}</div>}
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3><Users size={18} style={{ display: 'inline', marginRight: 8 }} />Hasil ({results.length})</h3>{results.length > 0 && history[0] && <a href={`${API}/scrape-export/${history[0].id}`} className="btn btn-ghost btn-sm" download><Download size={14} /> CSV</a>}</div>
          {results.length === 0 ? <div className="empty-state" style={{ height: '40vh' }}><Users size={48} /><h3>Belum Ada Data</h3><p>Mulai scrape atau klik riwayat.</p></div> : (
            <div className="table-container" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <table className="table"><thead><tr><th>ID</th><th>Username</th><th>Nama</th><th>Bot</th></tr></thead><tbody>{results.map((m, i) => <tr key={i}><td style={{ fontFamily: 'monospace', fontSize: 12 }}>{m.id}</td><td>{m.username ? `@${m.username}` : '-'}</td><td>{`${m.firstName} ${m.lastName}`.trim() || '-'}</td><td>{m.isBot ? <span className="badge badge-warning">Bot</span> : '-'}</td></tr>)}</tbody></table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
