// Marcação das páginas do blog que o Worker monta com os posts do Rankeando (contrato v3) e com o post antigo do site. Tudo aqui é função
// pura (texto entra, texto sai) e roda nos testes; o que precisa de HTMLRewriter (que só existe no Worker) fica em pagina.ts e conteudo.ts.
// O <head>, o cabeçalho e o rodapé vêm da página-modelo do build (/p12-kit/modelo/), gerada com o mesmo layout e o mesmo CSS do resto do site.
// As classes e a estrutura seguem as páginas estáticas de build/lib/pages.ts (blog() e post()).
import { ORG_ID, SITE_ID, SITE_NAME, SITE_URL, readingMinutes } from './constantes';
import type { Assinatura, PostP12 } from './contrato';

// ---------------------------------------------------------------------------------------------------------- texto

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON dentro de <script>: todo "<" vira < (o texto vem de artigo e </script> fecharia a tag). */
export const jsonEmScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const fmtSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'numeric', day: 'numeric' });

/** "13 de nov. de 2026", no horário de São Paulo. */
export function dataBr(iso: string): string {
  const p = Object.fromEntries(fmtSP.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${Number(p.day)} de ${MESES[Number(p.month) - 1]} de ${p.year}`;
}

/** A URL só quando é https (imagens e links vindos de fora). */
export const https = (u: string | null | undefined): URL | null => {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' ? x : null;
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------------------------------- sumário

export type TocItem = { depth: 2 | 3; text: string; slug: string };
export type Conteudo = { html: string; toc: TocItem[] };

/** Sumário a partir dos títulos do corpo: os dois níveis de cima, como 2 e 3. */
export function toc(headings: { depth: number; text: string; slug: string }[]): TocItem[] {
  const inBody = headings.filter((h) => h.depth >= 2);
  if (!inBody.length) return [];
  const top = Math.min(...inBody.map((h) => h.depth));
  return inBody.filter((h) => h.depth <= top + 1).map((h) => ({ depth: (h.depth === top ? 2 : 3) as 2 | 3, text: h.text, slug: h.slug }));
}

/** O sumário: só os títulos de nível 2, e só quando há mais de dois. */
export function sumarioHtml(itens: TocItem[]): string {
  const h2 = itens.filter((t) => t.depth === 2);
  if (h2.length <= 2) return '';
  return `<nav class="toc" aria-label="Neste artigo"><p class="toc__title">Neste artigo</p><ol>${h2.map((t) => `<li><a href="#${esc(t.slug)}">${esc(t.text)}</a></li>`).join('')}</ol></nav>`;
}

// ----------------------------------------------------------------------------------------------- assinatura

/** A caixa "Escrito por" do fim do post (campo opcional `post.assinatura`). Todo texto é escapado; foto e link só em https. */
export function caixaAssinatura(a: Assinatura): string {
  const pessoa = a.tipo === 'pessoa';
  const foto = https(a.foto_url);
  const link = https(a.link_url);
  const cargo = [a.funcao.trim(), a.registro.trim()].filter(Boolean).map(esc).join(' · ');
  const bio = a.curriculo.trim() ? esc(a.curriculo.trim()).replace(/\r\n|\r|\n/g, '<br>') : '';
  const rotulo = pessoa ? 'Escrito por' : 'Publicado por';
  return (
    `<aside class="rankeando-assinatura" aria-label="${rotulo} ${esc(a.nome)}">` +
    (foto ? `<img class="rankeando-assinatura__foto" src="${esc(foto.href)}" alt="${esc(a.nome)}" width="88" height="88" loading="lazy" decoding="async">` : '') +
    `<div class="rankeando-assinatura__texto"><p class="rankeando-assinatura__rotulo">${rotulo}</p>` +
    `<p class="rankeando-assinatura__nome">${esc(a.nome)}</p>` +
    (cargo ? `<p class="rankeando-assinatura__cargo">${cargo}</p>` : '') +
    (bio ? `<p class="rankeando-assinatura__bio">${bio}</p>` : '') +
    (link ? `<p class="rankeando-assinatura__link"><a href="${esc(link.href)}" rel="noopener">${pessoa ? 'Conheça a formação completa' : 'Saiba mais'}</a></p>` : '') +
    '</div></aside>'
  );
}

// -------------------------------------------------------------------------------------------------- cartões

/** Um post nas listas do blog, qualquer que seja a origem: do Rankeando (D1) ou o post antigo do site (arquivo do build). */
export type CartaoDeLista = {
  /** Caminho do post (/blog/<slug>/ ou o endereço antigo do site). */
  href: string;
  titulo: string;
  resumo: string;
  publicadoEm: string;
  capa: { url: string; alt: string } | null;
  minutos: number;
};

/**
 * O cartão de um post na lista do blog: o mesmo `post-teaser--row` do /blog/ estático. A imagem do Rankeando fica no endereço dele
 * (só https); a do post do site vem do build (caminho do próprio site). Nenhuma linha de crédito de foto.
 */
export function cartaoHtml(c: CartaoDeLista, o: { eager?: boolean } = {}): string {
  const capa = c.capa && (c.capa.url.startsWith('/') || https(c.capa.url) ? c.capa : null);
  return (
    `<li><article class="post-teaser post-teaser--row${capa ? '' : ' post-teaser--sem-capa'}"><a href="${esc(c.href)}">` +
    (capa
      ? `<picture><img src="${esc(capa.url)}" width="1200" height="675" alt="${esc(capa.alt)}" ${o.eager ? 'decoding="sync"' : 'loading="lazy" decoding="async"'}></picture>`
      : '') +
    `<div class="post-teaser__body"><p class="post-teaser__kicker"><time datetime="${esc(c.publicadoEm)}">${dataBr(c.publicadoEm)}</time> · ${c.minutos} min de leitura</p>` +
    `<h2>${esc(c.titulo.replace(/\.+$/, ''))}</h2>` +
    (c.resumo ? `<p>${esc(c.resumo)}</p>` : '') +
    `<span class="text-link">Ler artigo <svg class="icon" aria-hidden="true" focusable="false"><use href="#i-arrow-right"/></svg></span></div></a></article></li>`
  );
}

/** Os slugs de uma categoria e das suas subcategorias (a página da mãe lista os posts das filhas). */
export function familiaDaCategoria(categorias: { slug: string; pai: string | null }[], slug: string): string[] {
  const topo = new Set(categorias.filter((c) => !c.pai).map((c) => c.slug));
  return [slug, ...categorias.filter((c) => c.pai === slug && topo.has(slug)).map((c) => c.slug)];
}

export type ChipDeCategoria = { slug: string; nome: string; posts: number };

/** A fileira de filtros (a `cat-rail` do site): "Todos" e as categorias que têm post. `atual` é o slug da categoria aberta (ou null no /blog/). */
export function chipsHtml(chips: ChipDeCategoria[], totalGeral: number, atual: string | null): string {
  if (!chips.length) return '';
  const item = (nome: string, href: string, n: number, aqui: boolean) => `<li><a href="${esc(href)}"${aqui ? ' aria-current="page"' : ''}>${esc(nome)} <span class="count">${n}</span></a></li>`;
  return (
    '<nav class="cat-rail" aria-label="Categorias do blog"><ul>' +
    item('Todos', '/blog/', totalGeral, atual === null) +
    chips.map((c) => item(c.nome, `/blog/categoria/${c.slug}/`, c.posts, c.slug === atual)).join('') +
    '</ul></nav>'
  );
}

export const POR_PAGINA = 12;

/** Os links de página (?page=N): só aparecem com mais de uma página. */
export function paginacaoHtml(base: string, pagina: number, total: number): string {
  if (total <= 1) return '';
  const href = (n: number) => (n === 1 ? base : `${base}?page=${n}`);
  const itens: string[] = [];
  if (pagina > 1) itens.push(`<li><a href="${href(pagina - 1)}" rel="prev">Anterior</a></li>`);
  for (let n = 1; n <= total; n++) {
    itens.push(n === pagina ? `<li><a href="${href(n)}" aria-current="page">${n}</a></li>` : `<li><a href="${href(n)}">${n}</a></li>`);
  }
  if (pagina < total) itens.push(`<li><a href="${href(pagina + 1)}" rel="next">Próxima</a></li>`);
  return `<nav class="pager" aria-label="Páginas do blog"><ul>${itens.join('')}</ul></nav>`;
}

// ------------------------------------------------------------------------------------------------ trilhas

export type Passo = { name: string; path?: string };

/** `<nav class="crumbs">` do site: "Início / Blog / Categoria", como `breadcrumb()` do build. */
export function trilhaHtml(passos: Passo[]): string {
  const todos: Passo[] = [{ name: 'Início', path: '/' }, ...passos];
  return (
    '<nav class="crumbs" aria-label="Você está em"><ol>' +
    todos.map((p, i) => (i === todos.length - 1 ? `<li aria-current="page">${esc(p.name)}</li>` : `<li><a href="${esc(p.path ?? '/')}">${esc(p.name)}</a></li>`)).join('') +
    '</ol></nav>'
  );
}

const abs = (p: string) => (p.startsWith('http') ? p : SITE_URL + p);

/** O BreadcrumbList como o do build (um item por passo, com o endereço absoluto; o último, sem `path`, é a própria página). */
export function breadcrumbLd(url: string, passos: Passo[]) {
  const todos: Passo[] = [{ name: 'Início', path: '/' }, ...passos];
  return {
    '@type': 'BreadcrumbList',
    itemListElement: todos.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, item: p.path ? abs(p.path) : url })),
  };
}

// ------------------------------------------------------------------------------------------------ JSON-LD

export type DadosDoPost = {
  url: string;
  titulo: string;
  descricao: string;
  seoTitulo: string;
  publicadoEm: string;
  atualizadoEm: string;
  capaUrl: string | null;
  secoes: string[];
  autor: { tipo: 'Person' | 'Organization'; nome: string; url?: string };
  trilha: Passo[];
};

/** O grafo da página de um post (WebPage, BreadcrumbList e BlogPosting). Organização e site já estão no <head> do modelo: aqui só se aponta para eles por @id. O FAQPage vai à parte. */
export function grafoDoPost(d: DadosDoPost): string {
  const graph = [
    {
      '@type': 'WebPage',
      '@id': `${d.url}#pagina`,
      url: d.url,
      name: d.seoTitulo,
      description: d.descricao,
      inLanguage: 'pt-BR',
      isPartOf: { '@id': SITE_ID },
      about: { '@id': ORG_ID },
      breadcrumb: { '@id': `${d.url}#trilha` },
      ...(d.capaUrl ? { primaryImageOfPage: d.capaUrl } : {}),
    },
    { ...breadcrumbLd(d.url, d.trilha), '@id': `${d.url}#trilha` },
    {
      '@type': 'BlogPosting',
      '@id': `${d.url}#artigo`,
      headline: d.titulo.slice(0, 110),
      description: d.descricao,
      ...(d.capaUrl ? { image: d.capaUrl } : {}),
      datePublished: d.publicadoEm,
      dateModified: d.atualizadoEm,
      inLanguage: 'pt-BR',
      author: { '@type': d.autor.tipo, name: d.autor.nome, url: d.autor.url ?? `${SITE_URL}/` },
      publisher: { '@id': ORG_ID },
      mainEntityOfPage: d.url,
      ...(d.secoes.length ? { articleSection: d.secoes.length === 1 ? d.secoes[0] : d.secoes } : {}),
    },
  ];
  return jsonEmScript({ '@context': 'https://schema.org', '@graph': graph });
}

/** O grafo de uma página de lista (o blog ou uma categoria): CollectionPage e BreadcrumbList. */
export function grafoDeLista(o: { url: string; nome: string; descricao: string; trilha: Passo[] }): string {
  return jsonEmScript({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${o.url}#pagina`,
        url: o.url,
        name: o.nome,
        description: o.descricao,
        inLanguage: 'pt-BR',
        isPartOf: { '@id': SITE_ID },
        about: { '@id': ORG_ID },
        breadcrumb: { '@id': `${o.url}#trilha` },
      },
      { ...breadcrumbLd(o.url, o.trilha), '@id': `${o.url}#trilha` },
    ],
  });
}

/** O FAQPage do post (já pronto, vindo do Rankeando), numa <script> própria. Vazio quando o post não tem FAQ. */
export const scriptDoFaq = (faq: Record<string, unknown> | null) => (faq ? `<script type="application/ld+json">${jsonEmScript(faq)}</script>` : '');

// ------------------------------------------------------------------------------------- o miolo das páginas

export type OpcoesDoPost = {
  post: PostP12;
  conteudo: Conteudo;
  url: string;
  trilha: Passo[];
  categoria: { href: string; nome: string; mae?: { href: string; nome: string } | null } | null;
  autorNome: string;
  /** HTML pronto da seção "Máquinas disponíveis agora" (o build a escreve em /p12-kit/config.json). Vazio quando o modelo não a trouxe. */
  maquinas: string;
};

/** O que a página de um post leva fora do miolo: descrição, imagem, canonical e JSON-LD (grafo + FAQ). */
export function metaDoPost(o: Omit<OpcoesDoPost, 'maquinas'>) {
  const p = o.post;
  const imagem = https(p.capa?.url ?? null)?.href ?? null;
  const descricao = p.seo.descricao || p.resumo;
  const secoes = o.categoria ? [o.categoria.nome] : [];
  const canonico = https(p.seo.canonical)?.href ?? o.url;
  const grafo = grafoDoPost({
    url: o.url,
    titulo: p.titulo,
    descricao,
    seoTitulo: p.seo.titulo,
    publicadoEm: p.publicado_em,
    atualizadoEm: p.atualizado_em,
    capaUrl: imagem,
    secoes,
    autor: { tipo: p.assinatura?.tipo === 'pessoa' ? 'Person' : 'Organization', nome: o.autorNome },
    trilha: o.trilha,
  });
  return { imagem, descricao, canonico, jsonld: `<script type="application/ld+json">${grafo}</script>${scriptDoFaq(p.faq_jsonld)}` };
}

/** O miolo de /blog/<slug>/ (dentro do <main>), com a estrutura do post estático: cabeçalho, capa, texto e as máquinas. Um só <h1>: o título do post. */
export function mioloDoPost(o: OpcoesDoPost): string {
  const p = o.post;
  const { imagem } = metaDoPost(o);
  const md = p.conteudo_markdown || o.conteudo.html.replace(/<[^>]+>/g, ' ');
  const minutos = readingMinutes(md);
  const atualizado = p.atualizado_em.slice(0, 10) !== p.publicado_em.slice(0, 10) ? `, atualizado em <time datetime="${esc(p.atualizado_em)}">${dataBr(p.atualizado_em)}</time>` : '';
  const cat = o.categoria
    ? `<p class="article__cats">${o.categoria.mae ? `<a href="${esc(o.categoria.mae.href)}">${esc(o.categoria.mae.nome)}</a><span aria-hidden="true"> › </span>` : ''}<a href="${esc(o.categoria.href)}">${esc(o.categoria.nome)}</a></p>`
    : '';
  return (
    '<article class="article" aria-labelledby="page-title">' +
    '<header class="page-head page-head--article"><div class="wrap wrap--narrow">' +
    trilhaHtml(o.trilha) +
    cat +
    `<h1 id="page-title" class="page-title">${esc(p.titulo)}</h1>` +
    `<p class="article__meta">Por ${esc(o.autorNome)}. Publicado em <time datetime="${esc(p.publicado_em)}">${dataBr(p.publicado_em)}</time>${atualizado}. ${minutos} min de leitura.</p>` +
    '</div></header>' +
    '<div class="wrap wrap--narrow">' +
    (imagem ? `<figure class="article__cover"><picture><img src="${esc(imagem)}" alt="${esc(p.capa?.alt || p.titulo)}" width="1200" height="675" decoding="sync" fetchpriority="high"></picture></figure>` : '') +
    sumarioHtml(o.conteudo.toc) +
    `<div class="prose">${o.conteudo.html}${p.assinatura ? caixaAssinatura(p.assinatura) : ''}</div>` +
    '</div></article>' +
    o.maquinas
  );
}

/** O miolo de /blog/ e de /blog/categoria/<slug>/ (dentro do <main>), com a estrutura do /blog/ estático: cabeçalho da página e a lista. */
export function mioloDaLista(o: {
  trilha: Passo[];
  titulo: string;
  texto: string;
  chips: ChipDeCategoria[];
  totalGeral: number;
  categoriaAtual: string | null;
  cartoes: string[];
  paginacao: string;
}): string {
  return (
    '<section class="page-head" aria-labelledby="page-title"><div class="wrap">' +
    trilhaHtml(o.trilha) +
    `<h1 id="page-title" class="page-title">${esc(o.titulo)}</h1>` +
    (o.texto ? `<p class="page-lead">${esc(o.texto)}</p>` : '') +
    '</div></section>' +
    '<section class="section section--tight" aria-label="Artigos"><div class="wrap">' +
    chipsHtml(o.chips, o.totalGeral, o.categoriaAtual) +
    `<ul class="post-list">${o.cartoes.join('')}</ul>` +
    o.paginacao +
    '</div></section>'
  );
}

// ----------------------------------------------------------------------------------- sitemap e feed

const URL_SITEMAP = (loc: string, lastmod: string, prioridade: string) =>
  `<url><loc>${esc(loc)}</loc><lastmod>${lastmod.slice(0, 10)}</lastmod><priority>${prioridade}</priority></url>`;

/** Troca o `lastmod` de uma URL que já está no sitemap do build (formato de build/build.ts); não mexe se a URL não estiver lá. */
function trocarLastmod(xml: string, loc: string, lastmod: string): string {
  const inicio = `<url><loc>${esc(loc)}</loc><lastmod>`;
  const i = xml.indexOf(inicio);
  if (i < 0) return xml;
  const de = i + inicio.length;
  return xml.slice(0, de) + lastmod.slice(0, 10) + xml.slice(de + 10);
}

/**
 * O sitemap do build com os posts do Rankeando e as categorias que têm post. O /blog/ e o post antigo do site já estão nele: ganham só o
 * `lastmod` novo (o do post mais recente / o da troca de conteúdo), sem URL repetida. Sem nada para mesclar, é o mesmo arquivo.
 */
export function sitemapMesclado(
  xml: string,
  o: { posts: { slug: string; atualizadoEm: string }[]; categorias: { slug: string; ultima: string }[]; doSite?: { path: string; atualizadoEm: string }[] },
): string {
  let saida = xml;
  for (const s of o.doSite ?? []) saida = trocarLastmod(saida, `${SITE_URL}${s.path}`, s.atualizadoEm);
  const datas = [...o.posts.map((p) => p.atualizadoEm), ...(o.doSite ?? []).map((s) => s.atualizadoEm)];
  if (datas.length) {
    const ultimo = datas.sort().at(-1)!;
    // O /blog/ só sobe de data: nunca volta para antes da data que o build deu.
    const m = /<url><loc>[^<]*\/blog\/<\/loc><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/.exec(saida);
    if (!m || ultimo.slice(0, 10) > m[1]) saida = trocarLastmod(saida, `${SITE_URL}/blog/`, ultimo);
  }
  const novos = [
    ...o.posts.map((p) => URL_SITEMAP(`${SITE_URL}/blog/${p.slug}/`, p.atualizadoEm, '0.6')),
    ...o.categorias.map((c) => URL_SITEMAP(`${SITE_URL}/blog/categoria/${c.slug}/`, c.ultima, '0.4')),
  ].join('\n');
  return novos ? saida.replace('</urlset>', `${novos}\n</urlset>`) : saida;
}

/** O RSS do blog (posts do Rankeando e o post antigo do site), do mais novo ao mais velho, no máximo 30. `path` é o caminho de cada post. */
export function feedXml(posts: { path: string; titulo: string; descricao: string; publicadoEm: string; categoria: string | null }[]): string {
  const itens = [...posts]
    .sort((a, b) => Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm))
    .slice(0, 30)
    .map(
      (p) =>
        `<item><title>${esc(p.titulo)}</title><link>${SITE_URL}${esc(p.path)}</link><guid isPermaLink="true">${SITE_URL}${esc(p.path)}</guid><pubDate>${new Date(p.publicadoEm).toUTCString()}</pubDate><description>${esc(p.descricao)}</description>${p.categoria ? `<category>${esc(p.categoria)}</category>` : ''}</item>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Blog da ${esc(SITE_NAME)}</title><link>${SITE_URL}/blog/</link><atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/><description>Guias práticos para comprar e vender máquinas industriais usadas com segurança.</description><language>pt-BR</language>\n${itens}\n</channel></rss>\n`;
}
