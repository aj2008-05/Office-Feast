import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { useToast } from "../../hooks/useToast.js";
import { useUnsavedChanges } from "../../state/UnsavedChangesContext.jsx";
import { EventForm } from "../../components/forms/EventForm.jsx";
import { Button } from "../../components/ui/Button.jsx";

export function CreateEventPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { confirmNavigation } = useUnsavedChanges();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");

  const handleSubmit = async (payload) => {
    setIsSubmitting(true);
    setServerError("");
    try {
      const response = await apiClient.createEvent(payload);
      const createdId = response?.data?.eventId;
      showToast({
        title: "Event created",
        description:
          payload.status === "Open"
            ? "Your event is now Open and ready to share with employees."
            : "Your event has been saved as a Draft.",
        variant: "success",
      });
      if (createdId) {
        navigate(`/hr/events/${encodeURIComponent(createdId)}`, { replace: true });
      } else {
        navigate("/hr/events", { replace: true });
      }
    } catch (err) {
      setServerError(err.message || "Unable to create event. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          onClick={() => confirmNavigation(() => navigate("/hr/events"))}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Events
        </Button>
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Create Potluck Event</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Configure event logistics, HR contact details, and registration schedule in IST.
          </p>
        </div>
      </div>

      <EventForm
        mode="create"
        isSubmitting={isSubmitting}
        serverError={serverError}
        onSubmit={handleSubmit}
        onCancel={() => navigate("/hr/events")}
      />
    </div>
  );
}
