const { TelegramClient, Api } = require('telegram');
const { StringSession } = require('telegram/sessions');
const { NewMessage } = require('telegram/events');
const fs = require('fs');
const path = require('path');
const db = require('./db');

const clients = {};       // accountId -> TelegramClient
const pendingLogins = {};  // accountId -> { client, phoneCodeHash }
let wsCallback = null; // WebSocket broadcast callback

function setWsCallback(cb) {
  wsCallback = cb;
}

function getApiCredentials() {
  const creds = db.getApiCredentials();
  if (!creds || !creds.apiId || !creds.apiHash) {
    throw new Error('API Credentials belum diatur. Silakan atur di aplikasi.');
  }
  return { apiId: parseInt(creds.apiId), apiHash: creds.apiHash };
}

// Load session string from file
function loadSession(accountId) {
  const sessionPath = path.join(db.SESSIONS_DIR, `${accountId}.session`);
  if (fs.existsSync(sessionPath)) {
    return fs.readFileSync(sessionPath, 'utf-8').trim();
  }
  return '';
}

// Save session string to file
function saveSession(accountId, sessionString) {
  const sessionPath = path.join(db.SESSIONS_DIR, `${accountId}.session`);
  fs.writeFileSync(sessionPath, sessionString);
}

// Create a connected TelegramClient for an account
async function createClient(accountId, sessionString = '') {
  const { apiId, apiHash } = getApiCredentials();
  const session = new StringSession(sessionString);
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
    useWSS: false,
  });
  await client.connect();
  clients[accountId] = client;
  return client;
}

// Setup event listeners for incoming messages
function setupMessageListener(accountId, client) {
  client.addEventHandler((event) => {
    const message = event.message;
    if (message && wsCallback) {
      wsCallback({
        type: 'new_message',
        data: {
          accountId,
          messageId: message.id,
          peerId: message.peerId,
          text: message.text || '',
          date: message.date,
          out: message.out,
          fromId: message.fromId,
        }
      });
    }
  }, new NewMessage({}));
}

// Initialize all saved accounts on startup
async function initializeAccounts() {
  const accounts = db.getAccounts();
  for (const account of accounts) {
    try {
      const sessionStr = loadSession(account.id);
      if (sessionStr) {
        const client = await createClient(account.id, sessionStr);
        setupMessageListener(account.id, client);
        console.log(`✅ Account ${account.name} (${account.phone}) connected`);
      }
    } catch (err) {
      console.error(`❌ Failed to connect account ${account.name}:`, err.message);
    }
  }
}

// ─── Auth Flow ───

async function sendCode(phone) {
  const accountId = 'pending_' + Date.now();
  const client = await createClient(accountId);

  const result = await client.sendCode(
    { apiId: parseInt(process.env.API_ID), apiHash: process.env.API_HASH },
    phone
  );

  pendingLogins[accountId] = {
    client,
    phone,
    phoneCodeHash: result.phoneCodeHash,
  };

  return { accountId, phoneCodeHash: result.phoneCodeHash };
}

async function signIn(accountId, code, password) {
  const pending = pendingLogins[accountId];
  if (!pending) throw new Error('No pending login found for this ID');

  const { client, phone, phoneCodeHash } = pending;

  try {
    await client.invoke(
      new Api.auth.SignIn({
        phoneNumber: phone,
        phoneCodeHash: phoneCodeHash,
        phoneCode: code,
      })
    );
  } catch (err) {
    if (err.errorMessage === 'SESSION_PASSWORD_NEEDED') {
      if (!password) {
        return { requires2FA: true };
      }
      const passwordResult = await client.invoke(new Api.account.GetPassword());
      const srpResult = await client.computeSrp(passwordResult, password);
      await client.invoke(new Api.auth.CheckPassword({ password: srpResult }));
    } else {
      throw err;
    }
  }

  // Get user info
  const me = await client.getMe();
  const finalId = me.id.toString();

  // Save session
  const sessionString = client.session.save();
  saveSession(finalId, sessionString);

  // Move client to final ID
  delete clients[accountId];
  clients[finalId] = client;
  delete pendingLogins[accountId];

  // Save account to DB
  const accountData = {
    id: finalId,
    phone: pending.phone,
    name: `${me.firstName || ''} ${me.lastName || ''}`.trim() || pending.phone,
    username: me.username || '',
    connectedAt: new Date().toISOString(),
  };
  db.saveAccount(accountData);

  // Setup listener
  setupMessageListener(finalId, client);

  return { success: true, account: accountData };
}

// ─── QR Auth Flow ───

async function startQrLogin() {
  const accountId = 'qr_pending_' + Date.now();
  const client = await createClient(accountId);
  pendingLogins[accountId] = { client };

  return new Promise((resolve, reject) => {
    client.signInUserWithQrCode(
      { apiId: parseInt(process.env.API_ID), apiHash: process.env.API_HASH },
      {
        onError: (err) => {
          if (wsCallback) wsCallback({ type: 'qr_error', data: { accountId, error: err.message } });
          reject(err);
        },
        qrCode: (code) => {
          const tokenBase64 = code.token.toString('base64url');
          const uri = `tg://login?token=${tokenBase64}`;
          if (wsCallback) wsCallback({ type: 'qr_update', data: { accountId, uri } });
          resolve({ accountId, status: 'waiting_scan' });
        },
        password: (hint) => {
          pendingLogins[accountId].requires2FA = true;
          if (wsCallback) wsCallback({ type: 'qr_requires_2fa', data: { accountId, hint: hint.hint } });
        }
      }
    ).then(async () => {
      if (pendingLogins[accountId]?.requires2FA) return; // Will be handled by signInWithQrPassword

      const me = await client.getMe();
      const finalId = me.id.toString();
      const sessionString = client.session.save();
      saveSession(finalId, sessionString);

      delete clients[accountId];
      clients[finalId] = client;
      delete pendingLogins[accountId];

      const accountData = {
        id: finalId,
        phone: me.phone || '',
        name: `${me.firstName || ''} ${me.lastName || ''}`.trim() || me.phone || 'Unknown',
        username: me.username || '',
        connectedAt: new Date().toISOString(),
      };
      db.saveAccount(accountData);
      setupMessageListener(finalId, client);

      if (wsCallback) wsCallback({ type: 'qr_success', data: { accountId, finalId, account: accountData } });
    }).catch(() => {
      // Ignore, handled by onError
    });
  });
}

async function signInWithQrPassword(accountId, password) {
  const pending = pendingLogins[accountId];
  if (!pending) throw new Error('No pending QR login found');

  const { client } = pending;
  const passwordResult = await client.invoke(new Api.account.GetPassword());
  const srpResult = await client.computeSrp(passwordResult, password);
  await client.invoke(new Api.auth.CheckPassword({ password: srpResult }));

  const me = await client.getMe();
  const finalId = me.id.toString();
  const sessionString = client.session.save();
  saveSession(finalId, sessionString);

  delete clients[accountId];
  clients[finalId] = client;
  delete pendingLogins[accountId];

  const accountData = {
    id: finalId,
    phone: me.phone || '',
    name: `${me.firstName || ''} ${me.lastName || ''}`.trim() || me.phone || 'Unknown',
    username: me.username || '',
    connectedAt: new Date().toISOString(),
  };
  db.saveAccount(accountData);
  setupMessageListener(finalId, client);

  if (wsCallback) wsCallback({ type: 'qr_success', data: { accountId, finalId, account: accountData } });
  return { success: true, account: accountData };
}

// ─── Dialogs & Messages ───

async function getDialogs(accountId, limit = 50) {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const dialogs = await client.getDialogs({ limit });
  return dialogs.map(d => ({
    id: d.id?.toString(),
    title: d.title || d.name || 'Unknown',
    unreadCount: d.unreadCount || 0,
    lastMessage: d.message?.text || '',
    lastDate: d.message?.date,
    isGroup: d.isGroup,
    isChannel: d.isChannel,
  }));
}

async function getMessages(accountId, peerId, limit = 50) {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const entity = await client.getEntity(peerId);
  const messages = await client.getMessages(entity, { limit });

  return messages.map(m => ({
    id: m.id,
    text: m.text || '',
    date: m.date,
    out: m.out,
    fromId: m.fromId?.userId?.toString() || m.fromId?.channelId?.toString() || '',
    media: m.media ? true : false,
  }));
}

async function sendMessage(accountId, peerId, text) {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const entity = await client.getEntity(peerId);
  const result = await client.sendMessage(entity, { message: text });
  return { messageId: result.id };
}

async function sendFile(accountId, peerId, filePath, caption = '') {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const entity = await client.getEntity(peerId);
  const result = await client.sendFile(entity, {
    file: filePath,
    caption: caption,
  });
  return { messageId: result.id };
}

// ─── Scraper ───

async function scrapeGroupMembers(accountId, groupUsername, limit = 200) {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const entity = await client.getEntity(groupUsername);

  let members = [];
  let offset = 0;
  const batchSize = 100;

  while (members.length < limit) {
    const participants = await client.invoke(
      new Api.channels.GetParticipants({
        channel: entity,
        filter: new Api.ChannelParticipantsRecent(),
        offset,
        limit: Math.min(batchSize, limit - members.length),
        hash: BigInt(0),
      })
    );

    if (!participants.users || participants.users.length === 0) break;

    for (const user of participants.users) {
      members.push({
        id: user.id.toString(),
        username: user.username || '',
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        phone: user.phone || '',
        isBot: user.bot || false,
      });
    }

    offset += participants.users.length;
    if (participants.users.length < batchSize) break;

    // Small delay to avoid flood wait
    await new Promise(r => setTimeout(r, 1000));
  }

  // Save scraped data
  const scrapeId = `scrape_${Date.now()}`;
  const scrapePath = path.join(db.SCRAPES_DIR, `${scrapeId}.json`);
  fs.writeFileSync(scrapePath, JSON.stringify(members, null, 2));

  db.addScrapeHistory({
    id: scrapeId,
    accountId,
    group: groupUsername,
    memberCount: members.length,
    date: new Date().toISOString(),
    filePath: scrapePath,
  });

  return { members, scrapeId };
}

function getScrapeData(scrapeId) {
  const filePath = path.join(db.SCRAPES_DIR, `${scrapeId}.json`);
  if (fs.existsSync(filePath)) {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  }
  return [];
}

// ─── Blast ───

async function blastMessages(accountId, targets, message, options = {}) {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const { minDelay = 3000, maxDelay = 8000, mediaPath = null, onProgress = null } = options;
  const results = [];

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i].trim();
    if (!target) continue;

    try {
      const entity = await client.getEntity(target);

      if (mediaPath && fs.existsSync(mediaPath)) {
        await client.sendFile(entity, { file: mediaPath, caption: message });
      } else {
        await client.sendMessage(entity, { message });
      }

      results.push({ target, status: 'sent', time: new Date().toISOString() });
      if (onProgress) onProgress({ index: i + 1, total: targets.length, target, status: 'sent' });
    } catch (err) {
      results.push({ target, status: 'failed', error: err.message, time: new Date().toISOString() });
      if (onProgress) onProgress({ index: i + 1, total: targets.length, target, status: 'failed', error: err.message });
    }

    // Random delay between messages
    if (i < targets.length - 1) {
      const delay = Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;
      await new Promise(r => setTimeout(r, delay));
    }
  }

  // Save blast history
  db.addBlastHistory({
    accountId,
    targetCount: targets.length,
    sentCount: results.filter(r => r.status === 'sent').length,
    failedCount: results.filter(r => r.status === 'failed').length,
    date: new Date().toISOString(),
    results,
  });

  return results;
}

// ─── Invite ───

async function inviteToGroup(accountId, groupUsername, userIds, options = {}) {
  const client = clients[accountId];
  if (!client) throw new Error('Account not connected');

  const { minDelay = 5000, maxDelay = 15000, onProgress = null } = options;
  const results = [];
  const group = await client.getEntity(groupUsername);

  for (let i = 0; i < userIds.length; i++) {
    const userId = userIds[i].trim();
    if (!userId) continue;

    try {
      const user = await client.getEntity(userId);
      await client.invoke(
        new Api.channels.InviteToChannel({
          channel: group,
          users: [user],
        })
      );
      results.push({ userId, status: 'invited' });
      if (onProgress) onProgress({ index: i + 1, total: userIds.length, userId, status: 'invited' });
    } catch (err) {
      results.push({ userId, status: 'failed', error: err.message });
      if (onProgress) onProgress({ index: i + 1, total: userIds.length, userId, status: 'failed', error: err.message });
    }

    if (i < userIds.length - 1) {
      const delay = Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;
      await new Promise(r => setTimeout(r, delay));
    }
  }

  return results;
}

// ─── Disconnect ───

async function disconnectAccount(accountId) {
  const client = clients[accountId];
  if (client) {
    try {
      await client.disconnect();
    } catch {}
    delete clients[accountId];
  }
  db.removeAccount(accountId);
}

function getClient(accountId) {
  return clients[accountId] || null;
}

function isConnected(accountId) {
  return !!clients[accountId];
}

module.exports = {
  initializeAccounts,
  sendCode,
  signIn,
  startQrLogin,
  signInWithQrPassword,
  getDialogs,
  getMessages,
  sendMessage,
  sendFile,
  scrapeGroupMembers,
  getScrapeData,
  blastMessages,
  inviteToGroup,
  disconnectAccount,
  getClient,
  isConnected,
  setWsCallback,
};
