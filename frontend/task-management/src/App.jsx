import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/Authcontext';
import Login from './Auth/Login';
import Signup from './Auth/Signup';
import Manager from './pages/Manager';
import Member from './pages/Member';
import Admin from './pages/Admin';
import DashboardAdmin from './Admin/DashboardAdmin';
import  Team from './Admin/Team';
import  Projects  from './Admin/Projects';
import  Settings  from './Admin/Settings';
import AdminAnalytics from './Admin/adminAnalytics';
import ProjectDetails from './Admin/ProjectDetails';
import AdminCalendar from './Admin/AdminCalender';
import AdminSettings from './Admin/AdminSettings';
import AdminTasks from './Admin/AdminTasks';
import DashboardManager from './Manager/DashboardManager';
import ProjectManager from './Manager/ProjectManger'
import TeamManager from './Manager/TeamManager';
import Mytasks from './Manager/Mytasks';
import MyProject from './Manager/MyProject';

const ROLE_HOME = {
  admin: '/admin',
  manager: '/manager',
  member: '/member',
};

const ProtectedRoute = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <p>Checking session...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
  }

  return children;
};

const PublicOnlyRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <p>Checking session...</p>;
  }

  if (user) {
    return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
  }

  return children;
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />

          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicOnlyRoute>
                <Signup />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <Admin />
              </ProtectedRoute>
            }
            > 
            <Route index element={<DashboardAdmin />} />
            <Route path="projects" element={<Projects />} />
            <Route path="team" element={<Team />} />
            <Route path="settings" element={<Settings />} />
            <Route path="projects/:projectId" element={<ProjectDetails />} />
            <Route path="projects/:projectId/tasks" element={<AdminTasks />} />
          <Route
            path="projects/:projectId/analytics"
            element={<AdminAnalytics />}
          />
          <Route
            path="projects/:projectId/calendar"
            element={<AdminCalendar />}
          />
          <Route
            path="projects/:projectId/settings"
            element={<AdminSettings />}
          />
            </Route>
          
          <Route
            path="/manager"
            element={
              <ProtectedRoute allowedRoles={['admin', 'manager']}>
                <Manager />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardManager />} />
            <Route path="projects" element={<ProjectManager/>} />
            <Route path="Team" element={<TeamManager/>}/>
            <Route path="my-project" element={<MyProject/>}/>
          </Route>
          <Route
            path="/member"
            element={
              <ProtectedRoute allowedRoles={['admin', 'manager', 'member']}>
                <Member />
              </ProtectedRoute>
            }
          >

          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;