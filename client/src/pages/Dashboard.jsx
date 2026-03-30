import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Cpu, MemoryStick, HardDrive, Users, Globe,
  Activity, Shield, BarChart3, Plus, RefreshCw,
  Database, Clock, AlertTriangle
} from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import StatCard from '../components/StatCard'
import ServiceStatusGrid from '../components/ServiceStatus'
import api from '../utils/api'

function formatBytes(bytes, decimals = 1) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [services, setServices] = useState(null)
  const [auditLog, setAuditLog] = useState([])
  const [serviceLoading, setServiceLoading] = useState(false)
  const [cpuHistory, setCpuHistory] = useState([])
  const [memHistory, setMemHistory] = useState([])
  const wsRef = useRef(null)
  const tickRef = useRef(0)

  useEffect(() => {
    // Initial data load
    Promise.all([
      api.get('/system/stats'),
      api.get('/services'),
      api.get('/system/audit?limit=10'),
    ]).then(([statsRes, svcRes, auditRes]) => {
      setStats(statsRes.data)
      setServices(svcRes.data)
      setAuditLog(auditRes.data.logs || [])
    }).catch(console.error)

    // WebSocket for live stats
    const token = localStorage.getItem('accessToken')
    const wsUrl = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws?token=${token}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.type === 'stats') {
          tickRef.current++
          const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          setCpuHistory(prev => [...prev.slice(-29), { time: t, value: msg.cpu }])
          setMemHistory(prev => [...prev.slice(-29), { time: t, value: msg.memory?.usedPercent || 0 }])
          setStats(prev => prev ? { ...prev, cpu: { ...prev.cpu, usage: msg.cpu }, memory: { ...prev.memory, ...msg.memory } } : prev)
        }
      } catch {}
    }

    return () => ws.close()
  }, [])

  const handleServiceAction = async (serviceKey, action) => {
    setServiceLoading(true)
    try {
      await api.post(`/services/${serviceKey}/${action}`)
      const { data } = await api.get('/services')
      setServices(data)
    } catch (err) {
      alert(err.response?.data?.error || 'Service action failed')
    } finally {
      setServiceLoading(false)
    }
  }

  const primaryDisk = stats?.disk?.find(d => d.mount === '/') || stats?.disk?.[0]

  return (
    <div className="space-y-6">
      {/* Page title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Server Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Real-time server overview</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/accounts/create')} className="btn-primary">
            <Plus size={14} /> Create Account
          </button>
          <button onClick={() => navigate('/backup')} className="btn-secondary">
            <HardDrive size={14} /> Run Backup
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="CPU Usage"
          value={stats ? `${stats.cpu?.usage || 0}%` : '—'}
          subtitle={`${stats?.cpu?.cores || 0} cores`}
          icon={Cpu}
          color="blue"
          trend={stats?.cpu?.usage}
        />
        <StatCard
          title="Memory"
          value={stats ? `${stats.memory?.usedPercent || 0}%` : '—'}
          subtitle={stats ? formatBytes(stats.memory?.used) + ' / ' + formatBytes(stats.memory?.total) : '—'}
          icon={MemoryStick}
          color="purple"
          trend={stats?.memory?.usedPercent}
        />
        <StatCard
          title="Disk Usage"
          value={primaryDisk ? `${primaryDisk.usePercent}%` : '—'}
          subtitle={primaryDisk ? formatBytes(primaryDisk.used) + ' / ' + formatBytes(primaryDisk.size) : '—'}
          icon={HardDrive}
          color="amber"
          trend={primaryDisk?.usePercent}
        />
        <StatCard
          title="Uptime"
          value={stats ? formatUptime(stats.uptime) : '—'}
          subtitle="System uptime"
          icon={Clock}
          color="green"
        />
      </div>

      {/* Account stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Accounts"
          value={stats?.accounts?.total ?? '—'}
          subtitle={`${stats?.accounts?.active ?? 0} active`}
          icon={Users}
          color="blue"
        />
        <StatCard
          title="Suspended"
          value={stats?.accounts?.suspended ?? '—'}
          subtitle="accounts"
          icon={Users}
          color="amber"
        />
        <StatCard
          title="Domains Hosted"
          value={stats?.domains ?? '—'}
          subtitle="DNS zones"
          icon={Globe}
          color="purple"
        />
        <StatCard
          title="Network I/O"
          value={stats?.network?.[0] ? formatBytes(stats.network[0].rxSec) + '/s' : '—'}
          subtitle="incoming"
          icon={Activity}
          color="green"
        />
      </div>

      {/* Charts + Services */}
      <div className="grid grid-cols-3 gap-4">
        {/* CPU Chart */}
        <div className="card col-span-2">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-gray-700">CPU & Memory History</h2>
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Live
            </span>
          </div>
          <div className="p-4 h-48">
            {cpuHistory.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cpuHistory.map((c, i) => ({ ...c, mem: memHistory[i]?.value }))}>
                  <defs>
                    <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1e6eb5" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#1e6eb5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="memGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickLine={false} tickFormatter={v => `${v}%`} width={35} />
                  <Tooltip
                    formatter={(value, name) => [`${value}%`, name === 'value' ? 'CPU' : 'Memory']}
                    contentStyle={{ fontSize: 12, borderRadius: 6 }}
                  />
                  <Area type="monotone" dataKey="value" stroke="#1e6eb5" fill="url(#cpuGrad)" strokeWidth={2} dot={false} name="CPU" />
                  <Area type="monotone" dataKey="mem" stroke="#7c3aed" fill="url(#memGrad)" strokeWidth={2} dot={false} name="Memory" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                Collecting data...
              </div>
            )}
          </div>
        </div>

        {/* Service Status */}
        <div className="card">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-gray-700">Services</h2>
            <button onClick={() => navigate('/services')} className="text-xs text-brand hover:underline">
              Manage →
            </button>
          </div>
          <div className="overflow-y-auto max-h-64">
            {services ? (
              <ServiceStatusGrid
                services={Object.fromEntries(
                  Object.entries(services).filter(([k]) =>
                    ['apache', 'nginx', 'mysql', 'postfix', 'dovecot', 'named', 'sshd', 'fail2ban'].includes(k)
                  )
                )}
                onAction={handleServiceAction}
                loading={serviceLoading}
              />
            ) : (
              <div className="p-4 text-center text-gray-400 text-sm">Loading...</div>
            )}
          </div>
        </div>
      </div>

      {/* Quick actions + Audit Log */}
      <div className="grid grid-cols-3 gap-4">
        {/* Quick Actions */}
        <div className="card">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-gray-700">Quick Actions</h2>
          </div>
          <div className="p-3 grid grid-cols-2 gap-2">
            {[
              { label: 'Create Account', path: '/accounts/create', icon: Plus, color: 'btn-primary' },
              { label: 'DNS Manager', path: '/dns', icon: Globe, color: 'btn-secondary' },
              { label: 'Security', path: '/security', icon: Shield, color: 'btn-secondary' },
              { label: 'Run Backup', path: '/backup', icon: HardDrive, color: 'btn-secondary' },
              { label: 'PHP Manager', path: '/php', icon: Database, color: 'btn-secondary' },
              { label: 'Services', path: '/services', icon: Activity, color: 'btn-secondary' },
            ].map(action => (
              <button
                key={action.path}
                onClick={() => navigate(action.path)}
                className={`${action.color} w-full justify-start text-xs py-2`}
              >
                <action.icon size={13} />
                {action.label}
              </button>
            ))}
          </div>
        </div>

        {/* Recent Audit Log */}
        <div className="card col-span-2">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-gray-700">Recent Activity</h2>
            <button onClick={() => navigate('/settings')} className="text-xs text-brand hover:underline">
              View all →
            </button>
          </div>
          <div className="overflow-auto max-h-52">
            {auditLog.length > 0 ? (
              <table className="table-auto w-full">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLog.map(log => (
                    <tr key={log.id}>
                      <td className="text-gray-400 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleTimeString()}
                      </td>
                      <td className="font-medium">{log.admin_user}</td>
                      <td>
                        <span className="badge-blue">{log.action}</span>
                      </td>
                      <td className="text-gray-500">{log.target_type} {log.target_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-4 text-center text-gray-400 text-sm">No recent activity</div>
            )}
          </div>
        </div>
      </div>

      {/* Disk usage */}
      {stats?.disk && stats.disk.length > 1 && (
        <div className="card">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-gray-700">Disk Partitions</h2>
          </div>
          <div className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.disk.map((d, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between text-xs text-gray-600">
                  <span className="font-medium truncate">{d.mount}</span>
                  <span className="text-gray-400">{d.usePercent}%</span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${d.usePercent > 90 ? 'bg-red-500' : d.usePercent > 70 ? 'bg-amber-500' : 'bg-brand'}`}
                    style={{ width: `${d.usePercent}%` }}
                  />
                </div>
                <div className="text-xs text-gray-400">
                  {formatBytes(d.used)} / {formatBytes(d.size)} · {d.fs}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
