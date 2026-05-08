import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { MessageCircle, Send } from 'lucide-react';

const API = 'http://localhost:5000/api';

export default function Monitor() {
  const [accounts, setAccounts] = useState([]);
  const [selAcc, setSelAcc] = useState('');
  const [dialogs, setDialogs] = useState([]);
  const [selChat, setSelChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [sending, setSending] = useState(false);
  const msgRef = useRef(null);
  const wsRef = useRef(null);

  useEffect(() => {
    axios.get(`${API}/accounts`).then(r => { const c = r.data.filter(a => a.connected); setAccounts(c); if (c.length > 0) setSelAcc(c[0].id); }).catch(() => {});
    connectWS(); return () => wsRef.current?.close();
  }, []);

  useEffect(() => { if (selAcc) axios.get(`${API}/accounts/${selAcc}/dialogs`).then(r => setDialogs(r.data)).catch(() => {}); }, [selAcc]);
  useEffect(() => { if (msgRef.current) msgRef.current.scrollTop = msgRef.current.scrollHeight; }, [messages]);

  function connectWS() {
    const ws = new WebSocket('ws://localhost:5000');
    ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.type === 'new_message') setMessages(prev => [...prev, { id: d.data.messageId, text: d.data.text, out: d.data.out, date: d.data.date }]); };
    ws.onclose = () => setTimeout(connectWS, 3000); wsRef.current = ws;
  }

  async function selectChat(d) {
    setSelChat(d);
    try { const r = await axios.get(`${API}/accounts/${selAcc}/messages/${d.id}`); setMessages(r.data.reverse()); } catch {}
  }

  async function handleSend(e) {
    e.preventDefault(); if (!newMsg.trim() || !selChat || sending) return;
    setSending(true);
    try { await axios.post(`${API}/accounts/${selAcc}/send`, { peerId: selChat.id, text: newMsg }); setMessages(prev => [...prev, { id: Date.now(), text: newMsg, out: true, date: Math.floor(Date.now()/1000) }]); setNewMsg(''); } catch {}
    setSending(false);
  }

  function fmtTime(ts) { if (!ts) return ''; return new Date(ts * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  const filtered = dialogs.filter(d => d.title.toLowerCase().includes(searchQ.toLowerCase()));

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center justify-between">
          <div><h2>Chat Monitor</h2><p>Pantau dan balas chat realtime</p></div>
          <select className="form-select" style={{ width: 250 }} value={selAcc} onChange={e => setSelAcc(e.target.value)}>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.phone})</option>)}
          </select>
        </div>
      </div>
      {accounts.length === 0 ? (
        <div className="empty-state" style={{ height: '50vh' }}><MessageCircle size={64} /><h3>Belum Ada Akun</h3><p>Hubungkan akun di halaman Accounts.</p></div>
      ) : (
        <div className="chat-layout">
          <div className="chat-sidebar">
            <div className="chat-sidebar-header"><input className="search-box" placeholder="Cari chat..." value={searchQ} onChange={e => setSearchQ(e.target.value)} /></div>
            <div className="chat-list">
              {filtered.map(d => (
                <div key={d.id} className={`chat-item ${selChat?.id === d.id ? 'active' : ''}`} onClick={() => selectChat(d)}>
                  <div className="chat-item-avatar">{(d.title?.[0] || '?').toUpperCase()}</div>
                  <div className="chat-item-info"><h4>{d.title}</h4><p>{d.lastMessage || '-'}</p></div>
                  <div className="chat-item-meta">
                    <div className="time">{d.lastDate ? fmtTime(d.lastDate) : ''}</div>
                    {d.unreadCount > 0 && <div className="unread">{d.unreadCount}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="chat-main">
            {!selChat ? (
              <div className="empty-state"><MessageCircle size={64} /><h3>Pilih Chat</h3><p>Klik chat di sidebar.</p></div>
            ) : (
              <>
                <div className="chat-main-header">
                  <div className="chat-item-avatar" style={{ width: 36, height: 36, fontSize: 14 }}>{(selChat.title?.[0] || '?').toUpperCase()}</div>
                  <div><h3>{selChat.title}</h3><p className="text-sm text-muted">{selChat.isGroup ? 'Grup' : selChat.isChannel ? 'Channel' : 'Pribadi'}</p></div>
                </div>
                <div className="chat-messages" ref={msgRef}>
                  {messages.map(m => (
                    <div key={m.id} className={`message-bubble ${m.out ? 'outgoing' : 'incoming'}`}>
                      {m.text || '[Media]'}
                      <div className="message-time">{fmtTime(m.date)}</div>
                    </div>
                  ))}
                </div>
                <form className="chat-input-bar" onSubmit={handleSend}>
                  <input placeholder="Ketik pesan..." value={newMsg} onChange={e => setNewMsg(e.target.value)} autoFocus />
                  <button type="submit" disabled={sending}><Send size={18} /></button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
