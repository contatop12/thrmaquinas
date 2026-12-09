// POST /api/p12/webhook: recebe os posts e as categorias do Rankeando e responde às leituras dele (CONTRATO.md v3 do pacote do blog). A
// assinatura é conferida primeiro, com RANKEANDO_WEBHOOK_SECRET (ou a antiga P12_WEBHOOK_SECRET) e só o relógio do servidor;
// depois, nos eventos que gravam, uma X-Rankeando-Entrega repetida (ou X-P12-Entrega) recebe a resposta guardada; só então o
// evento é aplicado. As leituras (o ping inclusive) nunca são guardadas nem respondidas por uma resposta guardada.
import { readBody } from '../body';
import { lerCabecalhoDoRankeando, verificarAssinatura } from './assinatura';
import { CONTRATO, RECURSOS, ERROS, erro, lerEvento, resposta, type PostP12, type Resposta } from './contrato';
import { acharEntrada, entradas, lerPostDaEntrada, paginaDePosts, urlDoPostDoPublisher, type FonteDoSite } from './posts';
import type { P12Store } from './store';

export const P12_WEBHOOK_PATH = '/api/p12/webhook';

/** O JSON de um post inteiro raramente passa de 200 KB; o D1 guarda linhas de até 2 MB. */
const MAX_CORPO = 1_500_000;

/** Caminhos de uma parte que o site usa sem página própria (rotas do Worker, _redirects, WordPress). */

export type Dependencias = {
  /** `segredoDoRankeando(env)`: RANKEANDO_WEBHOOK_SECRET, ou P12_WEBHOOK_SECRET quando a nova não existe. */
  segredo: string | undefined;
  store: P12Store;
  /** Os posts do próprio site (pré-renderizados no build), para os eventos de post do contrato v3. */
  site: FonteDoSite;
  /** Verdadeiro quando o slug já é de um post do site (um que não veio do Rankeando). */
  slugDoSite: (slug: string) => Promise<boolean>;
  /** As categorias fixas do site (as que os posts dele têm), para `categorias.listar`. */
  categoriasDoSite: () => Promise<{ slug: string; nome: string }[]>;
  /** Segundos unix: o relógio do servidor em produção. */
  agora: number;
  /** Chamada (sem await) depois que uma escrita que mexeu em p12_substituicoes deu certo: em produção, limpa o cache das trocas. */
  aoMudarTrocas?: () => void | Promise<void>;
};

const json = (r: Resposta) => Response.json(r.corpo, { status: r.status, headers: { 'cache-control': 'no-store' } });
const salvo = (status: number, corpo: string) =>
  new Response(corpo, { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export const urlDoPost = urlDoPostDoPublisher;

/** O lote deu certo: o cache das trocas está velho. Nunca atrasa nem derruba a resposta. */
function mudouTrocas(deps: Dependencias) {
  try {
    void Promise.resolve(deps.aoMudarTrocas?.()).catch(() => {});
  } catch {
    // o TTL de 60 s resolve de qualquer jeito
  }
}

/** Eventos que só leem: o contrato proíbe guardar a entrega deles ou responder por uma guardada (cada pedido tem um id novo). */
const LEITURAS = new Set(['ping', 'categorias.listar', 'posts.listar', 'post.ler']);
const NAO_EXISTE = () => erro(404, 'nao_encontrado', 'post não existe');

export async function handleP12Webhook(request: Request, deps: Dependencias): Promise<Response> {
  if (request.method !== 'POST') return json(erro(405, 'metodo_nao_permitido', 'use POST'));
  if (!deps.segredo) {
    console.error({ message: 'p12 webhook: RANKEANDO_WEBHOOK_SECRET (or P12_WEBHOOK_SECRET) not configured' });
    return json(erro(503, 'nao_configurado', 'o site ainda não tem a chave RANKEANDO_WEBHOOK_SECRET'));
  }
  const corpo = await readBody(request, MAX_CORPO);
  if (corpo === null) return json(erro(413, 'corpo_invalido', 'corpo maior que 1,5 MB'));

  const conferencia = await verificarAssinatura(deps.segredo, lerCabecalhoDoRankeando(request.headers, 'Assinatura'), corpo, deps.agora);
  if (conferencia === 'fora_do_horario') return json(ERROS.horario());
  if (conferencia !== 'ok') return json(ERROS.assinatura());

  const cabecalhoEvento = lerCabecalhoDoRankeando(request.headers, 'Evento');
  // As leituras (ping, categorias.listar, posts.listar, post.ler) só leem: cada pedido tem um id de entrega novo e a resposta é sempre nova, nunca uma guardada.
  const leitura = cabecalhoEvento !== null && LEITURAS.has(cabecalhoEvento);
  const entrega = lerCabecalhoDoRankeando(request.headers, 'Entrega') ?? '';
  if (!leitura && (!entrega || entrega.length > 300)) return json(ERROS.corpo('cabeçalho X-Rankeando-Entrega ausente ou inválido'));

  try {
    if (!leitura) {
      const anterior = await deps.store.entrega(entrega);
      if (anterior) return salvo(anterior.status, anterior.corpo);
    }

    const evento = lerEvento(corpo, cabecalhoEvento);
    if ('status' in evento) return json(evento);

    if (evento.evento === 'ping') {
      return json(resposta(200, { ok: true, desafio: evento.desafio, contrato: CONTRATO, recursos: [...RECURSOS] }));
    }
    if (evento.evento === 'categorias.listar') {
      const todas = await deps.store.categorias();
      // As categorias fixas do site (do código) também contam, a menos que a tabela já tenha o slug: "Importar do site" tem de ver as reais.
      const doBanco = new Set(todas.map((c) => c.slug));
      const fixas = (await deps.categoriasDoSite()).filter((c) => !doBanco.has(c.slug));
      const base = Math.max(-1, ...todas.map((c) => c.ordem));
      // A resposta deste evento não leva `ok`: só a lista.
      return json(resposta(200, {
        categorias: [...todas.map((c) => ({
          slug: c.slug,
          nome: c.nome,
          ...(c.descricao ? { descricao: c.descricao } : {}),
          pai: c.pai,
          ordem: c.ordem,
          total_posts: c.posts,
        })), ...fixas.map((c, i) => ({ slug: c.slug, nome: c.nome, pai: null, ordem: base + 1 + i }))],
      }));
    }

    if (evento.evento === 'posts.listar') {
      const pagina = paginaDePosts(await entradas(deps.store, deps.site), evento);
      if (!pagina) return json(ERROS.corpo('cursor inválido: use o proximo_cursor que o site deu'));
      return json(resposta(200, { ok: true, posts: pagina.posts, total: pagina.total, proximo_cursor: pagina.proximo_cursor }));
    }
    if (evento.evento === 'post.ler') {
      const e = acharEntrada(await entradas(deps.store, deps.site), evento.id_no_site);
      if (!e) return json(NAO_EXISTE());
      const post = await lerPostDaEntrada(e, deps.store, deps.site);
      if (!post) throw new Error(`dados do post ${e.idNoSite} indisponíveis`);
      return json(resposta(200, { ok: true, ...post }));
    }

    const agora = new Date(deps.agora * 1000).toISOString();
    const nova = (r: Resposta) => ({ entrega, evento: evento.evento, status: r.status, corpo: JSON.stringify(r.corpo) });

    if (evento.evento === 'categorias') {
      const r = resposta(200, { ok: true });
      // Modo mesclar (ou sem modo): toda lista é aplicada, item a item (um item mais velho que o guardado é pulado pelo store),
      // para uma lista parcial que chega atrasada não se perder. Qualquer outro modo mantém a regra antiga: lista mais velha que a última não muda nada.
      const mescla = evento.modo === null || evento.modo === 'mesclar';
      const ultima = mescla ? null : await deps.store.categoriasAtualizadoEm();
      if (ultima && ultima > evento.atualizado_em) await deps.store.salvarEntrega(nova(r), agora);
      else await deps.store.salvarCategorias({ categorias: evento.categorias, atualizadoEm: evento.atualizado_em, entrega: nova(r), agora });
      return json(r);
    }
    if (evento.evento === 'categorias.remover') {
      const r = resposta(200, { ok: true });
      await deps.store.removerCategorias({ slugs: evento.slugs, entrega: nova(r), agora });
      return json(r);
    }
    if (evento.evento === 'post.substituir' || evento.evento === 'post.restaurar') {
      const e = acharEntrada(await entradas(deps.store, deps.site), evento.id_no_site);
      if (!e) return json(NAO_EXISTE());
      const r = resposta(200, { ok: true, url: e.url });
      if (evento.evento === 'post.restaurar') {
        await deps.store.restaurar(evento.id_no_site, nova(r), agora);
      } else {
        const t = evento.troca;
        await deps.store.substituir(
          { idNoSite: evento.id_no_site, titulo: t.titulo, conteudoHtml: t.conteudo_html, conteudoMarkdown: t.conteudo_markdown, seoTitulo: t.seo.titulo, seoDescricao: t.seo.descricao, seoPalavraChave: t.seo.palavra_chave, faqJsonld: t.faq_jsonld, atualizadoEm: t.atualizado_em },
          nova(r),
          agora,
        );
      }
      mudouTrocas(deps);
      return json(r);
    }
    if (evento.evento === 'post.remover') {
      const r = resposta(200, { ok: true });
      await deps.store.remover(evento.id, nova(r), agora);
      mudouTrocas(deps);
      return json(r);
    }
    const publicada = await publicar(evento.post, deps, agora, nova);
    mudouTrocas(deps);
    return json(publicada);
  } catch (e) {
    console.error({ message: 'p12 webhook: storage failed', entrega, error: e instanceof Error ? e.message : String(e) });
    return json(erro(503, 'indisponivel', 'banco do site indisponível; tente de novo'));
  }
}

async function publicar(
  post: PostP12,
  deps: Dependencias,
  agora: string,
  nova: (r: Resposta) => { entrega: string; evento: string; status: number; corpo: string },
): Promise<Resposta> {
  const { store } = deps;
  const atual = await store.porId(post.id);
  // Versão mais velha que a do site (uma repetição que chega depois de uma versão nova, ou depois de o post
  // ser removido): responde sucesso e deixa o site como está.
  const removido = atual ? null : await store.removidoEm(post.id);
  if ((atual && atual.atualizadoEm > post.atualizado_em) || (removido && removido > post.atualizado_em)) {
    const r = resposta(200, { ok: true, url: urlDoPost(atual?.slug ?? post.slug) });
    await store.salvarEntrega(nova(r), agora);
    return r;
  }
  if (await deps.slugDoSite(post.slug)) return ERROS.slugDoSite();
  const dono = await store.idDoSlug(post.slug);
  if (dono && dono !== post.id) return ERROS.slugDoPublisher();

  const antigos = new Set(atual?.slugsAntigos ?? []);
  if (atual && atual.slug !== post.slug) antigos.add(atual.slug);
  antigos.delete(post.slug);
  // O endereço antigo de outro post agora vira este post: o 301 dele sai.
  const liberar = (await store.donosDoSlugAntigo(post.slug)).filter((r) => r.id !== post.id);

  const r = resposta(200, { ok: true, url: urlDoPost(post.slug) });
  await store.gravar({ post, slugsAntigos: [...antigos], liberar, entrega: nova(r), agora });
  return r;
}
