import { Clock, Eye, History } from "lucide-react";
import { formatIstDateTime } from "../../utils/formatters.js";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { EmptyState } from "../ui/EmptyState.jsx";

/**
 * Displays retained analysis runs newest-first across all retrieved history pages,
 * clearly distinguishing Latest vs Historical runs and Current vs Outdated freshness.
 */
export function AnalysisHistoryList({
  history = [],
  latestAnalysisId = "",
  selectedRunId = "",
  onSelectRun,
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Analysis Execution History ({history.length})</CardTitle>
        <CardDescription>
          Retained runs ordered newest-first. Click any execution to inspect its findings and
          manage its alerts.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {history.length === 0 ? (
          <EmptyState
            icon={History}
            title="No analysis history recorded"
            description="Run Analyse Event to generate the first deterministic analysis snapshot."
            className="py-8"
          />
        ) : (
          <ul className="space-y-2.5">
            {history.map((run, index) => {
              const isLatest = latestAnalysisId ? run.analysisId === latestAnalysisId : index === 0;
              const isSelected = selectedRunId === run.analysisId;
              const pendingCount = (run.alerts || []).filter((a) => a.status === "Pending").length;

              return (
                <li
                  key={run.analysisId}
                  className={`flex flex-col gap-3 rounded-lg border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    isSelected
                      ? "border-brand-amber bg-[#FEF3C7]/25"
                      : "border-hairline bg-surface hover:bg-subtle/40"
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-brand-amber shrink-0" aria-hidden="true" />
                        {formatIstDateTime(run.analysedAt)}
                      </span>
                      <Badge variant={isLatest ? "teal" : "neutral"}>
                        {isLatest ? "Latest Run" : "Historical Run"}
                      </Badge>
                      <Badge variant={run.isOutdated ? "warning" : "success"}>
                        {run.isOutdated ? "Outdated" : "Current"}
                      </Badge>
                    </div>

                    <p className="text-xs text-ink-secondary tabular-nums">
                      Source snapshot: {formatIstDateTime(run.dataUpdatedAt)} • Attending:{" "}
                      {run.attendanceCount} • Est. servings: {run.totalEstimatedServings} • Alerts:{" "}
                      {(run.alerts || []).length} ({pendingCount} pending)
                    </p>
                    <p className="font-mono text-[11px] text-ink-muted truncate">{run.analysisId}</p>
                  </div>

                  <Button
                    variant={isSelected ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => onSelectRun(run.analysisId)}
                    aria-label={`Inspect ${isLatest ? "latest" : "historical"} run ${run.analysisId}`}
                    className="shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {isSelected ? "Viewing" : "Inspect Run"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
