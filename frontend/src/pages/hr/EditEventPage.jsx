import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { collectAllPages } from "../../api/paginatedFetch.js";
import { useToast } from "../../hooks/useToast.js";
import { useUnsavedChanges } from "../../state/UnsavedChangesContext.jsx";
import { EventForm } from "../../components/forms/EventForm.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";

export function EditEventPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { confirmNavigation } = useUnsavedChanges();

  const [event, setEvent] = useState(null);
  const [confirmedAttendance, setConfirmedAttendance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await apiClient.getEventDetails(eventId);
      setEvent(res.data);

      // Optional enhancement: retrieve current confirmed attendance to pre-validate maxParticipants
      try {
        const regs = await collectAllPages((params) =>
          apiClient.listEventRegistrations(eventId, params)
        );
        const attending = regs.filter((r) => r.rsvpStatus === "Attending").length;
        setConfirmedAttendance(attending);
      } catch {
        setConfirmedAttendance(0);
      }
    } catch (err) {
      setLoadError(err.message || "Unable to load event details.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  const handleSubmit = async (partialPayload) => {
    setIsSubmitting(true);
    setServerError("");
    try {
      await apiClient.updateEvent(eventId, partialPayload);
      showToast({
        title: "Event updated",
        description: "Your changes have been saved.",
        variant: "success",
      });
      navigate(`/hr/events/${encodeURIComponent(eventId)}`, { replace: true });
    } catch (err) {
      setServerError(err.message || "Unable to save event changes.");
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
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
          {loadError}
        </AlertBanner>
      </div>
    );
  }

  const isCompleted = event?.status === "Completed";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          onClick={() =>
            confirmNavigation(() => navigate(`/hr/events/${encodeURIComponent(eventId)}`))
          }
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Event Management
        </Button>
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            Edit Event: {event?.eventName}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Update event logistics, registration deadline, capacity, or HR contact details.
          </p>
        </div>
      </div>

      {isCompleted ? (
        <AlertBanner
          variant="warning"
          title="Completed events are read-only"
          action={
            <Link to={`/hr/events/${encodeURIComponent(eventId)}`}>
              <Button variant="secondary" size="sm">
                <Lock className="h-4 w-4" aria-hidden="true" />
                Return to Event Details
              </Button>
            </Link>
          }
        >
          Completed events are historical records and cannot be edited.
        </AlertBanner>
      ) : (
        <EventForm
          mode="edit"
          initialEvent={event}
          confirmedAttendance={confirmedAttendance}
          isSubmitting={isSubmitting}
          serverError={serverError}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/hr/events/${encodeURIComponent(eventId)}`)}
        />
      )}
    </div>
  );
}
