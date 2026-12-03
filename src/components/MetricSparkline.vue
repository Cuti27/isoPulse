<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    label: string;
    unit?: string;
    values: readonly number[];
    color?: string;
    decimals?: number;
  }>(),
  {
    unit: '',
    color: 'var(--brand-primary)',
    decimals: 1,
  },
);

const PLOT_WIDTH = 180;
const PAD_X = 1.5;
const PAD_TOP = 3.5;
const PAD_BOTTOM = 30.5;

interface ChartPoint {
  x: number;
  y: number;
}

const samples = computed<number[]>(() => props.values.filter((value) => Number.isFinite(value)));

const bounds = computed<{ min: number; max: number }>(() => {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of samples.value) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (samples.value.length === 0) return { min: 0, max: 0 };
  return { min, max };
});

const chartPoints = computed<ChartPoint[]>(() => {
  const values = samples.value;
  if (values.length === 0) return [];

  const { min, max } = bounds.value;
  const span = max - min;
  const usableWidth = PLOT_WIDTH - PAD_X * 2;
  const usableHeight = PAD_BOTTOM - PAD_TOP;

  return values.map((value, index) => {
    // A flat series has no span; centering it keeps the line visible instead of
    // collapsing it onto the baseline.
    const normalized = span === 0 ? 0.5 : (value - min) / span;
    return {
      x: values.length === 1 ? PLOT_WIDTH / 2 : PAD_X + (index / (values.length - 1)) * usableWidth,
      y: PAD_TOP + (1 - normalized) * usableHeight,
    };
  });
});

function formatCoordinate(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const polylinePoints = computed<string>(() => {
  if (chartPoints.value.length < 2) return '';
  return chartPoints.value
    .map((point) => `${formatCoordinate(point.x)},${formatCoordinate(point.y)}`)
    .join(' ');
});

const lastPoint = computed<ChartPoint | null>(() => chartPoints.value.at(-1) ?? null);

const precision = computed(() => Math.max(0, Math.min(6, Math.trunc(props.decimals))));

function formatNumber(value: number): string {
  return value.toFixed(precision.value);
}

const latestLabel = computed<string>(() => {
  const latest = samples.value.at(-1);
  return latest === undefined ? '--' : formatNumber(latest);
});

const minLabel = computed<string>(() =>
  samples.value.length === 0 ? '--' : formatNumber(bounds.value.min),
);

const maxLabel = computed<string>(() =>
  samples.value.length === 0 ? '--' : formatNumber(bounds.value.max),
);

const ariaLabel = computed<string>(() => {
  if (samples.value.length === 0) return `${props.label}: no samples`;
  const unitSuffix = props.unit.length > 0 ? ` ${props.unit}` : '';
  return `${props.label}: latest ${latestLabel.value}${unitSuffix}, min ${minLabel.value}, max ${maxLabel.value}`;
});
</script>

<template>
  <div
    class="rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 font-mono-tech tabular-nums"
  >
    <div class="flex items-baseline justify-between gap-2">
      <span
        class="min-w-0 truncate text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]"
      >
        {{ label }}
      </span>
      <span class="flex shrink-0 items-baseline gap-1.5">
        <span class="text-[11px] font-medium leading-none text-[var(--text-primary)]">
          {{ latestLabel
          }}<span
            v-if="unit.length > 0"
            class="ml-0.5 text-[9px] font-normal text-[var(--text-muted)]"
            >{{ unit }}</span
          >
        </span>
        <span class="text-[9px] leading-none text-[var(--text-muted)]">
          {{ minLabel }} / {{ maxLabel }}
        </span>
      </span>
    </div>

    <svg
      viewBox="0 0 180 34"
      preserveAspectRatio="none"
      class="mt-1 h-8 w-full"
      role="img"
      :aria-label="ariaLabel"
    >
      <line
        :x1="0"
        :y1="PAD_BOTTOM"
        :x2="PLOT_WIDTH"
        :y2="PAD_BOTTOM"
        stroke="var(--border-subtle)"
        stroke-width="1"
        stroke-dasharray="2 3"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        v-if="polylinePoints.length > 0"
        :points="polylinePoints"
        fill="none"
        :stroke="color"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        vector-effect="non-scaling-stroke"
      />
      <circle
        v-if="lastPoint !== null"
        :cx="lastPoint.x"
        :cy="lastPoint.y"
        r="2"
        :fill="color"
        stroke="var(--bg-canvas)"
        stroke-width="1"
      />
    </svg>
  </div>
</template>
