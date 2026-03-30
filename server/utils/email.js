const path = require('path')
const fs = require('fs')
const { run } = require('./linux')

/**
 * Generate Postfix virtual mailbox entry
 */
function generateVirtualEntry(domain, username) {
  return `${username}@${domain}  ${domain}/${username}/\n`
}

/**
 * Generate Dovecot passwd entry
 */
function generateDovecotPasswd(email, passwordHash) {
  return `${email}:{SHA512-CRYPT}${passwordHash}:::::::\n`
}

/**
 * Check if Postfix is configured
 */
async function checkPostfixConfig() {
  const result = await run('postfix', ['check'])
  return result.code === 0
}

/**
 * Reload Postfix
 */
async function reloadPostfix() {
  return run('systemctl', ['reload', 'postfix'])
}

/**
 * Get Postfix queue stats
 */
async function getQueueStats() {
  const result = await run('mailq')
  const lines = result.stdout.split('\n')
  const empty = result.stdout.includes('Mail queue is empty')
  return {
    empty,
    queueSize: empty ? 0 : lines.filter(l => /^[A-F0-9]+/.test(l)).length,
    output: result.stdout,
  }
}

/**
 * Generate DKIM key pair for a domain
 */
async function generateDKIMKey(domain, selector = 'default') {
  const keyDir = `/etc/opendkim/keys/${domain}`
  await fs.promises.mkdir(keyDir, { recursive: true })
  await run('openssl', [
    'genrsa',
    '-out', path.join(keyDir, `${selector}.private`),
    '2048',
  ])
  await run('openssl', [
    'rsa',
    '-in', path.join(keyDir, `${selector}.private`),
    '-pubout',
    '-out', path.join(keyDir, `${selector}.public`),
  ])
  return {
    privateKey: path.join(keyDir, `${selector}.private`),
    publicKey: path.join(keyDir, `${selector}.public`),
    selector,
    domain,
  }
}

/**
 * Get SPF record recommendation for a domain
 */
function getSPFRecord(domain, ipAddress, allowMX = true) {
  const parts = ['v=spf1', `ip4:${ipAddress}`]
  if (allowMX) parts.push('mx')
  parts.push('~all')
  return parts.join(' ')
}

/**
 * Get DMARC record recommendation
 */
function getDMARCRecord(domain, reportEmail) {
  return `v=DMARC1; p=quarantine; rua=mailto:${reportEmail}; ruf=mailto:${reportEmail}; fo=1`
}

module.exports = {
  generateVirtualEntry,
  generateDovecotPasswd,
  checkPostfixConfig,
  reloadPostfix,
  getQueueStats,
  generateDKIMKey,
  getSPFRecord,
  getDMARCRecord,
}
