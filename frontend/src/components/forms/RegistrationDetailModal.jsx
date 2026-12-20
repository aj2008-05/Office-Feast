import { Pencil, ShieldAlert, Trash2, UtensilsCrossed } from "lucide-react";
import { FOOD_SAFETY_DISCLAIMER } from "../../config/constants.js";
import { formatIstDateTime } from "../../utils/formatters.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";
import { Modal } from "../ui/Modal.jsx";

/**
 * Detailed read modal for an employee registration and its attached dishes.
 */
export function RegistrationDetailModal({
  isOpen,
  registration,
  attachedDishes = [],
  isReadOnly = false,
  isDuplicate = false,
  onClose,
  onEditRegistration,
  onDeleteRegistration,
  onEditDish,
  onDeleteDish,
}) {
  if (!registration) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={registration.employeeName}
      description={`Registration ID: ${registration.registrationId}`}
      maxWidthClass="max-w-2xl"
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
                  onEditRegistration?.(registration);
                }}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Registration
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  onClose();
                  onDeleteRegistration?.(registration);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Registration
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={registration.rsvpStatus === "Attending" ? "success" : "neutral"} dot>
            {registration.rsvpStatus}
          </Badge>
          {registration.rsvpStatus === "Attending" && (
            <Badge variant={registration.bringingDish ? "amber" : "neutral"}>
              {registration.bringingDish ? "Bringing Food" : "Attending Without Food"}
            </Badge>
          )}
          {isDuplicate && <Badge variant="warning">Possible Duplicate</Badge>}
        </div>

        <dl className="grid gap-3 rounded-lg border border-hairline bg-subtle/40 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Department
            </dt>
            <dd className="mt-0.5 font-medium text-ink">
              {registration.department || "Not specified"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Submitted (IST)
            </dt>
            <dd className="mt-0.5 font-medium text-ink tabular-nums">
              {formatIstDateTime(registration.createdAt)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Dietary Preferences
            </dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {registration.dietaryPreferences?.length > 0 ? (
                registration.dietaryPreferences.map((pref) => (
                  <Badge key={pref} variant="teal">
                    {pref}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-ink-muted">None declared</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Declared Allergies
            </dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {registration.allergies?.length > 0 ? (
                registration.allergies.map((allergy) => (
                  <Badge key={allergy} variant="danger">
                    {allergy}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-ink-muted">None declared</span>
              )}
            </dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Comments
            </dt>
            <dd className="mt-0.5 text-sm text-ink whitespace-pre-wrap">
              {registration.comments || "No comments provided."}
            </dd>
          </div>

          <div className="sm:col-span-2 border-t border-hairline pt-2 text-xs text-ink-muted tabular-nums">
            Last updated: {formatIstDateTime(registration.updatedAt)}
          </div>
        </dl>

        {/* Attached Dishes */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-1.5">
              <UtensilsCrossed className="h-4 w-4 text-brand-amber" aria-hidden="true" />
              Submitted Dishes ({attachedDishes.length})
            </h3>
          </div>

          {attachedDishes.length === 0 ? (
            <p className="rounded-lg border border-dashed border-hairline-strong p-3.5 text-xs text-ink-secondary">
              {registration.bringingDish
                ? "Marked as bringing food with 0 dish entries recorded."
                : "No dishes associated with this registration."}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {attachedDishes.map((dish) => (
                <li
                  key={dish.dishId}
                  className="rounded-lg border border-hairline bg-surface p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm text-ink">{dish.dishName}</p>
                      <p className="text-xs text-ink-secondary">
                        {dish.category} • {dish.dietaryClassification?.[0] || "Other / Not specified"}{" "}
                        • Est. {dish.estimatedServings} serving
                        {dish.estimatedServings === 1 ? "" : "s"}
                      </p>
                    </div>
                    {!isReadOnly && (
                      <div className="flex items-center gap-1.5">
                        {onEditDish && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              onClose();
                              onEditDish(dish);
                            }}
                          >
                            Edit Dish
                          </Button>
                        )}
                        {onDeleteDish && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-[#B91C1C] hover:bg-[#FEE2E2]/60"
                            onClick={() => {
                              onClose();
                              onDeleteDish(dish);
                            }}
                          >
                            Delete Dish
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-ink-secondary">
                    <span className="font-medium text-ink">Ingredients:</span>{" "}
                    {(dish.ingredients || []).join(", ")}
                  </p>
                  {dish.declaredAllergens?.length > 0 && (
                    <p className="text-xs text-[#92400E]">
                      <span className="font-medium">Declared allergens:</span>{" "}
                      {dish.declaredAllergens.join(", ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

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
