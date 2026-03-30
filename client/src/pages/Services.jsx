import { useState, useEffect } from 'react'
import { RefreshCw, Play, Square, RotateCcw, CheckCircle, XCircle, AlertCircle } from 'lucide-react'
import api from '../utils/api'

function ServiceRow({ serviceKey, service, onAction, loading }) {
  const icons = {
    apache: '🌐', nginx: '🌐', mysql: '🗄️', postfix: '📧',
    dovecot: '📬', named: '🔍', sshd: '🔐', fail2ban: '🛡️',
    firewalld: '🔥', cron: '⏱️', php_fpm: '🐘', memcached: '💾', redis: '⚡'
  }

  return (
    <tr>
      <td>
        <span className="text-2xl">{icons[serviceKey] || '⚙️'}</span>
      </td>
      <td>
        <div className="font-medium">{service.name}</div>
        <div className="text-xs text-gray-400 font-mono">{service.unit}</div>
      </td>
      <td>
        {service.active ? (
          <span className="badge-green flex items-center gap-1 w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
            Running
          </span>
        ) : service.status === 'unknown' ? (
          <span className="badge-gray flex items-center gap-1 w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
            Unknown
          </span>
        ) : (
          <span className="badge-red flex items-center gap-1 w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            Stopped
          </span>
        )}
      </td>
      <td>
        <span className={service.enabled ? 'badge-blue' : 'badge-gray'}>
          {service.enabled ? 'Enabled' : 'Disabled'}
        </span>
      </td>
      <td>
        <div className="flex items-center gap-1">
          {!service.active && (
            <button
              onClick={() => onAction(serviceKey, 'start')}
              disabled={loading}
              className="btn-success text-xs py-1"
            >
              <Play size={11} /> Start
            </button>
          )}
          {service.active && (
            <>
              <button
                onClick={() => onAction(serviceKey, 'restart')}
                disabled={loading}
                className="btn-secondary text-xs py-1"
              >
                <RotateCcw size={11} /> Restart
              </button>
              {serviceKey !== 'sshd' && (
                <button
                  onClick={() => onAction(serviceKey, 'stop')}
                  disabled={loading}
                  className="btn-danger text-xs py-1"
                >
                  <Square size={11} /> Stop
                </button>
              )}
            </>
          )}
          {service.active && (
            <button
              onClick={() => onAction(serviceKey, 'reload')}
              disabled={loading}
              className="btn-ghost text-xs py-1"
            >
              <RefreshCw size={11} /> Reload
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

export default function Services() {
  const [services, setServices] = useState(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)

  const load = async () => {
    try {
      const { data } = await api.get('/services')
      setServices(data)
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => { load() }, [])

  const handleAction = async (serviceKey, action) => {
    if (action === 'stop' && !confirm(`Stop ${services[serviceKey]?.name}? This will interrupt service.`)) return
    setLoading(true)
    setMessage(null)
    try {
      const { data } = await api.post(`/services/${serviceKey}/${action}`)
      setMessage({ type: 'success', text: data.message })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || `Failed to ${action} service` })
    } finally {
      setLoading(false)
    }
  }

  const activeCount = services ? Object.values(services).filter(s => s.active).length : 0
  const totalCount = services ? Object.keys(services).length : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Service Manager</h1>
          <p className="text-sm text-gray-500">
            {services ? `${activeCount} of ${totalCount} services running` : 'Loading...'}
          </p>
        </div>
        <button onClick={load} className="btn-secondary">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${
          message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {message.type === 'success' ? <CheckCircle size={14} /> : <XCircle size={14} />}
          {message.text}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table-auto w-full">
            <thead>
              <tr>
                <th className="w-12"></th>
                <th>Service</th>
                <th>Status</th>
                <th>Boot</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!services ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-gray-400">
                    <RefreshCw size={20} className="animate-spin mx-auto mb-2" />
                    Loading services...
                  </td>
                </tr>
              ) : (
                Object.entries(services).map(([key, svc]) => (
                  <ServiceRow
                    key={key}
                    serviceKey={key}
                    service={svc}
                    onAction={handleAction}
                    loading={loading}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">⚠️ Safety Notes</h3>
        <ul className="text-xs text-gray-600 space-y-1 list-disc list-inside">
          <li>Stopping SSH (sshd) is disabled to prevent losing access to your server.</li>
          <li>Stopping Apache or Nginx will take down all hosted websites.</li>
          <li>Stopping Postfix or Dovecot will interrupt email delivery.</li>
          <li>Use "Reload" instead of "Restart" when possible to avoid downtime.</li>
        </ul>
      </div>
    </div>
  )
}
