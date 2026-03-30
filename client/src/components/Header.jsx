import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Bell, LogOut, User, RefreshCw, ChevronRight, Settings } from 'lucide-react'

const BREADCRUMB_MAP = {
  '/': ['Dashboard'],
  '/accounts': ['Account Functions', 'List Accounts'],
  '/accounts/create': ['Account Functions', 'Create Account'],
  '/resellers': ['Resellers', 'Reseller Center'],
  '/dns': ['DNS Functions', 'DNS Zone Manager'],
  '/email': ['Email', 'Email Configuration'],
  '/webserver': ['Service Configuration', 'Web Server'],
  '/php': ['Service Configuration', 'PHP Manager'],
  '/security': ['Security Center', 'Security Overview'],
  '/backup': ['Backup', 'Backup Manager'],
  '/ip': ['Network', 'IP Address Manager'],
  '/packages': ['Account Functions', 'Packages / Plans'],
  '/services': ['Overview', 'Service Status'],
  '/settings': ['Server Configuration', 'Settings'],
}

export default function Header() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [showUser, setShowUser] = useState(false)

  const breadcrumbs = BREADCRUMB_MAP[location.pathname] || ['NixPanel Server']

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between flex-shrink-0">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1 text-sm">
        <span className="text-gray-400 font-medium">NixPanel Server</span>
        {breadcrumbs.map((crumb, i) => (
          <span key={i} className="flex items-center gap-1">
            <ChevronRight size={13} className="text-gray-300" />
            <span className={i === breadcrumbs.length - 1 ? 'text-gray-800 font-medium' : 'text-gray-400'}>
              {crumb}
            </span>
          </span>
        ))}
      </nav>

      {/* Right actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => window.location.reload()}
          className="p-1.5 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          title="Refresh"
        >
          <RefreshCw size={15} />
        </button>

        <button className="p-1.5 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors relative">
          <Bell size={15} />
        </button>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setShowUser(!showUser)}
            className="flex items-center gap-2 pl-2 pr-1 py-1 rounded hover:bg-gray-100 transition-colors"
          >
            <div className="w-6 h-6 bg-brand rounded-full flex items-center justify-center">
              <User size={12} className="text-white" />
            </div>
            <span className="text-sm font-medium text-gray-700">{user?.username}</span>
          </button>

          {showUser && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowUser(false)} />
              <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-lg border border-gray-200 shadow-lg z-20 py-1">
                <div className="px-3 py-2 border-b border-gray-100">
                  <p className="text-sm font-medium text-gray-800">{user?.username}</p>
                  <p className="text-xs text-gray-500">{user?.email}</p>
                </div>
                <button
                  onClick={() => { setShowUser(false); navigate('/settings') }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                >
                  <Settings size={14} />
                  Settings
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
