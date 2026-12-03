import type { Locale } from './index';

function byLocale<T>(en: T, es: T): Record<Locale, T> {
  return { en, es };
}

export interface ChangelogRelease {
  version: string;
  date: string;
  categories: readonly string[];
  title: string;
  summary: string;
  highlights: readonly string[];
}

export interface ChangelogCopy {
  metaTitle: string;
  metaDescription: string;
  navLabel: string;
  kicker: string;
  title: string;
  subtitle: string;
  versionLabel: string;
  highlightsLabel: string;
  latestLabel: string;
  releases: readonly ChangelogRelease[];
}

export const changelogCopy: Record<Locale, ChangelogCopy> = byLocale(
  {
    metaTitle: 'isoPulse — Changelog',
    metaDescription:
      'Product milestones for isoPulse: encrypted backups and security hardening, Cloudflare and Zabbix telemetry, MCP for agents, bilingual GEO docs, and the Apache-2.0 launch.',
    navLabel: 'CHANGELOG',
    kicker: 'ISOPULSE // RELEASE TIMELINE',
    title: 'Changelog',
    subtitle:
      'High-level product milestones in reverse chronological order: security, telemetry, AI agents, bilingual discovery, and the open-source launch.',
    versionLabel: 'VERSION',
    highlightsLabel: 'HIGHLIGHTS',
    latestLabel: 'LATEST',
    releases: [
      {
        version: 'v1.4',
        date: '2026-11-29',
        categories: ['SECURITY', 'BACKUP'],
        title: 'Portable encrypted backups and hardened security',
        summary:
          'Export an encrypted backup that restores topology and telemetry bindings on any instance, backed by a full security audit pass.',
        highlights: [
          'Encrypted portable backup (scrypt + AES-256-GCM) in /cms that preserves topology and telemetry source bindings across instances.',
          'Security audit hardening: strict API path normalization, protected env-var denylist, scoped MCP probe validation, open-redirect protection, and security headers.',
        ],
      },
      {
        version: 'v1.3',
        date: '2026-11-29',
        categories: ['TELEMETRY', '3D'],
        title: 'Cloudflare and Zabbix telemetry, live 3D flow',
        summary:
          'Cloudflare and Zabbix 6/7 join the telemetry stack, with weighted flow propagation and a lighter 3D animation budget for quiet homelabs.',
        highlights: [
          'New Cloudflare (GraphQL Analytics & Load Balancer, zero PII) and Zabbix 6/7 (JSON-RPC auto-auth, host DISCOVER, High/Disaster triggers) sources.',
          'Weighted graph flow propagation (DERIVED) plus live 3D particle animation for low-traffic homelabs and subtle HEARTBEAT pulses.',
        ],
      },
      {
        version: 'v1.2',
        date: '2026-11-29',
        categories: ['AI / MCP'],
        title: 'Opt-in MCP server and scoped API tokens',
        summary:
          'Agents can now drive isoPulse through a scoped MCP server, with token management and spatial CAD auto-layout built in.',
        highlights: [
          'Opt-in MCP Server (POST /api/mcp, Streamable HTTP JSON-RPC 2.0) with 12 scoped tools (READ, WRITE, ADMIN), spatial CAD auto-layout, and Audit Log attribution.',
          'Admin API & MCP Tokens management in /cms -> ACCESS, plus /.well-known/mcp/server-card.json and RFC 9116 /.well-known/security.txt.',
        ],
      },
      {
        version: 'v1.1',
        date: '2026-11-28',
        categories: ['DOCS', 'GEO'],
        title: 'Path-based i18n and Markdown for Agents',
        summary:
          'A bilingual public surface and machine-readable discovery for agents, from localized routes to Markdown negotiation.',
        highlights: [
          'Full ES/EN path-based internationalization (/es/..., /en/...), unified public and app navbars, and the 9-section /guide with inline copy buttons.',
          'Cloudflare Markdown for Agents (Accept: text/markdown + Vary: Accept), RFC 8288 Link discovery headers, and /.well-known/agent-skills/index.json.',
        ],
      },
      {
        version: 'v1.0',
        date: '2026-11-27',
        categories: ['RELEASE'],
        title: 'Open-source launch under Apache-2.0',
        summary:
          'The first public release ships the complete Precision CAD stack: viewer, editor, docs, local persistence, and Phase 1 telemetry.',
        highlights: [
          'Pure Three.js Precision CAD 3D Viewer, 2D Topology Editor (/cms), Living Markdown Docs Portal (/docs), SQLite WAL, and optional RBAC.',
          'Isolated Public Demo DB and Phase 1 telemetry with Active Probe, Glances, and Portainer.',
        ],
      },
    ],
  },
  {
    metaTitle: 'isoPulse — Registro de cambios',
    metaDescription:
      'Hitos de producto de isoPulse: copias cifradas y seguridad reforzada, telemetría Cloudflare y Zabbix, MCP para agentes, docs bilingües GEO y el lanzamiento Apache-2.0.',
    navLabel: 'NOVEDADES',
    kicker: 'ISOPULSE // CRONOLOGÍA DE VERSIONES',
    title: 'Registro de cambios',
    subtitle:
      'Hitos de producto de alto nivel en orden cronológico inverso: seguridad, telemetría, agentes de IA, descubrimiento bilingüe y el lanzamiento open source.',
    versionLabel: 'VERSIÓN',
    highlightsLabel: 'DESTACADOS',
    latestLabel: 'ÚLTIMA',
    releases: [
      {
        version: 'v1.4',
        date: '2026-11-29',
        categories: ['SEGURIDAD', 'BACKUP'],
        title: 'Copias cifradas portátiles y seguridad reforzada',
        summary:
          'Exporta una copia cifrada que restaura la topología y los vínculos de telemetría en cualquier instancia, respaldada por una auditoría completa de seguridad.',
        highlights: [
          'Copia de seguridad portátil cifrada (scrypt + AES-256-GCM) en /cms que conserva la topología y los vínculos de fuentes de telemetría entre instancias.',
          'Endurecimiento tras auditoría: normalización estricta de rutas API, denylist de variables de entorno protegidas, validación de sondas MCP con alcance, protección anti-open-redirect y cabeceras de seguridad.',
        ],
      },
      {
        version: 'v1.3',
        date: '2026-11-29',
        categories: ['TELEMETRÍA', '3D'],
        title: 'Telemetría Cloudflare y Zabbix, flujo 3D en vivo',
        summary:
          'Cloudflare y Zabbix 6/7 se suman a la telemetría, con propagación de flujo ponderada y una animación 3D más ligera para homelabs tranquilos.',
        highlights: [
          'Nuevas fuentes Cloudflare (GraphQL Analytics y Load Balancer, sin PII) y Zabbix 6/7 (auto-auth JSON-RPC, DISCOVER de hosts, triggers High/Disaster).',
          'Propagación de flujo ponderada (DERIVED) y animación de partículas 3D en vivo para homelabs de bajo tráfico, con pulsos HEARTBEAT sutiles.',
        ],
      },
      {
        version: 'v1.2',
        date: '2026-11-29',
        categories: ['IA / MCP'],
        title: 'Servidor MCP opcional y tokens con alcance',
        summary:
          'Los agentes ya pueden operar isoPulse mediante un servidor MCP con alcances, gestión de tokens y auto-layout CAD espacial.',
        highlights: [
          'Servidor MCP opcional (POST /api/mcp, JSON-RPC 2.0 sobre Streamable HTTP) con 12 herramientas con alcance (READ, WRITE, ADMIN), auto-layout CAD espacial y atribución en el Audit Log.',
          'Gestión de API y MCP Tokens en /cms -> ACCESS, además de /.well-known/mcp/server-card.json y RFC 9116 /.well-known/security.txt.',
        ],
      },
      {
        version: 'v1.1',
        date: '2026-11-28',
        categories: ['DOCS', 'GEO'],
        title: 'i18n por rutas y Markdown for Agents',
        summary:
          'Una superficie pública bilingüe y descubrimiento legible por agentes, desde rutas localizadas hasta negociación Markdown.',
        highlights: [
          'Internacionalización completa ES/EN por rutas (/es/..., /en/...), barras de navegación pública y de app unificadas y la /guide de 9 secciones con botones de copia.',
          'Markdown for Agents de Cloudflare (Accept: text/markdown + Vary: Accept), cabeceras de descubrimiento RFC 8288 Link y /.well-known/agent-skills/index.json.',
        ],
      },
      {
        version: 'v1.0',
        date: '2026-11-27',
        categories: ['LANZAMIENTO'],
        title: 'Lanzamiento open source con Apache-2.0',
        summary:
          'La primera versión pública incluye el stack Precision CAD completo: visor, editor, docs, persistencia local y telemetría de Fase 1.',
        highlights: [
          'Visor 3D Precision CAD en Three.js puro, editor de topología 2D (/cms), portal de docs Markdown (/docs), SQLite WAL y RBAC opcional.',
          'Base de datos de demo pública aislada y telemetría de Fase 1 con Active Probe, Glances y Portainer.',
        ],
      },
    ],
  },
);
