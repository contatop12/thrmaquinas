/**
 * Vídeo de fundo do hero (passeio pelo galpão), a partir do original em .cache/video/hero.mp4
 * (celular, 1920×1080, 60 fps).
 *
 *   npm run media:video     depois: npm run media (pôsteres em AVIF/WebP)
 *
 * Trecho de 1,6 s a 21,6 s (começa num quadro nítido, que vira o pôster). O original é de celular na mão: tremido e com compressão forte.
 * Por isso o tratamento, antes de codificar:
 *   1. estabilização em duas passadas (vidstab), com o mínimo de zoom para esconder as bordas;
 *   2. 30 fps (movimento mais fluido que 24, metade do peso de 60);
 *   3. redução de ruído leve (hqdn3d) e nitidez (unsharp), um toque de contraste e saturação.
 * O resultado intermediário fica em .cache/video/hero-master.mp4 e dele saem:
 *   galpao-hero-1920.{webm,mp4}      telas grandes (largura × DPR acima de 1400 px)
 *   galpao-hero-1280.{webm,mp4}      demais telas em paisagem
 *   galpao-hero-720x1280.{webm,mp4}  celular em retrato (recorte central 9:16)
 * e os pôsteres (primeiro quadro, idêntico ao início do vídeo) em .cache/video/poster-{wide,tall}.png.
 *
 * Requer ffmpeg no PATH com libvpx-vp9, libx264 e vidstab.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache', 'video');
const OUT = join(ROOT, 'public', 'media', 'video');
const SRC = 'hero.mp4';
const START = '1.6';
const DURATION = '20';

if (!existsSync(join(CACHE, SRC))) {
  console.error(`Falta o original: ${relative(ROOT, join(CACHE, SRC))}`);
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });

/** Roda o ffmpeg dentro de .cache/video: caminhos relativos evitam o "C:" que quebra os filtros. */
function ffmpeg(args: string[]): void {
  execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { cwd: CACHE, stdio: 'inherit' });
}
const out = (name: string) => relative(CACHE, join(OUT, name));

// 1. Estabilização: análise do movimento
console.log('1/4 analisando o tremido…');
ffmpeg(['-ss', START, '-t', DURATION, '-i', SRC, '-vf', 'vidstabdetect=shakiness=6:accuracy=15:result=hero.trf', '-f', 'null', '-']);

// 2. Master tratado (qualidade alta; só intermediário)
console.log('2/4 gerando o master tratado…');
const treat = [
  // `copy` antes do vidstab: ele altera o quadro no lugar e, sem a cópia, estraga os quadros de
  // referência do decodificador H.264 (blocos coloridos que se acumulam até o próximo quadro-chave)
  'copy',
  'vidstabtransform=input=hero.trf:smoothing=24:optzoom=1:interpol=bicubic',
  'fps=30',
  'hqdn3d=1.2:1.2:4:4',
  'unsharp=5:5:0.7:3:3:0.3',
  'eq=contrast=1.05:saturation=1.08',
  'format=yuv420p',
].join(',');
ffmpeg(['-ss', START, '-t', DURATION, '-i', SRC, '-an', '-vf', treat, '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', 'hero-master.mp4']);

// 3. Versões para a web
interface Variant { name: string; vf: string; vp9: string; h264: string }
const variants: Variant[] = [
  { name: 'galpao-hero-1920', vf: 'null', vp9: '2600k', h264: '3400k' },
  { name: 'galpao-hero-1280', vf: 'scale=1280:-2:flags=lanczos', vp9: '1400k', h264: '1900k' },
  { name: 'galpao-hero-720x1280', vf: 'crop=608:1080,scale=720:1280:flags=lanczos', vp9: '1100k', h264: '1500k' },
];
console.log('3/4 codificando WebM (VP9) e MP4 (H.264)…');
for (const v of variants) {
  // VP9 em duas passadas, qualidade constante com teto de taxa
  const vp9 = ['-i', 'hero-master.mp4', '-an', '-vf', v.vf, '-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', v.vp9,
    '-g', '60', '-row-mt', '1', '-tile-columns', '2', '-deadline', 'good', '-passlogfile', 'vp9'];
  ffmpeg([...vp9, '-pass', '1', '-cpu-used', '4', '-f', 'null', '-']);
  ffmpeg([...vp9, '-pass', '2', '-cpu-used', '1', out(`${v.name}.webm`)]);
  // H.264 para Safari antigo e afins
  const bufsize = `${parseInt(v.h264) * 2}k`;
  ffmpeg(['-i', 'hero-master.mp4', '-an', '-vf', v.vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '22',
    '-maxrate', v.h264, '-bufsize', bufsize, '-g', '60', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out(`${v.name}.mp4`)]);
  console.log(`   ok  ${v.name}`);
}
for (const f of ['vp9-0.log']) rmSync(join(CACHE, f), { force: true });

// 4. Pôsteres: o primeiro quadro do master, para a troca pôster → vídeo não pular
console.log('4/4 pôsteres…');
ffmpeg(['-i', 'hero-master.mp4', '-frames:v', '1', 'poster-wide.png']);
ffmpeg(['-i', 'hero-master.mp4', '-frames:v', '1', '-vf', 'crop=608:1080,scale=720:1280:flags=lanczos', 'poster-tall.png']);
console.log('Pronto. Rode `npm run media` para gerar os pôsteres em AVIF/WebP.');
