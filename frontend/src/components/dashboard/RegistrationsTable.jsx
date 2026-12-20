import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Pencil, Search, Trash2, Users } from "lucide-react";
import { normalizeText } from "../../utils/formatters.js";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Card } from "../ui/Card.jsx";
import { EmptyState } from "../ui/EmptyState.jsx";
import { Input } from "../ui/Input.jsx";
import { Select } from "../ui/Select.jsx";

const MISSING_DEPT_FILTER = "__NO_DEPARTMENT__";

/**
 * Searchable, filterable, paginated Registrations table with mobile card fallback.
 */
export function RegistrationsTable({
  registrations = [],
  dishesByRegistrationId = new Map(),
  duplicateRegistrationIds = new Set(),
  isReadOnly = false,
  onView,
  onEdit,
  onDelete,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [rsvpFilter, setRsvpFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [intentFilter, setIntentFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const departments = useMemo(() => {
    const map = new Map();
    let hasMissing = false;
    for (const reg of registrations) {
      const cleaned = normalizeText(reg.department || "");
      if (!cleaned) {
        hasMissing = true;
      } else {
        const key = cleaned.toLowerCase();
        if (!map.has(key)) map.set(key, cleaned);
      }
    }
    return {
      named: Array.from(map.values()).sort((a, b) => a.localeCompare(b)),
      hasMissing,
    };
  }, [registrations]);

  const filtered = useMemo(() => {
    const q = normalizeText(searchQuery).toLowerCase();
    return registrations.filter((reg) => {
      if (rsvpFilter !== "ALL" && reg.rsvpStatus !== rsvpFilter) return false;

      if (departmentFilter !== "ALL") {
        const dept = normalizeText(reg.department || "");
        if (departmentFilter === MISSING_DEPT_FILTER) {
          if (dept !== "") return false;
        } else if (dept.toLowerCase() !== departmentFilter.toLowerCase()) {
          return false;
        }
      }

      if (intentFilter === "BRINGING" && !reg.bringingDish) return false;
      if (intentFilter === "NOT_BRINGING" && reg.bringingDish) return false;

      if (q) {
        const haystack = [
          reg.employeeName,
          reg.department,
          reg.registrationId,
          reg.comments,
          ...(reg.dietaryPreferences || []),
          ...(reg.allergies || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [registrations, searchQuery, rsvpFilter, departmentFilter, intentFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, rsvpFilter, departmentFilter, intentFilter, pageSize]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    rsvpFilter !== "ALL" ||
    departmentFilter !== "ALL" ||
    intentFilter !== "ALL";

  const clearFilters = () => {
    setSearchQuery("");
    setRsvpFilter("ALL");
    setDepartmentFilter("ALL");
    setIntentFilter("ALL");
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3">
            <label htmlFor="reg-search" className="block text-xs font-medium text-ink-secondary mb-1">
              Search Registrations
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <Input
                id="reg-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name, ID, tag, or note..."
                inputClassName="pl-9"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <Select
              label="RSVP Status"
              value={rsvpFilter}
              onChange={(e) => setRsvpFilter(e.target.value)}
            >
              <option value="ALL">All RSVPs</option>
              <option value="Attending">Attending</option>
              <option value="Not Attending">Not Attending</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <Select
              label="Department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {departments.named.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
              {departments.hasMissing && (
                <option value={MISSING_DEPT_FILTER}>No Department</option>
              )}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <Select
              label="Food Contribution"
              value={intentFilter}
              onChange={(e) => setIntentFilter(e.target.value)}
            >
              <option value="ALL">All Intent</option>
              <option value="BRINGING">Bringing Food</option>
              <option value="NOT_BRINGING">Not Bringing Food</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <Select
              label="Rows Per Page"
              value={String(pageSize)}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              <option value="10">10 per page</option>
              <option value="25">25 per page</option>
              <option value="50">50 per page</option>
            </Select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5 text-xs text-ink-secondary">
            <span>
              Showing {filtered.length} matching of {registrations.length} registrations
            </span>
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          </div>
        )}
      </Card>

      {registrations.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No employee registrations yet"
          description="When employees submit RSVPs from the public link, they will appear here for HR review."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No registrations match your filters"
          description="Adjust your search query or clear filters to inspect all submissions."
          action={
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden lg:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-hairline bg-subtle text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">RSVP</th>
                    <th className="px-4 py-3">Food Intent</th>
                    <th className="px-4 py-3">Preferences & Allergies</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {pageItems.map((reg) => {
                    const attached = dishesByRegistrationId.get(reg.registrationId) || [];
                    const isDup = duplicateRegistrationIds.has(reg.registrationId);
                    return (
                      <tr key={reg.registrationId} className="hover:bg-subtle/35 transition-colors">
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-ink">{reg.employeeName}</span>
                            {isDup && <Badge variant="warning">Possible Duplicate</Badge>}
                          </div>
                          <p className="text-xs text-ink-secondary">
                            {reg.department || "No department"}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <Badge variant={reg.rsvpStatus === "Attending" ? "success" : "neutral"} dot>
                            {reg.rsvpStatus}
                          </Badge>
                        </td>

                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          {reg.rsvpStatus === "Not Attending" ? (
                            <span className="text-xs text-ink-muted">—</span>
                          ) : (
                            <Badge variant={reg.bringingDish ? "amber" : "neutral"}>
                              {reg.bringingDish
                                ? `Bringing (${attached.length} dish${
                                    attached.length === 1 ? "" : "es"
                                  })`
                                : "No Dish"}
                            </Badge>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap gap-1">
                            {(reg.dietaryPreferences || []).map((pref) => (
                              <Badge key={pref} variant="teal">
                                {pref}
                              </Badge>
                            ))}
                            {(reg.allergies || []).map((allergy) => (
                              <Badge key={allergy} variant="danger">
                                Allergy: {allergy}
                              </Badge>
                            ))}
                            {(!reg.dietaryPreferences || reg.dietaryPreferences.length === 0) &&
                              (!reg.allergies || reg.allergies.length === 0) && (
                                <span className="text-xs text-ink-muted">None</span>
                              )}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View ${reg.employeeName}`}
                              onClick={() => onView(reg)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Button>
                            {!isReadOnly && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Edit ${reg.employeeName}`}
                                  onClick={() => onEdit(reg)}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Edit
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Delete ${reg.employeeName}`}
                                  className="text-[#B91C1C] hover:bg-[#FEE2E2]/60"
                                  onClick={() => onDelete(reg)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Delete
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile & Tablet Card List */}
          <div className="space-y-3 lg:hidden">
            {pageItems.map((reg) => {
              const attached = dishesByRegistrationId.get(reg.registrationId) || [];
              const isDup = duplicateRegistrationIds.has(reg.registrationId);
              return (
                <Card key={reg.registrationId} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-ink">{reg.employeeName}</p>
                      <p className="text-xs text-ink-secondary">
                        {reg.department || "No department"}
                      </p>
                    </div>
                    <Badge variant={reg.rsvpStatus === "Attending" ? "success" : "neutral"} dot>
                      {reg.rsvpStatus}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {isDup && <Badge variant="warning">Possible Duplicate</Badge>}
                    {reg.rsvpStatus === "Attending" && (
                      <Badge variant={reg.bringingDish ? "amber" : "neutral"}>
                        {reg.bringingDish
                          ? `Bringing (${attached.length} dish${attached.length === 1 ? "" : "es"})`
                          : "No Dish"}
                      </Badge>
                    )}
                    {(reg.dietaryPreferences || []).map((pref) => (
                      <Badge key={pref} variant="teal">
                        {pref}
                      </Badge>
                    ))}
                    {(reg.allergies || []).map((allergy) => (
                      <Badge key={allergy} variant="danger">
                        Allergy: {allergy}
                      </Badge>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                    <Button variant="secondary" size="sm" onClick={() => onView(reg)}>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View
                    </Button>
                    {!isReadOnly && (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => onEdit(reg)}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => onDelete(reg)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-hairline bg-surface px-4 py-3 text-xs text-ink-secondary">
            <span className="tabular-nums">
              Showing {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} registrations
              (Page {safePage} of {totalPages})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
