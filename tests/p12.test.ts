// Testes do recebimento do Rankeando (contrato v3) no site da THR: os quatro vetores de assinatura, todos os eventos, entrega repetida,
// códigos de erro, o post antigo do site (posts.listar, post.ler, post.substituir, post.restaurar) e as partes puras das páginas.
// Nada de rede nem de Cloudflare. As páginas montadas com HTMLRewriter são conferidas no teste local com `wrangler dev` (ver README),
// porque HTMLRewriter só existe no Worker.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assinarCorpo, VETOR_DE_TESTE, verificarAssinatura } from '../src/worker/p12/assinatura';
import { lerEvento } from '../src/worker/p12/contrato';
import { categoriasDoSite, chipsDasCategorias, comPostsDoSite, cartoesDaPagina, fonteDoSite, listaUnica, slugDoSite } from '../src/worker/p12/site';
import {
  cartaoHtml, caixaAssinatura, chipsHtml, dataBr, familiaDaCategoria, feedXml, grafoDeLista, metaDoPost, mioloDaLista, mioloDoPost, paginacaoHtml, sitemapMesclado,
  sumarioHtml, trilhaHtml,
} from '../src/worker/p12/render';
import { handleP12Webhook, type Dependencias } from '../src/worker/p12/webhook';
import { buscarDoKit, ID_DO_POST_DO_SITE, POST_DO_SITE, kit } from './fixtures';
import { MemoriaStore } from './memoria';

const SEGREDO = 'chave-de-teste-do-recebimento';
const AGORA = 1_800_000_000;
const URL_WEBHOOK = 'https://thrmaquinas.com.br/api/p12/webhook';
const site = fonteDoSite(buscarDoKit);

function deps(store = new MemoriaStore(), extra: Partial<Dependencias> = {}): Dependencias {
  return { segredo: SEGREDO, store, site, slugDoSite: slugDoSite(site), categoriasDoSite: categoriasDoSite(site), agora: AGORA, ...extra };
}

async function enviar(d: Dependencias, evento: string, corpo: unknown, entrega: string, { t = AGORA, segredo = SEGREDO } = {}) {
  const texto = JSON.stringify(corpo);
  const req = new Request(URL_WEBHOOK, {
    method: 'POST',
    headers: { 'X-Rankeando-Evento': evento, 'X-Rankeando-Entrega': entrega, 'X-Rankeando-Assinatura': await assinarCorpo(segredo, t, texto) },
    body: texto,
  });
  const res = await handleP12Webhook(req, d);
  return { status: res.status, corpo: (await res.json()) as Record<string, any> };
}

const post = (extra: Record<string, unknown> = {}) => ({
  id: 'art_1', slug: 'meu-post', titulo: 'Meu post', resumo: 'Resumo', conteudo_html: '<p>Corpo</p>', conteudo_markdown: 'Corpo', capa: null,
  seo: { titulo: 'Meu post | THR', descricao: 'Descrição do post', palavra_chave: 'post', canonical: null }, faq_jsonld: null, autor: 'Equipe THR',
  publicado_em: '2026-11-01T12:00:00.000Z', atualizado_em: '2026-11-01T12:00:00.000Z', categoria: null, ...extra,
});
const publicar = (p: Record<string, unknown> = {}) => ({ evento: 'post.publicar', contrato: 2, post: post(p) });
const trocaDe = (id: string, extra: Record<string, unknown> = {}) => ({
  evento: 'post.substituir', contrato: 3, id_no_site: id, atualizado_em: '2026-11-10T10:00:00.000Z',
  post: { titulo: 'Título novo', conteudo_html: '<p>Novo</p>', conteudo_markdown: 'Novo', seo: { titulo: '', descricao: 'Descrição nova', palavra_chave: '' }, faq_jsonld: null, ...extra },
});

// ------------------------------------------------------------------------------------------ os exemplos do pacote

type Exemplo = { chave_de_teste: string; cabecalhos: Record<string, string>; corpo: string; resposta_esperada: Record<string, any> };
const exemplo = (nome: string): Exemplo => JSON.parse(readFileSync(join(import.meta.dirname, 'exemplos', `${nome}.json`), 'utf8'));
const tDoExemplo = (e: Exemplo) => Number(/^t=(\d+),/.exec(e.cabecalhos['X-Rankeando-Assinatura'])![1]);

/** Envia o exemplo do pacote como está (cabeçalhos e corpo exatos), com o `t` dele como "agora". */
async function enviarExemplo(store: MemoriaStore, nome: string) {
  const e = exemplo(nome);
  const d = deps(store, { agora: tDoExemplo(e), segredo: e.chave_de_teste });
  const res = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', headers: e.cabecalhos, body: e.corpo }), d);
  return { status: res.status, corpo: (await res.json()) as Record<string, any>, esperado: e.resposta_esperada };
}

describe('assinatura', () => {
  it('bate com o vetor do pacote e recusa corpo alterado ou horário fora de 5 minutos', async () => {
    expect(await verificarAssinatura(VETOR_DE_TESTE.segredo, VETOR_DE_TESTE.cabecalho, VETOR_DE_TESTE.corpo, VETOR_DE_TESTE.t)).toBe('ok');
    expect(await verificarAssinatura(VETOR_DE_TESTE.segredo, VETOR_DE_TESTE.cabecalho, VETOR_DE_TESTE.corpo + ' ', VETOR_DE_TESTE.t)).toBe('assinatura_invalida');
    expect(await verificarAssinatura(VETOR_DE_TESTE.segredo, VETOR_DE_TESTE.cabecalho, VETOR_DE_TESTE.corpo, VETOR_DE_TESTE.t + 301)).toBe('fora_do_horario');
    expect(await verificarAssinatura(VETOR_DE_TESTE.segredo, 'lixo', VETOR_DE_TESTE.corpo, VETOR_DE_TESTE.t)).toBe('formato');
  });

  it('os quatro vetores do Rankeando (fixtures/assinaturas.json) conferem, com acento, corpo vazio e chave real', async () => {
    const vetores = JSON.parse(readFileSync(join(import.meta.dirname, 'assinaturas.json'), 'utf8')) as { nome: string; chave: string; t: number; corpo: string; assinatura: string }[];
    expect(vetores).toHaveLength(4);
    for (const v of vetores) {
      expect(await assinarCorpo(v.chave, v.t, v.corpo), v.nome).toBe(`t=${v.t},v1=${v.assinatura}`);
      expect(await verificarAssinatura(v.chave, `t=${v.t},v1=${v.assinatura}`, v.corpo, v.t), v.nome).toBe('ok');
      expect(await verificarAssinatura(v.chave, `t=${v.t},v1=${v.assinatura}`, v.corpo + 'x', v.t), v.nome).toBe('assinatura_invalida');
    }
  });

  it('todos os exemplos do pacote têm a assinatura certa para a chave de teste', async () => {
    for (const nome of ['ping', 'categorias', 'categorias-listar', 'categorias-remover', 'posts-listar', 'post-ler', 'post-substituir', 'post-restaurar', 'post-publicar', 'post-publicar-com-assinatura', 'post-remover']) {
      const e = exemplo(nome);
      expect(await verificarAssinatura(e.chave_de_teste, e.cabecalhos['X-Rankeando-Assinatura'], e.corpo, tDoExemplo(e)), nome).toBe('ok');
    }
  });

  it('o ping assinado devolve o desafio, o contrato 3 e os seis recursos; assinatura errada ou horário velho é 401; sem segredo é 503', async () => {
    const d = deps();
    const ok = await enviar(d, 'ping', { evento: 'ping', contrato: 1, desafio: 'abc' }, 'ping-1');
    expect(ok.status).toBe(200);
    expect(ok.corpo).toEqual({ ok: true, desafio: 'abc', contrato: 3, recursos: ['categorias.listar', 'categorias.mesclar', 'posts.listar', 'post.ler', 'post.substituir', 'post.restaurar'] });
    const errada = await enviar(d, 'ping', { evento: 'ping', contrato: 1, desafio: 'abc' }, 'ping-2', { segredo: 'outra-chave' });
    expect(errada.status).toBe(401);
    expect(errada.corpo.erro).toBe('assinatura_invalida');
    const velha = await enviar(d, 'ping', { evento: 'ping', contrato: 1, desafio: 'abc' }, 'ping-3', { t: AGORA - 400 });
    expect(velha.status).toBe(401);
    expect(velha.corpo.erro).toBe('fora_do_horario');
    const semSegredo = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', body: '{}' }), { ...deps(), segredo: undefined });
    expect(semSegredo.status).toBe(503);
    expect(((await semSegredo.json()) as { erro: string }).erro).toBe('nao_configurado');
    const get = await handleP12Webhook(new Request(URL_WEBHOOK), deps());
    expect(get.status).toBe(405);
  });

  it('o ping é uma leitura: não é guardado e a mesma entrega com outro desafio devolve o desafio novo', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    const a = await enviar(d, 'ping', { evento: 'ping', contrato: 1, desafio: 'primeiro' }, 'ping-igual');
    const b = await enviar(d, 'ping', { evento: 'ping', contrato: 1, desafio: 'segundo' }, 'ping-igual');
    expect(a.corpo.desafio).toBe('primeiro');
    expect(b.corpo.desafio).toBe('segundo');
    expect(store.entregas.size).toBe(0);
    // Sem o cabeçalho de entrega o ping continua respondendo (só os eventos que gravam o exigem)
    const texto = JSON.stringify({ evento: 'ping', contrato: 1, desafio: 'sem-entrega' });
    const res = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', headers: { 'X-Rankeando-Evento': 'ping', 'X-Rankeando-Assinatura': await assinarCorpo(SEGREDO, AGORA, texto) }, body: texto }), d);
    expect(res.status).toBe(200);
  });

  it('a assinatura é conferida antes de qualquer outra coisa, inclusive do ping e de um corpo que nem é JSON', async () => {
    const d = deps();
    const res = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', headers: { 'X-Rankeando-Evento': 'ping', 'X-Rankeando-Entrega': 'x' }, body: 'nao e json' }), d);
    expect(res.status).toBe(401);
    // assinado e ainda assim inválido: aí sim é corpo_invalido
    const texto = 'nao e json';
    const certo = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', headers: { 'X-Rankeando-Entrega': 'y', 'X-Rankeando-Assinatura': await assinarCorpo(SEGREDO, AGORA, texto) }, body: texto }), d);
    expect(certo.status).toBe(400);
    expect(((await certo.json()) as { erro: string }).erro).toBe('corpo_invalido');
  });
});

describe('exemplos do pacote, na ordem do contrato', () => {
  it('cada evento responde o que o exemplo espera (a url do post.publicar é a da THR) e repetir a entrega devolve a mesma resposta', async () => {
    const store = new MemoriaStore();
    const igual = (r: Awaited<ReturnType<typeof enviarExemplo>>) => expect(r.corpo).toEqual(r.esperado);

    igual(await enviarExemplo(store, 'ping'));
    // Passo 9: "bastidores" é criada direto no banco do site antes do evento categorias; a lista mescla e ela tem de continuar lá
    store.categoriasPorSlug.set('bastidores', { slug: 'bastidores', nome: 'Bastidores', descricao: null, pai: null, ordem: 0 });
    igual(await enviarExemplo(store, 'categorias'));
    const lista = await enviarExemplo(store, 'categorias-listar');
    expect(lista.status).toBe(200);
    expect(Object.keys(lista.corpo)).toEqual(['categorias']);
    const slugs = lista.corpo.categorias.map((c: { slug: string }) => c.slug);
    // as do exemplo, a criada no banco e a categoria do post antigo do site ("Máquinas")
    expect(slugs).toEqual(expect.arrayContaining(['internet-e-wi-fi', 'wi-fi-em-casa', 'bastidores', 'maquinas']));
    igual(await enviarExemplo(store, 'categorias-remover'));
    const depois = (await enviarExemplo(store, 'categorias-listar')).corpo.categorias.map((c: { slug: string }) => c.slug);
    expect(depois).toContain('bastidores');
    expect(depois).not.toContain('wi-fi-em-casa');

    // posts.listar do exemplo pede a janela de 2026 até 31/10: o post antigo do site (2024) fica de fora; os ids do exemplo não existem aqui (404)
    const posts = await enviarExemplo(store, 'posts-listar');
    expect(posts.status).toBe(200);
    expect(posts.corpo).toEqual({ ok: true, posts: [], total: 0, proximo_cursor: null });
    for (const nome of ['post-ler', 'post-substituir', 'post-restaurar']) {
      const r = await enviarExemplo(store, nome);
      expect(r.status, nome).toBe(404);
      expect(r.corpo, nome).toEqual({ ok: false, erro: 'nao_encontrado', mensagem: 'post não existe' });
    }

    const a = await enviarExemplo(store, 'post-publicar');
    expect(a.status).toBe(200);
    expect(a.corpo).toEqual({ ok: true, url: 'https://thrmaquinas.com.br/blog/como-escolher-um-plano-de-internet/' });
    const repetido = await enviarExemplo(store, 'post-publicar');
    expect(repetido.corpo).toEqual(a.corpo);

    const b = await enviarExemplo(store, 'post-publicar-com-assinatura');
    expect(b.corpo).toEqual({ ok: true, url: 'https://thrmaquinas.com.br/blog/como-cuidar-do-pelo-do-seu-cao/' });
    expect((await store.post('como-cuidar-do-pelo-do-seu-cao'))?.assinatura?.nome).toBe('Dra. Ana Exemplo');

    igual(await enviarExemplo(store, 'post-remover'));
    expect(await store.post('como-escolher-um-plano-de-internet')).toBeNull();
    igual(await enviarExemplo(store, 'post-remover'));
  });
});

describe('eventos', () => {
  it('post.publicar grava, repete a mesma resposta na entrega repetida e recusa slug de rota do blog e de post do site (409)', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    const a = await enviar(d, 'post.publicar', publicar(), 'art_1:1');
    expect(a.status).toBe(200);
    expect(a.corpo.url).toBe('https://thrmaquinas.com.br/blog/meu-post/');
    expect((await store.post('meu-post'))?.titulo).toBe('Meu post');
    // Entrega repetida: a mesma resposta, mesmo com um corpo diferente, e nada é gravado
    const b = await enviar(d, 'post.publicar', publicar({ titulo: 'Outro' }), 'art_1:1');
    expect(b).toEqual(a);
    expect((await store.post('meu-post'))?.titulo).toBe('Meu post');
    const emUso = await enviar(d, 'post.publicar', publicar({ id: 'art_2', slug: 'categoria' }), 'art_2:1');
    expect(emUso.status).toBe(409);
    expect(emUso.corpo.erro).toBe('slug_em_uso');
    expect(emUso.corpo.mensagem).toBe('slug já usado por um post do site');
    const doSite = await enviar(d, 'post.publicar', publicar({ id: 'art_5', slug: POST_DO_SITE.slug }), 'art_5:1');
    expect(doSite.status).toBe(409);
    expect(doSite.corpo.mensagem).toBe('slug já usado por um post do site');
    const outroDono = await enviar(d, 'post.publicar', publicar({ id: 'art_3', slug: 'meu-post' }), 'art_3:1');
    expect(outroDono.status).toBe(409);
    expect(outroDono.corpo.mensagem).toBe('slug já usado por outro post do Rankeando');
  });

  it('uma versão mais velha que a do site é ignorada com sucesso, e sem o cabeçalho de entrega o pedido é recusado (400)', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    await enviar(d, 'post.publicar', publicar({ titulo: 'Novo', atualizado_em: '2026-11-05T12:00:00.000Z' }), 'art_1:2');
    const velha = await enviar(d, 'post.publicar', publicar({ titulo: 'Velho', atualizado_em: '2026-11-02T12:00:00.000Z' }), 'art_1:1');
    expect(velha.status).toBe(200);
    expect((await store.post('meu-post'))?.titulo).toBe('Novo');
    const texto = JSON.stringify(publicar());
    const res = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', headers: { 'X-Rankeando-Assinatura': await assinarCorpo(SEGREDO, AGORA, texto) }, body: texto }), d);
    expect(res.status).toBe(400);
  });

  it('mudar o slug guarda o antigo para o 301 e post.remover apaga', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    await enviar(d, 'post.publicar', publicar(), 'art_1:1');
    await enviar(d, 'post.publicar', publicar({ slug: 'slug-novo', atualizado_em: '2026-11-02T12:00:00.000Z' }), 'art_1:2');
    expect(await store.slugAtualDoAntigo('meu-post')).toBe('slug-novo');
    const r = await enviar(d, 'post.remover', { evento: 'post.remover', contrato: 2, post: { id: 'art_1' } }, 'art_1:remover');
    expect(r.status).toBe(200);
    expect(await store.post('slug-novo')).toBeNull();
  });

  it('categorias mescla (nunca apaga), categorias.listar traz as do banco e as do site, e categorias.remover apaga só as pedidas', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    const cat = (slug: string, extra: Record<string, unknown> = {}) => ({ slug, nome: slug.toUpperCase(), descricao: null, ordem: 0, atualizado_em: '2026-11-01T00:00:00.000Z', ...extra });
    await enviar(d, 'categorias', { evento: 'categorias', contrato: 2, modo: 'mesclar', atualizado_em: '2026-11-01T00:00:00.000Z', categorias: [cat('receitas'), cat('historia', { ordem: 1 })] }, 'categorias:1');
    await enviar(d, 'categorias', { evento: 'categorias', contrato: 2, modo: 'mesclar', atualizado_em: '2026-11-02T00:00:00.000Z', categorias: [cat('bastidores', { ordem: 2, pai: 'historia' })] }, 'categorias:2');
    const r = await enviar(d, 'categorias.listar', { evento: 'categorias.listar', contrato: 2 }, 'categorias.listar:1:a');
    expect(r.status).toBe(200);
    // as do banco, em ordem, e depois a fixa do site (a do post antigo)
    expect(r.corpo.categorias.map((c: { slug: string }) => c.slug)).toEqual(['receitas', 'historia', 'bastidores', 'maquinas']);
    expect(r.corpo.categorias[2].pai).toBe('historia');
    expect(r.corpo.categorias[3]).toMatchObject({ slug: 'maquinas', nome: 'Máquinas', pai: null });
    const rem = await enviar(d, 'categorias.remover', { evento: 'categorias.remover', contrato: 2, slugs: ['bastidores', 'nao-existe'] }, 'categorias.remover:1');
    expect(rem.corpo).toEqual({ ok: true });
    const depois = await enviar(d, 'categorias.listar', { evento: 'categorias.listar', contrato: 2 }, 'categorias.listar:1:b');
    expect(depois.corpo.categorias.map((c: { slug: string }) => c.slug)).toEqual(['receitas', 'historia', 'maquinas']);
  });

  it('posts.listar junta o post antigo do site e os do D1, do mais novo ao mais velho, pagina com cursor e respeita desde/ate', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    await enviar(d, 'post.publicar', publicar(), 'art_1:1');
    await enviar(d, 'post.publicar', publicar({ id: 'art_3', slug: 'terceiro', publicado_em: '2026-11-05T12:00:00.000Z', atualizado_em: '2026-11-05T12:00:00.000Z' }), 'art_3:1');
    await enviar(d, 'post.publicar', publicar({ id: 'art_4', slug: 'quarto', publicado_em: '2026-11-03T12:00:00.000Z', atualizado_em: '2026-11-03T12:00:00.000Z' }), 'art_4:1');
    const p1 = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 2 }, 'posts.listar:1:a');
    expect(p1.corpo.posts.map((p: { id_no_site: string }) => p.id_no_site)).toEqual(['rk:art_3', 'rk:art_4']);
    expect(p1.corpo.total).toBe(4);
    expect(p1.corpo.posts[0].origem).toBe('art_3');
    expect(p1.corpo.posts[0].url).toBe('https://thrmaquinas.com.br/blog/terceiro/');
    const p2 = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 2, cursor: p1.corpo.proximo_cursor }, 'posts.listar:1:b');
    expect(p2.corpo.posts.map((p: { id_no_site: string }) => p.id_no_site)).toEqual(['rk:art_1', ID_DO_POST_DO_SITE]);
    expect(p2.corpo.proximo_cursor).toBeNull();
    // o post antigo: id estável, URL da raiz (a do WordPress), categoria e origem nula
    expect(p2.corpo.posts[1]).toEqual({
      id_no_site: ID_DO_POST_DO_SITE, slug: POST_DO_SITE.slug, url: `https://thrmaquinas.com.br${POST_DO_SITE.path}`, titulo: POST_DO_SITE.title,
      publicado_em: '2024-07-17T19:30:55.000Z', atualizado_em: POST_DO_SITE.updated, categoria_slug: 'maquinas', origem: null,
    });
    const janela = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 50, desde: '2026-11-04T00:00:00Z' }, 'posts.listar:1:c');
    expect(janela.corpo.total).toBe(1);
    const soAntigo = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 50, ate: '2025-01-01T00:00:00Z' }, 'posts.listar:1:e');
    expect(soAntigo.corpo.posts.map((p: { id_no_site: string }) => p.id_no_site)).toEqual([ID_DO_POST_DO_SITE]);
    const ruim = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 2, cursor: 'lixo' }, 'posts.listar:1:d');
    expect(ruim.status).toBe(400);
  });

  it('post.ler, post.substituir e post.restaurar de um post do Rankeando: a troca vale, o original volta, e um id que o site não tem é 404', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    await enviar(d, 'post.publicar', publicar(), 'art_1:1');
    const id = 'rk:art_1';
    const original = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: id }, 'post.ler:1:a');
    expect(original.status).toBe(200);
    expect(original.corpo.conteudo_html).toBe('<p>Corpo</p>');
    const s = await enviar(d, 'post.substituir', trocaDe(id), `substituir:${id}:h1`);
    expect(s).toMatchObject({ status: 200, corpo: { ok: true, url: 'https://thrmaquinas.com.br/blog/meu-post/' } });
    const lido = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: id }, 'post.ler:1:b');
    expect(lido.corpo.titulo).toBe('Título novo');
    expect(lido.corpo.conteudo_html).toBe('<p>Novo</p>');
    expect(lido.corpo.atualizado_em).toBe('2026-11-10T10:00:00.000Z');
    expect(lido.corpo.seo.titulo).toBe('Meu post | THR'); // vazio quer dizer "use o do original"
    expect(lido.corpo.seo.descricao).toBe('Descrição nova');
    const lista = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 5 }, 'posts.listar:2:a');
    expect(lista.corpo.posts[0].titulo).toBe('Título novo');
    expect(lista.corpo.posts[0].slug).toBe('meu-post');
    const r = await enviar(d, 'post.restaurar', { evento: 'post.restaurar', contrato: 3, id_no_site: id, atualizado_em: '2026-11-11T10:00:00.000Z' }, `restaurar:${id}:h2`);
    expect(r.status).toBe(200);
    const volta = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: id }, 'post.ler:1:c');
    expect(volta.corpo.titulo).toBe('Meu post');
    const outra = await enviar(d, 'post.restaurar', { evento: 'post.restaurar', contrato: 3, id_no_site: id, atualizado_em: '2026-11-11T10:00:00.000Z' }, `restaurar:${id}:h3`);
    expect(outra.status).toBe(200);
    // Um novo post.publicar apaga a troca
    await enviar(d, 'post.substituir', trocaDe(id), `substituir:${id}:h4`);
    await enviar(d, 'post.publicar', publicar({ titulo: 'Republicado', atualizado_em: '2026-11-12T12:00:00.000Z' }), 'art_1:3');
    expect(store.trocas.size).toBe(0);
    const naoTem = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: 'site:nao-existe' }, 'post.ler:1:d');
    expect(naoTem.status).toBe(404);
    expect(naoTem.corpo.erro).toBe('nao_encontrado');
  });

  it('o post antigo do site: post.ler devolve o que a página mostra (texto, FAQ, capa, SEO), a troca vale em todo lugar e o restaurar traz o original de volta', async () => {
    const store = new MemoriaStore();
    const d = deps(store);
    const original = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: ID_DO_POST_DO_SITE }, 'post.ler:s:a');
    expect(original.status).toBe(200);
    expect(original.corpo).toMatchObject({
      ok: true, id_no_site: ID_DO_POST_DO_SITE, slug: POST_DO_SITE.slug, url: `https://thrmaquinas.com.br${POST_DO_SITE.path}`, titulo: POST_DO_SITE.title,
      publicado_em: '2024-07-17T19:30:55.000Z', atualizado_em: POST_DO_SITE.updated,
    });
    expect(original.corpo.conteudo_html).toContain('<h2>Vantagens de comprar máquinas usadas</h2>');
    expect(original.corpo.conteudo_html).toContain('Perguntas frequentes');
    expect(original.corpo.conteudo_html).not.toContain('<h1');
    expect(original.corpo.faq_jsonld['@type']).toBe('FAQPage');
    expect(original.corpo.capa.url).toMatch(/^https:\/\/thrmaquinas\.com\.br\/media\/blog\/guia-compra-maquinas-usadas-\d+\.webp$/);
    expect(original.corpo.seo.titulo).toBe('Guia para comprar máquinas industriais usadas | THR Máquinas');

    const s = await enviar(d, 'post.substituir', trocaDe(ID_DO_POST_DO_SITE, { titulo: 'Guia novo', faq_jsonld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] } }), `substituir:${ID_DO_POST_DO_SITE}:h1`);
    expect(s).toMatchObject({ status: 200, corpo: { ok: true, url: `https://thrmaquinas.com.br${POST_DO_SITE.path}` } });
    expect([...store.trocas.keys()]).toEqual([ID_DO_POST_DO_SITE]);
    const lido = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: ID_DO_POST_DO_SITE }, 'post.ler:s:b');
    expect(lido.corpo).toMatchObject({ titulo: 'Guia novo', conteudo_html: '<p>Novo</p>', atualizado_em: '2026-11-10T10:00:00.000Z', publicado_em: '2024-07-17T19:30:55.000Z', slug: POST_DO_SITE.slug });
    expect(lido.corpo.seo.titulo).toBe(original.corpo.seo.titulo); // vazio quer dizer "use o do original"
    expect(lido.corpo.seo.descricao).toBe('Descrição nova');
    const lista = await enviar(d, 'posts.listar', { evento: 'posts.listar', contrato: 3, limite: 5 }, 'posts.listar:s:a');
    expect(lista.corpo.posts[0]).toMatchObject({ titulo: 'Guia novo', atualizado_em: '2026-11-10T10:00:00.000Z', publicado_em: '2024-07-17T19:30:55.000Z' });
    // entrega repetida: a mesma resposta e nada de novo
    const repetida = await enviar(d, 'post.substituir', trocaDe(ID_DO_POST_DO_SITE, { titulo: 'Outro' }), `substituir:${ID_DO_POST_DO_SITE}:h1`);
    expect(repetida).toEqual(s);
    expect(store.trocas.get(ID_DO_POST_DO_SITE)?.titulo).toBe('Guia novo');

    const r = await enviar(d, 'post.restaurar', { evento: 'post.restaurar', contrato: 3, id_no_site: ID_DO_POST_DO_SITE, atualizado_em: '2026-11-11T10:00:00.000Z' }, `restaurar:${ID_DO_POST_DO_SITE}:h2`);
    expect(r).toMatchObject({ status: 200, corpo: { ok: true, url: `https://thrmaquinas.com.br${POST_DO_SITE.path}` } });
    expect(store.trocas.size).toBe(0);
    const volta = await enviar(d, 'post.ler', { evento: 'post.ler', contrato: 3, id_no_site: ID_DO_POST_DO_SITE }, 'post.ler:s:c');
    expect(volta.corpo.titulo).toBe(POST_DO_SITE.title);
    expect(volta.corpo.conteudo_html).toBe(original.corpo.conteudo_html);
    // restaurar um post sem troca: 200 sem mudar nada
    const semTroca = await enviar(d, 'post.restaurar', { evento: 'post.restaurar', contrato: 3, id_no_site: ID_DO_POST_DO_SITE, atualizado_em: '2026-11-12T10:00:00.000Z' }, `restaurar:${ID_DO_POST_DO_SITE}:h9`);
    expect(semTroca.status).toBe(200);
    // corpo da troca sem título ou sem conteúdo: 400
    const semTitulo = await enviar(d, 'post.substituir', trocaDe(ID_DO_POST_DO_SITE, { titulo: '' }), 'substituir:x:1');
    expect(semTitulo.status).toBe(400);
    expect(semTitulo.corpo.erro).toBe('corpo_invalido');
  });

  it('o aviso de troca de conteúdo roda depois de uma escrita que muda trocas e posts', async () => {
    let avisos = 0;
    const d = deps(new MemoriaStore(), { aoMudarTrocas: () => void avisos++ });
    await enviar(d, 'post.publicar', publicar(), 'art_1:1');
    await enviar(d, 'post.remover', { evento: 'post.remover', contrato: 2, post: { id: 'art_1' } }, 'art_1:remover');
    expect(avisos).toBe(2);
  });
});

describe('erros do contrato', () => {
  it('contrato desconhecido, evento desconhecido e corpo inválido têm o erro do contrato', () => {
    expect((lerEvento('{"evento":"ping","contrato":9,"desafio":"x"}', null) as unknown as { corpo: { erro: string } }).corpo.erro).toBe('contrato_desconhecido');
    expect((lerEvento('{"evento":"x","contrato":3}', null) as unknown as { corpo: { erro: string } }).corpo.erro).toBe('contrato_desconhecido');
    expect((lerEvento('nao e json', null) as unknown as { corpo: { erro: string } }).corpo.erro).toBe('corpo_invalido');
  });

  it('um post sem título é corpo_invalido (400) e um corpo grande demais é 413', async () => {
    const d = deps();
    const r = await enviar(d, 'post.publicar', publicar({ titulo: '' }), 'art_9:1');
    expect(r.status).toBe(400);
    expect(r.corpo.erro).toBe('corpo_invalido');
    const grande = 'x'.repeat(1_600_000);
    const res = await handleP12Webhook(new Request(URL_WEBHOOK, { method: 'POST', headers: { 'X-Rankeando-Entrega': 'g' }, body: grande }), d);
    expect(res.status).toBe(413);
  });

  it('falha do banco responde 503 (o Rankeando repete) e não guarda a entrega', async () => {
    const store = new MemoriaStore();
    store.gravar = async () => {
      throw new Error('D1 fora');
    };
    const d = deps(store);
    const r = await enviar(d, 'post.publicar', publicar(), 'art_1:1');
    expect(r.status).toBe(503);
    expect(r.corpo.erro).toBe('indisponivel');
    expect(store.entregas.size).toBe(0);
  });
});

describe('o post antigo do site no índice do kit', () => {
  it('o índice e os dados do build têm o post, a categoria e o slug ocupado', async () => {
    expect(kit.indice.map((p) => p.slug)).toEqual([POST_DO_SITE.slug]);
    expect(POST_DO_SITE).toMatchObject({ path: `/${POST_DO_SITE.slug}/`, primary: 'maquinas', categoriaNome: 'Máquinas', id: ID_DO_POST_DO_SITE });
    expect((await site.dados(POST_DO_SITE.slug))?.html).toContain('<h2>');
    expect(await site.dados('nao-existe')).toBeNull();
    expect(await categoriasDoSite(site)()).toEqual([{ slug: 'maquinas', nome: 'Máquinas' }]);
    expect(await slugDoSite(site)('categoria')).toBe(true);
    expect(await slugDoSite(site)('page')).toBe(true);
    expect(await slugDoSite(site)(POST_DO_SITE.slug)).toBe(true);
    expect(await slugDoSite(site)('receita-de-esfiha')).toBe(false);
  });
});

// ------------------------------------------------------------------------------------------ a lista que junta os dois

describe('o /blog/ junta o post antigo do site e os do Rankeando', () => {
  const resumo = (id: string, slug: string, publicadoEm: string, categoria: string | null = null) => ({ id, slug, titulo: `Título ${slug}`, resumo: `Resumo ${slug}`, publicadoEm, atualizadoEm: publicadoEm, categoria });
  const cartoesDoD1 = async (ids: string[]) => ids.map((id) => ({ id, slug: `s-${id}`, titulo: `Título ${id}`, resumo: `Resumo ${id}`, autor: 'a', publicadoEm: '2026-11-05T12:00:00.000Z', capa: null, minutos: 3, categoria: null }));

  it('ordena do mais novo ao mais velho, com o post do site no lugar da data dele', () => {
    const itens = listaUnica([resumo('a', 'novo', '2026-11-05T12:00:00.000Z'), resumo('b', 'velho', '2023-01-01T12:00:00.000Z')], kit.indice);
    expect(itens.map((i) => `${i.origem}:${i.slug}`)).toEqual(['publisher:novo', `site:${POST_DO_SITE.slug}`, 'publisher:velho']);
    // um post do Rankeando de slug igual ao do site não aparece (o site tem o slug)
    expect(listaUnica([resumo('c', POST_DO_SITE.slug, '2026-11-05T12:00:00.000Z')], kit.indice).map((i) => i.origem)).toEqual(['site']);
  });

  it('o cartão do post do site vem do build (capa do próprio site, caminho antigo), e a troca de conteúdo muda título e resumo dele', async () => {
    const itens = listaUnica([resumo('a', 'novo', '2026-11-05T12:00:00.000Z')], kit.indice);
    const [rk, doSite] = await cartoesDaPagina(itens, cartoesDoD1, new Map());
    expect(rk.href).toBe('/blog/s-a/');
    expect(doSite).toMatchObject({ href: POST_DO_SITE.path, titulo: POST_DO_SITE.title, publicadoEm: '2024-07-17T19:30:55.000Z' });
    expect(doSite.capa?.url).toMatch(/^\/media\/blog\/guia-compra-maquinas-usadas-\d+\.webp$/);
    const html = cartaoHtml(doSite, { eager: true });
    expect(html).toContain(`<a href="${POST_DO_SITE.path}">`);
    expect(html).toContain('class="post-teaser post-teaser--row"');
    expect(html).not.toMatch(/Foto:|Pixabay/);
    const troca = new Map([[ID_DO_POST_DO_SITE, { idNoSite: ID_DO_POST_DO_SITE, titulo: 'Guia novo', conteudoHtml: '<p>x</p>', conteudoMarkdown: 'x '.repeat(1800), seoTitulo: '', seoDescricao: 'Resumo novo', seoPalavraChave: '', faqJsonld: null, atualizadoEm: '2026-11-10T10:00:00.000Z' }]]);
    const [, trocado] = await cartoesDaPagina(itens, cartoesDoD1, troca);
    expect(trocado).toMatchObject({ titulo: 'Guia novo', resumo: 'Resumo novo', minutos: 9 });
  });

  it('a categoria do post do site conta no chip dela, quando o Rankeando tem a categoria', () => {
    const categorias = [{ slug: 'maquinas', nome: 'Máquinas', descricao: null, pai: null, ordem: 0, posts: 2, ultimaAtualizacao: null }, { slug: 'dicas', nome: 'Dicas', descricao: null, pai: null, ordem: 1, posts: 0, ultimaAtualizacao: null }];
    const somadas = comPostsDoSite(categorias, kit.indice);
    expect(somadas.map((c) => c.posts)).toEqual([3, 0]);
    expect(chipsDasCategorias(somadas)).toEqual([{ slug: 'maquinas', nome: 'Máquinas', posts: 3 }]);
  });
});

// ------------------------------------------------------------------------------------------ partes puras das páginas

const cartao = (extra: Record<string, unknown> = {}) => ({
  href: '/blog/s/', titulo: 'A <b>"x"</b>.', resumo: 'Resumo <i>', publicadoEm: '2026-11-13T01:00:00.000Z', capa: { url: 'https://app.rankeando.com.br/blog-img/x', alt: 'Capa "x"' }, minutos: 3, ...extra,
});

describe('páginas (partes puras)', () => {
  it('o cartão escapa o texto, aceita só imagem https (ou do próprio site), usa a data de São Paulo e não tem crédito de foto', () => {
    const c = cartaoHtml(cartao());
    expect(c).toMatch(/^<li><article class="post-teaser post-teaser--row"><a href="\/blog\/s\/">/);
    expect(c).toContain('<h2>A &lt;b&gt;&quot;x&quot;&lt;/b&gt;</h2>');
    expect(c).toContain('<p>Resumo &lt;i&gt;</p>');
    expect(c).toContain('src="https://app.rankeando.com.br/blog-img/x"');
    expect(c).toContain('alt="Capa &quot;x&quot;"');
    expect(c).toContain('3 min de leitura');
    expect(c).not.toMatch(/Foto:|Crédito|Pixabay/i);
    expect(dataBr('2026-11-13T01:00:00.000Z')).toBe('12 de nov. de 2026');
    expect(cartaoHtml(cartao({ capa: { url: 'http://inseguro/x.png', alt: '' } }))).not.toContain('inseguro');
    expect(cartaoHtml(cartao({ capa: { url: 'http://inseguro/x.png', alt: '' } }))).toContain('post-teaser--sem-capa');
    expect(cartaoHtml(cartao({ capa: { url: '/media/blog/x-800.webp', alt: '' } }))).toContain('src="/media/blog/x-800.webp"');
  });

  it('o sumário, a trilha e a caixa de assinatura escapam o texto', () => {
    expect(sumarioHtml([{ depth: 2, text: 'a', slug: 'a' }, { depth: 2, text: 'b', slug: 'b' }])).toBe('');
    expect(sumarioHtml([2, 2, 2].map((depth, i) => ({ depth: depth as 2, text: `T${i}`, slug: `t${i}` })))).toMatch(/<nav class="toc"[^>]*><p class="toc__title">Neste artigo<\/p><ol><li><a href="#t0">T0<\/a>/);
    const trilha = trilhaHtml([{ name: 'Blog', path: '/blog/' }, { name: 'Máquinas & Cia', path: '/blog/categoria/maquinas/' }, { name: 'Post <1>' }]);
    expect(trilha).toContain('<nav class="crumbs" aria-label="Você está em"><ol><li><a href="/">Início</a></li><li><a href="/blog/">Blog</a></li>');
    expect(trilha).toContain('<li><a href="/blog/categoria/maquinas/">Máquinas &amp; Cia</a></li><li aria-current="page">Post &lt;1&gt;</li></ol></nav>');
    const caixa = caixaAssinatura({ tipo: 'pessoa', nome: 'Dra. <Ana>', funcao: 'Chef', registro: 'R 1', curriculo: 'Linha 1\nLinha 2', foto_url: 'http://inseguro/x.png', link_url: 'https://exemplo.com/ana' });
    expect(caixa).toContain('class="rankeando-assinatura"');
    expect(caixa).toContain('Escrito por');
    expect(caixa).toContain('Dra. &lt;Ana&gt;');
    expect(caixa).toContain('Chef · R 1');
    expect(caixa).toContain('Linha 1<br>Linha 2');
    expect(caixa).not.toContain('inseguro');
    expect(caixa).toContain('<a href="https://exemplo.com/ana" rel="noopener">Conheça a formação completa</a>');
    expect(caixaAssinatura({ tipo: 'empresa', nome: 'THR', funcao: '', registro: '', curriculo: '', foto_url: null, link_url: null })).toContain('Publicado por');
  });

  it('a categoria inclui as subcategorias da mãe e a paginação só aparece com mais de uma página', () => {
    const cats = [{ slug: 'mae', pai: null }, { slug: 'filha', pai: 'mae' }, { slug: 'outra', pai: null }];
    expect(familiaDaCategoria(cats, 'mae')).toEqual(['mae', 'filha']);
    expect(familiaDaCategoria(cats, 'filha')).toEqual(['filha']);
    expect(paginacaoHtml('/blog/', 1, 1)).toBe('');
    const p = paginacaoHtml('/blog/categoria/x/', 2, 3);
    expect(p).toContain('href="/blog/categoria/x/"');
    expect(p).toContain('href="/blog/categoria/x/?page=3" rel="next"');
    expect(p).toContain('rel="prev"');
  });

  it('o miolo do post tem um só <h1>, a trilha com a categoria, as classes do Rankeando, a assinatura, as máquinas e a capa sem crédito; o JSON-LD traz BlogPosting e BreadcrumbList', () => {
    const p = { ...post({ categoria: { slug: 'receitas', nome: 'Receitas', descricao: null, pai: null }, assinatura: { tipo: 'pessoa', nome: 'Ana', funcao: '', registro: '', curriculo: '', foto_url: null, link_url: null }, faq_jsonld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] }, capa: { url: 'https://app.rankeando.com.br/blog-img/c', alt: 'Capa' } }) } as never;
    const url = 'https://thrmaquinas.com.br/blog/meu-post/';
    const trilha = [{ name: 'Blog', path: '/blog/' }, { name: 'Receitas', path: '/blog/categoria/receitas/' }, { name: 'Meu post' }];
    const html = '<h2 id="a">A</h2><p class="p12-linha-fina">Linha</p><p class="p12-resumo">Resumo</p><p class="p12-caixa-titulo">T</p><div class="p12-leia-tambem">L</div><div class="p12-fontes">F</div>';
    const o = { post: p, conteudo: { html, toc: [] }, url, trilha, categoria: { href: '/blog/categoria/receitas/', nome: 'Receitas' }, autorNome: 'Ana' };
    const miolo = mioloDoPost({ ...o, maquinas: '<section id="post-machines">Máquinas</section>' });
    expect(miolo.match(/<h1[ >]/g)).toHaveLength(1);
    expect(miolo).toContain('<a href="/blog/categoria/receitas/">Receitas</a>');
    for (const classe of ['p12-linha-fina', 'p12-resumo', 'p12-caixa-titulo', 'p12-leia-tambem', 'p12-fontes']) expect(miolo, classe).toContain(`class="${classe}"`);
    expect(miolo).toContain('rankeando-assinatura');
    expect(miolo).toContain('<section id="post-machines">');
    expect(miolo).toContain('https://app.rankeando.com.br/blog-img/c');
    expect(miolo).not.toMatch(/Foto:|Crédito|Pixabay/i);
    const m = metaDoPost(o);
    const scripts = [...m.jsonld.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((x) => JSON.parse(x[1]));
    expect(scripts).toHaveLength(2); // o grafo e o FAQPage do post
    const grafo = scripts[0]['@graph'];
    expect(grafo.map((n: { '@type': string }) => n['@type'])).toEqual(['WebPage', 'BreadcrumbList', 'BlogPosting']);
    const lista = grafo.find((n: { '@type': string }) => n['@type'] === 'BreadcrumbList').itemListElement;
    expect(lista.map((i: { name: string }) => i.name)).toEqual(['Início', 'Blog', 'Receitas', 'Meu post']);
    expect(lista[0].item).toBe('https://thrmaquinas.com.br/');
    expect(lista[3].item).toBe(url);
    const bp = grafo.find((n: { '@type': string }) => n['@type'] === 'BlogPosting');
    expect(bp.author).toMatchObject({ '@type': 'Person', name: 'Ana' });
    expect(bp.publisher).toEqual({ '@id': 'https://thrmaquinas.com.br/#empresa' });
    expect(bp.articleSection).toBe('Receitas');
    expect(scripts[1]['@type']).toBe('FAQPage');
    // sem FAQ no post, uma só <script>; "<" dentro do JSON nunca fecha a tag
    const semFaq = metaDoPost({ ...o, post: { ...(p as object), faq_jsonld: null, titulo: 'a </script> b' } as never });
    expect(semFaq.jsonld.match(/<script/g)).toHaveLength(1);
    expect(semFaq.jsonld).not.toContain('</script> b');
    expect(m.canonico).toBe(url);
  });

  it('a lista e a categoria têm um só <h1>, o filtro de categorias do site e a lista de cartões', () => {
    const lista = mioloDaLista({ trilha: [{ name: 'Blog' }], titulo: 'Blog da THR Máquinas', texto: 'Texto', chips: [{ slug: 'receitas', nome: 'Receitas', posts: 2 }], totalGeral: 3, categoriaAtual: null, cartoes: [cartaoHtml(cartao())], paginacao: '' });
    expect(lista.match(/<h1[ >]/g)).toHaveLength(1);
    expect(lista).toContain('<li><a href="/blog/" aria-current="page">Todos <span class="count">3</span></a></li>');
    expect(lista).toContain('<li><a href="/blog/categoria/receitas/">Receitas <span class="count">2</span></a></li>');
    expect(lista).toContain('<ul class="post-list">');
    expect(chipsHtml([], 0, null)).toBe('');
    const grafo = JSON.parse(grafoDeLista({ url: 'https://thrmaquinas.com.br/blog/', nome: 'Blog', descricao: 'd', trilha: [{ name: 'Blog' }] }))['@graph'];
    expect(grafo.map((n: { '@type': string }) => n['@type'])).toEqual(['CollectionPage', 'BreadcrumbList']);
  });

  it('o sitemap leva os posts e as categorias sem repetir o /blog/ nem o post do site; sem nada para mesclar é o mesmo arquivo', () => {
    const sitemap =
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset>\n<url><loc>https://thrmaquinas.com.br/</loc><lastmod>2026-12-01</lastmod><priority>1.0</priority></url>\n' +
      '<url><loc>https://thrmaquinas.com.br/blog/</loc><lastmod>2026-12-01</lastmod><priority>0.6</priority></url>\n' +
      `<url><loc>https://thrmaquinas.com.br${POST_DO_SITE.path}</loc><lastmod>2026-12-08</lastmod><priority>0.6</priority></url>\n</urlset>\n`;
    expect(sitemapMesclado(sitemap, { posts: [], categorias: [] })).toBe(sitemap);
    const saida = sitemapMesclado(sitemap, { posts: [{ slug: 'meu-post', atualizadoEm: '2026-12-20T12:00:00.000Z' }], categorias: [{ slug: 'receitas', ultima: '2026-12-20T12:00:00.000Z' }] });
    expect(saida.match(/<loc>https:\/\/thrmaquinas\.com\.br\/blog\/<\/loc>/g)).toHaveLength(1);
    expect(saida).toContain('<loc>https://thrmaquinas.com.br/blog/</loc><lastmod>2026-12-20</lastmod>');
    expect(saida).toContain('<loc>https://thrmaquinas.com.br/blog/meu-post/</loc><lastmod>2026-12-20</lastmod>');
    expect(saida).toContain('<loc>https://thrmaquinas.com.br/blog/categoria/receitas/</loc>');
    expect(saida).toContain('<loc>https://thrmaquinas.com.br/</loc><lastmod>2026-12-01</lastmod>');
    expect(saida.endsWith('</urlset>\n')).toBe(true);
    // a troca de conteúdo do post antigo muda o lastmod dele (e o do /blog/ só sobe)
    const trocado = sitemapMesclado(sitemap, { posts: [], categorias: [], doSite: [{ path: POST_DO_SITE.path, atualizadoEm: '2026-12-15T10:00:00.000Z' }] });
    expect(trocado).toContain(`<loc>https://thrmaquinas.com.br${POST_DO_SITE.path}</loc><lastmod>2026-12-15</lastmod>`);
    expect(trocado).toContain('<loc>https://thrmaquinas.com.br/blog/</loc><lastmod>2026-12-15</lastmod>');
    const antigo = sitemapMesclado(sitemap, { posts: [{ slug: 'velho', atualizadoEm: '2026-01-01T00:00:00.000Z' }], categorias: [] });
    expect(antigo).toContain('<loc>https://thrmaquinas.com.br/blog/</loc><lastmod>2026-12-01</lastmod>');
  });

  it('o feed lista do mais novo ao mais velho, no máximo 30, com o texto escapado e o caminho de cada post', () => {
    const posts = Array.from({ length: 35 }, (_, i) => ({ path: `/blog/p${i}/`, titulo: `Post ${i} & cia`, descricao: 'd', publicadoEm: new Date(Date.UTC(2026, 10, 1, 12, i)).toISOString(), categoria: i === 34 ? 'Máquinas' : null }));
    posts.push({ path: `${POST_DO_SITE.path}`, titulo: 'Antigo', descricao: 'd', publicadoEm: '2024-07-17T19:30:55.000Z', categoria: null });
    const xml = feedXml(posts);
    expect(xml.match(/<item>/g)).toHaveLength(30);
    expect(xml.indexOf('Post 34 &amp; cia')).toBeLessThan(xml.indexOf('Post 33 &amp; cia'));
    expect(xml).toContain('<link>https://thrmaquinas.com.br/blog/p34/</link>');
    expect(xml).toContain('<category>Máquinas</category>');
    expect(xml).not.toContain('Post 4 &amp;');
    expect(feedXml([posts.at(-1)!])).toContain(`<link>https://thrmaquinas.com.br${POST_DO_SITE.path}</link>`);
  });
});
