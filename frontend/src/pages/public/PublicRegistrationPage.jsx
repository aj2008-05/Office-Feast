import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
} from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import {
  formatEventSchedule,
  formatIstDateTime,
  isDeadlineExpired,
} from "../../utils/formatters.js";
import { RegistrationForm } from "../../components/forms/RegistrationForm.jsx";
import { PublicLayout } from "../../components/layout/PublicLayout.jsx";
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
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";

const PUBLIC_STATUS_BADGE = {
  Open: "success",
  Closed: "danger",
  Completed: "neutral",
};

function getUnavailableNotice(event, deadlinePassed) {
  if (event.status === "Closed") {
    return {
      variant: "info",
      title: "Registrations Closed",
      message: `This event is no longer accepting new RSVPs or dish submissions. Please contact ${event.organiserName} (${event.organiserEmail}) with any questions.`,
    };
  }
  if (event.status === "Completed") {
    return {
      variant: "info",
      title: "Event Completed",
      message: `This potluck event has already taken place. Contact ${event.organiserName} (${event.organiserEmail}) if you need further information.`,
    };
  }
  if (event.status === "Open" && deadlinePassed) {
    return {
      variant: "warning",
      title: "Registration Deadline Passed",
      message: `The registration deadline (${formatIstDateTime(event.registrationDeadline)}) has passed. Please contact ${event.organiserName} (${event.organiserEmail}) directly.`,
    };
  }
  return null;
}

export function PublicRegistrationPage() {
  const { eventId } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null); // { message, isNotFound }
  const [deadlineElapsed, setDeadlineElapsed] = useState(false);
  const [confirmation, setConfirmation] = useState(null); // { registrationId, submittedPayload }

  const loadPublicEvent = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.getPublicEvent(eventId);
      const evt = res.data;
      setEvent(evt);
      setDeadlineElapsed(isDeadlineExpired(evt.registrationDeadline));
    } catch (err) {
      setEvent(null);
      setLoadError({
        message:
          err.status === 404
            ? "This event registration link is invalid or currently unavailable. Please verify the link with your HR team."
            : err.message || "Unable to load event details right now.",
        isNotFound: err.status === 404,
      });
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    setConfirmation(null);
    loadPublicEvent();
  }, [loadPublicEvent]);

  // Periodically check whether an active page has crossed the UTC deadline
  useEffect(() => {
    if (!event || event.status !== "Open" || deadlineElapsed) return undefined;
    const timer = setInterval(() => {
      if (isDeadlineExpired(event.registrationDeadline)) {
        setDeadlineElapsed(true);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [event, deadlineElapsed]);

  const handleSubmitRegistration = async (payload) => {
    const response = await apiClient.submitPublicRegistration(eventId, payload);
    setConfirmation({
      registrationId: response?.data?.registrationId || "",
      submittedPayload: payload,
    });
    if (typeof window !== "undefined" && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const unavailableNotice = event ? getUnavailableNotice(event, deadlineElapsed) : null;
  const canRegister = Boolean(event && event.status === "Open" && !deadlineElapsed);

  return (
    <PublicLayout>
      {loading && (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {!loading && loadError && (
        <AlertBanner
          variant={loadError.isNotFound ? "warning" : "danger"}
          title={loadError.isNotFound ? "Event Unavailable" : "Could Not Load Event"}
          action={
            !loadError.isNotFound && (
              <Button variant="secondary" size="sm" onClick={loadPublicEvent}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try Again
              </Button>
            )
          }
        >
          {loadError.message}
        </AlertBanner>
      )}

      {!loading && event && (
        <div className="space-y-6">
          {/* Always-visible Event Information Card */}
          <Card>
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <CardTitle as="h1" className="text-xl sm:text-2xl">
                  {event.eventName}
                </CardTitle>
                <CardDescription className="mt-1.5 text-sm text-ink-secondary">
                  {event.description}
                </CardDescription>
              </div>
              <Badge variant={PUBLIC_STATUS_BADGE[event.status] || "neutral"} dot className="shrink-0">
                {event.status}
              </Badge>
            </CardHeader>

            <CardContent className="space-y-4">
              <dl className="grid gap-3 text-sm text-ink-secondary sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Date & Time
                    </dt>
                    <dd className="font-medium text-ink">
                      {formatEventSchedule(event.eventDate, event.startTime, event.endTime)}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Venue
                    </dt>
                    <dd className="font-medium text-ink">{event.venue}</dd>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 sm:col-span-2">
                  <Clock className="mt-0.5 h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Registration Deadline
                    </dt>
                    <dd className="font-medium text-ink tabular-nums">
                      {formatIstDateTime(event.registrationDeadline)}
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="border-t border-hairline pt-3.5">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  HR Event Contact
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                    <User className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                    {event.organiserName}
                  </span>
                  <a
                    href={`mailto:${event.organiserEmail}`}
                    className="inline-flex items-center gap-1.5 text-brand-amber hover:underline break-words"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {event.organiserEmail}
                  </a>
                  {event.organiserPhone && (
                    <a
                      href={`tel:${event.organiserPhone}`}
                      className="inline-flex items-center gap-1.5 text-ink hover:underline tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 text-brand-amber shrink-0" aria-hidden="true" />
                      {event.organiserPhone}
                    </a>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Confirmation Screen after 201 Created */}
          {confirmation ? (
            <Card className="animate-fade-in-up border-[#BBF7D0]">
              <CardHeader className="bg-[#DCFCE7]/50 rounded-t-[10px]">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 text-[#15803D] shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle as="h2" className="text-lg text-[#14532D]">
                      Registration Confirmed
                    </CardTitle>
                    <CardDescription className="text-[#14532D]/90">
                      Your RSVP for <strong>{event.eventName}</strong> has been saved.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="rounded-lg border border-hairline bg-subtle p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-secondary">
                    Registration Reference
                  </span>
                  <code className="font-mono text-xs font-semibold text-ink">
                    {confirmation.registrationId}
                  </code>
                </div>

                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-ink-muted">Name</dt>
                    <dd className="font-medium text-ink">
                      {confirmation.submittedPayload.employeeName}
                    </dd>
                  </div>
                  {confirmation.submittedPayload.department && (
                    <div>
                      <dt className="text-xs text-ink-muted">Department</dt>
                      <dd className="font-medium text-ink">
                        {confirmation.submittedPayload.department}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-ink-muted">RSVP Status</dt>
                    <dd className="font-medium text-ink">
                      {confirmation.submittedPayload.rsvpStatus}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Bringing Food?</dt>
                    <dd className="font-medium text-ink">
                      {confirmation.submittedPayload.bringingDish ? "Yes" : "No"}
                    </dd>
                  </div>
                </dl>

                {Array.isArray(confirmation.submittedPayload.dishes) &&
                  confirmation.submittedPayload.dishes.length > 0 && (
                    <div className="border-t border-hairline pt-3 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        Submitted Dishes ({confirmation.submittedPayload.dishes.length})
                      </p>
                      <ul className="space-y-2">
                        {confirmation.submittedPayload.dishes.map((dish, idx) => (
                          <li
                            key={`${dish.dishName}-${idx}`}
                            className="rounded-lg border border-hairline bg-subtle/40 px-3 py-2 text-xs"
                          >
                            <p className="font-semibold text-ink">
                              {dish.dishName} ({dish.category})
                            </p>
                            <p className="mt-0.5 text-ink-secondary">
                              {dish.dietaryClassification?.[0]} • Est. {dish.estimatedServings}{" "}
                              serving{Number(dish.estimatedServings) === 1 ? "" : "s"}
                              {dish.declaredAllergens?.length > 0
                                ? ` • Allergens: ${dish.declaredAllergens.join(", ")}`
                                : ""}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                <AlertBanner variant="info" title="Need to make a change?">
                  Automated confirmation emails are not sent. Please contact{" "}
                  <strong>{event.organiserName}</strong> ({event.organiserEmail}) if you need HR to
                  update or cancel your registration.
                </AlertBanner>

                <div className="flex justify-end pt-1">
                  <Button variant="secondary" size="sm" onClick={() => setConfirmation(null)}>
                    Submit Another Registration
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : unavailableNotice ? (
            <AlertBanner variant={unavailableNotice.variant} title={unavailableNotice.title}>
              {unavailableNotice.message}
            </AlertBanner>
          ) : (
            canRegister && (
              <RegistrationForm
                event={event}
                onSubmit={handleSubmitRegistration}
                onDeadlineElapsed={() => setDeadlineElapsed(true)}
              />
            )
          )}
        </div>
      )}
    </PublicLayout>
  );
}
