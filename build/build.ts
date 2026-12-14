/**
 * Build do site estático → ./dist (servido pelo Cloudflare Workers Static Assets).
 *
 *   npm run build
 *
 * Etapas: CSS (Lightning CSS) e TS (esbuild) com hash no nome, fontes, cópia de public/,
 * renderização das páginas, e arquivos de SEO/GEO (sitemap, robots, llms.txt, manifest,
 * índice de busca, _headers e _redirects).
 */
import { build as esbuild } from 'esbuild';
import { bundle as cssBundle } from 'lightningcss';
import { minify } from 'html-minifier-terser';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT, site, products, categories, posts, media, absolute, topCategories, fullAddress, whatsappUrl } from './lib/data.ts';
import { page, type Assets } from './lib/layout.ts';
import * as P from './lib/pages.ts';
import { imgUrl } from './lib/components.ts';
import { kitConfig, kitModelo, kitPosts } from './lib/kit.ts';
import { feedXml } from '../src/worker/p12/render.ts';

const DIST = join(ROOT, 'dist');
const t0 = performance.now();
const BUILD_DATE = new Date().toISOString();

// Build limpo por padrão. No `npm run dev` (THR_DEV=1) os arquivos são só sobrescritos:
// o `wrangler dev` observa dist/ e perde o manifesto de assets se vir arquivos sumindo
// no meio do build. Sobras de hash antigo em dev não afetam nada.
mkdirSync(DIST, { recursive: true });
if (process.env.THR_DEV !== '1') {
  // esvazia o conteúdo (a pasta pode estar aberta por outro processo no Windows)
  for (const entry of readdirSync(DIST)) rmSync(join(DIST, entry), { recursive: true, force: true, maxRetries: 5 });
}
mkdirSync(join(DIST, 'assets'), { recursive: true });

const hash = (buf: Buffer | string) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const write = (rel: string, data: string | Buffer) => {
  const file = join(DIST, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
};

// ---------- Fontes ----------
const FONTS = [
  ['@fontsource-variable/big-shoulders-display/files/big-shoulders-display-latin-wght-normal.woff2', 'big-shoulders-display-wght.woff2'],
  ['@fontsource/barlow/files/barlow-latin-400-normal.woff2', 'barlow-400.woff2'],
  ['@fontsource/barlow/files/barlow-latin-500-normal.woff2', 'barlow-500.woff2'],
  ['@fontsource/barlow/files/barlow-latin-600-normal.woff2', 'barlow-600.woff2'],
];
mkdirSync(join(DIST, 'fonts'), { recursive: true });
for (const [src, name] of FONTS) copyFileSync(join(ROOT, 'node_modules', src), join(DIST, 'fonts', name));

// ---------- CSS ----------
const css = cssBundle({
  filename: join(ROOT, 'src', 'css', 'main.css'),
  minify: true,
  sourceMap: false,
  targets: { chrome: 100 << 16, firefox: 100 << 16, safari: (15 << 16) | (4 << 8) },
});
const cssCode = Buffer.from(css.code);
const cssName = `/assets/site.${hash(cssCode)}.css`;
write(cssName, cssCode);

// ---------- TypeScript (cliente) ----------
const js = await esbuild({
  entryPoints: [join(ROOT, 'src', 'ts', 'main.ts')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  write: false,
  legalComments: 'none',
});
const jsCode = js.outputFiles[0].contents;
const jsName = `/assets/app.${hash(Buffer.from(jsCode))}.js`;
write(jsName, Buffer.from(jsCode));

const assets: Assets = { css: cssName, js: jsName, fonts: ['/fonts/big-shoulders-display-wght.woff2', '/fonts/barlow-400.woff2'] };

// ---------- Arquivos estáticos ----------
cpSync(join(ROOT, 'public'), DIST, { recursive: true });

// ---------- Páginas ----------
const pages: P.PageDef[] = [
  P.home(),
  P.catalog(),
  ...categories.filter((c) => c.products.length).map(P.category),
  ...products.map(P.product),
  P.sell(),
  P.about(),
  P.contact(),
  P.blog(),
  ...posts.map(P.post),
  P.privacy(),
];

const minifyOpts = {
  collapseWhitespace: true,
  conservativeCollapse: true,
  removeComments: true,
  minifyJS: false,
  minifyCSS: false,
  sortAttributes: false,
  decodeEntities: false,
};

// O modelo do blog (kit) é gerado como as outras páginas, mas não é indexável nem entra no sitemap.
for (const def of [...pages, P.notFound(), kitModelo()]) {
  const out = await minify(page(def, assets), minifyOpts);
  const rel = def.path.endsWith('.html') ? def.path : `${def.path}index.html`;
  write(rel, out);
}

// ---------- sitemap.xml (com imagens) ----------
const lastmodOf = (d: P.PageDef) => d.modified ?? BUILD_DATE;
const sitemapEntries = pages.map((d) => {
  const prod = products.find((p) => p.path === d.path);
  const imgs = prod ? prod.images.map((k) => `<image:image><image:loc>${absolute(imgUrl(k, 1600))}</image:loc></image:image>`).join('') : '';
  const prio = d.path === '/' ? '1.0' : d.path === '/maquinas/' ? '0.9' : prod ? '0.8' : d.path.startsWith('/categoria-produto') ? '0.7' : '0.6';
  return `<url><loc>${absolute(d.path)}</loc><lastmod>${lastmodOf(d).slice(0, 10)}</lastmod><priority>${prio}</priority>${imgs}</url>`;
});
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sitemapEntries.join('\n')}\n</urlset>\n`,
);

// ---------- Kit do blog do Rankeando (dist/p12-kit/, ver build/lib/kit.ts) ----------
const kit = kitPosts();
write('p12-kit/config.json', JSON.stringify(kitConfig()));
write('p12-kit/posts.json', JSON.stringify(kit.indice));
for (const d of kit.dados) write(`p12-kit/dados/${d.slug}.json`, JSON.stringify(d));

// ---------- feed.xml (só os posts do build; com o D1 no ar, o Worker junta os do Rankeando) ----------
write(
  'feed.xml',
  feedXml(kit.indice.map((p) => ({ path: p.path, titulo: p.title, descricao: p.resumo ?? '', publicadoEm: p.date, categoria: p.categoriaNome ?? null }))),
);

// ---------- robots.txt ----------
// Buscadores e assistentes de IA que citam fontes (GEO/AEO) liberados; treino de modelos sinalizado como "não".
write(
  'robots.txt',
  `# THR Máquinas — ${site.url}
# Sinais de conteúdo: indexação e respostas de IA com citação liberadas; treino de modelos não autorizado.
User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Allow: /
Disallow: /cdn-cgi/

# Assistentes de IA que buscam e citam páginas em tempo real
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: Google-Extended
User-agent: Applebot
User-agent: Bingbot
User-agent: DuckAssistBot
Allow: /

Sitemap: ${site.url}/sitemap.xml
`,
);

// ---------- llms.txt / llms-full.txt (GEO) ----------
const md = (s: string) => s.replace(/\s+/g, ' ').trim();
const productLine = (p: (typeof products)[number]) =>
  `- [${p.name}](${absolute(p.path)}): ${[p.brand, p.year ? `ano ${p.year}` : null].filter(Boolean).join(', ')}${p.brand || p.year ? '. ' : ''}${p.highlights.map(([k, v]) => `${k}: ${v}`).join('; ')}.`;
write(
  'llms.txt',
  `# ${site.name}

> ${site.description}

- Endereço: ${fullAddress()}, Brasil
- WhatsApp e telefone: ${site.phoneDisplay} (${whatsappUrl()})
- E-mail: ${site.email}
- No mercado desde ${site.foundingYear}. ${site.reviews.count} avaliações no Google.
- Especialidade: compra e venda de máquinas para usinagem e metalurgia (máquinas operatrizes) em todo o Brasil.
- Estoque com alta rotatividade: os equipamentos anunciados no site representam apenas parte do portfólio. O portfólio atualizado é enviado pelo WhatsApp, e a equipe consulta a disponibilidade de máquinas que não estão anunciadas.
- Preços: sob consulta pelo WhatsApp. As máquinas anunciadas ficam à pronta-entrega no galpão em São Paulo e podem ser vistas antes da compra.
- Compra de máquinas usadas: pagamento à vista, avaliação por estado, marca, modelo e histórico de manutenção.

## Páginas principais

- [Máquinas à venda](${absolute('/maquinas/')}): equipamentos anunciados, com fotos e ficha técnica.
- [Vender minha máquina](${absolute('/compra-de-maquinas/')}): como a THR compra máquinas de usinagem e metalurgia usadas, à vista.
- [Sobre a THR Máquinas](${absolute('/sobre-nos/')})
- [Contato](${absolute('/contato/')})
- [Guia para comprar máquinas usadas](${absolute(posts[0].path)})

## Categorias

${topCategories().map((c) => `- [${c.name}](${absolute(c.path)}): ${md(c.intro)}`).join('\n')}

## Equipamentos anunciados no site (atualizado em ${BUILD_DATE.slice(0, 10)}; parte do portfólio)

${products.map(productLine).join('\n')}

## Opcional

- [Ficha técnica completa dos equipamentos anunciados](${absolute('/llms-full.txt')})
- [Política de privacidade](${absolute('/politica-de-privacidade/')})
`,
);

write(
  'llms-full.txt',
  `# ${site.name}: equipamentos anunciados no site

> ${site.description}

Contato: WhatsApp ${site.phoneDisplay} (${whatsappUrl()}), e-mail ${site.email}. Endereço: ${fullAddress()}. Valores sob consulta. Atualizado em ${BUILD_DATE.slice(0, 10)}.

O estoque tem alta rotatividade: estes anúncios representam apenas parte do portfólio da THR. Para a relação atualizada ou uma máquina que não está aqui, consulte a equipe pelo WhatsApp.

${products
  .map(
    (p) => `## ${p.name}

URL: ${absolute(p.path)}
Categoria: ${p.categories.map((c) => c.name).join(', ')}
Condição: usada, disponível para entrega em ${p.city}

${p.specs.map(([k, v]) => `- ${k}: ${v}`).join('\n')}
`,
  )
  .join('\n')}`,
);

// ---------- Manifesto PWA ----------
write(
  'site.webmanifest',
  JSON.stringify(
    {
      name: site.name,
      short_name: 'THR Máquinas',
      description: site.tagline,
      lang: 'pt-BR',
      start_url: '/',
      display: 'standalone',
      background_color: '#EEF0EC',
      theme_color: '#00348D',
      icons: [
        { src: '/media/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/media/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/media/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  ),
);

// ---------- Índice de busca (pré-carregado pelo cliente) ----------
write(
  'search-index.json',
  JSON.stringify(
    products.map((p) => ({
      n: p.name,
      u: p.path,
      c: p.primary.name,
      y: p.year,
      b: p.brand,
      i: `/media/${p.images[0]}-400.webp`,
      h: p.highlights.map(([k, v]) => `${k}: ${v}`).join(' · '),
      k: [p.title, p.model, ...p.categories.map((c) => c.name), ...p.specs.map(([, v]) => v)].filter(Boolean).join(' '),
    })),
  ),
);

// ---------- _redirects (URLs antigas do WordPress → novas) ----------
const tagTarget = (t: string): string => {
  const rules: [RegExp, string][] = [
    [/alimentador|iemca|lemca/, 'alimentador-iemca'],
    [/centerless|sem-centros|cincinnati|rebolo|dressador|inversor/, 'retifica-centerless'],
    [/retifica-cilindrica|retificacao-cilindrica|karsters/, 'retifica-cilindrica'],
    [/retifica-plana|sulmecanica/, 'retifica-plana'],
    [/retific/, 'retificas'],
    [/centro-de-usinagem|mazak|mazatrol|haas|iso40|refrigeracao-interna/, 'centros-de-usinagem'],
    [/fresadora|vk-406p|ferramentaria/, 'fresadoras-cnc'],
    [/laminad|laminacao|laminar|grob|cavour|parafuso|fixadores/, 'laminadoras-de-rosca'],
    [/prensa|ocp-60/, 'prensas'],
    [/tridimensional|mitutoyo|crysta|medicao|mmc|metrologia/, 'tridimensional'],
    [/torno-cnc|okuma|index|fanuc|litz|lt400|cnc-mazak/, 'tornos-cnc'],
    [/torno|romi|feeler|torneamento/, 'tornos'],
  ];
  for (const [re, slug] of rules) if (re.test(t)) return categories.find((c) => c.slug === slug)!.path;
  return '/maquinas/';
};
const tags = readFileSync(join(ROOT, 'content', 'legacy-tags.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
const manualRedirects = readFileSync(join(ROOT, 'content', 'redirects.txt'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
const redirects = [
  '# Gerado por build/build.ts. Manuais: content/redirects.txt',
  ...manualRedirects,
  '# URLs do site WordPress antigo',
  '/inicio/ / 301',
  '/home/ / 301',
  '/categoria-produto/maquinas/ /maquinas/ 301',
  '/category/maquinas/ /blog/ 301',
  '/author/thr-maquinas/ /sobre-nos/ 301',
  '/carrinho/ /maquinas/ 301',
  '/finalizar-compra/ /maquinas/ 301',
  '/compare/ /maquinas/ 301',
  '/minha-conta/ / 301',
  '/loja/ /maquinas/ 301',
  '/shop/ /maquinas/ 301',
  '/feed/ /blog/ 301',
  '/sitemap_index.xml /sitemap.xml 301',
  '/page-sitemap.xml /sitemap.xml 301',
  '/post-sitemap.xml /sitemap.xml 301',
  '/product-sitemap.xml /sitemap.xml 301',
  '/product_cat-sitemap.xml /sitemap.xml 301',
  '/product_tag-sitemap.xml /sitemap.xml 301',
  '/category-sitemap.xml /sitemap.xml 301',
  '/portfolio-sitemap.xml /sitemap.xml 301',
  '/project-cat-sitemap.xml /sitemap.xml 301',
  '/author-sitemap.xml /sitemap.xml 301',
  '/wp-sitemap.xml /sitemap.xml 301',
  ...tags.map((t) => `/produto-tag/${t}/ ${tagTarget(t)} 301`),
  // Dinâmicas (curinga) por último
  '/produto-tag/* /maquinas/ 301',
  '/portfolio/* / 301',
  '/project-cat/* / 301',
  '/categoria-produto/maquinas/* /maquinas/ 301',
];
write('_redirects', redirects.join('\n') + '\n');

// ---------- _headers (cache e segurança) ----------
write(
  '_headers',
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self' https: data: blob: 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self' https://wa.me; upgrade-insecure-requests

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/fonts/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *

/media/*
  Cache-Control: public, max-age=2592000, stale-while-revalidate=604800

/search-index.json
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/llms.txt
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=3600

/llms-full.txt
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=3600

/robots.txt
  Content-Type: text/plain; charset=utf-8
`,
);

// security.txt
write('.well-known/security.txt', `Contact: mailto:${site.email}\nExpires: ${new Date(Date.now() + 365 * 864e5).toISOString()}\nPreferred-Languages: pt-BR\nCanonical: ${site.url}/.well-known/security.txt\n`);

const files = readdirSync(DIST, { recursive: true }).length;
console.log(`Build ok: ${pages.length} páginas indexáveis, ${files} arquivos em dist/ (${Math.round(performance.now() - t0)} ms)`);
console.log(`CSS ${(cssCode.length / 1024).toFixed(1)} KB · JS ${(jsCode.length / 1024).toFixed(1)} KB`);
void media;
void existsSync;
