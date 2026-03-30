import { useState, useEffect } from 'react'
import { Mail, RefreshCw, Send, CheckCircle, XCircle, Info } from 'lucide-react'
import api from '../utils/api'

export default function Email() {
  const [status, setStatus] = useState(null)
  const [domains, setDomains] = useState([])
  const [selectedDomain, setSelectedDomain] = useState(null)
  const [domainConfig, setDomainConfig] = useState(null)
  const [logs, setLogs] = useState('')
  const [tab, setTab] = useState('status')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    Promise.all([
      api.get('/email/status'),
      api.get('/email/domains'),
    ]).then(([s, d]) => {
      setStatus(s.data)
      setDomains(d.data)
    })
  }, [])

  const loadDomainConfig = async (domain) => {
    const { data } = await api.get(`/email/config/${domain}`)
    setDomainConfig(data)
    setSelectedDomain(domain)
  }

  const loadLogs = async () => {
    const { data } = await api.get('/email/logs')
    setLogs(data.logs)
  }

  const flushQueue = async () => {
    setLoading(true)
    try {
      await api.post('/email/queue/flush')
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Email Configuration</h1>
          <p className="text-sm text-gray-500">Postfix MTA and Dovecot IMAP/POP3 management</p>
        </div>
        <button onClick={() => Promise.all([api.get('/email/status'), api.get('/email/domains')]).then(([s, d]) => { setStatus(s.data); setDomains(d.data) })} className="btn-secondary">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Status cards */}
      {status && (
        <div className="grid grid-cols-3 gap-4">
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${status.postfix?.active ? 'bg-green-100' : 'bg-red-100'}`}>
                <Mail size={18} className={status.postfix?.active ? 'text-green-600' : 'text-red-600'} />
              </div>
              <div>
                <p className="text-sm font-medium">Postfix MTA</p>
                <p className={`text-xs ${status.postfix?.active ? 'text-green-600' : 'text-red-500'}`}>
                  {status.postfix?.active ? 'Running' : 'Stopped'}
                </p>
              </div>
            </div>
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${status.dovecot?.active ? 'bg-green-100' : 'bg-red-100'}`}>
                <Mail size={18} className={status.dovecot?.active ? 'text-green-600' : 'text-red-600'} />
              </div>
              <div>
                <p className="text-sm font-medium">Dovecot IMAP</p>
                <p className={`text-xs ${status.dovecot?.active ? 'text-green-600' : 'text-red-500'}`}>
                  {status.dovecot?.active ? 'Running' : 'Stopped'}
                </p>
              </div>
            </div>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Mail Queue</p>
                <p className="text-2xl font-bold text-gray-900">{status.queue?.queueSize || 0}</p>
                <p className="text-xs text-gray-500">messages queued</p>
              </div>
              {(status.queue?.queueSize || 0) > 0 && (
                <button onClick={flushQueue} disabled={loading} className="btn-primary text-xs">
                  <Send size={12} /> Flush
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {['status', 'domains', 'logs'].map(t => (
          <button key={t} onClick={() => { setTab(t); if (t === 'logs') loadLogs() }}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-brand text-brand' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === 'status' && (
        <div className="card p-4">
          <h3 className="text-sm font-semibold mb-4">Email Server Overview</h3>
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-lg">
              <Info size={16} className="text-blue-600 flex-shrink-0" />
              <p className="text-blue-800">Configure email by selecting a domain in the Domains tab to view DNS records (SPF, DKIM, DMARC) and connection settings.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-50 rounded-lg p-4">
                <h4 className="font-semibold text-gray-700 mb-2">SMTP (Outgoing)</h4>
                <div className="space-y-1 text-gray-600">
                  <div className="flex justify-between"><span>Port 25</span><span className="text-gray-400">Standard</span></div>
                  <div className="flex justify-between"><span>Port 465</span><span className="text-gray-400">SSL/TLS</span></div>
                  <div className="flex justify-between"><span>Port 587</span><span className="text-gray-400">STARTTLS</span></div>
                </div>
              </div>
              <div className="bg-gray-50 rounded-lg p-4">
                <h4 className="font-semibold text-gray-700 mb-2">IMAP/POP3 (Incoming)</h4>
                <div className="space-y-1 text-gray-600">
                  <div className="flex justify-between"><span>IMAP 143</span><span className="text-gray-400">Standard</span></div>
                  <div className="flex justify-between"><span>IMAPS 993</span><span className="text-gray-400">SSL/TLS</span></div>
                  <div className="flex justify-between"><span>POP3S 995</span><span className="text-gray-400">SSL/TLS</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'domains' && (
        <div className="grid grid-cols-3 gap-4">
          <div className="card overflow-hidden">
            <div className="card-header"><h3 className="text-sm font-semibold">Email-Enabled Domains</h3></div>
            <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
              {domains.map(d => (
                <button key={d.id} onClick={() => loadDomainConfig(d.domain)}
                  className={`w-full text-left px-3 py-2 hover:bg-gray-50 ${selectedDomain === d.domain ? 'bg-blue-50 border-l-2 border-brand' : ''}`}>
                  <p className="text-sm font-medium truncate">{d.domain}</p>
                  <p className="text-xs text-gray-400">{d.username}</p>
                </button>
              ))}
            </div>
          </div>
          <div className="card col-span-2 p-4">
            {!domainConfig ? (
              <div className="text-center text-gray-400 py-8">Select a domain to view email configuration</div>
            ) : (
              <div className="space-y-4">
                <h3 className="font-semibold">{domainConfig.domain}</h3>
                <div className="space-y-2">
                  {[
                    { label: 'MX Record', value: domainConfig.mx_record, type: 'IN MX 10' },
                    { label: 'SPF Record', value: domainConfig.spf_record, type: 'IN TXT' },
                    { label: 'DMARC Record', value: domainConfig.dmarc_record, type: 'IN TXT (at _dmarc)' },
                  ].map(r => (
                    <div key={r.label} className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">{r.label} <span className="text-gray-400 normal-case font-normal">{r.type}</span></p>
                      <code className="text-xs text-gray-800 break-all">{r.value}</code>
                    </div>
                  ))}
                </div>
                <div className="bg-blue-50 rounded-lg p-3">
                  <p className="text-xs font-semibold text-blue-700 mb-2">Client Connection Settings</p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div><span className="text-gray-500">IMAP:</span> <code>{domainConfig.config?.imap?.host}:{domainConfig.config?.imap?.port}</code></div>
                    <div><span className="text-gray-500">SMTP:</span> <code>{domainConfig.config?.smtp?.host}:{domainConfig.config?.smtp?.port}</code></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="card">
          <div className="card-header">
            <h3 className="text-sm font-semibold">Mail Server Logs</h3>
            <button onClick={loadLogs} className="btn-ghost p-1"><RefreshCw size={13} /></button>
          </div>
          <pre className="p-4 text-xs font-mono text-gray-700 bg-gray-50 overflow-auto max-h-96 whitespace-pre-wrap">
            {logs || 'No logs available'}
          </pre>
        </div>
      )}
    </div>
  )
}
