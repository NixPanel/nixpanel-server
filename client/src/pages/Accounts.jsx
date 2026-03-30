import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Search, RefreshCw, ChevronDown, MoreVertical,
  Users, Filter, CheckSquare
} from 'lucide-react'
import api from '../utils/api'

const STATUS_BADGE = {
  active: 'badge-green',
  suspended: 'badge-yellow',
  terminated: 'badge-red',
}

function formatMB(mb) {
  if (!mb) return '0 MB'
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`
  return `${mb} MB`
}

function UsageBar({ used, limit }) {
  const pct = limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0
  const color = pct > 90 ? 'bg-red-500' : pct > 70 ? 'bg-amber-500' : 'bg-blue-500'
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-gray-500 w-8 text-right">{limit > 0 ? `${pct}%` : '∞'}</span>
    </div>
  )
}

export default function Accounts() {
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState([])
  const [pagination, setPagination] = useState({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selected, setSelected] = useState(new Set())
  const [page, setPage] = useState(1)
  const [actionLoading, setActionLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page, limit: 25 })
      if (search) params.set('search', search)
      if (statusFilter) params.set('status', statusFilter)
      const { data } = await api.get(`/accounts?${params}`)
      setAccounts(data.accounts)
      setPagination(data.pagination)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter])

  useEffect(() => {
    const t = setTimeout(load, search ? 400 : 0)
    return () => clearTimeout(t)
  }, [load])

  const handleAction = async (accountId, action) => {
    if (action === 'terminate' && !confirm('Are you sure you want to terminate this account? This cannot be undone.')) return
    setActionLoading(true)
    try {
      await api.post(`/accounts/${accountId}/${action}`)
      await load()
    } catch (err) {
      alert(err.response?.data?.error || `Failed to ${action} account`)
    } finally {
      setActionLoading(false)
    }
  }

  const handleBulkAction = async (action) => {
    if (selected.size === 0) return
    if (action === 'terminate' && !confirm(`Terminate ${selected.size} accounts?`)) return
    setActionLoading(true)
    try {
      await api.post('/accounts/bulk', { ids: Array.from(selected), action })
      setSelected(new Set())
      await load()
    } catch (err) {
      alert(err.response?.data?.error || 'Bulk action failed')
    } finally {
      setActionLoading(false)
    }
  }

  const toggleSelect = (id) => {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selected.size === accounts.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(accounts.map(a => a.id)))
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Hosting Accounts</h1>
          <p className="text-sm text-gray-500">Manage all hosting accounts on this server</p>
        </div>
        <button onClick={() => navigate('/accounts/create')} className="btn-primary">
          <Plus size={14} /> Create Account
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="p-3 flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-48">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              className="form-input pl-8 py-1.5"
              placeholder="Search accounts, domains..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }}
            />
          </div>
          <select
            className="form-select py-1.5 w-36"
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="terminated">Terminated</option>
          </select>
          <button onClick={load} className="btn-ghost py-1.5">
            <RefreshCw size={13} />
          </button>

          {selected.size > 0 && (
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-sm text-gray-600">{selected.size} selected</span>
              <button onClick={() => handleBulkAction('suspend')} className="btn-warning text-xs py-1">Suspend</button>
              <button onClick={() => handleBulkAction('unsuspend')} className="btn-success text-xs py-1">Unsuspend</button>
              <button onClick={() => handleBulkAction('terminate')} className="btn-danger text-xs py-1">Terminate</button>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table-auto w-full">
            <thead>
              <tr>
                <th className="w-8">
                  <input
                    type="checkbox"
                    checked={selected.size === accounts.length && accounts.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded"
                  />
                </th>
                <th>Username</th>
                <th>Domain</th>
                <th>Package</th>
                <th>Disk</th>
                <th>Bandwidth</th>
                <th>Status</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-gray-400">
                    <RefreshCw size={20} className="animate-spin mx-auto mb-2" />
                    Loading accounts...
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-gray-400">
                    <Users size={32} className="mx-auto mb-2 opacity-30" />
                    No accounts found
                  </td>
                </tr>
              ) : accounts.map(account => (
                <tr key={account.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.has(account.id)}
                      onChange={() => toggleSelect(account.id)}
                      className="rounded"
                    />
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{account.username}</div>
                    <div className="text-xs text-gray-400">{account.email}</div>
                  </td>
                  <td>
                    <a href={`http://${account.domain}`} target="_blank" rel="noreferrer"
                      className="text-brand hover:underline text-sm">
                      {account.domain}
                    </a>
                  </td>
                  <td className="text-gray-600">{account.package_name || '—'}</td>
                  <td className="w-28">
                    <div className="text-xs text-gray-500 mb-1">
                      {formatMB(account.disk_used_mb)} / {account.disk_limit_mb > 0 ? formatMB(account.disk_limit_mb) : '∞'}
                    </div>
                    <UsageBar used={account.disk_used_mb} limit={account.disk_limit_mb} />
                  </td>
                  <td className="w-28">
                    <div className="text-xs text-gray-500 mb-1">
                      {formatMB(account.bandwidth_used_mb)} / {account.bandwidth_limit_mb > 0 ? formatMB(account.bandwidth_limit_mb) : '∞'}
                    </div>
                    <UsageBar used={account.bandwidth_used_mb} limit={account.bandwidth_limit_mb} />
                  </td>
                  <td>
                    <span className={STATUS_BADGE[account.status] || 'badge-gray'}>
                      {account.status}
                    </span>
                  </td>
                  <td className="text-gray-400 text-xs whitespace-nowrap">
                    {new Date(account.created_at).toLocaleDateString()}
                  </td>
                  <td>
                    <AccountActions account={account} onAction={handleAction} loading={actionLoading} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-sm">
            <span className="text-gray-500">
              Showing {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="btn-ghost py-1 px-2 text-xs disabled:opacity-30"
              >
                ← Prev
              </button>
              <button
                onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
                disabled={page === pagination.pages}
                className="btn-ghost py-1 px-2 text-xs disabled:opacity-30"
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function AccountActions({ account, onAction, loading }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} disabled={loading} className="btn-ghost p-1">
        <MoreVertical size={14} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 w-36 bg-white rounded-lg border border-gray-200 shadow-lg py-1">
            {account.status === 'active' && (
              <button onClick={() => { setOpen(false); onAction(account.id, 'suspend') }}
                className="w-full text-left px-3 py-1.5 text-sm text-amber-600 hover:bg-amber-50">
                Suspend
              </button>
            )}
            {account.status === 'suspended' && (
              <button onClick={() => { setOpen(false); onAction(account.id, 'unsuspend') }}
                className="w-full text-left px-3 py-1.5 text-sm text-green-600 hover:bg-green-50">
                Unsuspend
              </button>
            )}
            {account.status !== 'terminated' && (
              <button onClick={() => { setOpen(false); onAction(account.id, 'terminate') }}
                className="w-full text-left px-3 py-1.5 text-sm text-red-600 hover:bg-red-50">
                Terminate
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
