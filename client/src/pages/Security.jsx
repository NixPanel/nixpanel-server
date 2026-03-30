import { useState, useEffect } from 'react'
import { Shield, AlertTriangle, CheckCircle, XCircle, Ban, Plus, Trash2, RefreshCw } from 'lucide-react'
import api from '../utils/api'

function ScoreGauge({ score }) {
  const color = score >= 80 ? 'text-green-500' : score >= 60 ? 'text-amber-500' : 'text-red-500'
  const bg = score >= 80 ? 'bg-green-50' : score >= 60 ? 'bg-amber-50' : 'bg-red-50'
  return (
    <div className={`flex flex-col items-center justify-center w-28 h-28 rounded-full ${bg} border-4 ${score >= 80 ? 'border-green-400' : score >= 60 ? 'border-amber-400' : 'border-red-400'}`}>
      <span className={`text-3xl font-bold ${color}`}>{score}</span>
      <span className="text-xs text-gray-500 mt-0.5">Security Score</span>
    </div>
  )
}

export default function Security() {
  const [overview, setOverview] = useState(null)
  const [blockedIPs, setBlockedIPs] = useState([])
  const [whitelistedIPs, setWhitelistedIPs] = useState([])
  const [tab, setTab] = useState('overview')
  const [loading, setLoading] = useState(false)
  const [blockForm, setBlockForm] = useState({ ip_address: '', reason: '' })
  const [whitelistForm, setWhitelistForm] = useState({ ip_address: '', description: '' })
  const [message, setMessage] = useState(null)

  const load = async () => {
    try {
      const [ovRes, blRes, wlRes] = await Promise.all([
        api.get('/security/overview'),
        api.get('/security/blocked-ips'),
        api.get('/security/whitelisted-ips'),
      ])
      setOverview(ovRes.data)
      setBlockedIPs(blRes.data)
      setWhitelistedIPs(wlRes.data)
    } catch (err) { console.error(err) }
  }

  useEffect(() => { load() }, [])

  const handleBlockIP = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await api.post('/security/blocked-ips', blockForm)
      setMessage({ type: 'success', text: `IP ${blockForm.ip_address} blocked` })
      setBlockForm({ ip_address: '', reason: '' })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to block IP' })
    } finally { setLoading(false) }
  }

  const handleUnblockIP = async (id) => {
    try {
      await api.delete(`/security/blocked-ips/${id}`)
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to unblock IP' })
    }
  }

  const handleWhitelistIP = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await api.post('/security/whitelisted-ips', whitelistForm)
      setMessage({ type: 'success', text: `IP ${whitelistForm.ip_address} whitelisted` })
      setWhitelistForm({ ip_address: '', description: '' })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to whitelist IP' })
    } finally { setLoading(false) }
  }

  const handleResolveEvent = async (id) => {
    await api.post(`/security/events/${id}/resolve`)
    await load()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Security Center</h1>
          <p className="text-sm text-gray-500">Monitor and manage server security</p>
        </div>
        <button onClick={load} className="btn-secondary"><RefreshCw size={14} /> Refresh</button>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${
          message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {message.type === 'success' ? <CheckCircle size={14} /> : <XCircle size={14} />}
          {message.text}
          <button onClick={() => setMessage(null)} className="ml-auto text-current opacity-60 hover:opacity-100">×</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {['overview', 'blocked-ips', 'whitelist', 'events'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t ? 'border-brand text-brand' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}>
            {t.charAt(0).toUpperCase() + t.slice(1).replace('-', ' ')}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {tab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4 flex items-center gap-4">
              <ScoreGauge score={overview.score} />
              <div>
                <p className="text-sm text-gray-500">Rating</p>
                <p className="font-semibold">{overview.score >= 80 ? 'Good' : overview.score >= 60 ? 'Fair' : 'Poor'}</p>
              </div>
            </div>
            <div className="card p-4">
              <p className="text-xs text-gray-500 uppercase">Blocked IPs</p>
              <p className="text-3xl font-bold text-red-600 mt-1">{overview.blockedIPs}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-gray-500 uppercase">Failed Logins (24h)</p>
              <p className={`text-3xl font-bold mt-1 ${overview.failedLoginsLast24h > 10 ? 'text-red-600' : 'text-gray-800'}`}>
                {overview.failedLoginsLast24h}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-gray-500 uppercase">Critical Events</p>
              <p className={`text-3xl font-bold mt-1 ${overview.criticalEvents > 0 ? 'text-red-600' : 'text-green-600'}`}>
                {overview.criticalEvents}
              </p>
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h2 className="text-sm font-semibold">Service Security Status</h2></div>
            <div className="p-4 grid grid-cols-3 gap-4">
              {Object.entries(overview.services || {}).map(([svc, active]) => (
                <div key={svc} className="flex items-center gap-2">
                  {active ? <CheckCircle size={16} className="text-green-500" /> : <XCircle size={16} className="text-red-500" />}
                  <span className="text-sm capitalize">{svc.replace('_', '-')}</span>
                  <span className={`text-xs ${active ? 'text-green-600' : 'text-red-500'}`}>
                    {active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h2 className="text-sm font-semibold">Recent Security Events</h2></div>
            <div className="divide-y divide-gray-100">
              {overview.recentEvents?.slice(0, 10).map(evt => (
                <div key={evt.id} className="flex items-center justify-between px-4 py-2">
                  <div className="flex items-center gap-2">
                    <span className={`badge ${evt.severity === 'critical' ? 'badge-red' : evt.severity === 'warning' ? 'badge-yellow' : 'badge-blue'}`}>
                      {evt.severity}
                    </span>
                    <span className="text-sm">{evt.description}</span>
                    {evt.source_ip && <span className="text-xs text-gray-400 font-mono">{evt.source_ip}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">{new Date(evt.created_at).toLocaleString()}</span>
                    {!evt.resolved && (
                      <button onClick={() => handleResolveEvent(evt.id)} className="btn-ghost text-xs py-0.5 px-2">Resolve</button>
                    )}
                  </div>
                </div>
              ))}
              {!overview.recentEvents?.length && (
                <div className="p-4 text-center text-gray-400 text-sm">No recent events</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Blocked IPs Tab */}
      {tab === 'blocked-ips' && (
        <div className="space-y-4">
          <form onSubmit={handleBlockIP} className="card p-4">
            <h3 className="text-sm font-semibold mb-3">Block IP Address</h3>
            <div className="flex gap-3">
              <input type="text" className="form-input flex-1" placeholder="IP address (e.g. 1.2.3.4)"
                value={blockForm.ip_address} onChange={e => setBlockForm(f => ({ ...f, ip_address: e.target.value }))} required />
              <input type="text" className="form-input flex-1" placeholder="Reason (optional)"
                value={blockForm.reason} onChange={e => setBlockForm(f => ({ ...f, reason: e.target.value }))} />
              <button type="submit" disabled={loading} className="btn-danger">
                <Ban size={14} /> Block IP
              </button>
            </div>
          </form>

          <div className="card overflow-hidden">
            <div className="card-header">
              <h3 className="text-sm font-semibold">Blocked IPs ({blockedIPs.length})</h3>
            </div>
            <table className="table-auto w-full">
              <thead><tr><th>IP Address</th><th>Reason</th><th>Blocked By</th><th>Date</th><th></th></tr></thead>
              <tbody>
                {blockedIPs.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-6 text-gray-400">No IPs blocked</td></tr>
                ) : blockedIPs.map(ip => (
                  <tr key={ip.id}>
                    <td className="font-mono text-sm">{ip.ip_address}</td>
                    <td className="text-gray-600">{ip.reason}</td>
                    <td className="text-gray-500">{ip.blocked_by}</td>
                    <td className="text-gray-400 text-xs">{new Date(ip.created_at).toLocaleString()}</td>
                    <td>
                      <button onClick={() => handleUnblockIP(ip.id)} className="btn-ghost text-red-600 py-1 text-xs">
                        <Trash2 size={12} /> Unblock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Whitelist Tab */}
      {tab === 'whitelist' && (
        <div className="space-y-4">
          <form onSubmit={handleWhitelistIP} className="card p-4">
            <h3 className="text-sm font-semibold mb-3">Whitelist IP Address</h3>
            <div className="flex gap-3">
              <input type="text" className="form-input flex-1" placeholder="IP address"
                value={whitelistForm.ip_address} onChange={e => setWhitelistForm(f => ({ ...f, ip_address: e.target.value }))} required />
              <input type="text" className="form-input flex-1" placeholder="Description"
                value={whitelistForm.description} onChange={e => setWhitelistForm(f => ({ ...f, description: e.target.value }))} />
              <button type="submit" disabled={loading} className="btn-success">
                <Plus size={14} /> Whitelist
              </button>
            </div>
          </form>

          <div className="card overflow-hidden">
            <div className="card-header"><h3 className="text-sm font-semibold">Whitelisted IPs ({whitelistedIPs.length})</h3></div>
            <table className="table-auto w-full">
              <thead><tr><th>IP Address</th><th>Description</th><th>Date</th><th></th></tr></thead>
              <tbody>
                {whitelistedIPs.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-6 text-gray-400">No IPs whitelisted</td></tr>
                ) : whitelistedIPs.map(ip => (
                  <tr key={ip.id}>
                    <td className="font-mono text-sm">{ip.ip_address}</td>
                    <td className="text-gray-600">{ip.description || '—'}</td>
                    <td className="text-gray-400 text-xs">{new Date(ip.created_at).toLocaleString()}</td>
                    <td>
                      <button onClick={() => api.delete(`/security/whitelisted-ips/${ip.id}`).then(load)}
                        className="btn-ghost text-red-600 py-1 text-xs">
                        <Trash2 size={12} /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Events Tab */}
      {tab === 'events' && overview && (
        <div className="card overflow-hidden">
          <div className="card-header"><h3 className="text-sm font-semibold">All Security Events</h3></div>
          <div className="divide-y divide-gray-100">
            {overview.recentEvents?.map(evt => (
              <div key={evt.id} className="flex items-center justify-between px-4 py-2">
                <div className="flex items-center gap-3">
                  <span className={`badge ${evt.severity === 'critical' ? 'badge-red' : evt.severity === 'warning' ? 'badge-yellow' : 'badge-blue'}`}>
                    {evt.severity}
                  </span>
                  <div>
                    <p className="text-sm">{evt.description}</p>
                    {evt.source_ip && <p className="text-xs text-gray-400 font-mono">{evt.source_ip}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {evt.resolved ? <span className="badge-green">Resolved</span> : (
                    <button onClick={() => handleResolveEvent(evt.id)} className="btn-ghost text-xs py-0.5">Resolve</button>
                  )}
                  <span className="text-xs text-gray-400">{new Date(evt.created_at).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
