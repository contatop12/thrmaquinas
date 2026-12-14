/**
 * Textos das mensagens de WhatsApp e intenções de clique: fonte única para o build (páginas) e para o
 * navegador (busca e filtros sem resultado). Sem DOM: também roda no Node e nos testes.
 */

/** Mensagens pré-preenchidas, iguais em todo o site. */
export const WA_MSG = {
  portfolio: 'Olá! Gostaria de receber o portfólio atualizado de máquinas para usinagem e metalurgia disponíveis na THR.',
  specific: 'Olá! Estou procurando uma máquina para usinagem ou metalurgia e gostaria de consultar a disponibilidade com vocês.',
  notFound: 'Olá! Não encontrei o equipamento que procuro no site e gostaria de consultar a disponibilidade com vocês.',
  sell: 'Olá! Quero vender um equipamento para usinagem ou metalurgia. Posso enviar fotos e os dados para avaliação?',
} as const;

/** "Pesquisei por Torno CNC Romi…": o termo já deve vir limpo (cleanTerm). */
export const searchedMessage = (term: string) =>
  `Olá! Pesquisei por ${term} no site da THR e gostaria de saber se vocês possuem esse equipamento disponível.`;

/** Página da máquina: "Procura outro modelo?" */
export const similarMessage = (name: string) =>
  `Olá! Estava visualizando o equipamento ${name} no site da THR e gostaria de conhecer outras opções semelhantes.`;

/**
 * Termo digitado pelo visitante, pronto para entrar na mensagem: sem caracteres de controle nem de
 * marcação, espaços normais e no máximo `max` caracteres (corta na palavra). Vazio se não sobrar nada.
 */
export function cleanTerm(input: string, max = 80): string {
  const t = input
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[<>{}[\]\\`|^*_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > max / 2 ? cut.slice(0, space) : cut).trim();
}

/**
 * Termo para o Analytics: o mesmo de cleanTerm, mais curto e sem nada que pareça dado pessoal
 * (e-mail, telefone, CPF/CNPJ: sequências de 6 ou mais dígitos).
 */
export function analyticsTerm(input: string): string {
  const t = input
    .replace(/\S+@\S+/g, ' ')
    .replace(/[+(]?(?:\d[\s.\-/()]*){6,}/g, ' ');
  return cleanTerm(t, 60).toLowerCase();
}

/**
 * Ações de WhatsApp que o GA4 separa (parâmetro `cta_action` do evento `whatsapp_click`).
 * `whatsapp_contato` é o clique genérico (botão flutuante, cabeçalho, rodapé…).
 */
export type WaAction =
  | 'whatsapp_solicitar_portfolio'
  | 'whatsapp_consultar_disponibilidade'
  | 'whatsapp_buscar_maquina'
  | 'whatsapp_vender_maquina'
  | 'whatsapp_produto'
  | 'whatsapp_equipamentos_semelhantes'
  | 'whatsapp_contato';

/** Intenção comercial de cada ação. */
export const intentOf = (a: string): 'compra' | 'venda' | 'contato' =>
  a === 'whatsapp_vender_maquina' ? 'venda' : a === 'whatsapp_contato' || !a ? 'contato' : 'compra';
