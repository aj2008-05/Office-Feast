import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Calendar, Clock, MapPin } from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { formatEventSchedule, formatIstDateTime } from "../../utils/formatters.js";
import { PublicLayout } from "../../components/layout/PublicLayout.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/Card.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";

/**
 * Stage 2 Foundation Shell for Public Registration.
 * Full RSVP & Multi-Dish Form is implemented in Stage 5.
 */
export function PublicRegistrationPage() {
  const { eventId } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .getPublicEvent(eventId)
      .then((res) => {
        if (active) setEvent(res.data);
      })
      .catch((err) => {
        if (active) setError(err.message || "This event is unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  return (
    <PublicLayout>
      {loading && <SkeletonCard />}

      {!loading && error && (
        <AlertBanner variant="danger" title="Event Unavailable">
          {error}
        </AlertBanner>
      )}

      {!loading && event && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle as="h1" className="text-xl">
                  {event.eventName}
                </CardTitle>
                <CardDescription>{event.description}</CardDescription>
              </div>
              <Badge variant={event.status === "Open" ? "success" : "neutral"} dot>
                {event.status}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-ink-secondary">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
                <span>{formatEventSchedule(event.eventDate, event.startTime, event.endTime)}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
                <span>{event.venue}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
                <span>Register before: {formatIstDateTime(event.registrationDeadline)}</span>
              </div>
            </CardContent>
          </Card>

          <AlertBanner variant="info" title="Stage 2 Route Ready">
            The complete mobile-first RSVP and dish submission form will be implemented in Stage 5.
          </AlertBanner>
        </div>
      )}
    </PublicLayout>
  );
}
