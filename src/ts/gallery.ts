/** Galeria da página de máquina: carrossel com scroll-snap, miniaturas e visualização ampliada. */
import { $, $$, reducedMotion } from './dom';

interface Shot { src: string; fallback: string; w: number; h: number }

export function initGallery(): void {
  const g = $('[data-gallery]');
  if (!g) return;
  const track = $<HTMLElement>('[data-gallery-track]', g)!;
  const slides = $$<HTMLElement>('.gallery__slide', track);
  const current = $<HTMLElement>('[data-gallery-current]', g);
  const thumbs = $$<HTMLButtonElement>('[data-gallery-go]', g);
  let idx = 0;
  const behavior = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

  const go = (i: number) => {
    idx = (i + slides.length) % slides.length;
    track.scrollTo({ left: slides[idx].offsetLeft, behavior: behavior() });
  };
  const sync = () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (i === idx && current?.textContent === String(i + 1)) return;
    idx = i;
    if (current) current.textContent = String(i + 1);
    thumbs.forEach((t, k) => (k === i ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
    thumbs[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: behavior() });
  };
  let raf = 0;
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
  $('[data-gallery-prev]', g)?.addEventListener('click', () => go(idx - 1));
  $('[data-gallery-next]', g)?.addEventListener('click', () => go(idx + 1));
  thumbs.forEach((t) => t.addEventListener('click', () => go(Number(t.dataset.galleryGo))));
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
  });

  // ---------- Visualização ampliada ----------
  const box = $<HTMLDialogElement>('[data-lightbox]');
  if (!box) return;
  const shots: Shot[] = JSON.parse($('[data-lightbox-data]', box)?.textContent || '[]');
  const img = $<HTMLImageElement>('[data-lightbox-img]', box)!;
  const cap = $<HTMLElement>('[data-lightbox-caption]', box)!;
  const name = document.querySelector('h1')?.textContent ?? '';
  let li = 0;
  const show = (i: number) => {
    li = (i + shots.length) % shots.length;
    const s = shots[li];
    img.src = s.fallback;
    img.width = s.w;
    img.height = s.h;
    img.alt = `${name}: foto ${li + 1} de ${shots.length}`;
    cap.textContent = `Foto ${li + 1} de ${shots.length}`;
    // pré-carrega a próxima
    new Image().src = shots[(li + 1) % shots.length].fallback;
  };
  for (const b of $$<HTMLButtonElement>('[data-gallery-open]', g)) {
    b.addEventListener('click', () => { show(Number(b.dataset.galleryOpen)); box.showModal(); });
  }
  $('[data-lightbox-close]', box)?.addEventListener('click', () => box.close());
  $('[data-lightbox-prev]', box)?.addEventListener('click', () => show(li - 1));
  $('[data-lightbox-next]', box)?.addEventListener('click', () => show(li + 1));
  box.addEventListener('close', () => go(li));
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(li + 1);
    if (e.key === 'ArrowLeft') show(li - 1);
  });
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  let x0: number | null = null;
  box.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  box.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    if (Math.abs(dx) > 50) show(li + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}
