const os = require('os')

function requireRoot(req, res, next) {
  if (process.env.REQUIRE_ROOT === 'false') return next()

  if (process.platform === 'linux' && process.getuid && process.getuid() !== 0) {
    return res.status(403).json({
      error: 'NixPanel Server must run as root to manage system resources.',
      code: 'NOT_ROOT',
    })
  }
  next()
}

function checkRootOnStartup() {
  if (process.env.REQUIRE_ROOT === 'false') return true

  if (process.platform === 'linux' && process.getuid && process.getuid() !== 0) {
    console.warn('⚠️  WARNING: NixPanel Server should run as root for full functionality.')
    console.warn('   Some features (user creation, service management) will be unavailable.')
    return false
  }
  return true
}

module.exports = { requireRoot, checkRootOnStartup }
