import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2, Utensils } from "lucide-react";
import {
  ALLERGEN_SUGGESTIONS,
  DIETARY_CLASSIFICATIONS,
  FOOD_CATEGORIES,
  INGREDIENT_SUGGESTIONS,
  VALIDATION_LIMITS,
} from "../../config/constants.js";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent } from "../ui/Card.jsx";
import { Input } from "../ui/Input.jsx";
import { Select } from "../ui/Select.jsx";
import { TagInput } from "../ui/TagInput.jsx";
import { Textarea } from "../ui/Textarea.jsx";

export function createEmptyDish() {
  return {
    localKey: `dish-row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    dishName: "",
    category: "",
    estimatedServings: "",
    dietaryClassification: [],
    ingredients: [],
    declaredAllergens: [],
    notes: "",
  };
}

/**
 * Dynamic 0–10 multi-dish builder for Public Employee Registration.
 * Preserves array formats required by API_CONTRACT §3.2 & §11:
 * - dietaryClassification: 1-element string array (from single-select UI)
 * - ingredients & declaredAllergens: deduplicated string arrays
 */
export function DishListBuilder({
  dishes = [],
  dishErrors = [],
  globalError = "",
  disabled = false,
  onChange,
  onClearDishError,
}) {
  const [collapsedKeys, setCollapsedKeys] = useState(() => new Set());
  const maxDishes = VALIDATION_LIMITS.MAX_DISHES_PER_REGISTRATION;

  const toggleCollapse = (key) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleAddDish = () => {
    if (disabled || dishes.length >= maxDishes) return;
    onChange([...dishes, createEmptyDish()]);
  };

  const handleRemoveDish = (index) => {
    if (disabled) return;
    const removed = dishes[index];
    if (removed?.localKey) {
      setCollapsedKeys((prev) => {
        const next = new Set(prev);
        next.delete(removed.localKey);
        return next;
      });
    }
    onChange(dishes.filter((_, idx) => idx !== index));
  };

  const updateDishField = (index, field, value) => {
    if (disabled) return;
    const updated = dishes.map((item, idx) =>
      idx === index ? { ...item, [field]: value } : item
    );
    onChange(updated);
    if (onClearDishError) {
      onClearDishError(index, field);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-ink">
            Dish Contributions ({dishes.length}/{maxDishes})
          </h3>
          <p className="text-xs text-ink-secondary">
            Add up to {maxDishes} dishes, or remove all dishes if you prefer to share details later.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || dishes.length >= maxDishes}
          onClick={handleAddDish}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {dishes.length === 0 ? "Add a Dish" : "Add Another Dish"}
        </Button>
      </div>

      {globalError && (
        <p className="text-xs font-medium text-[#B91C1C]" role="alert">
          {globalError}
        </p>
      )}

      {dishes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-hairline-strong bg-subtle/40 px-4 py-5 text-center">
          <Utensils className="mx-auto mb-2 h-5 w-5 text-brand-amber" aria-hidden="true" />
          <p className="text-sm font-medium text-ink">No dishes added yet</p>
          <p className="mt-1 text-xs text-ink-secondary">
            You can submit your RSVP now with dish intent recorded, or click &ldquo;Add a Dish&rdquo;
            above.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {dishes.map((dish, index) => {
            const err = dishErrors[index] || {};
            const isCollapsed = collapsedKeys.has(dish.localKey);
            const hasErrors = Object.keys(err).length > 0;
            const selectedDiet = dish.dietaryClassification?.[0] || "";

            return (
              <Card
                key={dish.localKey || index}
                className={hasErrors ? "border-[#B91C1C]" : "border-hairline"}
              >
                <div className="flex items-center justify-between gap-2 border-b border-hairline bg-subtle/50 px-4 py-3 rounded-t-[10px]">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(dish.localKey)}
                    aria-expanded={!isCollapsed}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  >
                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                    ) : (
                      <ChevronUp className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                    )}
                    <span className="truncate font-display text-sm font-semibold text-ink">
                      Dish #{index + 1}
                      {dish.dishName ? ` — ${dish.dishName}` : ""}
                    </span>
                    {hasErrors && (
                      <span className="shrink-0 rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[11px] font-medium text-[#7F1D1D]">
                        Needs attention
                      </span>
                    )}
                  </button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    onClick={() => handleRemoveDish(index)}
                    aria-label={`Remove Dish ${index + 1}`}
                    className="text-[#B91C1C] hover:bg-[#FEE2E2]/60 hover:text-[#7F1D1D]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Remove</span>
                  </Button>
                </div>

                {!isCollapsed && (
                  <CardContent className="space-y-4 p-4 sm:p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Dish Name"
                        required
                        maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
                        value={dish.dishName}
                        onChange={(e) => updateDishField(index, "dishName", e.target.value)}
                        error={err.dishName}
                        placeholder="e.g. Paneer Butter Masala"
                        disabled={disabled}
                      />

                      <Select
                        label="Food Category"
                        required
                        placeholder="Select a category..."
                        options={FOOD_CATEGORIES}
                        value={dish.category}
                        onChange={(e) => updateDishField(index, "category", e.target.value)}
                        error={err.category}
                        disabled={disabled}
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Estimated Servings"
                        type="number"
                        required
                        min={1}
                        max={VALIDATION_LIMITS.MAX_POSITIVE_INT}
                        step={1}
                        value={dish.estimatedServings}
                        onChange={(e) => updateDishField(index, "estimatedServings", e.target.value)}
                        error={err.estimatedServings}
                        placeholder="e.g. 10"
                        helperText="Approximate number of people this dish serves."
                        disabled={disabled}
                      />

                      <Select
                        label="Dietary Classification"
                        required
                        placeholder="Select classification..."
                        options={DIETARY_CLASSIFICATIONS}
                        value={selectedDiet}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDishField(index, "dietaryClassification", val ? [val] : []);
                        }}
                        error={err.dietaryClassification}
                        disabled={disabled}
                      />
                    </div>

                    <TagInput
                      label="Declared Ingredients"
                      required
                      values={dish.ingredients}
                      onChange={(next) => updateDishField(index, "ingredients", next)}
                      suggestions={INGREDIENT_SUGGESTIONS}
                      placeholder="Add main ingredients (e.g. Paneer, Tomato)"
                      helperText="Add at least one key ingredient so HR can review dietary conflicts."
                      error={err.ingredients}
                      disabled={disabled}
                    />

                    <TagInput
                      label="Declared Allergens (Optional)"
                      values={dish.declaredAllergens}
                      onChange={(next) => updateDishField(index, "declaredAllergens", next)}
                      suggestions={ALLERGEN_SUGGESTIONS}
                      placeholder="Add allergens if present (e.g. Peanuts, Milk)"
                      helperText="Leaving allergens empty indicates no declaration, not a safety guarantee."
                      error={err.declaredAllergens}
                      disabled={disabled}
                    />

                    <Textarea
                      label="Dish Notes (Optional)"
                      rows={2}
                      maxLength={VALIDATION_LIMITS.MAX_LONG_TEXT}
                      value={dish.notes}
                      onChange={(e) => updateDishField(index, "notes", e.target.value)}
                      error={err.notes}
                      placeholder="Serving temperature, spice level, or reheating note..."
                      disabled={disabled}
                    />
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {dishes.length >= maxDishes && (
        <p className="text-xs font-medium text-ink-secondary">
          Maximum of {maxDishes} dishes per registration reached.
        </p>
      )}
    </div>
  );
}
