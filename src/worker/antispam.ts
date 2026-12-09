/**
 * Travas anti-spam do formulário de contato. Funções puras: o Worker (src/worker/index.ts) e o
 * formulário no navegador (src/ts/main.ts) usam as mesmas regras.
 *
 * Motivo: em 08/12/2026 um robô dos EUA, na Ventura Vet, num navegador de verdade (passou pelo campo invisível
 * e pelo tempo mínimo), mandou "(10) 00000-0000" e um link de "catálogo para viajantes".
 */

/** DDDs em uso no Brasil (plano de numeração da Anatel). */
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

/**
 * Telefone brasileiro plausível em E.164 (+55…), ou '' se não for: DDD existente, celular
 * (11 dígitos) começando com 9, fixo (10 dígitos) começando com 2 a 9, e número que não seja
 * um dígito só repetido (00000-0000, 99999-9999, 90000-0000). Aceita máscara e o 55 na frente.
 */
export function telefoneBrasileiro(valor: string): string {
  let d = valor.replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return '';
  if (!DDDS.has(Number(d.slice(0, 2)))) return '';
  const numero = d.slice(2);
  if (numero.length === 9 ? numero[0] !== '9' : !/^[2-9]/.test(numero)) return '';
  if (/^9?(\d)\1+$/.test(numero)) return '';
  return `+55${d}`;
}

/**
 * Verdadeiro quando o texto tem link: http(s)://, www. ou domínio solto em minúsculas
 * (touristinvited.info). E-mails são tirados antes, e o domínio solto só conta com o final em
 * minúsculas, para "vomitando.Com isso" (sem espaço depois do ponto) não virar link.
 */
export function temLink(texto: string): boolean {
  const semEmail = texto.replace(/[^\s@]+@[^\s@]+/g, ' ');
  if (/https?:\/\/|\bwww\./i.test(semEmail)) return true;
  return /\b[a-z0-9-]{3,}\.(?:com|net|org|info|biz|xyz|online|site|store|shop|top|io|ru|cn|link|click)\b/.test(semEmail);
}
