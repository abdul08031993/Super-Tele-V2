import { useState, useEffect } from 'react';
import axios from 'axios';
import { Users, Send, Search, MessageCircle, Zap, TrendingUp } from 'lucide-react';

const API = 'http://localhost:5000/api';

export default function Dashboard() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    axios.get(`${API}/stats`).then(r => setStats(r.data)).catch(() => setStats({ totalAccounts: 0, connectedAccounts: 0, totalBlasts: 0, totalMessagesSent: 0, totalScrapes: 0, totalMembersScraped: 0 }));
  }, []);

  if (!stats) return <div className="empty-state" style={{ height: '60vh' }}><Zap size={48} className="animate-pulse" /><h3>Loading...</h3></div>;

  return (
    <div>
      <div className="page-header"><h2>Dashboard</h2><p>Overview aktivitas SuperTele</p></div>
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-icon blue"><Users size={22} /></div><div className="stat-value">{stats.totalAccounts}</div><div className="stat-label">Total Akun</div></div>
        <div className="stat-card"><div className="stat-icon green"><Zap size={22} /></div><div className="stat-value">{stats.connectedAccounts}</div><div className="stat-label">Akun Terhubung</div></div>
        <div className="stat-card"><div className="stat-icon orange"><Send size={22} /></div><div className="stat-value">{stats.totalMessagesSent}</div><div className="stat-label">Pesan Terkirim</div></div>
        <div className="stat-card"><div className="stat-icon blue"><TrendingUp size={22} /></div><div className="stat-value">{stats.totalBlasts}</div><div className="stat-label">Total Blast</div></div>
        <div className="stat-card"><div className="stat-icon green"><Search size={22} /></div><div className="stat-value">{stats.totalScrapes}</div><div className="stat-label">Total Scrape</div></div>
        <div className="stat-card"><div className="stat-icon orange"><MessageCircle size={22} /></div><div className="stat-value">{stats.totalMembersScraped}</div><div className="stat-label">Members Scraped</div></div>
      </div>
      <div className="card">
        <div className="card-header"><h3>🚀 Quick Start</h3></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div style={{ padding: 20, background: 'var(--bg-surface)', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}><h4 style={{ marginBottom: 8, color: 'var(--accent)' }}>1. Tambah Akun</h4><p className="text-sm text-muted">Login dengan nomor Telegram di halaman Accounts.</p></div>
          <div style={{ padding: 20, background: 'var(--bg-surface)', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}><h4 style={{ marginBottom: 8, color: 'var(--accent)' }}>2. Scrape Members</h4><p className="text-sm text-muted">Kumpulkan daftar target dari grup Telegram.</p></div>
          <div style={{ padding: 20, background: 'var(--bg-surface)', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}><h4 style={{ marginBottom: 8, color: 'var(--accent)' }}>3. Blast!</h4><p className="text-sm text-muted">Kirim pesan massal ke semua target.</p></div>
        </div>
      </div>
    </div>
  );
}
