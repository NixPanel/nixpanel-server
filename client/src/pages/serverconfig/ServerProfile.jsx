import { useState, useEffect } from 'react'
import { Server, Cpu, HardDrive, Network, RefreshCw, Clock } from 'lucide-react'
import api from '../../utils/api'

function InfoRow({ label, value }) {
  return (
    <div className="flex justify-between py-2 border-b border-gray-50 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm font-medium text-gray-900 text-right max-w-xs truncate" title={value}>{value || '—'}</span>
    </div>
  )
}

function Section({ title, icon: Icon, children }) {
  return (
    <div className="card">
      <div className="card-header">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Icon size={14} />
          {title}
        </h2>
      </div>
      <div className="px-4 pb-2">{children}</div>
    </div>
  )
}

function formatBytes(bytes) {
  if (!bytes) return '—'
  const gb = bytes / (1024 ** 3)
  if (gb >= 1) return `${gb.toFixed(1)} GB`
  const mb = bytes / (1024 ** 2)
  return `${mb.toFixed(0)} MB`
}

function formatUptime(seconds) {
  if (!seconds) return '—'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const parts = []
  if (d > 0) parts.push(`${d}d`)
  if (h > 0) parts.push(`${h}h`)
  parts.push(`${m}m`)
  return parts.join(' ')
}

export default function ServerProfile() {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchProfile = async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    try {
      const { data } = await api.get('/serverconfig/profile')
      setProfile(data)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => { fetchProfile() }, [])

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="py-16 text-center text-gray-400">
          <RefreshCw size={24} className="mx-auto mb-2 animate-spin" />
          <p className="text-sm">Loading server profile...</p>
        </div>
      </div>
    )
  }

  const p = profile || {}

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Server Profile</h1>
          <p className="text-sm text-gray-500">Read-only system information overview</p>
        </div>
        <button onClick={() => fetchProfile(true)} disabled={refreshing} className="btn-secondary flex items-center gap-1.5">
          <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* System Overview */}
      <Section title="System" icon={Server}>
        <InfoRow label="Hostname" value={p.hostname} />
        <InfoRow label="Operating System" value={p.os} />
        <InfoRow label="Kernel" value={p.kernel} />
        <InfoRow label="Architecture" value={p.arch} />
        <InfoRow label="Uptime" value={formatUptime(p.uptime)} />
        <InfoRow label="Boot Time" value={p.boot_time} />
        <InfoRow label="Node.js Version" value={p.node_version} />
      </Section>

      {/* CPU */}
      <Section title="CPU" icon={Cpu}>
        <InfoRow label="Model" value={p.cpu?.brand || p.cpu?.model} />
        <InfoRow label="Physical Cores" value={p.cpu?.physicalCores} />
        <InfoRow label="Logical Cores" value={p.cpu?.cores} />
        <InfoRow label="Speed" value={p.cpu?.speed ? `${p.cpu.speed} GHz` : null} />
        <InfoRow label="Current Load" value={p.cpu?.currentLoad != null ? `${Math.round(p.cpu.currentLoad)}%` : null} />
      </Section>

      {/* Memory */}
      <Section title="Memory" icon={HardDrive}>
        <InfoRow label="Total RAM" value={formatBytes(p.memory?.total)} />
        <InfoRow label="Used" value={formatBytes(p.memory?.used)} />
        <InfoRow label="Free" value={formatBytes(p.memory?.free)} />
        <InfoRow label="Usage" value={p.memory?.total ? `${Math.round((p.memory.used / p.memory.total) * 100)}%` : null} />
        <InfoRow label="Swap Total" value={formatBytes(p.memory?.swaptotal)} />
        <InfoRow label="Swap Used" value={formatBytes(p.memory?.swapused)} />
      </Section>

      {/* Disk */}
      {p.disks?.length > 0 && (
        <Section title="Disk" icon={HardDrive}>
          {p.disks.map((disk, i) => (
            <div key={i}>
              {i > 0 && <div className="border-t border-dashed border-gray-100 my-2" />}
              <InfoRow label="Mount" value={disk.mount} />
              <InfoRow label="Filesystem" value={disk.fs} />
              <InfoRow label="Size" value={formatBytes(disk.size)} />
              <InfoRow label="Used" value={`${formatBytes(disk.used)} (${disk.use}%)`} />
            </div>
          ))}
        </Section>
      )}

      {/* Network */}
      {p.network?.length > 0 && (
        <Section title="Network Interfaces" icon={Network}>
          {p.network.map((iface, i) => (
            <div key={i}>
              {i > 0 && <div className="border-t border-dashed border-gray-100 my-2" />}
              <InfoRow label="Interface" value={iface.iface} />
              <InfoRow label="IPv4" value={iface.ip4} />
              <InfoRow label="IPv6" value={iface.ip6} />
              <InfoRow label="MAC" value={iface.mac} />
            </div>
          ))}
        </Section>
      )}

      {/* Software Versions */}
      {(p.apache || p.nginx || p.mysql || p.php) && (
        <Section title="Software" icon={Server}>
          {p.apache && <InfoRow label="Apache" value={p.apache} />}
          {p.nginx && <InfoRow label="Nginx" value={p.nginx} />}
          {p.mysql && <InfoRow label="MySQL/MariaDB" value={p.mysql} />}
          {p.php && <InfoRow label="PHP" value={p.php} />}
        </Section>
      )}
    </div>
  )
}
