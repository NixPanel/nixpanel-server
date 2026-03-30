const { getDb } = require('../../db/database')
const { wsAuthMiddleware } = require('../../middleware/auth')

let pty = null
try {
  pty = require('node-pty')
  console.log('[Terminal] node-pty loaded successfully')
} catch (e) {
  console.warn('[Terminal] node-pty not available:', e.message)
  console.warn('[Terminal] Install with: npm install node-pty (may need build tools)')
}

const activeSessions = new Map()

function setupTerminalWss(termWss) {
  termWss.on('connection', (ws, req) => {
    // Authenticate
    const url = new URL(req.url, 'http://localhost')
    const token = url.searchParams.get('token')
    const user = wsAuthMiddleware(token)
    if (!user) {
      ws.send(JSON.stringify({ type: 'error', message: 'Unauthorized' }))
      ws.close(4001, 'Unauthorized')
      return
    }

    if (!pty) {
      ws.send('\r\n\x1b[31m[NixPanel] Terminal unavailable: node-pty is not installed.\r\n')
      ws.send('Run: npm install node-pty --build-from-source\r\n\x1b[0m')
      ws.close()
      return
    }

    // Log session start
    const db = getDb()
    const sessionResult = db.prepare(`
      INSERT INTO terminal_sessions (admin_user, ip_address) VALUES (?, ?)
    `).run(user.username, req.socket.remoteAddress)
    const sessionId = sessionResult.lastInsertRowid

    // Spawn PTY
    const shell = pty.spawn('/bin/bash', [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd: '/root',
      env: {
        ...process.env,
        TERM: 'xterm-256color',
        USER: 'root',
        HOME: '/root',
        SHELL: '/bin/bash',
      },
    })

    activeSessions.set(ws, { shell, sessionId, user: user.username })

    // PTY → WebSocket
    shell.onData(data => {
      if (ws.readyState === ws.OPEN) {
        ws.send(data)
      }
    })

    shell.onExit(({ exitCode }) => {
      db.prepare(`UPDATE terminal_sessions SET ended_at = datetime('now') WHERE id = ?`).run(sessionId)
      activeSessions.delete(ws)
      if (ws.readyState === ws.OPEN) {
        ws.send(`\r\n\x1b[90m[Session ended with code ${exitCode}]\x1b[0m\r\n`)
        ws.close()
      }
    })

    // Send welcome banner
    const banner = `\x1b[32m╔══════════════════════════════════════╗\r\n║    NixPanel Server Terminal          ║\r\n║    Logged in as: ${user.username.padEnd(20)}║\r\n╚══════════════════════════════════════╝\x1b[0m\r\n`
    ws.send(banner)

    // WebSocket → PTY
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data)
        if (msg.type === 'input') {
          shell.write(msg.data)
        } else if (msg.type === 'resize' && msg.cols && msg.rows) {
          shell.resize(
            Math.max(10, Math.min(512, parseInt(msg.cols))),
            Math.max(5, Math.min(200, parseInt(msg.rows)))
          )
        }
      } catch {
        // Raw input (legacy support)
        if (typeof data === 'string') shell.write(data)
        else if (Buffer.isBuffer(data)) shell.write(data.toString())
      }
    })

    ws.on('close', () => {
      const session = activeSessions.get(ws)
      if (session) {
        try { session.shell.kill() } catch {}
        db.prepare(`UPDATE terminal_sessions SET ended_at = datetime('now') WHERE id = ?`).run(session.sessionId)
        activeSessions.delete(ws)
      }
    })

    ws.on('error', () => {
      const session = activeSessions.get(ws)
      if (session) {
        try { session.shell.kill() } catch {}
        activeSessions.delete(ws)
      }
    })
  })
}

function getActiveSessionCount() {
  return activeSessions.size
}

module.exports = { setupTerminalWss, getActiveSessionCount }
