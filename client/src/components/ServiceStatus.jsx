import { CheckCircle, XCircle, AlertCircle, RefreshCw } from 'lucide-react'

const SERVICE_ICONS = {
  apache: '🌐', nginx: '🌐', mysql: '🗄️', postfix: '📧',
  dovecot: '📬', named: '🔍', sshd: '🔐', fail2ban: '🛡️',
  firewalld: '🔥', php_fpm: '🐘', redis: '⚡', memcached: '💾',
}

function StatusDot({ active, status }) {
  if (active) return <span className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
  if (status === 'unknown') return <span className="w-2 h-2 rounded-full bg-gray-400 flex-shrink-0" />
  return <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
}

export function ServiceStatusRow({ serviceKey, service, onAction, loading }) {
  return (
    <div className="flex items-center justify-between py-2 px-3 hover:bg-gray-50 rounded">
      <div className="flex items-center gap-2 min-w-0">
        <StatusDot active={service.active} status={service.status} />
        <span className="text-lg">{SERVICE_ICONS[serviceKey] || '⚙️'}</span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-800 truncate">{service.name}</p>
          <p className={`text-xs ${service.active ? 'text-green-600' : 'text-red-500'}`}>
            {service.active ? 'Running' : service.status || 'Stopped'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0 ml-2">
        {service.active ? (
          <button
            onClick={() => onAction(serviceKey, 'restart')}
            disabled={loading}
            className="btn-ghost py-1 px-2 text-xs"
          >
            <RefreshCw size={11} />
            Restart
          </button>
        ) : (
          <button
            onClick={() => onAction(serviceKey, 'start')}
            disabled={loading}
            className="btn-success py-1 px-2 text-xs"
          >
            Start
          </button>
        )}
      </div>
    </div>
  )
}

export default function ServiceStatusGrid({ services, onAction, loading }) {
  if (!services) return null
  return (
    <div className="divide-y divide-gray-100">
      {Object.entries(services).map(([key, svc]) => (
        <ServiceStatusRow
          key={key}
          serviceKey={key}
          service={svc}
          onAction={onAction}
          loading={loading}
        />
      ))}
    </div>
  )
}
