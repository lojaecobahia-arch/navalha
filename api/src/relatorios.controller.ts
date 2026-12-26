import { BadRequestException, Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { Db } from './db';
import { calcularPote, fichasDe, mapaFichas } from './pote';
import { addDays, isYmd, ymd } from './util';

/** Formato único de resposta: blocos de tabela. f = formato da coluna no painel. */
type Col = { k: string; t: string; f?: 'brl' | 'data' | 'dh' | 'pct' | 'int' | 'lista' };
type Bloco = { titulo?: string; colunas: Col[]; linhas: any[]; rodape?: string };
export type Resultado = { blocos: Bloco[]; resumo?: string };

const r2 = (n: number) => Math.round(n * 100) / 100;
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const FORMAS: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', cartao_cadastrado: 'Cartão cadastrado', navalha_pay: 'Navalha Pay',
  cortesia: 'Cortesia', convenio: 'Convênio', vale_presente: 'Vale presente', outros: 'Outros',
};
const forma = (k?: string) => (k ? FORMAS[k] || k : '—');
const STATUS_AG: Record<string, string> = { agendado: 'Agendado', chegou: 'Agendado', finalizado: 'Finalizado', faltou: 'Faltou', cancelado: 'Cancelado' };
const STATUS_ASS: Record<string, string> = { ativa: 'Em dia', inadimplente: 'Inadimplente', cancelada: 'Cancelada' };
const ORIGEM: Record<string, string> = { app: 'App', recepcao: 'Recepção' };

/** Lista de ids vinda da query (?servicos=1,2). */
const ids = (v?: string) => String(v || '').split(',').map(Number).filter((n) => n > 0);
const num = (v?: string) => (v && Number(v) > 0 ? Number(v) : null);

export function periodo(q: any, maxDias = 366) {
  const { de, ate } = q;
  if (!isYmd(de) || !isYmd(ate)) throw new BadRequestException('Informe a data inicial e a data final.');
  if (de > ate) throw new BadRequestException('A data inicial deve ser antes da data final.');
  const dias = (new Date(ate + 'T12:00').getTime() - new Date(de + 'T12:00').getTime()) / 86400000;
  if (dias > maxDias) throw new BadRequestException(`O período de busca é limitado a ${maxDias} dias.`);
  return { de, ate };
}

@Controller('relatorios')
export class RelatoriosController {
  constructor(private db: Db) {}

  /** Listas para os filtros de todos os relatórios. */
  @Get('opcoes')
  opcoes() {
    return {
      filiais: this.db.all('SELECT id, nome FROM filiais ORDER BY nome'),
      profissionais: this.db.all('SELECT id, nome, filial_id, ativo FROM profissionais ORDER BY nome'),
      planos: this.db.all('SELECT id, nome, valor FROM planos ORDER BY ordem, nome'),
      clientes: this.db.all('SELECT id, nome FROM clientes ORDER BY nome'),
      servicos: this.db.all('SELECT id, nome, preco FROM servicos ORDER BY nome'),
      produtos: this.db.all('SELECT id, nome, categoria FROM produtos WHERE filial_id = 1 ORDER BY nome'),
      categorias: this.db.all(`SELECT DISTINCT categoria nome FROM servicos WHERE categoria IS NOT NULL
                               UNION SELECT DISTINCT categoria FROM produtos WHERE categoria IS NOT NULL ORDER BY 1`).map((c: any) => c.nome),
      como_conheceu: this.db.all('SELECT DISTINCT como_conheceu nome FROM clientes WHERE como_conheceu IS NOT NULL ORDER BY 1').map((c: any) => c.nome),
    };
  }

  @Get(':slug')
  gerar(@Param('slug') slug: string, @Query() q: any): Resultado {
    const fn = (this as any)['r_' + slug.replace(/-/g, '_')];
    if (typeof fn !== 'function') throw new NotFoundException('Relatório não encontrado.');
    return fn.call(this, q);
  }

  // ───────────── Assinaturas ─────────────

  r_alteracoes_assinaturas(q: any): Resultado {
    const { de, ate } = periodo(q);
    const linhas = this.db.all<any>(
      `SELECT a.ref_nome cliente, a.ref_extra plano, a.usuario responsavel, a.data, a.campo, a.antigo, a.novo, a.operacao
       FROM auditoria a WHERE a.entidade = 'assinatura' AND a.operacao <> 'Criação' AND substr(a.data, 1, 10) BETWEEN ? AND ? ORDER BY a.data DESC`, de, ate)
      .map((l) => ({ ...l, log: l.campo ? `Campo: ${l.campo} valor antigo: ${l.antigo ?? '—'} valor novo: ${l.novo ?? '—'}` : l.operacao }));
    return { blocos: [{ colunas: [{ k: 'cliente', t: 'Cliente' }, { k: 'plano', t: 'Plano' }, { k: 'responsavel', t: 'Responsável' }, { k: 'data', t: 'Data', f: 'dh' }, { k: 'log', t: 'Log' }], linhas }] };
  }

  r_cancelados(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.plano)) { w += ' AND s.plano_id = ?'; p.push(num(q.plano)); }
    if (q.motivo) { w += ' AND s.motivo_cancelamento = ?'; p.push(q.motivo); }
    const linhas = this.db.all(
      `SELECT pl.nome plano, c.nome cliente, c.telefone, s.data_inicio, s.cancelada_em, COALESCE(s.motivo_cancelamento, 'Não quis informar') motivo,
              COALESCE((SELECT a.usuario FROM auditoria a WHERE a.entidade = 'assinatura' AND a.entidade_id = s.id AND a.operacao <> 'Criação'
                        ORDER BY a.data DESC LIMIT 1), 'Administrador') usuario
       FROM assinaturas s JOIN clientes c ON c.id = s.cliente_id JOIN planos pl ON pl.id = s.plano_id
       WHERE s.status = 'cancelada' AND s.cancelada_em BETWEEN ? AND ?${w} ORDER BY s.cancelada_em DESC`, ...p);
    return { blocos: [{ colunas: [{ k: 'plano', t: 'Plano' }, { k: 'cliente', t: 'Cliente' }, { k: 'telefone', t: 'Telefone' },
      { k: 'data_inicio', t: 'Data de assinatura', f: 'data' }, { k: 'cancelada_em', t: 'Data de cancelamento', f: 'data' }, { k: 'motivo', t: 'Motivo' }, { k: 'usuario', t: 'Usuário' }], linhas }] };
  }

  r_transacoes_assinaturas(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.cliente)) { w += ' AND s.cliente_id = ?'; p.push(num(q.cliente)); }
    if (num(q.plano)) { w += ' AND s.plano_id = ?'; p.push(num(q.plano)); }
    const linhas = this.db.all<any>(
      `SELECT t.id, t.data, c.nome cliente, pl.nome plano, t.forma_pagamento, t.valor
       FROM transacoes t JOIN assinaturas s ON s.id = t.assinatura_id JOIN clientes c ON c.id = s.cliente_id JOIN planos pl ON pl.id = s.plano_id
       WHERE t.tipo = 'assinatura' AND t.data BETWEEN ? AND ?${w} ORDER BY t.data DESC, t.id DESC`, ...p)
      .map((l) => ({ ...l, origem: l.forma_pagamento === 'credito' ? 'Navalha Pay' : 'Manual', forma: forma(l.forma_pagamento), status: 'Pago' }));
    const total = linhas.reduce((s, l) => s + l.valor, 0);
    return { resumo: `${linhas.length} transações · ${brl(total)}`, blocos: [{ colunas: [{ k: 'id', t: 'ID' }, { k: 'cliente', t: 'Cliente' }, { k: 'plano', t: 'Plano' },
      { k: 'data', t: 'Data', f: 'data' }, { k: 'origem', t: 'Origem da cobrança' }, { k: 'forma', t: 'Forma de pagamento' }, { k: 'status', t: 'Status' }, { k: 'valor', t: 'Valor', f: 'brl' }], linhas }] };
  }

  r_quantidade_assinantes(q: any): Resultado {
    if (!q.status) throw new BadRequestException('Informe o status do plano.');
    const p: any[] = [];
    let w = '';
    if (q.status === 'ativo') w += " AND s.status IN ('ativa', 'inadimplente')";
    if (q.status === 'inativo') w += " AND s.status = 'cancelada'";
    if (num(q.cliente)) { w += ' AND s.cliente_id = ?'; p.push(num(q.cliente)); }
    if (num(q.plano)) { w += ' AND s.plano_id = ?'; p.push(num(q.plano)); }
    const linhas = this.db.all<any>(
      `SELECT c.nome cliente, pl.nome plano, s.status, s.data_inicio FROM assinaturas s JOIN clientes c ON c.id = s.cliente_id
       JOIN planos pl ON pl.id = s.plano_id WHERE 1 = 1${w} ORDER BY c.nome`, ...p).map((l) => ({ ...l, status: STATUS_ASS[l.status] || l.status }));
    return { resumo: `Total de assinantes: ${linhas.length}`, blocos: [{ colunas: [{ k: 'cliente', t: 'Cliente' }, { k: 'plano', t: 'Plano' }, { k: 'status', t: 'Status' }, { k: 'data_inicio', t: 'Data de criação', f: 'data' }], linhas }] };
  }

  r_vendas_novas(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.plano)) { w += ' AND s.plano_id = ?'; p.push(num(q.plano)); }
    const linhas = this.db.all<any>(
      `SELECT pl.nome plano, c.nome cliente, s.status, c.telefone, s.data_inicio FROM assinaturas s JOIN clientes c ON c.id = s.cliente_id
       JOIN planos pl ON pl.id = s.plano_id WHERE s.data_inicio BETWEEN ? AND ?${w} ORDER BY s.data_inicio DESC`, ...p)
      .map((l) => ({ ...l, status: STATUS_ASS[l.status] || l.status }));
    return { resumo: `Total: ${linhas.length}`, blocos: [{ colunas: [{ k: 'plano', t: 'Nome do plano' }, { k: 'cliente', t: 'Cliente' }, { k: 'status', t: 'Status' },
      { k: 'telefone', t: 'Telefone' }, { k: 'data_inicio', t: 'Data de assinatura', f: 'data' }], linhas }] };
  }

  r_vendas_origem(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (q.vendedor === 'recepcao') w += ' AND s.vendedor_id IS NULL';
    else if (num(q.vendedor)) { w += ' AND s.vendedor_id = ?'; p.push(num(q.vendedor)); }
    const rows = this.db.all<any>(
      `SELECT COALESCE(pr.nome, 'Recepção') vendedor, c.nome cliente, pl.nome plano, COALESCE(s.valor, pl.valor) valor, s.data_inicio data
       FROM assinaturas s JOIN clientes c ON c.id = s.cliente_id JOIN planos pl ON pl.id = s.plano_id LEFT JOIN profissionais pr ON pr.id = s.vendedor_id
       WHERE s.data_inicio BETWEEN ? AND ?${w} ORDER BY vendedor, s.data_inicio DESC`, ...p);
    const grupos: Record<string, any[]> = {};
    for (const r of rows) (grupos[r.vendedor] ||= []).push(r);
    const cols: Col[] = [{ k: 'cliente', t: 'Cliente' }, { k: 'plano', t: 'Plano' }, { k: 'valor', t: 'Valor', f: 'brl' }, { k: 'data', t: 'Data da compra', f: 'data' }];
    return { resumo: `Total de vendas: ${rows.length}`, blocos: Object.entries(grupos).map(([v, l]) => ({ titulo: v, colunas: cols, linhas: l, rodape: `Total ${l.length}` })) };
  }

  // ───────────── Financeiro ─────────────

  r_estornos(q: any): Resultado {
    const { de, ate } = periodo(q, 60);
    const linhas = this.db.all<any>(
      `SELECT t.id, t.data, f.nome filial, t.descricao, t.forma_pagamento, -t.valor valor FROM transacoes t JOIN filiais f ON f.id = t.filial_id
       WHERE t.valor < 0 AND t.data BETWEEN ? AND ? ORDER BY t.data DESC`, de, ate).map((l) => ({ ...l, forma: forma(l.forma_pagamento) }));
    return { blocos: [{ colunas: [{ k: 'id', t: 'ID' }, { k: 'data', t: 'Data', f: 'data' }, { k: 'filial', t: 'Filial' }, { k: 'descricao', t: 'Descrição' },
      { k: 'forma', t: 'Forma de pagamento' }, { k: 'valor', t: 'Valor estornado', f: 'brl' }], linhas }] };
  }

  r_movimentacoes(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.cliente)) { w += ' AND ? IN (SELECT c.cliente_id UNION SELECT i.cliente_id FROM comanda_itens i WHERE i.comanda_id = c.id)'; p.push(num(q.cliente)); }
    if (num(q.filial)) { w += ' AND t.filial_id = ?'; p.push(num(q.filial)); }
    if (num(q.profissional)) { w += ' AND EXISTS (SELECT 1 FROM comanda_itens i WHERE i.comanda_id = c.id AND i.profissional_id = ?)'; p.push(num(q.profissional)); }
    const comandas = this.db.all<any>(
      `SELECT c.id comanda, f.nome filial, cl.nome cliente, t.forma_pagamento, SUM(t.valor) valor, COALESCE(c.fechada_em, c.data) quando,
              (SELECT GROUP_CONCAT(DISTINCT pr.nome) FROM comanda_itens i JOIN profissionais pr ON pr.id = i.profissional_id WHERE i.comanda_id = c.id) profissional
       FROM transacoes t JOIN comandas c ON c.id = t.comanda_id JOIN filiais f ON f.id = t.filial_id LEFT JOIN clientes cl ON cl.id = c.cliente_id
       WHERE t.tipo = 'avulso' AND t.data BETWEEN ? AND ?${w} GROUP BY c.id, t.forma_pagamento ORDER BY quando DESC`, ...p)
      .map((l) => ({ ...l, tipo: 'Crédito', forma: forma(l.forma_pagamento), valor_comanda: l.valor, valor_caixa: null, nome_op: '—', desc_op: '—' }));
    const caixa = (num(q.cliente) || num(q.profissional)) ? [] : this.db.all<any>(
      `SELECT m.tipo, m.valor, m.motivo, m.criado_em quando, f.nome filial FROM caixa_movimentos m JOIN caixas cx ON cx.id = m.caixa_id
       JOIN filiais f ON f.id = cx.filial_id WHERE substr(m.criado_em, 1, 10) BETWEEN ? AND ?${num(q.filial) ? ' AND cx.filial_id = ?' : ''}`,
      de, ate, ...(num(q.filial) ? [num(q.filial)] : []))
      .map((m) => ({ comanda: '—', filial: m.filial, profissional: '—', cliente: '—', nome_op: m.tipo === 'sangria' ? 'Sangria' : 'Suprimento',
        desc_op: m.motivo || '—', tipo: m.tipo === 'sangria' ? 'Débito' : 'Crédito', forma: 'Dinheiro', valor_comanda: null, valor_caixa: m.valor, quando: m.quando }));
    const linhas = [...comandas, ...caixa].sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
    return { blocos: [{ colunas: [{ k: 'comanda', t: 'ID comanda' }, { k: 'filial', t: 'Filial' }, { k: 'profissional', t: 'Profissional' }, { k: 'cliente', t: 'Cliente' },
      { k: 'nome_op', t: 'Nome op. caixa' }, { k: 'desc_op', t: 'Desc op. caixa' }, { k: 'tipo', t: 'Tipo' }, { k: 'forma', t: 'Forma de pagamento' },
      { k: 'valor_comanda', t: 'Valor comanda fechada', f: 'brl' }, { k: 'valor_caixa', t: 'Valor operação caixa', f: 'brl' }, { k: 'quando', t: 'Data e Hora', f: 'dh' }], linhas }] };
  }

  /** Itens de comandas fechadas no período, com os filtros comuns. */
  private itens(q: any, tipo?: 'servico' | 'produto') {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (tipo) { w += ' AND i.tipo = ?'; p.push(tipo); }
    if (num(q.filial)) { w += ' AND c.filial_id = ?'; p.push(num(q.filial)); }
    if (num(q.profissional)) { w += ' AND i.profissional_id = ?'; p.push(num(q.profissional)); }
    if (!q.inativos) w += ' AND (i.profissional_id IS NULL OR i.profissional_id IN (SELECT id FROM profissionais WHERE ativo = 1))';
    return this.db.all<any>(
      `SELECT i.*, c.data, c.filial_id, COALESCE(i.cliente_id, c.cliente_id) cliente_id, cl.nome cliente, f.nome filial, pr.nome profissional,
              CASE i.tipo WHEN 'servico' THEN (SELECT categoria FROM servicos WHERE id = i.ref_id) ELSE (SELECT categoria FROM produtos WHERE id = i.ref_id) END categoria
       FROM comanda_itens i JOIN comandas c ON c.id = i.comanda_id JOIN filiais f ON f.id = c.filial_id
       LEFT JOIN clientes cl ON cl.id = COALESCE(i.cliente_id, c.cliente_id) LEFT JOIN profissionais pr ON pr.id = i.profissional_id
       WHERE c.status = 'fechada' AND c.data BETWEEN ? AND ?${w}`, ...p);
  }

  r_vendas(q: any): Resultado {
    const cats = String(q.categorias || '').split('|').filter(Boolean);
    const prods = ids(q.produtos), servs = ids(q.servicos);
    const filtrado = prods.length || servs.length;
    const itens = this.itens(q).filter((i) => (!cats.length || cats.includes(i.categoria))
      && (!filtrado || (i.tipo === 'produto' && prods.includes(i.ref_id)) || (i.tipo === 'servico' && servs.includes(i.ref_id))));
    const m: Record<string, any> = {};
    for (const i of itens) {
      const x = (m[i.descricao] ||= { item: i.descricao, quantidade: 0, valor: 0 });
      x.quantidade += i.qtd;
      x.valor = r2(x.valor + i.qtd * i.valor_unit);
    }
    const linhas = Object.values(m).sort((a: any, b: any) => b.valor - a.valor);
    const total = linhas.reduce((s: number, l: any) => s + l.valor, 0);
    return { resumo: `Total vendido: ${brl(total)}`, blocos: [{ colunas: [{ k: 'item', t: 'Item' }, { k: 'quantidade', t: 'Quantidade', f: 'int' }, { k: 'valor', t: 'Valor', f: 'brl' }], linhas }] };
  }

  // ───────────── Clientes ─────────────

  /** Agendamentos no período com filtros comuns. */
  private agendamentos(q: any, extra = '', extraP: any[] = []) {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.filial)) { w += ' AND a.filial_id = ?'; p.push(num(q.filial)); }
    if (num(q.profissional)) { w += ' AND a.profissional_id = ?'; p.push(num(q.profissional)); }
    if (!q.inativos) w += ' AND pr.ativo = 1';
    return this.db.all<any>(
      `SELECT a.*, c.nome cliente, c.telefone, c.email, pr.nome profissional, f.nome filial
       FROM agendamentos a JOIN clientes c ON c.id = a.cliente_id JOIN profissionais pr ON pr.id = a.profissional_id JOIN filiais f ON f.id = a.filial_id
       WHERE substr(a.inicio, 1, 10) BETWEEN ? AND ?${w}${extra} ORDER BY a.inicio`, ...p, ...extraP);
  }

  r_frequencia(q: any): Resultado {
    const { de, ate } = periodo(q);
    let extra = " AND a.status = 'finalizado'";
    const p: any[] = [];
    const planos = ids(q.planos);
    if (planos.length) { extra += ` AND a.cliente_id IN (SELECT cliente_id FROM assinaturas WHERE status <> 'cancelada' AND plano_id IN (${planos.map(() => '?').join(',')}))`; p.push(...planos); }
    if (q.clube === 'sim') extra += ' AND a.com_plano = 1';
    if (q.clube === 'nao') extra += ' AND a.com_plano = 0';
    const ags = this.agendamentos({ ...q, inativos: 1 }, extra, p);
    const meses: string[] = [];
    for (let d = new Date(de.slice(0, 7) + '-01T12:00'); ymd(d).slice(0, 7) <= ate.slice(0, 7); d.setMonth(d.getMonth() + 1)) meses.push(ymd(d).slice(0, 7));
    const m: Record<string, any> = {};
    for (const a of ags) {
      const x = (m[`${a.cliente_id}|${a.profissional_id}`] ||= { cliente: a.cliente, profissional: a.profissional, total: 0 });
      const k = a.inicio.slice(0, 7);
      x[k] = (x[k] || 0) + 1;
      x.total++;
    }
    const rot = (k: string) => `${k.slice(5, 7)}/${k.slice(0, 4)}`;
    const linhas = Object.values(m).sort((a: any, b: any) => a.cliente.localeCompare(b.cliente)).map((l: any) => { for (const k of meses) l[k] ||= 0; return l; });
    return { blocos: [{ colunas: [{ k: 'cliente', t: 'Cliente' }, { k: 'profissional', t: 'Profissional' }, ...meses.map((k) => ({ k, t: rot(k), f: 'int' as const })),
      { k: 'total', t: 'Total', f: 'int' }], linhas }] };
  }

  r_historico_agendamentos(q: any): Resultado {
    let extra = '';
    const p: any[] = [];
    if (q.status) { extra += q.status === 'agendado' ? " AND a.status IN ('agendado', 'chegou')" : ' AND a.status = ?'; if (q.status !== 'agendado') p.push(q.status); }
    if (q.status_cliente === 'faltou') extra += " AND a.status = 'faltou'";
    if (q.status_cliente === 'confirmado') extra += " AND a.status IN ('chegou', 'finalizado')";
    if (q.status_cliente === 'aguardando') extra += " AND a.status = 'agendado'";
    if (q.origem) { extra += ' AND a.origem = ?'; p.push(q.origem); }
    const linhas = this.agendamentos(q, extra, p).reverse().map((a) => {
      const aud = this.db.get<any>(`SELECT usuario, operacao, campo, antigo, novo, data FROM auditoria WHERE entidade = 'agendamento' AND entidade_id = ?
                                    ORDER BY data DESC LIMIT 1`, a.id);
      const stCli = a.status === 'faltou' ? 'Faltou' : ['chegou', 'finalizado'].includes(a.status) ? 'Confirmado' : 'Aguardando';
      return { item: a.servicos, filial: a.filial, profissional: a.profissional, cliente: [a.cliente, a.telefone, a.email].filter(Boolean).join('\n'),
        origem: ORIGEM[a.origem] || a.origem, clube: a.com_plano ? 'Sim' : 'Não', inicio: a.inicio, status: STATUS_AG[a.status] || a.status, status_cliente: stCli,
        auditoria: aud ? (aud.campo ? `${aud.usuario}: ${aud.campo} ${aud.antigo ?? ''} → ${aud.novo ?? ''}` : `${aud.operacao} por ${aud.usuario}`) : '—' };
    });
    return { resumo: `${linhas.length} agendamentos`, blocos: [{ colunas: [{ k: 'item', t: 'Item' }, { k: 'filial', t: 'Filial' }, { k: 'profissional', t: 'Profissional' },
      { k: 'cliente', t: 'Cliente', f: 'lista' }, { k: 'origem', t: 'Origem do agendamento' }, { k: 'clube', t: 'Acesso ao clube' }, { k: 'inicio', t: 'Data e Hora', f: 'dh' },
      { k: 'status', t: 'Status' }, { k: 'status_cliente', t: 'Status do cliente' }, { k: 'auditoria', t: 'Auditoria' }], linhas }] };
  }

  r_venda_produtos(q: any): Resultado {
    const prods = ids(q.produtos);
    if (!prods.length) throw new BadRequestException('O campo produtos é obrigatório.');
    const linhas = this.itens(q, 'produto').filter((i) => prods.includes(i.ref_id)).sort((a, b) => b.data.localeCompare(a.data))
      .map((i) => ({ data: i.data, comanda: i.comanda_id, cliente: i.cliente || '—', filial: i.filial, profissional: i.profissional || '—',
        produto: i.descricao, quantidade: i.qtd, valor_unit: i.valor_unit, total: r2(i.qtd * i.valor_unit) }));
    const total = linhas.reduce((s, l) => s + l.total, 0);
    return { resumo: `${linhas.reduce((s, l) => s + l.quantidade, 0)} unidades · ${brl(total)}`, blocos: [{ colunas: [{ k: 'data', t: 'Data', f: 'data' },
      { k: 'comanda', t: 'Comanda' }, { k: 'cliente', t: 'Cliente' }, { k: 'filial', t: 'Filial' }, { k: 'profissional', t: 'Profissional' }, { k: 'produto', t: 'Produto' },
      { k: 'quantidade', t: 'Quantidade', f: 'int' }, { k: 'valor_unit', t: 'Valor unitário', f: 'brl' }, { k: 'total', t: 'Total', f: 'brl' }], linhas }] };
  }

  r_servicos(q: any): Resultado {
    let extra = " AND a.status = 'finalizado'";
    if (q.clube === 'com') extra += ' AND a.com_plano = 1';
    if (q.clube === 'sem') extra += ' AND a.com_plano = 0';
    const servs = ids(q.servicos);
    const tabela = this.db.all<any>('SELECT id, nome, preco FROM servicos');
    const m: Record<string, any> = {};
    for (const a of this.agendamentos(q, extra)) {
      for (const nome of String(a.servicos).split(',').map((x) => x.trim())) {
        const s = tabela.find((x) => x.nome === nome);
        if (!s || (servs.length && !servs.includes(s.id))) continue;
        const x = (m[nome] ||= { servico: nome, valor_unit: s.preco, faturado: 0, quantidade: 0 });
        x.quantidade++;
        if (!a.com_plano) x.faturado = r2(x.faturado + s.preco);
      }
    }
    const linhas = Object.values(m).sort((a: any, b: any) => b.quantidade - a.quantidade);
    return { blocos: [{ colunas: [{ k: 'servico', t: 'Servico' }, { k: 'valor_unit', t: 'Valor unitário', f: 'brl' }, { k: 'faturado', t: 'Faturado', f: 'brl' },
      { k: 'quantidade', t: 'Quantidade realizada', f: 'int' }], linhas }] };
  }

  r_periodo_servico(q: any): Resultado {
    const servs = ids(q.servicos);
    if (!servs.length) throw new BadRequestException('O campo serviços é obrigatório.');
    if (!num(q.filial)) throw new BadRequestException('O campo filial é obrigatório.');
    if (!num(q.profissional)) throw new BadRequestException('O campo profissional é obrigatório.');
    const nomes = this.db.all<any>(`SELECT nome FROM servicos WHERE id IN (${servs.map(() => '?').join(',')})`, ...servs).map((s) => s.nome);
    const ags = this.agendamentos(q, " AND a.status = 'finalizado'").filter((a) => String(a.servicos).split(',').some((x) => nomes.includes(x.trim())));
    const cols: Col[] = [{ k: 'cliente', t: 'Cliente' }, { k: 'telefone', t: 'Telefone' }, { k: 'servicos', t: 'Serviço' }, { k: 'inicio', t: 'Data', f: 'dh' }];
    const map = (l: any[]) => l.reverse().map((a) => ({ cliente: a.cliente, telefone: a.telefone, servicos: a.servicos, inicio: a.inicio }));
    const com = map(ags.filter((a) => a.com_plano)), sem = map(ags.filter((a) => !a.com_plano));
    return { blocos: [{ titulo: 'Com clube', colunas: cols, linhas: com, rodape: `Total ${com.length}` }, { titulo: 'Sem clube', colunas: cols, linhas: sem, rodape: `Total ${sem.length}` }] };
  }

  // ───────────── Marketing e experiência ─────────────

  r_aniversariantes(q: any): Resultado {
    const { de, ate } = periodo(q);
    const md = (s: string) => s.slice(5, 10);
    const dentro = (n: string) => (md(de) <= md(ate) ? md(n) >= md(de) && md(n) <= md(ate) : md(n) >= md(de) || md(n) <= md(ate));
    const linhas = this.db.all<any>('SELECT id, nome, email, telefone, data_nascimento FROM clientes WHERE data_nascimento IS NOT NULL')
      .filter((c) => dentro(c.data_nascimento)).sort((a, b) => md(a.data_nascimento).localeCompare(md(b.data_nascimento)));
    return { blocos: [{ colunas: [{ k: 'id', t: 'ID' }, { k: 'nome', t: 'Nome' }, { k: 'email', t: 'Email' }, { k: 'telefone', t: 'Telefone' },
      { k: 'data_nascimento', t: 'Data de nascimento', f: 'data' }], linhas }] };
  }

  r_avaliacao(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.filial)) { w += ' AND v.filial_id = ?'; p.push(num(q.filial)); }
    if (num(q.profissional)) { w += ' AND v.profissional_id = ?'; p.push(num(q.profissional)); }
    if (num(q.cliente)) { w += ' AND v.cliente_id = ?'; p.push(num(q.cliente)); }
    if (!q.inativos) w += ' AND pr.ativo = 1';
    const linhas = this.db.all<any>(
      `SELECT v.criado_em data, c.nome cliente, pr.nome profissional, f.nome filial, v.nota, COALESCE(v.comentario, '—') comentario
       FROM avaliacoes v JOIN clientes c ON c.id = v.cliente_id JOIN profissionais pr ON pr.id = v.profissional_id JOIN filiais f ON f.id = v.filial_id
       WHERE substr(v.criado_em, 1, 10) BETWEEN ? AND ?${w} ORDER BY v.criado_em DESC`, ...p);
    const media = linhas.length ? linhas.reduce((s, l) => s + l.nota, 0) / linhas.length : 0;
    // Média por profissional
    const porProf: Record<string, any> = {};
    for (const l of linhas) { const x = (porProf[l.profissional] ||= { profissional: l.profissional, avaliacoes: 0, soma: 0 }); x.avaliacoes++; x.soma += l.nota; }
    const resumo = Object.values(porProf).map((x: any) => ({ profissional: x.profissional, avaliacoes: x.avaliacoes, media: (x.soma / x.avaliacoes).toFixed(2).replace('.', ',') }))
      .sort((a, b) => b.media.localeCompare(a.media));
    return { resumo: linhas.length ? `${linhas.length} avaliações · nota média ${media.toFixed(2).replace('.', ',')}` : undefined, blocos: [
      { titulo: 'Média por profissional', colunas: [{ k: 'profissional', t: 'Profissional' }, { k: 'avaliacoes', t: 'Avaliações', f: 'int' }, { k: 'media', t: 'Nota média' }], linhas: resumo },
      { titulo: 'Avaliações', colunas: [{ k: 'data', t: 'Data', f: 'dh' }, { k: 'cliente', t: 'Cliente' }, { k: 'profissional', t: 'Profissional' }, { k: 'filial', t: 'Filial' },
        { k: 'nota', t: 'Nota', f: 'int' }, { k: 'comentario', t: 'Comentário' }], linhas }] };
  }

  r_captacao(q: any): Resultado {
    const { de, ate } = periodo(q);
    const p: any[] = [de, ate];
    let w = '';
    if (q.como_conheceu) { w += ' AND como_conheceu = ?'; p.push(q.como_conheceu); }
    const linhas = this.db.all<any>(`SELECT nome cliente, COALESCE(como_conheceu, 'Não informado') como_conheceu, criado_em, '—' indicado_por
                                     FROM clientes WHERE substr(criado_em, 1, 10) BETWEEN ? AND ?${w} ORDER BY criado_em DESC`, ...p);
    const cont: Record<string, number> = {};
    for (const l of linhas) cont[l.como_conheceu] = (cont[l.como_conheceu] || 0) + 1;
    const total = Object.entries(cont).sort((a, b) => b[1] - a[1])
      .map(([k, n]) => ({ como_conheceu: k, quantidade: n, porcentagem: r2(n / linhas.length * 100) }));
    return { blocos: [
      { titulo: 'Total', colunas: [{ k: 'como_conheceu', t: 'Como conheceu' }, { k: 'quantidade', t: 'Quantidade', f: 'int' }, { k: 'porcentagem', t: 'Porcentagem', f: 'pct' }], linhas: total },
      { titulo: 'Resultado', colunas: [{ k: 'cliente', t: 'Cliente' }, { k: 'como_conheceu', t: 'Como conheceu' }, { k: 'criado_em', t: 'Data de cadastro', f: 'data' }, { k: 'indicado_por', t: 'Indicado por' }], linhas }] };
  }

  r_ausentes(q: any): Resultado {
    const ini = Number(q.inicial), fim = Number(q.final);
    if (!ini || !fim) throw new BadRequestException('Informe o período inicial e o período final.');
    if (ini >= fim) throw new BadRequestException('O período inicial deve ser menor que o período final.');
    const hoje = new Date();
    const linhas = this.db.all<any>(
      `SELECT c.nome, c.email, c.telefone, MAX(a.inicio) ultimo FROM clientes c JOIN agendamentos a ON a.cliente_id = c.id
       WHERE a.status IN ('finalizado', 'chegou') GROUP BY c.id HAVING substr(ultimo, 1, 10) BETWEEN ? AND ?
       AND NOT EXISTS (SELECT 1 FROM agendamentos x WHERE x.cliente_id = c.id AND x.status = 'agendado' AND x.inicio >= ?) ORDER BY ultimo`,
      ymd(addDays(hoje, -fim)), ymd(addDays(hoje, -ini)), ymd(hoje));
    return { resumo: `${linhas.length} clientes sem voltar entre ${ini} e ${fim} dias`, blocos: [{ colunas: [{ k: 'nome', t: 'Nome' }, { k: 'email', t: 'Email' },
      { k: 'telefone', t: 'Telefone' }, { k: 'ultimo', t: 'Último agendamento', f: 'dh' }], linhas }] };
  }

  r_sem_preferencia(q: any): Resultado {
    let extra = ' AND a.sem_preferencia = 1';
    const p: any[] = [];
    if (q.origem) { extra += ' AND a.origem = ?'; p.push(q.origem); }
    const linhas = this.agendamentos(q, extra, p).reverse().map((a) => ({ profissional: a.profissional, cliente: a.cliente, inicio: a.inicio,
      status: STATUS_AG[a.status] || a.status, origem: a.origem === 'app' ? 'PWA' : 'Recepção', telefone: a.telefone, email: a.email }));
    return { blocos: [{ colunas: [{ k: 'profissional', t: 'Profissional' }, { k: 'cliente', t: 'Cliente' }, { k: 'inicio', t: 'Data do agendamento', f: 'dh' },
      { k: 'status', t: 'Status do agendamento' }, { k: 'origem', t: 'Origem do agendamento' }, { k: 'telefone', t: 'Telefone' }, { k: 'email', t: 'Email' }], linhas }] };
  }

  r_lista_espera(q: any): Resultado {
    const p: any[] = [];
    let w = '';
    if (num(q.plano)) { w += ' AND l.plano_id = ?'; p.push(num(q.plano)); }
    const linhas = this.db.all(`SELECT c.nome cliente, c.telefone, c.email, pl.nome plano, l.criado_em FROM lista_espera_planos l
      JOIN clientes c ON c.id = l.cliente_id JOIN planos pl ON pl.id = l.plano_id WHERE 1 = 1${w} ORDER BY l.criado_em`, ...p);
    return { blocos: [{ colunas: [{ k: 'cliente', t: 'Cliente' }, { k: 'telefone', t: 'Telefone' }, { k: 'email', t: 'Email' }, { k: 'plano', t: 'Plano' },
      { k: 'criado_em', t: 'Entrou na lista em', f: 'dh' }], linhas }] };
  }

  r_novos_clientes(q: any): Resultado {
    const { de, ate } = periodo(q);
    if (!q.tipo) throw new BadRequestException('Informe o tipo.');
    const linhas = q.tipo === 'primeira_visita'
      ? this.db.all(`SELECT c.nome cliente, c.telefone, c.email, MIN(a.inicio) data FROM clientes c JOIN agendamentos a ON a.cliente_id = c.id
          WHERE a.status = 'finalizado' GROUP BY c.id HAVING substr(data, 1, 10) BETWEEN ? AND ? ORDER BY data DESC`, de, ate)
      : this.db.all(`SELECT nome cliente, telefone, email, criado_em data FROM clientes WHERE substr(criado_em, 1, 10) BETWEEN ? AND ? ORDER BY criado_em DESC`, de, ate);
    return { resumo: `Total: ${linhas.length}`, blocos: [{ colunas: [{ k: 'cliente', t: 'Cliente' }, { k: 'telefone', t: 'Telefone' }, { k: 'email', t: 'Email' },
      { k: 'data', t: q.tipo === 'primeira_visita' ? 'Primeira visita' : 'Data de cadastro', f: q.tipo === 'primeira_visita' ? 'dh' : 'data' }], linhas }] };
  }

  // ───────────── Profissional ─────────────

  r_comissao_produtos(q: any): Resultado {
    const prods = ids(q.produtos);
    const itens = this.itens(q, 'produto').filter((i) => i.profissional_id && (!prods.length || prods.includes(i.ref_id)));
    const pct = new Map(this.db.all<any>('SELECT id, comissao_produto_pct p FROM profissionais').map((p) => [p.id, p.p]));
    const porProf: Record<number, any> = {};
    for (const i of itens) {
      const x = (porProf[i.profissional_id] ||= { titulo: `${i.profissional} · ${i.filial}`, id: i.profissional_id, m: {} as Record<string, any> });
      const l = (x.m[i.descricao] ||= { categoria: i.categoria || '—', quantidade: 0, produto: i.descricao, valor_unit: i.valor_unit, total: 0 });
      l.quantidade += i.qtd;
      l.total = r2(l.total + i.qtd * i.valor_unit);
    }
    const cols: Col[] = [{ k: 'categoria', t: 'Categoria' }, { k: 'quantidade', t: 'Quantidade', f: 'int' }, { k: 'produto', t: 'Produto' },
      { k: 'valor_unit', t: 'Valor unidade', f: 'brl' }, { k: 'total', t: 'Total', f: 'brl' }, { k: 'comissao', t: 'Comissão', f: 'brl' }];
    let geral = 0;
    const blocos = Object.values(porProf).map((x: any) => {
      const linhas = Object.values(x.m).map((l: any) => ({ ...l, comissao: r2(l.total * (pct.get(x.id) ?? 10) / 100) }));
      const vend = linhas.reduce((s, l: any) => s + l.total, 0), com = linhas.reduce((s, l: any) => s + l.comissao, 0);
      geral += com;
      return { titulo: x.titulo, colunas: cols, linhas, rodape: `Total vendido ${brl(vend)} · Comissão ${brl(com)} (${pct.get(x.id) ?? 10}%)` };
    });
    return { resumo: `Comissão total: ${brl(geral)}`, blocos };
  }

  r_comissoes_servicos(q: any): Resultado {
    const pct = new Map(this.db.all<any>('SELECT id, comissao_servico_pct p FROM profissionais').map((p) => [p.id, p.p]));
    const tabela = this.db.all<any>('SELECT nome, preco FROM servicos');
    const porProf: Record<number, any> = {};
    const prof = (id: number, nome: string, filial: string) => (porProf[id] ||= { titulo: `${nome} · ${filial}`, id, sem: {} as any, com: {} as any });
    for (const i of this.itens(q, 'servico')) {
      if (!i.profissional_id) continue;
      const x = prof(i.profissional_id, i.profissional, i.filial);
      const l = (x.sem[i.descricao] ||= { grupo: 'Sem clube', quantidade: 0, servico: i.descricao, valor: 0, comissao: 0 });
      l.quantidade += i.qtd;
      l.valor = r2(l.valor + i.qtd * i.valor_unit);
      l.comissao = r2(l.valor * (pct.get(i.profissional_id) ?? 50) / 100);
    }
    for (const a of this.agendamentos(q, " AND a.status = 'finalizado' AND a.com_plano = 1")) {
      const x = prof(a.profissional_id, a.profissional, a.filial);
      for (const nome of String(a.servicos).split(',').map((s) => s.trim())) {
        const l = (x.com[nome] ||= { grupo: 'Com clube', quantidade: 0, servico: nome, valor: 0, comissao: 0 });
        l.quantidade++;
        l.valor = r2(l.valor + (tabela.find((s) => s.nome === nome)?.preco || 0));
      }
    }
    const cols: Col[] = [{ k: 'grupo', t: 'Grupo' }, { k: 'quantidade', t: 'Quantidade', f: 'int' }, { k: 'servico', t: 'Serviço' },
      { k: 'valor', t: 'Valor Total', f: 'brl' }, { k: 'comissao', t: 'Valor Comissão', f: 'brl' }];
    const blocos = Object.values(porProf).map((x: any) => {
      const linhas = [...Object.values(x.sem), ...Object.values(x.com)];
      const fat = Object.values(x.sem).reduce((s: number, l: any) => s + l.valor, 0);
      const com = linhas.reduce((s: number, l: any) => s + l.comissao, 0);
      return { titulo: x.titulo, colunas: cols, linhas, rodape: `Valor de faturamento ${brl(fat)} · Comissão ${brl(com)} · Serviços com clube são pagos pelo pote` };
    });
    return { blocos };
  }

  r_documentos(q: any): Resultado {
    const { de, ate } = periodo(q);
    const hoje = ymd(new Date());
    const linhas = this.db.all<any>(`SELECT pr.nome profissional, d.nome documento, d.tipo, d.enviado_em, d.validade FROM profissional_documentos d
      JOIN profissionais pr ON pr.id = d.profissional_id WHERE d.enviado_em BETWEEN ? AND ? ORDER BY d.enviado_em DESC`, de, ate)
      .map((d) => ({ ...d, situacao: !d.validade ? 'Válido' : d.validade < hoje ? 'Vencido' : d.validade <= ymd(addDays(new Date(), 45)) ? 'Vence em breve' : 'Válido' }));
    return { blocos: [{ colunas: [{ k: 'profissional', t: 'Profissional' }, { k: 'documento', t: 'Documento' }, { k: 'tipo', t: 'Tipo' },
      { k: 'enviado_em', t: 'Enviado em', f: 'data' }, { k: 'validade', t: 'Validade', f: 'data' }, { k: 'situacao', t: 'Situação' }], linhas }] };
  }

  private ticket(q: any, porCliente: boolean): Resultado {
    const { de, ate } = periodo(q);
    const cats = String(q.categorias || '').split('|').filter(Boolean);
    const itens = this.itens({ ...q, inativos: 1 }).filter((i) => i.profissional_id && (!cats.length || cats.includes(i.categoria)));
    const pote = calcularPote(this.db.conn, de, ate, 40, num(q.filial));
    const m: Record<number, any> = {};
    const prof = (id: number, nome: string) => (m[id] ||= { profissional: nome, fp: 0, fs: 0, fa: 0, cli: new Set(), cmd: new Set(), cp: new Set(), cs: new Set(), ca: 0 });
    for (const i of itens) {
      const x = prof(i.profissional_id, i.profissional);
      const v = i.qtd * i.valor_unit;
      if (i.tipo === 'produto') { x.fp += v; x.cp.add(porCliente ? i.cliente_id : i.comanda_id); } else { x.fs += v; x.cs.add(porCliente ? i.cliente_id : i.comanda_id); }
      x.cli.add(i.cliente_id);
      x.cmd.add(i.comanda_id);
    }
    // Assinaturas: a receita considerada de cada um no pote, dividida pelos atendimentos de assinante
    for (const p of pote.profissionais) {
      if (num(q.profissional) && p.profissional_id !== num(q.profissional)) continue;
      const x = prof(p.profissional_id, p.nome);
      x.fa += p.receita_considerada;
      x.ca += p.servicos;
    }
    const div = (a: number, b: number) => (b ? r2(a / b) : 0);
    const linhas = Object.entries(m).filter(([id]) => !num(q.profissional) || Number(id) === num(q.profissional)).map(([, x]: any) => {
      const qtd = porCliente ? x.cli.size : x.cmd.size;
      const total = x.fp + x.fs + x.fa;
      return { profissional: x.profissional, fp: r2(x.fp), tp: div(x.fp, x.cp.size), fs: r2(x.fs), ts: div(x.fs, x.cs.size), fa: r2(x.fa), ta: div(x.fa, x.ca),
        total: r2(total), qtd, tt: div(total, qtd + x.ca) };
    }).sort((a, b) => b.total - a.total);
    return { blocos: [{ colunas: [{ k: 'profissional', t: 'Profissional' }, { k: 'fp', t: 'Faturamento produto', f: 'brl' }, { k: 'tp', t: 'Ticket médio produto', f: 'brl' },
      { k: 'fs', t: 'Faturamento serviço', f: 'brl' }, { k: 'ts', t: 'Ticket médio serviço', f: 'brl' }, { k: 'fa', t: 'Valor em assinaturas', f: 'brl' },
      { k: 'ta', t: 'Ticket médio assinaturas', f: 'brl' }, { k: 'total', t: 'Faturamento total', f: 'brl' },
      { k: 'qtd', t: porCliente ? 'Qtde. clientes distintos total' : 'Qtde. comandas total', f: 'int' }, { k: 'tt', t: 'Ticket médio total', f: 'brl' }], linhas }] };
  }

  r_ticket_distintos(q: any) { return this.ticket(q, true); }
  r_ticket_atendimento(q: any) { return this.ticket(q, false); }
}

/** Faturamento: tudo o que entrou no período, com os totais da tela. */
export function faturamento(db: Db, q: any) {
  const { de, ate } = periodo(q, 365);
  const prof = num(q.profissional);
  const p: any[] = [...(prof ? [prof] : []), de, ate];
  let w = '';
  if (num(q.filial)) { w += ' AND t.filial_id = ?'; p.push(num(q.filial)); }
  if (prof) { w += ' AND t.comanda_id IN (SELECT comanda_id FROM comanda_itens WHERE profissional_id = ?)'; p.push(prof); }
  // Com o filtro de profissional, cada pagamento entra só na parte dele: a comanda pode ter vários
  const valor = !prof ? 't.valor' : `ROUND(t.valor * COALESCE((SELECT SUM(CASE WHEN i.profissional_id = ? THEN i.qtd * i.valor_unit - i.desconto ELSE 0 END) / NULLIF(SUM(i.qtd * i.valor_unit - i.desconto), 0)
    FROM comanda_itens i WHERE i.comanda_id = t.comanda_id AND (COALESCE(t.categoria, '') NOT IN ('Serviços', 'Produtos') OR i.tipo = CASE t.categoria WHEN 'Produtos' THEN 'produto' ELSE 'servico' END)), 0), 2)`;
  if (q.forma) { w += ' AND t.forma_pagamento = ?'; p.push(q.forma); }
  if (q.origem === 'assinaturas') w += " AND t.tipo = 'assinatura'";
  if (q.origem === 'comandas') w += " AND t.tipo = 'avulso'";
  const txs = db.all<any>(
    `SELECT t.id, t.data, ${valor} valor, t.tipo, t.forma_pagamento, t.categoria, t.comanda_id, t.assinatura_id, f.nome filial, t.filial_id,
            COALESCE(cc.nome, ca.nome) cliente, COALESCE(c.cliente_id, s.cliente_id) cliente_id, pl.nome plano
     FROM transacoes t JOIN filiais f ON f.id = t.filial_id
     LEFT JOIN comandas c ON c.id = t.comanda_id LEFT JOIN clientes cc ON cc.id = c.cliente_id
     LEFT JOIN assinaturas s ON s.id = t.assinatura_id LEFT JOIN clientes ca ON ca.id = s.cliente_id LEFT JOIN planos pl ON pl.id = s.plano_id
     WHERE t.data BETWEEN ? AND ?${w} ORDER BY t.data DESC, t.id DESC`, ...p).filter((t) => t.valor);
  const entradas = txs.filter((t) => t.valor > 0), estornos = txs.filter((t) => t.valor < 0);
  const soma = (l: any[]) => r2(l.reduce((s, t) => s + t.valor, 0));
  const assin = entradas.filter((t) => t.tipo === 'assinatura'), cmd = entradas.filter((t) => t.tipo !== 'assinatura');
  const bruto = soma(entradas), est = -soma(estornos);
  const distintos = new Set(entradas.map((t) => t.cliente_id).filter(Boolean)).size;
  const pay = assin.filter((t) => t.forma_pagamento === 'credito'), manual = assin.filter((t) => t.forma_pagamento !== 'credito');
  const comandaIds = [...new Set(cmd.map((t) => t.comanda_id).filter(Boolean))];
  const itens = comandaIds.length ? db.all<any>(`SELECT i.*, CASE WHEN i.tipo = 'servico' THEN (SELECT categoria FROM servicos WHERE id = i.ref_id) END cat
    FROM comanda_itens i WHERE i.comanda_id IN (${comandaIds.join(',')})${prof ? ` AND i.profissional_id = ${prof}` : ''}`) : [];
  const serv = itens.filter((i) => i.tipo === 'servico'), prod = itens.filter((i) => i.tipo === 'produto' && i.profissional_id), outros = itens.filter((i) => i.tipo === 'produto' && !i.profissional_id);
  const vi = (l: any[]) => r2(l.reduce((s, i) => s + i.qtd * i.valor_unit, 0));
  const qi = (l: any[]) => l.reduce((s, i) => s + i.qtd, 0);
  // Tipo de cliente: assinante = tem assinatura que pagou no período
  const pagantes = new Set(assin.map((t) => t.cliente_id).filter(Boolean));
  const cmdAssinantes = cmd.filter((t) => pagantes.has(t.cliente_id));
  const avulsos = cmd.filter((t) => !pagantes.has(t.cliente_id));
  const clientesAvulsos = new Set(avulsos.map((t) => t.cliente_id).filter(Boolean)).size;
  const meses = Math.max(1, (new Date(ate + 'T12:00').getTime() - new Date(de + 'T12:00').getTime()) / (86400000 * 30.4));
  const tAss = pagantes.size ? soma(assin) / pagantes.size / meses : 0;
  const tAssinante = pagantes.size ? (soma(assin) + soma(cmdAssinantes)) / pagantes.size / meses : 0;
  const tAvulso = clientesAvulsos ? soma(avulsos) / clientesAvulsos / meses : 0;
  // Pote (política: bruto das assinaturas − estornos das assinaturas)
  const pote = calcularPote(db.conn, de, ate, 40, num(q.filial));
  // Formas de pagamento, categorias e top itens
  const agrupa = (l: any[], k: (t: any) => string) => {
    const m: Record<string, any> = {};
    for (const t of l) { const x = (m[k(t)] ||= { nome: k(t), quantidade: 0, valor: 0 }); x.quantidade++; x.valor = r2(x.valor + t.valor); }
    return Object.values(m).sort((a: any, b: any) => b.valor - a.valor).map((x: any) => ({ ...x, pct: bruto ? r2(x.valor / bruto * 100) : 0 }));
  };
  const top: Record<string, any> = {};
  for (const i of itens) { const x = (top[i.descricao] ||= { nome: i.descricao, tipo: i.tipo === 'servico' ? 'Serviço' : 'Produto', quantidade: 0, valor: 0 }); x.quantidade += i.qtd; x.valor = r2(x.valor + i.qtd * i.valor_unit); }
  return {
    de, ate, registros: txs.length, clientes_distintos: distintos,
    geral: { faturamento: bruto, estornos: est, receita: r2(bruto - est), assinaturas: soma(assin), comandas: soma(cmd),
      pct_assinaturas: bruto ? r2(soma(assin) / bruto * 100) : 0, pct_comandas: bruto ? r2(soma(cmd) / bruto * 100) : 0 },
    assinatura: { pagas: assin.length, valor: soma(assin), externos: manual.length, estornos: 0,
      pay: { qtd: pay.length, valor: soma(pay), pct: assin.length ? r2(pay.length / assin.length * 100) : 0 },
      manual: { qtd: manual.length, valor: soma(manual), pct: assin.length ? r2(manual.length / assin.length * 100) : 0 } },
    comanda: { fechadas: comandaIds.length, itens: qi(itens), valor: soma(cmd), estornos: 0,
      servicos: { itens: qi(serv), valor: vi(serv), extras: qi(serv.filter((i) => i.cat === 'Serviços extras')) },
      produtos: { itens: qi(prod), valor: vi(prod) }, outros: { itens: qi(outros), valor: vi(outros) } },
    tickets: { assinatura: r2(tAss), assinante: r2(tAssinante), avulso: r2(tAvulso), vezes: tAvulso ? r2(tAssinante / tAvulso) : 0, pagantes: pagantes.size, clientes_avulsos: clientesAvulsos },
    pote,
    transacoes: txs.slice(0, 2000).map((t) => ({ id: t.id, data: t.data, filial: t.filial, origem: t.tipo === 'assinatura' ? 'Assinatura' : 'Comanda',
      referencia: t.tipo === 'assinatura' ? t.plano || 'Mensalidade' : `Comanda #${t.comanda_id ?? '—'}`, cliente: t.cliente || '—', categoria: t.categoria,
      forma: forma(t.forma_pagamento), valor: t.valor })),
    estornos_lista: estornos.map((t) => ({ id: t.id, data: t.data, filial: t.filial, cliente: t.cliente || '—', forma: forma(t.forma_pagamento), valor: -t.valor })),
    formas: agrupa(entradas, (t) => forma(t.forma_pagamento)),
    categorias: agrupa(entradas, (t) => t.categoria || 'Outros'),
    top: Object.values(top).sort((a: any, b: any) => b.valor - a.valor).slice(0, 15),
  };
}

export { fichasDe, mapaFichas };
