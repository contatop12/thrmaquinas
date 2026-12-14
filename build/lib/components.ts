import { html, raw, cx, type Raw } from './html.ts';
import { icon, brand } from './icons.ts';
import { media, site, whatsappUrl, productWhatsapp, type Product, type Category, type Pair } from './data.ts';
import { WA_MSG, similarMessage, type WaAction } from '../../src/ts/whatsapp.ts';

// ---------- Imagens responsivas ----------
interface PictureOpts {
  alt: string;
  sizes: string;
  cls?: string;
  eager?: boolean;
  priority?: boolean;
  /** view-transition-name: liga a imagem do card à da página da máquina */
  vt?: string;
}

export function picture(key: string, o: PictureOpts): Raw {
  const m = media[key];
  if (!m) throw new Error(`Imagem fora do manifesto: ${key}`);
  const set = (fmt: string) => m.widths.map((w) => `/media/${key}-${w}.${fmt} ${w}w`).join(', ');
  const fallback = m.widths.find((w) => w >= 800) ?? m.widths[m.widths.length - 1];
  return html`<picture class="${o.cls ?? ''}" style="--ph:${m.color}${o.vt ? `;view-transition-name:${o.vt}` : ''}"><source type="image/avif" srcset="${set('avif')}" sizes="${o.sizes}"><img src="/media/${key}-${fallback}.webp" srcset="${set('webp')}" sizes="${o.sizes}" width="${m.w}" height="${m.h}" alt="${o.alt}" ${raw(o.eager ? '' : 'loading="lazy" ')}decoding="${o.eager ? 'sync' : 'async'}"${raw(o.priority ? ' fetchpriority="high"' : '')}></picture>`;
}

export const imgUrl = (key: string, w = 1200) => {
  const m = media[key];
  const width = m.widths.find((x) => x >= w) ?? m.widths[m.widths.length - 1];
  return `/media/${key}-${width}.webp`;
};

// ---------- Rastreamento dos cliques no WhatsApp ----------
/**
 * O que o clique significa para o GA4 (src/ts/main.ts, evento whatsapp_click): a ação
 * (cta_action), a área do site (cta_origin) e o lugar do botão (cta_position). Sem origem, o
 * navegador deduz pela área da página (cabeçalho, rodapé, banner…) ou pelo tipo de página.
 */
export interface Track {
  action: WaAction;
  origin?: string;
  position?: string;
}
export const trackAttrs = (t?: Track): Raw =>
  t ? html` data-cta="${t.action}"${t.origin ? html` data-cta-origin="${t.origin}"` : ''}${t.position ? html` data-cta-position="${t.position}"` : ''}` : raw('');

/** Dados da máquina para o rastreamento (página da máquina e cards). */
export const itemAttrs = (p: Product): Raw =>
  html` data-item-id="${p.slug}" data-item-name="${p.name}" data-item-category="${p.primary.name}"`;

// ---------- Botões ----------
export const waButton = (href: string, label: string, cls = '', track?: Track) =>
  html`<a class="${cx('btn btn--wa', cls)}" href="${href}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs(track)}>${brand('whatsapp')}<span>${label}</span></a>`;

/** "Solicitar portfólio atualizado": WhatsApp com a mensagem do portfólio. */
export const portfolioButton = (cls = '', origin?: string, position = 'aviso_estoque') =>
  waButton(whatsappUrl(WA_MSG.portfolio), 'Solicitar portfólio atualizado', cls, { action: 'whatsapp_solicitar_portfolio', origin, position });

export const btn = (href: string, label: string, variant = 'primary', ic?: string) =>
  html`<a class="btn btn--${variant}" href="${href}">${ic ? icon(ic) : ''}<span>${label}</span></a>`;

// ---------- Card "plaqueta" de máquina ----------
export const vtName = (slug: string) => `m-${slug.slice(0, 48)}`;

export function plateCard(p: Product, o: { headingLevel?: 2 | 3; eager?: boolean } = {}): Raw {
  const H = `h${o.headingLevel ?? 3}`;
  const cats = p.categories.map((c) => c.slug).join(' ');
  const alt = p.images[1];
  const search = [p.name, p.title, p.brand, p.model, p.year, ...p.categories.map((c) => c.name), ...p.highlights.flat()].filter(Boolean).join(' ');
  return html`<article class="plate-card" data-cats="${cats}" data-year="${p.year ?? ''}" data-name="${p.name}" data-modified="${p.modified}" data-search="${search.toLowerCase()}"${itemAttrs(p)}>
  <a class="plate-card__media" href="${p.path}" tabindex="-1" aria-hidden="true">
    ${picture(p.images[0], { alt: '', sizes: '(min-width: 1200px) 300px, (min-width: 700px) 45vw, 92vw', eager: o.eager, vt: vtName(p.slug) })}
    ${alt ? picture(alt, { alt: '', sizes: '(min-width: 1200px) 300px, (min-width: 700px) 45vw, 92vw', cls: 'is-alt' }) : ''}
    <span class="plate-card__photos">${icon('camera')}${p.images.length} fotos</span>
  </a>
  <div class="plate">
    ${raw(`<${H} class="plate__name">`)}<a href="${p.path}">${p.name}</a>${raw(`</${H}>`)}
    <p class="plate__meta">${[p.brand, p.year ? `ano ${p.year}` : null, p.primary.name].filter(Boolean).join(', ')}</p>
    <dl class="plate__specs">${p.highlights.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    <div class="plate__actions">
      <a class="btn btn--ghost btn--sm" href="${p.path}">Ver ficha técnica</a>
      <a class="btn btn--wa btn--sm btn--icon" href="${productWhatsapp(p)}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs({ action: 'whatsapp_produto', position: 'card' })} aria-label="Tenho interesse em ${p.name} (WhatsApp)">${brand('whatsapp')}</a>
    </div>
  </div>
</article>`;
}

export const plateGrid = (list: Product[], o: { headingLevel?: 2 | 3; eagerFirst?: number; cls?: string } = {}) =>
  html`<div class="${cx('plate-grid', o.cls)}" data-reveal-group>${list.map((p, i) => plateCard(p, { headingLevel: o.headingLevel, eager: i < (o.eagerFirst ?? 0) }))}</div>`;

// ---------- Ficha técnica (tabela) ----------
export const specTable = (specs: Pair[], caption?: string) =>
  html`<table class="spec-table">${caption ? html`<caption>${caption}</caption>` : ''}<tbody>${specs.map(([k, v]) => html`<tr><th scope="row">${k}</th><td>${v}</td></tr>`)}</tbody></table>`;

// ---------- Navegação estrutural ----------
export interface Crumb {
  name: string;
  path: string;
}
export const breadcrumb = (items: Crumb[]) =>
  html`<nav class="crumbs" aria-label="Você está em"><ol>${items.map((c, i) =>
    i === items.length - 1 ? html`<li aria-current="page">${c.name}</li>` : html`<li><a href="${c.path}">${c.name}</a></li>`,
  )}</ol></nav>`;

// ---------- Perguntas frequentes ----------
export const faqList = (items: Pair[], id = 'faq') =>
  html`<div class="faq" id="${id}">${items.map(
    ([q, a], i) => html`<details class="faq__item"${raw(i === 0 ? ' open' : '')}><summary><span>${q}</span>${icon('plus', 'icon faq__icon')}</summary><div class="faq__answer"><p>${raw(a)}</p></div></details>`,
  )}</div>`;

// ---------- Faixa de categorias ----------
// Sem contagem: num link de navegação o número passaria por tamanho do estoque (só os filtros do catálogo contam anúncios).
export function categoryRail(list: Category[], current?: string): Raw {
  return html`<nav class="cat-rail" aria-label="Categorias de máquinas"><ul>
  <li><a href="/maquinas/"${raw(!current ? ' aria-current="page"' : '')}>Todas</a></li>
  ${list.map((c) => html`<li><a href="${c.path}"${raw(current === c.slug ? ' aria-current="page"' : '')}>${c.name}</a></li>`)}
</ul></nav>`;
}

/** Contagem de anúncios num filtro (o número sozinho, com "anúncios" para leitores de tela). */
export const adCount = (n: number) => html`<span class="count">${n}<span class="sr-only"> ${n === 1 ? 'anúncio' : 'anúncios'}</span></span>`;

// ---------- Avaliações ----------
export function reviews(): Raw {
  const r = site.reviews;
  return html`<div class="reviews" data-reveal>
  <div class="reviews__head">
    <p class="reviews__badge">${brand('google')}<span><strong>${r.count} avaliações</strong> no Google</span></p>
    <div class="reviews__nav">
      <button class="icon-btn" type="button" data-scroll="-1" aria-label="Avaliação anterior">${icon('arrow-left')}</button>
      <button class="icon-btn" type="button" data-scroll="1" aria-label="Próxima avaliação">${icon('arrow-right')}</button>
    </div>
  </div>
  <ul class="reviews__track" data-scroller tabindex="0" aria-label="Avaliações de clientes">
    ${r.items.map(
      (it) => html`<li class="review"><blockquote><p>${it.text}</p></blockquote><p class="review__author"><span class="review__avatar" aria-hidden="true">${it.author.charAt(0)}</span>${it.author}</p><p class="review__stars" aria-label="Avaliação publicada no Google">${icon('star')}${icon('star')}${icon('star')}${icon('star')}${icon('star')}</p></li>`,
    )}
  </ul>
</div>`;
}

// ---------- Chamada final ----------
export function ctaBand(o: { title: string; text: string; wa?: string; waLabel?: string; track?: Track; secondary?: Raw }): Raw {
  return html`<section class="cta-band" aria-labelledby="cta-title">
  <div class="wrap cta-band__inner">
    <div>
      <h2 id="cta-title" class="cta-band__title">${o.title}</h2>
      <p>${o.text}</p>
    </div>
    <div class="cta-band__actions">
      ${waButton(o.wa ?? whatsappUrl(), o.waLabel ?? 'Chamar no WhatsApp', 'btn--lg', o.track ?? { action: 'whatsapp_contato', position: 'faixa_final' })}
      ${o.secondary ?? html`<a class="btn btn--outline-light btn--lg" href="tel:${site.phone.replace(/[^+\d]/g, '')}">${icon('phone')}<span>${site.phoneDisplay}</span></a>`}
    </div>
  </div>
</section>`;
}

// ---------- Estoque: o site mostra só parte dele ----------
/** Texto do aviso de rotatividade (acima dos cards). */
export const stockText = (): Raw =>
  html`Nosso estoque tem alta rotatividade. Os equipamentos anunciados representam <strong>apenas parte do nosso portfólio</strong>. Consulte nossa equipe para conhecer todas as opções disponíveis.`;

/** Catálogo: o aviso em destaque, entre o título da página e os filtros. */
export const stockNote = (id: string, origin: string): Raw =>
  html`<div class="stock-note">
  ${icon('package-search', 'icon stock-note__icon')}
  <div class="stock-note__body">
    <h2 id="${id}" class="stock-note__title">Equipamentos em destaque</h2>
    <p>${stockText()}</p>
  </div>
  ${portfolioButton('stock-note__cta', origin)}
</div>`;

/**
 * "Não encontrou a máquina que procura?": faixa azul-marinho logo depois da lista de máquinas
 * (home, catálogo e categorias). No catálogo some quando o filtro não acha nada, porque o
 * próprio aviso de "sem resultado" já oferece o contato (src/ts/catalog.ts).
 */
export function findMachineCta(origin: string): Raw {
  const pos = 'secao_nao_encontrou';
  return html`<section class="find-cta" aria-labelledby="find-title" data-find-cta>
  <div class="wrap find-cta__inner">
    <div class="find-cta__text">
      <h2 id="find-title" class="find-cta__title">Não encontrou a máquina que procura?</h2>
      <p>Nosso estoque tem <strong>alta rotatividade</strong> e recebemos novos equipamentos com frequência. Consulte nosso portfólio atualizado ou informe qual máquina você procura.</p>
    </div>
    <div class="find-cta__actions">
      <a class="btn btn--safety btn--lg" href="${whatsappUrl(WA_MSG.portfolio)}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs({ action: 'whatsapp_solicitar_portfolio', origin, position: pos })}>${brand('whatsapp')}<span>Solicitar portfólio atualizado</span></a>
      <a class="btn btn--outline-light btn--lg" href="${whatsappUrl(WA_MSG.specific)}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs({ action: 'whatsapp_buscar_maquina', origin, position: pos })}>${brand('whatsapp')}<span>Procuro uma máquina específica</span></a>
    </div>
  </div>
</section>`;
}

// ---------- Formulários: qualificação antes do contato ----------
export const qualifyNote = (): Raw =>
  html`<p class="form__qualify">${icon('info', 'icon form__qualify-icon')}<span>Atendimento exclusivo para equipamentos de <strong>usinagem e metalurgia</strong>.</span></p>`;

// ---------- Página da máquina: outras opções ----------
export const similarCta = (p: Product): Raw =>
  html`<aside class="similar-cta" aria-labelledby="similar-title">
  ${icon('package-search', 'icon similar-cta__icon')}
  <div class="similar-cta__body">
    <h2 id="similar-title" class="similar-cta__title">Procura outro modelo?</h2>
    <p>Consulte nossa equipe para conhecer outros modelos, marcas e configurações disponíveis.</p>
  </div>
  ${waButton(whatsappUrl(similarMessage(p.name)), 'Consultar outras opções', 'similar-cta__btn', { action: 'whatsapp_equipamentos_semelhantes', position: 'procura_outro_modelo' })}
</aside>`;

// ---------- Mapa (carrega o iframe só quando pedido) ----------
export function mapFacade(): Raw {
  const q = encodeURIComponent(site.mapsQuery);
  return html`<div class="map" data-map="https://maps.google.com/maps?q=${q}&t=m&z=15&output=embed">
  <div class="map__placeholder">
    ${icon('map-pin', 'icon map__pin')}
    <p><strong>${site.address.street}</strong><br>${site.address.city}, ${site.address.region}, CEP ${site.address.postalCode}</p>
    <div class="map__actions">
      <button class="btn btn--primary btn--sm" type="button" data-map-load>${icon('map')}<span>Ver mapa aqui</span></button>
      <a class="btn btn--ghost btn--sm" href="https://www.google.com/maps/dir/?api=1&destination=${q}" target="_blank" rel="noopener">${icon('navigation')}<span>Como chegar</span></a>
    </div>
  </div>
</div>`;
}

export const sectionHead = (o: { id: string; title: string; lead?: string | Raw; action?: Raw; align?: 'split' | 'stack' }) =>
  html`<header class="${cx('section-head', o.align === 'split' && 'section-head--split')}">
  <div><h2 id="${o.id}" class="section-title" data-reveal>${o.title}</h2>${o.lead ? html`<p class="section-lead">${o.lead}</p>` : ''}</div>
  ${o.action ?? ''}
</header>`;
