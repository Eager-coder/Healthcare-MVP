import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import PrivateRoute     from './components/PrivateRoute.jsx';
import Layout           from './components/Layout.jsx';
import Login            from './pages/Login.jsx';
import Dashboard        from './pages/Dashboard.jsx';
import Patients         from './pages/Patients.jsx';
import PatientCard      from './pages/PatientCard.jsx';
import Appointments     from './pages/Appointments.jsx';
import AppointmentDetail from './pages/AppointmentDetail.jsx';
import Reports          from './pages/Reports.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<PrivateRoute />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="patients"           element={<Patients />} />
              <Route path="patients/:id"       element={<PatientCard />} />
              <Route path="appointments"       element={<Appointments />} />
              <Route path="appointments/:id"   element={<AppointmentDetail />} />
              {/* Admin only */}
              <Route path="reports"            element={<PrivateRoute roles={['admin']} />}>
                <Route index element={<Reports />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
