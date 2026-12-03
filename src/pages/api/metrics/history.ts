import type { APIRoute } from 'astro';
import { shouldUsePublicDemoDb } from '../../../core/cms/store';
import { getNodeHistory, getSimulatedNodeHistory } from '../../../core/telemetry/server';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

const MAX_NODE_ID_LENGTH = 128;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

/**
 * Sparkline history for a single node.
 *
 * Demo isolation mirrors `/api/metrics`: anonymous public-demo traffic (or an
 * explicit `?mode=simulate`) always receives synthetic history and can never
 * observe the real in-memory buffer.
 */
export const GET: APIRoute = ({ locals, url }) => {
  const nodeId = url.searchParams.get('nodeId')?.trim() ?? '';
  if (nodeId.length === 0 || nodeId.length > MAX_NODE_ID_LENGTH) {
    return jsonResponse({ error: 'nodeId is required' }, 400);
  }

  const useDemo = shouldUsePublicDemoDb(locals.authEnabled, locals.user);
  if (useDemo || url.searchParams.get('mode') === 'simulate') {
    return jsonResponse({ nodeId, mode: 'simulate', points: getSimulatedNodeHistory(nodeId) });
  }

  return jsonResponse({ nodeId, mode: 'live', points: getNodeHistory(nodeId) });
};
