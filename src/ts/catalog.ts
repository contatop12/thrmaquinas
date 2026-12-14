/** Filtros do catálogo: categoria, texto e ordenação, com estado na URL (?q=&cat=&ordem=). */
import { $, $$, norm } from './dom';
import { personalizeWa, reportNoResults, cancelNoResults } from './no-results';

export function initCatalog(): void {
  const root = $('[data-catalog]');
  if (!root) return;
  const grid = $<HTMLElement>('.plate-grid', root)!;
  const cards = $$<HTMLElement>('.plate-card', grid);
  const q = $<HTMLInputElement>('[data-filter-q]', root)!;
  const sort = $<HTMLSelectElement>('[data-sort]', root)!;
  const chips = $$<HTMLButtonElement>('[data-chip]', root);
  const count = $<HTMLElement>('[data-result-count]', root)!;
  const empty = $<HTMLElement>('[data-empty]', root)!;
  // "Não encontrou a máquina que procura?" logo abaixo: com o aviso de sem resultado na tela, seriam dois convites iguais seguidos.
  const findCta = $<HTMLElement>('[data-find-cta]');

  const params = new URLSearchParams(location.search);
  let cat = params.get('cat') ?? '';
  q.value = params.get('q') ?? '';
  if (params.get('ordem')) sort.value = params.get('ordem')!;

  const apply = (push = false) => {
    const terms = norm(q.value.trim()).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const c of cards) {
      const okCat = !cat || (c.dataset.cats ?? '').split(' ').includes(cat);
      const hay = norm(c.dataset.search ?? '');
      const ok = okCat && terms.every((t) => hay.includes(t));
      c.hidden = !ok;
      if (ok) shown++;
    }
    const by = sort.value;
    const sorted = [...cards].sort((a, b) => {
      if (by === 'name') return (a.dataset.name ?? '').localeCompare(b.dataset.name ?? '', 'pt-BR');
      if (by.startsWith('year')) {
        const ya = Number(a.dataset.year) || 0;
        const yb = Number(b.dataset.year) || 0;
        if (!ya !== !yb) return ya ? -1 : 1; // sem ano por último
        return by === 'year-desc' ? yb - ya : ya - yb;
      }
      return (b.dataset.modified ?? '').localeCompare(a.dataset.modified ?? '');
    });
    sorted.forEach((c) => grid.append(c));
    chips.forEach((ch) => ch.setAttribute('aria-pressed', String(ch.dataset.chip === cat)));
    // No celular os chips rolam de lado: traz o ativo para a área visível, sem mexer na página
    const active = chips.find((ch) => ch.dataset.chip === cat);
    const rail = active?.parentElement;
    if (active && rail && rail.scrollWidth > rail.clientWidth) {
      rail.scrollTo({ left: active.offsetLeft - rail.offsetLeft - 16, behavior: push ? 'smooth' : 'instant' });
    }
    // Sem filtro não mostra contagem nenhuma; filtrando, diz quantos anúncios apareceram (não é o estoque da empresa)
    count.textContent = cat || terms.length ? `${shown} ${shown === 1 ? 'anúncio encontrado' : 'anúncios encontrados'}` : '';
    empty.hidden = shown > 0;
    if (findCta) findCta.hidden = shown === 0;
    if (shown === 0) {
      const catName = active?.dataset.chipName ?? '';
      personalizeWa($<HTMLAnchorElement>('[data-wa-searched]', empty), q.value, catName);
      reportNoResults('catalogo', q.value, catName);
    } else cancelNoResults();
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (cat) p.set('cat', cat);
    if (sort.value !== 'recent') p.set('ordem', sort.value);
    const url = `${location.pathname}${p.size ? `?${p}` : ''}`;
    history[push ? 'pushState' : 'replaceState'](null, '', url);
  };

  let t: number | undefined;
  q.addEventListener('input', () => { clearTimeout(t); t = window.setTimeout(() => apply(), 120); });
  sort.addEventListener('change', () => apply());
  for (const ch of chips) ch.addEventListener('click', () => { cat = ch.dataset.chip ?? ''; apply(true); });
  $('[data-clear-filters]', root)?.addEventListener('click', () => { q.value = ''; cat = ''; apply(true); q.focus(); });
  addEventListener('popstate', () => {
    const p = new URLSearchParams(location.search);
    cat = p.get('cat') ?? '';
    q.value = p.get('q') ?? '';
    apply();
  });
  if (q.value || cat || sort.value !== 'recent') apply();
}
