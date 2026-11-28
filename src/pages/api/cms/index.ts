import type { APIRoute } from 'astro';
import { readCmsState, shouldUsePublicDemoDb, writeCmsState } from '../../../core/cms/store';
import type { CmsState } from '../../../core/cms/types';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export const GET: APIRoute = async ({ locals }) => {
  try {
    const useDemo = shouldUsePublicDemoDb(locals.authEnabled, locals.user);
    const state = await readCmsState({ demo: useDemo });
    return new Response(JSON.stringify(state), {
      status: 200,
      headers: { ...JSON_HEADERS, 'X-IsoPulse-Dataset': useDemo ? 'demo' : 'instance' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load CMS state';
    return new Response(JSON.stringify({ error: message }), { status: 500, headers: JSON_HEADERS });
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  try {
    const raw: unknown = await request.json();
    if (!raw || typeof raw !== 'object' || !('topology' in raw)) {
      return new Response(
        JSON.stringify({
          error: 'Invalid CMS payload: topology.nodes, edges, and groups are required',
        }),
        { status: 400, headers: JSON_HEADERS },
      );
    }
    const body = raw as Partial<CmsState>;
    if (
      !body.topology ||
      !Array.isArray(body.topology.nodes) ||
      !Array.isArray(body.topology.edges) ||
      !Array.isArray(body.topology.groups)
    ) {
      return new Response(
        JSON.stringify({
          error: 'Invalid CMS payload: topology.nodes, edges, and groups are required',
        }),
        { status: 400, headers: JSON_HEADERS },
      );
    }

    const saved = await writeCmsState(
      {
        version: typeof body.version === 'number' ? body.version : 1,
        updatedAt: new Date().toISOString(),
        topology: body.topology,
        categories: Array.isArray(body.categories) ? body.categories : [],
        projects: Array.isArray(body.projects) ? body.projects : [],
        pages: Array.isArray(body.pages) ? body.pages : [],
      },
      locals.user,
    );

    return new Response(JSON.stringify(saved), { status: 200, headers: JSON_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save CMS state';
    return new Response(JSON.stringify({ error: message }), { status: 500, headers: JSON_HEADERS });
  }
};
