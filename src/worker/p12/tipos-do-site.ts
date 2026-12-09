// Os dados que o build grava em /p12-kit/ sobre os posts que o site já tinha (build/lib/kit.ts escreve, o Worker lê). Só tipos: o build importa este arquivo.

/** Um post do site no índice /p12-kit/posts.json (o build escreve `id`, `updated` e `primary`; builds antigos não têm). */
export type IndiceDoSite = {
  slug: string; path: string; title: string; date: string; categories?: string[]; id?: string; updated?: string; primary?: string;
  /** Para os cartões das listas (o build escreve): resumo, capa, minutos de leitura e nome da categoria principal. */
  resumo?: string; capa?: { url: string; alt: string } | null; minutos?: number; categoriaNome?: string;
};
/** /p12-kit/dados/<slug>.json: o que o Worker precisa de um post do site e as páginas não trazem como dado. */
export type DadosDoPostDoSite = {
  slug: string;
  /** Caminho público do post (/AAAA/MM/DD/slug/). */
  path: string;
  title: string;
  date: string;
  updated: string;
  categories: string[];
  primary: string;
  author: string;
  seoTitle: string | null;
  seoDescription: string | null;
  excerpt: string;
  capa: { url: string; alt: string };
  markdown: string;
  /** O corpo do artigo como a página o mostra (sem `<h1>`: o título é o topo da página). */
  html: string;
  /** O FAQPage do post (JSON-LD) quando ele tem perguntas frequentes. */
  faq_jsonld?: Record<string, unknown> | null;
};
