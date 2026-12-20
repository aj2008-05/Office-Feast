import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiClient } from "../api/apiClient.js";
import { fetchConsistentEventSnapshot } from "../api/paginatedFetch.js";
import {
  computeEventOverviewMetrics,
  findDuplicateRegistrationGroups,
  joinDishesWithRegistrations,
} from "../utils/eventMetrics.js";

export const EventWorkspaceContext = createContext(null);

export function useWorkspaceContext() {
  return useContext(EventWorkspaceContext);
}

/**
 * Shared workspace hook for /hr/events/:eventId sub-views (Overview, Registrations, Dishes).
 * Collects all cursor-paginated registration and dish pages alongside a consistent event snapshot.
 */
export function useEventWorkspace(eventId) {
  const [event, setEvent] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState("");

  const loadSnapshot = useCallback(
    async ({ silent = false } = {}) => {
      if (!eventId) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const snapshot = await fetchConsistentEventSnapshot(apiClient, eventId);
        setEvent(snapshot.event);
        setRegistrations(snapshot.registrations);
        setDishes(snapshot.dishes);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (!silent) {
          setEvent(null);
          setRegistrations([]);
          setDishes([]);
        }
        setError(err.message || "Unable to load event workspace data.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [eventId]
  );

  useEffect(() => {
    setEvent(null);
    setRegistrations([]);
    setDishes([]);
    setLastSyncedAt("");
    loadSnapshot({ silent: false });
  }, [loadSnapshot]);

  const metrics = useMemo(
    () => computeEventOverviewMetrics(registrations, dishes, event),
    [registrations, dishes, event]
  );

  const joinedDishes = useMemo(
    () => joinDishesWithRegistrations(dishes, registrations),
    [dishes, registrations]
  );

  const dishesByRegistrationId = useMemo(() => {
    const map = new Map();
    for (const dish of joinedDishes) {
      const list = map.get(dish.registrationId) || [];
      list.push(dish);
      map.set(dish.registrationId, list);
    }
    return map;
  }, [joinedDishes]);

  const duplicateGroups = useMemo(
    () => findDuplicateRegistrationGroups(registrations),
    [registrations]
  );

  const duplicateRegistrationIds = useMemo(() => {
    const ids = new Set();
    for (const group of duplicateGroups) {
      for (const reg of group) {
        ids.add(reg.registrationId);
      }
    }
    return ids;
  }, [duplicateGroups]);

  return {
    event,
    setEvent,
    registrations,
    dishes: joinedDishes,
    dishesByRegistrationId,
    metrics,
    duplicateGroups,
    duplicateRegistrationIds,
    loading,
    refreshing,
    error,
    lastSyncedAt,
    refresh: () => loadSnapshot({ silent: Boolean(event) }),
    reload: () => loadSnapshot({ silent: false }),
  };
}
