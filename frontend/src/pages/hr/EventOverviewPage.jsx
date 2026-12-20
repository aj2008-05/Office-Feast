import { Link } from "react-router-dom";
import { useWorkspaceContext } from "../../hooks/useEventWorkspace.js";
import {
  Calendar,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  PlayCircle,
  User,
  UserCheck,
  UserMinus,
  Users,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { CategoryDistributionChart } from "../../components/charts/CategoryDistributionChart.jsx";
import { DietaryBreakdownChart } from "../../components/charts/DietaryBreakdownChart.jsx";
import { DuplicateReviewBanner } from "../../components/dashboard/DuplicateReviewBanner.jsx";
import { RecentActivityList } from "../../components/dashboard/RecentActivityList.jsx";
import { StatCard } from "../../components/dashboard/StatCard.jsx";
import { ChristmasTree } from "../../components/dashboard/ChristmasTree.jsx";
import { AlertBanner } from "../../components/ui/AlertBanner.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/Card.jsx";
import { buildPublicRegistrationUrl } from "../../utils/clipboard.js";
import { formatEventSchedule, formatIstDateTime } from "../../utils/formatters.js";

function getPublicLinkNotice(event, deadlineExpired) {
  switch (event.status) {
    case "Draft":
      return {
        variant: "warning",
        title: "Draft — Public link not yet active",
        message:
          "Employees opening this link while the event is in Draft will see an unavailable notice (404). Open registration when ready.",
      };
    case "Open":
      if (deadlineExpired) {
        return {
          variant: "warning",
          title: "Open — Registration deadline has passed",
          message:
            "Deadline expiry stops new submissions automatically without changing status. Close the event or update the deadline in Edit Event.",
        };
      }
      return {
        variant: "success",
        title: "Live — Accepting employee registrations",
        message:
          "Share this link with employees so they can view details and RSVP without logging in.",
      };
    case "Closed":
      return {
        variant: "info",
        title: "Closed — Submissions disabled",
        message:
          "Employees visiting this link can read event details, but new registrations and dish submissions are blocked.",
      };
    case "Completed":
      return {
        variant: "neutral",
        title: "Completed — Historical archive",
        message:
          "This event has concluded. Public links show event details with submissions disabled.",
      };
    default:
      return null;
  }
}

export function EventOverviewPage() {
  const {
    event,
    metrics,
    duplicateGroups,
    eligibility,
    transitioningTo,
    handleStatusTransition,
    handleCopyLink,
  } = useWorkspaceContext();

  if (!event) return null;

  const publicUrl = buildPublicRegistrationUrl(event.eventId);
  const linkNotice = getPublicLinkNotice(event, eligibility.deadlineExpired);

  return (
    <div className="space-y-6">
      <DuplicateReviewBanner duplicateGroups={duplicateGroups} />

      <ChristmasTree key={event.eventId} count={metrics.totalRegistrations} />

      {/* Live Attendance & Registration KPIs */}
      <section aria-label="Event Overview Metrics" className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Registrations"
            value={metrics.totalRegistrations}
            subtext="All accepted RSVPs across pages"
            icon={Users}
          />
          <StatCard
            label="Attending Employees"
            value={metrics.attendingCount}
            subtext="Confirmed attendees"
            icon={UserCheck}
            tone="success"
          />
          <StatCard
            label="Not Attending"
            value={metrics.notAttendingCount}
            subtext="Do not consume participant capacity"
            icon={UserMinus}
            tone="neutral"
          />
          <StatCard
            label="Remaining Capacity"
            value={metrics.remainingCapacity !== null ? metrics.remainingCapacity : "Unlimited"}
            subtext={
              metrics.maxParticipants !== null
                ? `${metrics.attendingCount} of ${metrics.maxParticipants} attending spots filled`
                : "No participant capacity cap set"
            }
            icon={Users}
            tone={metrics.remainingCapacity === 0 ? "warning" : "default"}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Employees Bringing Food"
            value={metrics.bringingFoodCount}
            subtext={`${metrics.notBringingFoodCount} attending without bringing food`}
            icon={ChefHat}
          />
          <StatCard
            label="Total Dishes"
            value={metrics.totalDishes}
            subtext={
              metrics.missingCategories.length > 0
                ? `${6 - metrics.missingCategories.length} of 6 categories represented`
                : "All 6 food categories represented"
            }
            icon={UtensilsCrossed}
          />
          <StatCard
            label="Estimated Servings"
            value={metrics.totalEstimatedServings}
            subtext="Total self-reported servings across dishes"
            icon={CheckCircle2}
            tone="success"
          />
        </div>
      </section>

      {/* Category & Dietary Visualizations */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <CategoryDistributionChart
            categoryDistribution={metrics.categoryDistribution}
            totalDishes={metrics.totalDishes}
            missingCategories={metrics.missingCategories}
          />
        </div>
        <div className="lg:col-span-5">
          <DietaryBreakdownChart
            dietaryClassificationCounts={metrics.dietaryClassificationCounts}
            dietaryPreferenceCounts={metrics.dietaryPreferenceCounts}
            attendeeAllergyCounts={metrics.attendeeAllergyCounts}
            dishAllergenCounts={metrics.dishAllergenCounts}
            totalDishes={metrics.totalDishes}
          />
        </div>
      </div>

      {/* Recent Activity */}
      <RecentActivityList eventId={event.eventId} recentRegistrations={metrics.recentRegistrations} />

      {/* Event Logistics, Public Link & Lifecycle Status Controls */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Event Logistics & Contact Details</CardTitle>
            <CardDescription>
              Schedule times are displayed in office timezone (Asia/Kolkata, IST).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Calendar className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Event Schedule
                </dt>
                <dd className="text-sm font-medium text-ink">
                  {formatEventSchedule(event.eventDate, event.startTime, event.endTime)}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <MapPin className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Venue
                </dt>
                <dd className="text-sm font-medium text-ink">{event.venue}</dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Clock className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Registration Deadline
                </dt>
                <dd className="text-sm font-medium text-ink tabular-nums">
                  {formatIstDateTime(event.registrationDeadline)}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Users className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Attending Capacity
                </dt>
                <dd className="text-sm font-medium text-ink">
                  {typeof event.maxParticipants === "number"
                    ? `${event.maxParticipants} max attending`
                    : "Unlimited"}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <User className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Organiser
                </dt>
                <dd className="text-sm font-medium text-ink">{event.organiserName}</dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                  <Mail className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                  Contact Email
                </dt>
                <dd className="text-sm font-medium text-ink break-words">{event.organiserEmail}</dd>
              </div>

              {event.organiserPhone && (
                <div className="space-y-1">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                    <Phone className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                    Contact Phone
                  </dt>
                  <dd className="text-sm font-medium text-ink tabular-nums">
                    {event.organiserPhone}
                  </dd>
                </div>
              )}
            </dl>

            <div className="border-t border-hairline pt-4 grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
              <p className="font-mono truncate">ID: {event.eventId}</p>
              <p className="tabular-nums sm:text-right">
                Last updated: {formatIstDateTime(event.updatedAt)}
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Public Registration Link</CardTitle>
              <CardDescription>
                Employees RSVP through this link without creating an account.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {linkNotice && (
                <AlertBanner variant={linkNotice.variant} title={linkNotice.title}>
                  {linkNotice.message}
                </AlertBanner>
              )}

              <div className="rounded-lg border border-hairline bg-subtle p-3">
                <p className="font-mono text-xs text-ink break-all select-all">{publicUrl}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={handleCopyLink}>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Link
                </Button>

                {event.status !== "Draft" && (
                  <Link
                    to={`/register/${encodeURIComponent(event.eventId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="secondary" size="sm">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview Public Page
                    </Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lifecycle Status Management</CardTitle>
              <CardDescription>
                Allowed transitions: Draft → Open → Closed → Open / Completed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {event.status === "Draft" && (
                <div className="space-y-2">
                  <Button
                    variant="accent"
                    className="w-full"
                    disabled={!eligibility.canOpen || Boolean(transitioningTo)}
                    loading={transitioningTo === "Open"}
                    onClick={() => handleStatusTransition("Open")}
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    Open Registration
                  </Button>
                  {eligibility.openBlockedReason && (
                    <p className="text-xs text-[#B91C1C]">{eligibility.openBlockedReason}</p>
                  )}
                </div>
              )}

              {event.status === "Open" && (
                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={Boolean(transitioningTo)}
                    loading={transitioningTo === "Closed"}
                    onClick={() => handleStatusTransition("Closed")}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Close Registration
                  </Button>
                  <p className="text-xs text-ink-muted">{eligibility.deleteBlockedReason}</p>
                </div>
              )}

              {event.status === "Closed" && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Button
                      variant="accent"
                      className="w-full"
                      disabled={!eligibility.canReopen || Boolean(transitioningTo)}
                      loading={transitioningTo === "Open"}
                      onClick={() => handleStatusTransition("Open")}
                    >
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                      Reopen Registration
                    </Button>
                    {eligibility.openBlockedReason && (
                      <p className="text-xs text-[#B91C1C]">{eligibility.openBlockedReason}</p>
                    )}
                  </div>

                  <div className="space-y-1.5 border-t border-hairline pt-3">
                    <Button
                      variant="primary"
                      className="w-full"
                      disabled={!eligibility.canComplete || Boolean(transitioningTo)}
                      loading={transitioningTo === "Completed"}
                      onClick={() => handleStatusTransition("Completed")}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Mark Event Completed
                    </Button>
                    {eligibility.completeBlockedReason && (
                      <p className="text-xs text-ink-secondary">
                        {eligibility.completeBlockedReason}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {event.status === "Completed" && (
                <p className="text-xs text-ink-secondary">
                  No further lifecycle transitions are permitted for Completed events.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* AI Assistant Shortcut */}
      <AlertBanner
        variant="info"
        title="Analysis, CSV Reports & Gemini AI Assistant Ready"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={`/hr/events/${encodeURIComponent(event.eventId)}/analysis`}>
              <Button variant="secondary" size="sm">
                Open Analysis
              </Button>
            </Link>
            <Link to={`/hr/events/${encodeURIComponent(event.eventId)}/assistant`}>
              <Button variant="primary" size="sm">
                Ask AI Assistant
              </Button>
            </Link>
          </div>
        }
      >
        Deterministic event analysis, alert review, formula-safe CSV export, and the privacy-safe
        Gemini AI assistant are active for this event workspace.
      </AlertBanner>
    </div>
  );
}
