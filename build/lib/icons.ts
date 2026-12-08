/**
 * Ícones SVG: Lucide (interface) e Simple Icons (marcas).
 * Cada ícone vira um <symbol> num sprite injetado uma vez por página (só os usados);
 * os elementos usam <svg><use href="#i-nome"/></svg>, o que deixa o HTML bem mais leve.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as si from 'simple-icons';
import { raw, type Raw } from './html.ts';
import { ROOT } from './data.ts';

const symbols = new Map<string, string>();

function lucideSymbol(name: string): string {
  const svg = readFileSync(join(ROOT, 'node_modules', 'lucide-static', 'icons', `${name}.svg`), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\n\s*/g, '').trim();
  return `<symbol id="i-${name}" viewBox="0 0 24 24">${inner}</symbol>`;
}

const use = (id: string, cls: string, extra = '') => raw(`<svg class="${cls}" aria-hidden="true" focusable="false"${extra}><use href="#i-${id}"/></svg>`);

/** Ícone Lucide pelo nome do arquivo (ex.: "phone", "map-pin"). */
export function icon(name: string, cls = 'icon'): Raw {
  if (!symbols.has(name)) symbols.set(name, lucideSymbol(name));
  return use(name, cls);
}

const brands = {
  whatsapp: si.siWhatsapp,
  instagram: si.siInstagram,
  facebook: si.siFacebook,
  tiktok: si.siTiktok,
  google: si.siGoogle,
} as const;

// LinkedIn saiu do Simple Icons por questão de marca; desenho próprio simplificado.
const LINKEDIN = 'M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z';

export function brand(name: keyof typeof brands | 'linkedin', cls = 'icon'): Raw {
  const id = `b-${name}`;
  if (!symbols.has(id)) {
    const path = name === 'linkedin' ? LINKEDIN : brands[name].path;
    symbols.set(id, `<symbol id="i-${id}" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="${path}"/></symbol>`);
  }
  return use(id, cls);
}

/** Sprite com apenas os símbolos referenciados no documento. */
export function spriteFor(doc: string): string {
  const used = new Set([...doc.matchAll(/href="#i-([\w-]+)"/g)].map((m) => m[1]));
  const out = [...used].map((id) => symbols.get(id)).filter(Boolean).join('');
  return out ? `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${out}</svg>` : '';
}
