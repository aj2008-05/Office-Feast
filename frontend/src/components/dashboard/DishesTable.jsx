import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Pencil, Search, Trash2, UtensilsCrossed } from "lucide-react";
import {
  CATEGORY_COLORS,
  DIETARY_CLASSIFICATIONS,
  FOOD_CATEGORIES,
} from "../../config/constants.js";
import { normalizeText } from "../../utils/formatters.js";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Card } from "../ui/Card.jsx";
import { EmptyState } from "../ui/EmptyState.jsx";
import { Input } from "../ui/Input.jsx";
import { Select } from "../ui/Select.jsx";

const DIETARY_BADGE_VARIANT = {
  Vegetarian: "success",
  Vegan: "teal",
  "Non-vegetarian": "amber",
  "Other / Not specified": "neutral",
};

/**
 * Responsive searchable, category-filterable, paginated Dishes table for HR management.
 */
export function DishesTable({
  dishes = [],
  isReadOnly = false,
  onView,
  onEdit,
  onDelete,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [dietaryFilter, setDietaryFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const filtered = useMemo(() => {
    const q = normalizeText(searchQuery).toLowerCase();
    return dishes.filter((dish) => {
      if (categoryFilter !== "ALL" && dish.category !== categoryFilter) return false;
      const classification = dish.dietaryClassification?.[0] || "";
      if (dietaryFilter !== "ALL" && classification !== dietaryFilter) return false;

      if (q) {
        const haystack = [
          dish.dishName,
          dish.contributorName,
          dish.contributorDepartment,
          dish.category,
          dish.notes,
          ...(dish.ingredients || []),
          ...(dish.declaredAllergens || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [dishes, searchQuery, categoryFilter, dietaryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, dietaryFilter, pageSize]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || categoryFilter !== "ALL" || dietaryFilter !== "ALL";

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("ALL");
    setDietaryFilter("ALL");
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label htmlFor="dish-search" className="block text-xs font-medium text-ink-secondary mb-1">
              Search Dishes
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <Input
                id="dish-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Dish name, contributor, ingredient, or allergen..."
                inputClassName="pl-9"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <Select
              label="Food Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              {FOOD_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <Select
              label="Dietary Label"
              value={dietaryFilter}
              onChange={(e) => setDietaryFilter(e.target.value)}
            >
              <option value="ALL">All Labels</option>
              {DIETARY_CLASSIFICATIONS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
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
              Showing {filtered.length} matching of {dishes.length} dishes
            </span>
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          </div>
        )}
      </Card>

      {dishes.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="No dishes submitted yet"
          description="Submitted dishes from employees choosing to bring food will appear here alongside servings and declared allergens."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No dishes match your filters"
          description="Try another search term or reset your category filter."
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
                    <th className="px-4 py-3">Dish & Contributor</th>
                    <th className="px-4 py-3">Category & Diet</th>
                    <th className="px-4 py-3">Servings</th>
                    <th className="px-4 py-3">Ingredients & Allergens</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {pageItems.map((dish) => {
                    const classification =
                      dish.dietaryClassification?.[0] || "Other / Not specified";
                    return (
                      <tr key={dish.dishId} className="hover:bg-subtle/35 transition-colors">
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-ink">{dish.dishName}</p>
                          <p className="text-xs text-ink-secondary">
                            By {dish.contributorName || "Unknown contributor"}
                            {dish.contributorDepartment ? ` (${dish.contributorDepartment})` : ""}
                          </p>
                          {dish.notes && (
                            <p className="mt-1 line-clamp-2 max-w-xs text-xs text-ink-muted">
                              Note: {dish.notes}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-col items-start gap-1.5">
                            <Badge variant="neutral">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: CATEGORY_COLORS[dish.category] || "#475569",
                                }}
                                aria-hidden="true"
                              />
                              {dish.category}
                            </Badge>
                            <Badge variant={DIETARY_BADGE_VARIANT[classification] || "neutral"}>
                              {classification}
                            </Badge>
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top whitespace-nowrap font-mono font-semibold text-ink tabular-nums">
                          {dish.estimatedServings}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="space-y-1.5">
                            <p className="text-xs text-ink-secondary">
                              <span className="font-medium text-ink">Ingredients:</span>{" "}
                              {(dish.ingredients || []).join(", ")}
                            </p>
                            {dish.declaredAllergens?.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {dish.declaredAllergens.map((allergen) => (
                                  <Badge key={allergen} variant="warning">
                                    Allergen: {allergen}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[11px] text-ink-muted">No allergens declared</p>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View ${dish.dishName}`}
                              onClick={() => onView(dish)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Button>
                            {!isReadOnly && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Edit ${dish.dishName}`}
                                  onClick={() => onEdit(dish)}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Edit
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Delete ${dish.dishName}`}
                                  className="text-[#B91C1C] hover:bg-[#FEE2E2]/60"
                                  onClick={() => onDelete(dish)}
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
            {pageItems.map((dish) => {
              const classification =
                dish.dietaryClassification?.[0] || "Other / Not specified";
              return (
                <Card key={dish.dishId} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-ink">{dish.dishName}</p>
                      <p className="text-xs text-ink-secondary">
                        By {dish.contributorName || "Unknown contributor"}
                        {dish.contributorDepartment ? ` (${dish.contributorDepartment})` : ""}
                      </p>
                    </div>
                    <Badge variant="neutral" className="tabular-nums">
                      Est. {dish.estimatedServings} serving
                      {dish.estimatedServings === 1 ? "" : "s"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="neutral">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[dish.category] || "#475569" }}
                        aria-hidden="true"
                      />
                      {dish.category}
                    </Badge>
                    <Badge variant={DIETARY_BADGE_VARIANT[classification] || "neutral"}>
                      {classification}
                    </Badge>
                    {(dish.declaredAllergens || []).map((allergen) => (
                      <Badge key={allergen} variant="warning">
                        Allergen: {allergen}
                      </Badge>
                    ))}
                  </div>

                  <p className="text-xs text-ink-secondary">
                    <span className="font-medium text-ink">Ingredients:</span>{" "}
                    {(dish.ingredients || []).join(", ")}
                  </p>
                  {dish.notes && <p className="text-xs text-ink-muted">Note: {dish.notes}</p>}

                  <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                    <Button variant="secondary" size="sm" onClick={() => onView(dish)}>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View
                    </Button>
                    {!isReadOnly && (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => onEdit(dish)}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => onDelete(dish)}>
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
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)}{" "}
              of {filtered.length} dishes (Page {safePage} of {totalPages})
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
