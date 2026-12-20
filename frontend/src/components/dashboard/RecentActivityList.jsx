import { Link } from "react-router-dom";
import { ArrowRight, Clock, Users } from "lucide-react";
import { formatIstDateTime } from "../../utils/formatters.js";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { EmptyState } from "../ui/EmptyState.jsx";

/**
 * Displays the 5 newest registrations by createdAt descending per PROJECT_SPEC §6.1.
 */
export function RecentActivityList({ eventId, recentRegistrations = [] }) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>Recent Registration Activity</CardTitle>
          <CardDescription>Up to 5 newest employee responses in chronological order.</CardDescription>
        </div>
        <Link to={`/hr/events/${encodeURIComponent(eventId)}/registrations`}>
          <Button variant="ghost" size="sm">
            Manage All
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
      </CardHeader>

      <CardContent>
        {recentRegistrations.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No registrations received yet"
            description="Share the public registration link above so colleagues can RSVP without logging in."
            className="py-8"
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {recentRegistrations.map((reg) => (
              <li
                key={reg.registrationId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm text-ink">{reg.employeeName}</span>
                    {reg.department && (
                      <span className="text-xs text-ink-secondary">• {reg.department}</span>
                    )}
                  </div>
                  <p className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {formatIstDateTime(reg.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={reg.rsvpStatus === "Attending" ? "success" : "neutral"}>
                    {reg.rsvpStatus}
                  </Badge>
                  {reg.rsvpStatus === "Attending" && (
                    <Badge variant={reg.bringingDish ? "amber" : "neutral"}>
                      {reg.bringingDish ? "Bringing Dish" : "No Dish"}
                    </Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
