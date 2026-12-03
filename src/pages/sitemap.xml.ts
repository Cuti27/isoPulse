import type { APIRoute } from 'astro';
import { localizePath, SUPPORTED_LOCALES } from '../core/i18n';

export const prerender = false;

const DEFAULT_SITE_URL = 'https://isopulse.cutillaslab.xyz';

function getSiteUrl(requestUrl: URL): string {
  const configured = process.env.ISOPULSE_SITE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_SITE_URL;
  try {
    return new URL(base).origin;
  } catch {
    return requestUrl.origin;
  }
}

export const GET: APIRoute = ({ url }) => {
  const origin = getSiteUrl(url);
  const lastmod = new Date().toISOString().split('T')[0];

  const routes = [
    { path: '/', priority: '1.0', changefreq: 'weekly' },
    { path: '/workspace', priority: '0.8', changefreq: 'weekly' },
    { path: '/viewer', priority: '0.9', changefreq: 'weekly' },
    { path: '/docs', priority: '0.8', changefreq: 'weekly' },
    { path: '/guide', priority: '0.8', changefreq: 'weekly' },
    { path: '/changelog', priority: '0.7', changefreq: 'weekly' },
  ];

  const localizedEntries = routes.flatMap((route) => {
    const enUrl = `${origin}${localizePath(route.path, 'en')}`;
    const esUrl = `${origin}${localizePath(route.path, 'es')}`;
    return SUPPORTED_LOCALES.map((locale) => ({
      loc: locale === 'en' ? enUrl : esUrl,
      priority: route.priority,
      changefreq: route.changefreq,
      alternates: [
        { hreflang: 'en', href: enUrl },
        { hreflang: 'es', href: esUrl },
        { hreflang: 'x-default', href: enUrl },
      ],
    }));
  });

  const entries = [
    ...localizedEntries,
    {
      loc: `${origin}/llms.txt`,
      priority: '0.6',
      changefreq: 'monthly',
      alternates: [] as Array<{ hreflang: string; href: string }>,
    },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries
  .map((route) => {
    const altXml = route.alternates
      .map(
        (alt) => `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${alt.href}" />`,
      )
      .join('\n');
    return `  <url>
    <loc>${route.loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>${altXml ? `\n${altXml}` : ''}
  </url>`;
  })
  .join('\n')}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
