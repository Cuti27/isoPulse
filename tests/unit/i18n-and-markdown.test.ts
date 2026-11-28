import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LANG_COOKIE,
  LOCALE_OPTIONS,
  brandMarqueeItems,
  detectLocaleFromRequest,
  extractLocaleFromPath,
  localizePath,
  switchLocaleInPath,
} from '../../src/core/i18n';
import { renderMarkdown } from '../../src/core/cms/markdown';

describe('extractLocaleFromPath', () => {
  it('strips the locale prefix and keeps the remaining path', () => {
    expect(extractLocaleFromPath('/es')).toEqual({ locale: 'es', strippedPath: '/' });
    expect(extractLocaleFromPath('/es/viewer')).toEqual({
      locale: 'es',
      strippedPath: '/viewer',
    });
    expect(extractLocaleFromPath('/en/docs')).toEqual({ locale: 'en', strippedPath: '/docs' });
  });

  it('returns a null locale when the path is not prefixed', () => {
    expect(extractLocaleFromPath('/viewer')).toEqual({ locale: null, strippedPath: '/viewer' });
    expect(extractLocaleFromPath('/')).toEqual({ locale: null, strippedPath: '/' });
    expect(extractLocaleFromPath('/enterprise')).toEqual({
      locale: null,
      strippedPath: '/enterprise',
    });
  });
});

describe('detectLocaleFromRequest', () => {
  it('lets the isopulse-lang cookie override Accept-Language', () => {
    const request = new Request('http://localhost/', {
      headers: {
        cookie: `${LANG_COOKIE}=es`,
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    expect(detectLocaleFromRequest(request)).toBe('es');
  });

  it('reads a Spanish Accept-Language header', () => {
    const request = new Request('http://localhost/', {
      headers: { 'accept-language': 'es-ES,es;q=0.9,en;q=0.8' },
    });
    expect(detectLocaleFromRequest(request)).toBe('es');
  });

  it('reads an English Accept-Language header', () => {
    const request = new Request('http://localhost/', {
      headers: { 'accept-language': 'en-US,en;q=0.9' },
    });
    expect(detectLocaleFromRequest(request)).toBe('en');
  });

  it('defaults to English without headers', () => {
    expect(detectLocaleFromRequest(new Request('http://localhost/'))).toBe('en');
    expect(DEFAULT_LOCALE).toBe('en');
  });

  it('ignores invalid cookie values and falls through to Accept-Language', () => {
    const request = new Request('http://localhost/', {
      headers: {
        cookie: `${LANG_COOKIE}=fr`,
        'accept-language': 'es-MX,es;q=0.8',
      },
    });
    expect(detectLocaleFromRequest(request)).toBe('es');
  });
});

describe('localizePath and switchLocaleInPath', () => {
  it('prefixes unprefixed paths with the target locale', () => {
    expect(localizePath('/viewer', 'es')).toBe('/es/viewer');
    expect(localizePath('/docs', 'en')).toBe('/en/docs');
    expect(localizePath('/', 'es')).toBe('/es/');
  });

  it('replaces an existing locale prefix', () => {
    expect(localizePath('/es/viewer', 'en')).toBe('/en/viewer');
    expect(localizePath('/en/docs', 'es')).toBe('/es/docs');
    expect(localizePath('/es', 'en')).toBe('/en/');
  });

  it('switches locale while preserving the query string', () => {
    expect(switchLocaleInPath('/es/viewer', '?next=%2Fes%2Fcms', 'en')).toBe(
      '/en/viewer?next=%2Fes%2Fcms',
    );
    expect(switchLocaleInPath('/en/cms', '?node=app-01&zoom=2', 'es')).toBe(
      '/es/cms?node=app-01&zoom=2',
    );
    expect(switchLocaleInPath('/docs', '', 'es')).toBe('/es/docs');
    expect(switchLocaleInPath('/', '?next=%2Fes%2Fcms', 'en')).toBe('/en/?next=%2Fes%2Fcms');
  });
});

describe('locale metadata', () => {
  it('offers Spanish and English options', () => {
    const codes = LOCALE_OPTIONS.map((option) => option.code);
    expect(codes).toContain('es');
    expect(codes).toContain('en');
    expect(LOCALE_OPTIONS.length).toBeGreaterThanOrEqual(2);
  });

  it('has non-empty marquee copy for both locales', () => {
    expect(brandMarqueeItems.es.length).toBeGreaterThan(0);
    expect(brandMarqueeItems.en.length).toBeGreaterThan(0);
    expect(brandMarqueeItems.es.every((item) => item.trim().length > 0)).toBe(true);
    expect(brandMarqueeItems.en.every((item) => item.trim().length > 0)).toBe(true);
  });
});

describe('renderMarkdown', () => {
  it('renders headings, lists, code blocks, links, blockquotes and tables', () => {
    const markdown = [
      '# Overview',
      '',
      '## Details',
      '',
      '- First item',
      '- Second item with `inline code`',
      '',
      '```ts',
      'const html = "<div>";',
      '```',
      '',
      '[Docs](https://example.com/docs) and **bold** text',
      '',
      '> Quoted operational note',
      '',
      '| Layer | Owner | Target |',
      '| :--- | :--- | :--- |',
      '| Edge / WAF | Platform Infra | 15m |',
      '| Core API | Backend Team | 30m |',
    ].join('\n');

    const html = renderMarkdown(markdown);

    expect(html).toContain('<h3');
    expect(html).toContain('Overview');
    expect(html).toContain('<h4');
    expect(html).toContain('Details');
    expect(html).toContain('<ul');
    expect(html.match(/<li/g)?.length).toBe(2);
    expect(html).toContain('First item');
    expect(html).toContain('<code');
    expect(html).toContain('inline code');
    expect(html).toContain('<pre');
    expect(html).toContain('const html = &quot;&lt;div&gt;&quot;;');
    expect(html).toContain('<a href="https://example.com/docs"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('<strong');
    expect(html).toContain('<blockquote');
    expect(html).toContain('Quoted operational note');
    expect(html).toContain('<table');
    expect(html).toContain('<th');
    expect(html).toContain('<td');
    expect(html).toContain('Edge / WAF');
    expect(html).toContain('Backend Team');
  });

  it('renders an empty-state paragraph for blank documentation', () => {
    expect(renderMarkdown('')).toContain('No documentation.');
    expect(renderMarkdown('   \n  ')).toContain('No documentation.');
  });

  it('neutralizes script tags, event handlers and javascript: links', () => {
    const html = renderMarkdown(
      [
        '<script>alert(1)</script>',
        '',
        '<img src=x onerror=alert(1)>',
        '',
        '[click](javascript:alert(1))',
      ].join('\n'),
    );

    expect(html).not.toContain('<script');
    expect(html).not.toContain('</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('onerror=alert(1)&gt;');

    expect(html).not.toContain('javascript:');
    expect(html).toContain('<a href="#"');
  });

  it('escapes raw HTML inside code blocks', () => {
    const html = renderMarkdown(['```html', '<img src=x onerror=alert(1)>', '```'].join('\n'));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});
