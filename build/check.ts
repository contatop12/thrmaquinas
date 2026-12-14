/**
 * Verificação do site gerado (rode depois do build):
 *
 *   npm run check
 *
 * Confere em todas as páginas de dist/: links internos e arquivos referenciados (img, srcset,
 * vídeo, CSS, JS, fontes), um único <h1>, <title> e meta description presentes e únicos,
 * canonical, alt em todas as imagens, JSON-LD válido e as URLs do sitemap. Sai com código 1
 * se encontrar erro, para poder bloquear um deploy.
 */
import * as cheerio from 'cheerio';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ROOT, site } from './lib/data.ts';

const DIST = join(ROOT, 'dist');
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ vazio: rode `npm run build` antes.');
  process.exit(1);
}

const errors: string[] = [];
const warnings: string[] = [];
const err = (page: string, msg: string) => errors.push(`${page}: ${msg}`);
const warn = (page: string, msg: string) => warnings.push(`${page}: ${msg}`);

// ---------- Rotas que existem: arquivos + redirecionamentos ----------
const files = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
  .filter((f) => statSync(join(DIST, f)).isFile())
  .map((f) => '/' + f.split(sep).join('/'));
const fileSet = new Set(files);

const redirects = readFileSync(join(DIST, '_redirects'), 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split(/\s+/)[0]);
const exactRedirects = new Set(redirects.filter((r) => !r.includes('*')));
const splatRedirects = redirects.filter((r) => r.endsWith('*')).map((r) => r.slice(0, -1));

function resolves(path: string): boolean {
  const p = decodeURI(path.split(/[?#]/)[0]);
  if (fileSet.has(p)) return true;
  if (p.endsWith('/') && fileSet.has(p + 'index.html')) return true;
  if (!p.endsWith('/') && fileSet.has(p + '/index.html')) return true; // html_handling corrige a barra
  if (fileSet.has(p + '.html')) return true;
  if (exactRedirects.has(p) || splatRedirects.some((s) => p.startsWith(s))) return true;
  return false;
}

// ---------- Páginas ----------
// O modelo do blog (p12-kit) não é uma página do site: o Worker o preenche (conferido mais abaixo).
const pages = files.filter((f) => f.endsWith('.html') && !f.startsWith('/p12-kit/'));
const titles = new Map<string, string[]>();
const descriptions = new Map<string, string[]>();
const add = (m: Map<string, string[]>, k: string, page: string) => m.set(k, [...(m.get(k) ?? []), page]);

for (const file of pages) {
  const page = file.replace(/index\.html$/, '');
  const is404 = file === '/404.html';
  const $ = cheerio.load(readFileSync(join(DIST, file), 'utf8'));

  // Títulos e descrições
  const title = $('title').text().trim();
  const desc = $('meta[name="description"]').attr('content')?.trim() ?? '';
  if (!title) err(page, 'sem <title>');
  else if (title.length > 70) warn(page, `<title> com ${title.length} caracteres (ideal ≤ 70)`);
  if (!desc) err(page, 'sem meta description');
  else if (desc.length > 170) warn(page, `meta description com ${desc.length} caracteres (ideal ≤ 160)`);
  if (!is404) { add(titles, title, page); add(descriptions, desc, page); }

  // Estrutura
  const h1 = $('h1').length;
  if (h1 !== 1) err(page, `${h1} elementos <h1> (precisa ser 1)`);
  if ($('html').attr('lang') !== 'pt-BR') err(page, 'html sem lang="pt-BR"');
  const robots = $('meta[name="robots"]').attr('content') ?? '';
  if (!is404 && !robots.includes('noindex')) {
    const canonical = $('link[rel="canonical"]').attr('href') ?? '';
    if (!canonical.startsWith(site.url)) err(page, `canonical ausente ou fora do domínio: "${canonical}"`);
    else if (new URL(canonical).pathname !== page) err(page, `canonical aponta para ${new URL(canonical).pathname}`);
  }

  // Imagens: alt e arquivos
  $('img').each((_, el) => {
    const alt = $(el).attr('alt');
    if (alt === undefined) err(page, `<img> sem alt: ${$(el).attr('src')}`);
  });
  const refs = new Set<string>();
  $('img[src], source[src], video[poster], script[src], link[href], a[href], [data-wide], [data-tall]').each((_, el) => {
    for (const attr of ['src', 'poster', 'href', 'data-wide', 'data-tall']) {
      const v = $(el).attr(attr);
      if (!v) continue;
      // data-wide/data-tall do vídeo do hero: "arquivo.webm|arquivo.mp4"
      for (const part of v.split('|')) refs.add(part.trim());
    }
  });
  $('[srcset], [imagesrcset]').each((_, el) => {
    for (const s of ($(el).attr('srcset') ?? $(el).attr('imagesrcset') ?? '').split(',')) refs.add(s.trim().split(/\s+/)[0]);
  });
  for (const ref of refs) {
    if (!ref.startsWith('/') || ref.startsWith('//')) continue; // externos, âncoras, mailto, tel
    if (!resolves(ref)) err(page, `link ou arquivo inexistente: ${ref}`);
  }

  // Links absolutos para o próprio domínio deveriam ser relativos (exceto canonical/og)
  $('a[href^="http"]').each((_, el) => {
    const href = $(el).attr('href')!;
    if (href.startsWith(site.url + '/') && !resolves(new URL(href).pathname)) err(page, `link inexistente: ${href}`);
  });

  // JSON-LD
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      if (!data['@context'] && !data['@graph']) warn(page, 'JSON-LD sem @context');
    } catch (e) {
      err(page, `JSON-LD inválido: ${(e as Error).message}`);
    }
  });
  if (!is404 && !$('script[type="application/ld+json"]').length) err(page, 'sem JSON-LD');

  // Links que abrem nova aba precisam de rel="noopener"
  $('a[target="_blank"]').each((_, el) => {
    if (!($(el).attr('rel') ?? '').includes('noopener')) err(page, `target=_blank sem rel="noopener": ${$(el).attr('href')}`);
  });

  // Faixa de aviso: fora dos trechos do Google e sem título (H1–H3)
  const notice = $('[data-notice]');
  if (notice.length && notice.attr('data-nosnippet') === undefined) err(page, 'faixa de aviso sem data-nosnippet');
  if (notice.find('h1, h2, h3').length) err(page, 'faixa de aviso com título (h1–h3)');

  // Os equipamentos que a THR NÃO vende não entram em título, descrição, Open Graph, alt nem JSON-LD
  const metaText = [
    $('title').text(),
    ...$('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]').map((_, el) => $(el).attr('content') ?? '').get(),
    ...$('img[alt]').map((_, el) => $(el).attr('alt') ?? '').get(),
    $('script[type="application/ld+json"]').text(),
  ].join(' ');
  const excluded = metaText.match(/costura|marcenaria|confec[çc][ãa]o|m[áa]quinas? de lavar/i);
  if (excluded) err(page, `"${excluded[0]}" em metadados, alt ou JSON-LD (só a faixa de aviso fala disso)`);

  // Nenhum texto pode apresentar os anúncios como o estoque inteiro da empresa
  const visible = $('main, header, footer').text().replace(/\s+/g, ' ');
  const limiting = (visible + ' ' + metaText).match(/ver todas as m[áa]quinas|todas as m[áa]quinas dispon[íi]veis(?! est[ãa]o anunciadas)|todo o (nosso )?estoque|cat[áa]logo completo|hoje h[áa] \d+|\d+ m[áa]quinas? dispon[íi]ve(l|is)|nenhuma m[áa]quina (encontrada|dispon[íi]vel)/i);
  if (limiting) err(page, `texto que limita o estoque ao que está anunciado: "${limiting[0]}"`);

  // Formulários: o aviso de atendimento exclusivo fica logo acima do botão de envio
  $('form[data-wa-form]').each((_, f) => {
    if (!$(f).find('button[type="submit"]').prev().is('.form__qualify')) err(page, 'formulário sem o aviso "Atendimento exclusivo…" logo acima do botão');
  });
}

for (const [t, ps] of titles) if (ps.length > 1) err(ps.join(', '), `<title> repetido: "${t}"`);
for (const [d, ps] of descriptions) if (ps.length > 1) err(ps.join(', '), `meta description repetida: "${d.slice(0, 60)}…"`);

// ---------- Sitemap ----------
const sitemap = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const loc of locs) {
  const u = new URL(loc);
  if (u.origin !== site.url) err('sitemap.xml', `URL fora do domínio: ${loc}`);
  else if (!resolves(u.pathname)) err('sitemap.xml', `URL inexistente: ${loc}`);
}
const indexable = pages.filter((p) => p !== '/404.html').length;
if (locs.filter((l) => !/\.(jpe?g|png|webp|avif)$/.test(l)).length < indexable) {
  warn('sitemap.xml', `${indexable} páginas e só ${locs.length} URLs no sitemap`);
}

// ---------- Arquivos de SEO/GEO ----------
for (const f of ['/robots.txt', '/llms.txt', '/llms-full.txt', '/site.webmanifest', '/_headers', '/_redirects', '/.well-known/security.txt']) {
  if (!fileSet.has(f)) err('dist', `${f} ausente`);
}
if (!readFileSync(join(DIST, 'robots.txt'), 'utf8').includes(`Sitemap: ${site.url}/sitemap.xml`)) err('robots.txt', 'sem linha Sitemap');

// ---------- Kit do blog do Rankeando (dist/p12-kit/) ----------
// O Worker monta o blog a partir dele: sem o modelo ou sem os dados dos posts do build, o blog sai quebrado.
{
  const modelo = fileSet.has('/p12-kit/modelo/index.html') ? cheerio.load(readFileSync(join(DIST, 'p12-kit', 'modelo', 'index.html'), 'utf8')) : null;
  if (!modelo) err('p12-kit', 'modelo/index.html ausente');
  else {
    if (modelo('main#main').length !== 1) err('p12-kit', 'o modelo precisa de um <main id="main">');
    for (const [sel, nome] of [['title', '<title>'], ['meta[name="description"]', 'meta description'], ['link[rel="canonical"]', 'canonical'], ['meta[name="robots"]', 'meta robots'], ['meta[property="og:title"]', 'og:title'], ['meta[property="og:description"]', 'og:description'], ['meta[property="og:url"]', 'og:url'], ['meta[property="og:type"]', 'og:type'], ['meta[property="og:image"]', 'og:image'], ['meta[property="og:image:alt"]', 'og:image:alt'], ['svg symbol#i-arrow-right', 'ícone da seta (cartões da lista)']] as const) {
      if (!modelo(sel).length) err('p12-kit', `o modelo não tem ${nome}, que o Worker troca`);
    }
  }
  const config = fileSet.has('/p12-kit/config.json') ? JSON.parse(readFileSync(join(DIST, 'p12-kit', 'config.json'), 'utf8')) : null;
  if (!config || typeof config.maquinas !== 'string' || !config.maquinas.includes('post-machines')) err('p12-kit', 'config.json sem a seção das máquinas');
  const indice: { slug: string; path: string }[] = fileSet.has('/p12-kit/posts.json') ? JSON.parse(readFileSync(join(DIST, 'p12-kit', 'posts.json'), 'utf8')) : [];
  if (!indice.length) err('p12-kit', 'posts.json vazio ou ausente');
  // Cada post do build tem de estar no índice, ter os dados e a página, e o endereço dele tem de passar pelo Worker (wrangler.jsonc, run_worker_first),
  // senão uma troca de conteúdo do Rankeando (post.substituir) gravaria no banco sem mudar a página.
  const wrangler = readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const primeiro: string[] = JSON.parse(wrangler).assets.run_worker_first;
  for (const p of indice) {
    if (!fileSet.has(`/p12-kit/dados/${p.slug}.json`)) err('p12-kit', `dados/${p.slug}.json ausente`);
    if (!fileSet.has(`${p.path}index.html`)) err('p12-kit', `o post ${p.path} do índice não tem página`);
    for (const caminho of [p.path, p.path.replace(/\/$/, '')]) {
      if (!primeiro.includes(caminho)) err('wrangler.jsonc', `run_worker_first não tem ${caminho} (post do build: o Worker precisa vê-lo para a troca de conteúdo do Rankeando)`);
    }
  }
  for (const r of ['/api/*', '/blog', '/blog/*', '/sitemap.xml', '/feed.xml', '/p12-kit/*']) if (!primeiro.includes(r)) err('wrangler.jsonc', `run_worker_first sem ${r}`);
  if (!fileSet.has('/feed.xml')) err('dist', '/feed.xml ausente');
  // Nenhuma regra do _redirects pode tirar uma rota que o Worker serve (nesses caminhos o _redirects nem é lido).
  for (const r of redirects) if (/^\/(blog|sitemap\.xml|feed\.xml|p12-kit|api)(\/|$)/.test(r)) err('_redirects', `regra em rota do Worker: ${r}`);
}

// ---------- Rodapé exigido ----------
const home = readFileSync(join(DIST, 'index.html'), 'utf8');
if (!/Desenvolvido por <a href="https:\/\/p12digital\.com\.br\/"[^>]*>P12 Digital<\/a>/.test(home)) err('/', 'rodapé sem "Desenvolvido por P12 Digital"');

// ---------- Resultado ----------
const pageCount = pages.length;
for (const w of warnings) console.warn(`⚠ ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`);
  console.error(`\n${errors.length} erro(s) em ${pageCount} páginas.`);
  process.exit(1);
}
console.log(`✓ ${pageCount} páginas, ${locs.length} URLs no sitemap, ${files.length} arquivos: tudo certo${warnings.length ? ` (${warnings.length} aviso(s))` : ''}.`);
