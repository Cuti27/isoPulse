<script setup lang="ts">
import { Button } from '@ui-sdk/vue/button';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/vue/segmented-control';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { IsometricEngine } from '../core/engine';
import type { Locale } from '../core/i18n';
import type {
  NodeStatus,
  SourcedMetric,
  TelemetryReadView,
  TopologySchema,
  UnifiedEdgeState,
  UnifiedNodeState,
} from '../core/telemetry/types';
import { resolveTheme, subscribeTheme } from '../core/theme';

const props = defineProps<{
  locale: Locale;
  fullViewerHref: string;
}>();

type CardTwoFilterId = 'all' | 'ecommerce' | 'backoffice';

interface NodeReading {
  status: NodeStatus;
  cpu: number;
  latencyMs: number;
}

interface EdgeReading {
  rps: number;
  errorRate: number;
}

interface ViewerCardCopy {
  kicker: string;
  title: string;
  caption: string;
  viewerAria: string;
}

interface ShowcaseCopy {
  cardOne: ViewerCardCopy;
  cardTwo: ViewerCardCopy;
  simulate: string;
  fitView: string;
  openFull: string;
  selectHint: string;
  engineStandby: string;
  degradedBadge: string;
  filters: Record<CardTwoFilterId, string>;
  status: Record<NodeStatus, string>;
}

const SHOWCASE_COPY: Record<Locale, ShowcaseCopy> = {
  en: {
    cardOne: {
      kicker: 'VIEW 01 // TRAFFIC',
      title: 'LIVE TRAFFIC & 5XX',
      caption: 'Toggle a 5xx burst to degrade api-2 and turn two critical links red in real time.',
      viewerAria: 'Live 3D traffic topology preview with a 5xx incident simulator',
    },
    cardTwo: {
      kicker: 'VIEW 02 // SLICING',
      title: 'PROJECT SLICING',
      caption:
        'Switch projects and watch zones shrink around the shared data services without reloading.',
      viewerAria: 'Interactive 3D project slicing preview with shared data services',
    },
    simulate: 'SIMULATE 5XX',
    fitView: 'FIT VIEW',
    openFull: 'OPEN FULL 3D ->',
    selectHint: 'CLICK A NODE FOR A LIVE READOUT',
    engineStandby: '3D ENGINE STANDBY',
    degradedBadge: '1 DEGRADED',
    filters: {
      all: 'ALL',
      ecommerce: 'E-COMMERCE',
      backoffice: 'BACKOFFICE',
    },
    status: {
      healthy: 'HEALTHY',
      degraded: 'DEGRADED',
      down: 'DOWN',
    },
  },
  es: {
    cardOne: {
      kicker: 'VISTA 01 // TRÁFICO',
      title: 'TRÁFICO EN VIVO Y 5XX',
      caption:
        'Activa una ráfaga 5xx para degradar api-2 y teñir de rojo dos enlaces críticos en tiempo real.',
      viewerAria: 'Vista previa 3D de tráfico en vivo con simulador de incidencias 5xx',
    },
    cardTwo: {
      kicker: 'VISTA 02 // SEGMENTACIÓN',
      title: 'SEGMENTACIÓN POR PROYECTO',
      caption:
        'Cambia de proyecto y observa cómo las zonas se ajustan a los servicios de datos compartidos sin recargar.',
      viewerAria: 'Vista previa 3D interactiva de segmentación por proyecto con datos compartidos',
    },
    simulate: 'SIMULAR 5XX',
    fitView: 'AJUSTAR VISTA',
    openFull: 'ABRIR 3D COMPLETO ->',
    selectHint: 'PULSA UN NODO PARA VER SU LECTURA',
    engineStandby: 'MOTOR 3D EN ESPERA',
    degradedBadge: '1 DEGRADADO',
    filters: {
      all: 'TODOS',
      ecommerce: 'E-COMMERCE',
      backoffice: 'BACKOFFICE',
    },
    status: {
      healthy: 'SANO',
      degraded: 'DEGRADADO',
      down: 'CAÍDO',
    },
  },
};

const text = computed<ShowcaseCopy>(() => SHOWCASE_COPY[props.locale]);

const incidentActive = ref(false);
const activeFilter = ref<CardTwoFilterId>('all');
const selectedNodeId = ref<string | null>(null);
const engineReadyOne = ref(false);
const engineReadyTwo = ref(false);

const hostOneRef = ref<HTMLElement | null>(null);
const hostTwoRef = ref<HTMLElement | null>(null);

const CARD_ONE_TOPOLOGY: TopologySchema = {
  groups: [
    {
      id: 'demo-edge',
      label: 'EDGE & LB',
      color: '#38BDF8',
      bounds: [-6, -3, 5, 6],
    },
    {
      id: 'demo-core',
      label: 'APP & DATA',
      color: '#34D399',
      bounds: [1, -4, 7, 8],
    },
  ],
  nodes: [
    { id: 'cdn-1', type: 'cdn', label: 'CDN-EDGE', groupId: 'demo-edge', position: [-4.5, -1] },
    { id: 'lb-1', type: 'lb', label: 'LB-CORE', groupId: 'demo-edge', position: [-2.5, 1] },
    { id: 'api-1', type: 'server', label: 'API-01', groupId: 'demo-core', position: [2.5, -2] },
    { id: 'api-2', type: 'server', label: 'API-02', groupId: 'demo-core', position: [2.5, 2] },
    { id: 'db-1', type: 'db', label: 'POSTGRES', groupId: 'demo-core', position: [6, -1.5] },
    { id: 'cache-1', type: 'cache', label: 'REDIS', groupId: 'demo-core', position: [6, 1.5] },
  ],
  edges: [
    { id: 'edge-cdn-lb', from: 'cdn-1', to: 'lb-1' },
    { id: 'edge-lb-api1', from: 'lb-1', to: 'api-1' },
    { id: 'edge-lb-api2', from: 'lb-1', to: 'api-2' },
    { id: 'edge-api1-db', from: 'api-1', to: 'db-1' },
    { id: 'edge-api2-db', from: 'api-2', to: 'db-1' },
    { id: 'edge-api2-cache', from: 'api-2', to: 'cache-1' },
  ],
};

const CARD_TWO_TOPOLOGY: TopologySchema = {
  groups: [
    {
      id: 'slice-ingress',
      label: 'INGRESS',
      color: '#38BDF8',
      bounds: [-7, -3, 4, 6],
    },
    {
      id: 'slice-apps',
      label: 'APPLICATIONS',
      color: '#A78BFA',
      bounds: [-1, -4, 5, 8],
    },
    {
      id: 'slice-data',
      label: 'SHARED DATA',
      color: '#34D399',
      bounds: [5.5, -3.5, 4, 7],
    },
  ],
  nodes: [
    { id: 's-edge', type: 'cdn', label: 'EDGE', groupId: 'slice-ingress', position: [-5, 0] },
    {
      id: 's-shop',
      type: 'frontend',
      label: 'STOREFRONT',
      groupId: 'slice-apps',
      position: [0.5, -2.5],
    },
    {
      id: 's-shop-api',
      type: 'server',
      label: 'CHECKOUT-API',
      groupId: 'slice-apps',
      position: [2.5, -1.5],
    },
    {
      id: 's-erp',
      type: 'frontend',
      label: 'BACKOFFICE',
      groupId: 'slice-apps',
      position: [0.5, 2],
    },
    {
      id: 's-erp-api',
      type: 'server',
      label: 'ERP-API',
      groupId: 'slice-apps',
      position: [2.5, 2.5],
    },
    {
      id: 's-pg',
      type: 'db',
      label: 'POSTGRES-SHARED',
      groupId: 'slice-data',
      position: [7.5, 0],
    },
    {
      id: 's-blob',
      type: 'storage',
      label: 'MEDIA-BLOB',
      groupId: 'slice-data',
      position: [7.5, -2.5],
    },
  ],
  edges: [
    { id: 'edge-edge-shop', from: 's-edge', to: 's-shop' },
    { id: 'edge-shop-api', from: 's-shop', to: 's-shop-api' },
    { id: 'edge-shop-api-pg', from: 's-shop-api', to: 's-pg' },
    { id: 'edge-shop-api-blob', from: 's-shop-api', to: 's-blob' },
    { id: 'edge-edge-erp', from: 's-edge', to: 's-erp' },
    { id: 'edge-erp-api', from: 's-erp', to: 's-erp-api' },
    { id: 'edge-erp-api-pg', from: 's-erp-api', to: 's-pg' },
  ],
};

const CARD_ONE_NODE_METRICS: Record<string, NodeReading> = {
  'cdn-1': { status: 'healthy', cpu: 18, latencyMs: 12 },
  'lb-1': { status: 'healthy', cpu: 34, latencyMs: 8 },
  'api-1': { status: 'healthy', cpu: 48, latencyMs: 22 },
  'api-2': { status: 'healthy', cpu: 41, latencyMs: 25 },
  'db-1': { status: 'healthy', cpu: 37, latencyMs: 6 },
  'cache-1': { status: 'healthy', cpu: 12, latencyMs: 3 },
};

const CARD_ONE_EDGE_RPS: Record<string, number> = {
  'edge-cdn-lb': 1280,
  'edge-lb-api1': 640,
  'edge-lb-api2': 610,
  'edge-api1-db': 520,
  'edge-api2-db': 470,
  'edge-api2-cache': 380,
};

const INCIDENT_EDGE_IDS = new Set(['edge-lb-api2', 'edge-api2-db']);

const CARD_TWO_NODE_METRICS: Record<string, NodeReading> = {
  's-edge': { status: 'healthy', cpu: 16, latencyMs: 14 },
  's-shop': { status: 'healthy', cpu: 42, latencyMs: 36 },
  's-shop-api': { status: 'healthy', cpu: 58, latencyMs: 48 },
  's-erp': { status: 'healthy', cpu: 31, latencyMs: 41 },
  's-erp-api': { status: 'healthy', cpu: 55, latencyMs: 46 },
  's-pg': { status: 'healthy', cpu: 38, latencyMs: 8 },
  's-blob': { status: 'healthy', cpu: 22, latencyMs: 18 },
};

const CARD_TWO_EDGE_RPS: Record<string, number> = {
  'edge-edge-shop': 720,
  'edge-shop-api': 640,
  'edge-shop-api-pg': 560,
  'edge-shop-api-blob': 280,
  'edge-edge-erp': 430,
  'edge-erp-api': 390,
  'edge-erp-api-pg': 340,
};

const CARD_ONE_NODE_BY_ID = new Map(CARD_ONE_TOPOLOGY.nodes.map((node) => [node.id, node]));

const FALLBACK_NODE_READING: NodeReading = { status: 'healthy', cpu: 0, latencyMs: 0 };

const STATUS_TONE: Record<NodeStatus, string> = {
  healthy: 'text-[var(--status-healthy)]',
  degraded: 'text-[var(--status-degraded)]',
  down: 'text-[var(--status-down)]',
};

const CARD_TWO_FILTER_NODE_IDS: Record<CardTwoFilterId, readonly string[] | null> = {
  all: null,
  ecommerce: ['s-edge', 's-shop', 's-shop-api', 's-pg', 's-blob'],
  backoffice: ['s-edge', 's-erp', 's-erp-api', 's-pg'],
};

const FILTER_OPTIONS: ReadonlyArray<{ id: CardTwoFilterId }> = [
  { id: 'all' },
  { id: 'ecommerce' },
  { id: 'backoffice' },
];

function readCardOneNode(nodeId: string): NodeReading {
  if (nodeId === 'api-2' && incidentActive.value) {
    return { status: 'degraded', cpu: 94, latencyMs: 512 };
  }
  return CARD_ONE_NODE_METRICS[nodeId] ?? FALLBACK_NODE_READING;
}

function readCardOneEdge(edgeId: string): EdgeReading {
  return {
    rps: CARD_ONE_EDGE_RPS[edgeId] ?? 0,
    errorRate: incidentActive.value && INCIDENT_EDGE_IDS.has(edgeId) ? 0.28 : 0,
  };
}

function readCardTwoNode(nodeId: string): NodeReading {
  return CARD_TWO_NODE_METRICS[nodeId] ?? FALLBACK_NODE_READING;
}

function readCardTwoEdge(edgeId: string): EdgeReading {
  return { rps: CARD_TWO_EDGE_RPS[edgeId] ?? 0, errorRate: 0 };
}

const DEMO_SOURCE_ID = 'landing-showcase';

function simulatedMetric<T>(value: T): SourcedMetric<T> {
  return {
    value,
    sourceId: DEMO_SOURCE_ID,
    origin: 'simulated',
    timestamp: Date.now(),
  };
}

/**
 * Builds an allocation-light synchronous telemetry view over static demo
 * readings. Cached state objects are only mutated when a reading changes, so
 * the engine can poll them every animation frame without network access or
 * Vue reactivity.
 */
function createDemoTelemetry(
  topology: TopologySchema,
  readNode: (nodeId: string) => NodeReading,
  readEdge: (edgeId: string) => EdgeReading,
  isIncidentActive: () => boolean = () => false,
): TelemetryReadView {
  const nodeStates = new Map<string, UnifiedNodeState>();
  const edgeStates = new Map<string, UnifiedEdgeState>();

  for (const node of topology.nodes) {
    const reading = readNode(node.id);
    nodeStates.set(node.id, {
      nodeId: node.id,
      status: simulatedMetric(reading.status),
      cpu: simulatedMetric(reading.cpu),
      latencyMs: simulatedMetric(reading.latencyMs),
      metadata: {},
      lastUpdated: Date.now(),
    });
  }

  for (const edge of topology.edges) {
    const reading = readEdge(edge.id);
    edgeStates.set(edge.id, {
      edgeId: edge.id,
      rps: simulatedMetric(reading.rps),
      errorRate: simulatedMetric(reading.errorRate),
      lastUpdated: Date.now(),
    });
  }

  return {
    getNodeState(nodeId) {
      const state = nodeStates.get(nodeId);
      if (state === undefined) return undefined;

      const reading = readNode(nodeId);
      if (state.status?.value !== reading.status) state.status = simulatedMetric(reading.status);
      if (state.cpu?.value !== reading.cpu) state.cpu = simulatedMetric(reading.cpu);
      if (state.latencyMs?.value !== reading.latencyMs) {
        state.latencyMs = simulatedMetric(reading.latencyMs);
      }
      return state;
    },
    getEdgeState(edgeId) {
      const state = edgeStates.get(edgeId);
      if (state === undefined) return undefined;

      const reading = readEdge(edgeId);
      if (state.rps?.value !== reading.rps) state.rps = simulatedMetric(reading.rps);
      if (state.errorRate?.value !== reading.errorRate) {
        state.errorRate = simulatedMetric(reading.errorRate);
      }
      return state;
    },
    isIncidentActive,
  };
}

const cardOneTelemetry = createDemoTelemetry(
  CARD_ONE_TOPOLOGY,
  readCardOneNode,
  readCardOneEdge,
  () => incidentActive.value,
);

const cardTwoTelemetry = createDemoTelemetry(CARD_TWO_TOPOLOGY, readCardTwoNode, readCardTwoEdge);

interface SelectedNodeReadout {
  label: string;
  statusLabel: string;
  statusTone: string;
  cpu: number;
  latencyMs: number;
}

const selectedNodeReadout = computed<SelectedNodeReadout | null>(() => {
  const nodeId = selectedNodeId.value;
  if (nodeId === null) return null;

  const node = CARD_ONE_NODE_BY_ID.get(nodeId);
  if (node === undefined) return null;

  const reading = readCardOneNode(nodeId);
  return {
    label: node.label,
    statusLabel: text.value.status[reading.status],
    statusTone: STATUS_TONE[reading.status],
    cpu: reading.cpu,
    latencyMs: reading.latencyMs,
  };
});

// Plain handles only: the Three.js engines must never enter Vue reactivity.
let engineOne: IsometricEngine | null = null;
let engineTwo: IsometricEngine | null = null;
let unsubscribeTheme: (() => void) | null = null;
const observers: IntersectionObserver[] = [];

function mountEngineOne(host: HTMLElement): void {
  if (engineOne !== null) return;

  engineOne = new IsometricEngine(
    host,
    CARD_ONE_TOPOLOGY,
    cardOneTelemetry,
    {
      onSelect: (entity) => {
        selectedNodeId.value = entity?.kind === 'node' ? entity.id : null;
      },
    },
    resolveTheme(),
  );
  engineReadyOne.value = true;
}

function mountEngineTwo(host: HTMLElement): void {
  if (engineTwo !== null) return;

  engineTwo = new IsometricEngine(host, CARD_TWO_TOPOLOGY, cardTwoTelemetry, {}, resolveTheme());
  engineTwo.applyFilter(createCardTwoFilter(activeFilter.value));
  engineTwo.fitToView();
  engineReadyTwo.value = true;
}

function createCardTwoFilter(filter: CardTwoFilterId): Set<string> | null {
  const nodeIds = CARD_TWO_FILTER_NODE_IDS[filter];
  return nodeIds === null ? null : new Set(nodeIds);
}

function observeLazyMount(host: HTMLElement, mount: () => void): void {
  if (typeof IntersectionObserver === 'undefined') {
    mount();
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      mount();
    },
    { rootMargin: '250px' },
  );

  observer.observe(host);
  observers.push(observer);
}

function handleFitViewOne(): void {
  engineOne?.fitToView();
}

function handleFitViewTwo(): void {
  engineTwo?.fitToView();
}

function handleToggleIncident(): void {
  incidentActive.value = !incidentActive.value;
}

function handleSelectFilter(filter: CardTwoFilterId): void {
  activeFilter.value = filter;
  engineTwo?.applyFilter(createCardTwoFilter(filter));
  engineTwo?.fitToView();
}

function handleFilterValueChange(value: string | null): void {
  if (value === 'all' || value === 'ecommerce' || value === 'backoffice') {
    handleSelectFilter(value);
  }
}

onMounted(() => {
  unsubscribeTheme = subscribeTheme(({ resolved }) => {
    engineOne?.setTheme(resolved);
    engineTwo?.setTheme(resolved);
  });

  const hostOne = hostOneRef.value;
  if (hostOne !== null) observeLazyMount(hostOne, () => mountEngineOne(hostOne));

  const hostTwo = hostTwoRef.value;
  if (hostTwo !== null) observeLazyMount(hostTwo, () => mountEngineTwo(hostTwo));
});

onBeforeUnmount(() => {
  for (const observer of observers) observer.disconnect();
  observers.length = 0;

  unsubscribeTheme?.();
  unsubscribeTheme = null;

  engineOne?.dispose();
  engineOne = null;
  engineTwo?.dispose();
  engineTwo = null;
});
</script>

<template>
  <div class="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
    <!-- Card 01: live traffic + 5xx incident simulation -->
    <article
      class="flex h-full min-w-0 flex-col overflow-hidden rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-panel)]"
    >
      <header class="border-b border-[var(--border-subtle)] px-4 py-3">
        <div class="flex items-center justify-between gap-2">
          <span
            class="font-mono-tech text-[9px] font-medium uppercase tracking-[0.12em] text-[var(--brand-primary)]"
          >
            {{ text.cardOne.kicker }}
          </span>
          <a
            :href="props.fullViewerHref"
            class="shrink-0 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[var(--text-muted)] transition-colors duration-[120ms] ease-out hover:text-[var(--brand-primary)]"
          >
            {{ text.openFull }}
          </a>
        </div>
        <h3
          class="mt-1.5 font-mono-tech text-[13px] font-medium uppercase tracking-[0.06em] text-[var(--text-primary)]"
        >
          {{ text.cardOne.title }}
        </h3>
        <p class="mt-1 text-[12px] leading-[1.45] text-[var(--text-secondary)]">
          {{ text.cardOne.caption }}
        </p>
      </header>

      <div
        class="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5"
      >
        <Button
          type="button"
          :aria-pressed="incidentActive"
          class="flex h-7 items-center rounded-[2px] border bg-[var(--bg-elevated)] px-2.5 font-mono-tech text-[9px] font-medium uppercase tracking-[0.08em] transition-colors duration-[120ms] ease-out"
          :class="
            incidentActive
              ? 'border-[var(--status-down)] text-[var(--status-down)]'
              : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--status-down)] hover:text-[var(--status-down)]'
          "
          @click="handleToggleIncident"
        >
          {{ text.simulate }}
        </Button>

        <Button
          type="button"
          class="flex h-7 items-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-out hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          @click="handleFitViewOne"
        >
          {{ text.fitView }}
        </Button>

        <span
          v-if="incidentActive"
          class="ml-auto inline-flex h-6 items-center gap-1.5 rounded-[2px] border border-[var(--status-degraded)] px-1.5 font-mono-tech text-[9px] font-medium uppercase tracking-[0.08em] text-[var(--status-degraded)]"
        >
          <span class="h-1.5 w-1.5 bg-[var(--status-degraded)]" aria-hidden="true" />
          {{ text.degradedBadge }}
        </span>
      </div>

      <div class="relative min-h-[280px] flex-1 bg-[var(--bg-canvas)] sm:min-h-[320px]">
        <div
          ref="hostOneRef"
          class="absolute inset-0"
          role="img"
          :aria-label="text.cardOne.viewerAria"
        />

        <div
          v-if="!engineReadyOne"
          class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-canvas)]"
        >
          <span
            class="font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
          >
            {{ text.engineStandby }}
          </span>
        </div>

        <div
          class="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-7 items-center overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-panel-translucent)] px-2.5 font-mono-tech text-[9px] uppercase tracking-[0.06em] tabular-nums"
          aria-live="polite"
        >
          <span
            v-if="selectedNodeReadout !== null"
            class="truncate whitespace-nowrap text-[var(--text-secondary)]"
          >
            <span class="text-[var(--text-primary)]">{{ selectedNodeReadout.label }}</span>
            <span class="text-[var(--text-muted)]" aria-hidden="true"> · </span>
            <span :class="selectedNodeReadout.statusTone">
              {{ selectedNodeReadout.statusLabel }}
            </span>
            <span class="text-[var(--text-muted)]" aria-hidden="true"> · </span>
            <span>CPU {{ selectedNodeReadout.cpu }}%</span>
            <span class="text-[var(--text-muted)]" aria-hidden="true"> · </span>
            <span>LATENCY {{ selectedNodeReadout.latencyMs }} ms</span>
          </span>
          <span v-else class="truncate text-[var(--text-muted)]">{{ text.selectHint }}</span>
        </div>
      </div>
    </article>

    <!-- Card 02: project slicing + dynamic zone shrinking -->
    <article
      class="flex h-full min-w-0 flex-col overflow-hidden rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-panel)]"
    >
      <header class="border-b border-[var(--border-subtle)] px-4 py-3">
        <div class="flex items-center justify-between gap-2">
          <span
            class="font-mono-tech text-[9px] font-medium uppercase tracking-[0.12em] text-[var(--brand-primary)]"
          >
            {{ text.cardTwo.kicker }}
          </span>
          <a
            :href="props.fullViewerHref"
            class="shrink-0 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[var(--text-muted)] transition-colors duration-[120ms] ease-out hover:text-[var(--brand-primary)]"
          >
            {{ text.openFull }}
          </a>
        </div>
        <h3
          class="mt-1.5 font-mono-tech text-[13px] font-medium uppercase tracking-[0.06em] text-[var(--text-primary)]"
        >
          {{ text.cardTwo.title }}
        </h3>
        <p class="mt-1 text-[12px] leading-[1.45] text-[var(--text-secondary)]">
          {{ text.cardTwo.caption }}
        </p>
      </header>

      <div
        class="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5"
      >
        <SegmentedControl
          :value="activeFilter"
          class="flex flex-wrap items-center gap-1.5"
          @update:value="handleFilterValueChange"
        >
          <SegmentedControlItem
            v-for="filter in FILTER_OPTIONS"
            :key="filter.id"
            :value="filter.id"
            class="flex h-7 items-center rounded-[2px] border border-[var(--border-subtle)] px-2 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-out hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] data-checked:border-[var(--brand-primary)] data-checked:bg-[var(--brand-primary)] data-checked:font-medium data-checked:text-[var(--bg-canvas)]"
          >
            {{ text.filters[filter.id] }}
          </SegmentedControlItem>
        </SegmentedControl>

        <Button
          type="button"
          class="ml-auto flex h-7 items-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-out hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          @click="handleFitViewTwo"
        >
          {{ text.fitView }}
        </Button>
      </div>

      <div class="relative min-h-[280px] flex-1 bg-[var(--bg-canvas)] sm:min-h-[320px]">
        <div
          ref="hostTwoRef"
          class="absolute inset-0"
          role="img"
          :aria-label="text.cardTwo.viewerAria"
        />

        <div
          v-if="!engineReadyTwo"
          class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-canvas)]"
        >
          <span
            class="font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
          >
            {{ text.engineStandby }}
          </span>
        </div>
      </div>
    </article>
  </div>
</template>
