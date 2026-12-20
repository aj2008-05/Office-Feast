import { useState } from "react";
import { Link, useOutlet, useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  Download,
  LayoutDashboard,
  Lock,
  Pencil,
  RefreshCw,
  Trash2,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { fetchConsistentEventSnapshot } from "../../api/paginatedFetch.js";
import { EventWorkspaceContext, useEventWorkspace } from "../../hooks/useEventWorkspace.js";
import { useToast } from "../../hooks/useToast.js";
import { buildPublicRegistrationUrl, copyTextToClipboard } from "../../utils/clipboard.js";
import { buildCsvFilename, buildEventCsv, triggerCsvDownload } from "../../utils/csvExport.js";
import { formatIstDateTime } from "../../utils/formatters.js";
import { getEventTransitionEligibility } from "../../utils/validation.js";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";
import { Tabs } from "../../components/ui/Tabs.jsx";
import { EventOverviewPage } from "./EventOverviewPage.jsx";

const STATUS_BADGE = {
  Open: "success",
  Draft: "warning",
  Closed: "danger",
  Completed: "neutral",
};

/**
 * Shared Event Workspace shell for /hr/events/:eventId (Overview, Registrations, Dishes).
 */
export function EventDetailsPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const { showToast } = useToast();

  const workspace = useEventWorkspace(eventId);
  const {
    event,
    registrations,
    dishes,
    dishesByRegistrationId,
    metrics,
    duplicateGroups,
    duplicateRegistrationIds,
    loading,
    refreshing,
    error,
    lastSyncedAt,
    refresh,
    reload,
  } = workspace;

  const [actionError, setActionError] = useState("");
  const [transitioningTo, setTransitioningTo] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleStatusTransition = async (nextStatus) => {
    if (!event || transitioningTo) return;
    setTransitioningTo(nextStatus);
    setActionError("");
    try {
      await apiClient.updateEventStatus(event.eventId, nextStatus);
      await refresh();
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

  const handleExportCsv = async () => {
    if (!event || exportingCsv) return;
    setExportingCsv(true);
    setActionError("");
    try {
      const snapshot = await fetchConsistentEventSnapshot(apiClient, event.eventId);
      const csvContent = buildEventCsv({
        event: snapshot.event,
        registrations: snapshot.registrations,
        dishes: snapshot.dishes,
      });
      const filename = buildCsvFilename(snapshot.event);
      triggerCsvDownload(csvContent, filename);
      showToast({
        title: "CSV report exported",
        description: `Downloaded ${filename} across ${snapshot.registrations.length} registration(s).`,
        variant: "success",
      });
    } catch (err) {
      const msg = err.message || "Unable to complete CSV export. No partial file was downloaded.";
      setActionError(`CSV export aborted: ${msg}`);
      showToast({
        title: "CSV export failed",
        description: msg,
        variant: "danger",
      });
    } finally {
      setExportingCsv(false);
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

  if (!event) {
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
            <Button variant="secondary" size="sm" onClick={reload}>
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
  const basePath = `/hr/events/${encodeURIComponent(event.eventId)}`;
  const tabItems = [
    {
      id: "overview",
      label: "Overview",
      to: basePath,
      end: true,
      icon: LayoutDashboard,
    },
    {
      id: "registrations",
      label: "Registrations",
      to: `${basePath}/registrations`,
      icon: Users,
      count: registrations.length,
    },
    {
      id: "dishes",
      label: "Dishes",
      to: `${basePath}/dishes`,
      icon: UtensilsCrossed,
      count: dishes.length,
    },
    {
      id: "analysis",
      label: "Analysis",
      to: `${basePath}/analysis`,
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Navigation & Snapshot Sync Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/hr/events">
            <Button variant="ghost" size="sm" className="-ml-2">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Events
            </Button>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            {lastSyncedAt && (
              <span className="text-xs text-ink-muted tabular-nums">
                Synced: {formatIstDateTime(lastSyncedAt)}
              </span>
            )}
            <Button variant="ghost" size="sm" loading={refreshing} onClick={refresh}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
          </div>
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
            <Button
              variant="secondary"
              size="md"
              loading={exportingCsv}
              onClick={handleExportCsv}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>

            {eligibility.canEdit && (
              <Link to={`${basePath}/edit`}>
                <Button variant="secondary" size="md">
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit Event
                </Button>
              </Link>
            )}

            {eligibility.canDelete && (
              <Button variant="danger" size="md" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Event
              </Button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <AlertBanner
          variant="warning"
          title="Snapshot refresh interrupted"
          action={
            <Button variant="secondary" size="sm" onClick={refresh}>
              Retry Refresh
            </Button>
          }
        >
          {error}
        </AlertBanner>
      )}

      {actionError && (
        <AlertBanner variant="danger" title="Action failed">
          {actionError}
        </AlertBanner>
      )}

      {eligibility.isCompleted && (
        <AlertBanner variant="info" title="Read-Only Completed Archive">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            Completed events cannot be modified, reopened, or deleted. Registrations and dishes
            are preserved in read-only mode.
          </span>
        </AlertBanner>
      )}

      {/* Workspace Tabs + Reserved Future Modules */}
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between border-b border-hairline">
        <Tabs
          items={tabItems}
          ariaLabel="Event dashboard sections"
          className="border-b-0 flex-1"
        />
        <div className="flex flex-wrap items-center gap-1.5 pb-2 xl:pb-0">
          <span
            aria-disabled="true"
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-hairline px-2 py-1 text-[11px] font-medium text-ink-muted"
          >
            <Lock className="h-3 w-3" aria-hidden="true" />
            AI Assistant (Stage 8)
          </span>
        </div>
      </div>

      {/* Active Sub-View */}
      <EventWorkspaceContext.Provider
        value={{
          event,
          registrations,
          dishes,
          dishesByRegistrationId,
          metrics,
          duplicateGroups,
          duplicateRegistrationIds,
          eligibility,
          transitioningTo,
          exportingCsv,
          handleStatusTransition,
          handleCopyLink,
          handleExportCsv,
          refresh,
        }}
      >
        {outlet || <EventOverviewPage />}
      </EventWorkspaceContext.Provider>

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
