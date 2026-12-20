import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useWorkspaceContext } from "../../hooks/useEventWorkspace.js";
import { apiClient } from "../../api/apiClient.js";
import { FOOD_SAFETY_DISCLAIMER } from "../../config/constants.js";
import { DishesTable } from "../../components/dashboard/DishesTable.jsx";
import { DishDetailModal } from "../../components/forms/DishDetailModal.jsx";
import { DishEditorModal } from "../../components/forms/DishEditorModal.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog.jsx";
import { useToast } from "../../hooks/useToast.js";

export function EventDishesPage() {
  const { showToast } = useToast();
  const { dishes, metrics, eligibility, refresh } = useWorkspaceContext();

  const [viewingDish, setViewingDish] = useState(null);
  const [editingDish, setEditingDish] = useState(null);
  const [pendingDeleteDish, setPendingDeleteDish] = useState(null);
  const [deletingDishLoading, setDeletingDishLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleConfirmDeleteDish = async () => {
    if (!pendingDeleteDish || deletingDishLoading) return;
    setDeletingDishLoading(true);
    setActionError("");
    try {
      await apiClient.deleteDish(pendingDeleteDish.dishId);
      showToast({
        title: "Dish deleted",
        description: `"${pendingDeleteDish.dishName}" was removed.`,
        variant: "info",
      });
      setPendingDeleteDish(null);
      await refresh();
    } catch (err) {
      setActionError(err.message || "Could not delete dish.");
      setPendingDeleteDish(null);
    } finally {
      setDeletingDishLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Dish Management</h2>
          <p className="text-xs text-ink-secondary">
            {metrics.totalDishes} submitted dish{metrics.totalDishes === 1 ? "" : "es"} •{" "}
            {metrics.totalEstimatedServings} total estimated serving
            {metrics.totalEstimatedServings === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {actionError && (
        <AlertBanner variant="danger" title="Operation failed">
          {actionError}
        </AlertBanner>
      )}

      <DishesTable
        dishes={dishes}
        isReadOnly={eligibility.isCompleted}
        onView={(dish) => setViewingDish(dish)}
        onEdit={(dish) => setEditingDish(dish)}
        onDelete={(dish) => setPendingDeleteDish(dish)}
      />

      <AlertBanner variant="warning" title="Food Safety & Allergen Disclaimer">
        <span className="inline-flex items-start gap-1.5">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{FOOD_SAFETY_DISCLAIMER}</span>
        </span>
      </AlertBanner>

      <DishDetailModal
        isOpen={Boolean(viewingDish)}
        dish={viewingDish}
        isReadOnly={eligibility.isCompleted}
        onClose={() => setViewingDish(null)}
        onEdit={(dish) => setEditingDish(dish)}
        onDelete={(dish) => setPendingDeleteDish(dish)}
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
        isOpen={Boolean(pendingDeleteDish)}
        onClose={() => setPendingDeleteDish(null)}
        loading={deletingDishLoading}
        title={pendingDeleteDish ? `Delete "${pendingDeleteDish.dishName}"?` : ""}
        message={
          pendingDeleteDish
            ? `This permanently deletes "${pendingDeleteDish.dishName}" (contributed by ${
                pendingDeleteDish.contributorName || "employee"
              }) and marks any stored event analysis as outdated. The employee's registration and food contribution intent flag will remain intact.`
            : ""
        }
        confirmLabel="Delete Dish"
        variant="danger"
        onConfirm={handleConfirmDeleteDish}
      />
    </div>
  );
}
