import { AlertTriangle, RefreshCw } from "lucide-react";
import { formatIstDateTime } from "../../utils/formatters.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Button } from "../ui/Button.jsx";

/**
 * Prominent banner triggered exclusively by the backend-computed isOutdated boolean
 * when registrations or dishes changed after the snapshot's dataUpdatedAt timestamp.
 */
export function OutdatedAnalysisBanner({
  dataUpdatedAt,
  canRerun = false,
  running = false,
  isCompleted = false,
  onRerun,
}) {
  return (
    <AlertBanner
      variant="warning"
      title="Outdated Analysis Results — Source Data Changed"
      action={
        canRerun && (
          <Button variant="accent" size="sm" loading={running} onClick={onRerun}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Re-run Analysis
          </Button>
        )
      }
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          Registrations or dishes were added, edited, or deleted after this analysis snapshot was
          captured (snapshot source time:{" "}
          <span className="font-mono tabular-nums">{formatIstDateTime(dataUpdatedAt)}</span>). Do
          not treat these figures as current.
          {isCompleted
            ? " Because this event is Completed, results remain archived in read-only mode."
            : canRerun
              ? " Re-run analysis to evaluate the latest event data."
              : ""}
        </p>
      </div>
    </AlertBanner>
  );
}
