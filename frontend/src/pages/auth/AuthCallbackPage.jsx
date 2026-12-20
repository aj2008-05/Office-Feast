import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { isCognitoConfigured } from "../../config/env.js";
import { useAuth } from "../../hooks/useAuth.js";
import { AuthLayout } from "../../components/layout/AuthLayout.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Button } from "../../components/ui/Button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/Card.jsx";

export function AuthCallbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { handleAuthCallback, signIn } = useAuth();
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    handleAuthCallback(location.search).then((result) => {
      if (!active) return;
      if (result.ok) {
        navigate(result.returnTo || "/hr/events", { replace: true });
      } else if (result.forbidden) {
        navigate("/access-denied", { replace: true });
      } else {
        setErrorMessage(result.error?.message || "Unable to complete sign-in.");
      }
    });
    return () => {
      active = false;
    };
  }, [location.search, handleAuthCallback, navigate]);

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <CardTitle as="h1">
            {errorMessage ? "Sign-In Could Not Be Completed" : "Completing Sign-In"}
          </CardTitle>
          <CardDescription>
            {errorMessage
              ? "Amazon Cognito returned an error or invalid authentication state."
              : "Exchanging PKCE authorisation code and verifying HR group membership."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!errorMessage ? (
            <div className="flex items-center gap-3 rounded-lg bg-subtle px-4 py-3 text-sm text-ink-secondary">
              <Loader2 className="h-5 w-5 animate-spin text-brand-amber shrink-0" aria-hidden="true" />
              <span>Verifying Amazon Cognito session...</span>
            </div>
          ) : (
            <>
              <AlertBanner variant="danger" title="Authentication Failed">
                {errorMessage}
              </AlertBanner>
              <div className="flex flex-wrap gap-2">
                {isCognitoConfigured() && (
                  <Button variant="primary" onClick={() => signIn()}>
                    Try Cognito Sign-In Again
                  </Button>
                )}
                <Button variant="secondary" onClick={() => navigate("/login", { replace: true })}>
                  Return to Sign-In
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
