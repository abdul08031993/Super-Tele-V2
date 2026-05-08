const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const http = require('http');
const WebSocket = require('ws');
const multer = require('multer');
const fs = require('fs');
const db = require('./db');
const tm = require('./telegramManager');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Middleware
app.use(cors());
app.use(express.json());

// File upload config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, db.UPLOADS_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + '_' + file.originalname),
});
const upload = multer({ storage });

// ─── WebSocket ───

const wsClients = new Set();

wss.on('connection', (ws) => {
  wsClients.add(ws);
  ws.on('close', () => wsClients.delete(ws));
});

function broadcastWS(data) {
  const msg = JSON.stringify(data);
  wsClients.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  });
}

// Set callback for realtime updates (messages, QR, etc.)
tm.setWsCallback((data) => {
  broadcastWS(data);
});

// ─── Auth Routes ───

app.post('/api/auth/send-code', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'Phone number is required' });
    const result = await tm.sendCode(phone);
    res.json(result);
  } catch (err) {
    console.error('Send code error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/sign-in', async (req, res) => {
  try {
    const { accountId, code, password } = req.body;
    if (!accountId || !code) return res.status(400).json({ error: 'accountId and code are required' });
    const result = await tm.signIn(accountId, code, password);
    res.json(result);
  } catch (err) {
    console.error('Sign in error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/qr-start', async (req, res) => {
  try {
    const result = await tm.startQrLogin();
    res.json(result);
  } catch (err) {
    console.error('QR start error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/qr-sign-in', async (req, res) => {
  try {
    const { accountId, password } = req.body;
    if (!accountId || !password) return res.status(400).json({ error: 'accountId and password are required' });
    const result = await tm.signInWithQrPassword(accountId, password);
    res.json(result);
  } catch (err) {
    console.error('QR sign in error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Account Routes ───

app.get('/api/accounts', (req, res) => {
  const accounts = db.getAccounts().map(a => ({
    ...a,
    connected: tm.isConnected(a.id),
  }));
  res.json(accounts);
});

app.delete('/api/accounts/:id', async (req, res) => {
  try {
    await tm.disconnectAccount(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Dialog & Message Routes ───

app.get('/api/accounts/:id/dialogs', async (req, res) => {
  try {
    const dialogs = await tm.getDialogs(req.params.id, parseInt(req.query.limit) || 50);
    res.json(dialogs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/accounts/:id/messages/:peerId', async (req, res) => {
  try {
    const messages = await tm.getMessages(
      req.params.id,
      req.params.peerId,
      parseInt(req.query.limit) || 50
    );
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/accounts/:id/send', async (req, res) => {
  try {
    const { peerId, text } = req.body;
    const result = await tm.sendMessage(req.params.id, peerId, text);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/accounts/:id/send-file', upload.single('file'), async (req, res) => {
  try {
    const { peerId, caption } = req.body;
    const filePath = req.file.path;
    const result = await tm.sendFile(req.params.id, peerId, filePath, caption || '');
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Scraper Routes ───

app.post('/api/accounts/:id/scrape', async (req, res) => {
  try {
    const { groupUsername, limit } = req.body;
    if (!groupUsername) return res.status(400).json({ error: 'groupUsername is required' });

    const result = await tm.scrapeGroupMembers(
      req.params.id,
      groupUsername,
      parseInt(limit) || 200
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/scrape-history', (req, res) => {
  res.json(db.getScrapeHistory());
});

app.get('/api/scrape-data/:scrapeId', (req, res) => {
  const data = tm.getScrapeData(req.params.scrapeId);
  res.json(data);
});

app.get('/api/scrape-export/:scrapeId', (req, res) => {
  const data = tm.getScrapeData(req.params.scrapeId);
  if (!data.length) return res.status(404).json({ error: 'No data found' });

  // Generate CSV
  const headers = 'ID,Username,FirstName,LastName,Phone,IsBot\n';
  const rows = data.map(m =>
    `${m.id},${m.username},${m.firstName},${m.lastName},${m.phone},${m.isBot}`
  ).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=scrape_${req.params.scrapeId}.csv`);
  res.send(headers + rows);
});

// ─── Blast Routes ───

app.post('/api/accounts/:id/blast', upload.single('media'), async (req, res) => {
  try {
    const { targets, message, minDelay, maxDelay } = req.body;
    if (!targets || !message) {
      return res.status(400).json({ error: 'targets and message are required' });
    }

    const targetList = typeof targets === 'string' ? targets.split('\n').filter(t => t.trim()) : targets;
    const mediaPath = req.file ? req.file.path : null;

    const results = await tm.blastMessages(req.params.id, targetList, message, {
      minDelay: parseInt(minDelay) || 3000,
      maxDelay: parseInt(maxDelay) || 8000,
      mediaPath,
      onProgress: (progress) => broadcastWS({ type: 'blast_progress', data: progress }),
    });

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/blast-history', (req, res) => {
  res.json(db.getBlastHistory());
});

// ─── Invite Routes ───

app.post('/api/accounts/:id/invite', async (req, res) => {
  try {
    const { groupUsername, userIds, minDelay, maxDelay } = req.body;
    if (!groupUsername || !userIds) {
      return res.status(400).json({ error: 'groupUsername and userIds are required' });
    }

    const userList = typeof userIds === 'string' ? userIds.split('\n').filter(u => u.trim()) : userIds;

    const results = await tm.inviteToGroup(req.params.id, groupUsername, userList, {
      minDelay: parseInt(minDelay) || 5000,
      maxDelay: parseInt(maxDelay) || 15000,
      onProgress: (progress) => broadcastWS({ type: 'invite_progress', data: progress }),
    });

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Settings Routes ───

app.get('/api/settings/credentials', (req, res) => {
  res.json(db.getApiCredentials() || { apiId: '', apiHash: '' });
});

app.post('/api/settings/credentials', (req, res) => {
  const { apiId, apiHash } = req.body;
  if (!apiId || !apiHash) return res.status(400).json({ error: 'apiId and apiHash are required' });
  db.saveApiCredentials(apiId, apiHash);
  res.json({ success: true });
});

// ─── Dashboard Stats ───

app.get('/api/stats', (req, res) => {
  const accounts = db.getAccounts();
  const blastHistory = db.getBlastHistory();
  const scrapeHistory = db.getScrapeHistory();

  res.json({
    totalAccounts: accounts.length,
    connectedAccounts: accounts.filter(a => tm.isConnected(a.id)).length,
    totalBlasts: blastHistory.length,
    totalMessagesSent: blastHistory.reduce((acc, b) => acc + (b.sentCount || 0), 0),
    totalScrapes: scrapeHistory.length,
    totalMembersScraped: scrapeHistory.reduce((acc, s) => acc + (s.memberCount || 0), 0),
  });
});

// ─── Start Server ───

const PORT = process.env.PORT || 5000;

async function start() {
  console.log('🚀 Starting SuperTele Backend...');
  console.log('📡 Initializing saved accounts...');
  await tm.initializeAccounts();

  return new Promise((resolve, reject) => {
    server.listen(PORT, () => {
      console.log(`✅ Server running on http://localhost:${PORT}`);
      console.log(`🔌 WebSocket running on ws://localhost:${PORT}`);
      resolve(PORT);
    }).on('error', (err) => {
      reject(err);
    });
  });
}

// Start server if run directly
if (require.main === module) {
  start().catch(err => {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = { start, app, server, wss };
