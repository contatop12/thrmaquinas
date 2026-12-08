/**
 * Ambiente local: `wrangler dev` (mesmo runtime da produção, com _redirects, _headers e
 * página 404 funcionando).
 *
 *   npm run dev            → http://127.0.0.1:8788
 *   npm run dev -- 3000    → outra porta
 *
 * O wrangler roda `npm run build` ao iniciar e de novo a cada mudança em src/, build/ ou
 * content/ (ver "build.watch_dir" no wrangler.jsonc), recarregando o servidor só depois que o
 * build termina. THR_DEV=1 faz o build sobrescrever dist/ em vez de apagá-lo antes, para o
 * servidor nunca ver a pasta vazia. Basta atualizar a página no navegador.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = process.argv[2] ?? '8788';

const wrangler = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--ip', '127.0.0.1'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, THR_DEV: '1' },
});
wrangler.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => wrangler.kill(sig));
