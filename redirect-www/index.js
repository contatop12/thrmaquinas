/**
 * www.thrmaquinas.com.br → https://thrmaquinas.com.br (301), mantendo caminho e parâmetros.
 *
 * Worker à parte porque o site principal serve os arquivos estáticos direto dos assets, sem passar
 * por código, e por isso não consegue redirecionar pelo nome do host.
 * Deploy: npm run deploy:www
 */
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.hostname = 'thrmaquinas.com.br';
    url.port = '';
    return Response.redirect(url.toString(), 301);
  },
};
