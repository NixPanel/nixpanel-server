# NixPanel Server

A modern WHM-style server administration panel built with Node.js + React. Runs on port 2087 (same as WHM) and provides a full web hosting management interface.

## Features

- **Account Management** — Create, suspend, terminate hosting accounts with disk/bandwidth quotas
- **Reseller Support** — Full reseller management with white-labeling
- **DNS Zone Manager** — Create and manage DNS zones and records (A, MX, TXT, CNAME, etc.)
- **Package / Plans** — Define hosting packages with resource limits
- **Web Server Config** — Generate Apache/Nginx virtual host configs
- **PHP Manager** — Manage PHP versions per account (7.4, 8.0, 8.1, 8.2, 8.3)
- **Email Configuration** — Postfix/Dovecot management with SPF/DKIM/DMARC guidance
- **Security Center** — IP blocking/whitelisting, Fail2Ban, security event log, security score
- **Backup Manager** — Account and full server backups
- **IP Address Manager** — Assign dedicated IPs to accounts
- **Service Manager** — Start/stop/restart all major services
- **Real-time Dashboard** — Live CPU/RAM graphs via WebSocket
- **Audit Log** — Every destructive action logged
- **JWT Auth** — Secure authentication with refresh tokens (8h sessions)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js 18+ + Express |
| Frontend | React 18 + Tailwind CSS + Vite |
| Database | SQLite (better-sqlite3) |
| Auth | JWT + Refresh tokens |
| Real-time | WebSockets (ws) |
| System stats | systeminformation |

## Requirements

- Node.js 18+
- Linux (AlmaLinux 9 or Ubuntu 24.04 recommended)
- Root access (required for system user creation, service management)

## Quick Start

```bash
# 1. Install all dependencies
npm run install:all

# 2. Configure environment
cp .env.example .env
# Edit .env and change JWT_SECRET and ADMIN_PASSWORD

# 3. Development mode (starts both backend + frontend)
npm run dev

# 4. Production (build client first, then start server)
npm run build
npm start
```

Access the panel at: **http://your-server:2087**

Default credentials: `root` / `changeme` _(change immediately!)_

## Project Structure

```
nixpanel-server/
├── server/
│   ├── index.js              # Express + WebSocket entry point
│   ├── db/database.js        # SQLite schema and seeding
│   ├── middleware/
│   │   ├── auth.js           # JWT middleware
│   │   └── requireRoot.js    # Root check
│   ├── routes/               # API route handlers
│   │   ├── auth.js           # Login, refresh, logout
│   │   ├── accounts.js       # Hosting account CRUD
│   │   ├── resellers.js      # Reseller management
│   │   ├── dns.js            # DNS zones and records
│   │   ├── email.js          # Email server config
│   │   ├── webserver.js      # Apache/Nginx management
│   │   ├── php.js            # PHP version management
│   │   ├── security.js       # Security center
│   │   ├── backup.js         # Backup management
│   │   ├── ip.js             # IP address management
│   │   ├── packages.js       # Hosting packages
│   │   ├── system.js         # System stats and audit log
│   │   └── services.js       # Service start/stop/restart
│   └── utils/
│       ├── linux.js          # Safe child_process wrappers
│       ├── dns.js            # Zone file generation
│       └── email.js          # Email config utilities
├── client/
│   └── src/
│       ├── App.jsx           # Router and layout
│       ├── context/AuthContext.jsx
│       ├── utils/api.js      # Axios instance with auto-refresh
│       ├── components/       # Sidebar, Header, StatCard, etc.
│       └── pages/            # One file per page
├── .env.example
└── package.json
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `2087` | Server port |
| `JWT_SECRET` | — | **Required** — change this! |
| `JWT_REFRESH_SECRET` | — | **Required** — change this! |
| `JWT_EXPIRY` | `8h` | Access token lifetime |
| `REQUIRE_ROOT` | `true` | Require root to run |
| `DB_PATH` | `./nixpanel.db` | SQLite database path |
| `BACKUP_DIR` | `/backup/nixpanel` | Backup storage directory |
| `ADMIN_PASSWORD` | `changeme` | Initial admin password (seed only) |

## API Routes

```
POST   /api/auth/login
POST   /api/auth/refresh
POST   /api/auth/logout
GET    /api/auth/me

GET    /api/accounts           # List accounts (paginated)
POST   /api/accounts           # Create account
GET    /api/accounts/stats
POST   /api/accounts/:id/suspend
POST   /api/accounts/:id/unsuspend
DELETE /api/accounts/:id       # Terminate

GET    /api/packages
POST   /api/packages
PUT    /api/packages/:id
DELETE /api/packages/:id

GET    /api/resellers
POST   /api/resellers
POST   /api/resellers/:id/suspend

GET    /api/dns                # List zones
POST   /api/dns                # Create zone
POST   /api/dns/:id/records    # Add record
DELETE /api/dns/records/:id

GET    /api/services           # All service statuses
POST   /api/services/:svc/:action  # start|stop|restart|reload

GET    /api/security/overview
POST   /api/security/blocked-ips
DELETE /api/security/blocked-ips/:id

GET    /api/system/stats       # Live stats (also via WebSocket)
GET    /api/system/info

/ws?token=<jwt>                # WebSocket for live stats
```

## Security

- All Linux commands use `execFile` with argument arrays — no shell injection
- Input validation on all endpoints via `express-validator`
- Rate limiting on all `/api/` routes
- Helmet security headers
- JWT with short-lived access tokens and rotating refresh tokens
- All destructive actions recorded in audit log
- IP blocking integrates with `firewalld`

## Supported Distributions

- AlmaLinux 9 / Rocky Linux 9 / RHEL 9
- Ubuntu 24.04 LTS
- Debian 12
