import { html, raw, cx, type Raw } from './html.ts';
import { icon, brand } from './icons.ts';
import {
  site, products, categories, categoryBySlug, posts, media, topCategories, whatsappUrl, productWhatsapp, fullAddress, absolute, clip, lower,
  type Product, type Category, type Post, type Pair,
} from './data.ts';
import {
  picture, imgUrl, plateGrid, specTable, vtName, breadcrumb, faqList, categoryRail, reviews, ctaBand, mapFacade, sectionHead, waButton, btn,
  stockText, stockNote, findMachineCta, qualifyNote, similarCta, portfolioButton, trackAttrs, itemAttrs, adCount, type Crumb,
} from './components.ts';
import { breadcrumbList, product as productLd, itemList, faqPage, webPage, blogPosting } from './seo.ts';
import type { PageOpts } from './layout.ts';
import { WA_MSG } from '../../src/ts/whatsapp.ts';

export type PageDef = Omit<PageOpts, 'main'> & { main: Raw };

const tel = `tel:${site.phone.replace(/[^+\d]/g, '')}`;
const HOME: Crumb = { name: 'Início', path: '/' };
const MAQ: Crumb = { name: 'Máquinas', path: '/maquinas/' };

/** Pré-carrega a imagem principal (LCP) no formato AVIF com o mesmo srcset do <img>. */
function preload(key: string, sizes: string, mq?: string): Raw {
  const m = media[key];
  const set = m.widths.map((w) => `/media/${key}-${w}.avif ${w}w`).join(', ');
  return html`<link rel="preload" as="image" type="image/avif" imagesrcset="${set}" imagesizes="${sizes}"${raw(mq ? ` media="${mq}"` : '')} fetchpriority="high">`;
}

const pageHead = (o: { crumbs: Crumb[]; title: string; lead?: Raw | string; id?: string; extra?: Raw; cls?: string }) =>
  html`<section class="${cx('page-head', o.cls)}" aria-labelledby="${o.id ?? 'page-title'}">
  <div class="wrap">
    ${breadcrumb(o.crumbs)}
    <h1 id="${o.id ?? 'page-title'}" class="page-title">${o.title}</h1>
    ${o.lead ? html`<p class="page-lead">${o.lead}</p>` : ''}
    ${o.extra ?? ''}
  </div>
</section>`;

// ===================================================================== HOME
// Respostas com HTML: o JSON-LD (faqPage) usa o mesmo texto, sem as tags.
const HOME_FAQ: Pair[] = [
  ['Quais tipos de máquinas a THR compra e vende?', 'A THR Máquinas é especializada na compra e venda de máquinas para usinagem e metalurgia, incluindo tornos mecânicos e CNC, centros de usinagem, fresadoras, retíficas planas, cilíndricas e centerless, prensas mecânicas, laminadoras de rosca, máquinas de medição tridimensional e alimentadores de barras.'],
  ['Todas as máquinas disponíveis estão anunciadas no site?', 'Não. Devido à alta rotatividade do nosso estoque, os equipamentos anunciados no site representam apenas parte do nosso portfólio. Entre em contato pelo WhatsApp para receber a relação atualizada de equipamentos disponíveis.'],
  ['Posso solicitar uma máquina que não está anunciada no site?', 'Sim. Informe à nossa equipe o tipo de equipamento, marca, modelo e especificações técnicas desejadas. Verificaremos a disponibilidade e as opções que atendem às suas necessidades.'],
  ['Como receber o portfólio atualizado da THR Máquinas?', `Entre em contato pelo WhatsApp e solicite nosso portfólio atualizado de máquinas para usinagem e metalurgia. Nossa equipe poderá informar os equipamentos disponíveis, suas especificações técnicas e condições comerciais. <a href="${whatsappUrl(WA_MSG.portfolio)}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs({ action: 'whatsapp_solicitar_portfolio', origin: 'perguntas_frequentes', position: 'resposta_portfolio' }).value}>Solicitar portfólio atualizado</a>`],
  ['As máquinas anunciadas estão à pronta-entrega?', `Sim. As máquinas do site estão à pronta-entrega no nosso galpão em São Paulo. Como o estoque muda rápido, confirme a disponibilidade do modelo pelo WhatsApp antes de agendar a visita.`],
  ['Posso ver a máquina antes de comprar?', `Pode. Agende uma visita ao galpão na ${site.address.street}, em ${site.address.city}, para inspecionar o equipamento de perto. Se preferir, peça fotos e vídeos adicionais pelo WhatsApp.`],
  ['As máquinas usadas passam por revisão?', 'Sim. Todas as máquinas passam por controle de qualidade antes de serem colocadas à venda, e o time técnico da THR revisa os equipamentos para garantir o funcionamento conforme as especificações originais.'],
  ['Como vender uma máquina de usinagem ou metalurgia para a THR?', 'Envie pelo WhatsApp as fotos do equipamento, marca, modelo, ano de fabricação, localização e informações sobre o estado de conservação. Nossa equipe avaliará o equipamento e entrará em contato para dar continuidade à negociação.'],
  ['Quanto vale a minha máquina usada?', 'O valor depende do estado, da marca, do modelo e do histórico de manutenção. A avaliação da THR considera esses fatores e você acompanha cada etapa da negociação, sem surpresas.'],
  ['A THR compra e vende máquinas em todo o Brasil?', 'Sim. A THR Máquinas realiza a compra e venda de equipamentos para usinagem e metalurgia em todo o Brasil. Entre em contato para consultar a disponibilidade e as condições de negociação para sua região.'],
];

const REASONS: { title: string; text: string; ic: string }[] = [
  { title: 'Máquinas à pronta-entrega', text: 'Equipamentos disponíveis no galpão para você iniciar ou ampliar a produção rápido, com menos tempo de máquina parada.', ic: 'truck' },
  { title: 'Qualidade conferida', text: 'Trabalhamos com fabricantes reconhecidos e cada máquina passa por controle de qualidade antes de ir à venda.', ic: 'shield-check' },
  { title: 'Variedade para cada setor', text: 'Da retífica de precisão para a indústria eletrônica ao torno robusto para a metalurgia: temos a máquina certa para o seu processo.', ic: 'layers' },
  { title: 'Experiência no setor', text: `Desde ${site.foundingYear} comprando e vendendo máquinas industriais, com atendimento direto e negociação transparente.`, ic: 'badge-check' },
];

const SELL_STEPS: { title: string; text: string }[] = [
  { title: 'Envie fotos e dados', text: 'Mande marca, modelo, ano e fotos da máquina pelo WhatsApp ou pelo formulário.' },
  { title: 'Avaliação técnica', text: 'Nossos especialistas avaliam estado, marca, modelo e histórico de manutenção.' },
  { title: 'Proposta transparente', text: 'Você recebe uma proposta clara e acompanha cada etapa, sem surpresas.' },
  { title: 'Pagamento à vista', text: 'Negócio fechado, pagamento à vista. Simples assim.' },
];

export function home(): PageDef {
  const latest = products.slice(0, 8);
  const tiles = topCategories().sort((a, b) => b.products.length - a.products.length);
  const title = 'Máquinas para usinagem e metalurgia usadas | THR Máquinas';
  const description = 'Compra e venda de máquinas operatrizes usadas em todo o Brasil: tornos mecânicos e CNC, centros de usinagem, fresadoras, retíficas planas e prensas mecânicas.';

  const main = html`
<section class="hero" aria-labelledby="hero-title">
  <div class="hero__media" data-hero-video>
    <picture>
      <source media="(max-width: 700px)" type="image/avif" srcset="${media['site/galpao-fundo-tall'].widths.map((w) => `/media/site/galpao-fundo-tall-${w}.avif ${w}w`).join(', ')}" sizes="100vw">
      <source media="(max-width: 700px)" type="image/webp" srcset="${media['site/galpao-fundo-tall'].widths.map((w) => `/media/site/galpao-fundo-tall-${w}.webp ${w}w`).join(', ')}" sizes="100vw">
      <source type="image/avif" srcset="${media['site/galpao-fundo-wide'].widths.map((w) => `/media/site/galpao-fundo-wide-${w}.avif ${w}w`).join(', ')}" sizes="100vw">
      <img src="/media/site/galpao-fundo-wide-1280.webp" srcset="${media['site/galpao-fundo-wide'].widths.map((w) => `/media/site/galpao-fundo-wide-${w}.webp ${w}w`).join(', ')}" sizes="100vw" width="1920" height="1080" alt="" fetchpriority="high" decoding="sync">
    </picture>
    <video muted playsinline loop preload="none" aria-hidden="true" tabindex="-1"
      data-hd="/media/video/galpao-hero-1920.webm|/media/video/galpao-hero-1920.mp4"
      data-wide="/media/video/galpao-hero-1280.webm|/media/video/galpao-hero-1280.mp4"
      data-tall="/media/video/galpao-hero-720x1280.webm|/media/video/galpao-hero-720x1280.mp4"></video>
  </div>
  <div class="wrap hero__inner">
    <h1 id="hero-title" class="hero__title">Máquinas para usinagem e metalurgia</h1>
    <h2 class="hero__sub">Compra e venda em todo o Brasil</h2>
    <p class="hero__lead">Tornos mecânicos e CNC, centros de usinagem, fresadoras para metal e retíficas planas.</p>
    <p class="hero__proof">${icon('badge-check', 'icon hero__proof-icon')}Máquinas revisadas e prontas para uso</p>
    <div class="hero__actions">
      <a class="btn btn--safety btn--lg" href="/maquinas/">${icon('factory')}<span>Ver equipamentos à venda</span></a>
      <a class="btn btn--outline-light btn--lg" href="${whatsappUrl(WA_MSG.sell)}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs({ action: 'whatsapp_vender_maquina', origin: 'banner_principal', position: 'banner' })}>${brand('whatsapp')}<span>Quero vender meu equipamento</span></a>
    </div>
  </div>
  <button class="hero__toggle icon-btn" type="button" data-video-toggle aria-label="Pausar vídeo de fundo" hidden>${icon('pause', 'icon i-pause')}${icon('play', 'icon i-play')}</button>
</section>

<section class="section bays" aria-labelledby="bays-title">
  <div class="wrap">
    ${sectionHead({ id: 'bays-title', title: 'Encontre pelo tipo de máquina', lead: 'Anúncios de máquinas para usinagem e metalurgia, separados por tipo de equipamento.', align: 'split', action: btn('/maquinas/', 'Ver equipamentos à venda', 'ghost', 'layout-grid') })}
    <ul class="bays__grid" data-reveal-group>
      ${tiles.map((c, i) => {
        // capa escolhida em catalog.json, se for de uma máquina ainda à venda; senão a 1ª foto da 1ª máquina
        const cover = c.cover && c.products.some((p) => p.images.includes(c.cover!)) ? c.cover : c.products[0].images[0];
        return html`<li class="${cx('bay', i === 0 && 'bay--lead')}"><a href="${c.path}">
          ${picture(cover, { alt: '', sizes: i === 0 ? '(min-width: 900px) 40vw, 92vw' : '(min-width: 900px) 20vw, 46vw' })}
          <span class="bay__label"><span class="bay__name">${c.name}</span><span class="bay__count">${c.products.length} ${c.products.length === 1 ? 'anúncio' : 'anúncios'}</span></span>
        </a></li>`;
      })}
    </ul>
  </div>
</section>

<section class="section section--steel inventory" aria-labelledby="inv-title">
  <div class="wrap">
    ${sectionHead({ id: 'inv-title', title: 'Equipamentos em destaque', lead: stockText(), align: 'split', action: html`<div class="section-head__actions">${portfolioButton('', 'home')}${btn('/maquinas/', 'Explorar equipamentos', 'ghost', 'arrow-right')}</div>` })}
    ${plateGrid(latest, { cls: 'plate-grid--rail' })}
  </div>
</section>

${findMachineCta('home')}

<section class="section why" aria-labelledby="why-title">
  <div class="wrap why__grid">
    <figure class="why__photo" data-reveal>
      ${picture('site/fachada-galpao-thr-maquinas', { alt: 'Fachada do galpão da THR Máquinas em São Paulo', sizes: '(min-width: 900px) 40vw, 92vw' })}
      <figcaption>${icon('map-pin')}Nosso galpão: ${site.address.street}, ${site.address.city}</figcaption>
    </figure>
    <div>
      <h2 id="why-title" class="section-title" data-reveal>Por que comprar com a THR</h2>
      <ul class="reasons" data-reveal-group>
        ${REASONS.map((r) => html`<li class="reason">${icon(r.ic, 'icon reason__icon')}<div><h3>${r.title}</h3><p>${r.text}</p></div></li>`)}
      </ul>
      <a class="text-link" href="/sobre-nos/">Conheça a THR Máquinas ${icon('arrow-right')}</a>
    </div>
  </div>
</section>

<section class="section sell" aria-labelledby="sell-title">
  <div class="wrap sell__grid">
    <div class="sell__intro" data-reveal>
      <h2 id="sell-title" class="section-title">Máquina parada é dinheiro parado. A THR compra a sua, à vista.</h2>
      <p class="section-lead">Compramos máquinas para usinagem e metalurgia de empresas de usinagem, automotivas, de estamparia, linha branca e área aeroespacial. Avaliação justa, processo transparente e pagamento à vista.</p>
      <div class="sell__actions">
        ${waButton(whatsappUrl(WA_MSG.sell), 'Quero vender meu equipamento', 'btn--lg', { action: 'whatsapp_vender_maquina', position: 'secao_venda' })}
        <a class="text-link" href="/compra-de-maquinas/">Como funciona a compra ${icon('arrow-right')}</a>
      </div>
    </div>
    <ol class="steps" data-reveal-group>
      ${SELL_STEPS.map((s, i) => html`<li class="step"><span class="step__n" aria-hidden="true">${i + 1}</span><h3>${s.title}</h3><p>${s.text}</p></li>`)}
    </ol>
  </div>
</section>

<section class="segments" aria-label="Setores atendidos">
  <div class="segments__track" data-marquee>
    ${[0, 1].map((dup) => html`<ul class="segments__list"${raw(dup ? ' aria-hidden="true"' : '')}>${['Usinagem', 'Automotiva', 'Estamparia', 'Linha branca', 'Aeroespacial', 'Ferramentaria', 'Metalurgia', 'Metrologia'].map((s) => html`<li>${s}${icon('cog', 'icon segments__gear')}</li>`)}</ul>`)}
  </div>
</section>

<section class="section testimonials" aria-labelledby="rev-title">
  <div class="wrap">
    ${sectionHead({ id: 'rev-title', title: 'Quem compra e vende com a THR recomenda' })}
    ${reviews()}
  </div>
</section>

<section class="section section--concrete" aria-labelledby="faq-title">
  <div class="wrap faq-layout">
    <div>
      <h2 id="faq-title" class="section-title" data-reveal>Perguntas frequentes</h2>
      <p class="section-lead">Não achou sua resposta? Fale direto com a equipe.</p>
      ${waButton(whatsappUrl('Olá! Tenho uma dúvida:'), 'Perguntar no WhatsApp')}
    </div>
    ${faqList(HOME_FAQ)}
  </div>
</section>

<section class="section visit" aria-labelledby="visit-title">
  <div class="wrap visit__grid">
    <div>
      <h2 id="visit-title" class="section-title" data-reveal>Venha ver a máquina de perto</h2>
      <p class="section-lead">Agende uma visita ao nosso galpão na zona norte de São Paulo e inspecione o equipamento antes de fechar negócio.</p>
      ${mapFacade()}
    </div>
    <article class="post-teaser" data-reveal>
      <a href="${posts[0].path}">
        ${picture(posts[0].cover, { alt: posts[0].coverAlt, sizes: '(min-width: 900px) 30vw, 92vw' })}
        <div class="post-teaser__body">
          <p class="post-teaser__kicker">Do blog</p>
          <h3>${posts[0].title}</h3>
          <p>${posts[0].summary}</p>
          <span class="text-link">Ler o guia ${icon('arrow-right')}</span>
        </div>
      </a>
    </article>
  </div>
</section>`;

  return {
    path: '/',
    title,
    description,
    main,
    bodyClass: 'is-home',
    preload: raw(
      preload('site/galpao-fundo-tall', '100vw', '(max-width: 700px)').value + preload('site/galpao-fundo-wide', '100vw', '(min-width: 701px)').value,
    ),
    jsonld: [webPage({ path: '/', title, description }), faqPage(HOME_FAQ), itemList(latest, 'Equipamentos em destaque')],
  };
}

// ===================================================================== CATÁLOGO
const OTHER_BLOCK = () => html`<section class="section section--concrete" aria-labelledby="other-title">
  <div class="wrap other">
    <div>
      <h2 id="other-title" class="section-title">Outras máquinas que negociamos</h2>
      <p class="section-lead">Além dos equipamentos anunciados, a THR também compra e vende estas máquinas para usinagem e metalurgia. Consulte a disponibilidade com a equipe.</p>
      ${waButton(whatsappUrl(WA_MSG.specific), 'Consultar disponibilidade', '', { action: 'whatsapp_consultar_disponibilidade', position: 'outras_maquinas' })}
    </div>
    <ul class="tag-list">${site.otherMachines.map((m) => html`<li>${m}</li>`)}</ul>
  </div>
</section>`;

/** Sem resultado na busca ou nos filtros: o contato no lugar do "nada encontrado" (o WhatsApp leva o termo; src/ts/catalog.ts). */
const emptyResults = () => html`<div class="empty" data-empty hidden>
  ${icon('search-x', 'icon empty__icon')}
  <h3 class="empty__title">Não encontrou o equipamento que procura?</h3>
  <p>Temos outras opções além das anunciadas no site. Fale com nossa equipe para consultar a disponibilidade do equipamento que você procura.</p>
  <div class="empty__actions">
    <a class="btn btn--wa" href="${whatsappUrl(WA_MSG.notFound)}" target="_blank" rel="noopener" data-track="whatsapp"${trackAttrs({ action: 'whatsapp_consultar_disponibilidade', origin: 'busca_sem_resultado', position: 'filtro_catalogo' })} data-wa-searched>${brand('whatsapp')}<span>Consultar disponibilidade pelo WhatsApp</span></a>
    <button class="btn btn--ghost" type="button" data-clear-filters>${icon('eraser')}<span>Limpar filtros</span></button>
  </div>
</div>`;

export function catalog(): PageDef {
  const title = 'Máquinas operatrizes usadas à venda | THR Máquinas';
  const description = 'Máquinas operatrizes usadas para usinagem e metalurgia: tornos CNC e mecânicos, centros de usinagem, fresadoras, retíficas e prensas, com fotos reais e ficha técnica.';
  const brands = [...new Set(products.map((p) => p.brand).filter(Boolean))] as string[];
  const main = html`
${pageHead({ crumbs: [HOME, MAQ], title: 'Máquinas operatrizes usadas à venda', lead: 'Tornos, centros de usinagem, fresadoras, retíficas e prensas para usinagem e metalurgia, com fotos reais e ficha técnica. Valor sob consulta pelo WhatsApp.' })}
<section class="section section--tight catalog" aria-labelledby="destaques-title" data-catalog>
  <div class="wrap">
    ${stockNote('destaques-title', 'catalogo')}
    <div class="toolbar">
      <div class="toolbar__search">
        ${icon('search', 'icon')}
        <label class="sr-only" for="catalog-q">Filtrar máquinas</label>
        <input id="catalog-q" type="search" placeholder="Filtrar por nome, marca, ano ou comando" data-filter-q autocomplete="off">
      </div>
      <div class="toolbar__sort">
        <label for="catalog-sort">Ordenar</label>
        <select id="catalog-sort" data-sort>
          <option value="recent">Mais recentes</option>
          <option value="name">Nome (A–Z)</option>
          <option value="year-desc">Ano: mais novas</option>
          <option value="year-asc">Ano: mais antigas</option>
        </select>
      </div>
    </div>
    <div class="chips" role="group" aria-label="Filtrar por categoria">
      <button type="button" class="chip" aria-pressed="true" data-chip="">Todas</button>
      ${categories.filter((c) => c.products.length).map((c) => html`<button type="button" class="${cx('chip', c.parent && 'chip--sub')}" aria-pressed="false" data-chip="${c.slug}" data-chip-name="${c.name}">${c.name} ${adCount(c.products.length)}</button>`)}
    </div>
    <p class="result-count" aria-live="polite" data-result-count></p>
    ${plateGrid(products, { headingLevel: 3, eagerFirst: 2 })}
    ${emptyResults()}
    <p class="brands">Marcas nos anúncios: ${brands.join(', ')}.</p>
  </div>
</section>
${findMachineCta('catalogo')}
${OTHER_BLOCK()}`;
  return {
    path: '/maquinas/',
    title,
    description,
    main,
    preload: preload(products[0].images[0], '(min-width: 1200px) 300px, (min-width: 700px) 45vw, 92vw'),
    jsonld: [webPage({ path: '/maquinas/', title, description, type: 'CollectionPage' }), breadcrumbList([HOME, MAQ]), itemList(products, 'Máquinas operatrizes usadas à venda')],
  };
}

// ===================================================================== CATEGORIA
const sentence = (t: string) => t.replace(/\b(Usad[oa]s?|À|Pronta-Entrega)\b/g, (w) => w.toLowerCase());

export function category(c: Category): PageDef {
  const crumbs: Crumb[] = [HOME, MAQ];
  if (c.parent) {
    const parent = categoryBySlug.get(c.parent)!;
    crumbs.push({ name: parent.name, path: parent.path });
  }
  crumbs.push({ name: c.name, path: c.path });
  const h1 = c.slug === 'fresadoras-cnc' ? 'Fresadoras usadas à pronta-entrega' : sentence(c.seoTitle.replace(/Lemca/g, 'IEMCA'));
  // sem o sufixo da marca quando o título já passaria de ~65 caracteres no Google
  const title = h1.length > 50 ? h1 : `${h1} | THR Máquinas`;
  const description = clip(c.seoDescription.replace(/Lemca/g, 'IEMCA') || `${c.name} usados à pronta-entrega em São Paulo. ${c.intro}`);
  const siblings = categories.filter((x) => x.products.length && x.slug !== c.slug && (x.parent === c.parent || x.parent === c.slug || x.slug === c.parent));
  const n = c.products.length;
  const faq: Pair[] = [
    [`Quais modelos de ${lower(c.name)} estão anunciados no site?`, `No momento, ${n === 1 ? 'há 1 anúncio' : `há ${n} anúncios`} nesta categoria: ${c.products.map((p) => p.name).join(', ')}. Como o nosso estoque tem alta rotatividade, os equipamentos anunciados representam apenas parte do nosso portfólio. Fale com a equipe pelo WhatsApp para consultar outros modelos disponíveis.`],
    ['Como consulto o valor?', `Clique em “Tenho interesse neste equipamento” na página da máquina ou chame no ${site.phoneDisplay}. A equipe responde com valor, condições e disponibilidade.`],
  ];
  const main = html`
${pageHead({ crumbs, title: h1, lead: c.intro, extra: categoryRail(topCategories(), c.parent ?? c.slug) })}
<section class="section section--tight" aria-label="${c.name} à venda">
  <div class="wrap">
    ${c.children.filter((k) => k.products.length).length ? html`<nav class="subcats" aria-label="Subcategorias">${c.children.filter((k) => k.products.length).map((k) => html`<a class="chip" href="${k.path}">${k.name}</a>`)}</nav>` : ''}
    <p class="result-count">${n} ${n === 1 ? 'equipamento encontrado nesta categoria' : 'equipamentos encontrados nesta categoria'}</p>
    ${plateGrid(c.products, { headingLevel: 2, eagerFirst: 2 })}
  </div>
</section>
${findMachineCta('categoria')}
<section class="section section--concrete" aria-labelledby="cat-faq">
  <div class="wrap faq-layout">
    <div>
      <h2 id="cat-faq" class="section-title">Dúvidas sobre ${lower(c.name)}</h2>
      ${siblings.length ? html`<p class="section-lead">Veja também:</p><ul class="link-list">${siblings.map((s) => html`<li><a href="${s.path}">${s.name}</a></li>`)}</ul>` : ''}
    </div>
    ${faqList(faq, 'faq-cat')}
  </div>
</section>`;
  return {
    path: c.path,
    title,
    description,
    main,
    bodyAttrs: html` data-item-category="${c.name}"`,
    ogImage: `/media/og/${c.products[0].slug}.jpg`,
    preload: preload(c.products[0].images[0], '(min-width: 1200px) 300px, (min-width: 700px) 45vw, 92vw'),
    jsonld: [webPage({ path: c.path, title, description, type: 'CollectionPage' }), breadcrumbList(crumbs), itemList(c.products, h1), faqPage(faq)],
  };
}

// ===================================================================== PRODUTO
export function product(p: Product): PageDef {
  const crumbs: Crumb[] = [HOME, MAQ];
  if (p.primary.parent) {
    const parent = categoryBySlug.get(p.primary.parent)!;
    crumbs.push({ name: parent.name, path: parent.path });
  }
  crumbs.push({ name: p.primary.name, path: p.primary.path }, { name: p.name, path: p.path });
  const related = [
    ...products.filter((x) => x !== p && x.primary === p.primary),
    ...products.filter((x) => x !== p && x.primary !== p.primary && x.categories.some((c) => p.categories.includes(c))),
    ...products.filter((x) => x !== p),
  ].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
  // "<nome> (<ano>) usado/usada | THR Máquinas": o ano sai se o título passar de ~65 caracteres
  const usado = /^(Retífica|Fresadora|Laminadora|Prensa|Tridimensional|Furadeira|Serra|Injetora|Mandrilhadora|Eletroerosão|Geradora|Máquina|Dobradeira|Guilhotina)/i.test(p.name) ? 'usada' : 'usado';
  const withYear = `${p.name}${p.year && !p.name.includes(String(p.year)) ? ` (${p.year})` : ''} ${usado} | THR Máquinas`;
  const title = withYear.length <= 65 ? withYear : `${p.name} ${usado} | THR Máquinas`;
  const description = p.seoDescription;
  const wa = productWhatsapp(p);
  const meta = [p.brand, p.model, p.year ? `ano ${p.year}` : null].filter(Boolean).join(', ');
  const sizesMain = '(min-width: 1100px) 640px, (min-width: 800px) 55vw, 100vw';

  const main = html`
<div class="wrap product-crumbs">${breadcrumb(crumbs)}</div>
<article class="product" aria-labelledby="product-title">
  <div class="wrap product__grid">
    <div class="gallery" data-gallery>
      <div class="gallery__stage">
        <ul class="gallery__track" data-gallery-track tabindex="0" aria-label="Fotos de ${p.name}">
          ${p.images.map((k, i) => html`<li class="gallery__slide" id="foto-${i + 1}"><button type="button" class="gallery__zoom" data-gallery-open="${i}" aria-label="Ampliar foto ${i + 1} de ${p.images.length}">${picture(k, { alt: `${p.name}: foto ${i + 1} de ${p.images.length}`, sizes: sizesMain, eager: i === 0, priority: i === 0, vt: i === 0 ? vtName(p.slug) : undefined })}</button></li>`)}
        </ul>
        ${p.images.length > 1 ? html`<button class="gallery__nav gallery__nav--prev icon-btn" type="button" data-gallery-prev aria-label="Foto anterior">${icon('chevron-left')}</button><button class="gallery__nav gallery__nav--next icon-btn" type="button" data-gallery-next aria-label="Próxima foto">${icon('chevron-right')}</button>` : ''}
        <span class="gallery__counter" aria-hidden="true"><span data-gallery-current>1</span> / ${p.images.length}</span>
      </div>
      ${p.images.length > 1 ? html`<ol class="gallery__thumbs" aria-label="Miniaturas">${p.images.map((k, i) => html`<li><button type="button" data-gallery-go="${i}" aria-label="Ver foto ${i + 1}"${raw(i === 0 ? ' aria-current="true"' : '')}>${picture(k, { alt: '', sizes: '96px' })}</button></li>`)}</ol>` : ''}
    </div>

    <div class="product__info">
      <p class="product__cat"><a href="${p.primary.path}">${p.primary.name}</a></p>
      <h1 id="product-title" class="product__title">${p.name}</h1>
      ${meta ? html`<p class="product__meta">${meta}</p>` : ''}
      <div class="plate plate--lg">
        <dl class="plate__specs">${p.highlights.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
        <p class="plate__status">${icon('circle-check')}Disponível para entrega em ${p.city}</p>
      </div>
      <div class="product__actions">
        ${waButton(wa, 'Tenho interesse neste equipamento', 'btn--lg btn--block', { action: 'whatsapp_produto', position: 'ficha_principal' })}
        <div class="product__actions-row">
          <a class="btn btn--ghost" href="${tel}">${icon('phone')}<span>Ligar</span></a>
          <button class="btn btn--ghost" type="button" data-share data-share-title="${p.name}" data-share-url="${absolute(p.path)}">${icon('share-2')}<span>Compartilhar</span></button>
        </div>
      </div>
      <ul class="assurances">
        <li>${icon('warehouse')}<span>Máquina no nosso galpão em São Paulo: agende uma visita</span></li>
        <li>${icon('shield-check')}<span>Controle de qualidade antes da venda</span></li>
        <li>${icon('message-circle')}<span>Valor e condições sob consulta, resposta direta da equipe</span></li>
      </ul>
    </div>
  </div>

  <div class="wrap product__details">
    <section class="product__specs" aria-labelledby="ficha">
      <h2 id="ficha" class="section-title section-title--sm">Ficha técnica</h2>
      ${specTable(p.specs)}
    </section>
    ${p.descriptionHtml ? html`<section class="product__about prose" aria-labelledby="sobre-maquina"><h2 id="sobre-maquina" class="section-title section-title--sm">Sobre esta máquina</h2>${raw(p.descriptionHtml)}</section>` : ''}
  </div>
  <div class="wrap">${similarCta(p)}</div>
</article>

<section class="section section--steel" aria-labelledby="related-title">
  <div class="wrap">
    ${sectionHead({ id: 'related-title', title: 'Outros equipamentos anunciados', align: 'split', action: btn(p.primary.path, `Ver ${lower(p.primary.name)}`, 'ghost', 'arrow-right') })}
    ${plateGrid(related, { cls: 'plate-grid--rail' })}
  </div>
</section>
${ctaBand({ title: 'Tem uma máquina parada para vender?', text: 'A THR compra máquinas para usinagem e metalurgia, com avaliação justa e pagamento à vista.', wa: whatsappUrl(WA_MSG.sell), waLabel: 'Quero vender meu equipamento', track: { action: 'whatsapp_vender_maquina', position: 'faixa_final' }, secondary: html`<a class="btn btn--outline-light btn--lg" href="/compra-de-maquinas/">${icon('hand-coins')}<span>Como funciona</span></a>` })}

<dialog class="lightbox" data-lightbox aria-label="Fotos ampliadas de ${p.name}">
  <button class="icon-btn lightbox__close" type="button" data-lightbox-close aria-label="Fechar">${icon('x')}</button>
  <button class="icon-btn lightbox__nav lightbox__nav--prev" type="button" data-lightbox-prev aria-label="Foto anterior">${icon('chevron-left')}</button>
  <figure class="lightbox__figure"><img alt="" data-lightbox-img><figcaption data-lightbox-caption></figcaption></figure>
  <button class="icon-btn lightbox__nav lightbox__nav--next" type="button" data-lightbox-next aria-label="Próxima foto">${icon('chevron-right')}</button>
  <script type="application/json" data-lightbox-data>${raw(JSON.stringify(p.images.map((k) => ({ src: imgUrl(k, 1600).replace('.webp', '.avif'), fallback: imgUrl(k, 1600), w: media[k].w, h: media[k].h }))))}</script>
</dialog>`;

  const sticky = html`<div class="sticky-cta" data-sticky-cta>
  <div class="sticky-cta__name"><strong>${p.name}</strong><span>Valor sob consulta</span></div>
  <a class="btn btn--ghost btn--icon" href="${tel}" aria-label="Ligar para a THR Máquinas">${icon('phone')}</a>
  ${waButton(wa, 'Tenho interesse', '', { action: 'whatsapp_produto', position: 'barra_fixa' })}
</div>`;

  return {
    path: p.path,
    title,
    description,
    main,
    bodyAttrs: itemAttrs(p),
    ogType: 'product',
    ogImage: `/media/og/${p.slug}.jpg`,
    ogImageAlt: p.name,
    modified: p.modified,
    bodyClass: 'has-sticky-cta',
    stickyBar: sticky,
    preload: preload(p.images[0], sizesMain),
    jsonld: [webPage({ path: p.path, title, description, type: 'ItemPage', image: imgUrl(p.images[0], 1200) }), breadcrumbList(crumbs), productLd(p)],
  };
}

// ===================================================================== VENDER MÁQUINA
const SELL_FAQ: Pair[] = [
  ['Quais máquinas a THR compra?', `Máquinas para usinagem e metalurgia, de empresas de usinagem, automotivas, de estamparia, linha branca e área aeroespacial: tornos CNC e convencionais, centros de usinagem, retíficas, fresadoras, prensas, laminadoras de rosca, tridimensionais, alimentadores de barras, eletroerosão, injetoras e outras. Na dúvida, envie os dados pelo WhatsApp.`],
  ['Que informações devo enviar para a avaliação?', 'Marca, modelo, ano de fabricação, comando (se for CNC), estado de funcionamento, cidade onde a máquina está e fotos gerais, da plaqueta de identificação e do painel. Quanto mais completo, mais rápida a avaliação.'],
  ['Como é feito o pagamento?', 'A THR compra máquinas industriais com pagamento à vista, após a avaliação e o acordo sobre a proposta.'],
  ['Como a THR define o valor da minha máquina?', 'A avaliação considera o estado, a marca, o modelo e o histórico de manutenção do equipamento. Você é informado em cada etapa, com transações claras e sem surpresas.'],
];

export function sell(): PageDef {
  const title = 'Venda sua máquina de usinagem ou metalurgia | THR Máquinas';
  const description = 'Máquina operatriz parada? A THR compra tornos, centros de usinagem, fresadoras, retíficas e prensas usados em todo o Brasil. Avaliação justa e pagamento à vista.';
  const crumbs: Crumb[] = [HOME, { name: 'Vender minha máquina', path: '/compra-de-maquinas/' }];
  const main = html`
<section class="sell-hero" aria-labelledby="page-title">
  <div class="wrap sell-hero__grid">
    <div>
      ${breadcrumb(crumbs)}
      <h1 id="page-title" class="page-title">Compramos sua máquina de usinagem ou metalurgia, com pagamento à vista</h1>
      <p class="page-lead">Você tem máquinas operatrizes que não usa mais? A THR torna a venda fácil, segura e rentável: avaliação justa, processo transparente e o melhor retorno possível pelo seu equipamento.</p>
      <div class="hero__actions">
        ${waButton(whatsappUrl(WA_MSG.sell), 'Enviar fotos pelo WhatsApp', 'btn--lg', { action: 'whatsapp_vender_maquina', position: 'topo_venda' })}
        <a class="btn btn--ghost btn--lg" href="#formulario">${icon('clipboard-list')}<span>Preencher formulário</span></a>
      </div>
    </div>
    <figure class="sell-hero__photo">
      ${picture(products.find((p) => p.slug.includes('okuma-lt-25'))?.images[0] ?? products[0].images[0], { alt: 'Torno CNC usado no galpão da THR Máquinas', sizes: '(min-width: 900px) 40vw, 92vw', eager: true, priority: true })}
    </figure>
  </div>
</section>

<section class="section section--steel" aria-labelledby="como-title">
  <div class="wrap">
    ${sectionHead({ id: 'como-title', title: 'Como funciona a venda da sua máquina' })}
    <ol class="steps steps--row" data-reveal-group>
      ${SELL_STEPS.map((s, i) => html`<li class="step"><span class="step__n" aria-hidden="true">${i + 1}</span><h3>${s.title}</h3><p>${s.text}</p></li>`)}
    </ol>
  </div>
</section>

<section class="section" aria-labelledby="form-title" id="formulario">
  <div class="wrap form-layout">
    <div>
      <h2 id="form-title" class="section-title">Envie os dados da sua máquina</h2>
      <p class="section-lead">Preencha o essencial e envie: o formulário abre uma conversa no WhatsApp com tudo organizado. As fotos você manda na própria conversa.</p>
      <ul class="assurances">
        <li>${icon('scale')}<span><strong>Avaliação justa e precisa:</strong> consideramos estado, marca, modelo e histórico de manutenção.</span></li>
        <li>${icon('eye')}<span><strong>Processo transparente:</strong> você acompanha cada etapa, sem surpresas.</span></li>
        <li>${icon('banknote')}<span><strong>Pagamento à vista</strong> após o acordo da proposta.</span></li>
      </ul>
    </div>
    <form class="form card" data-wa-form="sell" novalidate>
      <div class="form__row">
        <div class="field"><label for="s-nome">Seu nome</label><input id="s-nome" name="Nome" required autocomplete="name"></div>
        <div class="field"><label for="s-empresa">Empresa <span class="opt">(opcional)</span></label><input id="s-empresa" name="Empresa" autocomplete="organization"></div>
      </div>
      <div class="field"><label for="s-tel">Seu WhatsApp</label><input id="s-tel" name="Telefone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="(11) 91234-5678"></div>
      <div class="form__row">
        <div class="field"><label for="s-tipo">Tipo de máquina</label><input id="s-tipo" name="Tipo de máquina" required placeholder="Ex.: torno CNC, prensa, retífica" list="tipos"></div>
        <div class="field"><label for="s-marca">Marca e modelo</label><input id="s-marca" name="Marca e modelo" required placeholder="Ex.: Romi GL 240"></div>
      </div>
      <datalist id="tipos">${[...categories.map((c) => c.name), ...site.otherMachines].map((t) => html`<option value="${t}">`)}</datalist>
      <div class="form__row">
        <div class="field"><label for="s-ano">Ano <span class="opt">(opcional)</span></label><input id="s-ano" name="Ano" inputmode="numeric" maxlength="4" pattern="[0-9]{4}"></div>
        <div class="field"><label for="s-cidade">Cidade onde está a máquina</label><input id="s-cidade" name="Cidade" required autocomplete="address-level2"></div>
      </div>
      <fieldset class="field">
        <legend>Situação da máquina</legend>
        <div class="radios">
          ${['Em funcionamento', 'Parada, mas funcionando', 'Precisa de reparo'].map((o, i) => html`<label class="radio"><input type="radio" name="Situação" value="${o}"${raw(i === 0 ? ' checked' : '')}><span>${o}</span></label>`)}
        </div>
      </fieldset>
      <div class="field"><label for="s-obs">Observações <span class="opt">(opcional)</span></label><textarea id="s-obs" name="Observações" rows="3" placeholder="Comando, acessórios, motivo da venda…"></textarea></div>
      <div class="sr-only" aria-hidden="true"><label>Não preencha este campo<input name="website" tabindex="-1" autocomplete="off"></label></div>
      <p class="form__error" data-form-error hidden role="alert"></p>
      ${qualifyNote()}
      <button class="btn btn--wa btn--lg btn--block" type="submit">${brand('whatsapp')}<span>Enviar pelo WhatsApp</span></button>
      <p class="form__note">Ao enviar, abrimos uma conversa com a THR no WhatsApp e os dados chegam à nossa equipe, que os usa só para responder ao seu pedido.</p>
    </form>
  </div>
</section>

<section class="section section--concrete" aria-labelledby="buy-what">
  <div class="wrap other">
    <div>
      <h2 id="buy-what" class="section-title">O que compramos</h2>
      <p class="section-lead">Máquinas para usinagem e metalurgia de empresas de usinagem, automotivas, de estamparia, linha branca e área aeroespacial.</p>
    </div>
    <ul class="tag-list">${[...categories.filter((c) => !c.parent).map((c) => c.name), ...site.otherMachines].map((m) => html`<li>${m}</li>`)}</ul>
  </div>
</section>

<section class="section" aria-labelledby="sell-faq">
  <div class="wrap faq-layout">
    <div><h2 id="sell-faq" class="section-title">Dúvidas sobre a venda</h2><p class="section-lead">Nossa prioridade é que você tenha o melhor retorno possível, com a confiança de quem está no mercado desde ${site.foundingYear}.</p></div>
    ${faqList(SELL_FAQ, 'faq-sell')}
  </div>
</section>
${ctaBand({ title: 'Prefere conversar?', text: 'Ligue ou chame no WhatsApp e explique qual máquina você quer vender.', wa: whatsappUrl(WA_MSG.sell), track: { action: 'whatsapp_vender_maquina', position: 'faixa_final' } })}`;
  return {
    path: '/compra-de-maquinas/',
    title,
    description,
    main,
    jsonld: [webPage({ path: '/compra-de-maquinas/', title, description }), breadcrumbList(crumbs), faqPage(SELL_FAQ), {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: 'Compra de máquinas operatrizes usadas para usinagem e metalurgia',
      serviceType: 'Compra de máquinas operatrizes usadas com pagamento à vista',
      provider: { '@id': `${site.url}/#empresa` },
      areaServed: { '@type': 'Country', name: 'Brasil' },
      url: absolute('/compra-de-maquinas/'),
    }],
  };
}

// ===================================================================== SOBRE
export function about(): PageDef {
  const title = 'Sobre a THR Máquinas | Compra e venda de máquinas desde ' + site.foundingYear;
  const description = `Conheça a THR Máquinas: compra e venda de máquinas para usinagem e metalurgia desde ${site.foundingYear}, para os setores automotivo, de estamparia e aeroespacial.`;
  const crumbs: Crumb[] = [HOME, { name: 'Sobre a THR', path: '/sobre-nos/' }];
  const values = [
    ['Integridade', 'Transparência em todas as transações e relacionamentos de longo prazo com os clientes.'],
    ['Qualidade', 'Máquinas de fabricantes reconhecidos, conferidas antes de irem à venda.'],
    ['Compromisso', 'Atendimento dedicado e personalizado, do primeiro contato à entrega.'],
  ];
  const main = html`
${pageHead({ crumbs, title: 'Sobre a THR Máquinas', lead: 'Sua parceira na compra e venda de máquinas para usinagem e metalurgia, com soluções eficientes e econômicas para a sua produção.' })}
<section class="section section--tight" aria-label="Nossa história">
  <div class="wrap about">
    <figure class="about__photo" data-reveal>
      ${picture('site/fachada-galpao-thr-maquinas', { alt: 'Fachada do galpão da THR Máquinas em São Paulo', sizes: '(min-width: 900px) 45vw, 92vw', eager: true })}
      <figcaption>${icon('map-pin')}${fullAddress()}</figcaption>
    </figure>
    <div class="prose">
      <p>Bem-vindo à THR Máquinas. Desde ${site.foundingYear}, nossa missão é fornecer soluções eficientes e econômicas para empresas que precisam de máquinas para usinagem e metalurgia, com a melhor relação custo-benefício.</p>
      <p>Desde a fundação, nos dedicamos a um serviço que entende e supera as expectativas de cada cliente. Com uma equipe de especialistas, trabalhamos com máquinas operatrizes como tornos, centros de usinagem, fresadoras, retíficas e prensas, para quem quer comprar uma máquina e para quem precisa vender um equipamento parado, em todo o Brasil.</p>
      <p>Nosso compromisso é com a excelência: buscamos sempre melhorias para oferecer as melhores soluções em máquinas para usinagem e metalurgia, com atendimento dedicado e personalizado.</p>
      <p>À frente da THR está ${site.founder}. Valorizamos a transparência em todas as negociações e construímos relacionamentos duradouros com quem compra e com quem vende.</p>
    </div>
  </div>
</section>
<section class="section section--steel" aria-labelledby="values-title">
  <div class="wrap">
    ${sectionHead({ id: 'values-title', title: 'No que acreditamos' })}
    <ul class="values" data-reveal-group>${values.map(([t, d]) => html`<li><h3>${t}</h3><p>${d}</p></li>`)}</ul>
  </div>
</section>
<section class="section" aria-labelledby="rev-title">
  <div class="wrap">
    ${sectionHead({ id: 'rev-title', title: 'O que dizem os clientes' })}
    ${reviews()}
  </div>
</section>
${ctaBand({ title: 'Vamos conversar sobre a sua próxima máquina?', text: 'Entre em contato para saber como a THR pode ajudar sua empresa a crescer.' })}`;
  return {
    path: '/sobre-nos/',
    title,
    description,
    main,
    preload: preload('site/fachada-galpao-thr-maquinas', '(min-width: 900px) 45vw, 92vw'),
    jsonld: [webPage({ path: '/sobre-nos/', title, description, type: 'AboutPage' }), breadcrumbList(crumbs)],
  };
}

// ===================================================================== CONTATO
export function contact(): PageDef {
  const title = 'Contato | THR Máquinas: WhatsApp, telefone e endereço';
  const description = `Fale com a THR Máquinas pelo WhatsApp ${site.phoneDisplay}, e-mail ou visite nosso galpão em São Paulo. Compra e venda de máquinas para usinagem e metalurgia.`;
  const crumbs: Crumb[] = [HOME, { name: 'Contato', path: '/contato/' }];
  const main = html`
${pageHead({ crumbs, title: 'Fale com a THR Máquinas', lead: 'Estamos aqui para ajudar na compra e na venda de máquinas para usinagem e metalurgia. O caminho mais rápido é o WhatsApp.' })}
<section class="section section--tight" aria-label="Canais de atendimento">
  <div class="wrap contact">
    <ul class="channels" data-reveal-group>
      <li class="channel channel--wa"><a href="${whatsappUrl()}" target="_blank" rel="noopener" data-track="whatsapp">${brand('whatsapp', 'icon channel__icon')}<span class="channel__label">WhatsApp</span><span class="channel__value">${site.phoneDisplay}</span><span class="channel__hint">Resposta mais rápida</span></a></li>
      <li class="channel"><a href="${tel}">${icon('phone', 'icon channel__icon')}<span class="channel__label">Telefone</span><span class="channel__value">${site.phoneDisplay}</span></a></li>
      <li class="channel"><a href="mailto:${site.email}">${icon('mail', 'icon channel__icon')}<span class="channel__label">E-mail</span><span class="channel__value">${site.email}</span></a></li>
      <li class="channel"><a href="${site.social.instagram}" target="_blank" rel="noopener">${brand('instagram', 'icon channel__icon')}<span class="channel__label">Instagram</span><span class="channel__value">@thrmaquinas</span></a></li>
    </ul>
    <form class="form card" data-wa-form="contact" novalidate aria-labelledby="contact-form-title">
      <h2 id="contact-form-title" class="section-title section-title--sm">Mande uma mensagem</h2>
      <div class="field"><label for="c-nome">Seu nome</label><input id="c-nome" name="Nome" required autocomplete="name"></div>
      <div class="field"><label for="c-tel">Seu WhatsApp</label><input id="c-tel" name="Telefone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="(11) 91234-5678"></div>
      <fieldset class="field">
        <legend>Assunto</legend>
        <div class="radios">
          ${['Quero comprar uma máquina', 'Quero vender uma máquina', 'Outro assunto'].map((o, i) => html`<label class="radio"><input type="radio" name="Assunto" value="${o}"${raw(i === 0 ? ' checked' : '')}><span>${o}</span></label>`)}
        </div>
      </fieldset>
      <div class="field"><label for="c-msg">Mensagem</label><textarea id="c-msg" name="Mensagem" rows="4" required placeholder="Qual máquina você procura ou quer vender?"></textarea></div>
      <div class="sr-only" aria-hidden="true"><label>Não preencha este campo<input name="website" tabindex="-1" autocomplete="off"></label></div>
      <p class="form__error" data-form-error hidden role="alert"></p>
      ${qualifyNote()}
      <button class="btn btn--wa btn--lg btn--block" type="submit">${brand('whatsapp')}<span>Enviar pelo WhatsApp</span></button>
      <p class="form__note">O envio abre uma conversa no WhatsApp com sua mensagem e os dados chegam à nossa equipe, que os usa só para responder ao seu pedido.</p>
    </form>
  </div>
</section>
<section class="section section--concrete" aria-labelledby="addr-title">
  <div class="wrap visit__grid visit__grid--wide">
    <div>
      <h2 id="addr-title" class="section-title">Nosso galpão</h2>
      <address class="address-block">
        <p>${site.address.street}<br>${site.address.city}, ${site.address.region}<br>CEP ${site.address.postalCode}</p>
      </address>
      <p class="section-lead">Agende sua visita pelo WhatsApp para ver as máquinas de perto.</p>
    </div>
    ${mapFacade()}
  </div>
</section>`;
  return {
    path: '/contato/',
    title,
    description,
    main,
    jsonld: [webPage({ path: '/contato/', title, description, type: 'ContactPage' }), breadcrumbList(crumbs)],
  };
}

// ===================================================================== BLOG
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });

export function blog(): PageDef {
  const title = 'Blog THR Máquinas | Dicas sobre máquinas operatrizes usadas';
  const description = 'Dicas e guias sobre compra e venda de máquinas operatrizes usadas para usinagem e metalurgia: inspeção, avaliação, negociação e documentação.';
  const crumbs: Crumb[] = [HOME, { name: 'Blog', path: '/blog/' }];
  const main = html`
${pageHead({ crumbs, title: 'Blog da THR Máquinas', lead: 'Guias práticos para comprar e vender máquinas industriais usadas com segurança.' })}
<section class="section section--tight" aria-label="Artigos">
  <div class="wrap">
    <ul class="post-list">
      ${posts.map((p) => html`<li><article class="post-teaser post-teaser--row"><a href="${p.path}">
        ${picture(p.cover, { alt: p.coverAlt, sizes: '(min-width: 900px) 40vw, 92vw', eager: true })}
        <div class="post-teaser__body">
          <p class="post-teaser__kicker"><time datetime="${p.published}">${fmtDate(p.published)}</time></p>
          <h2>${p.title}</h2>
          <p>${p.summary}</p>
          <span class="text-link">Ler artigo ${icon('arrow-right')}</span>
        </div>
      </a></article></li>`)}
    </ul>
  </div>
</section>
${ctaBand({ title: 'Ficou com alguma dúvida?', text: 'A equipe da THR responde pelo WhatsApp.' })}`;
  return { path: '/blog/', title, description, main, jsonld: [webPage({ path: '/blog/', title, description, type: 'CollectionPage' }), breadcrumbList(crumbs)] };
}

/** A seção de máquinas do fim de todo post (também usada nos posts que o Worker monta com o Rankeando: vai no kit). */
export const postMachines = (): Raw => html`<section class="section section--steel" aria-labelledby="post-machines">
  <div class="wrap">
    ${sectionHead({ id: 'post-machines', title: 'Conheça alguns dos nossos equipamentos', align: 'split', action: btn('/maquinas/', 'Explorar equipamentos', 'ghost', 'arrow-right') })}
    ${plateGrid(products.slice(0, 4), { cls: 'plate-grid--rail' })}
  </div>
</section>`;

export function post(p: Post): PageDef {
  const crumbs: Crumb[] = [HOME, { name: 'Blog', path: '/blog/' }, { name: p.title, path: p.path }];
  const main = html`
<article class="article" aria-labelledby="page-title">
  <header class="page-head page-head--article">
    <div class="wrap wrap--narrow">
      ${breadcrumb(crumbs)}
      <h1 id="page-title" class="page-title">${p.title}</h1>
      <p class="article__meta">Por ${p.author}. Publicado em <time datetime="${p.published}">${fmtDate(p.published)}</time>, atualizado em <time datetime="${p.modified}">${fmtDate(p.modified)}</time>.</p>
    </div>
  </header>
  <div class="wrap wrap--narrow">
    <figure class="article__cover">${picture(p.cover, { alt: p.coverAlt, sizes: '(min-width: 800px) 760px, 100vw', eager: true, priority: true })}</figure>
    <aside class="tldr" aria-label="Resumo"><h2>Resumo</h2><p>${p.summary}</p></aside>
    <div class="prose">${raw(p.html)}</div>
    <section class="article__faq" aria-labelledby="post-faq"><h2 id="post-faq">Perguntas frequentes</h2>${faqList(p.faq, 'faq-post')}</section>
  </div>
</article>
${postMachines()}`;
  return {
    path: p.path,
    title: p.seoTitle,
    description: p.seoDescription,
    main,
    ogType: 'article',
    ogImage: `/media/og/${p.slug}.jpg`,
    modified: p.modified,
    pageType: 'post',
    preload: preload(p.cover, '(min-width: 800px) 760px, 100vw'),
    jsonld: [breadcrumbList(crumbs), blogPosting(p), faqPage(p.faq)],
  };
}

// ===================================================================== PRIVACIDADE
export function privacy(): PageDef {
  const title = 'Política de privacidade | THR Máquinas';
  const description = 'Como a THR Máquinas trata dados pessoais e cookies neste site, de acordo com a Lei Geral de Proteção de Dados (LGPD).';
  const crumbs: Crumb[] = [HOME, { name: 'Política de privacidade', path: '/politica-de-privacidade/' }];
  const main = html`
${pageHead({ crumbs, title: 'Política de privacidade', lead: 'A sua privacidade é importante para nós. Esta política explica quais dados são tratados quando você usa este site e como exercer seus direitos.' })}
<section class="section section--tight">
  <div class="wrap wrap--narrow prose">
    <h2>Quem somos</h2>
    <p>${site.name}, com endereço na ${fullAddress()}. Contato para assuntos de privacidade: <a href="mailto:${site.email}">${site.email}</a>.</p>
    <h2>Dados que tratamos</h2>
    <ul>
      <li><strong>Mensagens que você envia:</strong> os formulários montam a mensagem e abrem o WhatsApp, e também enviam os dados preenchidos (nome, telefone e o que você escreveu) à equipe da THR, com a página e a origem do acesso (por exemplo, o anúncio ou a busca que trouxe você). Eles ficam guardados em planilha da empresa, só para responder ao seu pedido de compra, venda ou informação (LGPD, art. 7º, I e V).</li>
      <li><strong>Contato direto:</strong> quando você nos liga, envia e-mail ou mensagem, usamos esses dados só para atender sua solicitação e dar andamento a negociações.</li>
      <li><strong>Dados de navegação:</strong> usamos ferramentas de medição e anúncios (Google Tag Manager, Google Analytics e Meta Pixel) para entender o uso do site e melhorar nossas campanhas.</li>
    </ul>
    <h2>Cookies</h2>
    <p>O site usa cookies de medição e anúncios desde a primeira visita. Se você clicar em “Não quero” no aviso de cookies, essas ferramentas deixam de funcionar na hora, os cookies de medição são apagados e elas não são carregadas nas próximas visitas. Se clicar em “Entendi”, o aviso não aparece mais por 12 meses. Sua escolha fica salva no seu navegador. O site funciona normalmente nos dois casos.</p>
    <h2>Compartilhamento</h2>
    <p>Não vendemos nem compartilhamos dados pessoais publicamente. Os dados podem ser tratados por fornecedores que viabilizam o site e o atendimento (hospedagem, WhatsApp, Google e Meta), sempre conforme a legislação, ou quando exigido por lei.</p>
    <h2>Por quanto tempo guardamos</h2>
    <p>Mantemos os dados apenas pelo tempo necessário para atender ao pedido, cumprir obrigações legais ou exercer direitos em processos.</p>
    <h2>Seus direitos</h2>
    <p>Pela LGPD (Lei 13.709/2018) você pode solicitar confirmação de tratamento, acesso, correção, anonimização, portabilidade, eliminação de dados e informações sobre compartilhamento, além de revogar o consentimento. Escreva para <a href="mailto:${site.email}">${site.email}</a>.</p>
    <h2>Links externos</h2>
    <p>O site contém links para serviços de terceiros, como WhatsApp, Google Maps e redes sociais, que têm políticas de privacidade próprias.</p>
    <h2>Uso adequado do site</h2>
    <p>Ao usar o site, você se compromete a não praticar atividades ilegais ou contrárias à boa-fé, não difundir conteúdo ofensivo ou ilegal e não causar danos aos sistemas da ${site.name} ou de terceiros.</p>
    <p><em>Atualizada em ${fmtDate('2026-12-08T12:00:00-03:00')}.</em></p>
  </div>
</section>`;
  return { path: '/politica-de-privacidade/', title, description, main, jsonld: [webPage({ path: '/politica-de-privacidade/', title, description }), breadcrumbList(crumbs)] };
}

// ===================================================================== 404
export function notFound(): PageDef {
  const main = html`
<section class="section notfound" aria-labelledby="nf-title">
  <div class="wrap wrap--narrow">
    <p class="notfound__code" aria-hidden="true">404</p>
    <h1 id="nf-title" class="page-title">Esta página saiu do galpão</h1>
    <p class="page-lead">O endereço pode ter mudado ou a máquina já foi vendida. Busque outra máquina ou veja as categorias.</p>
    <div class="hero__actions">
      <button class="btn btn--primary btn--lg" type="button" data-search-open>${icon('search')}<span>Buscar máquina</span></button>
      <a class="btn btn--ghost btn--lg" href="/maquinas/">${icon('layout-grid')}<span>Explorar equipamentos</span></a>
    </div>
    ${categoryRail(topCategories())}
  </div>
</section>`;
  return { path: '/404.html', title: 'Página não encontrada | THR Máquinas', description: 'Página não encontrada.', main, noindex: true, pageType: 'erro_404' };
}

