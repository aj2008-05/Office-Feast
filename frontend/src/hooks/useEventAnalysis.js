import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../api/apiClient.js";
import { collectAllPages } from "../api/paginatedFetch.js";

/**
 * Coordinates Python Analysis execution, latest result inspection,
 * paginated analysis history (newest-first), and alert status updates.
 */
export function useEventAnalysis(eventId) {
  const [latestAnalysis, setLatestAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [updatingAlertId, setUpdatingAlertId] = useState("");
  const [error, setError] = useState("");

  const loadAnalysisState = useCallback(
    async ({ preserveSelection = false } = {}) => {
      if (!eventId) return;
      setLoading(true);
      setError("");
      try {
        const [latestRes, historyRuns] = await Promise.all([
          apiClient.getLatestAnalysis(eventId),
          collectAllPages((params) => apiClient.listAnalysisHistory(eventId, params)),
        ]);

        const latest = latestRes?.data || null;
        setLatestAnalysis(latest);
        setHistory(historyRuns);

        setSelectedRunId((prev) => {
          if (preserveSelection && prev && historyRuns.some((r) => r.analysisId === prev)) {
            return prev;
          }
          return latest?.analysisId || historyRuns[0]?.analysisId || "";
        });
      } catch (err) {
        setError(err.message || "Unable to load analysis results.");
      } finally {
        setLoading(false);
      }
    },
    [eventId]
  );

  useEffect(() => {
    setLatestAnalysis(null);
    setHistory([]);
    setSelectedRunId("");
    loadAnalysisState({ preserveSelection: false });
  }, [loadAnalysisState]);

  const activeRun = useMemo(() => {
    if (selectedRunId) {
      const matched = history.find((run) => run.analysisId === selectedRunId);
      if (matched) return matched;
    }
    return latestAnalysis;
  }, [history, latestAnalysis, selectedRunId]);

  const isInspectingHistorical = Boolean(
    activeRun && latestAnalysis && activeRun.analysisId !== latestAnalysis.analysisId
  );

  const runAnalysis = async () => {
    if (!eventId || running) return null;
    setRunning(true);
    setError("");
    try {
      const res = await apiClient.analyseEvent(eventId);
      const created = res?.data || null;
      await loadAnalysisState({ preserveSelection: false });
      if (created?.analysisId) {
        setSelectedRunId(created.analysisId);
      }
      return created;
    } catch (err) {
      setError(err.message || "Unable to run event analysis right now.");
      throw err;
    } finally {
      setRunning(false);
    }
  };

  const updateAlertStatus = async (alertId, nextStatus) => {
    if (!eventId || !alertId || updatingAlertId) return null;
    setUpdatingAlertId(alertId);
    setError("");
    try {
      const res = await apiClient.updateAlertStatus(eventId, alertId, nextStatus);
      const updatedAlert = res?.data;
      if (updatedAlert) {
        const patchRun = (run) =>
          !run
            ? run
            : {
                ...run,
                alerts: (run.alerts || []).map((a) =>
                  a.alertId === alertId ? { ...a, status: updatedAlert.status } : a
                ),
              };
        setLatestAnalysis((prev) => patchRun(prev));
        setHistory((prev) => prev.map(patchRun));
      }
      return updatedAlert;
    } catch (err) {
      setError(err.message || "Unable to update alert status.");
      throw err;
    } finally {
      setUpdatingAlertId("");
    }
  };

  return {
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
    reload: () => loadAnalysisState({ preserveSelection: true }),
    runAnalysis,
    updateAlertStatus,
  };
}
