/**
 * Importa o conteúdo do site WordPress/WooCommerce original (thrmaquinas.com.br)
 * para JSON em content/ e baixa as imagens originais para .cache/media-src/.
 *
 *   npm run import:wp            usa o HTML em cache (.cache/orig/pages), baixando o que faltar
 *   npm run import:wp -- --fresh baixa tudo de novo
 *
 * O resultado (content/*.json) é revisado e versionado; as imagens otimizadas
 * saem de `npm run media` para public/media/.
 */
import * as cheerio from 'cheerio';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ORIGIN = 'https://thrmaquinas.com.br';
const ROOT = join(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache', 'orig', 'pages');
const MEDIA_SRC = join(ROOT, '.cache', 'media-src');
const CONTENT = join(ROOT, 'content');
const FRESH = process.argv.includes('--fresh');
const UA = 'Mozilla/5.0 (compatible; THR-site-import/1.0)';

mkdirSync(CACHE, { recursive: true });
mkdirSync(MEDIA_SRC, { recursive: true });
mkdirSync(CONTENT, { recursive: true });

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

function cacheName(url: string): string {
  const path = url.replace(ORIGIN, '').replace(/^\/|\/$/g, '');
  return (path ? path.replace(/\//g, '__') : 'home') + '.html';
}

async function page(url: string): Promise<cheerio.CheerioAPI> {
  const file = join(CACHE, cacheName(url));
  if (FRESH || !existsSync(file)) writeFileSync(file, await fetchText(url));
  return cheerio.load(readFileSync(file, 'utf8'));
}

async function sitemapUrls(name: string): Promise<{ loc: string; lastmod?: string }[]> {
  const file = join(ROOT, '.cache', 'orig', `sm-${name}.xml`);
  if (FRESH || !existsSync(file)) writeFileSync(file, await fetchText(`${ORIGIN}/${name}-sitemap.xml`));
  const $ = cheerio.load(readFileSync(file, 'utf8'), { xml: true });
  return $('url')
    .map((_, el) => ({ loc: $(el).children('loc').text().trim(), lastmod: $(el).children('lastmod').text().trim() || undefined }))
    .get();
}

/** Baixa a imagem original (sem o sufixo -WxH do WordPress) e devolve o nome local. */
const downloaded = new Map<string, string>();
async function media(url: string): Promise<string> {
  const full = url.replace(/-\d+x\d+(\.[a-z]+)$/i, '$1').replace(/^http:/, 'https:');
  if (downloaded.has(full)) return downloaded.get(full)!;
  const rel = full.replace(`${ORIGIN}/wp-content/uploads/`, '');
  const local = rel.replace(/\//g, '-').toLowerCase();
  const dest = join(MEDIA_SRC, local);
  if (!existsSync(dest)) {
    const res = await fetch(full, { headers: { 'user-agent': UA } });
    if (!res.ok) throw new Error(`${res.status} ${full}`);
    writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  downloaded.set(full, local);
  return local;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const slugOf = (url: string) => url.replace(/\/$/, '').split('/').pop()!;

/** Limpa o HTML da descrição: só tags semânticas, sem estilos/atributos do Elementor. */
function cleanHtml($: cheerio.CheerioAPI, el: cheerio.Cheerio<any>): string {
  const allowed = new Set(['p', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'h2', 'h3', 'h4', 'br', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'a']);
  el.find('script,style,img,figure,iframe,noscript').remove();
  // De dentro para fora: ao desembrulhar um pai, os filhos já estão limpos.
  el.find('*').toArray().reverse().forEach((node) => {
    const tag = (node as any).tagName?.toLowerCase();
    const $n = $(node);
    if (!allowed.has(tag)) {
      $n.replaceWith($n.html() ?? '');
      return;
    }
    const href = tag === 'a' ? $n.attr('href') : undefined;
    for (const attr of Object.keys((node as any).attribs ?? {})) $n.removeAttr(attr);
    if (href) $n.attr('href', href.replace(ORIGIN, ''));
  });
  return (el.html() ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/<(p|li|h[2-4])>\s*<\/\1>/g, '')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

interface Spec { label: string; value: string }

/** Extrai pares "Rótulo: valor" do texto da descrição (para fichas técnicas e cards). */
function specsFromText(text: string): Spec[] {
  const out: Spec[] = [];
  for (const raw of text.split(/\n|(?<=[a-z0-9)])\s*(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ][^:\n]{2,40}:)/)) {
    const line = raw.replace(/^[\s•\-–✅✔️▪️·]+/u, '').trim();
    const m = line.match(/^([^:]{2,48}):\s*(.{1,120})$/);
    if (m && !/https?$/i.test(m[1])) out.push({ label: clean(m[1]), value: clean(m[2]) });
  }
  return out;
}

async function main() {
  // ---------- Categorias ----------
  const catUrls = (await sitemapUrls('product_cat')).map((u) => u.loc);
  const categories: any[] = [];
  for (const url of catUrls) {
    const $ = await page(url);
    const path = url.replace(ORIGIN, '');
    const parts = path.replace(/^\/categoria-produto\/|\/$/g, '').split('/');
    const desc = $('.term-description, .woocommerce-category-description, .page-description').first();
    categories.push({
      slug: parts[parts.length - 1],
      path,
      parent: parts.length > 1 ? parts[0] : null,
      name: clean($('h1').first().text()) || clean($('.woocommerce-breadcrumb, .wd-breadcrumbs').text().split(/\s{2,}/).pop() ?? ''),
      seoTitle: clean($('title').text()),
      seoDescription: $('meta[name="description"]').attr('content') ?? '',
      descriptionHtml: desc.length ? cleanHtml($, desc.clone()) : '',
    });
  }

  // ---------- Produtos ----------
  const prodUrls = (await sitemapUrls('product')).filter((u) => u.loc.includes('/produto/'));
  const products: any[] = [];
  for (const { loc: url, lastmod } of prodUrls) {
    const $ = await page(url);
    const title = clean($('h1.product_title').first().text());
    const cats = $('.posted_in a')
      .map((_, a) => slugOf($(a).attr('href') ?? ''))
      .get();
    const imgs: string[] = [];
    for (const el of $('.woocommerce-product-gallery__image').toArray()) {
      const src = $(el).attr('data-large_image') ?? $(el).find('img').attr('data-large_image') ?? $(el).find('a').attr('href');
      if (src && /\.(jpe?g|png|webp)$/i.test(src) && !imgs.includes(src)) imgs.push(src);
    }
    if (!imgs.length) {
      const og = $('meta[property="og:image"]').attr('content');
      if (og) imgs.push(og);
    }
    const images: string[] = [];
    for (const src of imgs) images.push(await media(src));

    const descEl = $('#tab-description').clone();
    descEl.find('h2').first().filter((_, h) => /descri/i.test($(h).text())).remove();
    const descText = descEl
      .find('p, li, h2, h3, h4')
      .map((_, n) => $(n).text())
      .get()
      .join('\n');
    const attrs: Spec[] = $('table.woocommerce-product-attributes tr')
      .map((_, tr) => ({ label: clean($(tr).find('th').text()), value: clean($(tr).find('td').text()) }))
      .get();

    products.push({
      slug: slugOf(url),
      title,
      categories: cats,
      city: attrs.find((a) => /cidade/i.test(a.label))?.value ?? null,
      images,
      seoTitle: clean($('title').text()),
      seoDescription: $('meta[name="description"]').attr('content') ?? $('meta[property="og:description"]').attr('content') ?? '',
      published: $('meta[property="article:published_time"]').attr('content') ?? null,
      modified: $('meta[property="article:modified_time"]').attr('content') ?? lastmod ?? null,
      descriptionHtml: cleanHtml($, descEl),
      specs: specsFromText(descText),
      attributes: attrs,
    });
    console.log(`produto  ${products.length.toString().padStart(2)}  ${images.length} imgs  ${title}`);
  }

  // ---------- Blog ----------
  const postUrls = (await sitemapUrls('post')).filter((u) => !u.loc.endsWith('/blog/'));
  const posts: any[] = [];
  for (const { loc: url, lastmod } of postUrls) {
    const $ = await page(url);
    const body = $('.entry-content, .wd-entry-content').first().clone();
    const cover = $('meta[property="og:image"]').attr('content');
    posts.push({
      slug: slugOf(url),
      title: clean($('h1').first().text()) || clean($('title').text().split(' - ')[0]),
      seoTitle: clean($('title').text()),
      seoDescription: $('meta[name="description"]').attr('content') ?? '',
      published: $('meta[property="article:published_time"]').attr('content') ?? null,
      modified: $('meta[property="article:modified_time"]').attr('content') ?? lastmod ?? null,
      cover: cover ? await media(cover) : null,
      html: cleanHtml($, body),
    });
  }

  writeFileSync(join(CONTENT, 'categories.import.json'), JSON.stringify(categories, null, 2) + '\n');
  writeFileSync(join(CONTENT, 'products.import.json'), JSON.stringify(products, null, 2) + '\n');
  writeFileSync(join(CONTENT, 'posts.import.json'), JSON.stringify(posts, null, 2) + '\n');
  mkdirSync(dirname(MEDIA_SRC), { recursive: true });
  console.log(`\n${categories.length} categorias, ${products.length} produtos, ${posts.length} posts, ${downloaded.size} imagens.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
