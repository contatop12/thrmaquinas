/**
 * Busca e filtros sem resultado: o botão do WhatsApp leva o que o visitante procurou e o GTM
 * recebe o evento `busca_sem_resultado` uma vez por termo (depois de uma pausa na digitação).
 */
import { track } from './consent';
import { WA_MSG, searchedMessage, cleanTerm, analyticsTerm } from './whatsapp';

/**
 * Troca a mensagem do link do WhatsApp pela do termo pesquisado (e da categoria filtrada, se houver).
 * O termo entra só no endereço, codificado; nunca vira HTML da página.
 */
export function personalizeWa(a: HTMLAnchorElement | null, term: string, category = ''): void {
  if (!a) return;
  const t = cleanTerm(term);
  const what = t && category ? `${t} em ${category}` : t || category;
  const msg = what ? searchedMessage(what) : WA_MSG.notFound;
  a.href = `${a.href.split('?')[0]}?text=${encodeURIComponent(msg)}`;
}

const sent = new Set<string>();
let timer: number | undefined;
let pending: (() => void) | null = null;

/** Agenda o evento (espera o visitante parar de digitar); o mesmo termo não é enviado de novo na mesma página. */
export function reportNoResults(origin: 'busca' | 'catalogo', term: string, category = ''): void {
  cancelNoResults();
  pending = () => {
    pending = null;
    const t = analyticsTerm(term);
    const key = `${origin}|${t}|${category}`;
    if (sent.has(key)) return;
    sent.add(key);
    track('busca_sem_resultado', {
      search_term: t || undefined,
      search_origin: origin,
      filter_category: category || undefined,
      page: location.pathname,
      page_type: document.body.dataset.pageType,
    });
  };
  timer = window.setTimeout(() => pending?.(), 1000);
}

/** Voltou a ter resultado (ou o campo foi limpo): não envia. */
export function cancelNoResults(): void {
  clearTimeout(timer);
  pending = null;
}

/** Envia já o que estava esperando (ex.: a busca foi fechada antes da pausa). */
export function flushNoResults(): void {
  clearTimeout(timer);
  pending?.();
}
