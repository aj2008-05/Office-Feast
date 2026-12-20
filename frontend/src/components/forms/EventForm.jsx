import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Info } from "lucide-react";
import { VALIDATION_LIMITS } from "../../config/constants.js";
import { useUnsavedChanges } from "../../state/UnsavedChangesContext.jsx";
import {
  formatIstDateTime,
  normalizeText,
  toUtcIsoFromIst,
  utcIsoToIstDateAndTime,
} from "../../utils/formatters.js";
import { validateEventInput } from "../../utils/validation.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { ConfirmDialog } from "../ui/ConfirmDialog.jsx";
import { Input } from "../ui/Input.jsx";
import { Textarea } from "../ui/Textarea.jsx";

function buildInitialFormState(initialEvent) {
  if (!initialEvent) {
    return {
      eventName: "",
      description: "",
      eventDate: "",
      startTime: "12:00",
      endTime: "15:00",
      venue: "",
      deadlineDate: "",
      deadlineTime: "18:00",
      organiserName: "",
      organiserEmail: "",
      organiserPhone: "",
      maxParticipants: "",
      status: "Draft",
    };
  }

  const deadlineIst = utcIsoToIstDateAndTime(initialEvent.registrationDeadline);
  return {
    eventName: initialEvent.eventName || "",
    description: initialEvent.description || "",
    eventDate: initialEvent.eventDate || "",
    startTime: initialEvent.startTime || "",
    endTime: initialEvent.endTime || "",
    venue: initialEvent.venue || "",
    deadlineDate: deadlineIst.date,
    deadlineTime: deadlineIst.time,
    organiserName: initialEvent.organiserName || "",
    organiserEmail: initialEvent.organiserEmail || "",
    organiserPhone: initialEvent.organiserPhone || "",
    maxParticipants:
      typeof initialEvent.maxParticipants === "number" ? String(initialEvent.maxParticipants) : "",
    status: initialEvent.status || "Draft",
  };
}

/**
 * Reusable EventForm for Create and Edit pages.
 * Handles Asia/Kolkata (IST) inputs, converts registrationDeadline to UTC Z on submit,
 * tracks dirty state for unsaved-changes warnings, and prevents double submission.
 */
export function EventForm({
  mode = "create",
  initialEvent = null,
  confirmedAttendance = 0,
  isSubmitting = false,
  serverError = "",
  onSubmit,
  onCancel,
}) {
  const isEdit = mode === "edit";
  const initialSnapshot = useMemo(() => buildInitialFormState(initialEvent), [initialEvent]);
  const [form, setForm] = useState(initialSnapshot);
  const [errors, setErrors] = useState({});
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const submittingLockRef = useRef(false);

  useEffect(() => {
    setForm(initialSnapshot);
    setErrors({});
  }, [initialSnapshot]);

  const isDirty = useMemo(() => {
    return Object.keys(initialSnapshot).some((key) => form[key] !== initialSnapshot[key]);
  }, [form, initialSnapshot]);

  const { setIsDirty } = useUnsavedChanges();

  useEffect(() => {
    setIsDirty(isDirty && !isSubmitting);
    return () => setIsDirty(false);
  }, [isDirty, isSubmitting, setIsDirty]);

  useEffect(() => {
    if (!isDirty || isSubmitting) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, isSubmitting]);

  const previewDeadlineUtc = useMemo(() => {
    return toUtcIsoFromIst(form.deadlineDate, form.deadlineTime);
  }, [form.deadlineDate, form.deadlineTime]);

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name] || (name === "deadlineDate" || name === "deadlineTime")) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        if (name === "deadlineDate" || name === "deadlineTime") {
          delete next.registrationDeadline;
        }
        return next;
      });
    }
  };

  const buildPayload = () => {
    const registrationDeadline = toUtcIsoFromIst(form.deadlineDate, form.deadlineTime);
    const cleanedPhone = normalizeText(form.organiserPhone);
    const cleanedMax =
      form.maxParticipants === "" ? null : Number(form.maxParticipants);

    if (!isEdit) {
      const payload = {
        eventName: normalizeText(form.eventName),
        description: normalizeText(form.description),
        eventDate: form.eventDate,
        startTime: form.startTime,
        endTime: form.endTime,
        venue: normalizeText(form.venue),
        registrationDeadline,
        organiserName: normalizeText(form.organiserName),
        organiserEmail: normalizeText(form.organiserEmail),
        status: form.status,
      };
      if (cleanedPhone) payload.organiserPhone = cleanedPhone;
      if (cleanedMax !== null) payload.maxParticipants = cleanedMax;
      return payload;
    }

    // Partial update diff per API_CONTRACT §11: omit unchanged, send null to clear optional fields
    const diff = {};
    const stringFields = [
      "eventName",
      "description",
      "eventDate",
      "startTime",
      "endTime",
      "venue",
      "organiserName",
      "organiserEmail",
    ];
    for (const key of stringFields) {
      const currentVal =
        key === "eventDate" || key === "startTime" || key === "endTime"
          ? form[key]
          : normalizeText(form[key]);
      const originalVal =
        key === "eventDate" || key === "startTime" || key === "endTime"
          ? initialSnapshot[key]
          : normalizeText(initialSnapshot[key]);
      if (currentVal !== originalVal) {
        diff[key] = currentVal;
      }
    }

    if (registrationDeadline && registrationDeadline !== initialEvent?.registrationDeadline) {
      diff.registrationDeadline = registrationDeadline;
    }

    const originalPhone = normalizeText(initialSnapshot.organiserPhone);
    if (cleanedPhone !== originalPhone) {
      diff.organiserPhone = cleanedPhone || null;
    }

    const originalMax =
      initialSnapshot.maxParticipants === "" ? null : Number(initialSnapshot.maxParticipants);
    if (cleanedMax !== originalMax) {
      diff.maxParticipants = cleanedMax;
    }

    return diff;
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || submittingLockRef.current) return;

    const registrationDeadline = toUtcIsoFromIst(form.deadlineDate, form.deadlineTime);
    const validation = validateEventInput(
      {
        ...form,
        registrationDeadline,
      },
      {
        isEdit,
        currentStatus: initialEvent?.status || "Draft",
        previousDeadlineUtc: initialEvent?.registrationDeadline || null,
        confirmedAttendance,
      }
    );

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    const payload = buildPayload();
    if (isEdit && Object.keys(payload).length === 0) {
      return;
    }

    submittingLockRef.current = true;
    try {
      await onSubmit(payload);
    } finally {
      submittingLockRef.current = false;
    }
  };

  const handleCancelClick = () => {
    if (isDirty && !isSubmitting) {
      setDiscardDialogOpen(true);
    } else {
      onCancel();
    }
  };

  return (
    <>
      <form onSubmit={handleFormSubmit} noValidate className="space-y-6">
        {serverError && (
          <AlertBanner variant="danger" title="Could not save event">
            {serverError}
          </AlertBanner>
        )}

        {isEdit && isDirty && (
          <AlertBanner variant="warning" title="Unsaved changes">
            You have edited fields that have not been saved yet.
          </AlertBanner>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Basic Event Details</CardTitle>
            <CardDescription>
              All information below is shown to employees on the public registration page.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Event Name"
              required
              maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
              value={form.eventName}
              onChange={(e) => updateField("eventName", e.target.value)}
              error={errors.eventName}
              placeholder="e.g. Annual Office Potluck"
              disabled={isSubmitting}
            />

            <Textarea
              label="Description"
              required
              rows={3}
              maxLength={VALIDATION_LIMITS.MAX_LONG_TEXT}
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              error={errors.description}
              placeholder="Share the occasion, theme, or guidelines for employees..."
              disabled={isSubmitting}
            />

            <Input
              label="Venue"
              required
              maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
              value={form.venue}
              onChange={(e) => updateField("venue", e.target.value)}
              error={errors.venue}
              placeholder="e.g. Main Conference Hall, 4th Floor"
              disabled={isSubmitting}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Schedule & Registration Deadline</CardTitle>
                <CardDescription>
                  All event dates and times use the single office timezone:{" "}
                  <strong>Asia/Kolkata (IST, UTC+05:30)</strong>.
                </CardDescription>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary">
                <Clock className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                Office Zone: IST
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Event Date (IST)"
                type="date"
                required
                value={form.eventDate}
                onChange={(e) => updateField("eventDate", e.target.value)}
                error={errors.eventDate}
                disabled={isSubmitting}
              />
              <Input
                label="Start Time (IST)"
                type="time"
                required
                value={form.startTime}
                onChange={(e) => updateField("startTime", e.target.value)}
                error={errors.startTime}
                disabled={isSubmitting}
              />
              <Input
                label="End Time (IST)"
                type="time"
                required
                value={form.endTime}
                onChange={(e) => updateField("endTime", e.target.value)}
                error={errors.endTime}
                disabled={isSubmitting}
              />
            </div>

            <div className="border-t border-hairline pt-4 space-y-3">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Registration Deadline Date (IST)"
                  type="date"
                  required
                  value={form.deadlineDate}
                  onChange={(e) => updateField("deadlineDate", e.target.value)}
                  error={errors.registrationDeadline}
                  disabled={isSubmitting}
                />
                <Input
                  label="Registration Deadline Time (IST)"
                  type="time"
                  required
                  value={form.deadlineTime}
                  onChange={(e) => updateField("deadlineTime", e.target.value)}
                  disabled={isSubmitting}
                  helperText="Submissions stop strictly at this IST time."
                />
              </div>

              {previewDeadlineUtc && (
                <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
                  <Info className="h-3.5 w-3.5 text-brand-amber shrink-0" aria-hidden="true" />
                  <span>
                    Converted UTC API value:{" "}
                    <code className="font-mono text-ink">{previewDeadlineUtc}</code> (
                    {formatIstDateTime(previewDeadlineUtc)})
                  </span>
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Organiser Contact & Capacity</CardTitle>
            <CardDescription>
              Employees contact this HR organiser for registration corrections or event questions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Organiser Name"
                required
                maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
                value={form.organiserName}
                onChange={(e) => updateField("organiserName", e.target.value)}
                error={errors.organiserName}
                placeholder="e.g. Meera Nair"
                disabled={isSubmitting}
              />
              <Input
                label="Organiser Contact Email"
                type="email"
                required
                maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
                value={form.organiserEmail}
                onChange={(e) => updateField("organiserEmail", e.target.value)}
                error={errors.organiserEmail}
                placeholder="e.g. hr-events@company.com"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Organiser Phone (Optional)"
                type="tel"
                maxLength={VALIDATION_LIMITS.MAX_SHORT_TEXT}
                value={form.organiserPhone}
                onChange={(e) => updateField("organiserPhone", e.target.value)}
                error={errors.organiserPhone}
                placeholder="e.g. 9876543210"
                disabled={isSubmitting}
              />
              <Input
                label="Maximum Attending Capacity (Optional)"
                type="number"
                min={1}
                max={VALIDATION_LIMITS.MAX_POSITIVE_INT}
                step={1}
                value={form.maxParticipants}
                onChange={(e) => updateField("maxParticipants", e.target.value)}
                error={errors.maxParticipants}
                placeholder="Leave blank for unlimited"
                helperText={
                  isEdit && confirmedAttendance > 0
                    ? `Applies to Attending RSVPs only (${confirmedAttendance} currently confirmed).`
                    : "Applies to Attending RSVPs only. Leave empty for no limit."
                }
                disabled={isSubmitting}
              />
            </div>
          </CardContent>
        </Card>

        {!isEdit && (
          <Card>
            <CardHeader>
              <CardTitle>Initial Event Status</CardTitle>
              <CardDescription>
                Choose whether to prepare privately as a Draft or open employee registration right
                away.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  value: "Draft",
                  title: "Save as Draft",
                  desc: "Prepare details privately. Public registration links stay unavailable until opened.",
                },
                {
                  value: "Open",
                  title: "Create & Open Immediately",
                  desc: "Activate registration right away (requires a future registration deadline).",
                },
              ].map((option) => {
                const selected = form.status === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                      selected
                        ? "border-brand-amber bg-[#FEF3C7]/35"
                        : "border-hairline bg-surface hover:bg-subtle/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="initialStatus"
                      value={option.value}
                      checked={selected}
                      onChange={(e) => updateField("status", e.target.value)}
                      disabled={isSubmitting}
                      className="mt-1 h-4 w-4 accent-[#B45309]"
                    />
                    <div>
                      <p className="text-sm font-semibold text-ink">{option.title}</p>
                      <p className="mt-1 text-xs text-ink-secondary">{option.desc}</p>
                    </div>
                  </label>
                );
              })}
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-hairline pt-4">
          <Button variant="secondary" onClick={handleCancelClick} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={isEdit || form.status === "Draft" ? "primary" : "accent"}
            loading={isSubmitting}
            disabled={isEdit && !isDirty}
          >
            {isEdit
              ? "Save Changes"
              : form.status === "Open"
                ? "Create & Open Event"
                : "Save Event as Draft"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        isOpen={discardDialogOpen}
        onClose={() => setDiscardDialogOpen(false)}
        onConfirm={() => {
          setDiscardDialogOpen(false);
          onCancel();
        }}
        title="Discard unsaved changes?"
        message="You have unsaved edits to this event. Leaving now will discard your changes."
        confirmLabel="Discard Changes"
        cancelLabel="Keep Editing"
        variant="danger"
      />
    </>
  );
}
