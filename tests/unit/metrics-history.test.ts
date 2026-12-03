import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_POINTS_PER_NODE,
  getNodeHistory,
  getSimulatedNodeHistory,
  recordMetricsHistory,
  resetMetricsHistoryForTests,
} from '../../src/core/telemetry/server/history';
import type { NodeMetricUpdate } from '../../src/core/telemetry/types';

function update(
  nodeId: string,
  timestamp: number,
  metrics: Partial<Pick<NodeMetricUpdate, 'cpu' | 'latencyMs' | 'rps' | 'status'>> = {},
): NodeMetricUpdate {
  return {
    nodeId,
    sourceId: 'test-source',
    timestamp,
    ...metrics,
  };
}

describe('metrics history ring buffer', () => {
  beforeEach(() => {
    resetMetricsHistoryForTests();
  });

  it('records points and returns a copy within the window', () => {
    const now = Date.now();
    recordMetricsHistory([update('node-a', now - 100_000, { cpu: 11, rps: 40 })], now - 100_000);
    recordMetricsHistory([update('node-a', now - 5_000, { cpu: 22, latencyMs: 3.5 })], now - 5_000);

    const points = getNodeHistory('node-a');
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ cpu: 11, rps: 40 });
    expect(points[1]).toMatchObject({ cpu: 22, latencyMs: 3.5 });

    points.push({ ts: 0 });
    points[0].cpu = 999;
    expect(getNodeHistory('node-a')).toHaveLength(2);
    expect(getNodeHistory('node-a')[0].cpu).toBe(11);
  });

  it('dedupes samples inside 15s but always records status transitions', () => {
    const now = Date.now();
    recordMetricsHistory([update('node-b', now, { cpu: 10, status: 'healthy' })], now);
    recordMetricsHistory([update('node-b', now + 5_000, { cpu: 20 })], now + 5_000);
    recordMetricsHistory(
      [update('node-b', now + 6_000, { cpu: 30, status: 'degraded' })],
      now + 6_000,
    );
    recordMetricsHistory([update('node-b', now + 12_000, { cpu: 40 })], now + 12_000);
    recordMetricsHistory([update('node-b', now + 21_000, { cpu: 50 })], now + 21_000);

    const points = getNodeHistory('node-b');
    expect(points.map((point) => point.ts)).toEqual([now, now + 6_000, now + 21_000]);
    expect(points[1].status).toBe('degraded');
    expect(points[2].cpu).toBe(50);
  });

  it('caps each node at the configured number of points', () => {
    const start = Date.now() - 50 * 60_000;
    const total = MAX_POINTS_PER_NODE + 10;
    for (let index = 0; index < total; index += 1) {
      const timestamp = start + index * 20_000;
      recordMetricsHistory([update('node-c', timestamp, { cpu: index })], timestamp);
    }

    const points = getNodeHistory('node-c');
    expect(points).toHaveLength(MAX_POINTS_PER_NODE);
    expect(points[0].cpu).toBe(total - MAX_POINTS_PER_NODE);
    expect(points[points.length - 1].cpu).toBe(total - 1);
  });

  it('filters by windowMs', () => {
    const now = Date.now();
    recordMetricsHistory([update('node-d', now - 100_000, { cpu: 5 })], now - 100_000);
    recordMetricsHistory([update('node-d', now - 5_000, { cpu: 6 })], now - 5_000);

    const recent = getNodeHistory('node-d', 60_000);
    expect(recent).toHaveLength(1);
    expect(recent[0].cpu).toBe(6);
    expect(getNodeHistory('node-d', 600_000)).toHaveLength(2);
    expect(getNodeHistory('node-missing')).toEqual([]);
  });

  it('generates 24 deterministic healthy synthetic points', () => {
    const now = 1_776_000_000_000;
    const first = getSimulatedNodeHistory('node-e', now);
    const second = getSimulatedNodeHistory('node-e', now);

    expect(first).toHaveLength(24);
    expect(second).toEqual(first);

    for (const point of first) {
      expect(point.status).toBe('healthy');
      expect(typeof point.cpu).toBe('number');
      expect(typeof point.latencyMs).toBe('number');
      expect(typeof point.rps).toBe('number');
    }

    const timestamps = first.map((point) => point.ts);
    expect(timestamps).toEqual([...timestamps].toSorted((a, b) => a - b));
    expect(timestamps.at(-1)).toBe(now);
    expect(timestamps[0]).toBeGreaterThanOrEqual(now - 3_600_000);

    const other = getSimulatedNodeHistory('node-f', now);
    expect(other).not.toEqual(first);
  });

  it('resets cleanly', () => {
    const now = Date.now();
    recordMetricsHistory([update('node-g', now, { cpu: 42 })], now);
    expect(getNodeHistory('node-g')).toHaveLength(1);

    resetMetricsHistoryForTests();
    expect(getNodeHistory('node-g')).toEqual([]);
  });
});
