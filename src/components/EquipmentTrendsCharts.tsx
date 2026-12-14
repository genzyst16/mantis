"use client";

import { BarChart3 } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface MetricPoint {
  date: string;
  fullDate: string;
  value: number;
  checkpointName: string;
  referenceNumber: string;
}

export interface MetricSeries {
  fieldKey: string;
  label: string;
  points: MetricPoint[];
}

const CHART_COLORS = [
  "#10b981", // emerald
  "#f59e0b", // amber
  "#0ea5e9", // sky
  "#8b5cf6", // violet
  "#f43f5e", // rose
];

export function EquipmentTrendsCharts({ series }: { series: MetricSeries[] }) {
  if (series.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-slate-500" />
            Parameter Trends
          </CardTitle>
          <CardDescription>
            Numeric parameter trends (such as fuel level, oil pressure, temperature, or voltage)
            will automatically appear here once numeric readings are submitted on linked checkpoints.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {series.map((s, idx) => {
        const color = CHART_COLORS[idx % CHART_COLORS.length];
        const gradId = `equip-trend-grad-${idx}`;
        const latest = s.points[s.points.length - 1];

        return (
          <Card key={s.fieldKey}>
            <CardHeader>
              <CardTitle>{s.label}</CardTitle>
              <CardDescription>
                {s.points.length} reading{s.points.length === 1 ? "" : "s"} &middot; Latest:{" "}
                {latest.value}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={s.points}
                    margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.75} />
                        <stop offset="95%" stopColor={color} stopOpacity={0.05} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={8} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const point = payload[0].payload as MetricPoint;
                        return (
                          <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-md">
                            <p className="font-semibold text-foreground">{s.label}: {point.value}</p>
                            <p className="text-muted-foreground">{point.fullDate}</p>
                            <p className="text-muted-foreground">
                              {point.checkpointName} ({point.referenceNumber})
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={color}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill={`url(#${gradId})`}
                      dot={{ r: 3, fill: color }}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
