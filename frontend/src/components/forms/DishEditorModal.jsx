import { useEffect, useState } from "react";
import { apiClient } from "../../api/apiClient.js";
import {
  ALLERGEN_SUGGESTIONS,
  DIETARY_CLASSIFICATIONS,
  ERROR_CODES,
  FOOD_CATEGORIES,
  INGREDIENT_SUGGESTIONS,
  VALIDATION_LIMITS,
} from "../../config/constants.js";
import { useToast } from "../../hooks/useToast.js";
import { dedupeNormalizedTags, normalizeText } from "../../utils/formatters.js";
import { validateDishInput } from "../../utils/validation.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Button } from "../ui/Button.jsx";
import { Input } from "../ui/Input.jsx";
import { Modal } from "../ui/Modal.jsx";
import { Select } from "../ui/Select.jsx";
import { TagInput } from "../ui/TagInput.jsx";
import { Textarea } from "../ui/Textarea.jsx";

function arraysEqual(a = [], b = []) {
  if (a.length !== b.length) return false;
  return a.every((val, index) => val === b[index]);
}

function buildInitialDishState(dish) {
  if (!dish) {
    return {
      dishName: "",
      category: "",
      estimatedServings: "",
      dietaryClassification: "",
      ingredients: [],
      declaredAllergens: [],
      notes: "",
    };
  }
  return {
    dishName: dish.dishName || "",
    category: dish.category || "",
    estimatedServings: String(dish.estimatedServings ?? ""),
    dietaryClassification: dish.dietaryClassification?.[0] || "",
    ingredients: [...(dish.ingredients || [])],
    declaredAllergens: [...(dish.declaredAllergens || [])],
    notes: dish.notes || "",
  };
}

/**
 * HR Dish Editor Modal matching PUT /hr/dishes/{dishId} partial updates in API_CONTRACT §5.5 & §11.
 */
export function DishEditorModal({ isOpen, dish, onClose, onSaved }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(() => buildInitialDishState(dish));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && dish) {
      setForm(buildInitialDishState(dish));
      setErrors({});
      setServerError("");
    }
  }, [isOpen, dish]);

  if (!dish) return null;

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (serverError) setServerError("");
  };

  const buildPartialDiff = () => {
    const diff = {};
    const nextName = normalizeText(form.dishName);
    if (nextName !== normalizeText(dish.dishName || "")) diff.dishName = nextName;

    if (form.category !== dish.category) diff.category = form.category;

    const nextServings = Number(form.estimatedServings);
    if (nextServings !== Number(dish.estimatedServings)) diff.estimatedServings = nextServings;

    const nextClass = form.dietaryClassification ? [form.dietaryClassification] : [];
    const prevClass = dish.dietaryClassification || [];
    if (!arraysEqual(nextClass, prevClass)) diff.dietaryClassification = nextClass;

    const nextIngredients = dedupeNormalizedTags(form.ingredients);
    if (!arraysEqual(nextIngredients, dedupeNormalizedTags(dish.ingredients || []))) {
      diff.ingredients = nextIngredients;
    }

    const nextAllergens = dedupeNormalizedTags(form.declaredAllergens);
    if (!arraysEqual(nextAllergens, dedupeNormalizedTags(dish.declaredAllergens || []))) {
      diff.declaredAllergens = nextAllergens;
    }

    const nextNotes = normalizeText(form.notes);
    const prevNotes = normalizeText(dish.notes || "");
    if (nextNotes !== prevNotes) {
      diff.notes = nextNotes === "" ? null : nextNotes;
    }

    return diff;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const check = validateDishInput({
      dishName: form.dishName,
      category: form.category,
      estimatedServings: form.estimatedServings,
      dietaryClassification: form.dietaryClassification ? [form.dietaryClassification] : [],
      ingredients: form.ingredients,
      declaredAllergens: form.declaredAllergens,
      notes: form.notes,
    });

    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }

    const diff = buildPartialDiff();
    if (Object.keys(diff).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setServerError("");

    try {
      const res = await apiClient.updateDish(dish.dishId, diff);
      showToast({
        title: "Dish updated",
        description: `"${res.data.dishName}" was updated.`,
        variant: "success",
      });
      await onSaved?.(res.data);
      onClose();
    } catch (err) {
      if (err.code === ERROR_CODES.EVENT_LOCKED) {
        setServerError("This event is Completed and dishes cannot be edited.");
      } else {
        setServerError(err.message || "Could not update dish details.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={`Edit Dish — ${dish.dishName}`}
      description={`Submitted by ${dish.contributorName || "employee"}`}
      maxWidthClass="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="dish-editor-form" variant="primary" loading={saving}>
            Save Dish Changes
          </Button>
        </>
      }
    >
      <form id="dish-editor-form" onSubmit={handleSubmit} className="space-y-4">
        {serverError && (
          <AlertBanner variant="danger" title="Update rejected">
            {serverError}
          </AlertBanner>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Dish Name"
            required
            maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
            value={form.dishName}
            onChange={(e) => updateField("dishName", e.target.value)}
            error={errors.dishName}
            disabled={saving}
          />

          <Select
            label="Food Category"
            required
            value={form.category}
            onChange={(e) => updateField("category", e.target.value)}
            error={errors.category}
            disabled={saving}
          >
            <option value="">Select category...</option>
            {FOOD_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </Select>

          <Input
            label="Estimated Servings"
            type="number"
            min="1"
            max={VALIDATION_LIMITS.MAX_POSITIVE_INT}
            step="1"
            required
            value={form.estimatedServings}
            onChange={(e) => updateField("estimatedServings", e.target.value)}
            error={errors.estimatedServings}
            disabled={saving}
          />

          <Select
            label="Dietary Classification"
            required
            value={form.dietaryClassification}
            onChange={(e) => updateField("dietaryClassification", e.target.value)}
            error={errors.dietaryClassification}
            disabled={saving}
          >
            <option value="">Select dietary label...</option>
            {DIETARY_CLASSIFICATIONS.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <TagInput
          label="Declared Ingredients"
          required
          values={form.ingredients}
          onChange={(tags) => updateField("ingredients", tags)}
          suggestions={INGREDIENT_SUGGESTIONS}
          error={errors.ingredients}
          disabled={saving}
        />

        <TagInput
          label="Declared Allergens (Optional)"
          values={form.declaredAllergens}
          onChange={(tags) => updateField("declaredAllergens", tags)}
          suggestions={ALLERGEN_SUGGESTIONS}
          helperText="Empty allergen lists do not verify that a dish is allergen-free."
          error={errors.declaredAllergens}
          disabled={saving}
        />

        <Textarea
          label="Dish Notes (Optional)"
          rows={2}
          maxLength={VALIDATION_LIMITS.MAX_LONG_TEXT}
          value={form.notes}
          onChange={(e) => updateField("notes", e.target.value)}
          error={errors.notes}
          placeholder="Leave blank to clear"
          disabled={saving}
        />
      </form>
    </Modal>
  );
}
