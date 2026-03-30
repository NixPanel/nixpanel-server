const { execFile, execFileSync } = require('child_process')
const { promisify } = require('util')
const fs = require('fs')
const path = require('path')

const execFileAsync = promisify(execFile)

// Whitelist of allowed commands
const ALLOWED_COMMANDS = new Set([
  'id', 'whoami', 'hostname', 'uname', 'uptime', 'df', 'free', 'cat',
  'systemctl', 'service', 'useradd', 'userdel', 'usermod', 'passwd',
  'chown', 'chmod', 'mkdir', 'cp', 'mv', 'rm', 'ln',
  'apachectl', 'nginx', 'named-checkconf', 'named-checkzone',
  'postfix', 'dovecot', 'fail2ban-client', 'ss', 'netstat',
  'iptables', 'firewall-cmd', 'sestatus', 'getenforce',
  // Server configuration
  'hostnamectl', 'timedatectl', 'chronyc', 'ntpdate', 'ntpq',
  'chpasswd', 'chage',
  'quotacheck', 'quotaon', 'quotaoff', 'repquota', 'quota',
  'crontab', 'at',
  'dnf', 'apt', 'apt-get', 'apt-cache', 'dpkg', 'rpm', 'yum',
  'which', 'whereis', 'find',
  'mount', 'umount', 'blkid', 'lsblk',
  'awstats', 'webalizer', 'goaccess',
  'mysql', 'mariadb',
  'php', 'php7.4', 'php8.0', 'php8.1', 'php8.2', 'php8.3',
  'mysql', 'mysqladmin', 'tar', 'gzip', 'rsync',
  'certbot', 'openssl', 'dig', 'host', 'nslookup',
  'hostname',
])

/**
 * Execute a command safely with argument array (no shell injection risk)
 */
async function run(cmd, args = [], options = {}) {
  if (!ALLOWED_COMMANDS.has(cmd)) {
    throw new Error(`Command not allowed: ${cmd}`)
  }
  // Validate args - no shell metacharacters
  for (const arg of args) {
    if (typeof arg !== 'string') throw new Error('All arguments must be strings')
    if (/[;&|`$<>\\]/.test(arg)) throw new Error(`Invalid characters in argument: ${arg}`)
  }
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      timeout: options.timeout || 30000,
      maxBuffer: options.maxBuffer || 1024 * 1024,
    })
    return { stdout: stdout.trim(), stderr: stderr.trim(), code: 0 }
  } catch (err) {
    return {
      stdout: err.stdout ? err.stdout.trim() : '',
      stderr: err.stderr ? err.stderr.trim() : err.message,
      code: err.code || 1,
    }
  }
}

/**
 * Run a command and return just stdout (throws on failure)
 */
async function runOrThrow(cmd, args = []) {
  const result = await run(cmd, args)
  if (result.code !== 0) {
    throw new Error(result.stderr || `Command failed: ${cmd}`)
  }
  return result.stdout
}

/**
 * Check if a systemd service is active
 */
async function isServiceActive(service) {
  const result = await run('systemctl', ['is-active', service])
  return result.stdout === 'active'
}

/**
 * Get service status details
 */
async function getServiceStatus(service) {
  const [activeResult, enabledResult] = await Promise.all([
    run('systemctl', ['is-active', service]),
    run('systemctl', ['is-enabled', service]),
  ])
  return {
    active: activeResult.stdout === 'active',
    enabled: enabledResult.stdout === 'enabled',
    status: activeResult.stdout,
  }
}

/**
 * Start/stop/restart/reload a service
 */
async function controlService(action, service) {
  const allowed = ['start', 'stop', 'restart', 'reload', 'enable', 'disable']
  if (!allowed.includes(action)) throw new Error(`Invalid service action: ${action}`)
  return run('systemctl', [action, service])
}

/**
 * Create a Linux system user for hosting
 */
async function createSystemUser(username, homeDir) {
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(username)) {
    throw new Error('Invalid username format')
  }
  return run('useradd', [
    '-m',
    '-d', homeDir,
    '-s', '/bin/bash',
    '-r',
    username,
  ])
}

/**
 * Delete a Linux system user
 */
async function deleteSystemUser(username, removeHome = false) {
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(username)) {
    throw new Error('Invalid username format')
  }
  const args = [username]
  if (removeHome) args.unshift('-r')
  return run('userdel', args)
}

/**
 * Create hosting directory structure
 */
async function createHomeStructure(username, homeDir, domain) {
  const dirs = [
    homeDir,
    path.join(homeDir, 'public_html'),
    path.join(homeDir, 'logs'),
    path.join(homeDir, 'tmp'),
    path.join(homeDir, 'mail'),
    path.join(homeDir, '.ssh'),
  ]
  for (const dir of dirs) {
    await fs.promises.mkdir(dir, { recursive: true })
  }

  // Default index.html
  const indexContent = `<!DOCTYPE html>
<html>
<head><title>Welcome to ${domain}</title></head>
<body>
<h1>Welcome to ${domain}</h1>
<p>This site is managed by NixPanel Server.</p>
</body>
</html>`
  await fs.promises.writeFile(
    path.join(homeDir, 'public_html', 'index.html'),
    indexContent
  )

  await run('chown', ['-R', `${username}:${username}`, homeDir])
  await run('chmod', ['711', homeDir])
  await run('chmod', ['755', path.join(homeDir, 'public_html')])

  return { success: true, homeDir, docRoot: path.join(homeDir, 'public_html') }
}

/**
 * Lock (suspend) a user account
 */
async function lockUser(username) {
  return run('usermod', ['-L', username])
}

/**
 * Unlock a user account
 */
async function unlockUser(username) {
  return run('usermod', ['-U', username])
}

/**
 * Check if running as root
 */
function isRoot() {
  return process.getuid ? process.getuid() === 0 : false
}

/**
 * Read a file safely (within allowed directories)
 */
async function readFileSafe(filePath, allowedDirs = ['/etc', '/var', '/home']) {
  const resolved = path.resolve(filePath)
  const allowed = allowedDirs.some(dir => resolved.startsWith(dir))
  if (!allowed) throw new Error(`File access not permitted: ${filePath}`)
  return fs.promises.readFile(resolved, 'utf8')
}

/**
 * Write a file safely
 */
async function writeFileSafe(filePath, content, allowedDirs = ['/etc', '/var', '/home']) {
  const resolved = path.resolve(filePath)
  const allowed = allowedDirs.some(dir => resolved.startsWith(dir))
  if (!allowed) throw new Error(`File write not permitted: ${filePath}`)
  await fs.promises.mkdir(path.dirname(resolved), { recursive: true })
  return fs.promises.writeFile(resolved, content, 'utf8')
}

/**
 * Get open ports
 */
async function getOpenPorts() {
  const result = await run('ss', ['-tlnp'])
  return result.stdout
}

/**
 * Get OS info
 */
async function getOsInfo() {
  try {
    const osRelease = await fs.promises.readFile('/etc/os-release', 'utf8')
    const info = {}
    for (const line of osRelease.split('\n')) {
      const [key, ...vals] = line.split('=')
      if (key && vals.length) {
        info[key] = vals.join('=').replace(/['"]/g, '')
      }
    }
    return info
  } catch {
    return { PRETTY_NAME: 'Unknown Linux' }
  }
}

/**
 * Run a command with data piped to stdin (e.g. chpasswd)
 */
async function runWithStdin(cmd, args = [], stdinData = '') {
  if (!ALLOWED_COMMANDS.has(cmd)) throw new Error(`Command not allowed: ${cmd}`)
  for (const arg of args) {
    if (typeof arg !== 'string') throw new Error('All arguments must be strings')
    if (/[;&|`$<>\\]/.test(arg)) throw new Error(`Invalid characters in argument: ${arg}`)
  }
  const { spawn } = require('child_process')
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { timeout: 30000 })
    let stdout = '', stderr = ''
    proc.stdout.on('data', d => { stdout += d })
    proc.stderr.on('data', d => { stderr += d })
    proc.on('close', code => resolve({ stdout: stdout.trim(), stderr: stderr.trim(), code }))
    proc.on('error', reject)
    if (stdinData) { proc.stdin.write(stdinData); proc.stdin.end() }
    else proc.stdin.end()
  })
}

/**
 * Detect package manager (dnf or apt)
 */
async function detectPackageManager() {
  const dnf = await run('which', ['dnf'])
  if (dnf.code === 0) return 'dnf'
  const apt = await run('which', ['apt'])
  if (apt.code === 0) return 'apt'
  return null
}

module.exports = {
  run,
  runOrThrow,
  runWithStdin,
  detectPackageManager,
  isServiceActive,
  getServiceStatus,
  controlService,
  createSystemUser,
  deleteSystemUser,
  createHomeStructure,
  lockUser,
  unlockUser,
  isRoot,
  readFileSafe,
  writeFileSafe,
  getOpenPorts,
  getOsInfo,
}
