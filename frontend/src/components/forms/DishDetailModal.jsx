import { Pencil, ShieldAlert, Trash2 } from "lucide-react";
import { CATEGORY_COLORS, FOOD_SAFETY_DISCLAIMER } from "../../config/constants.js";
import { formatIstDateTime } from "../../utils/formatters.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Modal } from "../ui/Modal.jsx";

const DIETARY_BADGE_VARIANT = {
  Vegetarian: "success",
  Vegan: "teal",
  "Non-vegetarian": "amber",
  "Other / Not specified": "neutral",
};

/**
 * Full Dish detail inspection modal for HR review.
 */
export function DishDetailModal({
  isOpen,
  dish,
  isReadOnly = false,
  onClose,
  onEdit,
  onDelete,
}) {
  if (!dish) return null;

  const classification = dish.dietaryClassification?.[0] || "Other / Not specified";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={dish.dishName}
      description={`Dish ID: ${dish.dishId}`}
      maxWidthClass="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {!isReadOnly && (
            <>
              <Button
                variant="primary"
                onClick={() => {
                  onClose();
                  onEdit?.(dish);
                }}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Dish
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  onClose();
                  onDelete?.(dish);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Dish
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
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
          <Badge variant="neutral" className="tabular-nums">
            Est. {dish.estimatedServings} serving{dish.estimatedServings === 1 ? "" : "s"}
          </Badge>
        </div>

        <dl className="grid gap-3 rounded-lg border border-hairline bg-subtle/40 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Contributor
            </dt>
            <dd className="mt-0.5 font-medium text-ink">
              {dish.contributorName || "Unknown contributor"}
              {dish.contributorDepartment ? ` (${dish.contributorDepartment})` : ""}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Last Updated (IST)
            </dt>
            <dd className="mt-0.5 font-medium text-ink tabular-nums">
              {formatIstDateTime(dish.updatedAt)}
            </dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Declared Ingredients
            </dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {(dish.ingredients || []).map((item) => (
                <Badge key={item} variant="neutral">
                  {item}
                </Badge>
              ))}
            </dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Declared Allergens
            </dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {dish.declaredAllergens?.length > 0 ? (
                dish.declaredAllergens.map((allergen) => (
                  <Badge key={allergen} variant="warning">
                    {allergen}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-ink-muted">None declared (not an allergen-free guarantee)</span>
              )}
            </dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Preparation / Serving Notes
            </dt>
            <dd className="mt-0.5 text-sm text-ink whitespace-pre-wrap">
              {dish.notes || "No notes provided."}
            </dd>
          </div>
        </dl>

        <AlertBanner variant="warning" title="Food Safety Reminder">
          <span className="inline-flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{FOOD_SAFETY_DISCLAIMER}</span>
          </span>
        </AlertBanner>
      </div>
    </Modal>
  );
}
