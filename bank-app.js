// =========================================================
// BANK APP — Legitimate banking application (port 5000)
// =========================================================
const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const path = require('path');

const app = express();
const PORT = 5000;

// ── In-Memory SQLite Database ──────────────────────────────
const db = new Database(':memory:');

db.exec(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    balance INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user TEXT NOT NULL,
    to_user TEXT NOT NULL,
    amount INTEGER NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    was_csrf INTEGER DEFAULT 0
  );
`);

// Seed users: alice and bob
db.exec(`
  INSERT INTO users (username, password, balance) VALUES ('alice', 'password123', 10000);
  INSERT INTO users (username, password, balance) VALUES ('bob', 'password123', 5000);
  INSERT INTO users (username, password, balance) VALUES ('attacker', 'password123', 100);
`);

// ── Global Defense Settings ────────────────────────────────
const defenses = {
    csrfToken: false,       // Synchronizer Token Pattern
    sameSite: 'None',       // Cookie SameSite attribute: None | Lax | Strict
    refererCheck: false,    // Check Referer/Origin header
};

// ── Middleware ──────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views', 'bank'));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Session config — single persistent store
app.use(session({
    secret: 'bank-secret-key-for-demo',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: false,   // default: allow cross-site (for CSRF demo)
        secure: false,     // false for localhost HTTP demo
        maxAge: 1000 * 60 * 60, // 1 hour
    }
}));

// Dynamically update SameSite cookie based on admin defense settings
app.use((req, res, next) => {
    const sameSiteVal = defenses.sameSite.toLowerCase();
    req.session.cookie.sameSite = sameSiteVal === 'none' ? false : sameSiteVal;
    next();
});

// Make defense settings & user available to all templates
app.use((req, res, next) => {
    res.locals.defenses = defenses;
    res.locals.user = req.session ? req.session.user : null;
    next();
});

// ── Auth Middleware ────────────────────────────────────────
function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.redirect('/login');
    }
    next();
}

// ── CSRF Token Helpers ─────────────────────────────────────
function generateCsrfToken(session) {
    const token = crypto.randomBytes(32).toString('hex');
    session.csrfToken = token;
    return token;
}

function validateCsrfToken(req) {
    if (!defenses.csrfToken) return true; // Protection disabled
    const token = req.body._csrf;
    return token && token === req.session.csrfToken;
}

// ── Referer Check Helper ──────────────────────────────────
function validateReferer(req) {
    if (!defenses.refererCheck) return true; // Check disabled
    const referer = req.headers.referer || req.headers.origin || '';
    return referer.includes('localhost:5000');
}

// ── Routes ─────────────────────────────────────────────────

// Home → redirect to dashboard or login
app.get('/', (req, res) => {
    if (req.session.user) return res.redirect('/dashboard');
    res.redirect('/login');
});

// LOGIN
app.get('/login', (req, res) => {
    res.render('login', { error: null });
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);

    if (!user) {
        return res.render('login', { error: 'Invalid username or password' });
    }

    req.session.user = { id: user.id, username: user.username };
    res.redirect('/dashboard');
});

// LOGOUT
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// DASHBOARD
app.get('/dashboard', requireLogin, (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(req.session.user.username);
    const transactions = db.prepare(
        'SELECT * FROM transactions WHERE from_user = ? OR to_user = ? ORDER BY timestamp DESC LIMIT 10'
    ).all(req.session.user.username, req.session.user.username);

    res.render('dashboard', { user, transactions });
});

// TRANSFER — GET (show form)
app.get('/transfer', requireLogin, (req, res) => {
    // Also support GET-based transfer (intentionally vulnerable for demo)
    if (req.query.to && req.query.amount) {
        return handleTransfer(req, res, req.query.to, parseInt(req.query.amount), true);
    }

    const csrfToken = generateCsrfToken(req.session);
    const users = db.prepare('SELECT username FROM users WHERE username != ?').all(req.session.user.username);
    res.render('transfer', { csrfToken, users, error: null, success: null });
});

// TRANSFER — POST (process transfer)
app.post('/transfer', requireLogin, (req, res) => {
    const { to, amount } = req.body;

    // Check CSRF Token
    if (!validateCsrfToken(req)) {
        const csrfToken = generateCsrfToken(req.session);
        const users = db.prepare('SELECT username FROM users WHERE username != ?').all(req.session.user.username);
        return res.render('transfer', {
            csrfToken, users,
            error: '🛡️ CSRF Attack BLOCKED! Invalid CSRF token.',
            success: null
        });
    }

    // Check Referer
    if (!validateReferer(req)) {
        const csrfToken = generateCsrfToken(req.session);
        const users = db.prepare('SELECT username FROM users WHERE username != ?').all(req.session.user.username);
        return res.render('transfer', {
            csrfToken, users,
            error: '🛡️ CSRF Attack BLOCKED! Invalid Referer header.',
            success: null
        });
    }

    return handleTransfer(req, res, to, parseInt(amount), false);
});

function handleTransfer(req, res, to, amount, isGetRequest) {
    const fromUsername = req.session.user.username;

    // For GET requests, check referer if enabled
    if (isGetRequest && !validateReferer(req)) {
        return res.send('🛡️ CSRF Attack BLOCKED! Invalid Referer header.');
    }

    // Validate
    if (!to || !amount || amount <= 0) {
        if (isGetRequest) return res.send('Invalid transfer parameters');
        const csrfToken = generateCsrfToken(req.session);
        const users = db.prepare('SELECT username FROM users WHERE username != ?').all(fromUsername);
        return res.render('transfer', { csrfToken, users, error: 'Invalid transfer parameters', success: null });
    }

    const sender = db.prepare('SELECT * FROM users WHERE username = ?').get(fromUsername);
    const receiver = db.prepare('SELECT * FROM users WHERE username = ?').get(to);

    if (!receiver) {
        if (isGetRequest) return res.send('Recipient not found');
        const csrfToken = generateCsrfToken(req.session);
        const users = db.prepare('SELECT username FROM users WHERE username != ?').all(fromUsername);
        return res.render('transfer', { csrfToken, users, error: 'Recipient not found', success: null });
    }

    if (sender.balance < amount) {
        if (isGetRequest) return res.send('Insufficient balance');
        const csrfToken = generateCsrfToken(req.session);
        const users = db.prepare('SELECT username FROM users WHERE username != ?').all(fromUsername);
        return res.render('transfer', { csrfToken, users, error: 'Insufficient balance', success: null });
    }

    // Determine if this is likely a CSRF attack (came from different origin)
    const referer = req.headers.referer || '';
    const isCsrf = !referer.includes('localhost:5000') && referer.length > 0 ? 1 : 0;

    // Execute transfer
    db.prepare('UPDATE users SET balance = balance - ? WHERE username = ?').run(amount, fromUsername);
    db.prepare('UPDATE users SET balance = balance + ? WHERE username = ?').run(amount, to);
    db.prepare('INSERT INTO transactions (from_user, to_user, amount, was_csrf) VALUES (?, ?, ?, ?)').run(fromUsername, to, amount, isCsrf);

    if (isGetRequest) {
        return res.send(`Transfer of ₹${amount} to ${to} completed! ${isCsrf ? '⚠️ (CSRF Attack!)' : ''}`);
    }

    const csrfToken = generateCsrfToken(req.session);
    const users = db.prepare('SELECT username FROM users WHERE username != ?').all(fromUsername);
    res.render('transfer', {
        csrfToken, users, error: null,
        success: `✅ Transferred ₹${amount} to ${to}${isCsrf ? ' ⚠️ (This was a CSRF attack!)' : ''}`
    });
}

// ADMIN PANEL
app.get('/admin', requireLogin, (req, res) => {
    const allUsers = db.prepare('SELECT username, balance FROM users').all();
    const recentAttacks = db.prepare('SELECT * FROM transactions WHERE was_csrf = 1 ORDER BY timestamp DESC').all();
    res.render('admin', { allUsers, recentAttacks });
});

app.post('/admin', requireLogin, (req, res) => {
    // Update defense settings
    defenses.csrfToken = req.body.csrfToken === 'on';
    defenses.sameSite = req.body.sameSite || 'None';
    defenses.refererCheck = req.body.refererCheck === 'on';

    const allUsers = db.prepare('SELECT username, balance FROM users').all();
    const recentAttacks = db.prepare('SELECT * FROM transactions WHERE was_csrf = 1 ORDER BY timestamp DESC').all();
    res.render('admin', { allUsers, recentAttacks, saved: true });
});

// RESET DATABASE
app.post('/admin/reset', requireLogin, (req, res) => {
    db.exec('DELETE FROM transactions');
    db.exec("UPDATE users SET balance = 10000 WHERE username = 'alice'");
    db.exec("UPDATE users SET balance = 5000 WHERE username = 'bob'");
    db.exec("UPDATE users SET balance = 100 WHERE username = 'attacker'");
    res.redirect('/admin');
});

// ── Start Server ───────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n🏦 Bank App running at http://localhost:${PORT}`);
    console.log(`   Login with: alice/password123 or bob/password123`);
    console.log(`   Admin panel: http://localhost:${PORT}/admin\n`);
});
