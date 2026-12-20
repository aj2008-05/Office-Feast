import { UtensilsCrossed } from "lucide-react";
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
import { CATEGORY_COLORS, FOOD_CATEGORIES } from "../../config/constants.js";
import { Badge } from "../ui/Badge.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { EmptyState } from "../ui/EmptyState.jsx";

function CategoryTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-ink">{item.category}</p>
      <p className="text-ink-secondary tabular-nums">
        {item.count} dish{item.count === 1 ? "" : "es"}
      </p>
    </div>
  );
}

/**
 * Recharts bar chart + structured legend covering all 6 canonical Office Feast food categories.
 */
export function CategoryDistributionChart({
  categoryDistribution = {},
  totalDishes = 0,
  missingCategories = [],
}) {
  const chartData = FOOD_CATEGORIES.map((category) => ({
    category,
    shortLabel:
      category === "Rice and Breads"
        ? "Rice & Breads"
        : category === "Main Course"
          ? "Main Course"
          : category,
    count: categoryDistribution[category] || 0,
    color: CATEGORY_COLORS[category] || "#475569",
  }));

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>Food Category Distribution</CardTitle>
          <CardDescription>
            Dish count across the 6 approved potluck categories ({totalDishes} total dish
            {totalDishes === 1 ? "" : "es"}).
          </CardDescription>
        </div>
        {totalDishes > 0 && missingCategories.length > 0 && (
          <Badge variant="warning">
            {missingCategories.length} empty categor{missingCategories.length === 1 ? "y" : "ies"}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {totalDishes === 0 ? (
          <EmptyState
            icon={UtensilsCrossed}
            title="No dishes submitted yet"
            description="Category counts across Starters, Main Course, Rice and Breads, Desserts, Beverages, and Snacks will appear as employees submit dishes."
            className="py-8"
          />
        ) : (
          <div className="h-[230px] w-full" aria-label="Food category bar chart">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 520, height: 230 }}
            >
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid stroke="#E6E0D8" strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: "#57534E", fontSize: 12 }}
                  axisLine={{ stroke: "#E6E0D8" }}
                />
                <YAxis
                  type="category"
                  dataKey="shortLabel"
                  width={104}
                  tick={{ fill: "#1C1917", fontSize: 12 }}
                  axisLine={{ stroke: "#E6E0D8" }}
                />
                <Tooltip content={<CategoryTooltip />} cursor={{ fill: "#F3EFEA" }} />
                <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={24}>
                  {chartData.map((entry) => (
                    <Cell key={entry.category} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Accessible tabular breakdown */}
        <dl className="grid grid-cols-2 gap-2 border-t border-hairline pt-3 sm:grid-cols-3">
          {chartData.map((entry) => (
            <div
              key={entry.category}
              className="flex items-center justify-between gap-2 rounded-md bg-subtle/60 px-2.5 py-1.5 text-xs"
            >
              <dt className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-xs"
                  style={{ backgroundColor: entry.color }}
                  aria-hidden="true"
                />
                <span className="truncate text-ink-secondary">{entry.category}</span>
              </dt>
              <dd
                className={`font-mono font-semibold tabular-nums ${
                  entry.count === 0 ? "text-[#92400E]" : "text-ink"
                }`}
              >
                {entry.count}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
