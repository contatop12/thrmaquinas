import { html, raw, jsonLd, type Raw } from './html.ts';
import { icon, brand, spriteFor } from './icons.ts';
import { site, absolute, whatsappUrl, topCategories, categories, fullAddress } from './data.ts';
import { organization, website } from './seo.ts';
import { waButton } from './components.ts';

export interface Assets {
  css: string;
  js: string;
  fonts: string[];
}

export interface PageOpts {
  path: string;
  title: string;
  description: string;
  main: Raw;
  ogImage?: string;
  ogImageAlt?: string;
  ogType?: 'website' | 'article' | 'product';
  jsonld?: object[];
  preload?: Raw;
  bodyClass?: string;
  noindex?: boolean;
  /** Barra fixa de ação no celular (página de máquina) */
  stickyBar?: Raw;
  modified?: string;
}

const NAV = [
  { path: '/maquinas/', label: 'Máquinas à venda', mega: true },
  { path: '/compra-de-maquinas/', label: 'Vender minha máquina' },
  { path: '/sobre-nos/', label: 'Sobre a THR' },
  { path: '/blog/', label: 'Blog' },
  { path: '/contato/', label: 'Contato' },
];

/**
 * Faixa de aviso acima do menu (content/site.json → notice). Mostra uma frase por vez, trocando
 * a cada 4 s (src/ts/main.ts, initNotice); sem JavaScript fica a primeira. Leitores de tela
 * recebem a frase completa (notice.text) uma vez só, e com redução de movimento é ela que
 * aparece, parada.
 */
function notice(): Raw | '' {
  const items = site.notice?.items.map((t) => t.trim()).filter(Boolean) ?? [];
  if (!items.length) return '';
  const strongNo = (t: string) => (t.startsWith('NÃO ') ? html`<strong>NÃO</strong>${t.slice(3)}` : t);
  return html`<div class="notice" role="note">
  <p class="notice__text">${strongNo(site.notice!.text.trim() || items.join(' '))}</p>
  <div class="notice__slides" aria-hidden="true">
    ${items.map((t, i) => html`<p class="notice__slide${raw(i === 0 ? ' is-active' : '')}">${icon('triangle-alert', 'icon notice__icon')}<span>${strongNo(t)}</span></p>`)}
  </div>
</div>`;
}

function header(path: string): Raw {
  const isActive = (p: string) => (p === '/maquinas/' ? path.startsWith('/maquinas') || path.startsWith('/produto') || path.startsWith('/categoria-produto') : path.startsWith(p));
  return html`<header class="site-header" data-header>
  <div class="wrap site-header__bar">
    <a class="brand" href="/" aria-label="THR Máquinas, página inicial"><img src="/media/brand/logo-azul.svg" width="84" height="64" alt="THR Máquinas"></a>
    <nav class="nav" id="nav" aria-label="Principal" data-nav>
      <ul class="nav__list">
        ${NAV.map((n) =>
          n.mega
            ? html`<li class="nav__item has-mega" data-mega>
          <a class="nav__link" href="${n.path}"${raw(isActive(n.path) ? ' aria-current="page"' : '')}>${n.label}</a>
          <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="mega" aria-label="Abrir categorias de máquinas">${icon('chevron-down')}</button>
          <div class="mega" id="mega">
            <ul class="mega__list">
              ${topCategories().map(
                (c) => html`<li><a href="${c.path}"><span>${c.name}</span><span class="count">${c.products.length}</span></a>${c.children.filter((k) => k.products.length).length ? html`<ul>${c.children.filter((k) => k.products.length).map((k) => html`<li><a href="${k.path}">${k.name} <span class="count">${k.products.length}</span></a></li>`)}</ul>` : ''}</li>`,
              )}
            </ul>
            <a class="mega__all" href="/maquinas/">Ver todas as máquinas disponíveis ${icon('arrow-right')}</a>
          </div>
        </li>`
            : html`<li class="nav__item"><a class="nav__link" href="${n.path}"${raw(isActive(n.path) ? ' aria-current="page"' : '')}>${n.label}</a></li>`,
        )}
      </ul>
      <div class="nav__mobile-extra">
        ${waButton(whatsappUrl(), 'Chamar no WhatsApp')}
        <a class="btn btn--ghost" href="tel:${site.phone.replace(/[^+\d]/g, '')}">${icon('phone')}<span>${site.phoneDisplay}</span></a>
      </div>
    </nav>
    <div class="site-header__tools">
      <button class="search-trigger" type="button" data-search-open aria-label="Buscar máquinas">${icon('search')}<span>Buscar máquina</span><kbd>/</kbd></button>
      <a class="btn btn--wa btn--sm header-wa" href="${whatsappUrl()}" target="_blank" rel="noopener" data-track="whatsapp">${brand('whatsapp')}<span>${site.phoneDisplay}</span></a>
      <button class="icon-btn nav-burger" type="button" aria-expanded="false" aria-controls="nav" aria-label="Abrir menu" data-burger><span></span><span></span><span></span></button>
    </div>
  </div>
  <div class="scroll-progress" aria-hidden="true"><span></span></div>
</header>`;
}

function footer(): Raw {
  const year = new Date().getFullYear();
  return html`<footer class="site-footer">
  <div class="hazard" aria-hidden="true"></div>
  <div class="wrap site-footer__grid">
    <div class="site-footer__brand">
      <img src="/media/brand/logo-branco.svg" width="126" height="96" alt="THR Máquinas" loading="lazy">
      <p>${site.tagline}. Máquinas à pronta-entrega e compra de equipamentos parados, desde ${site.foundingYear}.</p>
      <ul class="social" aria-label="THR Máquinas nas redes sociais">
        <li><a href="${site.social.instagram}" target="_blank" rel="noopener me" aria-label="Instagram">${brand('instagram')}</a></li>
        <li><a href="${site.social.facebook}" target="_blank" rel="noopener me" aria-label="Facebook">${brand('facebook')}</a></li>
        <li><a href="${site.social.linkedin}" target="_blank" rel="noopener me" aria-label="LinkedIn">${brand('linkedin')}</a></li>
        <li><a href="${site.social.tiktok}" target="_blank" rel="noopener me" aria-label="TikTok">${brand('tiktok')}</a></li>
      </ul>
    </div>
    <nav class="site-footer__col" aria-label="Máquinas por categoria">
      <h2>Máquinas</h2>
      <ul>${categories.filter((c) => c.products.length && !c.parent).map((c) => html`<li><a href="${c.path}">${c.name}</a></li>`)}<li><a href="/maquinas/">Todas as máquinas</a></li></ul>
    </nav>
    <nav class="site-footer__col" aria-label="Institucional">
      <h2>Empresa</h2>
      <ul>
        <li><a href="/compra-de-maquinas/">Vender minha máquina</a></li>
        <li><a href="/sobre-nos/">Sobre a THR</a></li>
        <li><a href="/blog/">Blog</a></li>
        <li><a href="/contato/">Contato</a></li>
        <li><a href="/politica-de-privacidade/">Política de privacidade</a></li>
      </ul>
    </nav>
    <div class="site-footer__col">
      <h2>Fale com a gente</h2>
      <address>
        <a href="${whatsappUrl()}" target="_blank" rel="noopener" data-track="whatsapp">${brand('whatsapp')}${site.phoneDisplay}</a>
        <a href="mailto:${site.email}">${icon('mail')}${site.email}</a>
        <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.mapsQuery)}" target="_blank" rel="noopener">${icon('map-pin')}<span>${fullAddress()}</span></a>
      </address>
    </div>
  </div>
  <div class="wrap site-footer__bottom">
    <p>© ${year} ${site.name}. Todos os direitos reservados.</p>
    <p class="credit">Desenvolvido por <a href="https://p12digital.com.br/" target="_blank" rel="noopener">P12 Digital</a></p>
  </div>
</footer>`;
}

function searchDialog(): Raw {
  return html`<dialog class="search" data-search-dialog aria-label="Buscar máquinas">
  <form class="search__form" method="dialog" role="search" action="/maquinas/">
    ${icon('search', 'icon search__icon')}
    <label class="sr-only" for="search-input">Buscar por máquina, marca ou modelo</label>
    <input id="search-input" name="q" type="search" placeholder="Torno CNC, Mazak, retífica, 2009…" autocomplete="off" spellcheck="false" data-search-input>
    <button class="icon-btn" type="button" data-search-close aria-label="Fechar busca">${icon('x')}</button>
  </form>
  <div class="search__body">
    <p class="search__hint" data-search-hint>Digite o tipo de máquina, a marca, o modelo ou o ano.</p>
    <ul class="search__results" data-search-results role="listbox" aria-label="Resultados"></ul>
    <div class="search__empty" data-search-empty hidden>
      <p>Nenhuma máquina disponível com esse termo agora.</p>
      <a class="btn btn--wa btn--sm" href="${whatsappUrl('Olá! Estou procurando uma máquina que não encontrei no site:')}" target="_blank" rel="noopener" data-track="whatsapp">${brand('whatsapp')}<span>Pedir essa máquina no WhatsApp</span></a>
    </div>
  </div>
</dialog>`;
}

function consent(): Raw {
  if (!site.analytics.gtm) return raw('');
  return html`<div class="consent" data-consent hidden role="region" aria-label="Aviso de cookies">
  <p>Usamos cookies para melhorar sua experiência e medir o desempenho do site. <a href="/politica-de-privacidade/">Saiba mais</a>.</p>
  <div class="consent__actions">
    <button class="consent__no" type="button" data-consent-choice="denied">Não quero</button>
    <button class="btn btn--primary btn--sm" type="button" data-consent-choice="granted">Entendi</button>
  </div>
</div>`;
}

/** Regras de pré-carregamento: o navegador pré-renderiza páginas internas ao passar o mouse. */
const SPECULATION = raw(`<script type="speculationrules">${JSON.stringify({
  prerender: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/media/*' } }, { not: { selector_matches: '[rel~=nofollow],[target=_blank]' } }] }, eagerness: 'moderate' }],
  prefetch: [{ urls: ['/maquinas/'], eagerness: 'eager' }],
})}</script>`);

const stripContext = (o: object) => {
  const { ['@context']: _c, ...rest } = o as Record<string, unknown>;
  return rest;
};

export function page(o: PageOpts, assets: Assets): string {
  const url = absolute(o.path);
  const ogImage = absolute(o.ogImage ?? '/media/og/thr-maquinas.jpg');
  const title = o.title;
  const doc = html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script>document.documentElement.classList.add('js')</script>
<title>${title}</title>
<meta name="description" content="${o.description}">
<link rel="canonical" href="${url}">
${o.noindex ? raw('<meta name="robots" content="noindex, follow">') : raw('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">')}
${assets.fonts.map((f) => html`<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`)}
${o.preload ?? ''}
<link rel="stylesheet" href="${assets.css}">
<script type="module" src="${assets.js}"></script>
<meta name="theme-color" content="#00348D">
<meta name="color-scheme" content="light">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="/media/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/media/brand/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/media/brand/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="alternate" type="text/plain" href="/llms.txt" title="Resumo do site para assistentes de IA">
<meta property="og:type" content="${o.ogType === 'product' ? 'product' : o.ogType ?? 'website'}">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="${site.name}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${o.description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${o.ogImageAlt ?? `${site.name}: máquinas industriais usadas em São Paulo`}">
${o.modified ? html`<meta property="og:updated_time" content="${o.modified}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="geo.region" content="BR-SP">
<meta name="geo.placename" content="São Paulo">
${jsonLd({ '@context': 'https://schema.org', '@graph': [organization(), website(), ...(o.jsonld ?? [])].map(stripContext) })}
${SPECULATION}
</head>
<body class="${o.bodyClass ?? ''}">
<a class="skip-link" href="#main">Pular para o conteúdo</a>
${notice()}
${header(o.path)}
<main id="main" tabindex="-1">
${o.main}
</main>
${footer()}
${o.stickyBar ?? ''}
<a class="wa-float" href="${whatsappUrl()}" target="_blank" rel="noopener" aria-label="Conversar com a THR Máquinas no WhatsApp" data-track="whatsapp">${brand('whatsapp')}</a>
${searchDialog()}
${consent()}
${site.analytics.gtm ? html`<script type="application/json" id="analytics-config">${raw(JSON.stringify(site.analytics))}</script>` : ''}
</body>
</html>`;
  return doc.value.replace(/(<body[^>]*>)/, (m) => m + spriteFor(doc.value));
}
