# THR Máquinas: site

Site da [THR Máquinas](https://thrmaquinas.com.br), empresa de compra e venda de máquinas industriais usadas em São Paulo.

É um site estático em HTML, CSS e TypeScript, sem framework, publicado no **Cloudflare Workers (Static Assets)**. Um script de build em TypeScript monta todas as páginas a partir dos arquivos de conteúdo em `content/`. Nenhum código roda no servidor a cada acesso.

## Comandos

Requer Node 22 ou mais novo (o `.node-version` fixa a 24).

```bash
npm install
npm run dev          # servidor local em http://127.0.0.1:8788, refaz o build ao salvar
npm run build        # gera dist/
npm run check        # valida dist/: links, imagens, títulos, H1, JSON-LD, sitemap
npm run typecheck    # TypeScript sem emitir arquivos (site e Worker)
npm test             # vitest: contrato do Rankeando e rotas do Worker
npm run cf:types     # refaz src/worker/worker-configuration.d.ts
npm run deploy       # build + check + publica no Cloudflare
npm run deploy:dry   # o mesmo, sem publicar
npm run media        # gera imagens otimizadas (ver "Mídia")
npm run media:video  # refaz o vídeo de fundo da home e os pôsteres (requer ffmpeg)
```

O `npm run dev` usa o próprio `wrangler dev`, então redirecionamentos, cabeçalhos e a página 404 funcionam igual à produção.

## Estrutura

```text
content/              conteúdo do site (o que normalmente se edita)
  site.json           empresa: contatos, endereço, redes, avaliações, ID do GTM
  catalog.json        máquinas (nome, marca, ano, destaques, ficha técnica) e categorias
  products.import.json  fotos, descrição longa e SEO de cada máquina (importados do WordPress)
  categories.import.json, posts.import.json   importação original do WordPress (referência)
  posts.json          artigos do blog
  redirects.txt       redirecionamentos manuais (ex.: máquina vendida)
  legacy-tags.txt     tags do site antigo, viram redirecionamentos para as categorias
  media.json          manifesto das imagens (gerado por `npm run media`)
build/
  build.ts            gera dist/: páginas, CSS, JS, sitemap, robots, llms.txt, _headers, _redirects
  check.ts            verificação do resultado
  dev.ts              servidor local
  lib/                layout, páginas, componentes, dados, SEO (JSON-LD) e ícones
src/
  css/                tokens, base, componentes, seções, páginas e animações
  ts/                 interações: menu, busca, filtros do catálogo, galeria, consentimento LGPD
  brand/              logo vetorizado (fonte)
  worker/             Worker: /api/lead, webhook e páginas do blog (p12/)
public/media/         imagens e vídeos já otimizados (AVIF, WebP, WebM, MP4)
tools/                importação do WordPress e otimização de mídia
migrations/           D1 do blog (0001 a 0003)
tests/                vitest
wrangler.jsonc        configuração do Cloudflare
```

`dist/`, `node_modules/` e `.cache/` não são versionados.

## Editando o conteúdo

- **Contato, endereço, redes, avaliações:** `content/site.json`.
- **Faixa vermelha de aviso acima do menu:** `notice` em `content/site.json`. `lead` ("NÃO trabalhamos com", com o "NÃO" em negrito) e `prefix` ("máquinas de") ficam parados, com o emoji ⚠️ na frente; só os `items` (costura, marcenaria, lavar, confecção) trocam, um por vez, a cada 2 segundos, numa etiqueta amarela. A faixa fica presa no topo ao rolar, com o menu logo abaixo (a altura dela é `--notice-h`, ligada pela classe `has-notice` no `<html>`). Tem sempre uma linha: no celular a letra diminui com a largura da tela (12,5 px a 320 px, 15 px a partir de ~385 px) e a faixa tem 32 px de altura (40 px no desktop), então um texto bem mais longo pode não caber. A troca para com o mouse em cima da faixa; não há botão de pausa. `text` é a mesma informação numa frase só, lida pelos leitores de tela (que não ouvem a troca). A faixa tem `data-nosnippet` e o `npm run check` barra esses termos em título, descrição, alt e JSON-LD. Sem itens, a faixa some. A cor é `--alert` em `src/css/tokens.css`.
- **Textos de WhatsApp (portfólio, máquina específica, busca sem resultado, venda, outras opções):** `src/ts/whatsapp.ts`, usado pelo build e pelo navegador.
- **Ficha técnica, destaques dos cards, nome e ano de uma máquina:** o item dela em `content/catalog.json` (`specs` e `highlights` são listas de pares `["Rótulo", "Valor"]`).
- **Texto longo e fotos de uma máquina:** o item com o mesmo `slug` em `content/products.import.json`.
- **Texto e título de uma categoria:** `content/catalog.json` → `categories` (`intro`, e opcionalmente `title` e `description` para o Google).
- **Foto do bloco da categoria na home:** `cover` da categoria em `content/catalog.json` (chave de `media.json`). Prefira foto da máquina inteira e de alta resolução. Se a máquina for vendida, o bloco volta sozinho para a 1ª foto da 1ª máquina da categoria.
- **Blog:** `content/posts.json`.

Depois de editar, rode `npm run build && npm run check`.

### Máquina vendida

1. Remova a máquina de `content/catalog.json`.
2. Em `content/redirects.txt`, aponte a URL antiga para a categoria, para não perder o tráfego:
   `/produto/<slug>/ /categoria-produto/<categoria>/ 301`

### Máquina nova

1. Coloque as fotos originais em `.cache/media-src/`.
2. Adicione um item em `content/products.import.json` com `slug`, `title`, `categories`, `images` (nomes dos arquivos), `seoTitle`, `seoDescription`, `descriptionHtml` e `modified`.
3. Adicione o item correspondente (mesmo `slug`) em `content/catalog.json`, com `name`, `brand`, `model`, `year`, `primary` (categoria principal), `highlights` e `specs`.
4. Rode `npm run media` para gerar as imagens e, em seguida, `npm run build && npm run check`.

## Mídia

`npm run media` (`tools/optimize-media.ts`) transforma cada foto em AVIF + WebP nas larguras 400, 800, 1200 e 1600 px (nunca maiores que o original). Também grava a cor dominante de cada imagem, usada como fundo enquanto ela carrega, e gera a imagem de compartilhamento (1200×630) de cada máquina. Ele só processa o que ainda não existe; para refazer tudo, use `npm run media -- --force`.

Os originais ficam em `.cache/` (fora do git, por tamanho). O resultado em `public/media/` é versionado, então o build funciona em qualquer máquina sem os originais.

**Ampliação com IA:** duas imagens do site foram refeitas com IA (Codex), sempre conferidas contra a original:

- **Fachada do galpão:** a única versão existente tinha 558×440 e ficava esticada na tela. A plaquinha com o logo na parede foi mantida da foto real.
- **Fundo do topo da home:** o primeiro quadro do vídeo do galpão, que saía mole por ser de celular. A versão nítida mantém a mesma cena e o mesmo enquadramento, mas um adesivo pequeno da fresadora verde virou um mostrador. Os arquivos ficam em `.cache/video/galpao-fundo-wide.png` (1920×1080) e `galpao-fundo-tall.png` (720×1280, mesmo recorte central do vídeo de celular). Quando existem, o `npm run media` usa esses arquivos no lugar dos pôsteres do vídeo, inclusive na imagem de compartilhamento.

Fotos de máquinas **não** são ampliadas com IA: nos testes, o gerador alterou desgaste, letreiros e enquadramento, e isso falsearia o estado do equipamento à venda. Para foto de máquina com pouca resolução, o caminho é fotografar de novo.

O vídeo do galpão na home é gerado por `npm run media:video` (`tools/encode-hero-video.ts`) a partir do original em `.cache/video/hero.mp4`. O script recorta 20 s, tira o áudio, estabiliza a imagem (foi gravada com o celular na mão), passa para 30 fps e aplica uma leve redução de ruído e nitidez. Depois gera WebM (VP9) e MP4 (H.264) em três versões: 1920 px para telas grandes, 1280 px para as demais e 720×1280 (retrato) para celular. Também grava os pôsteres, que o `npm run media` converte em seguida. O vídeo só carrega depois que a página termina de abrir, e não carrega com economia de dados ou com redução de movimento ativas. A versão de 1920 px também não carrega em conexão 3G.

## SEO, GEO e AEO

- URLs de máquinas e categorias iguais às do WordPress. As antigas (tags, portfólio, carrinho, sitemaps do Yoast) têm redirecionamento 301 em `_redirects`.
- JSON-LD em todas as páginas: `LocalBusiness`, `WebSite` com busca, `BreadcrumbList`, `Product` (estado usado, ficha técnica como `additionalProperty`, sem preço), `ItemList`, `FAQPage`, `BlogPosting` e `Service`.
- `sitemap.xml` com imagens, `robots.txt` liberando buscadores e assistentes de IA para busca (Content-Signal `search=yes, ai-input=yes, ai-train=no`).
- `llms.txt` (resumo) e `llms-full.txt` (catálogo completo com fichas técnicas) para assistentes de IA.
- Perguntas frequentes visíveis na página e marcadas em JSON-LD, respostas diretas no início dos textos.

## Desempenho

- CSS (cerca de 11 KB comprimido) e JS (cerca de 6 KB comprimido) com hash no nome e cache de 1 ano.
- Fontes próprias em WOFF2, pré-carregadas, com fontes de fallback ajustadas para não deslocar o texto.
- Imagem principal de cada página pré-carregada. As demais carregam sob demanda.
- Speculation Rules: o navegador pré-renderiza a página quando o cursor para sobre um link.
- Transições entre páginas (View Transitions): a foto do card "voa" até a galeria da máquina.

## Privacidade (LGPD)

O GTM carrega já na primeira visita (Google Consent Mode v2 começa liberado). O aviso de cookies tem "Entendi" e um "Não quero" discreto: quem recusa para o rastreamento na hora, tem os cookies de medição apagados e não é mais rastreado nas visitas seguintes (`src/ts/consent.ts`). Os formulários montam a mensagem e abrem o WhatsApp e, ao mesmo tempo, enviam o lead (`POST /api/lead`, Worker em `src/worker/index.ts`) ao webhook do n8n, que grava na planilha da THR. A URL fica no secret `LEAD_WEBHOOK_URL` (`npx wrangler secret put LEAD_WEBHOOK_URL`). UTMs e gclid/fbclid são guardados no `localStorage` (`src/ts/attribution.ts`) e seguem junto. O campo oculto `website` é a armadilha de robôs.

## Rastreamento (GTM, GA4, Google Ads)

O site não tem tag nenhuma no código: tudo passa pelo GTM `GTM-TLSDMG4V`, no padrão P12 de container (`gtm-geral-v1`). Isso inclui o Meta Pixel (`1071829770566851`), que até 14/12/2026 vinha direto do `consent.ts`. Não volte a pôr o pixel no código, senão os eventos da Meta contam em dobro.

O site só empurra eventos para o `dataLayer` (`track()` em `src/ts/consent.ts`, nada é enviado para quem clicou em "Não quero"):

| Evento | Quando | Parâmetros |
| --- | --- | --- |
| `whatsapp_form` | formulário de venda ou de contato enviado (abre o WhatsApp e grava o lead) | `form` (`sell` ou `contact`), `lead_phone` (E.164, para as conversões otimizadas), `lead_intent`, `cta_origin` (`formulario`), `page_type` |
| `whatsapp_click` | clique em qualquer link com `data-track="whatsapp"` (um evento por clique) | `link_url` (sem a mensagem), `page`, `page_type`, `cta_action`, `cta_origin`, `cta_position`, `lead_intent`, `item_id`, `item_name`, `item_category` |
| `busca_sem_resultado` | busca do cabeçalho ou filtro do catálogo sem nenhum anúncio (1 s depois de parar de digitar, uma vez por termo e página; erro de carregamento não conta) | `search_term` (minúsculo, até 60 caracteres, sem e-mail nem telefone), `search_origin` (`busca` ou `catalogo`), `filter_category`, `page`, `page_type` |
| `phone_click` | clique em link `tel:` | `link_url`, `page` |

`cta_action` diz qual botão foi: `whatsapp_solicitar_portfolio`, `whatsapp_consultar_disponibilidade`, `whatsapp_buscar_maquina`, `whatsapp_vender_maquina`, `whatsapp_produto`, `whatsapp_equipamentos_semelhantes` ou `whatsapp_contato` (os demais). `lead_intent`: `compra`, `venda` ou `contato`. `page_type`: `home`, `catalogo`, `categoria`, `produto`, `venda`, `contato`, `sobre`, `blog`, `post`, `erro_404` ou `outra`. Parâmetro sem valor vai como `undefined`, para o GTM não reaproveitar o do evento anterior. A mensagem do WhatsApp nunca vai para o Analytics.

Todo link novo de WhatsApp precisa de `data-track="whatsapp"` (o `waButton` já põe) e, se for um botão novo, `data-cta`, `data-cta-origin` e `data-cta-position` (`trackAttrs` em `build/lib/components.ts`).

**Pendente no GTM** (o site já envia; nada disso foi mexido no container):

1. Criar variáveis de camada de dados para `page_type`, `cta_action`, `cta_origin`, `cta_position`, `lead_intent`, `item_id`, `item_name`, `item_category`, `search_term`, `search_origin` e `filter_category`.
2. Na tag GA4 de `whatsapp_click`, mandar esses parâmetros. Opcional: uma tag GA4 de evento com o nome `{{cta_action}}`, para ver cada botão como evento próprio no GA4.
3. Criar acionador e tag GA4 para `busca_sem_resultado`, com `search_term`, `search_origin`, `filter_category` e `page_type`. Registrar as dimensões personalizadas no GA4.
4. Não marcar os eventos novos como conversão principal: a conversão de WhatsApp do Google Ads continua sendo o `whatsapp_click`, como antes.
5. O `link_url` do `whatsapp_click` não leva mais o `?text=...`. Se algum acionador filtrava pela mensagem, ajuste para `cta_action`.

No GTM, pasta "P12 \| Google Ads + GA4":

- GA4 `G-5CNLMXN11R` (propriedade 454601867): a tag do Google vai com `send_page_view=false`, e o `page_view` sai da tag `01 | [GA4] - page_view`. Também `generate_lead` (evento principal), `whatsapp_click` e `phone_click`, todos com `event_id` (variável `00 - Unique Event ID`).
- Google Ads, conta 646-484-7505, tag `AW-16673782655`: uma conversão por evento acima (formulário com conversões otimizadas pelo telefone), `01 | GADS USER PROVIDED` no formulário, `00 | [GADS] TAG REMARKETING` e `00 | TAG VINCULADOR` em todas as páginas.
- Meta Pixel `1071829770566851` (template "Facebook Pixel by Stape"): `PageView` em todas as páginas, `Lead` no formulário (com o telefone) e `Contact` no formulário e no clique de WhatsApp, como o site fazia antes.
- As tags antigas da agência anterior ficam pausadas: `WD - Whatsapp - Flutuante` (usava o mesmo rótulo da conversão de WhatsApp) e `WD -Gtag` (vinculador repetido).

## Blog do Rankeando

O blog recebe posts do [Rankeando](https://rankeando.com.br) (contrato v3: publicar, remover, categorias, listar, ler, substituir e restaurar). O site continua estático; o Worker (`src/worker/`) só entra nas rotas do blog e responde ao webhook.

- Webhook: `POST /api/p12/webhook`. A assinatura (HMAC-SHA256, janela de 300 s) é conferida antes de qualquer outra coisa. Sem secret configurado responde 503 "não configurado".
- Posts em `/blog/<slug>/`, categorias em `/blog/categoria/<slug>/`, lista em `/blog/`, mais `sitemap.xml` e `feed.xml` mesclados com o D1.
- Banco D1 `thrmaquinas-blog` (binding `DB`, migrations em `migrations/`). Nunca edita o post original: uma troca do Rankeando (`post.substituir`) fica numa tabela à parte e vale em todas as páginas.

### Como o post antigo entra na lista

O único post que veio do WordPress (`/guia-completo-para-a-compra-de-maquinas-usadas-o-que-voce-precisa-saber/`) continua na URL de sempre e é HTML estático. O build também grava um "kit" em `dist/p12-kit/` (`modelo/` com a página do site, `posts.json` com o índice dos posts estáticos, `dados/<slug>.json` com o corpo, o SEO e o FAQ, `config.json` com a seção "Máquinas disponíveis agora"). O Worker lê o kit pelo binding `ASSETS` e, em `/blog/`, junta os cartões do D1 com os do `posts.json`, do mais novo ao mais velho (empate pelo slug), 12 por página (`?page=N`). Sem posts no D1 e sem trocas, `/blog/` é a página estática do build; se o D1 ou o modelo falharem, `/blog/`, o sitemap, o feed e o post antigo caem nos arquivos estáticos. As rotas do Worker ficam em `run_worker_first` no `wrangler.jsonc` (o `npm run check` confere que todo post estático está nessa lista e que nenhuma regra do `_redirects` mira uma rota do Worker).

### Preparar e publicar (uma vez)

```bash
npx wrangler d1 create thrmaquinas-blog
# copie o database_id mostrado e troque o 00000000-... em wrangler.jsonc
npx wrangler d1 migrations apply thrmaquinas-blog --remote
npx wrangler secret put RANKEANDO_WEBHOOK_SECRET   # a mesma chave que vai no Rankeando
npm run deploy
```

No Rankeando: Integrações › Site, endereço `https://thrmaquinas.com.br/api/p12/webhook`, cole a mesma chave e clique em Verificar agora. (O endereço `workers.dev` foi desligado quando o domínio passou para este site.)

### Testes e teste local

```bash
npm test                                   # vitest: vetores de assinatura, eventos, rotas e fallbacks
cp .dev.vars.example .dev.vars             # chave de teste, nunca commitada
npx wrangler d1 migrations apply thrmaquinas-blog --local
npm run build && npx wrangler dev
```

## Deploy

```bash
npx wrangler login    # uma vez, abre o navegador
npm run deploy
```

O Worker `thrmaquinas` publica direto em **<https://thrmaquinas.com.br>** (rota `thrmaquinas.com.br/*` em `routes` no `wrangler.jsonc`). Não há cópia em `workers.dev`. Para testar uma versão antes de publicar, use `npx wrangler versions upload`, que devolve uma URL de prévia.

Para usar um token em vez do login, defina `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no ambiente.

### www

`www.thrmaquinas.com.br` é atendido por um Worker à parte, `thrmaquinas-www` (pasta `redirect-www/`), que só responde 301 para `https://thrmaquinas.com.br`, mantendo o caminho. Ele quase nunca muda; se precisar: `npm run deploy:www`.

### Domínio: o que mudou na virada (10/12/2026)

- O domínio passou a ser atendido por **rotas de Worker** (`thrmaquinas.com.br/*` → `thrmaquinas`, `www.thrmaquinas.com.br/*` → `thrmaquinas-www`). O DNS não mudou: os registros de `@` e `www` continuam com proxy (nuvem laranja) e apontando para a Hostinger, mas as rotas desviam todo o tráfego para os Workers. **Não desligue o proxy desses registros**, senão o tráfego volta direto para a hospedagem.
- O e-mail não foi tocado: `mail.thrmaquinas.com.br`, MX e TXT continuam como estavam.
- O WordPress antigo continua instalado na hospedagem, só não recebe mais o domínio. **Para voltar a ele:** em Workers & Pages, remova as rotas de `thrmaquinas` e de `thrmaquinas-www` (Settings → Domains & Routes). O domínio volta na hora para o WordPress.

---

Desenvolvido por [P12 Digital](https://p12digital.com.br/).
