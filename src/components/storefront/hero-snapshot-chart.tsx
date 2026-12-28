"use client";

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

type SnapshotPoint = {
  label: string;
  leads: number;
  isPeak?: boolean;
};

const DUMMY_DATA: SnapshotPoint[] = [
  { label: "Tech", leads: 14200 },
  { label: "SaaS", leads: 18600 },
  { label: "Retail", leads: 12900 },
  { label: "Finance", leads: 21400 },
  { label: "Health", leads: 16800 },
  { label: "B2B", leads: 24500, isPeak: true },
  { label: "Real Est", leads: 19200 },
  { label: "Mfg", leads: 17500 },
  { label: "Logistics", leads: 15100 },
  { label: "Edu", leads: 13800 },
];

const formatCompact = (value: number) => (value >= 1000 ? `${Math.round(value / 1000)}k` : String(value));

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value ?? 0;

  return (
    <div
      style={{
        background: "#0f172a",
        color: "#f8fafc",
        padding: "8px 12px",
        borderRadius: "10px",
        boxShadow: "0 12px 28px rgba(15, 23, 42, 0.22)",
        fontSize: "12px",
        lineHeight: 1.4,
      }}
    >
      <div style={{ color: "#94a3b8", fontSize: "11px", marginBottom: 2 }}>{label}</div>
      <div style={{ fontWeight: 600, color: "#34d399" }}>
        {new Intl.NumberFormat("en-IN").format(value)} leads
      </div>
    </div>
  );
}

export function HeroSnapshotChart() {
  return (
    <div
      className="lm-visual-chart"
      style={{ display: "block", height: 225, width: "100%", paddingTop: 4 }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={DUMMY_DATA} margin={{ top: 12, right: 8, left: -16, bottom: 2 }} barCategoryGap="24%">
          <defs>
            <linearGradient id="lmBarDefault" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#10b981" stopOpacity={0.45} />
            </linearGradient>
            <linearGradient id="lmBarPeak" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity={1} />
              <stop offset="100%" stopColor="#047857" stopOpacity={0.8} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.06)" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#64748b", fontSize: 10.5, fontWeight: 500 }}
            interval={0}
            dy={4}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#94a3b8", fontSize: 10.5 }}
            tickFormatter={formatCompact}
            width={40}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(16, 185, 129, 0.06)", radius: 6 }} />
          <Bar
            dataKey="leads"
            radius={[6, 6, 2, 2]}
            maxBarSize={24}
            isAnimationActive
            animationDuration={800}
            animationEasing="ease-out"
          >
            {DUMMY_DATA.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={entry.isPeak ? "url(#lmBarPeak)" : "url(#lmBarDefault)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
