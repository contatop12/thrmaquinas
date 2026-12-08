/**
 * Gera as imagens otimizadas do site em public/media/ e o manifesto content/media.json.
 *
 *   npm run media            processa só o que ainda não existe
 *   npm run media -- --force refaz tudo
 *
 * Entradas (não versionadas, ver tools/import-wp.ts): .cache/media-src/, .cache/brand/, .cache/video/
 * Saídas (versionadas): public/media/**, content/media.json
 *
 * Cada imagem vira AVIF + WebP em larguras responsivas (nunca maiores que o original).
 * O manifesto guarda largura, altura, cor dominante (placeholder) e larguras disponíveis.
 */
import sharp, { type Region } from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SRC = join(ROOT, '.cache', 'media-src');
const BRAND = join(ROOT, '.cache', 'brand');
const VIDEO = join(ROOT, '.cache', 'video');
const OUT = join(ROOT, 'public', 'media');
const MANIFEST = join(ROOT, 'content', 'media.json');
const FORCE = process.argv.includes('--force');

export interface MediaEntry {
  w: number;
  h: number;
  color: string;
  widths: number[];
  alt?: string;
}
const manifest: Record<string, MediaEntry> = existsSync(MANIFEST) && !FORCE ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

const WIDTHS = [400, 800, 1200, 1600];
sharp.concurrency(4);

async function responsive(input: string | Buffer, key: string, opts: { widths?: number[]; crop?: Region } = {}) {
  const dir = join(OUT, key.split('/').slice(0, -1).join('/'));
  mkdirSync(dir, { recursive: true });
  let base = sharp(input, { failOn: 'none' }).rotate();
  if (opts.crop) base = base.extract(opts.crop);
  const buf = await base.toBuffer();
  const meta = await sharp(buf).metadata();
  const W = meta.width!, H = meta.height!;
  const widths = (opts.widths ?? WIDTHS).filter((w) => w < W * 1.05);
  if (!widths.length || widths[widths.length - 1] < Math.min(W, 1600) * 0.9) widths.push(Math.min(W, 1600));
  const uniq = [...new Set(widths)].sort((a, b) => a - b);
  const { dominant } = await sharp(buf).stats();
  const color = '#' + [dominant.r, dominant.g, dominant.b].map((c) => c.toString(16).padStart(2, '0')).join('');
  await Promise.all(
    uniq.flatMap((w) => {
      const file = join(OUT, `${key}-${w}`);
      const r = sharp(buf).resize({ width: w, withoutEnlargement: true });
      return [
        FORCE || !existsSync(file + '.avif') ? r.clone().avif({ quality: 52, effort: 5 }).toFile(file + '.avif') : null,
        FORCE || !existsSync(file + '.webp') ? r.clone().webp({ quality: 74, effort: 5 }).toFile(file + '.webp') : null,
      ].filter(Boolean) as Promise<unknown>[];
    }),
  );
  manifest[key] = { w: W, h: H, color, widths: uniq };
  return manifest[key];
}

/** Imagem 1200×630 para compartilhamento (Open Graph), JPEG por compatibilidade. */
async function ogImage(input: string | Buffer, key: string) {
  const file = join(OUT, 'og', `${key}.jpg`);
  mkdirSync(join(OUT, 'og'), { recursive: true });
  if (!FORCE && existsSync(file)) return;
  await sharp(input, { failOn: 'none' }).rotate().resize(1200, 630, { fit: 'cover', position: sharp.strategy.attention }).jpeg({ quality: 78, mozjpeg: true }).toFile(file);
}

/** Engrenagem simples (favicon): polígono de dentes + furo central. */
function gearPath(cx: number, cy: number, rOuter: number, rInner: number, teeth: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const angles = [a - step * 0.25, a - step * 0.15, a + step * 0.15, a + step * 0.25];
    const radii = [rInner, rOuter, rOuter, rInner];
    angles.forEach((ang, j) => pts.push(`${(cx + radii[j] * Math.cos(ang)).toFixed(2)} ${(cy + radii[j] * Math.sin(ang)).toFixed(2)}`));
  }
  return 'M' + pts.join('L') + 'Z';
}

async function brand() {
  mkdirSync(join(OUT, 'brand'), { recursive: true });
  // Logo vetorizado (potrace) — versões azul e branca
  const svg = readFileSync(join(BRAND, 'logo-b.svg'), 'utf8').replace(/(\d+\.\d)\d*/g, '$1');
  writeFileSync(join(OUT, 'brand', 'logo-azul.svg'), svg.replace('currentColor', '#00348D'));
  writeFileSync(join(OUT, 'brand', 'logo-branco.svg'), svg.replace('currentColor', '#FFFFFF'));

  // Favicon: engrenagem branca com globo sobre azul THR
  const fav = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#00348D"/><path fill="#fff" fill-rule="evenodd" d="${gearPath(32, 32, 26, 20.5, 12)}M32 13.5a18.5 18.5 0 1 0 0.01 0Z"/><circle cx="32" cy="32" r="14.5" fill="#fff"/><path fill="#00348D" d="M27 22.5c3-1.6 6.6-1.2 8 1 .9 1.5-.6 2.7-2.3 3.4-1.8.8-1.2 2.8.4 3.6 2.2 1.1 2.4 3.9.7 6.3-1.4 2-2.3 4.2-3.3 6.2-.8-2.8-1.2-5.6-2.9-7.8-1.3-1.7-3.6-2.6-3.7-5-.1-2.2 1.3-3.8 3.1-5.1.7-.5.4-1.5 0-2.6Z"/><path fill="#00348D" d="M37.5 30.5c1.6-.4 3.4.4 4.2 1.9.6 1.2.2 2.8-.8 3.8-.9.9-2.3 1-3.2.1-1-.9-1.4-2.5-1-3.8.2-.8.4-1.6.8-2Z"/></svg>`;
  writeFileSync(join(OUT, 'brand', 'favicon.svg'), fav);
  await sharp(Buffer.from(fav)).resize(32, 32).png().toFile(join(OUT, 'brand', 'favicon-32.png'));
  await sharp(Buffer.from(fav)).resize(180, 180).flatten({ background: '#00348D' }).png().toFile(join(OUT, 'brand', 'apple-touch-icon.png'));
  await sharp(Buffer.from(fav)).resize(192, 192).png().toFile(join(OUT, 'brand', 'icon-192.png'));
  await sharp(Buffer.from(fav)).resize(512, 512).png().toFile(join(OUT, 'brand', 'icon-512.png'));
  // Ícone "maskable": engrenagem menor dentro da zona segura
  const maskable = fav.replace('viewBox="0 0 64 64"', 'viewBox="-10 -10 84 84"').replace('<rect width="64" height="64" rx="14"', '<rect x="-10" y="-10" width="84" height="84"');
  await sharp(Buffer.from(maskable)).resize(512, 512).png().toFile(join(OUT, 'brand', 'icon-maskable-512.png'));

  // Logo para JSON-LD (quadrado, fundo branco)
  await sharp(join(BRAND, 'THR-2-ALTA-AZUL.png'))
    .trim()
    .resize(560, 560, { fit: 'contain', background: '#ffffff' })
    .extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#ffffff' })
    .flatten({ background: '#ffffff' })
    .png({ compressionLevel: 9, palette: true })
    .toFile(join(OUT, 'brand', 'logo-thr-maquinas.png'));

  // Fachada do galpão. A única foto do site antigo tem 558x440 (recorte de sobre-2b.png, sem o
  // bloco decorativo) e ficava esticada na tela. Se existir fachada-ampliada.png (ampliação 2x com
  // IA, conferida contra a original; a plaquinha da parede foi mantida da foto original), ela é usada.
  const fachadaUp = join(BRAND, 'fachada-ampliada.png');
  if (existsSync(fachadaUp)) await responsive(fachadaUp, 'site/fachada-galpao-thr-maquinas', { widths: [400, 800, 1116] });
  else await responsive(join(BRAND, 'sobre-2b.png'), 'site/fachada-galpao-thr-maquinas', { crop: { left: 33, top: 35, width: 558, height: 440 }, widths: [400, 558] });
  // Capa do artigo do blog
  await responsive(join(SRC, '2024-07-artigo-1.jpg'), 'blog/guia-compra-maquinas-usadas');
  await ogImage(join(SRC, '2024-07-artigo-1.jpg'), 'guia-completo-para-a-compra-de-maquinas-usadas-o-que-voce-precisa-saber');
  // Fundo do hero (LCP), que também serve de pôster do vídeo. O primeiro quadro do vídeo
  // (poster-*.png, de tools/encode-hero-video.ts) sai mole, porque é de celular. Se existir
  // galpao-fundo-*.png (o mesmo quadro refeito com IA no Codex: mesma cena e enquadramento,
  // só nítido; o retrato usa o mesmo recorte central do vídeo de celular), ele é usado.
  const fundo = existsSync(join(VIDEO, 'galpao-fundo-wide.png'));
  const wide = join(VIDEO, fundo ? 'galpao-fundo-wide.png' : 'poster-wide.png');
  await responsive(wide, 'site/galpao-fundo-wide', { widths: [800, 1280, 1600, 1920] });
  await responsive(join(VIDEO, fundo ? 'galpao-fundo-tall.png' : 'poster-tall.png'), 'site/galpao-fundo-tall', { widths: [480, 720] });

  // OG padrão: foto do galpão + faixa azul com o logo branco
  const logoW = await sharp(Buffer.from(svg.replace('currentColor', '#FFFFFF'))).resize({ width: 300 }).png().toBuffer();
  const photo = await sharp(wide).resize(1200, 630, { fit: 'cover' }).modulate({ brightness: 0.55 }).toBuffer();
  await sharp(photo)
    .composite([
      { input: Buffer.from(`<svg width="1200" height="630"><rect x="0" y="0" width="420" height="630" fill="#00348D" fill-opacity="0.92"/><rect x="0" y="606" width="1200" height="24" fill="#FFC21A"/></svg>`) },
      { input: logoW, left: 60, top: 200 },
    ])
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(join(OUT, 'og', 'thr-maquinas.jpg'));
}

async function products() {
  const list = JSON.parse(readFileSync(join(ROOT, 'content', 'products.import.json'), 'utf8')) as { slug: string; images: string[] }[];
  for (const p of list) {
    for (const [i, img] of p.images.entries()) {
      const key = `maquinas/${p.slug}-${i + 1}`;
      if (!FORCE && manifest[key] && existsSync(join(OUT, `${key}-${manifest[key].widths.at(-1)}.avif`))) continue;
      await responsive(join(SRC, img), key);
      if (i === 0) await ogImage(join(SRC, img), p.slug);
    }
    console.log(`ok  ${p.images.length}  ${p.slug}`);
  }
}

await brand();
await products();
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
// O logo vetorizado também fica versionado como fonte da marca
mkdirSync(join(ROOT, 'src', 'brand'), { recursive: true });
copyFileSync(join(BRAND, 'logo-b.svg'), join(ROOT, 'src', 'brand', 'logo-thr.svg'));
console.log(`\n${Object.keys(manifest).length} imagens no manifesto.`);
