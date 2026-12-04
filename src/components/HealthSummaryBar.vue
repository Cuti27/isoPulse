<script setup lang="ts">
import { computed, ref } from 'vue';
import { Toolbar, ToolbarButton, ToolbarSeparator } from '@ui-sdk/vue/toolbar';
import type { Locale } from '../core/i18n';
import { viewerAppCopy } from '../core/i18n/app';
import type { TelemetrySnapshot, TopologyNode } from '../core/telemetry/types';

const props = defineProps<{
  visibleNodes: readonly TopologyNode[];
  snapshot: TelemetrySnapshot;
  locale: Locale;
}>();

const emit = defineEmits<{
  'focus-node': [nodeId: string];
}>();

type FocusCategory = 'degraded' | 'down' | 'tls';

const copy = computed(() => viewerAppCopy[props.locale].healthBar);

const nodeStatus = (nodeId: string) => props.snapshot.nodes[nodeId]?.status?.value;

const healthyIds = computed<readonly string[]>(() =>
  props.visibleNodes.filter((node) => nodeStatus(node.id) === 'healthy').map((node) => node.id),
);

const degradedIds = computed<readonly string[]>(() =>
  props.visibleNodes.filter((node) => nodeStatus(node.id) === 'degraded').map((node) => node.id),
);

const downIds = computed<readonly string[]>(() =>
  props.visibleNodes.filter((node) => nodeStatus(node.id) === 'down').map((node) => node.id),
);

function hasExpiringTls(nodeId: string): boolean {
  const value = props.snapshot.nodes[nodeId]?.metadata.tlsDaysLeft?.value;
  return typeof value === 'number' && Number.isFinite(value) && value < 14;
}

const tlsExpiringIds = computed<readonly string[]>(() =>
  props.visibleNodes.filter((node) => hasExpiringTls(node.id)).map((node) => node.id),
);

// One rotating cursor per category so repeated clicks walk every affected node.
const focusCursor = ref<Record<FocusCategory, number>>({ degraded: 0, down: 0, tls: 0 });

function cycleFocus(category: FocusCategory, ids: readonly string[]): void {
  if (ids.length === 0) return;

  const index = focusCursor.value[category] % ids.length;
  const nodeId = ids[index];
  if (nodeId === undefined) return;

  focusCursor.value = { ...focusCursor.value, [category]: (index + 1) % ids.length };
  emit('focus-node', nodeId);
}
</script>

<template>
  <Toolbar
    class="flex h-8 items-center gap-1 rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-panel-translucent)] px-1.5 font-mono-tech text-[10px] uppercase tracking-[0.08em] backdrop-blur-sm"
    :aria-label="copy.ariaLabel"
  >
    <span class="flex items-center gap-1.5 px-1 text-[var(--status-healthy)]">
      <span
        class="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-healthy)]"
        aria-hidden="true"
      />
      <span class="tabular-nums">{{ healthyIds.length }}</span>
      <span class="text-[var(--text-secondary)]">{{ copy.healthy }}</span>
    </span>

    <ToolbarSeparator
      v-if="degradedIds.length > 0 || downIds.length > 0 || tlsExpiringIds.length > 0"
      class="h-4 w-px shrink-0 bg-[var(--border-subtle)]"
    />

    <ToolbarButton
      v-if="degradedIds.length > 0"
      class="flex h-6 items-center gap-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-transparent px-1.5 text-[var(--status-degraded)] transition-colors duration-120 ease-out hover:border-[var(--status-degraded)] hover:bg-[var(--bg-elevated)]"
      :title="copy.focusIssueTitle"
      :aria-label="`${copy.focusIssueTitle}: ${degradedIds.length} ${copy.degraded}`"
      @click="cycleFocus('degraded', degradedIds)"
    >
      <span
        class="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-degraded)]"
        aria-hidden="true"
      />
      <span class="tabular-nums">{{ degradedIds.length }}</span>
      <span>{{ copy.degraded }}</span>
    </ToolbarButton>

    <ToolbarButton
      v-if="downIds.length > 0"
      class="flex h-6 items-center gap-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-transparent px-1.5 text-[var(--status-down)] transition-colors duration-120 ease-out hover:border-[var(--status-down)] hover:bg-[var(--bg-elevated)]"
      :title="copy.focusIssueTitle"
      :aria-label="`${copy.focusIssueTitle}: ${downIds.length} ${copy.down}`"
      @click="cycleFocus('down', downIds)"
    >
      <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-down)]" aria-hidden="true" />
      <span class="tabular-nums">{{ downIds.length }}</span>
      <span>{{ copy.down }}</span>
    </ToolbarButton>

    <ToolbarButton
      v-if="tlsExpiringIds.length > 0"
      class="flex h-6 items-center gap-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-transparent px-1.5 text-[var(--status-degraded)] transition-colors duration-120 ease-out hover:border-[var(--status-degraded)] hover:bg-[var(--bg-elevated)]"
      :title="copy.focusIssueTitle"
      :aria-label="`${copy.focusIssueTitle}: ${tlsExpiringIds.length} ${copy.tlsExpiring}`"
      @click="cycleFocus('tls', tlsExpiringIds)"
    >
      <span
        class="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-degraded)]"
        aria-hidden="true"
      />
      <span class="tabular-nums">{{ tlsExpiringIds.length }}</span>
      <span>{{ copy.tlsExpiring }}</span>
    </ToolbarButton>
  </Toolbar>
</template>
