import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Db } from './db';
import { addDays, isYmd, ymd } from './util';
import { dinheiro, hoje } from './caixa.controller';

const r2 = (n: number) => Math.round(n * 100) / 100;
const pct = (v: any) => { const n = Number(v) || 0; if (n < 0 || n > 100) throw new BadRequestException('Percentual deve ficar entre 0 e 100.'); return n; };
const texto = (v: any, campo: string) => { const s = String(v ?? '').trim(); if (!s) throw new BadRequestException(`Informe ${campo}.`); return s; };
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const somaMes = (d: string, m: number) => {
  const [a, mm, dd] = d.split('-').map(Number);
  const alvo = new Date(a, mm - 1 + m, 1);
  const ult = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return ymd(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(dd, ult)));
};

/* ------------------------------------------------------------------ Cadastros financeiros */
type Cfg = { tabela: string; campos: string[]; fixo?: Record<string, any>; lista: string; validar: (b: any) => void };
const CAD: Record<string, Cfg> = {
  categorias: {
    tabela: 'categorias_financeiras',
    campos: ['nome', 'pai_id', 'tipo', 'ativo'],
    lista: `SELECT c.*, p.nome categoria_primaria FROM categorias_financeiras c LEFT JOIN categorias_financeiras p ON p.id = c.pai_id`,
    validar: (b) => {
      texto(b.nome, 'o nome');
      if (!['pagar', 'receber'].includes(b.tipo)) throw new BadRequestException('Escolha o tipo: contas a pagar ou contas a receber.');
    },
  },
  contas: {
    tabela: 'contas_bancarias',
    campos: ['nome', 'banco', 'agencia', 'conta', 'tipo_conta', 'ativo'],
    lista: 'SELECT c.* FROM contas_bancarias c',
    validar: (b) => { texto(b.nome, 'o nome'); texto(b.banco, 'o banco'); texto(b.tipo_conta, 'o tipo da conta'); },
  },
  'formas-comanda': {
    tabela: 'formas_pagamento',
    campos: ['nome', 'prazo', 'taxa_pct', 'ativo'],
    fixo: { uso: 'comanda' },
    lista: "SELECT c.* FROM formas_pagamento c WHERE c.uso = 'comanda'",
    validar: (b) => {
      texto(b.nome, 'o nome');
      if (!['avista', 'aprazo'].includes(b.prazo)) throw new BadRequestException('Escolha o tipo: à vista ou a prazo.');
      pct(b.taxa_pct);
    },
  },
  'formas-despesa': {
    tabela: 'formas_pagamento',
    campos: ['nome', 'ativo'],
    fixo: { uso: 'despesa' },
    lista: "SELECT c.* FROM formas_pagamento c WHERE c.uso = 'despesa'",
    validar: (b) => { texto(b.nome, 'o nome'); },
  },
};

@Controller('financeiro/cadastros')
export class FinanceiroCadastrosController {
  constructor(private db: Db) {}

  private cfg(t: string) {
    const c = CAD[t];
    if (!c) throw new NotFoundException('Cadastro não encontrado.');
    return c;
  }

  @Get(':t')
  listar(@Param('t') t: string, @Query('tipo') tipo?: string, @Query('todos') todos?: string) {
    const c = this.cfg(t);
    const w: string[] = [];
    const p: any[] = [];
    if (!todos) w.push('c.ativo = 1');
    if (tipo) { w.push('c.tipo = ?'); p.push(tipo); }
    const sql = c.lista + (w.length ? (c.lista.includes('WHERE') ? ' AND ' : ' WHERE ') + w.join(' AND ') : '') + ' ORDER BY c.id';
    return this.db.all(sql, ...p);
  }

  @Post(':t')
  criar(@Param('t') t: string, @Body() b: any) {
    const c = this.cfg(t);
    c.validar(b);
    const dados: Record<string, any> = { ...c.fixo };
    for (const k of c.campos) if (b[k] !== undefined && b[k] !== '') dados[k] = b[k];
    if (t === 'formas-comanda' || t === 'formas-despesa') dados.chave = slug(b.nome);
    if (t === 'categorias' && dados.pai_id) this.paiValido(dados.pai_id, b.tipo);
    const ks = Object.keys(dados);
    const r = this.db.run(`INSERT INTO ${c.tabela} (${ks.join(', ')}) VALUES (${ks.map(() => '?').join(', ')})`, ...ks.map((k) => dados[k]));
    return { id: Number(r.lastInsertRowid) };
  }

  @Put(':t/:id')
  editar(@Param('t') t: string, @Param('id') id: string, @Body() b: any) {
    const c = this.cfg(t);
    c.validar(b);
    if (t === 'categorias' && b.pai_id) {
      if (Number(b.pai_id) === Number(id)) throw new BadRequestException('Uma categoria não pode ser primária dela mesma.');
      this.paiValido(b.pai_id, b.tipo);
    }
    const ks = c.campos.filter((k) => b[k] !== undefined);
    const r = this.db.run(`UPDATE ${c.tabela} SET ${ks.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...ks.map((k) => (b[k] === '' ? null : b[k])), Number(id));
    if (!r.changes) throw new NotFoundException('Registro não encontrado.');
    return { ok: true };
  }

  /** Exclusão lógica: o registro sai da lista de ativos, mas lançamentos antigos continuam com o nome. */
  @Delete(':t/:id')
  excluir(@Param('t') t: string, @Param('id') id: string) {
    const c = this.cfg(t);
    const r = this.db.run(`UPDATE ${c.tabela} SET ativo = 0 WHERE id = ?`, Number(id));
    if (!r.changes) throw new NotFoundException('Registro não encontrado.');
    return { ok: true };
  }

  private paiValido(pai: any, tipo: string) {
    const p = this.db.get<any>('SELECT * FROM categorias_financeiras WHERE id = ?', Number(pai));
    if (!p) throw new BadRequestException('Categoria primária não encontrada.');
    if (p.pai_id) throw new BadRequestException('A categoria primária não pode ser uma subcategoria.');
    if (p.tipo !== tipo) throw new BadRequestException('A categoria primária precisa ser do mesmo tipo.');
  }
}

/* ------------------------------------------------------------------ Movimentações (contas a pagar e a receber) */
@Controller('financeiro')
export class FinanceiroController {
  constructor(private db: Db) {}

  private catId(nome: string) {
    return this.db.get<any>("SELECT id FROM categorias_financeiras WHERE tipo = 'receber' AND pai_id IS NULL AND nome = ? ORDER BY ativo DESC, id LIMIT 1", nome)?.id ?? null;
  }

  /** Contas a receber lançadas à mão + recebimentos de comandas e assinaturas (que vêm do caixa). */
  private base(tipo: 'pagar' | 'receber' | 'todos') {
    const manual = `SELECT 'm' || m.id uid, m.id, 'manual' origem, m.tipo, m.filial_id, m.descricao, m.categoria_id, m.subcategoria_id, m.forma_id,
      m.conta_id, m.vencimento, m.pago_em, m.valor, m.desconto_pct, m.juros_pct, m.valor_final, m.parcela, m.parcelas, m.observacoes, m.condicao
      FROM movimentacoes m ${tipo === 'todos' ? '' : `WHERE m.tipo = '${tipo}'`}`;
    const caixa = `SELECT 't' || t.id, t.id, CASE t.tipo WHEN 'assinatura' THEN 'assinatura' ELSE 'comanda' END, 'receber', t.filial_id,
      t.descricao, CASE t.tipo WHEN 'assinatura' THEN ${this.catId('Assinatura') ?? 'NULL'} ELSE ${this.catId('Comandas') ?? 'NULL'} END, NULL,
      (SELECT id FROM formas_pagamento WHERE uso = 'comanda' AND chave = t.forma_pagamento ORDER BY ativo DESC LIMIT 1), NULL, t.data, t.data,
      t.valor, 0, 0, t.valor, 1, 1, NULL, 'avista' FROM transacoes t`;
    const uniao = tipo === 'pagar' ? manual : `${manual} UNION ALL ${caixa}`;
    return `SELECT x.*, c.nome categoria, s.nome subcategoria, f.nome forma, COALESCE(f.taxa_pct, 0) taxa_pct, cb.nome conta, fl.nome filial,
        CASE WHEN x.pago_em IS NOT NULL THEN 'pago' WHEN x.vencimento < '${hoje()}' THEN 'vencido' ELSE 'aberto' END status
      FROM (${uniao}) x
      LEFT JOIN categorias_financeiras c ON c.id = x.categoria_id
      LEFT JOIN categorias_financeiras s ON s.id = x.subcategoria_id
      LEFT JOIN formas_pagamento f ON f.id = x.forma_id
      LEFT JOIN contas_bancarias cb ON cb.id = x.conta_id
      LEFT JOIN filiais fl ON fl.id = x.filial_id`;
  }

  private filtrar(tipo: 'pagar' | 'receber' | 'todos', q: any) {
    const de = isYmd(q.de) ? q.de : ymd(addDays(new Date(), -7));
    const ate = isYmd(q.ate) ? q.ate : hoje();
    const w = ['vencimento BETWEEN ? AND ?'];
    const p: any[] = [de, ate];
    if (Number(q.filial)) { w.push('filial_id = ?'); p.push(Number(q.filial)); }
    if (q.descricao) { w.push('descricao LIKE ?'); p.push(`%${q.descricao}%`); }
    const cats = String(q.categorias || '').split(',').map(Number).filter(Boolean);
    if (cats.length) { w.push(`(categoria_id IN (${cats.map(() => '?').join(',')}) OR subcategoria_id IN (${cats.map(() => '?').join(',')}))`); p.push(...cats, ...cats); }
    if (['pago', 'vencido', 'aberto'].includes(q.status)) { w.push('status = ?'); p.push(q.status); }
    if (Number(q.forma)) { w.push('forma_id = ?'); p.push(Number(q.forma)); }
    if (Number(q.conta)) { w.push('conta_id = ?'); p.push(Number(q.conta)); }
    const itens = this.db.all<any>(`SELECT * FROM (${this.base(tipo)}) WHERE ${w.join(' AND ')} ORDER BY vencimento DESC, uid DESC`, ...p)
      .map((i) => ({ ...i, taxa: i.tipo === 'receber' ? r2((i.valor_final * i.taxa_pct) / 100) : 0 }));
    return { de, ate, itens };
  }

  @Get('contas-pagar')
  contasPagar(@Query() q: any) {
    const { de, ate, itens } = this.filtrar('pagar', q);
    const soma = (f: (i: any) => boolean) => r2(itens.filter(f).reduce((s, i) => s + i.valor_final, 0));
    // Taxas de cartão sobre o que foi recebido no período: custo que a barbearia paga às operadoras
    const taxas = this.filtrar('receber', { ...q, descricao: undefined, categorias: undefined, status: 'pago', forma: undefined, conta: undefined })
      .itens.filter((i) => i.taxa > 0);
    const totalTaxas = r2(taxas.reduce((s, i) => s + i.taxa, 0));
    const total = soma(() => true);
    return {
      de, ate, itens, taxas,
      totais: { vencido: soma((i) => i.status === 'vencido'), aPagar: soma((i) => i.status === 'aberto'), pago: soma((i) => i.status === 'pago'),
        total, taxas: totalTaxas, totalComTaxas: r2(total + totalTaxas) },
    };
  }

  @Get('contas-receber')
  contasReceber(@Query() q: any) {
    const { de, ate, itens } = this.filtrar('receber', q);
    const soma = (f: (i: any) => boolean) => r2(itens.filter(f).reduce((s, i) => s + i.valor_final, 0));
    return {
      de, ate, itens,
      totais: { naoRecebidos: soma((i) => i.status === 'vencido'), aReceber: soma((i) => i.status === 'aberto'), recebido: soma((i) => i.status === 'pago'), total: soma(() => true) },
    };
  }

  /** Balanço: tudo que venceu no período, com entradas, saídas e saldo realizado. */
  @Get('balanco')
  balanco(@Query() q: any) {
    const { de, ate, itens } = this.filtrar('todos', { filial: q.filial, de: q.de, ate: q.ate });
    const pagos = itens.filter((i) => i.status === 'pago');
    const entradas = r2(pagos.filter((i) => i.tipo === 'receber').reduce((s, i) => s + i.valor_final, 0));
    const saidas = r2(pagos.filter((i) => i.tipo === 'pagar').reduce((s, i) => s + i.valor_final, 0));
    const pendRec = r2(itens.filter((i) => i.tipo === 'receber' && i.status !== 'pago').reduce((s, i) => s + i.valor_final, 0));
    const pendPag = r2(itens.filter((i) => i.tipo === 'pagar' && i.status !== 'pago').reduce((s, i) => s + i.valor_final, 0));
    return { de, ate, itens, totais: { entradas, saidas, saldo: r2(entradas - saidas), aReceber: pendRec, aPagar: pendPag } };
  }

  @Get('movimentacoes/:id')
  obter(@Param('id') id: string) {
    const m = this.db.get<any>('SELECT * FROM movimentacoes WHERE id = ?', Number(id));
    if (!m) throw new NotFoundException('Lançamento não encontrado.');
    return m;
  }

  private validar(b: any) {
    const tipo = b?.tipo;
    if (!['pagar', 'receber'].includes(tipo)) throw new BadRequestException('Tipo inválido.');
    if (!this.db.get('SELECT 1 FROM filiais WHERE id = ?', Number(b.filial_id))) throw new BadRequestException('Escolha a filial.');
    const descricao = texto(b.descricao, 'a descrição');
    const valor = dinheiro(b.valor);
    const cat = this.db.get<any>('SELECT * FROM categorias_financeiras WHERE id = ?', Number(b.categoria_id));
    if (!cat || cat.tipo !== tipo) throw new BadRequestException('Escolha a categoria.');
    let sub: any = null;
    if (b.subcategoria_id) {
      sub = this.db.get<any>('SELECT * FROM categorias_financeiras WHERE id = ?', Number(b.subcategoria_id));
      if (!sub || sub.pai_id !== cat.id) throw new BadRequestException('A subcategoria não pertence à categoria escolhida.');
    }
    const desconto = pct(b.desconto_pct);
    const juros = pct(b.juros_pct);
    const condicao = b.condicao === 'parcelado' ? 'parcelado' : 'avista';
    const forma = this.db.get<any>('SELECT * FROM formas_pagamento WHERE id = ? AND uso = ?', Number(b.forma_id), tipo === 'pagar' ? 'despesa' : 'comanda');
    if (!forma) throw new BadRequestException('Escolha a forma de pagamento.');
    if (b.conta_id && !this.db.get('SELECT 1 FROM contas_bancarias WHERE id = ?', Number(b.conta_id))) throw new BadRequestException('Conta bancária não encontrada.');
    if (tipo === 'receber' && !b.conta_id) throw new BadRequestException('Escolha a conta bancária.');
    if (!isYmd(b.vencimento)) throw new BadRequestException('Informe a data de vencimento.');
    return {
      tipo, filial_id: Number(b.filial_id), descricao, valor, categoria_id: cat.id, subcategoria_id: sub?.id ?? null, desconto_pct: desconto, juros_pct: juros,
      valor_final: r2(valor * (1 - desconto / 100) * (1 + juros / 100)), observacoes: b.observacoes?.trim() || null, condicao,
      forma_id: forma.id, conta_id: b.conta_id ? Number(b.conta_id) : null, vencimento: b.vencimento as string,
    };
  }

  @Post('movimentacoes')
  criar(@Body() b: any) {
    const d = this.validar(b);
    const parcelas = d.condicao === 'parcelado' ? Math.trunc(Number(b.parcelas)) : 1;
    if (d.condicao === 'parcelado' && !(parcelas >= 2 && parcelas <= 24)) throw new BadRequestException('Informe de 2 a 24 parcelas.');
    const repetir = d.tipo === 'pagar' && b.repetir ? Math.trunc(Number(b.repeticoes)) : 1;
    if (d.tipo === 'pagar' && b.repetir && !(repetir >= 2 && repetir <= 36)) throw new BadRequestException('Repita de 2 a 36 vezes.');
    if (parcelas > 1 && repetir > 1) throw new BadRequestException('Escolha parcelar ou repetir, não os dois.');
    const n = Math.max(parcelas, repetir);
    const grupo = n > 1 ? `g${Date.now()}` : null;
    const ids: number[] = [];
    this.db.tx(() => {
      for (let i = 0; i < n; i++) {
        // Parcelado divide o valor; repetir lança o valor cheio todo mês. A última parcela leva o arredondamento.
        const fator = parcelas > 1 ? 1 / parcelas : 1;
        const valor = parcelas > 1 && i === n - 1 ? r2(d.valor - r2(d.valor * fator) * (n - 1)) : r2(d.valor * fator);
        const final = parcelas > 1 && i === n - 1 ? r2(d.valor_final - r2(d.valor_final * fator) * (n - 1)) : r2(d.valor_final * fator);
        const desc = n > 1 ? `${d.descricao} (${i + 1}/${n})` : d.descricao;
        const r = this.db.run(
          `INSERT INTO movimentacoes (filial_id, tipo, descricao, valor, desconto_pct, juros_pct, valor_final, categoria_id, subcategoria_id, observacoes,
             condicao, parcela, parcelas, grupo, forma_id, conta_id, vencimento) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          d.filial_id, d.tipo, desc, valor, d.desconto_pct, d.juros_pct, final, d.categoria_id, d.subcategoria_id, d.observacoes,
          d.condicao, i + 1, n, grupo, d.forma_id, d.conta_id, somaMes(d.vencimento, i));
        ids.push(Number(r.lastInsertRowid));
      }
    });
    return { ids };
  }

  @Put('movimentacoes/:id')
  editar(@Param('id') id: string, @Body() b: any) {
    const m = this.obter(id);
    const d = this.validar({ ...b, tipo: m.tipo });
    this.db.run(
      `UPDATE movimentacoes SET filial_id = ?, descricao = ?, valor = ?, desconto_pct = ?, juros_pct = ?, valor_final = ?, categoria_id = ?, subcategoria_id = ?,
         observacoes = ?, forma_id = ?, conta_id = ?, vencimento = ? WHERE id = ?`,
      d.filial_id, d.descricao, d.valor, d.desconto_pct, d.juros_pct, d.valor_final, d.categoria_id, d.subcategoria_id, d.observacoes, d.forma_id, d.conta_id,
      d.vencimento, m.id);
    return { ok: true };
  }

  @Delete('movimentacoes/:id')
  excluir(@Param('id') id: string) {
    const m = this.obter(id);
    if (m.pago_em) throw new BadRequestException('Estorne o pagamento antes de excluir.');
    this.db.run('DELETE FROM movimentacoes WHERE id = ?', m.id);
    return { ok: true };
  }

  /** Dá baixa (paga ou recebe). Despesa paga em dinheiro sai do caixa aberto da filial, se houver. */
  @Patch('movimentacoes/:id/baixar')
  baixar(@Param('id') id: string, @Body() b: any) {
    const m = this.obter(id);
    if (m.pago_em) throw new BadRequestException('Este lançamento já foi baixado.');
    const data = isYmd(b?.pago_em) ? b.pago_em : hoje();
    if (data > hoje()) throw new BadRequestException('A data da baixa não pode ser futura.');
    const f = this.db.get<any>('SELECT chave FROM formas_pagamento WHERE id = ?', m.forma_id);
    const caixa = m.tipo === 'pagar' && f?.chave === 'dinheiro' && data === hoje()
      ? this.db.get<any>('SELECT id FROM caixas WHERE filial_id = ? AND fechado_em IS NULL', m.filial_id) : null;
    this.db.run('UPDATE movimentacoes SET pago_em = ?, caixa_id = ? WHERE id = ?', data, caixa?.id ?? null, m.id);
    return { ok: true, caixa: !!caixa };
  }

  @Patch('movimentacoes/:id/estornar')
  estornar(@Param('id') id: string) {
    const m = this.obter(id);
    this.db.run('UPDATE movimentacoes SET pago_em = NULL, caixa_id = NULL WHERE id = ?', m.id);
    return { ok: true };
  }
}
