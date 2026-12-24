import { DatabaseSync } from 'node:sqlite';
import { addDays, ymd } from './util';

export const r2 = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, '0');

/** Dia de cobrança no mês, ajustado para meses mais curtos (dia 31 → 30, 28...). */
export const diaNoMes = (ano: number, mes: number, dia: number) => `${ano}-${pad(mes)}-${pad(Math.min(dia, new Date(ano, mes, 0).getDate()))}`;
const data = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/** Taxa e prazo do Navalha Pay (cartão recorrente cai em D+30, boleto/pix em D+1). */
export const PRAZO_CREDITO = 30;
export const PRAZO_PIX = 1;
export const TAXA_SAQUE = 3.49;

export function assinaturasCobradas(db: DatabaseSync, tipo?: string) {
  const w = ["a.status <> 'erro_pre_aprovacao'"];
  const p: any[] = [];
  if (tipo === 'recorrente' || tipo === 'boleto_pix') { w.push('a.tipo = ?'); p.push(tipo); }
  return db.prepare(
    `SELECT a.*, c.nome cliente, c.telefone, p.nome plano, p.cor plano_cor FROM assinaturas a
     JOIN clientes c ON c.id = a.cliente_id JOIN planos p ON p.id = a.plano_id WHERE ${w.join(' AND ')} ORDER BY c.nome`).all(...p) as any[];
}

/** A cobrança deste mês existiu? (depois do início, antes do cancelamento) */
export function cobrou(a: any, transacao: string) {
  if (transacao < a.data_inicio) return false;
  if (a.status === 'cancelada' && (!a.cancelada_em || transacao >= String(a.cancelada_em).slice(0, 10))) return false;
  return true;
}

export type Liquidacao = {
  id: string; assinatura_id: number; plano: string; cliente: string; valor_bruto: number; descontos: number; valor_liquido: number;
  tipo_operacao: string; data_transacao: string; data_liquidacao: string; previsto: boolean;
};

/**
 * Liquidações das assinaturas com data de liquidação entre `de` e `ate` (inclusive).
 * Cobranças futuras de assinaturas ativas entram como previsão (previsto = true).
 */
export function liquidacoes(db: DatabaseSync, de: string, ate: string, tipo?: string): Liquidacao[] {
  const taxa = (chave: string) => (db.prepare("SELECT taxa_pct FROM formas_pagamento WHERE uso = 'comanda' AND chave = ? ORDER BY ativo DESC LIMIT 1").get(chave) as any)?.taxa_pct ?? 0;
  const taxaCredito = taxa('credito');
  const taxaPix = taxa('pix');
  const hoje = ymd(new Date());
  const limiteInadimplente = ymd(addDays(new Date(), -30));
  const fim = data(ate);
  const itens: Liquidacao[] = [];
  for (const a of assinaturasCobradas(db, tipo)) {
    const credito = a.tipo === 'recorrente';
    // Primeiro mês que pode liquidar dentro do período
    const desde = [ymd(addDays(data(de), -(PRAZO_CREDITO + 1))), a.data_inicio].sort()[1];
    let ref = new Date(data(desde).getFullYear(), data(desde).getMonth(), 1);
    while (ref <= fim) {
      const transacao = diaNoMes(ref.getFullYear(), ref.getMonth() + 1, a.dia_cobranca);
      ref = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
      if (!cobrou(a, transacao)) continue;
      // Inadimplente: as cobranças do último mês não foram pagas
      if (a.status === 'inadimplente' && transacao >= limiteInadimplente) continue;
      const liquidacao = ymd(addDays(data(transacao), credito ? PRAZO_CREDITO : PRAZO_PIX));
      if (liquidacao < de || liquidacao > ate) continue;
      const bruto = a.valor_proxima_fatura ?? a.valor;
      const desconto = r2((bruto * (credito ? taxaCredito : taxaPix)) / 100);
      itens.push({
        id: `NV-${a.id}-${transacao.replace(/-/g, '')}`, assinatura_id: a.id, plano: a.plano, cliente: a.cliente, valor_bruto: bruto,
        descontos: desconto, valor_liquido: r2(bruto - desconto), tipo_operacao: credito ? 'Crédito' : 'Boleto / Pix',
        data_transacao: transacao, data_liquidacao: liquidacao, previsto: liquidacao > hoje,
      });
    }
  }
  return itens.sort((x, y) => x.data_liquidacao.localeCompare(y.data_liquidacao) || x.cliente.localeCompare(y.cliente));
}

export const soma = (l: { valor_liquido: number }[]) => r2(l.reduce((s, i) => s + i.valor_liquido, 0));

/** Saldos da conta Navalha Pay: disponível (liquidado − saques), em processamento (a liquidar). */
export function saldos(db: DatabaseSync) {
  const hoje = ymd(new Date());
  const liquidado = soma(liquidacoes(db, '2000-01-01', hoje));
  const sacado = (db.prepare("SELECT COALESCE(SUM(valor), 0) v FROM saques WHERE status <> 'estornado'").get() as any).v as number;
  // Já cobrado, ainda não liquidado
  const processamento = soma(liquidacoes(db, ymd(addDays(new Date(), 1)), ymd(addDays(new Date(), PRAZO_CREDITO + 1))).filter((i) => i.data_transacao <= hoje));
  return { disponivel: r2(liquidado - sacado), processamento, reservado: 0, bloqueado: 0 };
}
