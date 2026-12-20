import { ShieldAlert } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FOOD_SAFETY_DISCLAIMER } from "../../config/constants.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Badge } from "../ui/Badge.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";

const DIETARY_CLASSIFICATION_COLORS = {
  Vegetarian: "#15803D",
  "Non-vegetarian": "#B45309",
  Vegan: "#0F766E",
  "Other / Not specified": "#475569",
};

function DietaryTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-ink">{item.name}</p>
      <p className="text-ink-secondary tabular-nums">
        {item.count} dish{item.count === 1 ? "" : "es"}
      </p>
    </div>
  );
}

/**
 * Displays submitted dish dietary classification distribution alongside
 * Attending employee dietary preferences and declared allergen summaries.
 */
export function DietaryBreakdownChart({
  dietaryClassificationCounts = [],
  dietaryPreferenceCounts = [],
  attendeeAllergyCounts = [],
  dishAllergenCounts = [],
  totalDishes = 0,
}) {
  const chartData = dietaryClassificationCounts.map((item) => ({
    ...item,
    shortLabel:
      item.name === "Other / Not specified"
        ? "Other"
        : item.name === "Non-vegetarian"
          ? "Non-veg"
          : item.name === "Vegetarian"
            ? "Veg"
            : item.name,
    color: DIETARY_CLASSIFICATION_COLORS[item.name] || "#475569",
  }));

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>Dietary Classification & Preferences</CardTitle>
        <CardDescription>
          Dish dietary labels alongside attending employees&apos; preferences and declared allergies.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {totalDishes > 0 ? (
          <div className="h-[175px] w-full" aria-label="Dish dietary classification chart">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 420, height: 175 }}
            >
              <BarChart
                data={chartData}
                margin={{ top: 6, right: 12, left: -14, bottom: 2 }}
              >
                <CartesianGrid stroke="#E6E0D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  interval={0}
                  tick={{ fill: "#1C1917", fontSize: 11 }}
                  axisLine={{ stroke: "#E6E0D8" }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#57534E", fontSize: 12 }}
                  axisLine={{ stroke: "#E6E0D8" }}
                />
                <Tooltip content={<DietaryTooltip />} cursor={{ fill: "#F3EFEA" }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-hairline-strong bg-subtle/40 px-3.5 py-5 text-center text-xs text-ink-secondary">
            No dishes submitted yet to plot dietary classifications.
          </p>
        )}

        {/* Exact Dish Classification Counts */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Dish Dietary Classifications
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {chartData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-2 rounded-md bg-subtle/60 px-2.5 py-1.5 text-xs"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-xs"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="text-ink-secondary leading-tight">{item.name}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-ink shrink-0">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Attending Employee Preferences & Declared Allergies */}
        <div className="grid gap-3 border-t border-hairline pt-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Attendee Dietary Preferences
            </p>
            {dietaryPreferenceCounts.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {dietaryPreferenceCounts.map((entry) => (
                  <Badge key={entry.name} variant="teal">
                    {entry.name} ({entry.count})
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">None declared by attendees.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Declared Allergens (Attendees / Dishes)
            </p>
            {attendeeAllergyCounts.length > 0 || dishAllergenCounts.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {attendeeAllergyCounts.map((entry) => (
                  <Badge key={`att-${entry.name}`} variant="danger">
                    Attendee: {entry.name} ({entry.count})
                  </Badge>
                ))}
                {dishAllergenCounts.map((entry) => (
                  <Badge key={`dish-${entry.name}`} variant="warning">
                    Dish: {entry.name} ({entry.count})
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">No allergies or allergens declared.</p>
            )}
          </div>
        </div>

        <AlertBanner variant="warning" title="Informational Declarations Only">
          <span className="inline-flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{FOOD_SAFETY_DISCLAIMER}</span>
          </span>
        </AlertBanner>
      </CardContent>
    </Card>
  );
}
