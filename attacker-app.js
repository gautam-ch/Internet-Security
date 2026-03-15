// =========================================================
// ATTACKER SITE — Malicious website (port 8080)
// =========================================================
const express = require('express');
const path = require('path');

const app = express();
const PORT = 8080;
const BANK_URL = 'http://localhost:5000';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views', 'attacker'));
app.use(express.static(path.join(__dirname, 'public')));

// Lure landing page
app.get('/', (req, res) => {
    res.render('lure', { bankUrl: BANK_URL });
});

// GET-based CSRF attack
app.get('/get-attack', (req, res) => {
    res.render('get-attack', { bankUrl: BANK_URL });
});

// POST-based CSRF attack
app.get('/post-attack', (req, res) => {
    res.render('post-attack', { bankUrl: BANK_URL });
});

app.listen(PORT, () => {
    console.log(`\n😈 Attacker Site running at http://localhost:${PORT}`);
    console.log(`   This simulates a malicious website.\n`);
});
