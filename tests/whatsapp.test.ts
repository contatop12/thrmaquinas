// Mensagens de WhatsApp e limpeza do termo pesquisado (src/ts/whatsapp.ts): usadas no build e no navegador.
import { describe, expect, it } from 'vitest';
import { WA_MSG, searchedMessage, similarMessage, cleanTerm, analyticsTerm, intentOf } from '../src/ts/whatsapp';

describe('mensagens', () => {
  it('são as do briefing', () => {
    expect(WA_MSG.portfolio).toBe('Olá! Gostaria de receber o portfólio atualizado de máquinas para usinagem e metalurgia disponíveis na THR.');
    expect(WA_MSG.specific).toBe('Olá! Estou procurando uma máquina para usinagem ou metalurgia e gostaria de consultar a disponibilidade com vocês.');
    expect(WA_MSG.notFound).toBe('Olá! Não encontrei o equipamento que procuro no site e gostaria de consultar a disponibilidade com vocês.');
    expect(searchedMessage('Torno CNC Romi')).toBe('Olá! Pesquisei por Torno CNC Romi no site da THR e gostaria de saber se vocês possuem esse equipamento disponível.');
    expect(similarMessage('Torno CNC Okuma LB 15')).toBe('Olá! Estava visualizando o equipamento Torno CNC Okuma LB 15 no site da THR e gostaria de conhecer outras opções semelhantes.');
  });
});

describe('cleanTerm', () => {
  it('tira marcação, controle e espaços extras', () => {
    expect(cleanTerm('  <b>Torno</b>\n\tCNC  ')).toBe('b Torno /b CNC');
    expect(cleanTerm('<script>alert(1)</script>')).not.toMatch(/[<>]/);
    expect(cleanTerm('Romi\u0000GL\u200b240')).toBe('Romi GL 240');
  });
  it('mantém acentos e pontuação comum', () => {
    expect(cleanTerm('Retífica plana 1.000 mm, 2009')).toBe('Retífica plana 1.000 mm, 2009');
  });
  it('corta na palavra', () => {
    const t = cleanTerm('torno '.repeat(40), 30);
    expect(t.length).toBeLessThanOrEqual(30);
    expect(t.endsWith('torno')).toBe(true);
  });
  it('vazio quando não sobra nada', () => {
    expect(cleanTerm('  <>  ')).toBe('');
  });
});

describe('analyticsTerm', () => {
  it('não envia e-mail nem telefone', () => {
    expect(analyticsTerm('torno joao@empresa.com.br')).toBe('torno');
    expect(analyticsTerm('prensa (11) 97544-2801')).toBe('prensa');
    expect(analyticsTerm('CNPJ 12.345.678/0001-90 retifica')).toBe('cnpj retifica');
  });
  it('mantém ano e modelo', () => {
    expect(analyticsTerm('Mazak 2009 VTC-200')).toBe('mazak 2009 vtc-200');
  });
});

describe('intentOf', () => {
  it('separa compra, venda e contato', () => {
    expect(intentOf('whatsapp_vender_maquina')).toBe('venda');
    expect(intentOf('whatsapp_produto')).toBe('compra');
    expect(intentOf('whatsapp_solicitar_portfolio')).toBe('compra');
    expect(intentOf('whatsapp_contato')).toBe('contato');
  });
});
