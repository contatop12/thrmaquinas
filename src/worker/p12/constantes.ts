// Constantes do site que o Worker usa (o build escreve o resto em /p12-kit/config.json).
export const SITE_URL = 'https://thrmaquinas.com.br';
export const SITE_NAME = 'THR Máquinas';
/** Os nós do JSON-LD que o <head> de toda página do site já declara (build/lib/seo.ts): os posts apontam para eles por @id. */
export const ORG_ID = `${SITE_URL}/#empresa`;
export const SITE_ID = `${SITE_URL}/#site`;

/** Minutos de leitura: 200 palavras por minuto, no mínimo 2. */
export const readingMinutes = (texto: string) => Math.max(2, Math.round(texto.split(/\s+/).filter(Boolean).length / 200));
