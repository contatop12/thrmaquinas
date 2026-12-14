/** Dados estruturados (JSON-LD / schema.org) para buscadores e assistentes de IA. */
import { site, absolute, categories, fullAddress, type Product, type Post, type Pair } from './data.ts';
import { imgUrl, type Crumb } from './components.ts';

const ORG_ID = `${site.url}/#empresa`;
const SITE_ID = `${site.url}/#site`;

export function organization() {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': ORG_ID,
    name: site.name,
    alternateName: 'THR Máquinas Industriais',
    description: site.description,
    url: `${site.url}/`,
    logo: absolute('/media/brand/logo-thr-maquinas.png'),
    image: [absolute('/media/og/thr-maquinas.jpg'), absolute(imgUrl('site/fachada-galpao-thr-maquinas', 558))],
    telephone: site.phone,
    email: site.email,
    foundingDate: String(site.foundingYear),
    founder: { '@type': 'Person', name: site.founder, sameAs: [site.social.linkedin] },
    address: {
      '@type': 'PostalAddress',
      streetAddress: site.address.street,
      addressLocality: site.address.city,
      addressRegion: site.address.region,
      postalCode: site.address.postalCode,
      addressCountry: site.address.country,
    },
    hasMap: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.mapsQuery)}`,
    areaServed: { '@type': 'Country', name: site.areaServed },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: site.phone,
        contactType: 'sales',
        availableLanguage: ['pt-BR'],
        contactOption: 'TollFree',
      },
    ],
    sameAs: Object.values(site.social),
    knowsAbout: ['Máquinas para usinagem', 'Máquinas para metalurgia', 'Máquinas operatrizes usadas', 'Tornos mecânicos', 'Tornos CNC', 'Centros de usinagem', 'Fresadoras', 'Retíficas planas, cilíndricas e centerless', 'Prensas mecânicas', 'Laminadoras de rosca', 'Máquinas de medição tridimensional', 'Alimentadores de barras'],
    makesOffer: [
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Venda de máquinas operatrizes usadas para usinagem e metalurgia', url: absolute('/maquinas/') } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Compra de máquinas operatrizes usadas com pagamento à vista', url: absolute('/compra-de-maquinas/') } },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Máquinas para usinagem e metalurgia',
      itemListElement: categories
        .filter((c) => !c.parent && c.products.length)
        .map((c) => ({ '@type': 'OfferCatalog', name: c.name, url: absolute(c.path) })),
    },
  };
}

export function website() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': SITE_ID,
    url: `${site.url}/`,
    name: site.name,
    inLanguage: 'pt-BR',
    publisher: { '@id': ORG_ID },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${site.url}/maquinas/?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function webPage(o: { path: string; title: string; description: string; type?: string; image?: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': o.type ?? 'WebPage',
    '@id': `${absolute(o.path)}#pagina`,
    url: absolute(o.path),
    name: o.title,
    description: o.description,
    inLanguage: 'pt-BR',
    isPartOf: { '@id': SITE_ID },
    about: { '@id': ORG_ID },
    ...(o.image ? { primaryImageOfPage: absolute(o.image) } : {}),
  };
}

export function breadcrumbList(items: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absolute(c.path) })),
  };
}

export function product(p: Product) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${absolute(p.path)}#maquina`,
    name: p.name,
    alternateName: p.title !== p.name ? p.title : undefined,
    description: p.seoDescription,
    url: absolute(p.path),
    image: p.images.slice(0, 6).map((k) => absolute(imgUrl(k, 1200))),
    sku: p.slug,
    category: p.categories.map((c) => c.name).join(' > '),
    itemCondition: 'https://schema.org/UsedCondition',
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(p.model ? { model: p.model } : {}),
    ...(p.year ? { productionDate: String(p.year) } : {}),
    ...(p.brand ? { manufacturer: { '@type': 'Organization', name: p.brand } } : {}),
    additionalProperty: p.specs.map(([name, value]) => ({ '@type': 'PropertyValue', name, value })),
    // Sem preço público (valor sob consulta), por isso não há "offers".
    mainEntityOfPage: absolute(p.path),
  };
}

export function itemList(list: Product[], name: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: list.length,
    itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: absolute(p.path), name: p.name })),
  };
}

export function faqPage(items: Pair[]) {
  const strip = (s: string) => s.replace(/<[^>]+>/g, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })),
  };
}

export function blogPosting(p: Post) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${absolute(p.path)}#artigo`,
    headline: p.title,
    description: p.seoDescription,
    abstract: p.summary,
    image: absolute(imgUrl(p.cover, 1200)),
    datePublished: p.published,
    dateModified: p.modified,
    inLanguage: 'pt-BR',
    author: { '@type': 'Organization', name: p.author, url: `${site.url}/` },
    publisher: { '@id': ORG_ID },
    mainEntityOfPage: absolute(p.path),
    articleSection: p.category,
  };
}

export { fullAddress };
