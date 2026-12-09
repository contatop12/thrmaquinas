// As páginas do blog que passam pelo Worker. Tudo o que não é do blog sai do jeito que o build fez (arquivos estáticos):
//   /blog/                   lista paginada: os posts do Rankeando (D1) e o post antigo do site (arquivo do build), do mais novo ao mais velho.
//                            Sem nenhum post do Rankeando (e sem troca de conteúdo), sai o /blog/ estático do build.
//   /blog/<slug>/            um post do Rankeando
//   /blog/categoria/<slug>/  uma categoria (404 sem post)
//   /<slug-do-post-antigo>/  o post que o site já tinha: estático, até o Rankeando trocar o conteúdo dele (post.substituir)
//   /sitemap.xml, /feed.xml  o sitemap do build com os posts do Rankeando e as categorias; o feed do blog
//   /p12-kit/*               os dados e o modelo de página do build: nenhum visitante os vê (404)
// Se o D1 ou o modelo falharem, sai a página estática do build (lista, sitemap, feed e post antigo) ou "indisponível" (as páginas só do Rankeando).
import { SITE_NAME, SITE_URL, readingMinutes } from './constantes';
import { comCache } from './cache';
import { SLUG, type PostP12 } from './contrato';
import { prepararConteudo } from './conteudo';
import { montarPagina } from './pagina';
import {
  comTrocaNoCartao, comTrocaNoPost, comTrocaNoResumo, idDoIndice, postDoSiteComTroca, trocaDoPublisher, trocasPorId, urlDoPostDoPublisher,
  type DadosDoPostDoSite, type FonteDoSite, type IndiceDoSite,
} from './posts';
import {
  cartaoHtml, familiaDaCategoria, feedXml, grafoDeLista, metaDoPost, mioloDaLista, mioloDoPost, paginacaoHtml, sitemapMesclado,
  POR_PAGINA, type CartaoDeLista, type ChipDeCategoria, type Passo,
} from './render';
import { D1Store, type CategoriaComPosts, type Resumo, type Substituicao } from './store';

export type SiteEnv = { ASSETS: Fetcher; DB: D1Database };

type Kit = { maquinas: string };

const asset = (env: SiteEnv, origin: string, path: string) => env.ASSETS.fetch(new Request(new URL(path, origin)));
const log = (message: string, e: unknown) => console.error({ message, error: e instanceof Error ? e.message : String(e) });
// Sem cache no navegador: um slug antigo pode virar outro post depois.
const redirect = (location: string) => new Response(null, { status: 301, headers: { location, 'cache-control': 'no-cache' } });
/** A página 404 do site (not_found_handling), com o status 404. */
const naoExiste = (env: SiteEnv, origin: string) => asset(env, origin, '/p12-nao-existe/');

/** Slugs de uma só parte que o blog usa para outra coisa: um post do Rankeando não pode tomá-los. */
const RESERVADOS = new Set(['categoria', 'page']);

// O kit só muda com um deploy, e um deploy começa isolates novos.
let kitDoDeploy: Kit | null = null;
async function carregarKit(env: SiteEnv, origin: string): Promise<Kit> {
  if (kitDoDeploy) return kitDoDeploy;
  const r = await asset(env, origin, '/p12-kit/config.json');
  if (!r.ok) throw new Error(`kit do Rankeando indisponível (${r.status})`);
  kitDoDeploy = (await r.json()) as Kit;
  return kitDoDeploy;
}

/**
 * Os posts que o site já tinha (escritos no código, hoje um só): o build os grava em /p12-kit/posts.json (índice) e em /p12-kit/dados/<slug>.json
 * (corpo e SEO). `buscar` lê um arquivo do build (em produção, o binding ASSETS; nos testes, um objeto em memória). O índice é lido uma vez por fonte.
 */
export function fonteDoSite(buscar: (caminho: string) => Promise<Response>): FonteDoSite {
  let indice: Promise<IndiceDoSite[]> | undefined;
  return {
    indice: () =>
      (indice ??= buscar('/p12-kit/posts.json').then(async (r) => {
        if (!r.ok) throw new Error(`índice dos posts do site indisponível (${r.status})`);
        return (await r.json()) as IndiceDoSite[];
      })),
    dados: async (slug) => {
      if (!SLUG.test(slug)) return null;
      const r = await buscar(`/p12-kit/dados/${slug}.json`);
      return r.ok ? ((await r.json()) as DadosDoPostDoSite) : null;
    },
  };
}
/** Os posts do site em produção: lidos do binding de assets. */
export const fonteDoEnv = (env: SiteEnv, origin: string) => fonteDoSite((caminho) => asset(env, origin, caminho));

/** As categorias fixas do site (as dos posts que ele já tinha), para `categorias.listar`. */
export const categoriasDoSite = (site: FonteDoSite) => async (): Promise<{ slug: string; nome: string }[]> => {
  const vistas = new Map<string, string>();
  for (const p of await site.indice()) if (p.primary && p.categoriaNome) vistas.set(p.primary, p.categoriaNome);
  return [...vistas].map(([slug, nome]) => ({ slug, nome }));
};
/** Verdadeiro quando o slug já é de uma rota do blog ou de um post do site (um post do Rankeando não pode tomá-lo). */
export const slugDoSite = (site: FonteDoSite) => async (slug: string) => RESERVADOS.has(slug) || (await site.indice()).some((p) => p.slug === slug);

/** O que uma requisição precisa mais de uma vez: as trocas, lidas no máximo uma vez. */
type Contexto = { request: Request; env: SiteEnv; url: URL; site: FonteDoSite; trocas: () => Promise<Substituicao[]> };
function contexto(request: Request, env: SiteEnv): Contexto {
  const url = new URL(request.url);
  let lidas: Promise<Substituicao[]> | undefined;
  return {
    request, env, url,
    site: fonteDoEnv(env, url.origin),
    // Em cache (isolate 60 s, depois a Cache API do colo, depois o D1). Com o D1 fora, nada é trocado e nada é guardado.
    trocas: () => (lidas ??= comCache<Substituicao[]>('trocas', () => new D1Store(env.DB).substituicoes(), (e) => log('p12: trocas indisponíveis, o site sai sem elas', e), [])),
  };
}

/** Uma página montada a partir de outra, com os cabeçalhos dessa outra (_headers: segurança e cache). */
function pagina(corpo: string, modelo: Response, request: Request, extra: Record<string, string> = {}): Response {
  const headers = new Headers(modelo.headers);
  for (const h of ['content-length', 'content-encoding', 'etag', 'last-modified']) headers.delete(h);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(request.method === 'HEAD' ? null : corpo, { status: 200, headers });
}

const indisponivel = () =>
  new Response('Página temporariamente indisponível. Tente de novo em instantes.', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' },
  });

/** Os posts do Rankeando como as páginas os mostram: com a troca, se tiverem. */
async function lerPublisher(c: Contexto, store: D1Store) {
  const [brutos, categorias, trocas] = await Promise.all([store.resumos(), store.categorias(), c.trocas()]);
  const mapa = trocasPorId(trocas);
  const resumos: Resumo[] = brutos.map((r) => comTrocaNoResumo(r, trocaDoPublisher(mapa, r.id)));
  const cartoes = async (ids: string[]) => (await store.cartoes(ids)).map((x) => comTrocaNoCartao(x, trocaDoPublisher(mapa, x.id)));
  return { resumos, categorias, mapa, cartoes, trocas };
}

// ----------------------------------------------------------------------- a lista única: Rankeando + post antigo

/** Um item da lista do blog, antes de virar cartão: de onde vem e o que a ordem e os filtros precisam saber. */
export type ItemDaLista =
  | { origem: 'publisher'; id: string; slug: string; publicadoEm: string; categoria: string | null }
  | { origem: 'site'; id: string; slug: string; publicadoEm: string; categoria: string | null; entrada: IndiceDoSite };

/** Os posts do Rankeando e os do site, juntos, do mais novo ao mais velho (empate pelo slug). Um post do Rankeando de slug igual ao de um post do site não aparece. */
export function listaUnica(resumos: Resumo[], doSite: IndiceDoSite[]): ItemDaLista[] {
  const slugsDoSite = new Set(doSite.map((p) => p.slug));
  const itens: ItemDaLista[] = [
    ...doSite.map((e): ItemDaLista => ({ origem: 'site', id: idDoIndice(e), slug: e.slug, publicadoEm: new Date(e.date).toISOString(), categoria: e.primary ?? e.categories?.[0] ?? null, entrada: e })),
    ...resumos.filter((r) => !slugsDoSite.has(r.slug)).map((r): ItemDaLista => ({ origem: 'publisher', id: r.id, slug: r.slug, publicadoEm: r.publicadoEm, categoria: r.categoria })),
  ];
  return itens.sort((a, b) => (a.publicadoEm < b.publicadoEm ? 1 : a.publicadoEm > b.publicadoEm ? -1 : a.slug < b.slug ? -1 : 1));
}

/** Os cartões de uma página da lista, na ordem dela: o do Rankeando vem do D1 (com a troca), o do site vem do índice do build (com a troca). */
export async function cartoesDaPagina(
  itens: ItemDaLista[],
  cartoesDoD1: (ids: string[]) => Promise<Awaited<ReturnType<D1Store['cartoes']>>>,
  trocas: Map<string, Substituicao>,
): Promise<CartaoDeLista[]> {
  const doD1 = new Map((await cartoesDoD1(itens.flatMap((i) => (i.origem === 'publisher' ? [i.id] : [])))).map((x) => [x.id, x]));
  return itens.flatMap((i): CartaoDeLista[] => {
    if (i.origem === 'publisher') {
      const x = doD1.get(i.id);
      return x ? [{ href: `/blog/${x.slug}/`, titulo: x.titulo, resumo: x.resumo, publicadoEm: x.publicadoEm, capa: x.capa, minutos: x.minutos }] : [];
    }
    const e = i.entrada;
    const t = trocas.get(i.id) ?? null;
    return [{
      href: e.path, titulo: t?.titulo ?? e.title, resumo: t?.seoDescricao || e.resumo || '', publicadoEm: i.publicadoEm, capa: e.capa ?? null,
      minutos: t?.conteudoMarkdown ? readingMinutes(t.conteudoMarkdown) : (e.minutos ?? 2),
    }];
  });
}

/** Soma os posts do site às contagens das categorias do Rankeando (a categoria do post do site conta no chip e na página dela). */
export function comPostsDoSite(categorias: CategoriaComPosts[], doSite: IndiceDoSite[]): CategoriaComPosts[] {
  return categorias.map((c) => ({ ...c, posts: c.posts + doSite.filter((p) => (p.primary ?? p.categories?.[0]) === c.slug).length }));
}

/** Categorias que têm post (a própria ou alguma filha), para os chips. A mãe conta os posts das filhas. */
export function chipsDasCategorias(categorias: CategoriaComPosts[]): ChipDeCategoria[] {
  return categorias
    .filter((c) => !c.pai)
    .map((c) => ({ slug: c.slug, nome: c.nome, posts: familiaDaCategoria(categorias, c.slug).reduce((n, s) => n + (categorias.find((x) => x.slug === s)?.posts ?? 0), 0) }))
    .filter((c) => c.posts > 0);
}

/** Lê o número da página (?page=N): 1 sem o parâmetro, 0 quando é inválido. */
function numeroDaPagina(url: URL): number {
  const bruto = url.searchParams.get('page');
  return bruto === null ? 1 : /^[1-9]\d{0,3}$/.test(bruto) ? Number(bruto) : 0;
}

const RSS = `<link rel="alternate" type="application/rss+xml" title="Blog da ${SITE_NAME}" href="/feed.xml">`;
const NOME_DO_BLOG = 'Blog da THR Máquinas';
const TEXTO_DO_BLOG = 'Guias práticos para comprar e vender máquinas industriais usadas com segurança.';

/** O texto da página 2 em diante diz qual é a página. */
const comPagina = (texto: string, numero: number) => (numero > 1 ? `${texto} Página ${numero}.` : texto);

// ---------------------------------------------------------------------------------------------------- /blog/

async function servirBlog(c: Contexto): Promise<Response> {
  const { env, url, request } = c;
  try {
    const [modelo, indice, publisher] = await Promise.all([asset(env, url.origin, '/p12-kit/modelo/'), c.site.indice(), lerPublisher(c, new D1Store(env.DB))]);
    // Nada do Rankeando e nenhuma troca: o /blog/ estático do build, exatamente como era.
    if (!publisher.resumos.length && !publisher.trocas.length) return await env.ASSETS.fetch(request);
    if (!modelo.ok) throw new Error(`modelo de página respondeu ${modelo.status}`);
    const base = await modelo.text();
    const categorias = comPostsDoSite(publisher.categorias, indice);
    const itens = listaUnica(publisher.resumos, indice);
    const paginas = Math.ceil(itens.length / POR_PAGINA);
    const numero = numeroDaPagina(url);
    if (!numero || numero > paginas) return await naoExiste(env, url.origin);
    const cs = await cartoesDaPagina(itens.slice((numero - 1) * POR_PAGINA, numero * POR_PAGINA), publisher.cartoes, publisher.mapa);
    const trilha: Passo[] = [{ name: 'Blog' }];
    const urlBlog = `${SITE_URL}/blog/`;
    const descricao = comPagina('Dicas, guias e novidades sobre compra e venda de máquinas industriais usadas: inspeção, avaliação, negociação e documentação.', numero);
    const html = await montarPagina({
      modelo: base,
      titulo: numero > 1 ? `Blog THR Máquinas, página ${numero} | Máquinas industriais usadas` : 'Blog THR Máquinas | Dicas sobre máquinas industriais usadas',
      descricao,
      url: numero > 1 ? `${urlBlog}?page=${numero}` : urlBlog,
      canonico: urlBlog,
      ogTipo: 'website',
      cabecaExtra: `<script type="application/ld+json">${grafoDeLista({ url: urlBlog, nome: NOME_DO_BLOG, descricao, trilha })}</script>${RSS}`,
      miolo: mioloDaLista({
        trilha, titulo: NOME_DO_BLOG, texto: TEXTO_DO_BLOG,
        chips: chipsDasCategorias(categorias), totalGeral: itens.length, categoriaAtual: null,
        cartoes: cs.map((x, i) => cartaoHtml(x, { eager: i === 0 })), paginacao: paginacaoHtml('/blog/', numero, paginas),
      }),
    });
    return pagina(html, modelo, request);
  } catch (e) {
    log('p12: /blog/ indisponível, sai a lista estática', e);
    return env.ASSETS.fetch(request);
  }
}

// -------------------------------------------------------------------------------- /blog/categoria/<slug>/

async function servirCategoria(c: Contexto, slug: string): Promise<Response> {
  const { env, url, request } = c;
  try {
    const [indice, publisher] = await Promise.all([c.site.indice(), lerPublisher(c, new D1Store(env.DB))]);
    const categorias = comPostsDoSite(publisher.categorias, indice);
    const categoria = categorias.find((x) => x.slug === slug);
    const todos = listaUnica(publisher.resumos, indice);
    const familia = new Set(familiaDaCategoria(categorias, slug));
    const daCategoria = todos.filter((i) => i.categoria && familia.has(i.categoria));
    if (!categoria || !daCategoria.length) return await naoExiste(env, url.origin);
    const paginas = Math.ceil(daCategoria.length / POR_PAGINA);
    const numero = numeroDaPagina(url);
    if (!numero || numero > paginas) return await naoExiste(env, url.origin);
    const modelo = await asset(env, url.origin, '/p12-kit/modelo/');
    if (!modelo.ok) throw new Error(`modelo de página respondeu ${modelo.status}`);
    const cs = await cartoesDaPagina(daCategoria.slice((numero - 1) * POR_PAGINA, numero * POR_PAGINA), publisher.cartoes, publisher.mapa);
    const mae = categoria.pai ? categorias.find((x) => x.slug === categoria.pai && !x.pai) : undefined;
    const path = `/blog/categoria/${slug}/`;
    const trilha: Passo[] = [{ name: 'Blog', path: '/blog/' }, ...(mae ? [{ name: mae.nome, path: `/blog/categoria/${mae.slug}/` }] : []), { name: categoria.nome }];
    const descricao = comPagina(categoria.descricao?.trim() || `${categoria.nome}: textos do blog da THR Máquinas sobre máquinas industriais usadas.`, numero);
    const html = await montarPagina({
      modelo: await modelo.text(),
      titulo: `${categoria.nome}${numero > 1 ? `, página ${numero}` : ''} | Blog THR Máquinas`,
      descricao,
      url: numero > 1 ? `${SITE_URL}${path}?page=${numero}` : SITE_URL + path,
      canonico: SITE_URL + path,
      ogTipo: 'website',
      cabecaExtra: `<script type="application/ld+json">${grafoDeLista({ url: SITE_URL + path, nome: `${categoria.nome} | Blog THR Máquinas`, descricao, trilha })}</script>${RSS}`,
      miolo: mioloDaLista({
        trilha, titulo: categoria.nome,
        texto: categoria.descricao?.trim() || `${daCategoria.length} ${daCategoria.length === 1 ? 'texto' : 'textos'} sobre ${categoria.nome.toLowerCase()}.`,
        chips: chipsDasCategorias(categorias), totalGeral: todos.length, categoriaAtual: mae ? mae.slug : slug,
        cartoes: cs.map((x, i) => cartaoHtml(x, { eager: i === 0 })), paginacao: paginacaoHtml(path, numero, paginas),
      }),
    });
    return pagina(html, modelo, request);
  } catch (e) {
    log('p12: categoria do blog indisponível', e);
    return indisponivel();
  }
}

// --------------------------------------------------------------------------------------- /blog/<slug>/

type CategoriaDaPagina = { href: string; nome: string; mae?: { href: string; nome: string } | null } | null;

/** Monta a página de um post (do Rankeando, ou o post antigo do site com o conteúdo trocado) a partir do modelo do build. */
async function paginaDePost(c: Contexto, o: { post: PostP12; url: string; trilha: Passo[]; categoria: CategoriaDaPagina }): Promise<Response> {
  const { env, url, request } = c;
  const [modelo, kit] = await Promise.all([asset(env, url.origin, '/p12-kit/modelo/'), carregarKit(env, url.origin)]);
  if (!modelo.ok) throw new Error(`modelo de página respondeu ${modelo.status}`);
  const final = o.post;
  const opcoes = {
    post: final,
    conteudo: await prepararConteudo(final.conteudo_html),
    url: o.url,
    trilha: o.trilha,
    categoria: o.categoria,
    autorNome: final.assinatura?.nome ?? final.autor,
  };
  const m = metaDoPost(opcoes);
  const cat = o.categoria;
  const extra =
    `<meta property="article:published_time" content="${final.publicado_em}"><meta property="article:modified_time" content="${final.atualizado_em}">` +
    (cat ? `<meta property="article:section" content="${cat.nome.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">` : '') +
    m.jsonld + RSS;
  const html = await montarPagina({
    modelo: await modelo.text(),
    titulo: final.seo.titulo,
    descricao: m.descricao,
    url: o.url,
    canonico: m.canonico,
    ogTipo: 'article',
    imagem: m.imagem ? { url: m.imagem, alt: final.capa?.alt || final.titulo } : null,
    cabecaExtra: extra,
    miolo: mioloDoPost({ ...opcoes, maquinas: kit.maquinas }),
  });
  return pagina(html, modelo, request);
}

/** O post do Rankeando em /blog/<slug>/, um 301 até ele (slug antigo ou endereço sem a barra: `canonico` falso), ou null. */
async function servirPost(c: Contexto, slug: string, canonico: boolean): Promise<Response | null> {
  const { env, url } = c;
  const store = new D1Store(env.DB);
  let post: Awaited<ReturnType<D1Store['post']>>;
  try {
    post = await store.post(slug);
    if (!post) {
      const atual = await store.slugAtualDoAntigo(slug);
      return atual ? redirect(`/blog/${atual}/${url.search}`) : null;
    }
  } catch (e) {
    log('p12: consulta do post do Rankeando falhou', e);
    return null;
  }
  if (!canonico) return redirect(`/blog/${slug}/${url.search}`);
  try {
    const final = comTrocaNoPost(post, trocaDoPublisher(trocasPorId(await c.trocas()), post.id));
    const cat = final.categoria;
    const trilha: Passo[] = [
      { name: 'Blog', path: '/blog/' },
      ...(cat?.pai && cat.pai_nome ? [{ name: cat.pai_nome, path: `/blog/categoria/${cat.pai}/` }] : []),
      ...(cat ? [{ name: cat.nome, path: `/blog/categoria/${cat.slug}/` }] : []),
      { name: final.titulo },
    ];
    return await paginaDePost(c, {
      post: final,
      url: urlDoPostDoPublisher(slug),
      trilha,
      categoria: cat ? { href: `/blog/categoria/${cat.slug}/`, nome: cat.nome, mae: cat.pai && cat.pai_nome ? { href: `/blog/categoria/${cat.pai}/`, nome: cat.pai_nome } : null } : null,
    });
  } catch (e) {
    log('p12: post do Rankeando indisponível', e);
    return indisponivel();
  }
}

// ------------------------------------------------------------------- o post que o site já tinha

/** O post antigo do site no endereço dele: estático, a não ser que o Rankeando tenha trocado o conteúdo (post.substituir); aí a página é montada com a troca. Null se o endereço não é de um post do site. */
async function servirPostDoSite(c: Contexto): Promise<Response | null> {
  const { env, url, request } = c;
  let indice: IndiceDoSite[];
  try {
    indice = await c.site.indice();
  } catch (e) {
    log('p12: índice dos posts do site indisponível, sai o post estático', e);
    return env.ASSETS.fetch(request);
  }
  const caminho = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  const entrada = indice.find((p) => p.path === caminho);
  if (!entrada) return null;
  try {
    const troca = (await c.trocas()).find((t) => t.idNoSite === idDoIndice(entrada));
    if (!troca) return await env.ASSETS.fetch(request);
    if (caminho !== url.pathname) return redirect(`${caminho}${url.search}`);
    const dados = await c.site.dados(entrada.slug);
    if (!dados) throw new Error(`dados do post ${entrada.slug} indisponíveis`);
    const post = postDoSiteComTroca(dados, idDoIndice(entrada), troca, null);
    return await paginaDePost(c, { post, url: SITE_URL + entrada.path, trilha: [{ name: 'Blog', path: '/blog/' }, { name: post.titulo }], categoria: null });
  } catch (e) {
    log('p12: post do site com troca indisponível, sai o estático', e);
    return env.ASSETS.fetch(request);
  }
}

// ------------------------------------------------------------------------------------ sitemap e feed

async function servirSitemap(c: Contexto): Promise<Response> {
  const { env, request } = c;
  try {
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 200) return res;
    const [indice, { resumos, categorias, mapa }] = await Promise.all([c.site.indice(), lerPublisher(c, new D1Store(env.DB))]);
    const comTotais = comPostsDoSite(categorias, indice);
    const itens = listaUnica(resumos, indice);
    const atualizadoEm = (i: ItemDaLista) => (i.origem === 'publisher' ? (resumos.find((r) => r.id === i.id)?.atualizadoEm ?? i.publicadoEm) : (mapa.get(i.id)?.atualizadoEm ?? i.entrada.updated ?? i.entrada.date));
    const ultima = (slug: string) => {
      const familia = new Set(familiaDaCategoria(comTotais, slug));
      return itens.filter((i) => i.categoria && familia.has(i.categoria)).map((i) => new Date(atualizadoEm(i)).toISOString()).sort().at(-1) ?? null;
    };
    const xml = sitemapMesclado(await res.text(), {
      posts: itens.flatMap((i) => (i.origem === 'publisher' ? [{ slug: i.slug, atualizadoEm: atualizadoEm(i) }] : [])),
      // O post antigo do site com conteúdo trocado: a data da troca é o novo lastmod dele
      doSite: indice.flatMap((p) => { const t = mapa.get(idDoIndice(p)); return t ? [{ path: p.path, atualizadoEm: t.atualizadoEm }] : []; }),
      categorias: comTotais.flatMap((x) => { const u = x.posts ? ultima(x.slug) : null; return u ? [{ slug: x.slug, ultima: u }] : []; }),
    });
    return pagina(xml, res, request);
  } catch (e) {
    log('p12: sitemap sem os posts do Rankeando (arquivo estático)', e);
    return env.ASSETS.fetch(request);
  }
}

async function servirFeed(c: Contexto): Promise<Response> {
  const { env, request } = c;
  try {
    const [indice, { resumos, categorias, mapa }] = await Promise.all([c.site.indice(), lerPublisher(c, new D1Store(env.DB))]);
    const nomeDe = (slug: string | null) => (slug ? (categorias.find((x) => x.slug === slug)?.nome ?? null) : null);
    const itens = listaUnica(resumos, indice).map((i) => {
      if (i.origem === 'site') {
        const t = mapa.get(i.id);
        return { path: i.entrada.path, titulo: t?.titulo ?? i.entrada.title, descricao: t?.seoDescricao || i.entrada.resumo || '', publicadoEm: i.publicadoEm, categoria: i.entrada.categoriaNome ?? null };
      }
      const r = resumos.find((x) => x.id === i.id)!;
      return { path: `/blog/${r.slug}/`, titulo: r.titulo, descricao: r.resumo, publicadoEm: r.publicadoEm, categoria: nomeDe(r.categoria) };
    });
    return new Response(request.method === 'HEAD' ? null : feedXml(itens), { status: 200, headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
  } catch (e) {
    log('p12: feed sem os posts do Rankeando (arquivo estático)', e);
    return env.ASSETS.fetch(request);
  }
}

// -------------------------------------------------------------------------------------------- roteador

export async function servirSite(request: Request, env: SiteEnv): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);
  const c = contexto(request, env);
  const { pathname } = c.url;
  try {
    // Os dados e o modelo do build não são de nenhum visitante
    if (pathname.startsWith('/p12-kit/') || pathname === '/p12-kit') return await naoExiste(env, c.url.origin);
    if (pathname === '/blog') return redirect(`/blog/${c.url.search}`);
    if (pathname === '/blog/') return await servirBlog(c);
    if (pathname === '/sitemap.xml') return await servirSitemap(c);
    if (pathname === '/feed.xml') return await servirFeed(c);

    const cat = /^\/blog\/categoria\/([^/]+)(\/?)$/.exec(pathname);
    if (cat && SLUG.test(cat[1])) return cat[2] === '/' ? await servirCategoria(c, cat[1]) : redirect(`${pathname}/${c.url.search}`);

    const post = /^\/blog\/([^/]+?)(\/?)$/.exec(pathname);
    if (post && SLUG.test(post[1]) && !RESERVADOS.has(post[1])) {
      const r = await servirPost(c, post[1], post[2] === '/');
      if (r) return r;
    }
    // Qualquer outro endereço sob /blog/ (sem post, sem slug antigo): a página 404 do site
    if (pathname.startsWith('/blog/')) return await naoExiste(env, c.url.origin);
    // O post antigo do site (endereço da raiz) só passa por aqui para a troca de conteúdo; sem troca, sai o arquivo estático.
    return (await servirPostDoSite(c)) ?? (await env.ASSETS.fetch(request));
  } catch (e) {
    log('p12: erro no Worker, sai a página estática', e);
    return env.ASSETS.fetch(request);
  }
}
