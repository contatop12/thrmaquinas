// Testes do Worker da THR: o que ele já fazia antes do blog (POST /api/lead) e o roteamento do blog que não depende de HTMLRewriter:
// /p12-kit/* fechado a visitantes, redirecionamentos, /blog/, sitemap e post antigo iguais ao build enquanto não há posts do Rankeando
// (ou o D1 falha), feed e sitemap com a troca de conteúdo, cache de leitura. As páginas montadas com HTMLRewriter são conferidas com `wrangler dev`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/worker/index';
import { assinarCorpo } from '../src/worker/p12/assinatura';
import { chaveDoCache, comCache, limparCaches, TTL_FALHA_MS, TTL_MS } from '../src/worker/p12/cache';
import { servirSite } from '../src/worker/p12/site';
import { buscarDoKit, POST_DO_SITE } from './fixtures';

const HOST = 'https://thrmaquinas.com.br';

/** Um D1 de mentira: responde `linhas` (por pedaço do SQL) a cada consulta; sem pedaço que bata, vazio. */
function banco(linhas: Record<string, unknown[]> = {}): D1Database {
  const stmt = (sql: string) => {
    const resultado = Object.entries(linhas).find(([pedaco]) => sql.includes(pedaco))?.[1] ?? [];
    const s = { bind: () => s, all: async () => ({ results: resultado }), first: async () => null, run: async () => ({}) };
    return s;
  };
  return { prepare: stmt, batch: async () => [] } as unknown as D1Database;
}
function bancoQueFalha(): D1Database {
  return { prepare: () => { throw new Error('D1 fora'); }, batch: async () => { throw new Error('D1 fora'); } } as unknown as D1Database;
}

const BLOG_ESTATICO = '<!doctype html><html><body><h1>Blog estático do build</h1></body></html>';
const SITEMAP = `<urlset><url><loc>${HOST}/blog/</loc><lastmod>2026-12-01</lastmod><priority>0.6</priority></url><url><loc>${HOST}${POST_DO_SITE.path}</loc><lastmod>2026-12-08</lastmod><priority>0.6</priority></url></urlset>`;

function ambiente(db: D1Database, extra: Record<string, unknown> = {}) {
  const pedidos: string[] = [];
  const ASSETS = {
    fetch: async (req: Request) => {
      const { pathname } = new URL(req.url);
      pedidos.push(pathname);
      if (pathname.startsWith('/p12-kit/') && pathname !== '/p12-kit/modelo/') return buscarDoKit(pathname);
      if (pathname === '/p12-kit/modelo/') return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
      if (pathname === '/blog/') return new Response(BLOG_ESTATICO, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (pathname === POST_DO_SITE.path) return new Response('post estático', { status: 200, headers: { 'content-type': 'text/html' } });
      if (pathname === '/sitemap.xml') return new Response(SITEMAP, { status: 200, headers: { 'content-type': 'application/xml' } });
      if (pathname === '/feed.xml') return new Response('feed estático', { status: 200, headers: { 'content-type': 'application/rss+xml' } });
      if (pathname === '/p12-nao-existe/') return new Response('nao achei', { status: 404, headers: { 'content-type': 'text/html' } });
      return new Response('arquivo', { status: 200 });
    },
  } as unknown as Fetcher;
  return { env: { ASSETS, DB: db, ...extra }, pedidos };
}

const troca = { id_no_site: `site:${POST_DO_SITE.slug}`, titulo: 'Guia novo', conteudo_html: '<p>x</p>', conteudo_markdown: 'x', seo_titulo: '', seo_descricao: 'Resumo novo', seo_palavra_chave: '', faq_jsonld: null, atualizado_em: '2026-12-15T10:00:00.000Z' };

describe('roteamento do blog', () => {
  beforeEach(async () => {
    await limparCaches();
  });

  it('os dados e o modelo do build (/p12-kit/*) são 404 para visitantes', async () => {
    const { env } = ambiente(banco());
    for (const caminho of ['/p12-kit/modelo/', '/p12-kit/config.json', '/p12-kit/posts.json', '/p12-kit/']) {
      const r = await servirSite(new Request(`${HOST}${caminho}`), env);
      expect(r.status, caminho).toBe(404);
    }
  });

  it('/blog sem a barra vai para /blog/ (301), e o que não é post sob /blog/ é 404', async () => {
    const { env } = ambiente(banco());
    const r = await servirSite(new Request(`${HOST}/blog?page=2`), env);
    expect(r.status).toBe(301);
    expect(r.headers.get('location')).toBe('/blog/?page=2');
    expect((await servirSite(new Request(`${HOST}/blog/nao-existe/`), env)).status).toBe(404);
    expect((await servirSite(new Request(`${HOST}/blog/a/b/c/`), env)).status).toBe(404);
    expect((await servirSite(new Request(`${HOST}/blog/categoria/maquinas/`), env)).status).toBe(404); // sem a categoria no D1, não há página
    const semBarra = await servirSite(new Request(`${HOST}/blog/categoria/maquinas`), env);
    expect(semBarra.status).toBe(301);
    expect(semBarra.headers.get('location')).toBe('/blog/categoria/maquinas/');
    const post = await servirSite(new Request(`${HOST}/blog/meu-post`), ambiente(banco()).env);
    expect(post.status).toBe(404); // sem post com esse slug (nem antigo), não há para onde ir
  });

  it('sem nenhum post do Rankeando o /blog/, o sitemap e o post antigo saem exatamente como o build fez', async () => {
    const { env } = ambiente(banco());
    const blog = await servirSite(new Request(`${HOST}/blog/`), env);
    expect(blog.status).toBe(200);
    expect(await blog.text()).toBe(BLOG_ESTATICO);
    expect(await (await servirSite(new Request(`${HOST}/sitemap.xml`), env)).text()).toBe(SITEMAP);
    const antigo = await servirSite(new Request(`${HOST}${POST_DO_SITE.path}`), env);
    expect(await antigo.text()).toBe('post estático');
    // sem a barra: quem trata a barra é o arquivo estático (auto-trailing-slash)
    const semBarra = await servirSite(new Request(`${HOST}${POST_DO_SITE.path.slice(0, -1)}`), env);
    expect(semBarra.status).toBe(200);
  });

  it('com o D1 fora o /blog/, o sitemap, o feed e o post antigo continuam estáticos', async () => {
    const { env } = ambiente(bancoQueFalha());
    expect(await (await servirSite(new Request(`${HOST}/blog/`), env)).text()).toBe(BLOG_ESTATICO);
    expect(await (await servirSite(new Request(`${HOST}/sitemap.xml`), env)).text()).toBe(SITEMAP);
    expect(await (await servirSite(new Request(`${HOST}${POST_DO_SITE.path}`), env)).text()).toBe('post estático');
    const feed = await servirSite(new Request(`${HOST}/feed.xml`), env);
    expect(await feed.text()).toBe('feed estático'); // o feed.xml que o build gerou só com o post do build
  });

  it('o feed lista o post antigo do site e, com a troca de conteúdo, o título novo dele', async () => {
    const { env } = ambiente(banco());
    const feed = await servirSite(new Request(`${HOST}/feed.xml`), env);
    expect(feed.headers.get('content-type')).toContain('application/rss+xml');
    const xml = await feed.text();
    expect(xml).toContain(`<link>${HOST}${POST_DO_SITE.path}</link>`);
    expect(xml).toContain(POST_DO_SITE.title);
    await limparCaches();
    const trocado = ambiente(banco({ p12_substituicoes: [troca] }));
    const xml2 = await (await servirSite(new Request(`${HOST}/feed.xml`), trocado.env)).text();
    expect(xml2).toContain('<title>Guia novo</title>');
    expect(xml2).toContain('<description>Resumo novo</description>');
  });

  it('a troca de conteúdo do post antigo muda o lastmod dele e o do /blog/ no sitemap', async () => {
    const { env } = ambiente(banco({ p12_substituicoes: [troca] }));
    const xml = await (await servirSite(new Request(`${HOST}/sitemap.xml`), env)).text();
    expect(xml).toContain(`<loc>${HOST}${POST_DO_SITE.path}</loc><lastmod>2026-12-15</lastmod>`);
    expect(xml).toContain(`<loc>${HOST}/blog/</loc><lastmod>2026-12-15</lastmod>`);
    expect(xml.match(/<loc>/g)).toHaveLength(2); // nenhuma URL repetida
  });

  it('só GET e HEAD passam pelo blog; outros métodos seguem para os arquivos estáticos', async () => {
    const { env, pedidos } = ambiente(banco());
    expect((await servirSite(new Request(`${HOST}/blog/`, { method: 'POST' }), env)).status).toBe(200);
    expect(pedidos).toEqual(['/blog/']);
  });
});

describe('Worker: /api/lead e /api/p12/webhook', () => {
  const lead = (corpo: unknown, extra: RequestInit = {}) =>
    new Request(`${HOST}/api/lead`, { method: 'POST', headers: { 'content-type': 'application/json', origin: HOST }, body: JSON.stringify(corpo), ...extra });
  const ctx = (): ExecutionContext => ({ waitUntil: () => {}, passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;
  const base = { nome: 'Maria Souza', telefone: '(11) 91234-5678', formulario: 'contato', campos: { Mensagem: 'Quero vender um torno' }, pagina: '/contato/' };

  afterEach(() => vi.unstubAllGlobals());

  it('POST /api/lead segue como antes: valida, limpa e repassa o lead ao webhook do n8n', async () => {
    const enviados: { url: string; corpo: Record<string, any> }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      enviados.push({ url, corpo: JSON.parse(init.body as string) });
      return new Response('ok');
    });
    const { env } = ambiente(banco(), { LEAD_WEBHOOK_URL: 'https://n8n.exemplo/webhook/x' });
    const ok = await worker.fetch(lead(base), env as never, ctx());
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    expect(enviados).toHaveLength(1);
    expect(enviados[0].url).toBe('https://n8n.exemplo/webhook/x');
    expect(enviados[0].corpo).toMatchObject({ site: 'thrmaquinas', formulario: 'contato', nome: 'Maria Souza', telefone: '(11) 91234-5678' });
    // robô (campo oculto), telefone inválido, link no texto, outro método e origem de outro site
    expect(await (await worker.fetch(lead({ ...base, website: 'x' }), env as never, ctx())).json()).toEqual({ ok: true });
    expect((await worker.fetch(lead({ ...base, telefone: '123' }), env as never, ctx())).status).toBe(422);
    expect(await (await worker.fetch(lead({ ...base, campos: { Mensagem: 'veja https://spam.com' } }), env as never, ctx())).json()).toEqual({ ok: true });
    expect(enviados).toHaveLength(1);
    expect((await worker.fetch(new Request(`${HOST}/api/lead`), env as never, ctx())).status).toBe(405);
    expect((await worker.fetch(lead(base, { headers: { 'content-type': 'application/json', origin: 'https://outro.com' } }), env as never, ctx())).status).toBe(403);
  });

  it('outras rotas /api/* são 404 e o webhook do Rankeando sem a chave configurada é 503', async () => {
    const { env } = ambiente(banco());
    expect((await worker.fetch(new Request(`${HOST}/api/outra`), env as never, ctx())).status).toBe(404);
    const semChave = await worker.fetch(new Request(`${HOST}/api/p12/webhook`, { method: 'POST', body: '{}' }), env as never, ctx());
    expect(semChave.status).toBe(503);
    expect(((await semChave.json()) as { erro: string }).erro).toBe('nao_configurado');
  });

  it('o webhook responde ao ping assinado (RANKEANDO_WEBHOOK_SECRET ou, sem ela, P12_WEBHOOK_SECRET) e recusa a assinatura errada', async () => {
    const corpo = JSON.stringify({ evento: 'ping', contrato: 1, desafio: 'abc' });
    const t = Math.floor(Date.now() / 1000);
    const pedido = async (segredo: string) =>
      new Request(`${HOST}/api/p12/webhook`, { method: 'POST', headers: { 'X-Rankeando-Evento': 'ping', 'X-Rankeando-Assinatura': await assinarCorpo(segredo, t, corpo) }, body: corpo });
    const { env } = ambiente(banco(), { RANKEANDO_WEBHOOK_SECRET: 'segredo-novo' });
    const ok = await worker.fetch(await pedido('segredo-novo'), env as never, ctx());
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, desafio: 'abc', contrato: 3 });
    expect((await worker.fetch(await pedido('outro'), env as never, ctx())).status).toBe(401);
    const antigo = ambiente(banco(), { P12_WEBHOOK_SECRET: 'segredo-antigo' });
    expect((await worker.fetch(await pedido('segredo-antigo'), antigo.env as never, ctx())).status).toBe(200);
  });
});

describe('cache de leitura', () => {
  beforeEach(async () => {
    await limparCaches();
  });

  it('lê o banco uma vez dentro do TTL e de novo depois dele, e limparCaches esquece tudo', async () => {
    let t = 1_000;
    let leituras = 0;
    const ler = async () => ++leituras;
    const get = () => comCache<number>('trocas', ler, () => {}, 0, () => t);
    expect(await get()).toBe(1);
    t += TTL_MS - 1;
    expect(await get()).toBe(1);
    t += 2;
    expect(await get()).toBe(2);
    await limparCaches();
    expect(await get()).toBe(3);
  });

  it('falha do banco devolve o vazio, avisa, e só tenta de novo depois de 10 s', async () => {
    let t = 1_000;
    let tentativas = 0;
    const erros: unknown[] = [];
    const get = () => comCache<number[]>('trocas', async () => { tentativas++; throw new Error('D1 fora'); }, (e) => erros.push(e), [], () => t);
    expect(await get()).toEqual([]);
    expect(await get()).toEqual([]);
    expect(tentativas).toBe(1);
    t += TTL_FALHA_MS + 1;
    await get();
    expect(tentativas).toBe(2);
    expect(erros).toHaveLength(2);
  });

  it('a chave da Cache API é interna ao domínio do site e nunca uma página', () => {
    expect(chaveDoCache('trocas')).toBe('https://thrmaquinas.com.br/__p12-cache/trocas-v1');
  });
});
