/**
 * Consentimento de cookies (LGPD) e carregamento das ferramentas de marketing.
 * Google Tag Manager e Meta Pixel só carregam depois de "Aceitar".
 */
import { $, $$, onIdle } from './dom';

const KEY = 'thr-consent';
type Choice = 'granted' | 'denied';

declare global {
  interface Window { dataLayer: unknown[]; fbq?: (...args: unknown[]) => void; _fbq?: unknown }
}

window.dataLayer = window.dataLayer || [];
function gtag(..._args: unknown[]) { window.dataLayer.push(arguments); }

/** Envia um evento para o GTM (e Meta Pixel), se o usuário consentiu. */
export function track(event: string, params: Record<string, unknown> = {}): void {
  window.dataLayer.push({ event, ...params });
  if (event.startsWith('whatsapp')) window.fbq?.('track', 'Contact');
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
  let choice = (localStorage.getItem(KEY) as Choice | null) ?? null;

  // Consent Mode v2: tudo negado por padrão até a escolha
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 });

  const apply = (c: Choice) => {
    choice = c;
    localStorage.setItem(KEY, c);
    if (banner) banner.hidden = true;
    if (c === 'granted') {
      gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
      loadMarketing(cfg);
    }
  };

  if (choice === 'granted') onIdle(() => apply('granted'), 3000);
  else if (!choice && banner) onIdle(() => (banner.hidden = false), 2500);

  for (const b of $$<HTMLButtonElement>('[data-consent-choice]')) b.addEventListener('click', () => apply(b.dataset.consentChoice as Choice));
  for (const b of $$<HTMLButtonElement>('[data-consent-reset]')) {
    b.addEventListener('click', () => {
      localStorage.removeItem(KEY);
      if (banner) banner.hidden = false;
    });
  }
}
