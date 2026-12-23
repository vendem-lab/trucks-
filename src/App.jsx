import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import SiteLayout from './components/SiteLayout.jsx';
import AdminLayout from './components/AdminLayout.jsx';
import MemberLayout from './components/MemberLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { startLiveStore } from './lib/store.js';
import { useAuth } from './context/authContext.js';

function LiveDataProvider({ children }) {
  const { session, authLoading } = useAuth();
  useEffect(() => {
    if (authLoading) return undefined;
    return startLiveStore(session);
  }, [session?.uid, session?.role, session?.memberId, authLoading]);
  return children;
}

const Home = lazy(() => import('./pages/Home.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const Loads = lazy(() => import('./pages/Loads.jsx'));
const Fleet = lazy(() => import('./pages/Fleet.jsx'));
const Membership = lazy(() => import('./pages/Membership.jsx'));
const Apply = lazy(() => import('./pages/Apply.jsx'));
const ApplyDetails = lazy(() => import('./pages/ApplyDetails.jsx'));
const News = lazy(() => import('./pages/News.jsx'));
const NewsArticle = lazy(() => import('./pages/NewsArticle.jsx'));
const Events = lazy(() => import('./pages/Events.jsx'));
const Contact = lazy(() => import('./pages/Contact.jsx'));
const ConfirmDelivery = lazy(() => import('./pages/ConfirmDelivery.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const PortalOverview = lazy(() => import('./pages/portal/Overview.jsx'));
const PortalProfile = lazy(() => import('./pages/portal/Profile.jsx'));
const PortalDues = lazy(() => import('./pages/portal/Dues.jsx'));
const PortalAlerts = lazy(() => import('./pages/portal/Alerts.jsx'));
const PortalSettings = lazy(() => import('./pages/portal/Settings.jsx'));
const AdminSms = lazy(() => import('./pages/admin/Sms.jsx'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const Members = lazy(() => import('./pages/admin/Members.jsx'));
const LoadsAdmin = lazy(() => import('./pages/admin/Loads.jsx'));
const LoadRequestsAdmin = lazy(() => import('./pages/admin/LoadRequests.jsx'));
const DuesAdmin = lazy(() => import('./pages/admin/Dues.jsx'));
const NewsAdmin = lazy(() => import('./pages/admin/NewsAdmin.jsx'));
const EventsAdmin = lazy(() => import('./pages/admin/EventsAdmin.jsx'));
const Enquiries = lazy(() => import('./pages/admin/Enquiries.jsx'));
const Settings = lazy(() => import('./pages/admin/Settings.jsx'));

function RouteFallback() {
  return <div className="route-loading" role="status" aria-label="Loading page" />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <LiveDataProvider>
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/loads" element={<Loads />} />
              <Route path="/fleet" element={<Fleet />} />
              <Route path="/membership" element={<Membership />} />
              <Route path="/apply" element={<Apply />} />
              <Route path="/apply/details" element={<ApplyDetails />} />
              <Route path="/news" element={<News />} />
              <Route path="/news/:id" element={<NewsArticle />} />
              <Route path="/events" element={<Events />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/confirm-delivery" element={<ConfirmDelivery />} />
              <Route path="*" element={<NotFound />} />
            </Route>

            <Route path="/login" element={<Login />} />

            <Route
              path="/portal"
              element={
                <ProtectedRoute role="member">
                  <MemberLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<PortalOverview />} />
              <Route path="profile" element={<PortalProfile />} />
              <Route path="dues" element={<PortalDues />} />
              <Route path="alerts" element={<PortalAlerts />} />
              <Route path="settings" element={<PortalSettings />} />
              <Route path="*" element={<Navigate to="/portal" replace />} />
            </Route>

            <Route
              path="/admin"
              element={
                <ProtectedRoute role="staff">
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="members" element={<Members />} />
              <Route path="loads" element={<LoadsAdmin />} />
              <Route path="load-requests" element={<LoadRequestsAdmin />} />
              <Route path="dues" element={<DuesAdmin />} />
              <Route path="news" element={<NewsAdmin />} />
              <Route path="events" element={<EventsAdmin />} />
              <Route path="enquiries" element={<Enquiries />} />
              <Route path="sms" element={<AdminSms />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
          </Routes>
          </Suspense>
          </LiveDataProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
