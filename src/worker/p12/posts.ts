// Posts do blog como o contrato v3 do Rankeando os vê (`posts.listar`, `post.ler`, `post.substituir`, `post.restaurar`): os do próprio site
// (escritos no código, pré-renderizados no build: dados em /p12-kit/, ver build/lib/kit.ts) e os do Rankeando (D1), numa lista só, cada um com
// um `id_no_site` estável (p12/ids.ts). Uma troca (tabela p12_substituicoes) vale aqui e nas páginas (site.ts): o original nunca é editado.
import { SITE_URL, readingMinutes } from './constantes';
import type { PostP12 } from './contrato';
import { idDoPostDoPublisher, idDoPostDoSite } from './ids';
import type { Cartao, P12Store, Resumo, Substituicao } from './store';

export type { DadosDoPostDoSite, IndiceDoSite } from './tipos-do-site';
import type { DadosDoPostDoSite, IndiceDoSite } from './tipos-do-site';
export interface FonteDoSite {
  indice(): Promise<IndiceDoSite[]>;
  dados(slug: string): Promise<DadosDoPostDoSite | null>;
}

/** Um post do blog, de qualquer origem, como o `posts.listar` o mostra (com a troca já aplicada, se houver). */
export type Entrada = {
  idNoSite: string;
  slug: string;
  /** Endereço público completo (https). */
  url: string;
  titulo: string;
  publicadoEm: string;
  atualizadoEm: string;
  categoriaSlug: string | null;
  /** O id do Rankeando de um post que ele publicou; null num post do site. */
  origem: string | null;
  tipo: 'site' | 'publisher';
  troca: Substituicao | null;
};

/** Endereço de um post do Rankeando (o do contrato: /blog/<slug>/). */
export const urlDoPostDoPublisher = (slug: string) => `${SITE_URL}/blog/${slug}/`;
export const urlDoPostDoSite = (path: string) => `${SITE_URL}${path}`;
const iso = (s: string) => new Date(s).toISOString();

export const idDoIndice = (p: IndiceDoSite) => p.id ?? idDoPostDoSite(p.slug);

/** Todos os posts do blog, do mais novo ao mais velho (empate pelo `id_no_site`). Um post do Rankeando cujo slug o site tomou depois não está no site, então fica de fora. */
export async function entradas(store: P12Store, site: FonteDoSite): Promise<Entrada[]> {
  const [indice, resumos, trocas] = await Promise.all([site.indice(), store.resumos(), store.substituicoes()]);
  const porId = new Map(trocas.map((t) => [t.idNoSite, t]));
  const slugsDoSite = new Set(indice.map((p) => p.slug));
  const doSite = indice.map((p): Entrada => {
    const id = idDoIndice(p);
    const t = porId.get(id) ?? null;
    return {
      idNoSite: id, slug: p.slug, url: urlDoPostDoSite(p.path), titulo: t?.titulo ?? p.title, publicadoEm: iso(p.date), atualizadoEm: t?.atualizadoEm ?? iso(p.updated ?? p.date),
      categoriaSlug: p.primary ?? p.categories?.[0] ?? null, origem: null, tipo: 'site', troca: t,
    };
  });
  const doPublisher = resumos
    .filter((r) => !slugsDoSite.has(r.slug))
    .map((r): Entrada => {
      const id = idDoPostDoPublisher(r.id);
      const t = porId.get(id) ?? null;
      return {
        idNoSite: id, slug: r.slug, url: urlDoPostDoPublisher(r.slug), titulo: t?.titulo ?? r.titulo, publicadoEm: iso(r.publicadoEm), atualizadoEm: t?.atualizadoEm ?? iso(r.atualizadoEm),
        categoriaSlug: r.categoria, origem: r.id, tipo: 'publisher', troca: t,
      };
    });
  return [...doSite, ...doPublisher].sort((a, b) => (a.publicadoEm < b.publicadoEm ? 1 : a.publicadoEm > b.publicadoEm ? -1 : a.idNoSite < b.idNoSite ? -1 : a.idNoSite > b.idNoSite ? 1 : 0));
}

// ------------------------------------------------------------------------------------------ posts.listar

const MAX_RESPOSTA_LISTA = 60_000;
/** O cursor diz onde o último post da página está na ordem: a data de publicação e o id dele. */
const cursorDe = (e: Entrada) => {
  const bytes = new TextEncoder().encode(`${e.publicadoEm}|${e.idNoSite}`);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
function lerCursor(c: string): { publicadoEm: string; idNoSite: string } | null {
  try {
    const bin = atob(c.replace(/-/g, '+').replace(/_/g, '/'));
    const texto = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
    const i = texto.indexOf('|');
    return i > 0 && !Number.isNaN(Date.parse(texto.slice(0, i))) && texto.slice(0, i) === new Date(texto.slice(0, i)).toISOString() ? { publicadoEm: texto.slice(0, i), idNoSite: texto.slice(i + 1) } : null;
  } catch {
    return null;
  }
}

export type PedidoDeLista = { limite: number; cursor: string | null; desde: number | null; ate: number | null };
export type PaginaDePosts = { posts: Record<string, unknown>[]; total: number; proximo_cursor: string | null };

/** Uma página da lista, ou null para um cursor que este site não deu. */
export function paginaDePosts(todas: Entrada[], q: PedidoDeLista): PaginaDePosts | null {
  const janela = todas.filter((e) => {
    const t = Date.parse(e.publicadoEm);
    return (q.desde === null || t >= q.desde) && (q.ate === null || t <= q.ate);
  });
  let inicio = 0;
  if (q.cursor !== null) {
    const c = lerCursor(q.cursor);
    if (!c) return null;
    // Primeiro post depois do que o cursor nomeia: mais velho, ou da mesma data com id maior.
    inicio = janela.findIndex((e) => e.publicadoEm < c.publicadoEm || (e.publicadoEm === c.publicadoEm && e.idNoSite > c.idNoSite));
    if (inicio < 0) inicio = janela.length;
  }
  let fim = Math.min(inicio + q.limite, janela.length);
  const item = (e: Entrada) => ({
    id_no_site: e.idNoSite, slug: e.slug, url: e.url, titulo: e.titulo, publicado_em: e.publicadoEm, atualizado_em: e.atualizadoEm,
    categoria_slug: e.categoriaSlug, origem: e.origem,
  });
  let posts = janela.slice(inicio, fim).map(item);
  // A resposta não pode passar de 64 KB: uma página de títulos enormes é cortada (o cursor aponta para depois do último post dado).
  while (posts.length > 1 && JSON.stringify(posts).length > MAX_RESPOSTA_LISTA) {
    fim--;
    posts = posts.slice(0, -1);
  }
  return { posts, total: janela.length, proximo_cursor: fim < janela.length && fim > inicio ? cursorDe(janela[fim - 1]) : null };
}

// ----------------------------------------------------------------------------------------- post.ler

/** O que `post.ler` responde (ao lado de `ok`): o post como o site o mostra hoje, com a troca aplicada. */
export type PostLido = {
  id_no_site: string;
  slug: string;
  url: string;
  titulo: string;
  conteudo_html: string;
  publicado_em: string;
  atualizado_em: string;
  conteudo_markdown: string;
  seo: { titulo: string; descricao: string; palavra_chave: string };
  faq_jsonld: Record<string, unknown> | null;
  capa?: { url: string; alt: string };
};

/** A entrada com este `id_no_site`, ou null (o id não está no site). */
export const acharEntrada = (todas: Entrada[], idNoSite: string) => todas.find((e) => e.idNoSite === idNoSite) ?? null;

/** O post de uma entrada como o `post.ler` o dá, ou null quando faltam os dados (os dados do build de um post do site, a linha do D1). */
export async function lerPostDaEntrada(e: Entrada, store: P12Store, site: FonteDoSite): Promise<PostLido | null> {
  const t = e.troca;
  if (e.tipo === 'site') {
    const d = await site.dados(e.slug);
    if (!d) return null;
    return {
      id_no_site: e.idNoSite, slug: e.slug, url: e.url, titulo: t?.titulo ?? d.title,
      conteudo_html: t ? t.conteudoHtml : d.html, publicado_em: iso(d.date), atualizado_em: t?.atualizadoEm ?? iso(d.updated),
      conteudo_markdown: t ? t.conteudoMarkdown : d.markdown,
      seo: { titulo: t?.seoTitulo || d.seoTitle || d.title, descricao: t?.seoDescricao || d.seoDescription || d.excerpt, palavra_chave: t?.seoPalavraChave ?? '' },
      faq_jsonld: t ? t.faqJsonld : (d.faq_jsonld ?? null),
      capa: d.capa,
    };
  }
  const reg = await store.porId(e.origem!);
  const p = reg ? await store.post(reg.slug) : null;
  if (!p) return null;
  const q = comTrocaNoPost(p, t);
  return {
    id_no_site: e.idNoSite, slug: q.slug, url: urlDoPostDoPublisher(q.slug), titulo: q.titulo, conteudo_html: q.conteudo_html, publicado_em: q.publicado_em,
    atualizado_em: q.atualizado_em, conteudo_markdown: q.conteudo_markdown,
    seo: { titulo: q.seo.titulo, descricao: q.seo.descricao, palavra_chave: q.seo.palavra_chave ?? '' },
    faq_jsonld: q.faq_jsonld, ...(q.capa ? { capa: q.capa } : {}),
  };
}

// ------------------------------------------------------------------- a troca, aplicada

/** Um post do Rankeando com a troca (se houver) no lugar do conteúdo, do SEO e do FAQ. Slug, datas, categoria, capa e autor ficam. */
export function comTrocaNoPost(p: PostP12, t: Substituicao | null | undefined): PostP12 {
  if (!t) return p;
  return {
    ...p,
    titulo: t.titulo,
    resumo: t.seoDescricao || p.resumo,
    conteudo_html: t.conteudoHtml,
    conteudo_markdown: t.conteudoMarkdown,
    seo: { ...p.seo, titulo: t.seoTitulo || p.seo.titulo, descricao: t.seoDescricao || p.seo.descricao, palavra_chave: t.seoPalavraChave || p.seo.palavra_chave },
    faq_jsonld: t.faqJsonld,
    atualizado_em: t.atualizadoEm,
  };
}

export function comTrocaNoResumo(r: Resumo, t: Substituicao | null | undefined): Resumo {
  return t ? { ...r, titulo: t.titulo, resumo: t.seoDescricao || r.resumo, atualizadoEm: t.atualizadoEm } : r;
}

export function comTrocaNoCartao(c: Cartao, t: Substituicao | null | undefined): Cartao {
  return t ? { ...c, titulo: t.titulo, resumo: t.seoDescricao || c.resumo, minutos: t.conteudoMarkdown ? readingMinutes(t.conteudoMarkdown) : c.minutos } : c;
}

/** As trocas por `id_no_site`. */
export const trocasPorId = (trocas: Substituicao[]) => new Map(trocas.map((t) => [t.idNoSite, t]));

/** A troca de um post do Rankeando (id do D1), se ele tiver uma. */
export const trocaDoPublisher = (trocas: Map<string, Substituicao>, idDoPost: string) => trocas.get(idDoPostDoPublisher(idDoPost)) ?? null;

/**
 * Um post do site como o modelo de post do Rankeando o renderiza (a página dele quando há troca): conteúdo, título e SEO da troca sobre a data,
 * o autor, a capa e a categoria do próprio site. Campo de SEO vazio mantém o do original (o título do próprio site ganha o sufixo de sempre).
 */
export function postDoSiteComTroca(d: DadosDoPostDoSite, idNoSite: string, t: Substituicao, categoria: { slug: string; nome: string } | null): PostP12 {
  const descricao = t.seoDescricao || d.seoDescription || d.excerpt;
  return {
    id: idNoSite,
    slug: d.slug,
    titulo: t.titulo,
    resumo: descricao,
    conteudo_html: t.conteudoHtml,
    conteudo_markdown: t.conteudoMarkdown,
    capa: d.capa,
    seo: { titulo: t.seoTitulo || d.seoTitle || d.title, descricao, palavra_chave: t.seoPalavraChave || null, canonical: null },
    faq_jsonld: t.faqJsonld,
    autor: d.author,
    publicado_em: iso(d.date),
    atualizado_em: t.atualizadoEm,
    categoria: categoria ? { slug: categoria.slug, nome: categoria.nome, descricao: null, pai: null } : null,
    assinatura: null,
  };
}
