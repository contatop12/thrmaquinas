/**
 * Worker da THR Máquinas. Só entra nos caminhos de "assets.run_worker_first" (wrangler.jsonc); o resto do site sai direto dos arquivos estáticos.
 *
 *   POST /api/lead           valida, limpa e repassa o lead ao webhook do n8n (secret LEAD_WEBHOOK_URL), que grava na planilha
 *   POST /api/p12/webhook    recebimento dos posts do Rankeando, contrato v3 (src/worker/p12/webhook.ts)
 *   /blog, /sitemap.xml, /feed.xml, /p12-kit/*, post antigo   o blog (src/worker/p12/site.ts); o resto sai como o build fez
 *
 * Segredo do Rankeando (NÃO vai para o git): npx wrangler secret put RANKEANDO_WEBHOOK_SECRET
 * Local: copie .dev.vars.example para .dev.vars. Tipos de Env: src/worker/worker-configuration.d.ts (npm run cf:types) e env.d.ts (segredos).
 */
import { telefoneBrasileiro, temLink } from './antispam';
import { limparCaches } from './p12/cache';
import { segredoDoRankeando } from './p12/assinatura';
import { categoriasDoSite, fonteDoEnv, servirSite, slugDoSite } from './p12/site';
import { D1Store } from './p12/store';
import { handleP12Webhook, P12_WEBHOOK_PATH } from './p12/webhook';

type Ctx = ExecutionContext;

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'gbraid', 'wbraid'];
const CAMPOS = ['Formulário', 'Assunto', 'Empresa', 'Tipo de máquina', 'Marca e modelo', 'Ano', 'Cidade', 'Situação', 'Mensagem'];
const FORMS: Record<string, string> = { venda: 'Venda de máquina', contato: 'Contato' };
const MAX_BODY = 10 * 1024;

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function handleLead(req: Request, env: Env, ctx: Ctx): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405, { allow: 'POST' });
  const origin = req.headers.get('origin');
  if (origin !== null) {
    let host = '';
    try { host = new URL(origin).host; } catch { /* "null" ou inválido */ }
    if (host !== new URL(req.url).host) return json({ ok: false, error: 'forbidden' }, 403);
  }
  if (!(req.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) return json({ ok: false, error: 'json_only' }, 415);
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY) return json({ ok: false, error: 'too_large' }, 413);
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) return json({ ok: false, error: 'too_large' }, 413);
  let b: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
    b = parsed as Record<string, unknown>;
  } catch { return json({ ok: false, error: 'invalid_json' }, 400); }

  if (str(b.website, 200)) return json({ ok: true }); // armadilha de robô: descarta em silêncio

  const nome = str(b.nome, 200);
  const telefone = str(b.telefone, 40);
  if (nome.length < 2 || !telefoneBrasileiro(telefone)) return json({ ok: false, error: 'invalid_fields' }, 422);

  const formulario = FORMS[str(b.formulario, 20)] ? str(b.formulario, 20) : 'contato';
  const inCampos = b.campos && typeof b.campos === 'object' ? (b.campos as Record<string, unknown>) : {};
  const campos: Record<string, string> = {};
  for (const k of CAMPOS) { const v = str(inCampos[k], 2000); if (v) campos[k] = v; }
  campos['Formulário'] = FORMS[formulario];

  // Link no que o visitante digita (nome e campos de texto) é spam; descarta em silêncio, como as outras armadilhas.
  // Não vale para página, landing, referrer e utm, que têm URL legítima.
  const digitado = [nome, ...CAMPOS.filter((k) => k !== 'Formulário').map((k) => campos[k] ?? '')].join(' | ');
  if (temLink(digitado)) {
    console.warn('lead descartado: link no texto (formulario=%s)', formulario);
    return json({ ok: true });
  }

  const inUtm = b.utm && typeof b.utm === 'object' ? (b.utm as Record<string, unknown>) : {};
  const utm: Record<string, string> = {};
  for (const k of UTM_KEYS) { const v = str(inUtm[k], 200); if (v) utm[k] = v; }

  const payload = JSON.stringify({
    site: 'thrmaquinas', formulario, nome, telefone, email: '', campos,
    pagina: str(b.pagina, 300), landing: str(b.landing, 300), referrer: str(b.referrer, 300), utm,
    recebido_em: new Date().toISOString(),
  });

  if (!env.LEAD_WEBHOOK_URL) {
    console.log('LEAD_WEBHOOK_URL ausente: lead não encaminhado (formulario=%s)', formulario);
    return json({ ok: true });
  }
  ctx.waitUntil(
    fetch(env.LEAD_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload })
      .then((r) => { if (!r.ok) console.error('webhook respondeu', r.status); })
      .catch((e) => console.error('webhook falhou', e instanceof Error ? e.message : 'erro')),
  );
  return json({ ok: true });
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;
    if (pathname === '/api/lead') return handleLead(req, env, ctx);
    // Recebimento dos posts do Rankeando (contrato v3): a assinatura é a autenticação e é conferida antes de qualquer outra coisa.
    if (pathname === P12_WEBHOOK_PATH || pathname === `${P12_WEBHOOK_PATH}/`) {
      const site = fonteDoEnv(env, url.origin);
      return handleP12Webhook(req, {
        segredo: segredoDoRankeando({ RANKEANDO_WEBHOOK_SECRET: env.RANKEANDO_WEBHOOK_SECRET, P12_WEBHOOK_SECRET: env.P12_WEBHOOK_SECRET }),
        store: new D1Store(env.DB),
        site,
        slugDoSite: slugDoSite(site),
        categoriasDoSite: categoriasDoSite(site),
        agora: Math.floor(Date.now() / 1000),
        aoMudarTrocas: () => ctx.waitUntil(limparCaches()),
      });
    }
    if (pathname.startsWith('/api/')) return json({ ok: false, error: 'not_found' }, 404);
    // Blog, sitemap, feed, post antigo do site e o resto (que sai como o build fez, inclusive o que só passou aqui para conferir)
    return servirSite(req, env);
  },
} satisfies ExportedHandler<Env>;
