# CSRF Attack Simulation

A hands-on demonstration of **Cross-Site Request Forgery (CSRF)** attacks and defenses for Internet Security class.

## Quick Start

```bash
# Install dependencies
cd csrf-simulation
npm install

# Start both servers
run.bat

# Or start manually:
node bank-app.js      # Bank App  → http://localhost:5000
node attacker-app.js  # Attacker  → http://localhost:8080
```

## Demo Accounts

| User     | Password     | Balance  |
|----------|-------------|----------|
| alice    | password123 | ₹10,000  |
| bob      | password123 | ₹5,000   |
| attacker | password123 | ₹100     |

## Demo Walkthrough

### Phase 1 — Normal Transfer
1. Open http://localhost:5000 and login as **alice**
2. Go to **Transfer** → send ₹500 to bob
3. Check **Dashboard** — balance decreased, transaction logged as "Legitimate" ✅

### Phase 2 — CSRF Attack (No Protection)
1. Ensure all defenses are **OFF** on the **Admin Panel** (http://localhost:5000/admin)
2. Login as **alice** on the bank app
3. Open http://localhost:8080 (attacker site) in the **same browser**
4. Click **"Claim Prize (POST Attack)"**
5. Watch the countdown → form auto-submits to the bank
6. Go back to the bank **Dashboard** — alice's balance dropped by ₹5,000! Transaction marked as "CSRF Attack" ⚠️

### Phase 3 — Defense Enabled
1. Go to **Admin Panel** → enable **CSRF Token** protection
2. Repeat the attack from Phase 2
3. The attack is **BLOCKED** 🛡️ — balance unchanged

### Phase 4 — Try Other Defenses
- Enable **SameSite=Strict** cookie → blocks cross-site cookie sending entirely
- Enable **Referer Check** → validates request origin

## Attack Types

| Attack | Method | How It Works |
|--------|--------|-------------|
| GET Attack | `<img>` tag | Hidden image tag loads the transfer URL |
| POST Attack | Hidden form | Auto-submitting form sends POST request |

## Defense Mechanisms

| Defense | Description |
|---------|------------|
| CSRF Token | Server-generated token embedded in forms, validated on submission |
| SameSite Cookie | Browser-level control for cross-site cookie sending |
| Referer Check | Validates HTTP Referer/Origin header matches the bank's origin |

## Architecture

```
Bank App (port 5000)          Attacker Site (port 8080)
┌─────────────────┐          ┌──────────────────────┐
│  /login          │          │  / (lure page)       │
│  /dashboard      │          │  /get-attack         │
│  /transfer       │◄─────────│  /post-attack        │
│  /admin          │ CSRF!    │                      │
└─────────────────┘          └──────────────────────┘
```

## Tech Stack
- **Backend**: Node.js + Express
- **Database**: SQLite (in-memory via better-sqlite3)
- **Templating**: EJS
- **Auth**: express-session (cookie-based)
