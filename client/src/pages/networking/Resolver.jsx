import { useState, useEffect } from 'react'
import { Globe, Plus, Trash2, CheckCircle, XCircle, AlertTriangle, Play, RefreshCw, Zap } from 'lucide-react'
import api from '../../utils/api'

const IPV4_RE = /^(\d{1,3}\.){3}\d{1,3}$/
function isValidIP(ip) {
  if (!ip) return false
  if (!IPV4_RE.test(ip.trim())) return false
  return ip.trim().split('.').every(o => parseInt(o) <= 255)
}

const PRESETS = [
  { name: 'Google', nameservers: ['8.8.8.8', '8.8.4.4'], color: 'bg-blue-100 text-blue-700' },
  { name: 'Cloudflare', nameservers: ['1.1.1.1', '1.0.0.1'], color: 'bg-orange-100 text-orange-700' },
  { name: 'OpenDNS', nameservers: ['208.67.222.222', '208.67.220.220'], color: 'bg-green-100 text-green-700' },
]

export default function Resolver() {
  const [current, setCurrent] = useState(null)
  const [nameservers, setNameservers] = useState([''])
  const [searchDomains, setSearchDomains] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [confirmed, setConfirmed] = useState(false)

  // DNS tester
  const [testDomain, setTestDomain] = useState('google.com')
  const [testNs, setTestNs] = useState('')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const fetchResolver = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/networking/resolver')
      setCurrent(data)
      setNameservers(data.nameservers?.length ? data.nameservers : [''])
      setSearchDomains(data.searchDomains || [])
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to load resolver configuration' })
    } finally { setLoading(false) }
  }

  useEffect(() => { fetchResolver() }, [])

  const setPreset = (preset) => {
    setNameservers([...preset.nameservers])
    setMessage(null)
  }

  const updateNs = (i, val) => setNameservers(ns => ns.map((n, idx) => idx === i ? val : n))
  const addNs = () => { if (nameservers.length < 3) setNameservers(ns => [...ns, '']) }
  const removeNs = (i) => setNameservers(ns => ns.filter((_, idx) => idx !== i))

  const addSearchDomain = () => setSearchDomains(s => [...s, ''])
  const updateSD = (i, val) => setSearchDomains(s => s.map((d, idx) => idx === i ? val : d))
  const removeSD = (i) => setSearchDomains(s => s.filter((_, idx) => idx !== i))

  const validNs = nameservers.filter(ns => ns.trim()).filter(ns => isValidIP(ns))
  const hasInvalidNs = nameservers.some(ns => ns.trim() && !isValidIP(ns))

  const handleSave = async () => {
    if (validNs.length === 0) { setMessage({ type: 'error', text: 'At least one valid nameserver is required' }); return }
    if (hasInvalidNs) { setMessage({ type: 'error', text: 'One or more nameservers have invalid IP addresses' }); return }
    if (!confirmed) { setMessage({ type: 'error', text: 'Please confirm you want to update DNS configuration' }); return }

    setSaving(true)
    setMessage(null)
    try {
      const { data } = await api.post('/networking/resolver', {
        nameservers: validNs,
        searchDomains: searchDomains.filter(d => d.trim()),
      })
      const testMsg = data.dns_test?.success
        ? ` DNS test passed (${data.dns_test.ms}ms).`
        : data.dns_test ? ' DNS test failed — verify nameservers manually.' : ''
      setMessage({ type: 'success', text: `Resolver updated.${testMsg}` })
      setConfirmed(false)
      fetchResolver()
    } catch (err) {
      const e = err.response?.data
      if (e?.symlink) {
        setMessage({ type: 'error', text: e.error })
      } else {
        setMessage({ type: 'error', text: e?.error || 'Failed to save resolver configuration' })
      }
    } finally { setSaving(false) }
  }

  const runTest = async () => {
    if (!testDomain) return
    setTesting(true)
    setTestResult(null)
    try {
      const { data } = await api.post('/networking/resolver/test', {
        domain: testDomain,
        nameserver: testNs || undefined,
      })
      setTestResult(data)
    } catch (err) {
      setTestResult({ success: false, error: err.response?.data?.error || 'Test failed' })
    } finally { setTesting(false) }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Resolver Configuration</h1>
        <p className="text-sm text-gray-500">Configure DNS nameservers and resolution settings</p>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-start gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500 flex-shrink-0 mt-0.5" /> : <XCircle size={14} className="text-red-500 flex-shrink-0 mt-0.5" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {/* Managed warning */}
      {(current?.symlink || current?.systemd_resolved_active || current?.network_manager_active) && (
        <div className="card p-4 border-l-4 border-amber-400 bg-amber-50">
          <div className="flex gap-3">
            <AlertTriangle size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800">
              <p className="font-semibold">
                {current.symlink
                  ? `/etc/resolv.conf is a symlink → ${current.symlink_target}`
                  : current.systemd_resolved_active
                    ? 'systemd-resolved is active'
                    : 'NetworkManager is active'}
              </p>
              <p className="text-xs mt-1">
                {current.symlink
                  ? 'DNS is managed externally. Changes here will fail. Use `systemd-resolved` or `NetworkManager` settings to configure DNS, or replace the symlink with a static file.'
                  : 'DNS resolution is managed by a system service. Manual changes to /etc/resolv.conf may be overwritten. Proceed with caution.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Current config */}
      {!loading && current && (
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Globe size={14} /> Current /etc/resolv.conf</h2>
            <button onClick={fetchResolver} className="text-xs text-brand hover:underline flex items-center gap-1">
              <RefreshCw size={11} /> Refresh
            </button>
          </div>
          <div className="px-4 py-3 space-y-2">
            {current.nameservers?.length > 0 ? (
              <div>
                <p className="text-xs text-gray-500 mb-1">Nameservers</p>
                <div className="flex flex-wrap gap-1.5">
                  {current.nameservers.map(ns => (
                    <code key={ns} className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded font-mono">{ns}</code>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-400">No nameservers configured</p>
            )}
            {current.searchDomains?.length > 0 && (
              <div>
                <p className="text-xs text-gray-500 mb-1">Search domains</p>
                <div className="flex flex-wrap gap-1.5">
                  {current.searchDomains.map(d => (
                    <span key={d} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{d}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit config */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold">Edit Nameservers</h2></div>
        <div className="p-4 space-y-4">
          {/* Presets */}
          <div>
            <p className="text-xs text-gray-500 mb-2">Quick presets</p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map(preset => (
                <button
                  key={preset.name}
                  onClick={() => setPreset(preset)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${preset.color} hover:opacity-80`}
                >
                  <Zap size={11} />
                  {preset.name}
                  <span className="opacity-70">{preset.nameservers[0]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Nameservers */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="form-label">Nameservers <span className="text-gray-400 font-normal">(max 3)</span></label>
              {nameservers.length < 3 && (
                <button onClick={addNs} className="text-xs text-brand hover:underline flex items-center gap-0.5">
                  <Plus size={11} /> Add
                </button>
              )}
            </div>
            <div className="space-y-2">
              {nameservers.map((ns, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      className={`form-input font-mono pr-20 ${ns && !isValidIP(ns) ? 'border-red-300' : ns && isValidIP(ns) ? 'border-green-300' : ''}`}
                      placeholder={i === 0 ? 'Primary: 8.8.8.8' : i === 1 ? 'Secondary: 8.8.4.4' : 'Tertiary: ...'}
                      value={ns}
                      onChange={e => updateNs(i, e.target.value)}
                    />
                    {ns && (
                      <span className={`absolute right-2 top-1/2 -translate-y-1/2 text-xs ${isValidIP(ns) ? 'text-green-500' : 'text-red-400'}`}>
                        {isValidIP(ns) ? '✓' : '✗ invalid IP'}
                      </span>
                    )}
                  </div>
                  {nameservers.length > 1 && (
                    <button onClick={() => removeNs(i)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors">
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Search domains */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="form-label">Search Domains <span className="text-gray-400 font-normal">(optional)</span></label>
              {searchDomains.length < 6 && (
                <button onClick={addSearchDomain} className="text-xs text-brand hover:underline flex items-center gap-0.5">
                  <Plus size={11} /> Add
                </button>
              )}
            </div>
            {searchDomains.length === 0 ? (
              <p className="text-xs text-gray-400">No search domains configured</p>
            ) : (
              <div className="space-y-2">
                {searchDomains.map((d, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      className="form-input flex-1 font-mono"
                      placeholder="example.com"
                      value={d}
                      onChange={e => updateSD(i, e.target.value)}
                    />
                    <button onClick={() => removeSD(i)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-gray-400 mt-1">Appended to short hostnames during resolution (e.g. "mail" → "mail.example.com")</p>
          </div>

          {/* Confirmation */}
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="rounded mt-0.5"
              checked={confirmed}
              onChange={e => setConfirmed(e.target.checked)}
            />
            <p className="text-sm text-gray-700">
              I understand this will update <code className="bg-gray-100 px-1 rounded text-xs">/etc/resolv.conf</code> and may affect all DNS resolution on this server. A backup will be created automatically.
            </p>
          </label>

          <button
            onClick={handleSave}
            disabled={saving || loading || validNs.length === 0 || hasInvalidNs || !confirmed}
            className="btn-primary w-full justify-center py-2.5 disabled:opacity-50"
          >
            {saving ? <><RefreshCw size={14} className="animate-spin" /> Saving...</> : <><Globe size={14} /> Save Resolver Configuration</>}
          </button>
        </div>
      </div>

      {/* DNS Tester */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold flex items-center gap-2"><Play size={14} /> DNS Resolution Tester</h2></div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Domain to test</label>
              <input
                type="text"
                className="form-input font-mono"
                value={testDomain}
                onChange={e => setTestDomain(e.target.value)}
                placeholder="google.com"
              />
            </div>
            <div>
              <label className="form-label">Nameserver <span className="text-gray-400 font-normal">(optional)</span></label>
              <input
                type="text"
                className="form-input font-mono"
                value={testNs}
                onChange={e => setTestNs(e.target.value)}
                placeholder="8.8.8.8 (leave blank for system)"
              />
            </div>
          </div>

          {/* Quick NS buttons */}
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setTestNs('')} className={`text-xs px-2 py-1 rounded ${!testNs ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>System</button>
            {PRESETS.flatMap(p => p.nameservers).map(ns => (
              <button key={ns} onClick={() => setTestNs(ns)} className={`text-xs px-2 py-1 rounded font-mono ${testNs === ns ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{ns}</button>
            ))}
          </div>

          <button onClick={runTest} disabled={testing || !testDomain} className="btn-secondary flex items-center gap-1.5">
            {testing ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
            {testing ? 'Testing...' : 'Run Test'}
          </button>

          {testResult && (
            <div className={`rounded-lg p-3 ${testResult.success ? 'bg-green-50 border border-green-100' : 'bg-red-50 border border-red-100'}`}>
              <div className="flex items-center gap-2 mb-2">
                {testResult.success
                  ? <CheckCircle size={14} className="text-green-500" />
                  : <XCircle size={14} className="text-red-500" />}
                <span className={`text-sm font-medium ${testResult.success ? 'text-green-700' : 'text-red-700'}`}>
                  {testResult.success ? `Resolved in ${testResult.ms}ms` : `Resolution failed`}
                </span>
                <span className="text-xs text-gray-400 ml-auto">via {testResult.nameserver}</span>
              </div>
              {testResult.addresses?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {testResult.addresses.map(addr => (
                    <code key={addr} className="text-xs bg-white px-2 py-0.5 rounded border border-green-200 text-green-800">{addr}</code>
                  ))}
                </div>
              )}
              {testResult.error && (
                <p className="text-xs text-red-600">{testResult.error}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
