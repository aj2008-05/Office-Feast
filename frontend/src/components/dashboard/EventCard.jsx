import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Copy, Pencil } from "lucide-react";
import { formatEventDate } from "../../utils/formatters.js";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";

const STATUS_BADGE = {
  Open: "success",
  Draft: "warning",
  Closed: "danger",
  Completed: "neutral",
};

/**
 * Uniform-height HR event summary card matching the fields returned by GET /hr/events.
 */
export function EventCard({ event, onCopyLink }) {
  const badgeVariant = STATUS_BADGE[event.status] || "neutral";

  return (
    <Card className="flex h-full flex-col transition-colors hover:border-hairline-strong">
      <CardHeader className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <CardTitle className="line-clamp-2 min-h-[2.75rem] text-base leading-snug">
            {event.eventName}
          </CardTitle>
          <CardDescription className="mt-1.5 flex items-center gap-1.5 text-xs">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-brand-amber" aria-hidden="true" />
            <span>{formatEventDate(event.eventDate)}</span>
          </CardDescription>
        </div>
        <Badge variant={badgeVariant} dot className="shrink-0">
          {event.status}
        </Badge>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <p className="font-mono text-xs text-ink-muted truncate" title={event.eventId}>
          ID: {event.eventId}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-hairline pt-3">
          <Link to={`/hr/events/${encodeURIComponent(event.eventId)}`}>
            <Button variant="primary" size="sm" className="whitespace-nowrap">
              Manage
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>

          <div className="flex items-center gap-1 shrink-0">
            {event.status === "Open" && onCopyLink && (
              <Button
                variant="secondary"
                size="sm"
                className="whitespace-nowrap"
                onClick={() => onCopyLink(event)}
                title="Copy public registration link"
                aria-label={`Copy registration link for ${event.eventName}`}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Link
              </Button>
            )}

            {event.status !== "Completed" && (
              <Link to={`/hr/events/${encodeURIComponent(event.eventId)}/edit`}>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Edit ${event.eventName}`}
                  title="Edit event"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
