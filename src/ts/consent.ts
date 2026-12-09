/**
 * Aviso de cookies (LGPD) e carregamento das ferramentas de marketing.
 * As ferramentas (GTM, Meta Pixel, Clarity via GTM) carregam já na primeira visita.
 * Quem clica em "Não quero" para o rastreamento na hora e não é rastreado nas visitas seguintes.
 */
import { $, $$ } from './dom';

const KEY = 'thr-consent';
const COOKIE = 'thr_consent';
const MAX_AGE = 60 * 60 * 24 * 365; // 12 meses
type Choice = 'granted' | 'denied';

declare global {
  interface Window {
    dataLayer: unknown[];
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    clarity?: (...args: unknown[]) => void;
  }
}

window.dataLayer = window.dataLayer || [];
function gtag(..._args: unknown[]) { window.dataLayer.push(arguments); }

let current: Choice | null = null;

/** Envia um evento para o GTM (e Meta Pixel), exceto se o visitante recusou. */
export function track(event: string, params: Record<string, unknown> = {}): void {
  if (current === 'denied') return;
  window.dataLayer.push({ event, ...params });
  if (event.startsWith('whatsapp')) window.fbq?.('track', 'Contact');
}

function readChoice(): Choice | null {
  const ok = (v: unknown): v is Choice => v === 'granted' || v === 'denied';
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (o && ok(o.c) && o.exp > Date.now()) return o.c;
  } catch { /* segue para o cookie */ }
  const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=(granted|denied)`));
  return m ? (m[1] as Choice) : null;
}

function saveChoice(c: Choice): void {
  try { localStorage.setItem(KEY, JSON.stringify({ c, exp: Date.now() + MAX_AGE * 1000 })); } catch { /* sem localStorage */ }
  document.cookie = `${COOKIE}=${c}; max-age=${MAX_AGE}; path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}

/** Apaga os cookies de rastreamento no host atual e nos domínios pai. */
function clearTrackingCookies(): void {
  const re = /^(_ga.*|_gid|_gat.*|_gcl_.*|_fbp|_fbc|_clck|_clsk)$/;
  const parts = location.hostname.split('.');
  const domains = ['']; // host atual
  for (let i = 0; i < parts.length - 1; i++) domains.push(`; domain=.${parts.slice(i).join('.')}`);
  for (const pair of document.cookie.split('; ')) {
    const name = pair.split('=')[0];
    if (!re.test(name)) continue;
    for (const d of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
  }
}

function stopTracking(): void {
  gtag('consent', 'update', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  window.fbq?.('consent', 'revoke');
  window.clarity?.('consent', false);
  clearTrackingCookies();
}

function loadMarketing(cfg: { gtm?: string; metaPixel?: string }): void {
  if (cfg.gtm && !document.getElementById('gtm-js')) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.id = 'gtm-js';
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${cfg.gtm}`;
    document.head.append(s);
  }
  if (cfg.metaPixel && !window.fbq) {
    const n: any = (window.fbq = function (...args: unknown[]) { n.callMethod ? n.callMethod(...args) : n.queue.push(args); });
    window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.append(s);
    window.fbq('init', cfg.metaPixel);
    window.fbq('track', 'PageView');
  }
}

export function initConsent(): void {
  const cfgEl = document.getElementById('analytics-config');
  const banner = $<HTMLElement>('[data-consent]');
  const cfg = cfgEl ? JSON.parse(cfgEl.textContent || '{}') : {};
  current = readChoice();

  // Consent Mode v2: liberado por padrão; negado só para quem já recusou
  const v = current === 'denied' ? 'denied' : 'granted';
  gtag('consent', 'default', { ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v });

  // Quem recusou antes: as ferramentas nem são carregadas
  if (current !== 'denied') loadMarketing(cfg);

  const root = document.documentElement;
  const show = () => {
    if (!banner) return;
    banner.hidden = false;
    root.style.setProperty('--consent-h', `${banner.offsetHeight}px`);
  };
  const hide = () => {
    if (banner) banner.hidden = true;
    root.style.removeProperty('--consent-h');
  };

  if (!current && banner) show();
  addEventListener('resize', () => { if (banner && !banner.hidden) show(); });

  for (const b of $$<HTMLButtonElement>('[data-consent-choice]')) {
    b.addEventListener('click', () => {
      const c = b.dataset.consentChoice as Choice;
      current = c;
      saveChoice(c);
      hide();
      if (c === 'denied') stopTracking();
    });
  }
}
