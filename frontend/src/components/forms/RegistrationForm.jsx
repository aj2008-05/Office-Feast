import { useRef, useState } from "react";
import { ShieldAlert, UtensilsCrossed } from "lucide-react";
import {
  ALLERGEN_SUGGESTIONS,
  DIETARY_PREFERENCE_SUGGESTIONS,
  FOOD_SAFETY_DISCLAIMER,
  VALIDATION_LIMITS,
} from "../../config/constants.js";
import { dedupeNormalizedTags, isDeadlineExpired, normalizeText } from "../../utils/formatters.js";
import { exceedsRequestByteLimit, validateRegistrationInput } from "../../utils/validation.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { Input } from "../ui/Input.jsx";
import { TagInput } from "../ui/TagInput.jsx";
import { Textarea } from "../ui/Textarea.jsx";
import { createEmptyDish, DishListBuilder } from "./DishListBuilder.jsx";

function buildInitialRegistrationState() {
  return {
    employeeName: "",
    department: "",
    rsvpStatus: "",
    bringingDish: false,
    dietaryPreferences: [],
    allergies: [],
    comments: "",
    dishes: [],
  };
}

/**
 * Mobile-first Employee Registration Form matching API_CONTRACT §3.2 & §11.
 * - Never auto-retries POST after an uncertain network/server error.
 * - Prevents accidental double submission via an in-flight ref lock.
 * - Clears hidden dish data immediately when selecting Not Attending or No dish.
 */
export function RegistrationForm({ event, onSubmit, onDeadlineElapsed }) {
  const [form, setForm] = useState(buildInitialRegistrationState);
  const [errors, setErrors] = useState({});
  const [dishErrors, setDishErrors] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState(null); // { variant, title, message }
  const submitLockRef = useRef(false);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitBanner) setSubmitBanner(null);
  };

  const handleRsvpSelect = (nextRsvp) => {
    if (isSubmitting) return;
    if (nextRsvp === "Not Attending") {
      // Contract rule: Not Attending requires bringingDish: false and zero dishes
      setForm((prev) => ({
        ...prev,
        rsvpStatus: "Not Attending",
        bringingDish: false,
        dietaryPreferences: [],
        allergies: [],
        dishes: [],
      }));
      setDishErrors([]);
    } else {
      setForm((prev) => ({
        ...prev,
        rsvpStatus: "Attending",
      }));
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.rsvpStatus;
      delete next.bringingDish;
      delete next.dishes;
      return next;
    });
    if (submitBanner) setSubmitBanner(null);
  };

  const handleBringingDishSelect = (willBring) => {
    if (isSubmitting || form.rsvpStatus !== "Attending") return;
    setForm((prev) => ({
      ...prev,
      bringingDish: willBring,
      dishes: willBring ? (prev.dishes.length > 0 ? prev.dishes : [createEmptyDish()]) : [],
    }));
    if (!willBring) {
      setDishErrors([]);
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.bringingDish;
      delete next.dishes;
      return next;
    });
    if (submitBanner) setSubmitBanner(null);
  };

  const handleClearDishError = (index, field) => {
    setDishErrors((prev) => {
      if (!prev[index] || !prev[index][field]) return prev;
      const next = [...prev];
      const entry = { ...next[index] };
      delete entry[field];
      next[index] = entry;
      return next;
    });
  };

  const buildApiPayload = () => {
    const isAttending = form.rsvpStatus === "Attending";
    const bringingDish = isAttending ? Boolean(form.bringingDish) : false;

    const payload = {
      employeeName: normalizeText(form.employeeName),
      rsvpStatus: form.rsvpStatus,
      bringingDish,
    };

    const dept = normalizeText(form.department);
    if (dept) payload.department = dept;

    const comments = normalizeText(form.comments);
    if (comments) payload.comments = comments;

    if (isAttending) {
      const prefs = dedupeNormalizedTags(form.dietaryPreferences);
      if (prefs.length > 0) payload.dietaryPreferences = prefs;

      const allergies = dedupeNormalizedTags(form.allergies);
      if (allergies.length > 0) payload.allergies = allergies;
    }

    // Omit dishes completely when bringingDish is false per API_CONTRACT §3.2
    if (bringingDish) {
      payload.dishes = form.dishes.map((dish) => {
        const cleanDish = {
          dishName: normalizeText(dish.dishName),
          category: dish.category,
          ingredients: dedupeNormalizedTags(dish.ingredients),
          declaredAllergens: dedupeNormalizedTags(dish.declaredAllergens),
          estimatedServings: Number(dish.estimatedServings),
          dietaryClassification: [...dish.dietaryClassification],
        };
        const notes = normalizeText(dish.notes);
        if (notes) cleanDish.notes = notes;
        return cleanDish;
      });
    }

    return payload;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting || submitLockRef.current) return;

    if (isDeadlineExpired(event.registrationDeadline)) {
      if (onDeadlineElapsed) onDeadlineElapsed();
      setSubmitBanner({
        variant: "danger",
        title: "Registration Deadline Passed",
        message: `Submissions closed at the deadline. Contact ${event.organiserName} (${event.organiserEmail}) if you need assistance.`,
      });
      return;
    }

    const candidatePayload = buildApiPayload();
    const validation = validateRegistrationInput({
      ...candidatePayload,
      dietaryPreferences: candidatePayload.dietaryPreferences || [],
      allergies: candidatePayload.allergies || [],
      dishes: candidatePayload.dishes || [],
    });

    if (!validation.isValid) {
      setErrors(validation.errors);
      setDishErrors(validation.dishErrors);
      setSubmitBanner({
        variant: "danger",
        title: "Please review highlighted fields",
        message: "Some required registration or dish details need correction before submitting.",
      });
      return;
    }

    if (exceedsRequestByteLimit(candidatePayload)) {
      setSubmitBanner({
        variant: "danger",
        title: "Submission Too Large",
        message: "Your registration exceeds the 64 KiB size limit. Please shorten notes or reduce tags.",
      });
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitBanner(null);

    try {
      await onSubmit(candidatePayload);
    } catch (err) {
      if (err.code === "CAPACITY_FULL" || err.status === 409) {
        if (err.code === "REGISTRATION_CLOSED" && onDeadlineElapsed) {
          onDeadlineElapsed();
        }
        setSubmitBanner({
          variant: "warning",
          title:
            err.code === "CAPACITY_FULL"
              ? "Event Capacity Reached"
              : "Registration Unavailable",
          message:
            err.code === "CAPACITY_FULL"
              ? `All attending spots are currently filled. You can still submit a "Not Attending" RSVP if you cannot make it, or contact ${event.organiserName} (${event.organiserEmail}).`
              : err.message || "This event is no longer accepting registrations.",
        });
      } else if (err.isNetworkError || err.status === 500 || err.status === 503 || err.status === 0) {
        // Never auto-retry POST after an uncertain outcome (API_CONTRACT §3.2 & §3.3)
        setSubmitBanner({
          variant: "danger",
          title: "Submission Outcome Uncertain",
          message: `We could not confirm whether your RSVP was recorded due to a connection or server issue. Please check with ${event.organiserName} (${event.organiserEmail}) before submitting again to avoid duplicates.`,
        });
      } else {
        setSubmitBanner({
          variant: "danger",
          title: "Could Not Submit Registration",
          message: err.message || "Please check your details and try again.",
        });
      }
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 pb-4">
      {submitBanner && (
        <AlertBanner variant={submitBanner.variant} title={submitBanner.title}>
          {submitBanner.message}
        </AlertBanner>
      )}

      {/* 1. Participant Identity */}
      <Card>
        <CardHeader>
          <CardTitle>1. Your Details</CardTitle>
          <CardDescription>No login or employee account is required.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            label="Full Name"
            required
            maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
            value={form.employeeName}
            onChange={(e) => updateField("employeeName", e.target.value)}
            error={errors.employeeName}
            placeholder="e.g. Rahul Sharma"
            disabled={isSubmitting}
          />
          <Input
            label="Department (Optional)"
            maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
            value={form.department}
            onChange={(e) => updateField("department", e.target.value)}
            error={errors.department}
            placeholder="e.g. Engineering"
            disabled={isSubmitting}
          />
        </CardContent>
      </Card>

      {/* 2. RSVP Status */}
      <Card>
        <CardHeader>
          <CardTitle>2. Will You Attend?</CardTitle>
          <CardDescription>Select your RSVP status for this event.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="RSVP Status">
            {[
              {
                value: "Attending",
                id: "rsvp-attending",
                title: "Attending",
                desc: "I plan to join the office potluck.",
              },
              {
                value: "Not Attending",
                id: "rsvp-not-attending",
                title: "Not Attending",
                desc: "I will not be able to attend.",
              },
            ].map((option) => {
              const selected = form.rsvpStatus === option.value;
              const descId = `${option.id}-desc`;
              return (
                <div
                  key={option.value}
                  className={`relative flex min-h-[56px] items-start gap-3 rounded-lg border p-4 transition-colors ${
                    selected
                      ? "border-brand-amber bg-[#FEF3C7]/35"
                      : "border-hairline bg-surface hover:bg-subtle/60"
                  }`}
                >
                  <input
                    id={option.id}
                    type="radio"
                    name="rsvpStatus"
                    value={option.value}
                    checked={selected}
                    onChange={() => handleRsvpSelect(option.value)}
                    disabled={isSubmitting}
                    aria-describedby={descId}
                    className="relative z-10 mt-1 h-4 w-4 accent-[#B45309]"
                  />
                  <div>
                    <label
                      htmlFor={option.id}
                      className="block cursor-pointer text-sm font-semibold text-ink after:absolute after:inset-0 after:content-['']"
                    >
                      {option.title}
                    </label>
                    <p id={descId} className="mt-0.5 text-xs text-ink-secondary">
                      {option.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {errors.rsvpStatus && (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {errors.rsvpStatus}
            </p>
          )}
        </CardContent>
      </Card>

      {/* 3. Conditional Attendance Preferences & Food Contribution */}
      {form.rsvpStatus === "Attending" && (
        <Card className="animate-fade-in-up">
          <CardHeader>
            <CardTitle>3. Dietary Preferences & Food Contribution</CardTitle>
            <CardDescription>
              Bringing a dish is completely optional — you are welcome to attend without food.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <TagInput
              label="Dietary Preferences (Optional)"
              values={form.dietaryPreferences}
              onChange={(next) => updateField("dietaryPreferences", next)}
              suggestions={DIETARY_PREFERENCE_SUGGESTIONS}
              placeholder="e.g. Vegetarian, Vegan, Jain"
              error={errors.dietaryPreferences}
              disabled={isSubmitting}
            />

            <TagInput
              label="Declared Allergies or Restrictions (Optional)"
              values={form.allergies}
              onChange={(next) => updateField("allergies", next)}
              suggestions={ALLERGEN_SUGGESTIONS}
              placeholder="e.g. Peanuts, Milk, Gluten"
              helperText="Shared with HR for planning review only."
              error={errors.allergies}
              disabled={isSubmitting}
            />

            <div className="border-t border-hairline pt-4 space-y-3">
              <p className="text-sm font-medium text-ink">
                Are you planning to bring a dish?
              </p>
              <div
                className="grid gap-3 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Bringing a dish"
              >
                <div
                  className={`relative flex min-h-[52px] items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                    !form.bringingDish
                      ? "border-brand-amber bg-[#FEF3C7]/35"
                      : "border-hairline bg-surface hover:bg-subtle/60"
                  }`}
                >
                  <input
                    id="bringing-dish-no"
                    type="radio"
                    name="bringingDish"
                    value="no"
                    checked={!form.bringingDish}
                    onChange={() => handleBringingDishSelect(false)}
                    disabled={isSubmitting}
                    aria-describedby="bringing-dish-no-desc"
                    className="relative z-10 mt-0.5 h-4 w-4 accent-[#B45309]"
                  />
                  <div>
                    <label
                      htmlFor="bringing-dish-no"
                      className="block cursor-pointer text-sm font-semibold text-ink after:absolute after:inset-0 after:content-['']"
                    >
                      No, attending without food
                    </label>
                    <p id="bringing-dish-no-desc" className="mt-0.5 text-xs text-ink-secondary">
                      Complete your RSVP without entering any dishes.
                    </p>
                  </div>
                </div>

                <div
                  className={`relative flex min-h-[52px] items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                    form.bringingDish
                      ? "border-brand-amber bg-[#FEF3C7]/35"
                      : "border-hairline bg-surface hover:bg-subtle/60"
                  }`}
                >
                  <input
                    id="bringing-dish-yes"
                    type="radio"
                    name="bringingDish"
                    value="yes"
                    checked={form.bringingDish}
                    onChange={() => handleBringingDishSelect(true)}
                    disabled={isSubmitting}
                    aria-describedby="bringing-dish-yes-desc"
                    className="relative z-10 mt-0.5 h-4 w-4 accent-[#B45309]"
                  />
                  <div>
                    <label
                      htmlFor="bringing-dish-yes"
                      className="block cursor-pointer text-sm font-semibold text-ink after:absolute after:inset-0 after:content-['']"
                    >
                      Yes, bringing food
                    </label>
                    <p id="bringing-dish-yes-desc" className="mt-0.5 text-xs text-ink-secondary">
                      Share one or more dishes you plan to bring.
                    </p>
                  </div>
                </div>
              </div>
              {errors.bringingDish && (
                <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                  {errors.bringingDish}
                </p>
              )}
            </div>

            {form.bringingDish && (
              <div className="border-t border-hairline pt-4">
                <DishListBuilder
                  dishes={form.dishes}
                  dishErrors={dishErrors}
                  globalError={errors.dishes}
                  disabled={isSubmitting}
                  onChange={(nextDishes) => {
                    updateField("dishes", nextDishes);
                    if (errors.dishes) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.dishes;
                        return next;
                      });
                    }
                  }}
                  onClearDishError={handleClearDishError}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. Additional Comments */}
      <Card>
        <CardHeader>
          <CardTitle>
            {form.rsvpStatus === "Attending" ? "4. Additional Comments" : "3. Additional Comments"}
          </CardTitle>
          <CardDescription>Optional note for the HR event organiser.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            label="Comments (Optional)"
            rows={2}
            maxLength={VALIDATION_LIMITS.MAX_LONG_TEXT}
            value={form.comments}
            onChange={(e) => updateField("comments", e.target.value)}
            error={errors.comments}
            placeholder="Any helpful note for HR..."
            disabled={isSubmitting}
          />
        </CardContent>
      </Card>

      {/* Food-Safety Disclaimer */}
      <AlertBanner variant="warning" title="Food Safety & Allergen Notice">
        <span className="inline-flex items-start gap-1.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 hidden sm:inline" aria-hidden="true" />
          <span>{FOOD_SAFETY_DISCLAIMER}</span>
        </span>
      </AlertBanner>

      {/* Mobile Sticky Bottom Submit Bar + Desktop Submit */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-hairline bg-surface/95 px-4 py-3 backdrop-blur-xs sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 sm:justify-end">
          <p className="text-xs text-ink-secondary sm:hidden">
            {form.rsvpStatus === "Attending" && form.bringingDish
              ? `${form.dishes.length} dish${form.dishes.length === 1 ? "" : "es"} ready`
              : form.rsvpStatus || "Select RSVP"}
          </p>
          <Button
            type="submit"
            variant="accent"
            size="lg"
            loading={isSubmitting}
            className="min-w-[180px]"
          >
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
            Submit Registration
          </Button>
        </div>
      </div>
    </form>
  );
}
