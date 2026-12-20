import { useEffect, useState } from "react";
import { apiClient } from "../../api/apiClient.js";
import {
  ALLERGEN_SUGGESTIONS,
  DIETARY_PREFERENCE_SUGGESTIONS,
  ERROR_CODES,
  VALIDATION_LIMITS,
} from "../../config/constants.js";
import { useToast } from "../../hooks/useToast.js";
import { dedupeNormalizedTags, normalizeText } from "../../utils/formatters.js";
import { validateRegistrationInput } from "../../utils/validation.js";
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

function buildInitialState(registration) {
  if (!registration) {
    return {
      employeeName: "",
      department: "",
      rsvpStatus: "Attending",
      bringingDish: false,
      dietaryPreferences: [],
      allergies: [],
      comments: "",
    };
  }
  return {
    employeeName: registration.employeeName || "",
    department: registration.department || "",
    rsvpStatus: registration.rsvpStatus || "Attending",
    bringingDish: Boolean(registration.bringingDish),
    dietaryPreferences: [...(registration.dietaryPreferences || [])],
    allergies: [...(registration.allergies || [])],
    comments: registration.comments || "",
  };
}

/**
 * HR Registration Editor Modal strictly enforcing API_CONTRACT §5.2 & §11 partial updates:
 * - Sends only changed writable registration fields (never includes dishes).
 * - Sends null to clear previously set optional strings (department / comments).
 * - Sends rsvpStatus: "Not Attending" alongside bringingDish: false when declining intent.
 * - Surfaces 409 DISHES_EXIST, 409 CAPACITY_FULL, 409 EVENT_LOCKED cleanly without losing input.
 */
export function RegistrationEditorModal({
  isOpen,
  registration,
  attachedDishesCount = 0,
  onClose,
  onSaved,
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState(() => buildInitialState(registration));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && registration) {
      setForm(buildInitialState(registration));
      setErrors({});
      setServerError("");
    }
  }, [isOpen, registration]);

  if (!registration) return null;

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

  const handleRsvpChange = (nextRsvp) => {
    setForm((prev) => ({
      ...prev,
      rsvpStatus: nextRsvp,
      bringingDish: nextRsvp === "Not Attending" ? false : prev.bringingDish,
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.rsvpStatus;
      delete next.bringingDish;
      return next;
    });
    if (serverError) setServerError("");
  };

  const handleBringingChange = (nextBringing) => {
    if (form.rsvpStatus === "Not Attending") return;
    setForm((prev) => ({
      ...prev,
      bringingDish: nextBringing,
    }));
    if (errors.bringingDish) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.bringingDish;
        return next;
      });
    }
    if (serverError) setServerError("");
  };

  const buildPartialDiff = () => {
    const diff = {};
    const nextName = normalizeText(form.employeeName);
    const prevName = normalizeText(registration.employeeName || "");
    if (nextName !== prevName) diff.employeeName = nextName;

    const nextDept = normalizeText(form.department);
    const prevDept = normalizeText(registration.department || "");
    if (nextDept !== prevDept) {
      diff.department = nextDept === "" ? null : nextDept;
    }

    const rsvpChanged = form.rsvpStatus !== registration.rsvpStatus;
    const effectiveBringing = form.rsvpStatus === "Not Attending" ? false : Boolean(form.bringingDish);
    const bringingChanged = effectiveBringing !== Boolean(registration.bringingDish);

    if (rsvpChanged) diff.rsvpStatus = form.rsvpStatus;
    // PROJECT_SPEC §5.4: When declining, send both fields together if intent was true
    if (bringingChanged || (form.rsvpStatus === "Not Attending" && registration.bringingDish)) {
      diff.bringingDish = effectiveBringing;
    }

    const nextPrefs = dedupeNormalizedTags(form.dietaryPreferences);
    const prevPrefs = dedupeNormalizedTags(registration.dietaryPreferences || []);
    if (!arraysEqual(nextPrefs, prevPrefs)) {
      diff.dietaryPreferences = nextPrefs;
    }

    const nextAllergies = dedupeNormalizedTags(form.allergies);
    const prevAllergies = dedupeNormalizedTags(registration.allergies || []);
    if (!arraysEqual(nextAllergies, prevAllergies)) {
      diff.allergies = nextAllergies;
    }

    const nextComments = normalizeText(form.comments);
    const prevComments = normalizeText(registration.comments || "");
    if (nextComments !== prevComments) {
      diff.comments = nextComments === "" ? null : nextComments;
    }

    return diff;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const effectiveBringing = form.rsvpStatus === "Not Attending" ? false : Boolean(form.bringingDish);
    const check = validateRegistrationInput({
      employeeName: form.employeeName,
      department: form.department,
      rsvpStatus: form.rsvpStatus,
      bringingDish: effectiveBringing,
      dietaryPreferences: form.dietaryPreferences,
      allergies: form.allergies,
      comments: form.comments,
      dishes: [],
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
      const res = await apiClient.updateRegistration(registration.registrationId, diff);
      showToast({
        title: "Registration updated",
        description: `${res.data.employeeName}'s RSVP details were saved.`,
        variant: "success",
      });
      await onSaved?.(res.data);
      onClose();
    } catch (err) {
      if (err.code === ERROR_CODES.DISHES_EXIST) {
        setServerError(
          `Cannot save: ${attachedDishesCount} submitted dish${
            attachedDishesCount === 1 ? "" : "es"
          } still exist on this registration. Delete the attached dish${
            attachedDishesCount === 1 ? "" : "es"
          } first before declining attendance or setting bringing food to No.`
        );
      } else if (err.code === ERROR_CODES.CAPACITY_FULL) {
        setServerError(
          err.message || "Cannot switch to Attending because the event has reached participant capacity."
        );
      } else if (err.code === ERROR_CODES.EVENT_LOCKED) {
        setServerError("This event is Completed and its registrations are now read-only.");
      } else {
        setServerError(err.message || "Could not update registration.");
      }
    } finally {
      setSaving(false);
    }
  };

  const dishesConflictWarning =
    attachedDishesCount > 0 && (form.rsvpStatus === "Not Attending" || !form.bringingDish);

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={`Edit Registration — ${registration.employeeName}`}
      description="Correct RSVP status, food contribution intent, or dietary tags."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="registration-editor-form" variant="primary" loading={saving}>
            Save Changes
          </Button>
        </>
      }
    >
      <form id="registration-editor-form" onSubmit={handleSubmit} className="space-y-4">
        {serverError && (
          <AlertBanner variant="danger" title="Update rejected">
            {serverError}
          </AlertBanner>
        )}

        {dishesConflictWarning && !serverError && (
          <AlertBanner variant="warning" title="Attached Dishes Exist">
            This employee currently has <strong>{attachedDishesCount}</strong> submitted dish
            {attachedDishesCount === 1 ? "" : "es"}. Remove attached dishes first before declining
            attendance or turning off dish intent (otherwise the update returns{" "}
            <code className="font-mono">DISHES_EXIST</code>).
          </AlertBanner>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Employee Name"
            required
            maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
            value={form.employeeName}
            onChange={(e) => updateField("employeeName", e.target.value)}
            error={errors.employeeName}
            disabled={saving}
          />
          <Input
            label="Department (Optional)"
            maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
            value={form.department}
            onChange={(e) => updateField("department", e.target.value)}
            error={errors.department}
            placeholder="Leave blank to clear"
            disabled={saving}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="RSVP Status"
            required
            value={form.rsvpStatus}
            onChange={(e) => handleRsvpChange(e.target.value)}
            error={errors.rsvpStatus}
            disabled={saving}
          >
            <option value="Attending">Attending</option>
            <option value="Not Attending">Not Attending</option>
          </Select>

          <Select
            label="Bringing Food?"
            value={form.rsvpStatus === "Not Attending" ? "false" : String(form.bringingDish)}
            onChange={(e) => handleBringingChange(e.target.value === "true")}
            error={errors.bringingDish}
            disabled={saving || form.rsvpStatus === "Not Attending"}
          >
            <option value="true">Yes, bringing food</option>
            <option value="false">No, not bringing food</option>
          </Select>
        </div>

        <TagInput
          label="Dietary Preferences"
          values={form.dietaryPreferences}
          onChange={(tags) => updateField("dietaryPreferences", tags)}
          suggestions={DIETARY_PREFERENCE_SUGGESTIONS}
          error={errors.dietaryPreferences}
          disabled={saving}
        />

        <TagInput
          label="Declared Allergies"
          values={form.allergies}
          onChange={(tags) => updateField("allergies", tags)}
          suggestions={ALLERGEN_SUGGESTIONS}
          error={errors.allergies}
          disabled={saving}
        />

        <Textarea
          label="Comments (Optional)"
          rows={2}
          maxLength={VALIDATION_LIMITS.MAX_LONG_TEXT}
          value={form.comments}
          onChange={(e) => updateField("comments", e.target.value)}
          error={errors.comments}
          placeholder="Leave blank to clear"
          disabled={saving}
        />
      </form>
    </Modal>
  );
}
