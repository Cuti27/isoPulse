<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CmsCategory, CmsDocPage, CmsProject, CmsState } from '../../core/cms/types';
import { getClientLocaleFromLocation } from '../../core/i18n';
import { cmsAppCopy } from '../../core/i18n/app';
import type {
  NodeGlancesBinding,
  NodePortainerBinding,
  NodeProbeBinding,
  NodeTelemetryBinding,
  TopologyNode,
  TopologySchema,
} from '../../core/telemetry/types';
import AppNavbar from '../AppNavbar.vue';
import AccessManager from './AccessManager.vue';
import CategoriesManager from './CategoriesManager.vue';
import ProjectsManager from './ProjectsManager.vue';
import SourcesManager from './SourcesManager.vue';
import TopologyCanvas2D from './TopologyCanvas2D.vue';

type CmsTab = 'topology' | 'projects' | 'categories' | 'sources' | 'access';

interface AuthState {
  authEnabled: boolean;
  publicRead: boolean;
  user: { id: string; username: string; displayName: string; role: string } | null;
  canEdit: boolean;
  isAdmin: boolean;
  datasetMode: 'demo' | 'instance';
}

const authState = ref<AuthState>({
  authEnabled: false,
  publicRead: true,
  user: null,
  canEdit: true,
  isAdmin: false,
  datasetMode: 'instance',
});

const locale = getClientLocaleFromLocation();
const t = cmsAppCopy[locale];

function tr(en: string, es: string): string {
  return locale === 'es' ? es : en;
}

const NODE_TYPES = new Set([
  'internet',
  'cdn',
  'lb',
  'frontend',
  'server',
  'db',
  'cache',
  'storage',
]);

const state = ref<CmsState | null>(null);
const loading = ref(true);
const saving = ref(false);
const isDirty = ref(false);
const statusMessage = ref(tr('INITIALIZING CMS...', 'INICIALIZANDO CMS...'));
const activeTab = ref<CmsTab>('topology');
const initialNodeId = ref<string | null>(null);
const initialProjectId = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

const nodeCount = computed(() => state.value?.topology.nodes.length ?? 0);
const projectCount = computed(() => state.value?.projects.length ?? 0);
const categoryCount = computed(() => state.value?.categories.length ?? 0);

const tabs = computed<Array<{ id: CmsTab; label: string }>>(() => {
  const items: Array<{ id: CmsTab; label: string }> = [
    { id: 'topology', label: t.tabs.topology },
    { id: 'projects', label: `${t.tabs.projects} (${projectCount.value})` },
    { id: 'categories', label: `${t.tabs.categories} (${categoryCount.value})` },
  ];
  if (authState.value.isAdmin) {
    items.push({ id: 'sources', label: t.tabs.sources });
    items.push({ id: 'access', label: t.tabs.access });
  }
  return items;
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCmsCategory(value: unknown): value is CmsCategory {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.dimension === 'environment' ||
      value.dimension === 'provider' ||
      value.dimension === 'service' ||
      value.dimension === 'general') &&
    typeof value.color === 'string'
  );
}

function isCmsProject(value: unknown): value is CmsProject {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.code === 'string' &&
    Array.isArray(value.categoryIds) &&
    typeof value.docsMarkdown === 'string'
  );
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseProbeBinding(value: unknown): NodeProbeBinding | null {
  if (!isRecord(value)) return null;
  const url = nonEmptyString(value.url);
  if (url === null) return null;
  const binding: NodeProbeBinding = { url };
  if (typeof value.expectedStatus === 'number' && Number.isFinite(value.expectedStatus)) {
    binding.expectedStatus = value.expectedStatus;
  }
  if (value.checkTls === true) binding.checkTls = true;
  return binding;
}

function parseGlancesBinding(value: unknown): NodeGlancesBinding | null {
  if (!isRecord(value)) return null;
  const sourceId = nonEmptyString(value.sourceId);
  if (sourceId === null) return null;
  const binding: NodeGlancesBinding = { sourceId };
  const containerName = nonEmptyString(value.containerName);
  if (containerName !== null) binding.containerName = containerName;
  return binding;
}

function parsePortainerBinding(value: unknown): NodePortainerBinding | null {
  if (!isRecord(value)) return null;
  const sourceId = nonEmptyString(value.sourceId);
  if (sourceId === null) return null;
  const binding: NodePortainerBinding = {
    sourceId,
    serviceName: typeof value.serviceName === 'string' ? value.serviceName.trim() : '',
  };
  return binding;
}

/**
 * Validates and normalizes `node.telemetry` from GET /api/cms and JSON imports.
 * Credentials are never part of this shape; empty sub-objects are dropped.
 */
function parseNodeTelemetry(value: unknown): NodeTelemetryBinding | undefined {
  if (!isRecord(value)) return undefined;
  const telemetry: NodeTelemetryBinding = {};
  const probe = parseProbeBinding(value.probe);
  const glances = parseGlancesBinding(value.glances);
  const portainer = parsePortainerBinding(value.portainer);
  if (probe !== null) telemetry.probe = probe;
  if (glances !== null) telemetry.glances = glances;
  if (portainer !== null) telemetry.portainer = portainer;
  return Object.keys(telemetry).length > 0 ? telemetry : undefined;
}

/**
 * Structural validation shared by GET /api/cms and the JSON importer.
 * Returns a normalized, deeply trusted CmsState or null when the shape is invalid.
 */
function parseCmsState(raw: unknown): CmsState | null {
  if (!isRecord(raw)) return null;
  const topology = raw.topology;
  if (!isRecord(topology)) return null;

  const nodes = topology.nodes;
  const edges = topology.edges;
  const groups = topology.groups;
  if (!Array.isArray(nodes) || !Array.isArray(edges) || !Array.isArray(groups)) return null;

  const nodesValid = nodes.every(
    (node) =>
      isRecord(node) &&
      typeof node.id === 'string' &&
      typeof node.label === 'string' &&
      typeof node.type === 'string' &&
      NODE_TYPES.has(node.type) &&
      typeof node.groupId === 'string' &&
      Array.isArray(node.position) &&
      node.position.length === 2 &&
      node.position.every((value) => typeof value === 'number' && Number.isFinite(value)),
  );
  const edgesValid = edges.every(
    (edge) =>
      isRecord(edge) &&
      typeof edge.id === 'string' &&
      typeof edge.from === 'string' &&
      typeof edge.to === 'string',
  );
  const groupsValid = groups.every(
    (group) =>
      isRecord(group) &&
      typeof group.id === 'string' &&
      typeof group.label === 'string' &&
      Array.isArray(group.bounds) &&
      group.bounds.length === 4 &&
      group.bounds.every((value) => typeof value === 'number' && Number.isFinite(value)),
  );
  if (!nodesValid || !edgesValid || !groupsValid) return null;

  const categories = Array.isArray(raw.categories) ? raw.categories.filter(isCmsCategory) : [];
  const projects = Array.isArray(raw.projects) ? raw.projects.filter(isCmsProject) : [];
  const pages = Array.isArray(raw.pages) ? (raw.pages as CmsDocPage[]) : [];

  const normalizedNodes = nodes.map((node) => {
    if (!isRecord(node)) return node;
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === 'telemetry_sources') continue;
      normalized[key] = value;
    }
    const telemetry = parseNodeTelemetry(node.telemetry);
    if (telemetry === undefined) delete normalized.telemetry;
    else normalized.telemetry = telemetry;
    return normalized;
  });

  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    topology: { groups, nodes: normalizedNodes, edges } as unknown as TopologySchema,
    categories,
    projects,
    pages,
  };
}

function parseAuthState(raw: unknown): AuthState | null {
  if (!isRecord(raw)) return null;
  let user: AuthState['user'] = null;
  const rawUser = raw.user;
  if (
    isRecord(rawUser) &&
    typeof rawUser.id === 'string' &&
    typeof rawUser.username === 'string' &&
    typeof rawUser.role === 'string'
  ) {
    user = {
      id: rawUser.id,
      username: rawUser.username,
      displayName: typeof rawUser.displayName === 'string' ? rawUser.displayName : rawUser.username,
      role: rawUser.role,
    };
  }
  return {
    authEnabled: raw.authEnabled === true,
    publicRead: raw.publicRead !== false,
    user,
    canEdit: raw.canEdit === true,
    isAdmin: raw.isAdmin === true,
    datasetMode: raw.datasetMode === 'demo' ? 'demo' : 'instance',
  };
}

async function loadAuthState(): Promise<void> {
  try {
    const response = await fetch('/api/auth/me', { headers: { accept: 'application/json' } });
    if (!response.ok) return;
    const parsed = parseAuthState(await response.json());
    if (parsed !== null) authState.value = parsed;
  } catch {
    // Keep permissive defaults when the auth endpoint is unavailable.
  }
}

function stamp(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

async function loadState(): Promise<void> {
  loading.value = true;
  try {
    const response = await fetch('/api/cms', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`GET /api/cms failed (${response.status})`);
    const parsed = parseCmsState(await response.json());
    if (parsed === null) throw new Error('Malformed CMS payload');
    state.value = parsed;
    isDirty.value = false;
    statusMessage.value = tr(
      `LOADED ${parsed.topology.nodes.length} NODES @ ${stamp()}`,
      `CARGADOS ${parsed.topology.nodes.length} NODOS @ ${stamp()}`,
    );
  } catch (error) {
    state.value = null;
    statusMessage.value =
      error instanceof Error ? error.message.toUpperCase() : tr('LOAD FAILED', 'CARGA FALLIDA');
  } finally {
    loading.value = false;
  }
}

async function saveState(): Promise<void> {
  if (state.value === null || saving.value) return;
  saving.value = true;
  statusMessage.value = tr('SAVING CMS STATE...', 'GUARDANDO ESTADO CMS...');
  try {
    const response = await fetch('/api/cms', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(state.value),
    });
    if (!response.ok) throw new Error(`PUT /api/cms failed (${response.status})`);
    const parsed = parseCmsState(await response.json());
    if (parsed !== null) state.value = parsed;
    isDirty.value = false;
    statusMessage.value = tr(`SAVED @ ${stamp()}`, `GUARDADO @ ${stamp()}`);
  } catch (error) {
    statusMessage.value =
      error instanceof Error ? error.message.toUpperCase() : tr('SAVE FAILED', 'GUARDADO FALLIDO');
  } finally {
    saving.value = false;
  }
}

function triggerImport(): void {
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const parsed = parseCmsState(JSON.parse(await file.text()));
    if (parsed === null) throw new Error(tr('INVALID STRUCTURE', 'ESTRUCTURA INVÁLIDA'));
    state.value = parsed;
    isDirty.value = true;
    activeTab.value = 'topology';
    statusMessage.value = tr(
      `IMPORTED ${file.name.toUpperCase()} // UNSAVED`,
      `IMPORTADO ${file.name.toUpperCase()} // SIN GUARDAR`,
    );
  } catch (error) {
    statusMessage.value = tr(
      `IMPORT REJECTED: ${error instanceof Error ? error.message.toUpperCase() : 'PARSE ERROR'}`,
      `IMPORTACIÓN RECHAZADA: ${error instanceof Error ? error.message.toUpperCase() : 'ERROR DE PARSEO'}`,
    );
  } finally {
    input.value = '';
  }
}

/**
 * Builds the downloadable CmsState snapshot. Only CmsState fields are emitted:
 * telemetry_sources is never part of the export, and node.telemetry contains
 * source ids / URLs only (credentials stay in the server vault).
 */
function exportSnapshot(current: CmsState): CmsState {
  return {
    version: current.version,
    updatedAt: current.updatedAt,
    topology: {
      groups: current.topology.groups,
      nodes: current.topology.nodes.map((node): TopologyNode => {
        const snapshot: TopologyNode = {
          id: node.id,
          label: node.label,
          type: node.type,
          groupId: node.groupId,
          position: [node.position[0], node.position[1]],
        };
        if (node.color !== undefined) snapshot.color = node.color;
        if (node.ip !== undefined) snapshot.ip = node.ip;
        if (node.hostname !== undefined) snapshot.hostname = node.hostname;
        if (node.categoryIds !== undefined) snapshot.categoryIds = [...node.categoryIds];
        if (node.projectIds !== undefined) snapshot.projectIds = [...node.projectIds];
        if (node.docsMarkdown !== undefined) snapshot.docsMarkdown = node.docsMarkdown;
        if (node.links !== undefined) snapshot.links = node.links.map((link) => ({ ...link }));
        if (node.telemetry !== undefined) {
          const telemetry: NodeTelemetryBinding = {};
          if (node.telemetry.probe !== undefined) {
            telemetry.probe = { ...node.telemetry.probe };
          }
          if (node.telemetry.glances !== undefined) {
            telemetry.glances = { ...node.telemetry.glances };
          }
          if (node.telemetry.portainer !== undefined) {
            telemetry.portainer = { ...node.telemetry.portainer };
          }
          if (Object.keys(telemetry).length > 0) snapshot.telemetry = telemetry;
        }
        return snapshot;
      }),
      edges: current.topology.edges.map((edge) => ({ ...edge })),
    },
    categories: current.categories,
    projects: current.projects,
    pages: current.pages ?? [],
  };
}

function exportJson(): void {
  if (state.value === null) return;
  const snapshot = exportSnapshot(state.value);
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'isopulse-cms.json';
  anchor.click();
  URL.revokeObjectURL(url);
  statusMessage.value = tr(`EXPORTED @ ${stamp()}`, `EXPORTADO @ ${stamp()}`);
}

function handleChange(): void {
  isDirty.value = true;
  statusMessage.value = tr('UNSAVED CHANGES', 'CAMBIOS SIN GUARDAR');
}

function selectTab(tab: CmsTab): void {
  if ((tab === 'access' || tab === 'sources') && !authState.value.isAdmin) return;
  activeTab.value = tab;
}

onMounted(() => {
  const params = new URLSearchParams(window.location.search);
  initialNodeId.value = params.get('node');
  const projectId = params.get('project');
  if (projectId !== null && projectId !== '') {
    initialProjectId.value = projectId;
    activeTab.value = 'projects';
  }
  void loadState();
  void loadAuthState();
});
</script>

<template>
  <div class="flex h-full w-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
    <AppNavbar
      active="cms"
      :auth-enabled="authState.authEnabled"
      :user="authState.user"
      :can-edit="authState.canEdit"
      :dataset-mode="authState.datasetMode"
      :show-self-auth="false"
    >
      <template #center>
        <nav class="flex min-w-0 items-center gap-1 overflow-x-auto" :aria-label="t.sectionsAria">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="flex h-7 shrink-0 items-center rounded-sm border px-2 font-mono-tech text-[10px] uppercase tracking-[0.08em] transition-colors duration-[120ms] ease-out"
            :class="
              activeTab === tab.id
                ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
            "
            @click="selectTab(tab.id)"
          >
            {{ tab.label }}
          </button>
        </nav>
      </template>

      <template #right>
        <input
          ref="fileInputRef"
          type="file"
          accept=".json"
          class="hidden"
          @change="handleFileChange"
        />

        <button
          type="button"
          class="flex h-7 items-center gap-1.5 rounded-sm border px-2.5 font-mono-tech text-[10px] uppercase tracking-[0.08em] transition-colors duration-[120ms] ease-out disabled:cursor-not-allowed disabled:opacity-50"
          :class="
            isDirty
              ? 'border-[var(--accent-signal)] bg-[var(--accent-signal)]/10 text-[var(--text-primary)] hover:bg-[var(--accent-signal)]/15'
              : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--text-secondary)]'
          "
          :disabled="state === null || saving"
          @click="saveState"
        >
          <span
            class="h-1.5 w-1.5 rounded-full transition-colors duration-[120ms] ease-out"
            :style="{ backgroundColor: isDirty ? 'var(--accent-signal)' : 'var(--status-healthy)' }"
            aria-hidden="true"
          />
          {{ saving ? t.saving : t.save }}
        </button>
      </template>

      <template #settings="{ close }">
        <div class="border-t border-[var(--border-subtle)] py-2">
          <div
            class="mb-1.5 font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]"
          >
            {{ t.dataJson }}
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="flex h-7 items-center justify-center rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-out hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              @click="
                () => {
                  close();
                  triggerImport();
                }
              "
            >
              {{ t.importJson }}
            </button>
            <button
              type="button"
              class="flex h-7 items-center justify-center rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-out hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="state === null"
              @click="
                () => {
                  exportJson();
                  close();
                }
              "
            >
              {{ t.exportJson }}
            </button>
          </div>
        </div>
      </template>
    </AppNavbar>

    <div class="flex-1 min-h-0 overflow-hidden">
      <template v-if="state !== null">
        <TopologyCanvas2D
          v-if="activeTab === 'topology'"
          :state="state"
          :initial-node-id="initialNodeId"
          @change="handleChange"
        />
        <ProjectsManager
          v-else-if="activeTab === 'projects'"
          :state="state"
          :initial-project-id="initialProjectId"
          @change="handleChange"
        />
        <SourcesManager v-else-if="activeTab === 'sources' && authState.isAdmin" />
        <AccessManager
          v-else-if="activeTab === 'access' && authState.isAdmin"
          :auth-enabled="authState.authEnabled"
          :public-read="authState.publicRead"
          :current-user-id="authState.user?.id ?? null"
        />
        <CategoriesManager v-else :state="state" @change="handleChange" />
      </template>

      <AccessManager
        v-else-if="activeTab === 'access' && authState.isAdmin"
        :auth-enabled="authState.authEnabled"
        :public-read="authState.publicRead"
        :current-user-id="authState.user?.id ?? null"
      />

      <SourcesManager v-else-if="activeTab === 'sources' && authState.isAdmin" />

      <div v-else class="flex h-full items-center justify-center p-6">
        <div
          class="w-full max-w-md rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4"
        >
          <p
            class="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]"
          >
            {{ loading ? t.cmsState : t.cmsUnavailable }}
          </p>
          <p class="mt-2 font-mono-tech text-[12px] leading-[1.5] text-[var(--text-primary)]">
            {{ statusMessage }}
          </p>
          <div class="mt-3 flex items-center gap-2">
            <button
              type="button"
              class="flex h-7 items-center rounded-sm border border-[var(--border-strong)] px-2.5 font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[var(--text-primary)] transition-colors duration-[120ms] ease-out hover:border-[var(--text-secondary)]"
              @click="loadState"
            >
              {{ t.retryLoad }}
            </button>
            <span
              v-if="loading"
              class="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]"
            >
              {{ t.readingCms }}
            </span>
          </div>
        </div>
      </div>
      <div
        v-if="state !== null"
        class="pointer-events-none fixed bottom-3 left-3 z-20 flex items-center gap-2.5 rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-panel-translucent)] px-2.5 py-1.5 font-mono-tech text-[10px] tabular-nums text-[var(--text-muted)]"
      >
        <span class="text-[var(--text-secondary)]">
          {{ nodeCount }} N / {{ state.topology.groups.length }} G /
          {{ state.topology.edges.length }} E
        </span>
        <span class="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
        <span class="max-w-[240px] truncate uppercase tracking-[0.06em]">
          {{ statusMessage }}
        </span>
      </div>
    </div>
  </div>
</template>
