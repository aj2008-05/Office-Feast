import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, AlertTriangle, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { AssistantChatPanel } from "../../components/assistant/AssistantChatPanel.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { FOOD_SAFETY_DISCLAIMER } from "../../config/constants.js";
import { useWorkspaceContext } from "../../hooks/useEventWorkspace.js";
import { formatIstDateTime } from "../../utils/formatters.js";

/**
 * Event-specific Gemini AI Assistant page (/hr/events/:eventId/assistant).
 * Session conversation lives strictly inside EventDetailsPage's React memory hook (useEventAssistant)
 * so navigating across tabs within the same event keeps context, while switching events,
 * logging out, or losing auth clears all assistant messages immediately.
 */
export function EventAssistantPage() {
  const { event, eligibility, assistant } = useWorkspaceContext();
  const [latestAnalysis, setLatestAnalysis] = useState(undefined); // undefined = loading, null = none

  useEffect(() => {
    let active = true;
    if (!event?.eventId) return undefined;

    setLatestAnalysis(undefined);
    apiClient
      .getLatestAnalysis(event.eventId)
      .then((res) => {
        if (active) setLatestAnalysis(res?.data ?? null);
      })
      .catch(() => {
        // Keep the assistant workspace functional even if analysis metadata lookup fails
        if (active) setLatestAnalysis(null);
      });

    return () => {
      active = false;
    };
  }, [event?.eventId, event?.updatedAt]);

  if (!event || !assistant) return null;

  const analysisPath = `/hr/events/${encodeURIComponent(event.eventId)}/analysis`;

  return (
    <div className="space-y-5">
      {/* Privacy & Backend Proxy Notice */}
      <AlertBanner variant="info" title="Privacy-Preserving Aggregate AI Proxy">
        <span className="inline-flex items-start gap-1.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-brand-amber shrink-0" aria-hidden="true" />
          <span>
            Requests go exclusively through the authorised Python backend to Gemini using aggregate
            event summaries. No employee names, personal contact information, raw comments, or
            individual health details are transmitted.
          </span>
        </span>
      </AlertBanner>

      {/* Lifecycle Context (Draft / Completed) */}
      {event.status === "Draft" && (
        <AlertBanner variant="info" title="Draft Event — Preliminary Context">
          This event is still in Draft status without public employee submissions. Open
          registration and run Analysis for full event insights.
        </AlertBanner>
      )}

      {eligibility.isCompleted && (
        <AlertBanner variant="neutral" title="Completed Event — Read-Only Archive Assistant">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Read-only Q&A remains available for this Completed event based on retained analysis and
            stored records. No event data can be altered.
          </span>
        </AlertBanner>
      )}

      {/* Analysis Freshness Context Banner */}
      {latestAnalysis === null && (
        <AlertBanner
          variant="warning"
          title="No Event Analysis Run Yet"
          action={
            <Link to={analysisPath}>
              <Button variant="secondary" size="sm">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Open Analysis Tab
              </Button>
            </Link>
          }
        >
          No Python analysis snapshot exists for this event yet. The assistant will note this
          limitation until HR runs Analyse Event.
        </AlertBanner>
      )}

      {latestAnalysis?.isOutdated && (
        <AlertBanner
          variant="warning"
          title="Outdated Analysis Results — Assistant Context May Be Stale"
          action={
            <Link to={analysisPath}>
              <Button variant="accent" size="sm">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Open Analysis Tab
              </Button>
            </Link>
          }
        >
          <span className="inline-flex items-start gap-1.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Registrations or dishes changed since the latest analysis snapshot (
              <span className="font-mono tabular-nums">
                {formatIstDateTime(latestAnalysis.dataUpdatedAt)}
              </span>
              ). Re-run analysis on the Analysis tab for current category and serving explanations.
            </span>
          </span>
        </AlertBanner>
      )}

      {/* Main Conversational Assistant */}
      <AssistantChatPanel
        eventName={event.eventName}
        messages={assistant.messages}
        isSending={assistant.isSending}
        errorBanner={assistant.errorBanner}
        failedQuestion={assistant.failedQuestion}
        onSendQuestion={assistant.askQuestion}
        onRetryFailed={assistant.retryLastFailed}
        onClearConversation={assistant.clearConversation}
        onClearError={assistant.clearError}
      />

      {/* Food-Safety & Advisory Reminder */}
      <AlertBanner variant="warning" title="Advisory Insights & Food-Safety Disclaimer">
        <span className="inline-flex items-start gap-1.5">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {FOOD_SAFETY_DISCLAIMER} Assistant responses are explanatory only and cannot update
            events, registrations, or dish assignments.
          </span>
        </span>
      </AlertBanner>
    </div>
  );
}
