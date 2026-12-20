import { useMemo, useState } from "react";
import { Check, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { ALERT_STATUSES, FOOD_SAFETY_DISCLAIMER } from "../../config/constants.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { Select } from "../ui/Select.jsx";

const ALERT_STATUS_BADGE = {
  Pending: "warning",
  Reviewed: "teal",
  Resolved: "success",
  Ignored: "neutral",
};

const ALERT_TYPE_BADGE = {
  "Allergen Review": "danger",
  "Dietary Review": "warning",
  "Category Imbalance": "amber",
  "Similar Dishes": "amber",
  "Serving Estimate": "warning",
};

/**
 * Displays structured alerts for either the latest or a retained historical run,
 * preserving original type and message and enforcing Open/Closed status updates.
 */
export function AlertsTable({
  alerts = [],
  canModifyAlerts = false,
  isCompleted = false,
  updatingAlertId = "",
  alertError = "",
  onUpdateStatus,
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filteredAlerts = useMemo(() => {
    if (statusFilter === "ALL") return alerts;
    return alerts.filter((alert) => alert.status === statusFilter);
  }, [alerts, statusFilter]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <CardTitle>Analysis Review Alerts ({alerts.length})</CardTitle>
          <CardDescription>
            Original alert types and messages remain preserved. Updating alert status does not
            modify employee registrations or dishes.
          </CardDescription>
        </div>

        <div className="w-full sm:w-44 shrink-0">
          <Select
            label="Alert Status Filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            {ALERT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </Select>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {alertError && (
          <AlertBanner variant="danger" title="Could not update alert">
            {alertError}
          </AlertBanner>
        )}

        {!canModifyAlerts && alerts.length > 0 && (
          <AlertBanner variant="info" title="Alert Updates Disabled">
            {isCompleted
              ? "Completed events are read-only archives. Alert statuses cannot be changed."
              : "Alerts can only be updated while the event is Open or Closed."}
          </AlertBanner>
        )}

        {alerts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-hairline-strong bg-subtle/40 px-4 py-6 text-center text-sm text-ink-secondary">
            No review alerts were raised for this analysis run.
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-hairline-strong bg-subtle/40 px-4 py-6 text-center text-sm text-ink-secondary">
            No alerts match the selected status filter ({statusFilter}).
          </div>
        ) : (
          <ul className="space-y-3">
            {filteredAlerts.map((alert) => {
              const isBusy = updatingAlertId === alert.alertId;
              return (
                <li
                  key={alert.alertId}
                  className="rounded-lg border border-hairline bg-surface p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={ALERT_TYPE_BADGE[alert.type] || "neutral"}>
                        {alert.type}
                      </Badge>
                      <Badge variant={ALERT_STATUS_BADGE[alert.status] || "neutral"} dot>
                        {alert.status}
                      </Badge>
                    </div>
                    <span className="font-mono text-[11px] text-ink-muted">{alert.alertId}</span>
                  </div>

                  <p className="text-sm leading-relaxed text-ink">{alert.message}</p>

                  {canModifyAlerts && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                      <span className="text-xs text-ink-muted mr-1">Set status:</span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={alert.status === "Reviewed" || Boolean(updatingAlertId)}
                        loading={isBusy}
                        aria-label={`Mark Reviewed ${alert.alertId}`}
                        onClick={() => onUpdateStatus(alert.alertId, "Reviewed")}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark Reviewed
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={alert.status === "Resolved" || Boolean(updatingAlertId)}
                        loading={isBusy}
                        aria-label={`Resolve ${alert.alertId}`}
                        onClick={() => onUpdateStatus(alert.alertId, "Resolved")}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Resolve
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={alert.status === "Ignored" || Boolean(updatingAlertId)}
                        loading={isBusy}
                        aria-label={`Ignore ${alert.alertId}`}
                        onClick={() => onUpdateStatus(alert.alertId, "Ignored")}
                      >
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Ignore
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <AlertBanner variant="warning" title="Advisory Food-Safety Disclaimer">
          <span className="inline-flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{FOOD_SAFETY_DISCLAIMER}</span>
          </span>
        </AlertBanner>
      </CardContent>
    </Card>
  );
}
