import type { NodeMetricUpdate, NodeStatus } from '../types';

export interface NodeHistoryPoint {
  ts: number;
  cpu?: number;
  latencyMs?: number;
  rps?: number;
  status?: NodeStatus;
}

/** 120 samples at ~30s intervals covers one hour per node. */
export const MAX_POINTS_PER_NODE = 120;
export const MAX_TRACKED_NODES = 500;
export const MIN_SAMPLE_INTERVAL_MS = 15_000;

const DEFAULT_WINDOW_MS = 3_600_000;
const SIMULATED_POINT_COUNT = 24;
const SIMULATED_WINDOW_MS = 3_600_000;

interface NodeHistoryEntry {
  lastUpdatedAt: number;
  points: NodeHistoryPoint[];
}

const historyByNode = new Map<string, NodeHistoryEntry>();

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** FNV-1a hash so a node id always seeds the same synthetic series. */
function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function evictOldestNode(): void {
  let oldestId: string | null = null;
  let oldestAt = Number.POSITIVE_INFINITY;

  for (const [nodeId, entry] of historyByNode) {
    if (entry.lastUpdatedAt < oldestAt) {
      oldestAt = entry.lastUpdatedAt;
      oldestId = nodeId;
    }
  }

  if (oldestId !== null) historyByNode.delete(oldestId);
}

function buildPoint(update: NodeMetricUpdate, ts: number): NodeHistoryPoint {
  const point: NodeHistoryPoint = { ts };
  if (typeof update.cpu === 'number' && Number.isFinite(update.cpu)) point.cpu = update.cpu;
  if (typeof update.latencyMs === 'number' && Number.isFinite(update.latencyMs)) {
    point.latencyMs = update.latencyMs;
  }
  if (typeof update.rps === 'number' && Number.isFinite(update.rps)) point.rps = update.rps;
  if (update.status !== undefined) point.status = update.status;
  return point;
}

function isEmptyPoint(point: NodeHistoryPoint): boolean {
  return (
    point.cpu === undefined &&
    point.latencyMs === undefined &&
    point.rps === undefined &&
    point.status === undefined
  );
}

/**
 * Appends one sample per node, throttled to one sample every 15s except for
 * status transitions, which are always recorded so outages stay visible.
 */
export function recordMetricsHistory(
  updates: readonly NodeMetricUpdate[],
  nowMs: number = Date.now(),
): void {
  for (const update of updates) {
    const nodeId = update.nodeId.trim();
    if (nodeId.length === 0) continue;

    let entry = historyByNode.get(nodeId);
    if (!entry) {
      if (historyByNode.size >= MAX_TRACKED_NODES) evictOldestNode();
      entry = { lastUpdatedAt: nowMs, points: [] };
      historyByNode.set(nodeId, entry);
    }

    entry.lastUpdatedAt = nowMs;

    const lastPoint = entry.points.at(-1);
    const statusChanged = update.status !== undefined && update.status !== lastPoint?.status;
    if (lastPoint && nowMs - lastPoint.ts < MIN_SAMPLE_INTERVAL_MS && !statusChanged) continue;

    const point = buildPoint(update, nowMs);
    if (isEmptyPoint(point)) continue;

    entry.points.push(point);
    if (entry.points.length > MAX_POINTS_PER_NODE) {
      entry.points.splice(0, entry.points.length - MAX_POINTS_PER_NODE);
    }
  }
}

/** Returns a copy of the samples inside the window so callers cannot mutate us. */
export function getNodeHistory(
  nodeId: string,
  windowMs: number = DEFAULT_WINDOW_MS,
): NodeHistoryPoint[] {
  const entry = historyByNode.get(nodeId);
  if (!entry) return [];

  const cutoff = Date.now() - windowMs;
  return entry.points.filter((point) => point.ts >= cutoff).map(clonePoint);
}

function clonePoint(point: NodeHistoryPoint): NodeHistoryPoint {
  return { ...point };
}

/**
 * Deterministic synthetic history for the public demo. It never reads the real
 * buffer, so anonymous visitors only ever see clean, seeded sparklines.
 */
export function getSimulatedNodeHistory(
  nodeId: string,
  nowMs: number = Date.now(),
): NodeHistoryPoint[] {
  const random = createSeededRandom(hashString(nodeId) || 1);
  const cpuBase = 28 + random() * 34;
  const cpuAmplitude = 6 + random() * 10;
  const cpuPhase = random() * Math.PI * 2;
  const latencyBase = 2.4 + random() * 9;
  const latencyPhase = random() * Math.PI * 2;
  const rpsBase = 40 + random() * 380;
  const rpsPhase = random() * Math.PI * 2;
  const spacing = Math.floor(SIMULATED_WINDOW_MS / (SIMULATED_POINT_COUNT - 1));

  const points: NodeHistoryPoint[] = [];
  for (let index = 0; index < SIMULATED_POINT_COUNT; index += 1) {
    const progress = index / SIMULATED_POINT_COUNT;
    const wave = Math.sin(progress * Math.PI * 2 + cpuPhase);
    const slowWave = Math.sin(progress * Math.PI + cpuPhase * 0.5);

    const cpu = clamp(cpuBase + wave * cpuAmplitude + slowWave * 4, 4, 96);
    const latencyMs = clamp(
      latencyBase + Math.sin(progress * Math.PI * 2 + latencyPhase) * 1.8 + slowWave * 0.6,
      0.4,
      60,
    );
    const rps = clamp(
      rpsBase * (1 + 0.22 * Math.sin(progress * Math.PI * 2 + rpsPhase) + 0.08 * slowWave),
      1,
      5_000,
    );

    points.push({
      ts: nowMs - (SIMULATED_POINT_COUNT - 1 - index) * spacing,
      cpu: round(cpu, 1),
      latencyMs: round(latencyMs, 1),
      rps: Math.round(rps),
      status: 'healthy',
    });
  }

  return points;
}

export function resetMetricsHistoryForTests(): void {
  historyByNode.clear();
}
