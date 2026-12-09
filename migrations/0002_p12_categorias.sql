-- Categorias do blog (contrato v2): só tabelas novas, nada em p12_posts muda.

-- As categorias, pelo slug. `ordem` segue a tela do Rankeando (0, 1, 2...). `pai_slug` é a categoria-mãe de uma subcategoria
-- (1 nível; NULL = categoria de cima). `atualizado_em` é a data do item no Rankeando: um item mais velho nunca sobrescreve um mais novo.
CREATE TABLE p12_categorias (
  slug TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  pai_slug TEXT,
  atualizado_em TEXT
);

CREATE INDEX p12_categorias_pai ON p12_categorias (pai_slug);

-- A categoria de um post (no máximo uma). Post sem linha aqui não tem categoria.
CREATE TABLE p12_post_categoria (
  post_id TEXT PRIMARY KEY,
  categoria_slug TEXT NOT NULL
);

CREATE INDEX p12_post_categoria_slug ON p12_post_categoria (categoria_slug);

-- Pequenas configurações do recebimento: `categorias_atualizado_em` é o `atualizado_em` da última lista aplicada
-- (uma lista mais velha que chega atrasada é ignorada).
CREATE TABLE p12_config (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
