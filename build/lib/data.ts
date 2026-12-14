/** Carrega e combina o conteúdo de content/ num modelo tipado para os templates. */
import * as cheerio from 'cheerio';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..', '..');
const read = <T>(file: string): T => JSON.parse(readFileSync(join(ROOT, 'content', file), 'utf8'));

export interface Site {
  name: string;
  url: string;
  /**
   * Faixa de aviso acima do menu, em todas as páginas. `lead` e `prefix` ficam fixos ("NÃO trabalhamos
   * com" + "máquinas de", com o "NÃO" em negrito; no celular o `prefix` desce para a linha do nome);
   * `items` são os nomes em destaque (etiqueta amarela), um por vez, trocando a cada 2 s, na ordem da
   * lista. `text`: a mesma informação numa frase só, lida pelos leitores de tela. Sem itens: sem faixa.
   */
  notice?: { lead: string; prefix?: string; items: string[]; text: string };
  tagline: string;
  description: string;
  founder: string;
  foundingYear: number;
  phone: string;
  phoneDisplay: string;
  whatsapp: string;
  whatsappGreeting: string;
  email: string;
  address: { street: string; city: string; region: string; postalCode: string; country: string };
  mapsQuery: string;
  areaServed: string;
  segments: string[];
  social: Record<'instagram' | 'facebook' | 'linkedin' | 'tiktok', string>;
  /** O Meta Pixel também vem pelo GTM (tags "[Meta]"), como o resto do rastreamento. */
  analytics: { gtm?: string };
  reviews: { source: string; count: number; items: { author: string; text: string }[] };
  otherMachines: string[];
}

export interface MediaEntry {
  w: number;
  h: number;
  color: string;
  widths: number[];
}

export interface Category {
  slug: string;
  name: string;
  parent: string | null;
  path: string;
  intro: string;
  seoTitle: string;
  seoDescription: string;
  /** Foto do bloco da categoria na home (chave de media.json); padrão: 1ª foto da 1ª máquina */
  cover?: string;
  products: Product[];
  children: Category[];
}

export type Pair = [string, string];

export interface Product {
  slug: string;
  path: string;
  name: string;
  title: string;
  brand: string | null;
  model: string | null;
  year: number | null;
  city: string;
  primary: Category;
  categories: Category[];
  highlights: Pair[];
  specs: Pair[];
  images: string[];
  seoTitle: string;
  seoDescription: string;
  descriptionHtml: string;
  modified: string;
}

export interface Post {
  slug: string;
  path: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  category: string;
  author: string;
  published: string;
  modified: string;
  cover: string;
  coverAlt: string;
  summary: string;
  html: string;
  faq: Pair[];
}

export const site = read<Site>('site.json');
export const media = read<Record<string, MediaEntry>>('media.json');

interface ImportedProduct {
  slug: string;
  title: string;
  categories: string[];
  city: string | null;
  images: string[];
  seoTitle: string;
  seoDescription: string;
  modified: string | null;
  descriptionHtml: string;
}
interface ImportedCategory {
  slug: string;
  path: string;
  seoTitle: string;
  seoDescription: string;
}
interface CuratedProduct {
  slug: string;
  name: string;
  brand: string | null;
  model: string | null;
  year: number | null;
  primary: string;
  highlights: Pair[];
  specs: Pair[];
}
interface CuratedCategory {
  slug: string;
  name: string;
  parent: string | null;
  intro: string;
  /** Título/H1 e meta description próprios, quando os do WordPress não servem */
  title?: string;
  description?: string;
  /** Foto (chave de media.json) do bloco da categoria na home: prefira foto da máquina inteira e de alta resolução */
  cover?: string;
}

const imported = read<ImportedProduct[]>('products.import.json');
const importedCats = read<ImportedCategory[]>('categories.import.json');
const catalog = read<{ products: CuratedProduct[]; categories: CuratedCategory[] }>('catalog.json');

/** Títulos SEO do WordPress sem o sufixo " - THR Máquinas" e com capitalização normal. */
// remove sufixo de marca e sobras do plugin de SEO ("- THR MáquinasWhatsApp")
const tidyTitle = (t: string) => t.replace(/\s+-\s+THR Máquinas.*$/, '').trim();

const SPEC_HEADINGS = /^(características (principais|técnicas principais|técnicas)|especificações técnicas( principais)?|capacidade e dimensões)\s*:?$/i;

/**
 * Normaliza a descrição vinda do WordPress:
 * - parágrafos com <br> viram título + lista;
 * - "✅" vira item de lista com marcador próprio;
 * - seções de especificação são removidas (a ficha técnica estruturada já mostra esses dados).
 */
function normalizeDescription(htmlIn: string, productName: string): string {
  const $ = cheerio.load(`<div id="r">${htmlIn}</div>`, null, false);
  const root = $('#r');

  // Texto solto (sem tag) entre blocos vira título (ex.: "Características Principais:")
  root.contents().each((_, n) => {
    if (n.type === 'text' && $(n).text().trim()) $(n).replaceWith(`<h3>${$(n).text().trim().replace(/:$/, '')}</h3>`);
  });

  root.children('p').each((_, p) => {
    const $p = $(p);
    const inner = $p.html() ?? '';
    if (!/<br\s*\/?>/i.test(inner)) return;
    const lines = inner.split(/<br\s*\/?>/i).map((l) => l.trim()).filter(Boolean);
    let head = '';
    const first = cheerio.load(lines[0], null, false);
    // Bloco anterior terminando em ":" ("… é ideal para:") anuncia uma lista, não um título
    const introduced = /:\s*$/.test($p.prev().text().trim());
    if (/^<strong>[^<]+<\/strong>$/.test(lines[0]) || (!introduced && lines.length > 2 && !lines[0].includes(':') && first.text().length < 70)) {
      head = first.text().replace(/:$/, '');
      lines.shift();
    }
    const items = lines.map((l) => {
      const t = l.replace(/^✅\s*/, '');
      const m = t.match(/^([^:<]{2,60}):\s*(.+)$/);
      return `<li>${m ? `<strong>${m[1]}:</strong> ${m[2]}` : t}</li>`;
    });
    // Sobrou uma frase só depois do título: é parágrafo, não lista
    const body = lines.length === 1 && !/^✅/.test(lines[0]) ? `<p>${lines[0]}</p>` : items.length ? `<ul>${items.join('')}</ul>` : '';
    $p.replaceWith(`${head ? `<h3>${head}</h3>` : ''}${body}`);
  });

  // Parágrafos isolados de "✅ ..." seguidos viram uma única lista
  root.children('p').each((_, p) => {
    const t = $(p).text().trim();
    if (t.startsWith('✅')) $(p).replaceWith(`<ul data-check><li>${($(p).html() ?? '').replace(/^\s*✅\s*/, '')}</li></ul>`);
  });
  root.children('ul + ul[data-check]').each((_, u) => {
    const prev = $(u).prev('ul');
    prev.append($(u).children());
    $(u).remove();
  });

  // Títulos em <p><strong>…</strong></p>
  root.children('p').each((_, p) => {
    const $p = $(p);
    if ($p.children().length === 1 && $p.children('strong').length && $p.text().trim() === $p.children('strong').text().trim() && $p.text().length < 80) {
      $p.replaceWith(`<h3>${$p.text().trim().replace(/:$/, '')}</h3>`);
    }
  });

  // Remove seções de especificação (h3 + lista seguinte) — viram a ficha técnica
  root.children('h3').each((_, h) => {
    if (SPEC_HEADINGS.test($(h).text().trim())) {
      $(h).nextUntil('h2, h3').filter((_, el) => /^(ul|ol)$/.test(el.tagName) || (el.tagName === 'p' && $(el).text().includes(':'))).remove();
      $(h).remove();
    }
  });
  // Descrições que eram só listas de especificação (sem texto corrido)
  if (!root.children('p').length) return '';

  // Primeiro parágrafo que repete o nome da máquina sem mais nada
  root.children('p').first().filter((_, p) => $(p).text().trim().length < productName.length + 12).remove();
  root.find('ul[data-check]').attr('class', 'check-list').removeAttr('data-check');
  root.find('h3').each((_, h) => {
    $(h).text($(h).text().replace(/\s+/g, ' ').replace(/^(.)(.*)$/, (_, a: string, b: string) => a + b));
  });
  return (root.html() ?? '').replace(/\s+/g, ' ').replace(/> </g, '><').trim();
}

// ---------- Categorias ----------
export const categories: Category[] = catalog.categories.map((c) => {
  const imp = importedCats.find((i) => i.slug === c.slug)!;
  return {
    ...c,
    path: imp.path,
    seoTitle: c.title ?? (/^Arquivo de/.test(imp.seoTitle) ? `${c.name} usados à pronta-entrega` : tidyTitle(imp.seoTitle)),
    seoDescription: c.description ?? imp.seoDescription,
    products: [],
    children: [],
  };
});
export const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
for (const c of categories) if (c.parent) categoryBySlug.get(c.parent)!.children.push(c);

// ---------- Produtos ----------
export const products: Product[] = catalog.products
  .map((cur) => {
    const imp = imported.find((i) => i.slug === cur.slug);
    if (!imp) throw new Error(`Produto sem importação: ${cur.slug}`);
    const cats = imp.categories.filter((s) => s !== 'maquinas').map((s) => categoryBySlug.get(s)!).filter(Boolean);
    const primary = categoryBySlug.get(cur.primary)!;
    // pais da categoria principal também entram
    for (let p = primary; p.parent; p = categoryBySlug.get(p.parent)!) {
      const parent = categoryBySlug.get(p.parent)!;
      if (!cats.includes(parent)) cats.push(parent);
    }
    if (!cats.includes(primary)) cats.push(primary);
    const product: Product = {
      slug: cur.slug,
      path: `/produto/${cur.slug}/`,
      name: cur.name,
      title: imp.title.replace(/:$/, '').replace(/^PRENSA MODELO/, 'Prensa Modelo'),
      brand: cur.brand,
      model: cur.model,
      year: cur.year,
      city: imp.city ?? 'São Paulo',
      primary,
      categories: cats,
      highlights: cur.highlights,
      specs: cur.specs,
      images: imp.images.map((_, i) => `maquinas/${cur.slug}-${i + 1}`).filter((k) => media[k]),
      seoTitle: tidyTitle(imp.seoTitle).replace(/:$/, '').replace(/^PRENSA MODELO/, 'Prensa Mecânica Modelo'),
      seoDescription: imp.seoDescription,
      descriptionHtml: normalizeDescription(imp.descriptionHtml, cur.name),
      modified: imp.modified ?? '2024-08-01T00:00:00+00:00',
    };
    return product;
  })
  .sort((a, b) => b.modified.localeCompare(a.modified));

for (const p of products) for (const c of p.categories) c.products.push(p);

/** Encurta texto para meta description: fecha na última frase inteira que couber, senão corta na palavra. */
export function clip(text: string, max = 158): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = cut.lastIndexOf('. ');
  if (end > 90) return cut.slice(0, end + 1);
  return cut.slice(0, max - 3).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
}

/** Descrição SEO de produto: usa a do WordPress quando é texto corrido, senão monta a partir da ficha. */
for (const p of products) {
  const d = p.seoDescription.replace(/\s+/g, ' ').trim();
  const looksLikeList = d.length < 60 || /:\s+\S+\s+\S+:/.test(d.slice(0, 120)) || /Atributos Principais|Ano de Fabricação: \d{4} Comando/.test(d);
  const base = looksLikeList
    ? `${p.name}${p.year ? ` (${p.year})` : ''} usado à pronta-entrega em São Paulo. ${p.highlights.map(([k, v]) => `${k}: ${v}`).join('; ')}. Fotos reais e ficha técnica completa.`
    : d;
  p.seoDescription = clip(base);
}

// ---------- Blog ----------
export const posts: Post[] = read<Omit<Post, 'path'>[]>('posts.json').map((p) => ({ ...p, path: `/${p.slug}/` }));

// ---------- Helpers ----------
export const absolute = (path: string) => new URL(path, site.url).href;
export const whatsappUrl = (text = site.whatsappGreeting) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
export const productWhatsapp = (p: Product) =>
  whatsappUrl(`Olá! Vi no site a máquina "${p.name}"${p.year ? ` (${p.year})` : ''} e gostaria de mais informações.\n${absolute(p.path)}`);
/** "Torno CNC" → "torno CNC": minúscula só nas palavras comuns, siglas ficam (CNC, IEMCA). */
export const lower = (s: string) => s.replace(/(^|[\s(/-])([A-ZÀ-Ý])([a-zà-ÿ]+)/g, (_, b: string, a: string, r: string) => b + a.toLowerCase() + r);
export const topCategories = () => categories.filter((c) => !c.parent && c.products.length);
export const fullAddress = () => `${site.address.street}, ${site.address.city} - ${site.address.region}, ${site.address.postalCode}`;
export const yearsActive = () => new Date().getFullYear() - site.foundingYear;
