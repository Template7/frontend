import type { ReactNode } from "react";
import { CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// chart chrome in the app's neutral text and line tokens
const INK = "#e5e5e5"; // neutral-200: values and labels
const MUTED = "#a3a3a3"; // neutral-400: axes
const GRID = "#262626"; // neutral-800: recessive grid
const SURFACE = "#171717"; // neutral-900: card surface, used for the gaps between marks

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

export const formatUsd = (n: number) => `≈ $${full.format(n)}`;
export const formatNumber = (n: number) => full.format(n);
const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

export interface Series<T> {
  name: string;
  color: string;
  value(point: T): number;
}

/** Swatch + name for each series; text stays in text colours, the swatch carries identity. */
export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-300">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full" style={{ background: i.color }} />
          {i.name}
        </li>
      ))}
    </ul>
  );
}

interface TipItem {
  name?: unknown;
  value?: unknown;
  color?: string;
}

function TipBox({ title, items, format }: { title: ReactNode; items: readonly TipItem[]; format(n: number): string }) {
  return (
    <div className="rounded-md bg-neutral-950 px-3 py-2 text-xs shadow-lg ring-1 ring-neutral-700">
      <div className="mb-1 text-neutral-400">{title}</div>
      {items.map((i) => (
        <div key={String(i.name)} className="flex items-center gap-2 text-neutral-100">
          <span className="size-2 rounded-full" style={{ background: i.color }} />
          <span className="text-neutral-400">{String(i.name)}</span>
          <span className="ml-auto pl-4 tabular-nums">{format(Number(i.value))}</span>
        </div>
      ))}
    </div>
  );
}

/** A line chart over days: 2px lines, a crosshair tooltip, and a name label at the end of each line when there are several. */
export function DayLines<T extends { date: string }>({ data, series, format, height = 240 }: {
  data: T[];
  series: Series<T>[];
  format(n: number): string;
  height?: number;
}) {
  const labelled = series.length > 1;
  const nudge = labelled ? labelNudges(data, series, height) : [];
  return (
    <div className="space-y-3">
      {labelled && <Legend items={series} />}
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: labelled ? 96 : 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: MUTED, fontSize: 12 }} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
          <YAxis tickFormatter={(n: number) => compact.format(n)} tick={{ fill: MUTED, fontSize: 12 }} tickLine={false} axisLine={false} width={48} />
          <Tooltip
            cursor={{ stroke: "#525252" }}
            isAnimationActive={false}
            content={(p) => (p.active && p.payload?.length ? <TipBox title={shortDate(String(p.label))} items={p.payload} format={format} /> : null)}
          />
          {series.map((s, i) => (
            <Line
              key={s.name}
              name={s.name}
              dataKey={s.value}
              stroke={s.color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: SURFACE, strokeWidth: 2 }}
              isAnimationActive={false}
              label={labelled ? (l: { index?: number; x?: number | string; y?: number | string }) =>
                l.index === data.length - 1
                  ? <text x={Number(l.x) + 8} y={Number(l.y)} dy={4 + (nudge[i] ?? 0)} fill={INK} fontSize={12}>{s.name}</text>
                  : <g />
                : undefined}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Vertical offsets that keep the end-of-line labels at least LABEL_GAP px apart.
 * Positions are estimated from the values (the axis rounds its top up a little),
 * which is close enough to stop names printing over each other.
 */
const LABEL_GAP = 16;
function labelNudges<T>(data: T[], series: Series<T>[], height: number): number[] {
  const last = data.at(-1);
  if (!last) return [];
  const max = Math.max(1e-9, ...data.flatMap((d) => series.map((s) => s.value(d))));
  const plot = height - 40;
  const ys = series.map((s) => plot * (1 - s.value(last) / max));
  const placed = [...ys];
  let prev = -Infinity;
  for (const i of ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!)) {
    placed[i] = Math.max(ys[i]!, prev + LABEL_GAP);
    prev = placed[i]!;
  }
  return placed.map((y, i) => y - ys[i]!);
}

export interface Slice {
  name: string;
  value: number;
  color: string;
  /** 0-1 */
  share: number;
  detail?: string;
}

/** A pie with a gap between slices, each labelled with its name and share. */
export function SharePie({ slices, height = 240 }: { slices: Slice[]; height?: number }) {
  const data = slices.map((s) => ({ ...s, fill: s.color }));
  return (
    <div className="space-y-3">
      <Legend items={slices} />
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            outerRadius="72%"
            stroke={SURFACE}
            strokeWidth={2}
            isAnimationActive={false}
            labelLine={false}
            label={(l: { x?: number | string; y?: number | string; textAnchor?: string; index?: number }) => {
              const s = slices[l.index ?? 0]!;
              return (
                <text x={l.x} y={l.y} textAnchor={l.textAnchor as "start" | "end" | "middle"} dominantBaseline="central" fill={INK} fontSize={12}>
                  {s.name} {percent.format(s.share)}
                </text>
              );
            }}
          />
          <Tooltip
            isAnimationActive={false}
            content={(p) => {
              const s = slices.find((x) => x.name === p.payload?.[0]?.name);
              return p.active && s ? (
                <TipBox title={`${s.name} · ${percent.format(s.share)}`} items={[{ name: s.detail ?? s.name, value: s.value, color: s.color }]} format={formatUsd} />
              ) : null;
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
