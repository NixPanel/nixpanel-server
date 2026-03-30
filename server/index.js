require('dotenv').config()
const express = require('express')
const http = require('http')
const path = require('path')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const { WebSocketServer } = require('ws')
const si = require('systeminformation')

const { getDb } = require('./db/database')
const { checkRootOnStartup } = require('./middleware/requireRoot')
const { wsAuthMiddleware } = require('./middleware/auth')

// Routes
const authRoutes = require('./routes/auth')
const accountsRoutes = require('./routes/accounts')
const resellersRoutes = require('./routes/resellers')
const dnsRoutes = require('./routes/dns')
const emailRoutes = require('./routes/email')
const webserverRoutes = require('./routes/webserver')
const phpRoutes = require('./routes/php')
const securityRoutes = require('./routes/security')
const backupRoutes = require('./routes/backup')
const ipRoutes = require('./routes/ip')
const packagesRoutes = require('./routes/packages')
const systemRoutes = require('./routes/system')
const servicesRoutes = require('./routes/services')

// Server Configuration routes
const setupRoutes = require('./routes/serverconfig/setup')
const basicSetupRoutes = require('./routes/serverconfig/basicsetup')
const passwordRoutes = require('./routes/serverconfig/password')
const timeRoutes = require('./routes/serverconfig/time')
const tweakRoutes = require('./routes/serverconfig/tweak')
const profileRoutes = require('./routes/serverconfig/profile')
const quotaRoutes = require('./routes/serverconfig/quota')
const cronRoutes = require('./routes/serverconfig/cron')
const updatesRoutes = require('./routes/serverconfig/updates')
const statsRoutes = require('./routes/serverconfig/stats')
const { setupTerminalWss, getActiveSessionCount } = require('./routes/serverconfig/terminal')

// Networking routes
const networkingHostnameRoutes = require('./routes/networking/hostname')
const networkingResolverRoutes = require('./routes/networking/resolver')

const app = express()
const server = http.createServer(app)
const PORT = process.env.PORT || 2087

// Initialize database
getDb()

// Check root status
checkRootOnStartup()

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      upgradeInsecureRequests: null,  // disable — we serve plain HTTP
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: false,  // disable HSTS — no TLS on this server
}))

app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? false
    : ['http://localhost:3000', 'http://localhost:5173'],
  credentials: true,
}))

app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: false, limit: '1mb' }))

// Global rate limiter
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
})
app.use('/api/', limiter)

// Request logging
app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    const duration = Date.now() - start
    if (req.path !== '/api/system/stats') {
      console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`)
    }
  })
  next()
})

// API Routes
app.use('/api/auth', authRoutes)
app.use('/api/accounts', accountsRoutes)
app.use('/api/resellers', resellersRoutes)
app.use('/api/dns', dnsRoutes)
app.use('/api/email', emailRoutes)
app.use('/api/webserver', webserverRoutes)
app.use('/api/php', phpRoutes)
app.use('/api/security', securityRoutes)
app.use('/api/backup', backupRoutes)
app.use('/api/ip', ipRoutes)
app.use('/api/packages', packagesRoutes)
app.use('/api/system', systemRoutes)
app.use('/api/services', servicesRoutes)

// Server Configuration routes
app.use('/api/serverconfig/setup', setupRoutes)
app.use('/api/serverconfig/basic', basicSetupRoutes)
app.use('/api/serverconfig/password', passwordRoutes)
app.use('/api/serverconfig/time', timeRoutes)
app.use('/api/serverconfig/tweak', tweakRoutes)
app.use('/api/serverconfig/profile', profileRoutes)
app.use('/api/serverconfig/quota', quotaRoutes)
app.use('/api/serverconfig/cron', cronRoutes)
app.use('/api/serverconfig/updates', updatesRoutes)
app.use('/api/serverconfig/stats', statsRoutes)

// Networking routes
app.use('/api/networking/hostname', networkingHostnameRoutes)
app.use('/api/networking/resolver', networkingResolverRoutes)

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    version: require('../package.json').version,
    uptime: process.uptime(),
    time: new Date().toISOString(),
  })
})

// Serve React client in production
const clientBuildPath = path.join(__dirname, 'public')
app.use(express.static(clientBuildPath))
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'API endpoint not found' })
  }
  res.sendFile(path.join(clientBuildPath, 'index.html'), err => {
    if (err) res.status(200).send(getDevFallbackHTML())
  })
})

function getDevFallbackHTML() {
  return `<!DOCTYPE html><html><head><title>NixPanel Server</title></head>
<body style="font-family:sans-serif;padding:40px;background:#0f1f2e;color:#fff">
<h1>NixPanel Server API</h1>
<p>Backend running on port ${PORT}. Start the frontend with: <code>cd client && npm run dev</code></p>
<p><a href="/api/health" style="color:#4a9fd5">Health Check</a></p>
</body></html>`
}

// ═══════════════════════════════════════════════
// WebSocket Servers
// ═══════════════════════════════════════════════
const wss = new WebSocketServer({ server, path: '/ws' })
const termWss = new WebSocketServer({ server, path: '/ws/terminal' })
setupTerminalWss(termWss)

const clients = new Set()

wss.on('connection', (ws, req) => {
  // Auth via query param
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const token = url.searchParams.get('token')

  if (!token) {
    ws.close(4001, 'Unauthorized')
    return
  }

  const user = wsAuthMiddleware(token)
  if (!user) {
    ws.close(4001, 'Invalid token')
    return
  }

  ws.user = user
  ws.isAlive = true
  clients.add(ws)

  ws.on('pong', () => { ws.isAlive = true })

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data)
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }))
      } else if (msg.type === 'subscribe') {
        ws.subscriptions = msg.channels || ['stats']
      }
    } catch {}
  })

  ws.on('close', () => {
    clients.delete(ws)
  })

  // Send welcome
  ws.send(JSON.stringify({
    type: 'connected',
    message: `Connected to NixPanel Server as ${user.username}`,
    time: new Date().toISOString(),
  }))
})

// Heartbeat
const heartbeatInterval = setInterval(() => {
  for (const ws of clients) {
    if (!ws.isAlive) { ws.terminate(); clients.delete(ws); continue }
    ws.isAlive = false
    ws.ping()
  }
}, 30000)

// Push system stats to subscribed clients
const STATS_INTERVAL = parseInt(process.env.WS_STATS_INTERVAL) || 5000
let statsHistory = { cpu: [], memory: [] }

async function pushStats() {
  if (clients.size === 0) return

  try {
    const [cpu, mem, load] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.currentLoad(),
    ])

    const stats = {
      type: 'stats',
      time: new Date().toISOString(),
      cpu: Math.round(cpu.currentLoad),
      memory: {
        total: mem.total,
        used: mem.used,
        usedPercent: Math.round((mem.used / mem.total) * 100),
      },
    }

    // Keep rolling history
    statsHistory.cpu.push(stats.cpu)
    statsHistory.memory.push(stats.memory.usedPercent)
    if (statsHistory.cpu.length > 60) statsHistory.cpu.shift()
    if (statsHistory.memory.length > 60) statsHistory.memory.shift()

    const payload = JSON.stringify({ ...stats, history: statsHistory })
    for (const ws of clients) {
      if (ws.readyState === ws.OPEN) {
        ws.send(payload)
      }
    }
  } catch {}
}

const statsInterval = setInterval(pushStats, STATS_INTERVAL)

server.on('close', () => {
  clearInterval(heartbeatInterval)
  clearInterval(statsInterval)
})

// Error handling
app.use((err, req, res, next) => {
  console.error('[Error]', err.stack)
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════╗
║         NixPanel Server v1.0.0           ║
╠══════════════════════════════════════════╣
║  Port: ${PORT}                              ║
║  Mode: ${(process.env.NODE_ENV || 'development').padEnd(34)}║
║  PID:  ${String(process.pid).padEnd(34)}║
╚══════════════════════════════════════════╝
  `)
})

module.exports = { app, server }
