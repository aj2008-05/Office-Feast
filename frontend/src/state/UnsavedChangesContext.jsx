import { createContext, useCallback, useContext, useState } from "react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog.jsx";

const UnsavedChangesContext = createContext({
  isDirty: false,
  setIsDirty: () => {},
  confirmNavigation: (action) => action(),
});

export function UnsavedChangesProvider({ children }) {
  const [isDirty, setIsDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  const confirmNavigation = useCallback(
    (action) => {
      if (!isDirty) {
        action();
        return;
      }
      setPendingAction(() => action);
    },
    [isDirty]
  );

  const handleConfirm = () => {
    const action = pendingAction;
    setPendingAction(null);
    setIsDirty(false);
    if (action) action();
  };

  return (
    <UnsavedChangesContext.Provider value={{ isDirty, setIsDirty, confirmNavigation }}>
      {children}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={handleConfirm}
        title="Discard unsaved changes?"
        message="You have unsaved edits on this page. Leaving now will discard your changes."
        confirmLabel="Discard Changes"
        cancelLabel="Stay Here"
        variant="danger"
      />
    </UnsavedChangesContext.Provider>
  );
}

export function useUnsavedChanges() {
  return useContext(UnsavedChangesContext);
}
