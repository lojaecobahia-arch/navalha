import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { descontoPromocao } from './marketing.controller';
import { Db } from './db';
import { EventsGateway } from './events.gateway';
import { addDays, isYmd, pad, ymd } from './util';

export const agora = () => { const d = new Date(); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const hoje = () => ymd(new Date());
/** Data e hora com segundos (YYYY-MM-DDTHH:MM:SS). */
export const agoraSeg = () => `${agora()}:${pad(new Date().getSeconds())}`;
export const dinheiro = (v: any, campo = 'valor') => {
  const n = Math.round(Number(v) * 100) / 100;
  if (!Number.isFinite(n) || n <= 0) throw new BadRequestException(`Informe um ${campo} maior que zero.`);
  return n;
};
export const filialDe = (f: any) => Number(f) || 1;

/* ------------------------------------------------------------------ Comandas */
@Controller('comandas')
export class ComandasController {
  constructor(private db: Db, private ev: EventsGateway) {}

  private recalcular(id: number) {
    const t = this.db.get<any>('SELECT COALESCE(SUM(qtd * valor_unit), 0) t FROM comanda_itens WHERE comanda_id = ?', id)!.t;
    this.db.run('UPDATE comandas SET total = ? WHERE id = ?', Math.round(t * 100) / 100, id);
  }
  private aberta(id: string | number) {
    const c = this.db.get<any>('SELECT * FROM comandas WHERE id = ?', Number(id));
    if (!c) throw new NotFoundException('Comanda não encontrada.');
    if (c.status !== 'aberta') throw new BadRequestException('Esta comanda já foi fechada.');
    return c;
  }

  @Get()
  listar(@Query('status') s?: string, @Query('filial') f?: string) {
    const p: any[] = [filialDe(f)];
    if (s) p.push(s);
    return this.db.all(
      `SELECT co.*, c.nome cliente, (SELECT COUNT(*) FROM comanda_itens i WHERE i.comanda_id = co.id) itens,
         (SELECT COUNT(DISTINCT i.cliente_id) FROM comanda_itens i WHERE i.comanda_id = co.id AND i.cliente_id IS NOT co.cliente_id) outros
       FROM comandas co LEFT JOIN clientes c ON c.id = co.cliente_id
       WHERE co.filial_id = ? ${s ? 'AND co.status = ?' : ''} ORDER BY co.status = 'aberta' DESC, co.data DESC, co.id DESC`, ...p);
  }

  /** Horários do cliente, de hoje em diante, que ainda não têm comanda: a Nova comanda começa por eles. */
  @Get('agendamentos/:cliente')
  semComanda(@Param('cliente') cliente: string, @Query('filial') f?: string) {
    return this.db.all(
      `SELECT a.id, a.inicio, a.servicos, p.nome profissional FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id
       WHERE a.cliente_id = ? AND a.filial_id = ? AND a.comanda_id IS NULL AND a.status NOT IN ('faltou', 'cancelado') AND a.inicio >= ? ORDER BY a.inicio LIMIT 20`,
      Number(cliente), filialDe(f), hoje());
  }

  @Get(':id')
  detalhe(@Param('id') id: string) {
    const c = this.db.get<any>(`SELECT co.*, c.nome cliente, c.telefone, pg.nome gorjeta_profissional FROM comandas co LEFT JOIN clientes c ON c.id = co.cliente_id
      LEFT JOIN profissionais pg ON pg.id = co.gorjeta_prof_id WHERE co.id = ?`, Number(id));
    if (!c) throw new NotFoundException();
    c.itens = this.db.all(
      `SELECT i.*, COALESCE(i.cliente_id, co.cliente_id) cliente_id, cl.nome cliente, p.nome profissional FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id
       LEFT JOIN profissionais p ON p.id = i.profissional_id LEFT JOIN clientes cl ON cl.id = COALESCE(i.cliente_id, co.cliente_id) WHERE i.comanda_id = ? ORDER BY i.id`, c.id);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    c.comissoes = this.db.all<any>(
      `SELECT p.id, p.nome, p.comissao_servico_pct sp, p.comissao_produto_pct pp, SUM(CASE WHEN i.tipo = 'servico' THEN i.qtd * i.valor_unit - i.desconto ELSE 0 END) s,
         SUM(CASE WHEN i.tipo = 'produto' THEN i.qtd * i.valor_unit - i.desconto ELSE 0 END) pr
       FROM comanda_itens i JOIN profissionais p ON p.id = i.profissional_id WHERE i.comanda_id = ? GROUP BY p.id ORDER BY MIN(i.id)`, c.id)
      .map((x) => ({ id: x.id, nome: x.nome, servicos: r2(x.s), servicos_pct: x.sp, produtos: r2(x.pr), produtos_pct: x.pp, comissao: r2(r2((x.s * x.sp) / 100) + r2((x.pr * x.pp) / 100)) }));
    c.agendamentos = this.db.all('SELECT a.id, a.inicio, a.cliente_id, cl.nome cliente FROM agendamentos a LEFT JOIN clientes cl ON cl.id = a.cliente_id WHERE a.comanda_id = ? ORDER BY a.inicio', c.id);
    c.pagamentos = this.db.all('SELECT forma_pagamento forma, SUM(valor) valor FROM transacoes WHERE comanda_id = ? GROUP BY forma_pagamento ORDER BY MIN(id)', c.id);
    return c;
  }

  @Post()
  criar(@Body() b: any) {
    const cliente = b?.cliente_id ? Number(b.cliente_id) : null;
    if (cliente && !this.db.get('SELECT id FROM clientes WHERE id = ?', cliente)) throw new BadRequestException('Cliente não encontrado.');
    const itens = this.conferirProdutos(b?.itens, filialDe(b?.filial_id), b?.profissional_id);
    const r = this.db.run('INSERT INTO comandas (filial_id, cliente_id, data) VALUES (?, ?, ?)', filialDe(b?.filial_id), cliente, hoje());
    for (const i of itens) this.addItem(String(r.lastInsertRowid), i);
    this.ev.emit('agenda:alterada', { data: hoje() });
    return { id: Number(r.lastInsertRowid) };
  }

  /** Produtos da Nova comanda. Confere todos antes de gravar, para um erro não deixar comanda pela metade. */
  conferirProdutos(itens: any, filial: number, profissional?: any) {
    if (itens === undefined) return [];
    if (!Array.isArray(itens) || itens.length > 100) throw new BadRequestException('Lista de produtos inválida.');
    const prof = profissional ? Number(profissional) : null;
    if (prof && !this.db.get('SELECT 1 FROM profissionais WHERE id = ? AND filial_id = ?', prof, filial)) throw new BadRequestException('O profissional não é desta filial.');
    return itens.map((i) => {
      const qtd = Number(i?.qtd);
      if (!this.db.get('SELECT 1 FROM produtos WHERE id = ? AND filial_id = ?', Number(i?.ref_id), filial)) throw new BadRequestException('Produto não encontrado nesta filial.');
      if (!Number.isInteger(qtd) || qtd < 1 || qtd > 9999) throw new BadRequestException('Informe a quantidade do produto.');
      return { tipo: 'produto', ref_id: Number(i.ref_id), qtd, profissional_id: prof, ...(i.valor_unit !== undefined && { valor_unit: dinheiro(i.valor_unit, 'preço') }) };
    });
  }

  @Post(':id/itens')
  addItem(@Param('id') id: string, @Body() b: any) {
    const c = this.aberta(id);
    const qtd = Math.max(1, Math.floor(Number(b?.qtd) || 1));
    let desc: string, preco: number;
    if (b?.tipo === 'servico') {
      const s = this.db.get<any>('SELECT * FROM servicos WHERE id = ?', Number(b.ref_id));
      if (!s) throw new BadRequestException('Serviço não encontrado.');
      desc = s.nome; preco = s.preco;
      const promo = descontoPromocao(this.db, s.id); // promoção do dia (Marketing › Promoções)
      if (promo) { preco = Math.max(0, Math.round((s.preco - promo) * 100) / 100); desc = `${s.nome} (promoção)`; }
    } else if (b?.tipo === 'produto') {
      const p = this.db.get<any>('SELECT * FROM produtos WHERE id = ?', Number(b.ref_id));
      if (!p) throw new BadRequestException('Produto não encontrado.');
      desc = p.nome; preco = p.preco;
    } else throw new BadRequestException('Escolha um serviço ou produto.');
    if (b.valor_unit !== undefined && b.valor_unit !== '') preco = dinheiro(b.valor_unit, 'preço');
    const prof = b.profissional_id ? Number(b.profissional_id) : null;
    const cliente = b.cliente_id && Number(b.cliente_id) !== c.cliente_id ? Number(b.cliente_id) : null;
    if (cliente && !this.db.get('SELECT 1 FROM clientes WHERE id = ?', cliente)) throw new BadRequestException('Cliente não encontrado.');
    this.db.run('INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit, profissional_id, criado_em, cliente_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      c.id, b.tipo, Number(b.ref_id), desc, qtd, preco, prof, agoraSeg(), cliente);
    this.recalcular(c.id);
    if (b.tipo === 'produto') this.ev.emit('bar:alterado', { filial: c.filial_id });
    return this.detalhe(String(c.id));
  }

  @Delete(':id/itens/:item')
  delItem(@Param('id') id: string, @Param('item') item: string) {
    const c = this.aberta(id);
    const i = this.db.get<any>('SELECT * FROM comanda_itens WHERE id = ? AND comanda_id = ?', Number(item), c.id);
    if (!i) throw new NotFoundException();
    this.db.run('DELETE FROM comanda_itens WHERE id = ?', i.id);
    // Saiu o último item de um cliente adicionado: o horário dele volta a ficar sem comanda
    if (i.cliente_id && !this.db.get('SELECT 1 FROM comanda_itens WHERE comanda_id = ? AND cliente_id = ?', c.id, i.cliente_id))
      this.db.run('UPDATE agendamentos SET comanda_id = NULL WHERE comanda_id = ? AND cliente_id = ?', c.id, i.cliente_id);
    this.recalcular(c.id);
    this.ev.emit('bar:alterado', { filial: c.filial_id });
    return this.detalhe(String(c.id));
  }

  /**
   * Fecha a comanda: precisa de caixa aberto, baixa estoque e lança as entradas no financeiro.
   * Recebe `pagamentos` [{ forma, valor }] e `descontos` [{ item_id, valor }]; o totem manda só `forma_pagamento`, que paga tudo.
   * `gorjeta` { valor, forma, profissional_id } é opcional e fica fora do total, das transações e do dinheiro esperado no caixa.
   */
  @Patch(':id/fechar')
  fechar(@Param('id') id: string, @Body() b: any) {
    const c = this.aberta(id);
    const caixa = this.db.get<any>('SELECT * FROM caixas WHERE filial_id = ? AND fechado_em IS NULL', c.filial_id);
    if (!caixa) throw new BadRequestException('Abra o caixa antes de receber a comanda (Caixa → Fechamento de caixa).');
    if (b?.caixa_id && Number(b.caixa_id) !== caixa.id) throw new BadRequestException('Este caixa já foi fechado. Atualize a página e escolha o caixa aberto.');
    if (!b?.pagamentos && Number(b?.desconto)) throw new BadRequestException('A tela mudou. Atualize a página para dar desconto.');
    const cent = (v: any) => Math.round(Number(v) * 100);
    const itens = this.db.all<any>('SELECT * FROM comanda_itens WHERE comanda_id = ?', c.id).map((i) => ({ ...i, bruto: cent(i.qtd * i.valor_unit), desc: 0 }));
    if (!itens.length) throw new BadRequestException('A comanda não tem itens.');
    for (const d of Array.isArray(b?.descontos) ? b.descontos : []) {
      const i = itens.find((x) => x.id === Number(d?.item_id));
      if (!i) throw new BadRequestException('Um item com desconto saiu da comanda. Atualize a página.');
      i.desc = cent(d.valor);
      if (!(i.desc >= 0 && i.desc <= i.bruto)) throw new BadRequestException(`O desconto de ${i.descricao} é maior que o valor do item.`);
    }
    const bruto = itens.reduce((s, i) => s + i.bruto, 0), desconto = itens.reduce((s, i) => s + i.desc, 0), liquido = bruto - desconto;

    const pags: { forma: string; valor: number }[] = (Array.isArray(b?.pagamentos) ? b.pagamentos : [{ forma: b?.forma_pagamento, valor: liquido / 100 }])
      .map((p: any) => ({ forma: String(p?.forma || ''), valor: cent(p?.valor) }));
    for (const p of pags) {
      if (!this.db.get("SELECT 1 FROM formas_pagamento WHERE uso = 'comanda' AND ativo = 1 AND chave = ?", p.forma)) throw new BadRequestException('Escolha a forma de pagamento.');
      if (!(p.valor > 0) && liquido > 0) throw new BadRequestException('Informe o valor de cada forma de pagamento.');
    }
    const pago = pags.reduce((s, p) => s + p.valor, 0);
    if (pago !== liquido) throw new BadRequestException(`Os pagamentos somam R$ ${(pago / 100).toFixed(2).replace('.', ',')}, mas o total da comanda é R$ ${(liquido / 100).toFixed(2).replace('.', ',')}.`);
    const gorjeta = b?.gorjeta?.valor ? cent(b.gorjeta.valor) : 0;
    if (!(gorjeta >= 0)) throw new BadRequestException('Informe um valor de gorjeta válido.');
    let gProf: number | null = null;
    if (gorjeta) {
      if (!this.db.get("SELECT 1 FROM formas_pagamento WHERE uso = 'comanda' AND ativo = 1 AND chave = ?", String(b.gorjeta.forma || ''))) throw new BadRequestException('Escolha a forma de pagamento da gorjeta.');
      const profs = [...new Set(itens.filter((i) => i.profissional_id).map((i) => i.profissional_id as number))];
      gProf = Number(b.gorjeta.profissional_id) || (profs.length === 1 ? profs[0] : 0);
      if (!profs.includes(gProf)) throw new BadRequestException(gProf ? 'A gorjeta precisa ser de um profissional que está na comanda.' : 'Escolha quem recebe a gorjeta.');
    }
    const principal = [...pags].sort((x, y) => y.valor - x.valor)[0]?.forma ?? null; // o detalhe de cada forma fica nas transações

    this.db.tx(() => {
      const falta: Record<string, number> = { servico: 0, produto: 0 };
      for (const i of itens) falta[i.tipo] += i.bruto - i.desc;
      // Cada pagamento cobre primeiro os serviços e depois os produtos, para a soma por forma e por categoria fechar no centavo
      for (const p of pags) for (const tipo of ['servico', 'produto']) {
        const v = Math.min(p.valor, falta[tipo]);
        if (v <= 0) continue;
        p.valor -= v; falta[tipo] -= v;
        this.db.run(`INSERT INTO transacoes (filial_id, data, valor, tipo, descricao, forma_pagamento, categoria, comanda_id, caixa_id)
                     VALUES (?, ?, ?, 'avulso', ?, ?, ?, ?, ?)`,
          c.filial_id, hoje(), v / 100, `Comanda #${c.id}`, p.forma, tipo === 'produto' ? 'Produtos' : 'Serviços', c.id, caixa.id);
      }
      for (const i of itens) {
        if (i.tipo === 'produto') this.db.run('UPDATE produtos SET estoque_atual = estoque_atual - ? WHERE id = ?', i.qtd, i.ref_id);
        if (i.desc) this.db.run('UPDATE comanda_itens SET desconto = ? WHERE id = ?', i.desc / 100, i.id);
      }
      this.db.run("UPDATE comandas SET status = 'fechada', total = ?, desconto = ?, forma_pagamento = ?, fechada_em = ?, gorjeta = ?, gorjeta_forma = ?, gorjeta_prof_id = ? WHERE id = ?",
        bruto / 100, desconto / 100, principal, agora(), gorjeta / 100, gorjeta ? String(b.gorjeta.forma) : null, gProf, c.id);
    });
    this.ev.emit('agenda:alterada', { data: hoje() });
    return { ok: true, recebido: liquido / 100 };
  }

  /** Reabre uma comanda recebida num caixa que ainda está aberto: desfaz o recebimento e devolve o estoque. */
  @Patch(':id/reabrir')
  reabrir(@Param('id') id: string) {
    const c = this.db.get<any>('SELECT * FROM comandas WHERE id = ?', Number(id));
    if (!c) throw new NotFoundException('Comanda não encontrada.');
    if (c.status !== 'fechada') throw new BadRequestException('Esta comanda já está aberta.');
    const cx = this.db.get<any>('SELECT cx.* FROM transacoes t JOIN caixas cx ON cx.id = t.caixa_id WHERE t.comanda_id = ? LIMIT 1', c.id);
    if (!cx || cx.fechado_em) throw new BadRequestException('Só dá para reabrir comandas de um caixa que ainda está aberto.');
    this.db.tx(() => {
      this.db.run('DELETE FROM transacoes WHERE comanda_id = ?', c.id);
      for (const i of this.db.all<any>("SELECT * FROM comanda_itens WHERE comanda_id = ? AND tipo = 'produto'", c.id))
        this.db.run('UPDATE produtos SET estoque_atual = estoque_atual + ? WHERE id = ?', i.qtd, i.ref_id);
      this.db.run('UPDATE comanda_itens SET desconto = 0 WHERE comanda_id = ?', c.id);
      this.db.run("UPDATE comandas SET status = 'aberta', desconto = 0, forma_pagamento = NULL, fechada_em = NULL, gorjeta = 0, gorjeta_forma = NULL, gorjeta_prof_id = NULL WHERE id = ?", c.id);
    });
    this.ev.emit('agenda:alterada', { data: hoje() });
    return { ok: true };
  }

  @Delete(':id')
  cancelar(@Param('id') id: string) {
    const c = this.aberta(id);
    this.db.run('UPDATE agendamentos SET comanda_id = NULL WHERE comanda_id = ?', c.id); // o SQLite pode reusar o número
    this.db.run('DELETE FROM comandas WHERE id = ?', c.id);
    this.ev.emit('agenda:alterada', { data: hoje() });
    this.ev.emit('bar:alterado', { filial: c.filial_id });
    return { ok: true };
  }
}

/* ------------------------------------------------------------------ Bar / Cozinha */
@Controller('bar')
export class BarController {
  constructor(private db: Db, private ev: EventsGateway) {}

  /** Produtos lançados em comandas que ainda não foram entregues ao cliente, do mais antigo ao mais novo. */
  @Get()
  pendentes(@Query('filial') f: string) {
    return this.db.all(
      `SELECT i.id, i.qtd, i.descricao, COALESCE(i.criado_em, co.data) criado_em, co.id comanda_id, c.nome cliente, p.nome profissional
       FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id
       LEFT JOIN clientes c ON c.id = co.cliente_id LEFT JOIN profissionais p ON p.id = i.profissional_id
       WHERE i.tipo = 'produto' AND i.entregue_em IS NULL AND co.filial_id = ?
       ORDER BY COALESCE(i.criado_em, co.data), i.id`, filialDe(f));
  }

  @Patch(':id/entregar')
  entregar(@Param('id') id: string) {
    const i = this.db.get<any>(
      "SELECT i.*, co.filial_id FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id WHERE i.id = ? AND i.tipo = 'produto'", Number(id));
    if (!i) throw new NotFoundException('Pedido não encontrado.');
    if (i.entregue_em) throw new BadRequestException('Este pedido já foi entregue.');
    this.db.run('UPDATE comanda_itens SET entregue_em = ? WHERE id = ?', agoraSeg(), i.id);
    this.ev.emit('bar:alterado', { filial: i.filial_id });
    return { ok: true };
  }
}

/* ------------------------------------------------------------------ Caixa */
@Controller('caixa')
export class CaixaController {
  constructor(private db: Db) {}

  resumo(caixa: any) {
    const porForma = this.db.all<any>(
      'SELECT forma_pagamento forma, SUM(valor) total, COUNT(*) n FROM transacoes WHERE caixa_id = ? GROUP BY forma_pagamento', caixa.id);
    const movimentos = this.db.all<any>('SELECT * FROM caixa_movimentos WHERE caixa_id = ? ORDER BY id', caixa.id);
    const despesasDinheiro = this.db.get<any>(
      "SELECT COALESCE(SUM(m.valor_final),0) v FROM movimentacoes m JOIN formas_pagamento f ON f.id = m.forma_id WHERE m.caixa_id = ? AND m.tipo = 'pagar' AND f.chave = 'dinheiro'", caixa.id)!.v;
    const soma = (t: string) => movimentos.filter((m) => m.tipo === t).reduce((s, m) => s + m.valor, 0);
    const entradasDinheiro = porForma.find((f) => f.forma === 'dinheiro')?.total || 0;
    const esperado = caixa.saldo_inicial + entradasDinheiro + soma('suprimento') - soma('sangria') - despesasDinheiro;
    const recebimentos = this.db.all<any>(
      `SELECT t.id, t.valor, t.forma_pagamento, t.descricao, t.categoria, co.fechada_em hora, c.nome cliente
       FROM transacoes t LEFT JOIN comandas co ON co.id = t.comanda_id LEFT JOIN clientes c ON c.id = co.cliente_id
       WHERE t.caixa_id = ? ORDER BY t.id DESC`, caixa.id);
    return {
      ...caixa,
      porForma,
      totalEntradas: porForma.reduce((s, f) => s + f.total, 0),
      movimentos,
      recebimentos,
      sangrias: soma('sangria'),
      suprimentos: soma('suprimento'),
      despesasDinheiro,
      esperadoDinheiro: Math.round(esperado * 100) / 100,
    };
  }

  @Get('atual')
  atual(@Query('filial') f: string) {
    const c = this.db.get<any>('SELECT * FROM caixas WHERE filial_id = ? AND fechado_em IS NULL', filialDe(f));
    return { caixa: c ? this.resumo(c) : null };
  }

  /** Gorjetas de hoje e do mês, por profissional e forma de pagamento. */
  @Get('gorjetas')
  gorjetas(@Query('filial') f: string) {
    const dia = hoje();
    return this.db.all(
      `SELECT co.gorjeta_prof_id id, COALESCE(p.nome, '—') nome, co.gorjeta_forma forma, ROUND(SUM(co.gorjeta), 2) mes,
         ROUND(SUM(CASE WHEN substr(co.fechada_em, 1, 10) = ? THEN co.gorjeta ELSE 0 END), 2) hoje
       FROM comandas co LEFT JOIN profissionais p ON p.id = co.gorjeta_prof_id
       WHERE co.gorjeta > 0 AND co.filial_id = ? AND substr(co.fechada_em, 1, 7) = ? GROUP BY co.gorjeta_prof_id, co.gorjeta_forma ORDER BY nome, forma`,
      dia, filialDe(f), dia.slice(0, 7));
  }

  @Post('abrir')
  abrir(@Body() b: any, @Req() req: any) {
    const filial = filialDe(b?.filial_id);
    if (this.db.get('SELECT id FROM caixas WHERE filial_id = ? AND fechado_em IS NULL', filial)) throw new BadRequestException('Já existe um caixa aberto nesta filial.');
    const inicial = Math.max(0, Math.round((Number(b?.saldo_inicial) || 0) * 100) / 100);
    const r = this.db.run('INSERT INTO caixas (filial_id, aberto_em, aberto_por, saldo_inicial) VALUES (?, ?, ?, ?)', filial, agora(), req.user?.nome, inicial);
    return { id: Number(r.lastInsertRowid) };
  }

  private caixaAberto(f: any) {
    const c = this.db.get<any>('SELECT * FROM caixas WHERE filial_id = ? AND fechado_em IS NULL', filialDe(f));
    if (!c) throw new BadRequestException('Não há caixa aberto.');
    return c;
  }

  @Post('movimentos')
  movimento(@Body() b: any) {
    const c = this.caixaAberto(b?.filial_id);
    if (!['sangria', 'suprimento'].includes(b?.tipo)) throw new BadRequestException('Tipo inválido.');
    const v = dinheiro(b.valor);
    if (b.tipo === 'sangria' && v > this.resumo(c).esperadoDinheiro) throw new BadRequestException('A sangria é maior que o dinheiro em caixa.');
    this.db.run('INSERT INTO caixa_movimentos (caixa_id, tipo, valor, motivo, criado_em) VALUES (?, ?, ?, ?, ?)', c.id, b.tipo, v, b.motivo || null, agora());
    return { ok: true };
  }

  @Post('fechar')
  fechar(@Body() b: any, @Req() req: any) {
    const c = this.caixaAberto(b?.filial_id);
    const informado = Number(b?.saldo_informado);
    if (!Number.isFinite(informado) || informado < 0) throw new BadRequestException('Informe o dinheiro contado na gaveta.');
    const abertas = this.db.get<any>("SELECT COUNT(*) n FROM comandas WHERE filial_id = ? AND status = 'aberta' AND data = ?", c.filial_id, hoje())!.n;
    if (abertas && !b.ignorarComandas) throw new BadRequestException(`Há ${abertas} comanda(s) aberta(s) de hoje. Receba ou cancele antes de fechar.`);
    const esperado = this.resumo(c).esperadoDinheiro;
    this.db.run('UPDATE caixas SET fechado_em = ?, fechado_por = ?, saldo_esperado = ?, saldo_informado = ?, observacao = ? WHERE id = ?',
      agora(), req.user?.nome, esperado, Math.round(informado * 100) / 100, b.observacao || null, c.id);
    return { ok: true, esperado, informado, diferenca: Math.round((informado - esperado) * 100) / 100 };
  }

  /** Histórico de caixas: caixas abertos no período (abertos e fechados), opcionalmente de um operador. */
  @Get('lista')
  lista(@Query('filial') f: string, @Query('de') de: string, @Query('ate') ate: string, @Query('operador') op?: string) {
    if (!isYmd(de) || !isYmd(ate)) throw new BadRequestException('Informe a data inicial e a final.');
    if (de > ate) throw new BadRequestException('A data inicial é depois da final.');
    const p: any[] = [filialDe(f), de, ate];
    if (op) p.push(op);
    return this.db.all(
      `SELECT * FROM caixas WHERE filial_id = ? AND substr(aberto_em, 1, 10) BETWEEN ? AND ? ${op ? 'AND aberto_por = ?' : ''}
       ORDER BY aberto_em DESC`, ...p);
  }

  @Get('operadores')
  operadores(@Query('filial') f: string) {
    return this.db.all<any>('SELECT DISTINCT aberto_por nome FROM caixas WHERE filial_id = ? AND aberto_por IS NOT NULL ORDER BY 1', filialDe(f)).map((r) => r.nome);
  }

  /** Comandas recebidas num caixa, com cliente, profissionais, horário, total e forma de pagamento. */
  @Get(':id/comandas')
  comandasDoCaixa(@Param('id') id: string) {
    const cx = this.db.get<any>('SELECT * FROM caixas WHERE id = ?', Number(id));
    if (!cx) throw new NotFoundException('Caixa não encontrado.');
    const comandas = this.db.all(
      `SELECT co.id, co.fechada_em, co.forma_pagamento, REPLACE(GROUP_CONCAT(DISTINCT COALESCE(fp.nome, t.forma_pagamento)), ',', ' + ') forma, c.nome cliente, SUM(t.valor) total,
         (SELECT REPLACE(GROUP_CONCAT(DISTINCT p.nome), ',', ', ') FROM comanda_itens i JOIN profissionais p ON p.id = i.profissional_id WHERE i.comanda_id = co.id) profissional
       FROM transacoes t JOIN comandas co ON co.id = t.comanda_id LEFT JOIN clientes c ON c.id = co.cliente_id
       LEFT JOIN (SELECT chave, MAX(nome) nome FROM formas_pagamento WHERE uso = 'comanda' GROUP BY chave) fp ON fp.chave = t.forma_pagamento
       WHERE t.caixa_id = ? GROUP BY co.id ORDER BY co.fechada_em, co.id`, cx.id);
    return { caixa: cx, comandas };
  }

  @Get('historico')
  historico(@Query('filial') f: string) {
    return this.db.all<any>(
      `SELECT cx.*, (SELECT COALESCE(SUM(valor),0) FROM transacoes t WHERE t.caixa_id = cx.id) entradas
       FROM caixas cx WHERE filial_id = ? AND fechado_em IS NOT NULL ORDER BY aberto_em DESC LIMIT 60`, filialDe(f))
      .map((c) => ({ ...c, diferenca: Math.round(((c.saldo_informado ?? 0) - (c.saldo_esperado ?? 0)) * 100) / 100 }));
  }
}
