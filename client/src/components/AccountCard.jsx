import { useNavigate } from 'react-router-dom'
import { Globe, Mail, Package, HardDrive, MoreVertical } from 'lucide-react'
import { useState } from 'react'

function UsageBar({ used, limit, label }) {
  const pct = limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0
  const color = pct > 90 ? 'bg-red-500' : pct > 70 ? 'bg-amber-500' : 'bg-blue-500'
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-500 mb-0.5">
        <span>{label}</span>
        <span>{limit > 0 ? `${pct}%` : '∞'}</span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

const STATUS_BADGE = {
  active: 'badge-green',
  suspended: 'badge-yellow',
  terminated: 'badge-red',
}

export default function AccountCard({ account, onSuspend, onUnsuspend, onTerminate }) {
  const [menu, setMenu] = useState(false)
  const navigate = useNavigate()

  return (
    <div className="card hover:shadow-md transition-shadow">
      <div className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-gray-900 text-sm">{account.username}</h3>
              <span className={STATUS_BADGE[account.status] || 'badge-gray'}>
                {account.status}
              </span>
            </div>
            <div className="flex items-center gap-1 mt-0.5 text-xs text-gray-500">
              <Globe size={11} />
              <span className="truncate">{account.domain}</span>
            </div>
          </div>
          <div className="relative ml-2">
            <button
              onClick={() => setMenu(!menu)}
              className="p-1 rounded hover:bg-gray-100 text-gray-400"
            >
              <MoreVertical size={15} />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="absolute right-0 top-full mt-1 w-36 bg-white rounded-lg border border-gray-200 shadow-lg z-20 py-1">
                  <button
                    onClick={() => { setMenu(false); navigate(`/accounts`) }}
                    className="w-full text-left px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    View Details
                  </button>
                  {account.status === 'active' ? (
                    <button
                      onClick={() => { setMenu(false); onSuspend?.(account) }}
                      className="w-full text-left px-3 py-1.5 text-sm text-amber-600 hover:bg-amber-50"
                    >
                      Suspend
                    </button>
                  ) : account.status === 'suspended' ? (
                    <button
                      onClick={() => { setMenu(false); onUnsuspend?.(account) }}
                      className="w-full text-left px-3 py-1.5 text-sm text-green-600 hover:bg-green-50"
                    >
                      Unsuspend
                    </button>
                  ) : null}
                  <button
                    onClick={() => { setMenu(false); onTerminate?.(account) }}
                    className="w-full text-left px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                  >
                    Terminate
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <UsageBar
            used={account.disk_used_mb}
            limit={account.disk_limit_mb}
            label="Disk"
          />
          <UsageBar
            used={account.bandwidth_used_mb}
            limit={account.bandwidth_limit_mb}
            label="Bandwidth"
          />
        </div>

        <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-1">
            <Package size={11} />
            <span>{account.package_name || 'custom'}</span>
          </div>
          <div className="flex items-center gap-1">
            <Mail size={11} />
            <span className="truncate max-w-24">{account.email}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
