import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth.js";
import { AuthLayout } from "../components/layout/AuthLayout.jsx";
import { Card, CardContent } from "../components/ui/Card.jsx";

export function ProtectedRoute({ children }) {
  const { isAuthenticated, isForbidden, isAuthenticating } = useAuth();
  const location = useLocation();

  if (isAuthenticating) {
    return (
      <AuthLayout>
        <Card>
          <CardContent className="flex items-center justify-center gap-3 py-8 text-sm text-ink-secondary">
            <Loader2 className="h-5 w-5 animate-spin text-brand-amber" aria-hidden="true" />
            <span>Verifying HR session...</span>
          </CardContent>
        </Card>
      </AuthLayout>
    );
  }

  if (isForbidden) {
    return <Navigate to="/access-denied" replace />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  return children || <Outlet />;
}
