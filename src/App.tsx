import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import AppLayout from './components/Layout';
import { ToastProvider } from './components/ui';
import { AppProvider } from './lib/store';
import { AuthProvider, useAuth } from './lib/auth';
import Dashboard from './pages/Dashboard';
import Venta from './pages/Venta';
import Productos from './pages/Productos';
import Caja from './pages/Caja';
import Cierre from './pages/Cierre';
import Ventas from './pages/Ventas';
import Estadisticas from './pages/Estadisticas';
import Ajustes from './pages/Ajustes';
import Login from './pages/public/Login';
import Invitation from './pages/public/Invitation';
import Forgot from './pages/public/Forgot';
import Reset from './pages/public/Reset';
import Suspended from './pages/public/Suspended';
import AdminLayout from './pages/admin/AdminLayout';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminRequests from './pages/admin/AdminRequests';
import AdminInvitations from './pages/admin/AdminInvitations';
import AdminBusinesses from './pages/admin/AdminBusinesses';
import AdminBusinessDetail from './pages/admin/AdminBusinessDetail';
import AdminActivity from './pages/admin/AdminActivity';

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-brand text-white shadow-lg">
        <Loader2 className="size-5 animate-spin" />
      </div>
      <p className="text-[13px] text-muted">Abriendo Acerca…</p>
    </div>
  );
}

/** Sólo negocios activos: un negocio suspendido ve su pantalla informativa. */
function BusinessShell() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'business_admin') return <Navigate to="/admin" replace />;
  if (user.business?.status === 'suspended') return <Suspended />;
  return (
    <AppProvider>
      <Outlet />
    </AppProvider>
  );
}

function AdminShell() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'superadmin') return <Navigate to="/" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/invitacion/:code" element={<Invitation />} />
          <Route path="/recuperar" element={<Forgot />} />
          <Route path="/restablecer/:token" element={<Reset />} />

          <Route element={<AdminShell />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="solicitudes" element={<AdminRequests />} />
              <Route path="invitaciones" element={<AdminInvitations />} />
              <Route path="negocios" element={<AdminBusinesses />} />
              <Route path="negocios/:id" element={<AdminBusinessDetail />} />
              <Route path="actividad" element={<AdminActivity />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
          </Route>

          <Route element={<BusinessShell />}>
            <Route element={<AppLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="vender" element={<Venta />} />
              <Route path="productos" element={<Productos />} />
              <Route path="caja" element={<Caja />} />
              <Route path="cierre" element={<Cierre />} />
              <Route path="ventas" element={<Ventas />} />
              <Route path="estadisticas" element={<Estadisticas />} />
              <Route path="ajustes" element={<Ajustes />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}
