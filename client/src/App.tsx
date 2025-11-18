import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import VideoCreate from './pages/VideoCreate';
import VideoDetail from './pages/VideoDetail';
import Templates from './pages/Templates';
import Assessments from './pages/Assessments';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Register from './pages/Register';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        path="/"
        element={
          <PrivateRoute>
            <Layout />
          </PrivateRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="videos/create" element={<VideoCreate />} />
        <Route path="videos/:id" element={<VideoDetail />} />
        <Route path="templates" element={<Templates />} />
        <Route path="assessments" element={<Assessments />} />
        <Route path="settings/*" element={<Settings />} />
      </Route>
    </Routes>
  );
}

export default App;
