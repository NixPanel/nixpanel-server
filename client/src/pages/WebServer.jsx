import { useState, useEffect } from 'react'
import { Server, RefreshCw, CheckCircle, XCircle, Code, Download } from 'lucide-react'
import api from '../utils/api'

export default function WebServer() {
  const [status, setStatus] = useState(null)
  const [vhosts, setVhosts] = useState([])
  const [tab, setTab] = useState('status')
  const [testResult, setTestResult] = useState(null)
  const [generatedConfig, setGeneratedConfig] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    Promise.all([api.get('/webserver/status'), api.get('/webserver/vhosts')])
      .then(([s, v]) => { setStatus(s.data); setVhosts(v.data) })
  }, [])

  const testConfig = async (type) => {
    setLoading(true)
    const { data } = await api.post('/webserver/test', { webserver: type })
    setTestResult({ type, ...data })
    setLoading(false)
  }

  const generateVhost = async (accountId, webserver) => {
    const { data } = await api.post(`/webserver/vhosts/${accountId}/generate`, { webserver })
    setGeneratedConfig(data)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Web Server Configuration</h1>
          <p className="text-sm text-gray-500">Apache and Nginx management</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => testConfig('apache')} disabled={loading} className="btn-secondary text-xs">
            Test Apache Config
          </button>
          <button onClick={() => testConfig('nginx')} disabled={loading} className="btn-secondary text-xs">
            Test Nginx Config
          </button>
        </div>
      </div>

      {/* Status Cards */}
      {status && (
        <div className="grid grid-cols-2 gap-4">
          {[
            { name: 'Apache HTTP Server', key: 'apache', data: status.apache },
            { name: 'Nginx HTTP Server', key: 'nginx', data: status.nginx },
          ].map(({ name, key, data }) => (
            <div key={key} className="card p-4">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${data?.active ? 'bg-green-100' : 'bg-red-100'}`}>
                  <Server size={22} className={data?.active ? 'text-green-600' : 'text-red-600'} />
                </div>
                <div>
                  <p className="font-semibold">{name}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {data?.active ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
                    <span className={`text-sm ${data?.active ? 'text-green-600' : 'text-red-500'}`}>
                      {data?.active ? 'Running' : 'Stopped'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {testResult && (
        <div className={`card p-4 border-l-4 ${testResult.success ? 'border-green-500' : 'border-red-500'}`}>
          <div className="flex items-center gap-2 mb-2">
            {testResult.success ? <CheckCircle className="text-green-500" size={16} /> : <XCircle className="text-red-500" size={16} />}
            <span className="font-medium text-sm capitalize">{testResult.type} config test: {testResult.success ? 'PASSED' : 'FAILED'}</span>
          </div>
          {testResult.output && <pre className="text-xs font-mono bg-gray-50 p-2 rounded">{testResult.output}</pre>}
        </div>
      )}

      {/* VHosts Table */}
      <div className="card overflow-hidden">
        <div className="card-header">
          <h2 className="text-sm font-semibold">Virtual Hosts ({vhosts.length})</h2>
        </div>
        <table className="table-auto w-full">
          <thead><tr><th>Domain</th><th>Username</th><th>Document Root</th><th>IP</th><th>PHP</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {vhosts.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-gray-400">No virtual hosts configured</td></tr>
            ) : vhosts.map(vhost => (
              <tr key={vhost.id}>
                <td className="font-medium text-brand">{vhost.domain}</td>
                <td>{vhost.username}</td>
                <td className="font-mono text-xs text-gray-500">{vhost.document_root}</td>
                <td className="font-mono text-xs">{vhost.ip_address}</td>
                <td><span className="badge-blue">PHP {vhost.php_version}</span></td>
                <td><span className={vhost.status === 'active' ? 'badge-green' : 'badge-yellow'}>{vhost.status}</span></td>
                <td>
                  <div className="flex gap-1">
                    <button onClick={() => generateVhost(vhost.id, 'apache')} className="btn-secondary text-xs py-0.5">Apache</button>
                    <button onClick={() => generateVhost(vhost.id, 'nginx')} className="btn-secondary text-xs py-0.5">Nginx</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {generatedConfig && (
        <div className="card">
          <div className="card-header">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Code size={14} /> Generated VHost Config
              {generatedConfig.saved ? <span className="badge-green">Saved to {generatedConfig.confPath}</span> : <span className="badge-yellow">Preview only</span>}
            </h3>
            <button onClick={() => setGeneratedConfig(null)} className="btn-ghost p-1 text-gray-400">×</button>
          </div>
          <pre className="p-4 text-xs font-mono text-gray-700 bg-gray-50 overflow-auto max-h-80 whitespace-pre-wrap">
            {generatedConfig.config}
          </pre>
          {generatedConfig.message && (
            <div className="px-4 py-2 border-t border-gray-100 text-xs text-amber-600">{generatedConfig.message}</div>
          )}
        </div>
      )}
    </div>
  )
}
