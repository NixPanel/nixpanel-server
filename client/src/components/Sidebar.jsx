import { useState, useCallback } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, Users, UserCheck, Globe, Mail, Server,
  Code2, Shield, HardDrive, Network, Package, Wrench,
  Settings, ChevronDown, ChevronRight, Search, Terminal,
  Activity, Database, Lock, RefreshCw, Clock, Sliders,
  KeyRound, MonitorPlay, BarChart2, CalendarClock, ScrollText
} from 'lucide-react'

const NAV_SECTIONS = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/', icon: LayoutDashboard, exact: true },
      { label: 'Service Status', path: '/services', icon: Activity },
    ],
  },
  {
    id: 'accounts',
    label: 'Account Functions',
    items: [
      { label: 'List Accounts', path: '/accounts', icon: Users },
      { label: 'Create Account', path: '/accounts/create', icon: Users },
      { label: 'Packages / Plans', path: '/packages', icon: Package },
    ],
  },
  {
    id: 'resellers',
    label: 'Resellers',
    items: [
      { label: 'Reseller Center', path: '/resellers', icon: UserCheck },
    ],
  },
  {
    id: 'dns',
    label: 'DNS Functions',
    items: [
      { label: 'DNS Zone Manager', path: '/dns', icon: Globe },
    ],
  },
  {
    id: 'email',
    label: 'Email',
    items: [
      { label: 'Email Configuration', path: '/email', icon: Mail },
    ],
  },
  {
    id: 'security',
    label: 'Security Center',
    items: [
      { label: 'Security Overview', path: '/security', icon: Shield },
    ],
  },
  {
    id: 'software',
    label: 'Service Configuration',
    items: [
      { label: 'Web Server Config', path: '/webserver', icon: Server },
      { label: 'PHP Manager', path: '/php', icon: Code2 },
    ],
  },
  {
    id: 'network',
    label: 'Network',
    items: [
      { label: 'IP Address Manager', path: '/ip', icon: Network },
    ],
  },
  {
    id: 'backup',
    label: 'Backup',
    items: [
      { label: 'Backup Manager', path: '/backup', icon: HardDrive },
    ],
  },
  {
    id: 'networking',
    label: 'Networking Setup',
    items: [
      { label: 'Change Hostname', path: '/networking/hostname', icon: Server },
      { label: 'Resolver Configuration', path: '/networking/resolver', icon: Globe },
    ],
  },
  {
    id: 'server',
    label: 'Server Configuration',
    items: [
      { label: 'Basic Setup', path: '/serverconfig/basic', icon: Settings },
      { label: 'Server Profile', path: '/serverconfig/profile', icon: Server },
      { label: 'Change Root Password', path: '/serverconfig/password', icon: KeyRound },
      { label: 'Server Time', path: '/serverconfig/time', icon: Clock },
      { label: 'Tweak Settings', path: '/serverconfig/tweak', icon: Sliders },
      { label: 'Terminal', path: '/serverconfig/terminal', icon: Terminal },
      { label: 'Quota Setup', path: '/serverconfig/quota', icon: HardDrive },
      { label: 'Cron Jobs', path: '/serverconfig/cron', icon: CalendarClock },
      { label: 'Update Preferences', path: '/serverconfig/updates', icon: RefreshCw },
      { label: 'Statistics Software', path: '/serverconfig/stats', icon: BarChart2 },
      { label: 'Server Settings', path: '/settings', icon: Wrench },
    ],
  },
]

function SectionLabel({ label, isOpen, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center justify-between px-3 py-1.5 mt-2 group"
    >
      <span className="text-xs font-semibold uppercase tracking-wider text-sidebar-heading">
        {label}
      </span>
      {isOpen ? (
        <ChevronDown size={12} className="text-sidebar-heading" />
      ) : (
        <ChevronRight size={12} className="text-sidebar-heading" />
      )}
    </button>
  )
}

function NavItem({ item }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.path}
      end={item.exact}
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-3 py-1.5 rounded mx-1 text-sm transition-colors duration-100 ${
          isActive
            ? 'bg-sidebar-active text-white font-medium'
            : 'text-sidebar-text hover:bg-sidebar-hover hover:text-white'
        }`
      }
    >
      <Icon size={15} className="flex-shrink-0" />
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

export default function Sidebar() {
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const location = useLocation()

  const toggleSection = useCallback((id) => {
    setCollapsed(prev => ({ ...prev, [id]: !prev[id] }))
  }, [])

  const filteredSections = search
    ? NAV_SECTIONS.map(section => ({
        ...section,
        items: section.items.filter(item =>
          item.label.toLowerCase().includes(search.toLowerCase())
        ),
      })).filter(s => s.items.length > 0)
    : NAV_SECTIONS

  return (
    <aside className="w-56 flex-shrink-0 bg-sidebar flex flex-col h-full overflow-hidden">
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-4 border-b border-sidebar-border">
        <div className="w-8 h-8 bg-brand rounded flex items-center justify-center flex-shrink-0">
          <Terminal size={16} className="text-white" />
        </div>
        <div className="min-w-0">
          <div className="text-white font-bold text-sm leading-tight">NixPanel</div>
          <div className="text-sidebar-heading text-xs">Server Manager</div>
        </div>
      </div>

      {/* Search */}
      <div className="px-2 py-2 border-b border-sidebar-border">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sidebar-heading" />
          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-sidebar-hover text-sidebar-text placeholder-sidebar-heading rounded text-xs pl-7 pr-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-brand"
          />
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2 space-y-0.5">
        {filteredSections.map(section => (
          <div key={section.id}>
            {!search && (
              <SectionLabel
                label={section.label}
                isOpen={!collapsed[section.id]}
                onClick={() => toggleSection(section.id)}
              />
            )}
            {(search || !collapsed[section.id]) && (
              <div className="mt-0.5 space-y-0.5">
                {section.items.map(item => (
                  <NavItem key={item.path} item={item} />
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-sidebar-border">
        <div className="text-xs text-sidebar-heading text-center">
          NixPanel Server v1.0.0
        </div>
      </div>
    </aside>
  )
}
