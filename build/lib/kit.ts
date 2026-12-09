/**
 * Kit do blog do Rankeando (dist/p12-kit/): o que o Worker precisa do build para montar as páginas do blog e responder ao contrato v3.
 * Nenhum visitante o vê (o Worker responde 404 a /p12-kit/*).
 *
 *   modelo/index.html     página completa do site (<head> com CSS/JS reais, cabeçalho, rodapé, JSON-LD da empresa) com um <main id="main"> vazio;
 *                         o Worker troca título, descrição, canonical, Open Graph, JSON-LD e o miolo do <main>
 *   config.json           trechos prontos que as páginas do Worker reaproveitam (a seção "Máquinas disponíveis agora")
 *   posts.json            índice dos posts que o site já tinha (content/posts.json): lista do blog, posts.listar, sitemap, feed
 *   dados/<slug>.json     corpo e SEO de cada um deles (post.ler e a troca de conteúdo do post.substituir)
 */
import { html } from './html.ts';
import { icon } from './icons.ts';
import { posts, absolute, type Post } from './data.ts';
import { imgUrl } from './components.ts';
import { postMachines, type PageDef } from './pages.ts';
import { faqPage } from './seo.ts';
import { idDoPostDoSite } from '../../src/worker/p12/ids.ts';
import { readingMinutes } from '../../src/worker/p12/constantes.ts';
import type { DadosDoPostDoSite, IndiceDoSite } from '../../src/worker/p12/tipos-do-site.ts';

/** O slug de uma categoria do WordPress ("Máquinas" → "maquinas"): minúsculas, sem acento, hífens. */
export const slugDaCategoria = (nome: string) =>
  nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const ISO = (d: string) => new Date(d).toISOString();

/** A página-modelo: o layout real do site com o <main> vazio. O ícone da seta fica no sprite para os cartões da lista (o Worker os monta depois). */
export function kitModelo(): PageDef {
  return {
    path: '/p12-kit/modelo/',
    title: 'Blog | THR Máquinas',
    description: 'Modelo de página do blog do Rankeando: o Worker troca este conteúdo.',
    main: html`<div data-p12-modelo hidden>${icon('arrow-right')}</div>`,
  };
}

/** Corpo do post como a página o mostra: o texto e as perguntas frequentes (que a página estática mostra à parte), para o Rankeando ler o que está no ar. */
function corpoDoPost(p: Post): string {
  const faq = p.faq.length ? `<h2>Perguntas frequentes</h2>${p.faq.map(([q, a]) => `<h3>${q.replace(/</g, '&lt;')}</h3><p>${a}</p>`).join('')}` : '';
  return p.html + faq;
}

export function kitPosts(): { indice: IndiceDoSite[]; dados: DadosDoPostDoSite[] } {
  const indice: IndiceDoSite[] = [];
  const dados: DadosDoPostDoSite[] = [];
  for (const p of posts) {
    const html = corpoDoPost(p);
    const md = texto(html);
    const cat = slugDaCategoria(p.category);
    const capaAlt = p.coverAlt;
    indice.push({
      slug: p.slug, path: p.path, title: p.title, date: ISO(p.published), updated: ISO(p.modified), categories: [cat], primary: cat, categoriaNome: p.category,
      id: idDoPostDoSite(p.slug), resumo: p.summary, capa: { url: imgUrl(p.cover, 1200), alt: capaAlt }, minutos: readingMinutes(md),
    });
    dados.push({
      slug: p.slug, path: p.path, title: p.title, date: ISO(p.published), updated: ISO(p.modified), categories: [cat], primary: cat, author: p.author,
      seoTitle: p.seoTitle, seoDescription: p.seoDescription, excerpt: p.summary, capa: { url: absolute(imgUrl(p.cover, 1200)), alt: capaAlt },
      markdown: md, html, faq_jsonld: p.faq.length ? (({ ['@context']: _c, ...f }) => f)(faqPage(p.faq)) : null,
    });
  }
  return { indice, dados };
}

export const kitConfig = () => ({ maquinas: postMachines().value });

