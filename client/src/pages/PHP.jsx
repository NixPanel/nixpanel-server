import { useState, useEffect } from 'react'
import { Code2, RefreshCw, CheckCircle, XCircle } from 'lucide-react'
import api from '../utils/api'

export default function PHP() {
  const [versions, setVersions] = useState([])
  const [defaultVersion, setDefaultVersion] = useState(null)
  const [accounts, setAccounts] = useState({})
  const [loading, setLoading] = useState(true)
  const [changing, setChanging] = useState(null)
  const [message, setMessage] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const [vRes, aRes] = await Promise.all([api.get('/php/versions'), api.get('/php/accounts')])
      setVersions(vRes.data.versions)
      setDefaultVersion(vRes.data.defaultVersion)
      setAccounts(aRes.data)
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const changeVersion = async (accountId, version) => {
    setChanging(accountId)
    try {
      const { data } = await api.put(`/php/accounts/${accountId}`, { php_version: version })
      setMessage({ type: 'success', text: data.message })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to change PHP version' })
    } finally { setChanging(null) }
  }

  const PHP_VERSIONS = ['7.4', '8.0', '8.1', '8.2', '8.3']

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">PHP Version Manager</h1>
          <p className="text-sm text-gray-500">Manage PHP versions per account</p>
        </div>
        <button onClick={load} className="btn-secondary"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh</button>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {message.text}<button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {/* Installed Versions */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold">Installed PHP Versions</h2></div>
        <div className="p-4 grid grid-cols-5 gap-3">
          {versions.map(v => (
            <div key={v.version} className={`rounded-lg border p-3 text-center ${v.installed ? 'border-green-200 bg-green-50' : 'border-gray-100 bg-gray-50 opacity-60'}`}>
              <div className="text-2xl mb-1">🐘</div>
              <div className="font-bold text-sm">PHP {v.version}</div>
              <div className={`text-xs mt-1 flex items-center justify-center gap-1 ${v.installed ? 'text-green-600' : 'text-gray-400'}`}>
                {v.installed ? <CheckCircle size={11} /> : <XCircle size={11} />}
                {v.installed ? 'Installed' : 'Not installed'}
              </div>
              {v.output && <div className="text-xs text-gray-400 mt-1 truncate" title={v.output}>{v.output.match(/PHP (\d+\.\d+\.\d+)/)?.[1]}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Accounts by PHP version */}
      <div className="space-y-3">
        {PHP_VERSIONS.map(ver => {
          const accts = accounts[ver] || []
          if (accts.length === 0) return null
          return (
            <div key={ver} className="card overflow-hidden">
              <div className="card-header">
                <div className="flex items-center gap-2">
                  <span className="text-lg">🐘</span>
                  <h3 className="text-sm font-semibold">PHP {ver}</h3>
                  <span className="badge-blue">{accts.length} accounts</span>
                </div>
              </div>
              <table className="table-auto w-full">
                <thead><tr><th>Username</th><th>Domain</th><th>Status</th><th>Change PHP Version</th></tr></thead>
                <tbody>
                  {accts.map(a => (
                    <tr key={a.id}>
                      <td className="font-medium">{a.username}</td>
                      <td className="text-brand">{a.domain}</td>
                      <td><span className={a.status === 'active' ? 'badge-green' : 'badge-yellow'}>{a.status}</span></td>
                      <td>
                        <select
                          className="form-select text-xs py-1 w-28"
                          value={ver}
                          disabled={changing === a.id}
                          onChange={e => changeVersion(a.id, e.target.value)}
                        >
                          {PHP_VERSIONS.map(v => <option key={v} value={v}>PHP {v}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
      </div>
    </div>
  )
}
