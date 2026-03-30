import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Accounts from './pages/Accounts'
import CreateAccount from './pages/CreateAccount'
import Resellers from './pages/Resellers'
import DNS from './pages/DNS'
import Email from './pages/Email'
import WebServer from './pages/WebServer'
import PHP from './pages/PHP'
import Security from './pages/Security'
import Backup from './pages/Backup'
import IP from './pages/IP'
import Packages from './pages/Packages'
import Services from './pages/Services'
import Settings from './pages/Settings'
import BasicSetup from './pages/serverconfig/BasicSetup'
import ChangePassword from './pages/serverconfig/ChangePassword'
import ServerTime from './pages/serverconfig/ServerTime'
import TweakSettings from './pages/serverconfig/TweakSettings'
import Terminal from './pages/serverconfig/Terminal'
import ServerProfile from './pages/serverconfig/ServerProfile'
import QuotaSetup from './pages/serverconfig/QuotaSetup'
import ServerCron from './pages/serverconfig/ServerCron'
import UpdatePreferences from './pages/serverconfig/UpdatePreferences'
import Statistics from './pages/serverconfig/Statistics'
import Hostname from './pages/networking/Hostname'
import Resolver from './pages/networking/Resolver'

function ProtectedLayout({ children }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-sidebar">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sidebar-text">Loading NixPanel Server...</p>
        </div>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 overflow-y-auto bg-gray-50 p-6">
          {children}
        </main>
      </div>
    </div>
  )
}

function AppRoutes() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/" element={<ProtectedLayout><Dashboard /></ProtectedLayout>} />
      <Route path="/accounts" element={<ProtectedLayout><Accounts /></ProtectedLayout>} />
      <Route path="/accounts/create" element={<ProtectedLayout><CreateAccount /></ProtectedLayout>} />
      <Route path="/resellers" element={<ProtectedLayout><Resellers /></ProtectedLayout>} />
      <Route path="/dns" element={<ProtectedLayout><DNS /></ProtectedLayout>} />
      <Route path="/email" element={<ProtectedLayout><Email /></ProtectedLayout>} />
      <Route path="/webserver" element={<ProtectedLayout><WebServer /></ProtectedLayout>} />
      <Route path="/php" element={<ProtectedLayout><PHP /></ProtectedLayout>} />
      <Route path="/security" element={<ProtectedLayout><Security /></ProtectedLayout>} />
      <Route path="/backup" element={<ProtectedLayout><Backup /></ProtectedLayout>} />
      <Route path="/ip" element={<ProtectedLayout><IP /></ProtectedLayout>} />
      <Route path="/packages" element={<ProtectedLayout><Packages /></ProtectedLayout>} />
      <Route path="/services" element={<ProtectedLayout><Services /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><Settings /></ProtectedLayout>} />
      <Route path="/serverconfig/setup" element={<ProtectedLayout><BasicSetup /></ProtectedLayout>} />
      <Route path="/serverconfig/basic" element={<ProtectedLayout><BasicSetup /></ProtectedLayout>} />
      <Route path="/serverconfig/password" element={<ProtectedLayout><ChangePassword /></ProtectedLayout>} />
      <Route path="/serverconfig/time" element={<ProtectedLayout><ServerTime /></ProtectedLayout>} />
      <Route path="/serverconfig/tweak" element={<ProtectedLayout><TweakSettings /></ProtectedLayout>} />
      <Route path="/serverconfig/terminal" element={<ProtectedLayout><Terminal /></ProtectedLayout>} />
      <Route path="/serverconfig/profile" element={<ProtectedLayout><ServerProfile /></ProtectedLayout>} />
      <Route path="/serverconfig/quota" element={<ProtectedLayout><QuotaSetup /></ProtectedLayout>} />
      <Route path="/serverconfig/cron" element={<ProtectedLayout><ServerCron /></ProtectedLayout>} />
      <Route path="/serverconfig/updates" element={<ProtectedLayout><UpdatePreferences /></ProtectedLayout>} />
      <Route path="/serverconfig/stats" element={<ProtectedLayout><Statistics /></ProtectedLayout>} />
      <Route path="/networking/hostname" element={<ProtectedLayout><Hostname /></ProtectedLayout>} />
      <Route path="/networking/resolver" element={<ProtectedLayout><Resolver /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
