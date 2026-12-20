import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext.jsx";
import { ProtectedRoute } from "./auth/ProtectedRoute.jsx";
import { HrLayout } from "./components/layout/HrLayout.jsx";
import { ToastContainer } from "./components/ui/ToastContainer.jsx";
import { ToastProvider } from "./state/ToastContext.jsx";
import { UnsavedChangesProvider } from "./state/UnsavedChangesContext.jsx";
import { useAuth } from "./hooks/useAuth.js";
import { ENV } from "./config/env.js";
import { AccessDeniedPage } from "./pages/auth/AccessDeniedPage.jsx";
import { AuthCallbackPage } from "./pages/auth/AuthCallbackPage.jsx";
import { LoginPage } from "./pages/auth/LoginPage.jsx";
import { DemoPage } from "./pages/DemoPage.jsx";
import { DesignSystemGalleryPage } from "./pages/dev/DesignSystemGalleryPage.jsx";
import { CreateEventPage } from "./pages/hr/CreateEventPage.jsx";
import { EditEventPage } from "./pages/hr/EditEventPage.jsx";
import { EventAnalysisPage } from "./pages/hr/EventAnalysisPage.jsx";
import { EventAssistantPage } from "./pages/hr/EventAssistantPage.jsx";
import { EventDetailsPage } from "./pages/hr/EventDetailsPage.jsx";
import { EventDishesPage } from "./pages/hr/EventDishesPage.jsx";
import { EventOverviewPage } from "./pages/hr/EventOverviewPage.jsx";
import { EventRegistrationsPage } from "./pages/hr/EventRegistrationsPage.jsx";
import { HrEventsPage } from "./pages/hr/HrEventsPage.jsx";
import { PublicRegistrationPage } from "./pages/public/PublicRegistrationPage.jsx";
import { NotFoundPage } from "./pages/NotFoundPage.jsx";

function RootRedirect() {
  const { isAuthenticated, isForbidden } = useAuth();
  if (isForbidden) return <Navigate to="/access-denied" replace />;
  return <Navigate to={isAuthenticated ? "/hr/events" : "/login"} replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <UnsavedChangesProvider>
          <AuthProvider>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/access-denied" element={<AccessDeniedPage />} />

            {/* Public Employee Registration (No Login Required) */}
            <Route path="/register/:eventId" element={<PublicRegistrationPage />} />

            {/* Protected HR Workspace */}
            <Route element={<ProtectedRoute />}>
              <Route element={<HrLayout />}>
                <Route path="/hr" element={<Navigate to="/hr/events" replace />} />
                <Route path="/hr/events" element={<HrEventsPage />} />
                <Route path="/hr/events/new" element={<CreateEventPage />} />
                <Route path="/hr/events/:eventId" element={<EventDetailsPage />}>
                  <Route index element={<EventOverviewPage />} />
                  <Route path="registrations" element={<EventRegistrationsPage />} />
                  <Route path="dishes" element={<EventDishesPage />} />
                  <Route path="analysis" element={<EventAnalysisPage />} />
                  <Route path="assistant" element={<EventAssistantPage />} />
                </Route>
                <Route path="/hr/events/:eventId/edit" element={<EditEventPage />} />
                <Route path="/hr/*" element={<NotFoundPage />} />
                {import.meta.env.DEV && ENV.useMockApi && (
                  <Route path="/dev/ui-kit" element={<DesignSystemGalleryPage />} />
                )}
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage isPublicContext />} />
          </Routes>
          <ToastContainer />
        </AuthProvider>
        </UnsavedChangesProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
