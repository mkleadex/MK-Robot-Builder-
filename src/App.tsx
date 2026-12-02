import { Link, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Landing from './pages/Landing'
import Register from './pages/Register'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import DashboardLayout from './pages/dashboard/DashboardLayout'
import Overview from './pages/dashboard/Overview'
import MyRobots from './pages/dashboard/MyRobots'
import RobotDetail from './pages/dashboard/RobotDetail'
import Credits from './pages/dashboard/Credits'
import Guide from './pages/dashboard/Guide'
import Builder from './pages/dashboard/Builder'
import FixError from './pages/dashboard/FixError'
import AdminLayout from './pages/admin/AdminLayout'
import AdminHome from './pages/admin/AdminHome'
import AdminUsers from './pages/admin/Users'
import UserDetail from './pages/admin/UserDetail'
import AdminRobots from './pages/admin/Robots'
import AdminRobotDetail from './pages/admin/AdminRobotDetail'
import Ledger from './pages/admin/Ledger'
import AdminSettings from './pages/admin/Settings'
import AdminPayments from './pages/admin/Payments'
import { Privacy, RiskDisclaimer, Terms } from './pages/Legal'

function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-5xl font-bold text-gold-400">404</h1>
      <p className="mt-3 text-zinc-400">This page does not exist.</p>
      <Link to="/" className="btn-gold mt-8">Go home</Link>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/risk-disclaimer" element={<RiskDisclaimer />} />

        {/* User dashboard: every page inside needs login */}
        <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
          <Route index element={<Overview />} />
          <Route path="new" element={<Navigate to="/dashboard/build" replace />} />
          <Route path="build/:id?" element={<Builder />} />
          <Route path="fix" element={<FixError />} />
          <Route path="robots" element={<MyRobots />} />
          <Route path="robots/:id" element={<RobotDetail />} />
          <Route path="credits" element={<Credits />} />
          <Route path="guide" element={<Guide />} />
        </Route>

        {/* Admin panel: admins only (the database checks this too) */}
        <Route path="/admin" element={<ProtectedRoute adminOnly><AdminLayout /></ProtectedRoute>}>
          <Route index element={<AdminHome />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="users/:id" element={<UserDetail />} />
          <Route path="robots" element={<AdminRobots />} />
          <Route path="robots/:id" element={<AdminRobotDetail />} />
          <Route path="ledger" element={<Ledger />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="payments" element={<AdminPayments />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
