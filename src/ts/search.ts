/** Busca instantânea de máquinas (paleta de comandos). O índice é pré-carregado em segundo plano. */
import { $, $$, norm, escapeHtml, onIdle } from './dom';
import { personalizeWa, reportNoResults, cancelNoResults, flushNoResults } from './no-results';

interface Item { n: string; u: string; c: string; y: number | null; b: string | null; i: string; h: string; k: string }

let index: Item[] | null = null;
let loading: Promise<Item[]> | null = null;
// Falha de rede não fica guardada: a próxima tentativa busca de novo.
const load = (): Promise<Item[]> =>
  (loading ??= fetch('/search-index.json')
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((d: Item[]) => (index = d))
    .catch((e) => { loading = null; throw e; }));

function score(item: Item, terms: string[]): number {
  const name = norm(item.n);
  const hay = norm(`${item.n} ${item.c} ${item.b ?? ''} ${item.y ?? ''} ${item.k}`);
  let s = 0;
  for (const t of terms) {
    if (!hay.includes(t)) return 0;
    s += name.startsWith(t) ? 6 : name.includes(t) ? 4 : 1;
  }
  return s;
}

function highlight(text: string, terms: string[]): string {
  let out = escapeHtml(text);
  const n = norm(text);
  // marca a primeira ocorrência de cada termo respeitando os acentos originais
  const ranges: [number, number][] = [];
  for (const t of terms) {
    const at = n.indexOf(t);
    if (at >= 0) ranges.push([at, at + t.length]);
  }
  if (!ranges.length) return out;
  ranges.sort((a, b) => a[0] - b[0]);
  let res = '';
  let last = 0;
  for (const [a, b] of ranges) {
    if (a < last) continue;
    res += escapeHtml(text.slice(last, a)) + '<mark>' + escapeHtml(text.slice(a, b)) + '</mark>';
    last = b;
  }
  out = res + escapeHtml(text.slice(last));
  return out;
}

export function initSearch(): void {
  const dialog = $<HTMLDialogElement>('[data-search-dialog]');
  if (!dialog) return;
  const input = $<HTMLInputElement>('[data-search-input]', dialog)!;
  const list = $<HTMLUListElement>('[data-search-results]', dialog)!;
  const hint = $<HTMLElement>('[data-search-hint]', dialog)!;
  const empty = $<HTMLElement>('[data-search-empty]', dialog)!;
  const failure = $<HTMLElement>('[data-search-error]', dialog);
  let active = -1;

  const open = () => {
    load().catch(() => {});
    if (!dialog.open) dialog.showModal();
    input.select();
    render();
  };
  const close = () => dialog.close();
  dialog.addEventListener('close', flushNoResults);

  const render = async () => {
    const raw = input.value.trim();
    const q = norm(raw);
    let items: Item[];
    try {
      items = index ?? (await load());
    } catch {
      // Erro técnico (rede, arquivo): não é "sem resultado", então não dispara o evento nem oferece o filtro vazio.
      cancelNoResults();
      list.innerHTML = '';
      hint.hidden = true;
      empty.hidden = true;
      if (failure) failure.hidden = false;
      active = -1;
      input.setAttribute('aria-activedescendant', '');
      return;
    }
    if (failure) failure.hidden = true;
    hint.hidden = false;
    const terms = q.split(/\s+/).filter(Boolean);
    const results = terms.length
      ? items.map((it) => [it, score(it, terms)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([it]) => it)
      : items.slice(0, 6);
    hint.textContent = terms.length ? `${results.length} ${results.length === 1 ? 'anúncio encontrado' : 'anúncios encontrados'}` : 'Recém-chegadas ao galpão:';
    const none = terms.length > 0 && !results.length;
    empty.hidden = !none;
    if (none) {
      personalizeWa($<HTMLAnchorElement>('[data-wa-searched]', empty), raw);
      reportNoResults('busca', raw);
    } else cancelNoResults();
    active = results.length ? 0 : -1;
    list.innerHTML = results
      .slice(0, 12)
      .map(
        (it, i) => `<li role="option" id="sr-${i}" aria-selected="${i === active}"><a href="${it.u}"><img src="${it.i}" alt="" width="64" height="48" loading="lazy"><div><strong>${highlight(it.n, terms)}</strong><span>${escapeHtml([it.c, it.y ? `ano ${it.y}` : '', it.h].filter(Boolean).join(' · '))}</span></div></a></li>`,
      )
      .join('');
    input.setAttribute('aria-activedescendant', active >= 0 ? `sr-${active}` : '');
  };

  const move = (d: number) => {
    const opts = $$<HTMLElement>('[role="option"]', list);
    if (!opts.length) return;
    active = (active + d + opts.length) % opts.length;
    opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === active)));
    opts[active].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', `sr-${active}`);
  };

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-controls', 'search-results');
  input.setAttribute('aria-expanded', 'true');
  list.id = 'search-results';

  input.addEventListener('input', () => render());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const a = $<HTMLAnchorElement>(`#sr-${active} a`, list);
      if (a) location.href = a.href;
      else if (input.value.trim()) location.href = `/maquinas/?q=${encodeURIComponent(input.value.trim())}`;
    }
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  $('[data-search-close]', dialog)?.addEventListener('click', close);
  $('[data-search-clear]', dialog)?.addEventListener('click', () => { input.value = ''; render(); input.focus(); });
  $('[data-search-retry]', dialog)?.addEventListener('click', () => { render(); input.focus(); });

  document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-search-open]')) { e.preventDefault(); open(); }
  });
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); open(); }
  });
  // Pré-carrega o índice quando o usuário demonstra intenção, ou no ocioso
  const preload = () => { load().catch(() => {}); };
  for (const t of $$('[data-search-open]')) {
    t.addEventListener('pointerenter', preload, { once: true });
    t.addEventListener('focus', preload, { once: true });
  }
  onIdle(preload, 4000);
}
