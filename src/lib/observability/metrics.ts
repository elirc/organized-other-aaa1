/*
 * What this file does:
 * Stores lightweight in-memory counters and timing summaries for local ops visibility.
 * What calls it:
 * `withAuth`, `src/worker.ts`, and the ops metrics route.
 * What it calls:
 * No external service; this is intentionally process-local.
 * Junior gotcha:
 * In-memory metrics are useful for learning, but they reset on deploy/restart and are not a replacement for Prometheus.
 */

type Labels = Record<string, string | number | boolean | undefined>;

type CounterEntry = {
  name: string;
  labels: Labels;
  value: number;
};

type TimingEntry = {
  name: string;
  labels: Labels;
  count: number;
  totalMs: number;
  maxMs: number;
  averageMs: number;
};

const counters = new Map<string, CounterEntry>();
const timings = new Map<string, Omit<TimingEntry, "averageMs">>();

export function incrementCounter(name: string, labels: Labels = {}, amount = 1) {
  const key = metricKey(name, labels);
  const current = counters.get(key) ?? { name, labels, value: 0 };
  current.value += amount;
  counters.set(key, current);
}

export function recordDuration(name: string, durationMs: number, labels: Labels = {}) {
  const key = metricKey(name, labels);
  const current = timings.get(key) ?? { name, labels, count: 0, totalMs: 0, maxMs: 0 };
  current.count += 1;
  current.totalMs += durationMs;
  current.maxMs = Math.max(current.maxMs, durationMs);
  timings.set(key, current);
}

export function snapshotMetrics() {
  return {
    counters: [...counters.values()].sort((left, right) => left.name.localeCompare(right.name)),
    timings: [...timings.values()]
      .map((entry) => ({
        ...entry,
        averageMs: Number((entry.totalMs / Math.max(entry.count, 1)).toFixed(2))
      }))
      .sort((left, right) => left.name.localeCompare(right.name))
  };
}

export function resetMetrics() {
  counters.clear();
  timings.clear();
}

function metricKey(name: string, labels: Labels) {
  const normalized = Object.keys(labels)
    .sort()
    .map((key) => `${key}:${String(labels[key])}`)
    .join("|");

  return `${name}|${normalized}`;
}

// ⚠️ SENIOR NOTE: Metric labels are intentionally kept low-cardinality here. Putting entity IDs into labels would
// explode metric storage in a real system.
