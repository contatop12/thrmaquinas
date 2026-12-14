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
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        targets.get(e.target)?.forEach((el) => el.classList.add('is-in'));
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  targets.forEach((_, t) => io.observe(t));
}

// ---------- Texto digitado no hero ----------
function initTyped(): void {
  const host = $<HTMLElement>('[data-typed]');
  const out = host && $<HTMLElement>('.typed__text', host);
  if (!host || !out || reducedMotion()) return;
  const words: string[] = JSON.parse(host.dataset.typed || '[]');
  host.setAttribute('aria-live', 'off');
  let w = 0;
  let i = words[0].length;
  let deleting = true;
  const tick = () => {
    const word = words[w];
    if (deleting) {
      i--;
      if (i <= 0) { deleting = false; w = (w + 1) % words.length; }
    } else {
      i++;
      if (i >= words[w].length) { deleting = true; out.textContent = words[w]; setTimeout(tick, 2200); return; }
    }
    out.textContent = (deleting ? word : words[w]).slice(0, Math.max(i, 0));
    setTimeout(tick, deleting ? 28 : 70);
  };
  setTimeout(tick, 2600);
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
      track('whatsapp_form', { form: kind, lead_phone: telefoneBrasileiro(tel?.value ?? '') || undefined });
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

// ---------- Rastreamento de cliques no WhatsApp e no telefone (eventos do GTM: ver README, "Rastreamento") ----------
function initTracking(): void {
  document.addEventListener('click', (e) => {
    const el = e.target as Element;
    const wa = el.closest<HTMLAnchorElement>('[data-track="whatsapp"]');
    if (wa) return track('whatsapp_click', { link_url: wa.href, page: location.pathname });
    const tel = el.closest<HTMLAnchorElement>('a[href^="tel:"]');
    if (tel) track('phone_click', { link_url: tel.href, page: location.pathname });
  });
}

captureAttribution();
initHeader();
initNav();
initReveal();
initTyped();
initHeroVideo();
initScrollers();
initMaps();
initShare();
initWaForms();
initStickyCta();
initSearch();
initCatalog();
initGallery();
initConsent();
initTracking();
