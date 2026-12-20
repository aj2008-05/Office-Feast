import { useNavigate } from "react-router-dom";
import { LogOut, ShieldAlert } from "lucide-react";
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

export function AccessDeniedPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = () => {
    signOut();
    navigate("/login", { replace: true });
  };

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5 text-[#B91C1C]">
            <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            <CardTitle as="h1">Access Denied (403 Forbidden)</CardTitle>
          </div>
          <CardDescription>
            Your account is authenticated, but lacks permission to open the HR workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <AlertBanner variant="danger" title="HR Group Membership Required">
            {user?.username ? (
              <>
                Signed-in account <span className="font-mono text-xs">{user.username}</span> is not
                in the Cognito <code className="font-mono text-xs">HR</code> group.
              </>
            ) : (
              <>
                Only members of the Cognito <code className="font-mono text-xs">HR</code> group can
                manage Office Feast events.
              </>
            )}
          </AlertBanner>

          <p className="text-sm leading-relaxed text-ink-secondary">
            If you need HR organiser access, ask your administrator to add your user to the{" "}
            <code className="font-mono text-xs">HR</code> group in Amazon Cognito. If you are
            attending an event as an employee, use the public registration link shared by HR.
          </p>

          <Button variant="primary" className="w-full sm:w-auto" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out and Return to Login
          </Button>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
