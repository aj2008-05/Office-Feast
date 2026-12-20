import { useState } from "react";
import { CalendarDays, Check, Info, Sparkles, Utensils } from "lucide-react";
import { ALLERGEN_SUGGESTIONS, FOOD_CATEGORIES } from "../../config/constants.js";
import { useToast } from "../../hooks/useToast.js";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/Card.jsx";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog.jsx";
import { EmptyState } from "../../components/ui/EmptyState.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { Select } from "../../components/ui/Select.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";
import { Tabs } from "../../components/ui/Tabs.jsx";
import { TagInput } from "../../components/ui/TagInput.jsx";
import { Textarea } from "../../components/ui/Textarea.jsx";

/**
 * Interactive Stage 2 design-system showcase mounted ONLY in development builds.
 */
export function DesignSystemGalleryPage() {
  const { showToast } = useToast();
  const [nameInput, setNameInput] = useState("Rahul Sharma");
  const [category, setCategory] = useState(FOOD_CATEGORIES[1]);
  const [notes, setNotes] = useState("");
  const [allergens, setAllergens] = useState(["Peanuts", "Milk"]);
  const [activeTab, setActiveTab] = useState("overview");
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">
          Hearth & Ledger — Stage 2 Component Kit
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Interactive verification of typography, palette contrast, form controls, badges, modals,
          and toast notifications.
        </p>
      </div>

      <Tabs
        items={[
          {
            id: "overview",
            label: "Controls & Badges",
            icon: Utensils,
            active: activeTab === "overview",
            onClick: () => setActiveTab("overview"),
          },
          {
            id: "feedback",
            label: "Alerts & Skeletons",
            icon: Info,
            count: 3,
            active: activeTab === "feedback",
            onClick: () => setActiveTab("feedback"),
          },
        ]}
      />

      {activeTab === "overview" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Buttons & Semantic Badges</CardTitle>
              <CardDescription>Consistent spacing, crisp hairlines, and AA+ contrast.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary Slate</Button>
                <Button variant="accent">Hospitality Amber</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger" onClick={() => setConfirmOpen(true)}>
                  Delete Dialog
                </Button>
                <Button variant="primary" loading>
                  Saving
                </Button>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
                <Badge variant="success" dot>
                  Open
                </Badge>
                <Badge variant="warning" dot>
                  Draft / Pending
                </Badge>
                <Badge variant="teal">Vegan</Badge>
                <Badge variant="amber">Main Course</Badge>
                <Badge variant="danger" dot>
                  Allergen Review
                </Badge>
                <Badge variant="neutral">Completed</Badge>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    showToast({
                      title: "Link copied",
                      description: "Public registration URL copied to clipboard.",
                      variant: "success",
                    })
                  }
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Trigger Success Toast
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setModalOpen(true)}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Open Modal
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Form Primitives & Tag Deduplication</CardTitle>
              <CardDescription>44px touch targets with live tag normalisation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                label="Employee Name"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                helperText="Required public registration field"
              />
              <Select
                label="Food Category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                options={FOOD_CATEGORIES}
              />
              <TagInput
                label="Declared Allergens"
                values={allergens}
                onChange={setAllergens}
                suggestions={ALLERGEN_SUGGESTIONS}
              />
              <Textarea
                label="Optional Dish Notes"
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Serving utensil or reheating notes..."
              />
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <AlertBanner variant="warning" title="Outdated Analysis Warning">
            Registrations or dishes changed after the last analysis run. Re-run Analyse Event for
            updated findings.
          </AlertBanner>
          <AlertBanner variant="danger" title="Allergen Review Required">
            Declared Peanuts overlap detected. Dietary data does not guarantee food safety.
          </AlertBanner>
          <div className="grid gap-4 sm:grid-cols-2">
            <SkeletonCard />
            <EmptyState
              icon={CalendarDays}
              title="No Events Yet"
              description="Empty state illustration and primary onboarding action."
              action={<Button variant="primary">Create First Event</Button>}
            />
          </div>
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Accessible Modal Example"
        description="Supports Escape key dismissal and backdrop close."
        footer={
          <Button variant="primary" onClick={() => setModalOpen(false)}>
            Close
          </Button>
        }
      >
        <p className="text-sm text-ink-secondary">
          This modal shares consistent border, spacing, and typography tokens with the rest of
          Office Feast.
        </p>
      </Modal>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          showToast({ title: "Confirmed action", variant: "info" });
        }}
        title="Delete Event?"
        message="This will permanently remove the event, all employee registrations, submitted dishes, and analysis history."
        confirmLabel="Delete Event"
      />
    </div>
  );
}
