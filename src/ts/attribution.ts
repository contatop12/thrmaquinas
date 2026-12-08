/** Guarda UTMs/gclid/fbclid da visita (localStorage, 90 dias) para enviar junto com o lead. */
const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'gbraid', 'wbraid'];
const STORE = 'p12_attr';

export function captureAttribution(): void {
  try {
    const p = new URLSearchParams(location.search);
    const utm: Record<string, string> = {};
    for (const k of KEYS) { const v = p.get(k); if (v) utm[k] = v.slice(0, 200); }
    const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer.slice(0, 300) : '';
    if (Object.keys(utm).length) {
      localStorage.setItem(STORE, JSON.stringify({ utm, landing: (location.pathname + location.search).slice(0, 300), referrer: ref, ts: Date.now() }));
    } else if (ref && !localStorage.getItem(STORE)) {
      localStorage.setItem(STORE, JSON.stringify({ utm: {}, landing: location.pathname.slice(0, 300), referrer: ref, ts: Date.now() }));
    }
  } catch { /* storage bloqueado: ignora */ }
}

export function getAttribution(): { utm: Record<string, string>; landing: string; referrer: string } {
  try {
    const a = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (a && Date.now() - a.ts < 90 * 864e5) return { utm: a.utm || {}, landing: a.landing || '', referrer: a.referrer || '' };
  } catch { /* ignora */ }
  return { utm: {}, landing: '', referrer: '' };
}
