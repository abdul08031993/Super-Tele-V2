const fs = require('fs');
const path = require('path');
const os = require('os');

const DATA_DIR = path.join(os.homedir(), '.supertele');
const DB_PATH = path.join(DATA_DIR, 'data.json');
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const SCRAPES_DIR = path.join(DATA_DIR, 'scrapes');

// Ensure all directories exist
[DATA_DIR, SESSIONS_DIR, UPLOADS_DIR, SCRAPES_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Initialize DB file
if (!fs.existsSync(DB_PATH)) {
  fs.writeFileSync(DB_PATH, JSON.stringify({
    accounts: [],
    blastHistory: [],
    scrapeHistory: []
  }, null, 2));
}

function readDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
  } catch {
    return { accounts: [], blastHistory: [], scrapeHistory: [] };
  }
}

function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

function getAccounts() {
  return readDB().accounts;
}

function saveAccount(account) {
  const db = readDB();
  const existing = db.accounts.findIndex(a => a.id === account.id);
  if (existing >= 0) {
    db.accounts[existing] = { ...db.accounts[existing], ...account };
  } else {
    db.accounts.push(account);
  }
  writeDB(db);
}

function removeAccount(id) {
  const db = readDB();
  db.accounts = db.accounts.filter(a => a.id !== id);
  writeDB(db);

  // Remove session file
  const sessionPath = path.join(SESSIONS_DIR, `${id}.session`);
  if (fs.existsSync(sessionPath)) {
    fs.unlinkSync(sessionPath);
  }
}

function addBlastHistory(entry) {
  const db = readDB();
  db.blastHistory.unshift(entry);
  if (db.blastHistory.length > 100) db.blastHistory = db.blastHistory.slice(0, 100);
  writeDB(db);
}

function getBlastHistory() {
  return readDB().blastHistory || [];
}

function addScrapeHistory(entry) {
  const db = readDB();
  db.scrapeHistory.unshift(entry);
  if (db.scrapeHistory.length > 50) db.scrapeHistory = db.scrapeHistory.slice(0, 50);
  writeDB(db);
}

function getScrapeHistory() {
  return readDB().scrapeHistory || [];
}

function getApiCredentials() {
  const data = readDB();
  return data.apiCredentials || null;
}

function saveApiCredentials(apiId, apiHash) {
  const data = readDB();
  data.apiCredentials = { apiId, apiHash };
  writeDB(data);
}

module.exports = {
  DATA_DIR, SESSIONS_DIR, UPLOADS_DIR, SCRAPES_DIR,
  getAccounts, saveAccount, removeAccount,
  addBlastHistory, getBlastHistory,
  addScrapeHistory, getScrapeHistory,
  getApiCredentials, saveApiCredentials
};
