-- Contrato v3: `post.substituir` e `post.restaurar`.
-- Uma linha por post cujo conteúdo o Rankeando trocou, pelo `id_no_site` ("site:<slug>" para o post antigo do site, "rk:<id>" para um
-- post do Rankeando; src/worker/p12/ids.ts). O post original (o arquivo do build ou a linha de p12_posts) nunca é editado: o Worker
-- mostra esta linha em todo lugar onde o post aparece, e `post.restaurar` (ou um novo `post.publicar` do post) a apaga.
-- Um seo_* vazio quer dizer "use o do original".
CREATE TABLE p12_substituicoes (
  id_no_site TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  conteudo_html TEXT NOT NULL,
  conteudo_markdown TEXT NOT NULL DEFAULT '',
  seo_titulo TEXT NOT NULL DEFAULT '',
  seo_descricao TEXT NOT NULL DEFAULT '',
  seo_palavra_chave TEXT NOT NULL DEFAULT '',
  -- JSON do FAQPage; NULL = sem FAQ.
  faq_jsonld TEXT,
  atualizado_em TEXT NOT NULL,
  recebido_em TEXT NOT NULL
);
