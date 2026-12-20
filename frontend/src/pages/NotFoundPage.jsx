import { Link } from "react-router-dom";
import { ShieldOff } from "lucide-react";
import { Button } from "../components/ui/Button.jsx";
import { EmptyState } from "../components/ui/EmptyState.jsx";
import { PublicLayout } from "../components/layout/PublicLayout.jsx";

export function NotFoundPage({ isPublicContext = false }) {
  const content = (
    <EmptyState
      icon={ShieldOff}
      title="Page Not Found"
      description={
        isPublicContext
          ? "This registration link may be invalid or no longer available. Please contact your HR team for the correct link."
          : "The page you requested does not exist."
      }
      action={
        !isPublicContext && (
          <Link to="/hr/events">
            <Button variant="primary">Back to Events</Button>
          </Link>
        )
      }
    />
  );

  if (isPublicContext) {
    return <PublicLayout>{content}</PublicLayout>;
  }

  return <div className="mx-auto max-w-xl px-4 py-16">{content}</div>;
}
