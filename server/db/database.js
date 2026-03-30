const Database = require('better-sqlite3')
const path = require('path')
const bcrypt = require('bcryptjs')

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../nixpanel.db')

let db

function getDb() {
  if (!db) {
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    initializeSchema()
  }
  return db
}

function initializeSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email TEXT,
      two_fa_secret TEXT,
      two_fa_enabled INTEGER DEFAULT 0,
      last_login TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      disk_limit_mb INTEGER DEFAULT 10240,
      bandwidth_limit_mb INTEGER DEFAULT 102400,
      max_databases INTEGER DEFAULT 10,
      max_email_accounts INTEGER DEFAULT 20,
      max_subdomains INTEGER DEFAULT 25,
      max_ftp_accounts INTEGER DEFAULT 10,
      php_version TEXT DEFAULT '8.2',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS resellers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      max_accounts INTEGER DEFAULT 50,
      accounts_used INTEGER DEFAULT 0,
      disk_limit_mb INTEGER DEFAULT 102400,
      disk_used_mb INTEGER DEFAULT 0,
      bandwidth_limit_mb INTEGER DEFAULT 1048576,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','suspended','terminated')),
      can_oversell INTEGER DEFAULT 0,
      white_label_name TEXT,
      white_label_logo TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      domain TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      reseller_id INTEGER REFERENCES resellers(id) ON DELETE SET NULL,
      package_id INTEGER REFERENCES packages(id) ON DELETE SET NULL,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','suspended','terminated')),
      disk_limit_mb INTEGER DEFAULT 10240,
      disk_used_mb INTEGER DEFAULT 0,
      bandwidth_limit_mb INTEGER DEFAULT 102400,
      bandwidth_used_mb INTEGER DEFAULT 0,
      max_databases INTEGER DEFAULT 10,
      max_email_accounts INTEGER DEFAULT 20,
      max_subdomains INTEGER DEFAULT 25,
      ip_address TEXT,
      dedicated_ip INTEGER DEFAULT 0,
      document_root TEXT,
      home_dir TEXT,
      php_version TEXT DEFAULT '8.2',
      created_at TEXT DEFAULT (datetime('now')),
      suspended_at TEXT,
      terminated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS dns_zones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT NOT NULL UNIQUE,
      account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
      zone_file_path TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dns_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_id INTEGER NOT NULL REFERENCES dns_zones(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('A','AAAA','CNAME','MX','TXT','NS','SRV','PTR','CAA')),
      name TEXT NOT NULL,
      value TEXT NOT NULL,
      ttl INTEGER DEFAULT 3600,
      priority INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ip_addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_address TEXT NOT NULL UNIQUE,
      netmask TEXT DEFAULT '255.255.255.0',
      gateway TEXT,
      account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      is_dedicated INTEGER DEFAULT 0,
      is_primary INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      severity TEXT DEFAULT 'info' CHECK(severity IN ('info','warning','critical')),
      source_ip TEXT,
      description TEXT,
      resolved INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blocked_ips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_address TEXT NOT NULL UNIQUE,
      reason TEXT,
      blocked_by TEXT DEFAULT 'system',
      expires_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whitelisted_ips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_address TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      admin_user TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS terminal_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user TEXT NOT NULL,
      started_at TEXT DEFAULT (datetime('now')),
      ended_at TEXT,
      ip_address TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_accounts_domain ON accounts(domain);
    CREATE INDEX IF NOT EXISTS idx_accounts_status ON accounts(status);
    CREATE INDEX IF NOT EXISTS idx_accounts_reseller ON accounts(reseller_id);
    CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
    CREATE INDEX IF NOT EXISTS idx_security_events_created ON security_events(created_at);
  `)

  seedDefaultData()
  seedSettings(db)
}

function seedDefaultData() {
  const adminExists = db.prepare('SELECT id FROM admin_users WHERE username = ?').get('root')
  if (!adminExists) {
    const password = process.env.ADMIN_PASSWORD || 'changeme'
    const hash = bcrypt.hashSync(password, 12)
    db.prepare(`
      INSERT INTO admin_users (username, password_hash, email)
      VALUES (?, ?, ?)
    `).run('root', hash, 'root@localhost')
    console.log('[DB] Created default admin user: root')
  }

  const defaultPkg = db.prepare('SELECT id FROM packages WHERE name = ?').get('default')
  if (!defaultPkg) {
    db.prepare(`
      INSERT INTO packages (name, description, disk_limit_mb, bandwidth_limit_mb,
        max_databases, max_email_accounts, max_subdomains, max_ftp_accounts, php_version)
      VALUES ('default', 'Default hosting package', 10240, 102400, 10, 20, 25, 10, '8.2')
    `).run()

    db.prepare(`
      INSERT INTO packages (name, description, disk_limit_mb, bandwidth_limit_mb,
        max_databases, max_email_accounts, max_subdomains, max_ftp_accounts, php_version)
      VALUES ('professional', 'Professional hosting package', 51200, 512000, 50, 100, 100, 50, '8.2')
    `).run()

    db.prepare(`
      INSERT INTO packages (name, description, disk_limit_mb, bandwidth_limit_mb,
        max_databases, max_email_accounts, max_subdomains, max_ftp_accounts, php_version)
      VALUES ('unlimited', 'Unlimited hosting package', 0, 0, 0, 0, 0, 0, '8.2')
    `).run()
    console.log('[DB] Created default packages')
  }
}

function seedSettings(db) {
  const os = require('os')
  const set = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
  const defaults = [
    ['setup_complete', 'false'],
    ['hostname', os.hostname()],
    ['primary_ns', ''],
    ['secondary_ns', ''],
    ['contact_email', ''],
    ['default_php', '8.2'],
    ['default_webserver', 'apache'],
    ['notify_on_login', 'false'],
    ['notify_on_account_create', 'false'],
    // Mail
    ['mail_max_accounts_per_domain', '0'],
    ['mail_server', 'postfix'],
    ['mail_greylisting', 'false'],
    ['mail_max_message_size_mb', '50'],
    ['mail_spf_include', ''],
    // PHP
    ['php_default_version', '8.2'],
    ['php_error_reporting', 'production'],
    ['php_memory_limit_mb', '128'],
    ['php_upload_max_mb', '64'],
    ['php_max_execution_time', '30'],
    // Security
    ['security_min_password_length', '8'],
    ['security_session_timeout_min', '480'],
    ['security_max_login_attempts', '5'],
    ['security_lockout_duration_min', '15'],
    ['security_ssh_password_auth', 'true'],
    ['security_ssh_root_login', 'true'],
    // Quota
    ['quota_enabled', 'false'],
    ['quota_grace_period_days', '7'],
    ['quota_warning_threshold_pct', '90'],
    // Bandwidth
    ['bandwidth_overage_action', 'notify'],
    ['bandwidth_period', 'monthly'],
    // Stats
    ['awstats_enabled', 'false'],
    ['webalizer_enabled', 'false'],
    ['goaccess_enabled', 'false'],
    ['stats_generation_schedule', 'daily'],
    // Updates
    ['updates_auto_security', 'false'],
    ['updates_auto_all', 'false'],
    ['updates_notify_email', ''],
    ['updates_nixpanel_check', 'true'],
    ['updates_nixpanel_auto_minor', 'false'],
  ]
  for (const [k, v] of defaults) set.run(k, v)
}

function getSetting(key, defaultValue = null) {
  const db = getDb()
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
  return row ? row.value : defaultValue
}

function setSetting(key, value) {
  const db = getDb()
  db.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, String(value))
}

function getAllSettings() {
  const db = getDb()
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const out = {}
  for (const r of rows) out[r.key] = r.value
  return out
}

function auditLog(adminUser, action, targetType, targetId, details, ipAddress) {
  const db = getDb()
  db.prepare(`
    INSERT INTO audit_log (admin_user, action, target_type, target_id, details, ip_address)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(adminUser, action, targetType, String(targetId || ''), JSON.stringify(details), ipAddress)
}

module.exports = { getDb, auditLog, getSetting, setSetting, getAllSettings }
