import { useState, useEffect } from 'react'
import { Server, AlertTriangle, CheckCircle, XCircle, RefreshCw, Info } from 'lucide-react'
import api from '../../utils/api'

// RFC 1123 FQDN pattern (permissive enough for UI feedback)
const FQDN_RE = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/

function validateHostname(h) {
  if (!h) return 'Hostname is required'
  if (h.length > 253) return 'Hostname too long (max 253 characters)'
  if (!FQDN_RE.test(h)) return 'Invalid format — use a valid FQDN (e.g. server.example.com)'
  if (!h.includes('.')) return 'Must be a fully qualified domain name (include at least one dot)'
  return null
}

export default function Hostname() {
  const [current, setCurrent] = useState(null)
  const [newHostname, setNewHostname] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [confirmed, setConfirmed] = useState(false)

  const fetchHostname = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/networking/hostname')
      setCurrent(data)
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to load hostname information' })
    } finally { setLoading(false) }
  }

  useEffect(() => { fetchHostname() }, [])

  const validationError = newHostname ? validateHostname(newHostname) : null
  const isValid = newHostname && !validationError

  const handleSubmit = async (e) => {
    e.preventDefault()
    const err = validateHostname(newHostname)
    if (err) { setMessage({ type: 'error', text: err }); return }
    if (!confirmed) { setMessage({ type: 'error', text: 'Please confirm you understand the implications' }); return }

    setSaving(true)
    setMessage(null)
    try {
      const { data } = await api.post('/networking/hostname', { hostname: newHostname })
      setMessage({ type: 'success', text: `Hostname changed to ${data.fqdn || newHostname}` })
      setNewHostname('')
      setConfirmed(false)
      fetchHostname()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to change hostname' })
    } finally { setSaving(false) }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Change Hostname</h1>
        <p className="text-sm text-gray-500">Update the server's fully qualified domain name</p>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {/* What is a hostname */}
      <div className="card p-4 bg-blue-50 border border-blue-100">
        <div className="flex gap-3">
          <Info size={16} className="text-blue-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-800">
            <p className="font-semibold mb-1">What is a hostname?</p>
            <p className="text-xs leading-relaxed">
              The server hostname is a fully qualified domain name (FQDN) that uniquely identifies this machine on the network.
              It is used by mail servers for delivery, SSL certificates for validation, and other services for identification.
              Example: <code className="bg-blue-100 px-1 rounded">server1.yourdomain.com</code>
            </p>
          </div>
        </div>
      </div>

      {/* Current hostname */}
      <div className="card">
        <div className="card-header flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2"><Server size={14} /> Current Hostname</h2>
          <button onClick={fetchHostname} disabled={loading} className="text-xs text-brand hover:underline flex items-center gap-1">
            <RefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        {loading ? (
          <div className="p-6 text-center text-gray-400 text-sm">Loading...</div>
        ) : (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">FQDN (Full)</p>
                <p className="font-mono font-semibold text-gray-900 break-all">{current?.fqdn || '—'}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">Short Name</p>
                <p className="font-mono font-semibold text-gray-900">{current?.short || '—'}</p>
              </div>
            </div>
            {current?.static_hostname && current.static_hostname !== current?.fqdn && (
              <div className="text-xs text-gray-500">
                Static hostname: <code className="bg-gray-100 px-1 rounded">{current.static_hostname}</code>
              </div>
            )}
          </div>
        )}
      </div>

      {/* /etc/hosts */}
      {current?.hosts_entries?.length > 0 && (
        <div className="card">
          <div className="card-header"><h2 className="text-sm font-semibold">/etc/hosts Entries</h2></div>
          <div className="divide-y divide-gray-50">
            {current.hosts_entries.map((entry, i) => (
              <div key={i} className="px-4 py-2 flex items-center gap-3">
                <code className="text-xs text-brand font-mono w-36 flex-shrink-0">{entry.ip}</code>
                <div className="flex gap-1.5 flex-wrap">
                  {entry.hosts.map(h => (
                    <span key={h} className="text-xs bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-mono">{h}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Change hostname form */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold">Change Hostname</h2></div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Warning */}
          <div className="flex gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <AlertTriangle size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800">
              <p className="font-semibold">Changing hostname may affect:</p>
              <ul className="mt-1 space-y-0.5 list-disc list-inside">
                <li>SSL/TLS certificates — may need to be reissued</li>
                <li>Email delivery — SPF/DKIM/rDNS records should match</li>
                <li>Active sessions and running services</li>
                <li>Monitoring and logging configurations</li>
              </ul>
            </div>
          </div>

          <div>
            <label className="form-label">New Hostname <span className="text-gray-400 font-normal">(FQDN)</span></label>
            <input
              type="text"
              className={`form-input font-mono ${newHostname && validationError ? 'border-red-300 focus:ring-red-200' : ''}`}
              placeholder="server1.yourdomain.com"
              value={newHostname}
              onChange={e => { setNewHostname(e.target.value); setMessage(null) }}
              spellCheck={false}
            />
            {newHostname && validationError && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <XCircle size={11} /> {validationError}
              </p>
            )}
            {newHostname && !validationError && (
              <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                <CheckCircle size={11} /> Valid FQDN format
              </p>
            )}
            <p className="text-xs text-gray-400 mt-1">Must be a fully qualified domain name — labels separated by dots, alphanumeric and hyphens only</p>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="rounded mt-0.5"
              checked={confirmed}
              onChange={e => setConfirmed(e.target.checked)}
            />
            <p className="text-sm text-gray-700">
              I understand that changing the hostname may affect SSL certificates, email delivery, and running services.
            </p>
          </label>

          <button
            type="submit"
            disabled={saving || !isValid || !confirmed}
            className="btn-primary w-full justify-center py-2.5 disabled:opacity-50"
          >
            {saving ? (
              <><RefreshCw size={14} className="animate-spin" /> Changing Hostname...</>
            ) : (
              <><Server size={14} /> Change Hostname</>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
