// O kit do build (o que o Worker lê de /p12-kit/) montado em memória a partir do mesmo conteúdo do site (content/posts.json), sem precisar de `npm run build`.
import { kitConfig, kitPosts } from '../build/lib/kit.ts';

export const kit = kitPosts();
export const POST_DO_SITE = kit.indice[0];
export const ID_DO_POST_DO_SITE = `site:${POST_DO_SITE.slug}`;

const arquivos = new Map<string, string>([
  ['/p12-kit/posts.json', JSON.stringify(kit.indice)],
  ['/p12-kit/config.json', JSON.stringify(kitConfig())],
  ...kit.dados.map((d): [string, string] => [`/p12-kit/dados/${d.slug}.json`, JSON.stringify(d)]),
]);

/** O mesmo contrato do binding ASSETS para os arquivos do kit: 200 com o JSON ou 404. */
export const buscarDoKit = async (caminho: string) => {
  const texto = arquivos.get(caminho);
  return texto === undefined ? new Response('nao achei', { status: 404 }) : new Response(texto, { status: 200, headers: { 'content-type': 'application/json' } });
};
