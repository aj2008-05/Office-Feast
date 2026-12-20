import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, PlusCircle, RefreshCw, Search, X } from "lucide-react";
import { apiClient } from "../../api/apiClient.js";
import { EVENT_STATUSES, VALIDATION_LIMITS } from "../../config/constants.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useToast } from "../../hooks/useToast.js";
import { buildPublicRegistrationUrl, copyTextToClipboard } from "../../utils/clipboard.js";
import { EventCard } from "../../components/dashboard/EventCard.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { EmptyState } from "../../components/ui/EmptyState.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";
import { Tabs } from "../../components/ui/Tabs.jsx";

const FILTER_TABS = ["All", ...EVENT_STATUSES];

export function HrEventsPage({ pageLimit = VALIDATION_LIMITS.DEFAULT_PAGE_LIMIT }) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 180);

  const [events, setEvents] = useState([]);
  const [nextToken, setNextToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");

  const loadFirstPage = useCallback(async () => {
    setLoading(true);
    setError("");
    setPageError("");
    try {
      const params = { limit: pageLimit };
      if (statusFilter !== "All") {
        params.status = statusFilter;
      }
      const res = await apiClient.listEvents(params);
      setEvents(Array.isArray(res?.data) ? res.data : []);
      setNextToken(res?.nextToken ?? null);
    } catch (err) {
      setError(err.message || "Unable to load events.");
      setEvents([]);
      setNextToken(null);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, pageLimit]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage]);

  const handleLoadMore = async () => {
    if (!nextToken || loadingMore) return;
    setLoadingMore(true);
    setPageError("");
    try {
      const params = { limit: pageLimit, nextToken };
      if (statusFilter !== "All") {
        params.status = statusFilter;
      }
      const res = await apiClient.listEvents(params);
      const nextItems = Array.isArray(res?.data) ? res.data : [];
      setEvents((prev) => {
        const seen = new Set(prev.map((e) => e.eventId));
        return [...prev, ...nextItems.filter((e) => !seen.has(e.eventId))];
      });
      setNextToken(res?.nextToken ?? null);
    } catch (err) {
      setPageError(err.message || "Unable to load additional events.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLoadAllRemaining = async () => {
    if (!nextToken || loadingMore) return;
    setLoadingMore(true);
    setPageError("");
    let cursor = nextToken;
    const accumulated = [...events];
    const seenIds = new Set(accumulated.map((e) => e.eventId));
    const seenCursors = new Set();

    try {
      while (cursor !== null) {
        if (seenCursors.has(cursor)) break;
        seenCursors.add(cursor);

        const params = { limit: pageLimit, nextToken: cursor };
        if (statusFilter !== "All") params.status = statusFilter;
        const res = await apiClient.listEvents(params);
        const pageItems = Array.isArray(res?.data) ? res.data : [];
        for (const item of pageItems) {
          if (!seenIds.has(item.eventId)) {
            seenIds.add(item.eventId);
            accumulated.push(item);
          }
        }
        cursor = res?.nextToken ?? null;
      }
      setEvents(accumulated);
      setNextToken(null);
    } catch (err) {
      setEvents(accumulated);
      setNextToken(cursor);
      setPageError(err.message || "Unable to load all remaining events.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleCopyLink = async (event) => {
    const url = buildPublicRegistrationUrl(event.eventId);
    const result = await copyTextToClipboard(url);
    if (result.ok) {
      showToast({
        title: "Registration link copied",
        description: `Copied public link for ${event.eventName}.`,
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

  const filteredEvents = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    if (!query) return events;
    return events.filter(
      (evt) =>
        evt.eventName?.toLowerCase().includes(query) ||
        evt.eventId?.toLowerCase().includes(query) ||
        evt.eventDate?.toLowerCase().includes(query)
    );
  }, [events, debouncedSearch]);

  const tabItems = FILTER_TABS.map((status) => ({
    id: status,
    label: status,
    active: statusFilter === status,
    onClick: () => setStatusFilter(status),
  }));

  const hasActiveFilters = statusFilter !== "All" || searchInput.trim() !== "";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Potluck Events</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Create events, share public employee registration links, and manage event lifecycles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={loadFirstPage}
            disabled={loading || loadingMore}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
          <Link to="/hr/events/new">
            <Button variant="primary" size="md">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Button>
          </Link>
        </div>
      </div>

      {/* Status Filter Tabs & Client-Side Search */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <Tabs
            items={tabItems}
            ariaLabel="Filter events by status"
            className="flex-1"
          />

          <div className="relative w-full md:w-72">
            <label htmlFor="event-search-input" className="sr-only">
              Search events
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="event-search-input"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search loaded events..."
              className="w-full min-h-[42px] rounded-lg border border-hairline-strong bg-surface pl-9 pr-9 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand-amber"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {debouncedSearch.trim() !== "" && nextToken !== null && (
          <AlertBanner
            variant="info"
            title="Searching currently loaded events"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={handleLoadAllRemaining}
                loading={loadingMore}
              >
                Load All Remaining
              </Button>
            }
          >
            Additional events exist on the server. Load remaining pages to search across all events.
          </AlertBanner>
        )}
      </div>

      {/* Error State */}
      {error && (
        <AlertBanner
          variant="danger"
          title="Could not load events"
          action={
            <Button variant="secondary" size="sm" onClick={loadFirstPage}>
              Retry
            </Button>
          }
        >
          {error}
        </AlertBanner>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : !error && filteredEvents.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={hasActiveFilters ? "No matching events" : "No potluck events yet"}
          description={
            hasActiveFilters
              ? "No loaded events match your current status filter or search query."
              : "Get started by creating your first office potluck event to generate a shareable RSVP link."
          }
          action={
            hasActiveFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setStatusFilter("All");
                  setSearchInput("");
                }}
              >
                Reset Filters
              </Button>
            ) : (
              <Link to="/hr/events/new">
                <Button variant="primary">
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Create First Event
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <>
          <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((evt) => (
              <EventCard key={evt.eventId} event={evt} onCopyLink={handleCopyLink} />
            ))}
          </div>

          {pageError && (
            <AlertBanner
              variant="danger"
              title="Pagination error"
              action={
                <Button variant="secondary" size="sm" onClick={handleLoadMore}>
                  Retry
                </Button>
              }
            >
              {pageError}
            </AlertBanner>
          )}

          <div className="flex flex-col items-center justify-between gap-3 border-t border-hairline pt-4 sm:flex-row">
            <p className="text-xs text-ink-secondary tabular-nums">
              Showing {filteredEvents.length} of {events.length} loaded event
              {events.length === 1 ? "" : "s"}
              {nextToken ? " (more available)" : ""}
            </p>

            {nextToken && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleLoadMore}
                loading={loadingMore}
              >
                Load More Events
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
