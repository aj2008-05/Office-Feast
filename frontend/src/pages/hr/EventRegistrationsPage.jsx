import { useState } from "react";
import { useWorkspaceContext } from "../../hooks/useEventWorkspace.js";
import { apiClient } from "../../api/apiClient.js";
import { DuplicateReviewBanner } from "../../components/dashboard/DuplicateReviewBanner.jsx";
import { RegistrationsTable } from "../../components/dashboard/RegistrationsTable.jsx";
import { DishEditorModal } from "../../components/forms/DishEditorModal.jsx";
import { RegistrationDetailModal } from "../../components/forms/RegistrationDetailModal.jsx";
import { RegistrationEditorModal } from "../../components/forms/RegistrationEditorModal.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog.jsx";
import { useToast } from "../../hooks/useToast.js";

export function EventRegistrationsPage() {
  const { showToast } = useToast();
  const {
    registrations,
    dishesByRegistrationId,
    metrics,
    duplicateGroups,
    duplicateRegistrationIds,
    eligibility,
    refresh,
  } = useWorkspaceContext();

  const [viewingReg, setViewingReg] = useState(null);
  const [editingReg, setEditingReg] = useState(null);
  const [pendingDeleteReg, setPendingDeleteReg] = useState(null);
  const [editingDish, setEditingDish] = useState(null);
  const [deletingDish, setDeletingDish] = useState(null);
  const [deletingRegLoading, setDeletingRegLoading] = useState(false);
  const [deletingDishLoading, setDeletingDishLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  const pendingAttachedDishes = pendingDeleteReg
    ? dishesByRegistrationId.get(pendingDeleteReg.registrationId) || []
    : [];

  const handleConfirmDeleteRegistration = async () => {
    if (!pendingDeleteReg || deletingRegLoading) return;
    setDeletingRegLoading(true);
    setActionError("");
    const dishCount = pendingAttachedDishes.length;
    try {
      await apiClient.deleteRegistration(pendingDeleteReg.registrationId);
      showToast({
        title: "Registration deleted",
        description:
          dishCount > 0
            ? `Removed ${pendingDeleteReg.employeeName}'s registration and ${dishCount} associated dish${
                dishCount === 1 ? "" : "es"
              }.`
            : `Removed ${pendingDeleteReg.employeeName}'s registration.`,
        variant: "info",
      });
      setPendingDeleteReg(null);
      await refresh();
    } catch (err) {
      setActionError(err.message || "Could not delete registration.");
      setPendingDeleteReg(null);
    } finally {
      setDeletingRegLoading(false);
    }
  };

  const handleConfirmDeleteDish = async () => {
    if (!deletingDish || deletingDishLoading) return;
    setDeletingDishLoading(true);
    setActionError("");
    try {
      await apiClient.deleteDish(deletingDish.dishId);
      showToast({
        title: "Dish deleted",
        description: `"${deletingDish.dishName}" was removed.`,
        variant: "info",
      });
      setDeletingDish(null);
      await refresh();
    } catch (err) {
      setActionError(err.message || "Could not delete dish.");
      setDeletingDish(null);
    } finally {
      setDeletingDishLoading(false);
    }
  };

  const editingAttachedDishes = editingReg
    ? dishesByRegistrationId.get(editingReg.registrationId) || []
    : [];
  const viewingAttachedDishes = viewingReg
    ? dishesByRegistrationId.get(viewingReg.registrationId) || []
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Registration Management
          </h2>
          <p className="text-xs text-ink-secondary">
            {metrics.totalRegistrations} total • {metrics.attendingCount} attending •{" "}
            {metrics.notAttendingCount} not attending • {metrics.bringingFoodCount} bringing food
          </p>
        </div>
      </div>

      {actionError && (
        <AlertBanner variant="danger" title="Operation failed">
          {actionError}
        </AlertBanner>
      )}

      <DuplicateReviewBanner duplicateGroups={duplicateGroups} />

      <RegistrationsTable
        registrations={registrations}
        dishesByRegistrationId={dishesByRegistrationId}
        duplicateRegistrationIds={duplicateRegistrationIds}
        isReadOnly={eligibility.isCompleted}
        onView={(reg) => setViewingReg(reg)}
        onEdit={(reg) => setEditingReg(reg)}
        onDelete={(reg) => setPendingDeleteReg(reg)}
      />

      <RegistrationDetailModal
        isOpen={Boolean(viewingReg)}
        registration={viewingReg}
        attachedDishes={viewingAttachedDishes}
        isReadOnly={eligibility.isCompleted}
        isDuplicate={
          viewingReg ? duplicateRegistrationIds.has(viewingReg.registrationId) : false
        }
        onClose={() => setViewingReg(null)}
        onEditRegistration={(reg) => setEditingReg(reg)}
        onDeleteRegistration={(reg) => setPendingDeleteReg(reg)}
        onEditDish={(dish) => setEditingDish(dish)}
        onDeleteDish={(dish) => setDeletingDish(dish)}
      />

      <RegistrationEditorModal
        isOpen={Boolean(editingReg)}
        registration={editingReg}
        attachedDishesCount={editingAttachedDishes.length}
        onClose={() => setEditingReg(null)}
        onSaved={async () => {
          await refresh();
        }}
      />

      <DishEditorModal
        isOpen={Boolean(editingDish)}
        dish={editingDish}
        onClose={() => setEditingDish(null)}
        onSaved={async () => {
          await refresh();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteReg)}
        onClose={() => setPendingDeleteReg(null)}
        loading={deletingRegLoading}
        title={pendingDeleteReg ? `Delete registration for ${pendingDeleteReg.employeeName}?` : ""}
        message={
          pendingDeleteReg
            ? pendingAttachedDishes.length > 0
              ? `This permanently deletes ${pendingDeleteReg.employeeName}'s registration and will also permanently delete all ${pendingAttachedDishes.length} associated dish${
                  pendingAttachedDishes.length === 1 ? "" : "es"
                } (${pendingAttachedDishes.map((d) => d.dishName).join(", ")}). ${
                  pendingDeleteReg.rsvpStatus === "Attending"
                    ? "Their attending spot will be freed, and previous analysis results will be marked outdated."
                    : "Previous analysis results will be marked outdated."
                }`
              : `This permanently deletes ${pendingDeleteReg.employeeName}'s registration${
                  pendingDeleteReg.rsvpStatus === "Attending"
                    ? ", frees an attending spot if capacity applies,"
                    : ""
                } and marks previous analysis results as outdated.`
            : ""
        }
        confirmLabel={
          pendingAttachedDishes.length > 0
            ? `Delete Registration & ${pendingAttachedDishes.length} Dish${
                pendingAttachedDishes.length === 1 ? "" : "es"
              }`
            : "Delete Registration"
        }
        variant="danger"
        onConfirm={handleConfirmDeleteRegistration}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingDish)}
        onClose={() => setDeletingDish(null)}
        loading={deletingDishLoading}
        title={deletingDish ? `Delete "${deletingDish.dishName}"?` : ""}
        message={
          deletingDish
            ? `This permanently deletes "${deletingDish.dishName}" and marks event analysis as outdated while keeping ${
                deletingDish.contributorName || "the employee"
              }'s registration intact.`
            : ""
        }
        confirmLabel="Delete Dish"
        variant="danger"
        onConfirm={handleConfirmDeleteDish}
      />
    </div>
  );
}
