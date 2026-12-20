import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  PlayCircle,
  RefreshCw,
  Trash2,
  User,
  Users,
  XCircle,
} from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { useToast } from "../../hooks/useToast.js";
import { buildPublicRegistrationUrl, copyTextToClipboard } from "../../utils/clipboard.js";
import { formatEventSchedule, formatIstDateTime } from "../../utils/formatters.js";
import { getEventTransitionEligibility } from "../../utils/validation.js";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/Card.jsx";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";

const STATUS_BADGE = {
  Open: "success",
  Draft: "warning",
  Closed: "danger",
  Completed: "neutral",
};

function getPublicLinkNotice(event, deadlineExpired) {
  switch (event.status) {
    case "Draft":
      return {
        variant: "warning",
        title: "Draft — Public link not yet active",
        message:
          "Employees opening this link while the event is in Draft will see an unavailable notice (404). Open registration when ready.",
      };
    case "Open":
      if (deadlineExpired) {
        return {
          variant: "warning",
          title: "Open — Registration deadline has passed",
          message:
            "Deadline expiry stops new submissions automatically without changing status. Close the event or update the deadline in Edit Event.",
        };
      }
      return {
        variant: "success",
        title: "Live — Accepting employee registrations",
        message: "Share this link with employees so they can view details and RSVP without logging in.",
      };
    case "Closed":
      return {
        variant: "info",
        title: "Closed — Submissions disabled",
        message:
          "Employees visiting this link can read event details, but new registrations and dish submissions are blocked.",
      };
    case "Completed":
      return {
        variant: "neutral",
        title: "Completed — Historical archive",
        message:
          "This event has concluded. Public links show event details with submissions disabled.",
      };
    default:
      return null;
  }
}

export function EventDetailsPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [transitioningTo, setTransitioningTo] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setError("");
    setActionError("");
    try {
      const res = await apiClient.getEventDetails(eventId);
      setEvent(res.data);
    } catch (err) {
      setError(err.message || "Unable to load event details.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  const handleStatusTransition = async (nextStatus) => {
    if (!event || transitioningTo) return;
    setTransitioningTo(nextStatus);
    setActionError("");
    try {
      const res = await apiClient.updateEventStatus(event.eventId, nextStatus);
      setEvent(res.data);
      showToast({
        title: `Event ${nextStatus.toLowerCase()}`,
        description: `Status updated to ${nextStatus}.`,
        variant: "success",
      });
    } catch (err) {
      setActionError(err.message || `Could not transition event to ${nextStatus}.`);
    } finally {
      setTransitioningTo("");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!event || deleting) return;
    setDeleting(true);
    setActionError("");
    try {
      await apiClient.deleteEvent(event.eventId);
      setDeleteDialogOpen(false);
      showToast({
        title: "Event deleted",
        description: `"${event.eventName}" and all related records were removed.`,
        variant: "info",
      });
      navigate("/hr/events", { replace: true });
    } catch (err) {
      setDeleteDialogOpen(false);
      setActionError(err.message || "Unable to delete this event.");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyLink = async () => {
    if (!event) return;
    const url = buildPublicRegistrationUrl(event.eventId);
    const result = await copyTextToClipboard(url);
    if (result.ok) {
      showToast({
        title: "Public registration link copied",
        description: url,
        variant: "success",
      });
    } else {
      showToast({
        title: "Copy failed",
        description: result.error,
        variant: "warning",
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="space-y-4">
        <Link to="/hr/events">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Events
          </Button>
        </Link>
        <AlertBanner
          variant="danger"
          title="Could not load event"
          action={
            <Button variant="secondary" size="sm" onClick={loadEvent}>
              Retry
            </Button>
          }
        >
          {error || "Event not found."}
        </AlertBanner>
      </div>
    );
  }

  const eligibility = getEventTransitionEligibility(event);
  const publicUrl = buildPublicRegistrationUrl(event.eventId);
  const linkNotice = getPublicLinkNotice(event, eligibility.deadlineExpired);

  return (
    <div className="space-y-6">
      {/* Top Navigation & Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/hr/events">
            <Button variant="ghost" size="sm" className="-ml-2">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Events
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={loadEvent}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>

        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-ink">{event.eventName}</h1>
              <Badge variant={STATUS_BADGE[event.status] || "neutral"} dot>
                {event.status}
              </Badge>
              {event.status === "Open" && eligibility.deadlineExpired && (
                <Badge variant="warning">Deadline Passed</Badge>
              )}
            </div>
            <p className="max-w-2xl text-sm text-ink-secondary">{event.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {eligibility.canEdit && (
              <Link to={`/hr/events/${encodeURIComponent(event.eventId)}/edit`}>
                <Button variant="secondary" size="md">
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit Event
                </Button>
              </Link>
            )}

            {eligibility.canDelete && (
              <Button
                variant="danger"
                size="md"
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Event
              </Button>
            )}
          </div>
        </div>
      </div>

      {actionError && (
        <AlertBanner variant="danger" title="Action failed">
          {actionError}
        </AlertBanner>
      )}

      {eligibility.isCompleted && (
        <AlertBanner variant="info" title="Read-Only Completed Archive">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            Completed events cannot be modified, reopened, or deleted.
          </span>
        </AlertBanner>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Full Event Information */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Event Logistics & Contact Details</CardTitle>
            <CardDescription>
              Schedule times are displayed in office timezone (Asia/Kolkata, IST).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Calendar className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Event Schedule
                </dt>
                <dd className="text-sm font-medium text-ink">
                  {formatEventSchedule(event.eventDate, event.startTime, event.endTime)}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <MapPin className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Venue
                </dt>
                <dd className="text-sm font-medium text-ink">{event.venue}</dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Clock className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Registration Deadline
                </dt>
                <dd className="text-sm font-medium text-ink tabular-nums">
                  {formatIstDateTime(event.registrationDeadline)}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Users className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Attending Capacity
                </dt>
                <dd className="text-sm font-medium text-ink">
                  {typeof event.maxParticipants === "number"
                    ? `${event.maxParticipants} max attending`
                    : "Unlimited"}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <User className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Organiser
                </dt>
                <dd className="text-sm font-medium text-ink">{event.organiserName}</dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Mail className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Contact Email
                </dt>
                <dd className="text-sm font-medium text-ink break-words">{event.organiserEmail}</dd>
              </div>

              {event.organiserPhone && (
                <div className="space-y-1">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                    <Phone className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                    Contact Phone
                  </dt>
                  <dd className="text-sm font-medium text-ink tabular-nums">
                    {event.organiserPhone}
                  </dd>
                </div>
              )}
            </dl>

            <div className="border-t border-hairline pt-4 grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
              <p className="font-mono truncate">ID: {event.eventId}</p>
              <p className="tabular-nums sm:text-right">
                Last updated: {formatIstDateTime(event.updatedAt)}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Right: Public Registration Link & Lifecycle Controls */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Public Registration Link</CardTitle>
              <CardDescription>
                Employees RSVP through this link without creating an account.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {linkNotice && (
                <AlertBanner variant={linkNotice.variant} title={linkNotice.title}>
                  {linkNotice.message}
                </AlertBanner>
              )}

              <div className="rounded-lg border border-hairline bg-subtle p-3">
                <p className="font-mono text-xs text-ink break-all select-all">{publicUrl}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={handleCopyLink}>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Link
                </Button>

                {event.status !== "Draft" && (
                  <a
                    href={`/register/${encodeURIComponent(event.eventId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="secondary" size="sm">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview Public Page
                    </Button>
                  </a>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lifecycle Status Management</CardTitle>
              <CardDescription>
                Allowed transitions: Draft → Open → Closed → Open / Completed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {event.status === "Draft" && (
                <div className="space-y-2">
                  <Button
                    variant="accent"
                    className="w-full"
                    disabled={!eligibility.canOpen || Boolean(transitioningTo)}
                    loading={transitioningTo === "Open"}
                    onClick={() => handleStatusTransition("Open")}
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    Open Registration
                  </Button>
                  {eligibility.openBlockedReason && (
                    <p className="text-xs text-[#B91C1C]">{eligibility.openBlockedReason}</p>
                  )}
                </div>
              )}

              {event.status === "Open" && (
                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={Boolean(transitioningTo)}
                    loading={transitioningTo === "Closed"}
                    onClick={() => handleStatusTransition("Closed")}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Close Registration
                  </Button>
                  <p className="text-xs text-ink-muted">{eligibility.deleteBlockedReason}</p>
                </div>
              )}

              {event.status === "Closed" && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Button
                      variant="accent"
                      className="w-full"
                      disabled={!eligibility.canReopen || Boolean(transitioningTo)}
                      loading={transitioningTo === "Open"}
                      onClick={() => handleStatusTransition("Open")}
                    >
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                      Reopen Registration
                    </Button>
                    {eligibility.openBlockedReason && (
                      <p className="text-xs text-[#B91C1C]">{eligibility.openBlockedReason}</p>
                    )}
                  </div>

                  <div className="space-y-1.5 border-t border-hairline pt-3">
                    <Button
                      variant="primary"
                      className="w-full"
                      disabled={!eligibility.canComplete || Boolean(transitioningTo)}
                      loading={transitioningTo === "Completed"}
                      onClick={() => handleStatusTransition("Completed")}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Mark Event Completed
                    </Button>
                    {eligibility.completeBlockedReason && (
                      <p className="text-xs text-ink-secondary">
                        {eligibility.completeBlockedReason}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {event.status === "Completed" && (
                <p className="text-xs text-ink-secondary">
                  No further lifecycle transitions are permitted for Completed events.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Stage 6-8 Notice */}
      <AlertBanner variant="info" title="Event Registrations, Dishes, Analysis & AI Assistant">
        Live attendee tables, dish management, Python analysis charts, CSV export, and Gemini AI
        assistant panels will integrate into this event workspace in Stages 6–8.
      </AlertBanner>

      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        title={`Delete "${event.eventName}"?`}
        message="This action is permanent and will also delete all associated employee registrations, all submitted dishes, and all stored analysis results for this event."
        confirmLabel="Delete Event & All Records"
        variant="danger"
      />
    </div>
  );
}
