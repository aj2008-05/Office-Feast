import { Navigate, useLocation } from "react-router-dom";
import { Lock, ShieldCheck } from "lucide-react";
import { ENV, isCognitoConfigured } from "../../config/env.js";
import { useAuth } from "../../hooks/useAuth.js";
import { sanitizeReturnPath } from "../../auth/cognitoClient.js";
import { AuthLayout } from "../../components/layout/AuthLayout.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Button } from "../../components/ui/Button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/Card.jsx";

export function LoginPage() {
  const {
    session,
    isAuthenticated,
    isForbidden,
    isAuthenticating,
    authNotice,
    clearAuthNotice,
    signIn,
    signInMock,
  } = useAuth();
  const location = useLocation();
  const redirectTarget = sanitizeReturnPath(location.state?.from);

  if (session?.isDemo) return <Navigate to="/demo" replace />;
  if (isForbidden) {
    return <Navigate to="/access-denied" replace />;
  }

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const cognitoReady = isCognitoConfigured();

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle as="h1" className="text-xl">
              HR Organiser Sign-In
            </CardTitle>
            {import.meta.env.DEV && ENV.useMockApi && (
              <Badge variant="warning" dot>
                Dev Mock Mode
              </Badge>
            )}
          </div>
          <CardDescription>
            HR organisers can manage live events. New accounts open a private demo with sample data.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {authNotice && (
            <AlertBanner
              variant={authNotice.variant || "warning"}
              title={authNotice.title || "Session Notice"}
              action={
                <Button variant="ghost" size="sm" onClick={clearAuthNotice}>
                  Dismiss
                </Button>
              }
            >
              {authNotice.message}
            </AlertBanner>
          )}

          {!cognitoReady && !(import.meta.env.DEV && ENV.useMockApi) && (
            <AlertBanner variant="info" title="Cognito configuration pending">
              Amazon Cognito environment variables are not configured yet. Set{" "}
              <code className="font-mono text-xs">VITE_COGNITO_DOMAIN</code>,{" "}
              <code className="font-mono text-xs">VITE_COGNITO_CLIENT_ID</code>, and{" "}
              <code className="font-mono text-xs">VITE_COGNITO_REDIRECT_URI</code> for live HR
              authentication.
            </AlertBanner>
          )}

          <div className="space-y-2">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={isAuthenticating}
              disabled={!cognitoReady}
              onClick={() => signIn({ returnTo: redirectTarget })}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Sign In with Cognito Managed Login
            </Button>
            <Button variant="secondary" size="lg" className="w-full"
              disabled={!cognitoReady || isAuthenticating} onClick={() => signIn({ signup: true })}>
              Create Demo Account
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
              Uses OAuth 2.0 PKCE • Access kept in memory only
            </p>
          </div>

          {import.meta.env.DEV && ENV.useMockApi && signInMock && (
            <div className="rounded-lg border border-dashed border-hairline-strong bg-subtle/60 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Local Development Mock Sign-In
              </p>
              <p className="text-xs text-ink-secondary">
                Simulated session for local frontend development while backend AWS services are
                pending. Automatically excluded from production builds.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  variant="accent"
                  size="md"
                  className="flex-1"
                  onClick={() => signInMock({ forbidden: false })}
                >
                  Enter Mock HR Workspace
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => signInMock({ forbidden: true })}
                >
                  Test 403 Non-HR
                </Button>
              </div>
            </div>
          )}

          <p className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-secondary">
            Employees do not require accounts or sign-in. Please open the unique event registration
            link shared by your HR team to submit your RSVP.
          </p>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
