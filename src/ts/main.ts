/**
 * THR Máquinas — scripts do site (TypeScript → esbuild → /assets/app.[hash].js)
 * Tudo é aprimoramento progressivo: o HTML funciona sem JavaScript.
 */
import { initSearch } from './search';
import { initCatalog } from './catalog';
import { initGallery } from './gallery';
import { initConsent, track } from './consent';
import { $, $$, reducedMotion, onIdle } from './dom';
import { captureAttribution, getAttribution } from './attribution';
import { intentOf } from './whatsapp';
import { telefoneBrasileiro } from '../worker/antispam';

// ---------- Cabeçalho: estado ao rolar + progresso de leitura (fallback) ----------
function initHeader(): void {
  const header = $('[data-header]');
  if (!header) return;
  const supportsTimeline = CSS.supports('animation-timeline: scroll()');
  const bar = $<HTMLElement>('.scroll-progress span', header);
  let ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 8);
    if (!supportsTimeline && bar) {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.setProperty('--progress', String(max > 0 ? Math.min(1, y / max) : 0));
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

// ---------- Navegação (menu móvel e mega-menu) ----------
function initNav(): void {
  const burger = $<HTMLButtonElement>('[data-burger]');
  const nav = $('[data-nav]');
  const close = () => {
    nav?.classList.remove('is-open');
    burger?.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('nav-open');
  };
  burger?.addEventListener('click', () => {
    const open = burger.getAttribute('aria-expanded') !== 'true';
    // A faixa de aviso fica acima do cabeçalho e rola com a página: no topo, o cabeçalho ainda
    // não encostou em 0, então o menu (fixo) desce o mesmo tanto para começar logo abaixo dele.
    if (open) nav?.style.setProperty('--nav-offset', `${Math.max(0, $('[data-header]')?.getBoundingClientRect().top ?? 0)}px`);
    burger.setAttribute('aria-expanded', String(open));
    nav?.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('nav-open', open);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  for (const item of $$('[data-mega]')) {
    const toggle = $<HTMLButtonElement>('.nav__toggle', item)!;
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      item.classList.toggle('is-open', open);
    });
    item.addEventListener('focusout', (e) => {
      if (!item.contains(e.relatedTarget as Node) && matchMedia('(min-width: 961px)').matches) {
        toggle.setAttribute('aria-expanded', 'false');
        item.classList.remove('is-open');
      }
    });
  }
}

// ---------- Revelação ao rolar ----------
function initReveal(): void {
  const items = $$('[data-reveal], [data-reveal-group]');
  for (const g of $$('[data-reveal-group]')) [...g.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(Math.min(i, 8))));
  if (reducedMotion() || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-in'));
    return;
  }
  // O título de seção começa todo recortado (clip-path) e o Chrome desconta o recorte do próprio
  // alvo: observado direto, ele nunca "entra" na tela e fica invisível. Por isso observa o pai.
  const targets = new Map<Element, Element[]>();
  for (const el of items) {
    const t = el.matches('.section-title') && el.parentElement ? el.parentElement : el;
    targets.set(t, [...(targets.get(t) ?? []), el]);
  }
  // threshold 0: revela assim que a borda do bloco passa da linha de 92% da tela. Com um limite
  // em fração (ex.: 0.08), uma grade alta no celular (18 cards ≈ 10.000 px) nunca chega a 8%
  // visível, e o Safari só avisa quando a fração cruza o limite: a grade ficava invisível.
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        targets.get(e.target)?.forEach((el) => el.classList.add('is-in'));
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 },
  );
  targets.forEach((_, t) => io.observe(t));
}

// ---------- Faixa de aviso: o "NÃO trabalhamos com" fica, só o complemento troca ----------
// Troca a cada 2 s (pedido do cliente): a troca apaga o atual (300 ms) e depois acende o próximo
// (300 ms), sem sobrepor, então cada complemento fica 1,4 s inteiro na tela. Para com o mouse em
// cima, com a aba em segundo plano e no botão de pausa. Com redução de movimento também troca,
// sem fade (o CSS global zera a transição), no mesmo ritmo de 2 s.
function initNotice(): void {
  const bar = $<HTMLElement>('[data-notice]');
  const items = bar ? $$<HTMLElement>('.notice__item', bar) : [];
  if (!bar || items.length < 2) return;
  const toggle = $<HTMLButtonElement>('[data-notice-toggle]', bar);
  const CYCLE = 2000; // de um complemento ao próximo
  let i = 0;
  let timer: number | undefined;
  let paused = false;
  let hover = false;
  const schedule = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(next, ms); };
  function next(): void {
    if (paused) return;
    if (hover || document.hidden) return schedule(1000);
    items[i].classList.remove('is-active');
    i = (i + 1) % items.length;
    items[i].classList.add('is-active');
    schedule(CYCLE);
  }
  bar.addEventListener('mouseenter', () => { hover = true; });
  bar.addEventListener('mouseleave', () => { hover = false; });
  if (toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      paused = !paused;
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.setAttribute('aria-label', paused ? 'Retomar avisos' : 'Pausar avisos');
      if (paused) clearTimeout(timer);
      else schedule(CYCLE);
    });
  }
  schedule(CYCLE);
}

// ---------- Vídeo do galpão (carrega depois da página; respeita economia de dados) ----------
function initHeroVideo(): void {
  const wrap = $('[data-hero-video]');
  const video = wrap && $<HTMLVideoElement>('video', wrap);
  const toggle = $<HTMLButtonElement>('[data-video-toggle]');
  if (!wrap || !video) return;
  const conn = (navigator as any).connection;
  if (reducedMotion() || conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? '')) return;
  onIdle(() => {
    const tall = matchMedia('(max-width: 700px)').matches;
    // 1920 só quando a tela pede (largura × DPR) e a conexão não é lenta
    const hd = innerWidth * devicePixelRatio > 1400 && !/3g$/.test(conn?.effectiveType ?? '');
    const [webm, mp4] = (tall ? video.dataset.tall! : hd ? video.dataset.hd! : video.dataset.wide!).split('|');
    video.innerHTML = `<source src="${webm}" type="video/webm"><source src="${mp4}" type="video/mp4">`;
    video.load();
    video.addEventListener('playing', () => video.classList.add('is-playing'), { once: true });
    const io = new IntersectionObserver(([e]) => {
      if (toggle?.getAttribute('aria-pressed') === 'true') return;
      if (e.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    io.observe(wrap);
    if (toggle) {
      toggle.hidden = false;
      toggle.addEventListener('click', () => {
        const paused = toggle.getAttribute('aria-pressed') !== 'true';
        toggle.setAttribute('aria-pressed', String(paused));
        toggle.setAttribute('aria-label', paused ? 'Reproduzir vídeo de fundo' : 'Pausar vídeo de fundo');
        if (paused) video.pause(); else video.play().catch(() => {});
      });
    }
  }, 1200);
}


// ---------- Carrossel de avaliações ----------
function initScrollers(): void {
  for (const wrap of $$('.reviews')) {
    const track = $<HTMLElement>('[data-scroller]', wrap);
    if (!track) continue;
    for (const b of $$<HTMLButtonElement>('[data-scroll]', wrap)) {
      b.addEventListener('click', () => {
        const card = track.firstElementChild as HTMLElement | null;
        const delta = (card?.offsetWidth ?? 320) + 16;
        track.scrollBy({ left: Number(b.dataset.scroll) * delta, behavior: reducedMotion() ? 'auto' : 'smooth' });
      });
    }
  }
  // Trilho de categorias rolável no celular: deixa a categoria atual à vista
  for (const rail of $$<HTMLElement>('.cat-rail ul')) {
    const active = $<HTMLElement>('[aria-current]', rail)?.parentElement;
    if (active && rail.scrollWidth > rail.clientWidth) rail.scrollLeft = active.offsetLeft - rail.offsetLeft - 16;
  }
}

// ---------- Mapa sob demanda ----------
function initMaps(): void {
  for (const map of $$<HTMLElement>('[data-map]')) {
    $('[data-map-load]', map)?.addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = map.dataset.map!;
      f.title = 'Mapa: localização da THR Máquinas';
      f.loading = 'lazy';
      f.referrerPolicy = 'no-referrer-when-downgrade';
      map.append(f);
      $('.map__placeholder', map)?.remove();
    });
  }
}

// ---------- Compartilhar ----------
function initShare(): void {
  for (const b of $$<HTMLButtonElement>('[data-share]')) {
    b.addEventListener('click', async () => {
      const data = { title: b.dataset.shareTitle, url: b.dataset.shareUrl };
      try {
        if (navigator.share) await navigator.share(data);
        else {
          await navigator.clipboard.writeText(data.url!);
          const label = $('span', b)!;
          const old = label.textContent;
          label.textContent = 'Link copiado';
          setTimeout(() => (label.textContent = old), 2000);
        }
      } catch { /* cancelado */ }
    });
  }
}

// ---------- Envio do lead para a planilha (Worker /api/lead) ----------
function sendLead(kind: string | undefined, data: FormData): void {
  const f = (k: string) => String(data.get(k) ?? '').trim();
  const sell = kind === 'sell';
  const campos: Record<string, string> = sell
    ? { 'Formulário': 'Venda de máquina', Empresa: f('Empresa'), 'Tipo de máquina': f('Tipo de máquina'), 'Marca e modelo': f('Marca e modelo'), Ano: f('Ano'), Cidade: f('Cidade'), 'Situação': f('Situação'), Mensagem: f('Observações') }
    : { 'Formulário': 'Contato', Assunto: f('Assunto'), Mensagem: f('Mensagem') };
  const a = getAttribution();
  const body = JSON.stringify({ formulario: sell ? 'venda' : 'contato', nome: f('Nome'), telefone: f('Telefone'), website: f('website'), campos, pagina: location.pathname, landing: a.landing, referrer: a.referrer, utm: a.utm });
  fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

// ---------- Formulários que abrem o WhatsApp ----------
function initWaForms(): void {
  const phone = (document.querySelector('a.wa-float') as HTMLAnchorElement | null)?.href.match(/wa\.me\/(\d+)/)?.[1];
  for (const form of $$<HTMLFormElement>('[data-wa-form]')) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $<HTMLElement>('[data-form-error]', form)!;
      const invalid = [...form.querySelectorAll<HTMLInputElement>('[required]')].filter((f) => !f.value.trim() || !f.checkValidity());
      form.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
      if (invalid.length) {
        invalid.forEach((f) => f.setAttribute('aria-invalid', 'true'));
        err.textContent = `Preencha: ${invalid.map((f) => form.querySelector(`label[for="${f.id}"]`)?.textContent?.replace(/\(opcional\)/, '').trim()).join(', ')}.`;
        err.hidden = false;
        invalid[0].focus();
        return;
      }
      const tel = form.querySelector<HTMLInputElement>('[name="Telefone"]');
      if (tel && !telefoneBrasileiro(tel.value)) {
        tel.setAttribute('aria-invalid', 'true');
        err.textContent = 'Confira o WhatsApp: informe um número válido, com DDD.';
        err.hidden = false;
        tel.focus();
        return;
      }
      err.hidden = true;
      const kind = form.dataset.waForm;
      const lines = [kind === 'sell' ? 'Olá! Quero vender uma máquina industrial.' : 'Olá! Vim pelo site da THR Máquinas.', ''];
      const data = new FormData(form);
      for (const [k, v] of data) if (k !== 'Telefone' && k !== 'website' && String(v).trim()) lines.push(`*${k}:* ${String(v).trim()}`);
      if (kind === 'sell') lines.push('', 'Vou enviar as fotos da máquina nesta conversa.');
      // lead_phone (E.164) alimenta as conversões otimizadas do Google Ads; a tag do Google faz o hash antes de enviar.
      const assunto = String(data.get('Assunto') ?? '');
      const intent = kind === 'sell' || /vender/i.test(assunto) ? 'venda' : /comprar/i.test(assunto) ? 'compra' : 'contato';
      track('whatsapp_form', { form: kind, lead_phone: telefoneBrasileiro(tel?.value ?? '') || undefined, lead_intent: intent, cta_origin: 'formulario', page_type: document.body.dataset.pageType });
      sendLead(kind, data);
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
    });
  }
}

// ---------- Barra fixa da página de máquina ----------
function initStickyCta(): void {
  const bar = $('[data-sticky-cta]');
  const anchor = $('.product__actions');
  if (!bar || !anchor) return;
  new IntersectionObserver(([e]) => bar.classList.toggle('is-visible', !e.isIntersecting && e.boundingClientRect.top < 0)).observe(anchor);
}

// ---------- WhatsApp flutuante: some no celular enquanto o topo da home (que já tem os botões) está na tela ----------
function initWaFloat(): void {
  const hero = $('.hero');
  if (!hero || !$('.wa-float') || !('IntersectionObserver' in window)) return;
  // Olha só a faixa de baixo da tela (30%), onde o botão fica: some enquanto o topo da home ocupa
  // essa faixa. Limite 0 de propósito: o Safari só avisa quando a fração visível cruza um limite.
  new IntersectionObserver(([e]) => document.documentElement.classList.toggle('wa-float-off', e.isIntersecting), { rootMargin: '-70% 0px 0px 0px' }).observe(hero);
}

// ---------- Rastreamento de cliques no WhatsApp e no telefone (eventos do GTM: ver README, "Rastreamento") ----------
/** Área fixa do site onde está o botão; fora delas, a origem é o tipo de página. */
function areaOf(el: Element): string | undefined {
  if (el.closest('.wa-float')) return 'botao_flutuante';
  if (el.closest('.site-footer')) return 'rodape';
  if (el.closest('.nav')) return 'menu';
  if (el.closest('.site-header')) return 'cabecalho';
  if (el.closest('.hero')) return 'banner_principal';
  if (el.closest('[data-wa-form]')) return 'formulario';
  if (el.closest('.faq, .faq-layout, .article__faq')) return 'perguntas_frequentes';
  if (el.closest('[data-search-dialog]')) return 'busca';
  return undefined;
}

/**
 * Um clique = um evento `whatsapp_click` (o mesmo que já conta conversão no Google Ads), agora com
 * a ação (cta_action: whatsapp_solicitar_portfolio, whatsapp_produto…), a origem e a posição do
 * botão, a intenção e a máquina. Todos os parâmetros vão sempre, vazios quando não se aplicam,
 * para o GTM não reaproveitar o valor de um clique anterior. O link vai sem a mensagem.
 */
function waClickParams(a: HTMLAnchorElement): Record<string, unknown> {
  const body = document.body.dataset;
  const pageType = body.pageType ?? 'outra';
  const action = a.dataset.cta ?? 'whatsapp_contato';
  const item = a.closest<HTMLElement>('[data-item-id]')?.dataset ?? body;
  const section = a.closest('section, aside, dialog');
  let url = a.href;
  try { const u = new URL(a.href); url = u.origin + u.pathname; } catch { /* href relativo/estranho: segue como está */ }
  return {
    link_url: url,
    page: location.pathname,
    page_type: pageType,
    cta_action: action,
    cta_origin: a.dataset.ctaOrigin ?? areaOf(a) ?? pageType,
    cta_position: a.dataset.ctaPosition ?? section?.getAttribute('aria-labelledby') ?? section?.id ?? undefined,
    lead_intent: intentOf(action),
    item_id: item.itemId || undefined,
    item_name: item.itemName || undefined,
    item_category: item.itemCategory || body.itemCategory || undefined,
  };
}

function initTracking(): void {
  document.addEventListener('click', (e) => {
    const el = e.target as Element;
    const wa = el.closest<HTMLAnchorElement>('[data-track="whatsapp"]');
    if (wa) return track('whatsapp_click', waClickParams(wa));
    const tel = el.closest<HTMLAnchorElement>('a[href^="tel:"]');
    if (tel) track('phone_click', { link_url: tel.href, page: location.pathname });
  });
}

captureAttribution();
initHeader();
initNav();
initReveal();
initNotice();
initHeroVideo();
initScrollers();
initMaps();
initShare();
initWaForms();
initStickyCta();
initWaFloat();
initSearch();
initCatalog();
initGallery();
initConsent();
initTracking();
