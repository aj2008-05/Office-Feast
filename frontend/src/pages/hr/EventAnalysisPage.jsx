import { useState } from "react";
import {
  Activity,
  Clock,
  Download,
  History,
  Lock,
  PlayCircle,
  RefreshCw,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { AlertsTable } from "../../components/analysis/AlertsTable.jsx";
import { AnalysisHistoryList } from "../../components/analysis/AnalysisHistoryList.jsx";
import { FindingsList } from "../../components/analysis/FindingsList.jsx";
import { OutdatedAnalysisBanner } from "../../components/analysis/OutdatedAnalysisBanner.jsx";
import { CategoryDistributionChart } from "../../components/charts/CategoryDistributionChart.jsx";
import { StatCard } from "../../components/dashboard/StatCard.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/Card.jsx";
import { EmptyState } from "../../components/ui/EmptyState.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";
import { CSV_COLUMNS, FOOD_CATEGORIES } from "../../config/constants.js";
import { useEventAnalysis } from "../../hooks/useEventAnalysis.js";
import { useWorkspaceContext } from "../../hooks/useEventWorkspace.js";
import { useToast } from "../../hooks/useToast.js";
import { formatIstDateTime } from "../../utils/formatters.js";

export function EventAnalysisPage() {
  const { showToast } = useToast();
  const { event, eligibility, refresh, handleExportCsv, exportingCsv } = useWorkspaceContext();
  const analysisState = useEventAnalysis(event?.eventId);

  const {
    latestAnalysis,
    history,
    activeRun,
    selectedRunId,
    setSelectedRunId,
    isInspectingHistorical,
    loading,
    running,
    updatingAlertId,
    error,
    reload,
    runAnalysis,
    updateAlertStatus,
  } = analysisState;

  const [runError, setRunError] = useState("");
  const [alertError, setAlertError] = useState("");

  if (!event) return null;

  const isDraft = event.status === "Draft";
  const isCompleted = eligibility.isCompleted;
  const canMutateAnalysis = event.status === "Open" || event.status === "Closed";

  const handleRunAnalysis = async () => {
    setRunError("");
    setAlertError("");
    try {
      await runAnalysis();
      await refresh();
      showToast({
        title: "Analysis completed",
        description: "Deterministic evaluation ran against the latest registrations and dishes.",
        variant: "success",
      });
    } catch (err) {
      setRunError(err.message || "Could not run event analysis.");
    }
  };

  const handleUpdateAlert = async (alertId, nextStatus) => {
    setAlertError("");
    try {
      await updateAlertStatus(alertId, nextStatus);
      await refresh();
      showToast({
        title: `Alert marked ${nextStatus}`,
        description: "Original finding message and source event records remain unchanged.",
        variant: "success",
      });
    } catch (err) {
      setAlertError(err.message || "Unable to update alert status.");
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

  const totalAnalysedDishes = activeRun
    ? Object.values(activeRun.categoryDistribution || {}).reduce((sum, count) => sum + (Number(count) || 0), 0)
    : 0;
  const missingAnalysedCategories = activeRun
    ? FOOD_CATEGORIES.filter((cat) => (activeRun.categoryDistribution?.[cat] || 0) === 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Section Header & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Event Analysis & Reports
          </h2>
          <p className="text-xs text-ink-secondary">
            Deterministic Python engine insights, review alerts, execution history, and privacy-safe
            CSV reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={reload} disabled={running}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Reload Analysis
          </Button>

          {canMutateAnalysis && (
            <Button
              variant="accent"
              size="md"
              loading={running}
              onClick={handleRunAnalysis}
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              {latestAnalysis ? "Re-run Analysis" : "Analyse Event"}
            </Button>
          )}
        </div>
      </div>

      {/* Lifecycle Notices */}
      {isDraft && (
        <AlertBanner variant="info" title="Draft Event — Analysis Unavailable">
          Open registration before running event analysis or updating alerts. CSV export remains
          available.
        </AlertBanner>
      )}

      {isCompleted && (
        <AlertBanner variant="info" title="Completed Event — Read-Only Historical Analysis">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Re-running analysis and changing alert statuses are disabled. Retained historical runs
            and CSV report exports remain available.
          </span>
        </AlertBanner>
      )}

      {(error || runError) && (
        <AlertBanner
          variant="danger"
          title="Analysis error"
          action={
            error && (
              <Button variant="secondary" size="sm" onClick={reload}>
                Retry
              </Button>
            )
          }
        >
          {runError || error}
        </AlertBanner>
      )}

      {/* Historical Inspection Warning Banner */}
      {isInspectingHistorical && activeRun && (
        <AlertBanner
          variant="info"
          title="Inspecting Historical Execution (Not Latest Run)"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedRunId(latestAnalysis.analysisId)}
            >
              Return to Latest Run
            </Button>
          }
        >
          You are viewing retained run{" "}
          <span className="font-mono">{activeRun.analysisId}</span> executed on{" "}
          <span className="tabular-nums">{formatIstDateTime(activeRun.analysedAt)}</span>.
        </AlertBanner>
      )}

      {/* Outdated Snapshot Warning Banner */}
      {activeRun?.isOutdated && (
        <OutdatedAnalysisBanner
          dataUpdatedAt={activeRun.dataUpdatedAt}
          canRerun={false}
          isCompleted={isCompleted}
        />
      )}

      {/* No Analysis Yet Empty State */}
      {!activeRun ? (
        <EmptyState
          icon={Activity}
          title="No analysis has been run for this event"
          description={
            canMutateAnalysis
              ? "Click Analyse Event above to evaluate category coverage, dish name similarity, serving estimates, and declared dietary or allergen overlaps."
              : "No historical analysis runs were recorded for this event."
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Active Run Snapshot Metadata & Summary Cards */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={isInspectingHistorical ? "neutral" : "teal"}>
                  {isInspectingHistorical ? "Historical Snapshot" : "Latest Snapshot"}
                </Badge>
                <Badge variant={activeRun.isOutdated ? "warning" : "success"}>
                  {activeRun.isOutdated ? "Outdated" : "Current"}
                </Badge>
                <span className="font-mono text-xs text-ink-muted">{activeRun.analysisId}</span>
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-ink-secondary tabular-nums">
                <Clock className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                Analysed: {formatIstDateTime(activeRun.analysedAt)}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                label="Snapshot Attending"
                value={activeRun.attendanceCount}
                subtext="Confirmed attendees at time of analysis"
                icon={Users}
              />
              <StatCard
                label="Snapshot Est. Servings"
                value={activeRun.totalEstimatedServings}
                subtext="Employee-estimated servings (advisory baseline)"
                icon={UtensilsCrossed}
                tone="success"
              />
              <StatCard
                label="Analysed Dishes"
                value={totalAnalysedDishes}
                subtext={`Source updated: ${formatIstDateTime(activeRun.dataUpdatedAt)}`}
                icon={History}
                tone={activeRun.isOutdated ? "warning" : "default"}
              />
            </div>
          </Card>

          {/* Category Visualization & Deterministic Findings */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <CategoryDistributionChart
                categoryDistribution={activeRun.categoryDistribution}
                totalDishes={totalAnalysedDishes}
                missingCategories={missingAnalysedCategories}
              />
            </div>
            <div className="lg:col-span-6">
              <FindingsList
                findings={activeRun.findings || []}
                attendanceCount={activeRun.attendanceCount}
                totalEstimatedServings={activeRun.totalEstimatedServings}
              />
            </div>
          </div>

          {/* Alerts Management */}
          <AlertsTable
            alerts={activeRun.alerts || []}
            canModifyAlerts={canMutateAnalysis}
            isCompleted={isCompleted}
            updatingAlertId={updatingAlertId}
            alertError={alertError}
            onUpdateStatus={handleUpdateAlert}
          />
        </div>
      )}

      {/* Analysis Execution History */}
      <AnalysisHistoryList
        history={history}
        latestAnalysisId={latestAnalysis?.analysisId || ""}
        selectedRunId={selectedRunId}
        onSelectRun={(runId) => setSelectedRunId(runId)}
      />

      {/* Privacy-Safe CSV Report Card */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>CSV Event Report Export</CardTitle>
            <CardDescription>
              Generates an RFC 4180 UTF-8 CSV directly from a complete, consistency-verified
              snapshot of registrations and dishes (aborting cleanly if a page fails or changes).
            </CardDescription>
          </div>
          <Button
            variant="secondary"
            size="md"
            loading={exportingCsv}
            onClick={handleExportCsv}
            className="shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download CSV Report
          </Button>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-ink-secondary">
          <p>
            <span className="font-semibold text-ink">Columns ({CSV_COLUMNS.length}):</span>{" "}
            <code className="font-mono text-[11px]">{CSV_COLUMNS.join(", ")}</code>
          </p>
          <p>
            Includes registrations without dishes (blank dish columns) and repeats registration
            details per dish for multi-dish submissions. Allergies, dietary preferences, and free-form
            notes are omitted, and leading formula characters are neutralized for spreadsheet safety.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
