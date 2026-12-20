import { AlertBanner } from "../ui/AlertBanner.jsx";

/**
 * HR-only review banner highlighting matching normalised employeeName + department
 * registrations (including missing departments) per PROJECT_SPEC §5.4.
 */
export function DuplicateReviewBanner({ duplicateGroups = [] }) {
  if (!duplicateGroups.length) return null;

  return (
    <AlertBanner
      variant="warning"
      title={`Possible Duplicate Submissions for HR Review (${duplicateGroups.length} group${
        duplicateGroups.length === 1 ? "" : "s"
      })`}
    >
      <p className="mb-2">
        Same-name registrations are preserved intentionally and counted until HR reviews them:
      </p>
      <ul className="list-disc space-y-1 pl-5 text-xs">
        {duplicateGroups.map((group) => {
          const sample = group[0];
          const deptLabel = sample.department ? ` (${sample.department})` : " (No department)";
          return (
            <li key={group.map((g) => g.registrationId).join("-")}>
              <strong>{sample.employeeName}</strong>
              {deptLabel} — {group.length} matching submissions (
              <span className="font-mono">
                {group.map((item) => item.registrationId).join(", ")}
              </span>
              )
            </li>
          );
        })}
      </ul>
    </AlertBanner>
  );
}
