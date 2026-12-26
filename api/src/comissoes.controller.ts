import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Profissional } from './auth';
import { Db } from './db';
import { addDays, agoraLocal, isYmd, ymd } from './util';

const r2 = (v: number) => Math.round(v * 100) / 100;
export const TIPOS = ['servicos', 'pote', 'produtos'] as const;
type Tipo = (typeof TIPOS)[number];
const NOME_TIPO: Record<Tipo, string> = { servicos: 'serviços comanda', pote: 'pote', produtos: 'produtos' };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export type Param = {
  periodo: 'mes'; dia_inicio: number; pagamento: Record<Tipo, number>; vales_de: Tipo; pote_pct: number;
  contas: Record<string, Partial<Record<Tipo, number | null>>>;
};
const PADRAO: Param = { periodo: 'mes', dia_inicio: 1, pagamento: { servicos: 5, pote: 5, produtos: 5 }, vales_de: 'servicos', pote_pct: 40, contas: {} };

const data = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const br = (s: string) => s.split('-').reverse().join('/');

/** Período "mês" que termina no mês (ano, mes0), começando no dia de início escolhido. */
export function periodoDoMes(ano: number, mes0: number, diaInicio: number) {
  if (diaInicio <= 1) return { de: ymd(new Date(ano, mes0, 1)), ate: ymd(new Date(ano, mes0 + 1, 0)) };
  return { de: ymd(new Date(ano, mes0 - 1, diaInicio)), ate: ymd(new Date(ano, mes0, diaInicio - 1)) };
}

/** Primeiro dia `dia` depois do fim do período; sábado/domingo vão para a segunda. */
export function diaDePagamento(ate: string, dia: number) {
  const fim = data(ate);
  let d = new Date(fim.getFullYear(), fim.getMonth(), Math.min(dia, new Date(fim.getFullYear(), fim.getMonth() + 1, 0).getDate()));
  if (d <= fim) d = new Date(fim.getFullYear(), fim.getMonth() + 1, Math.min(dia, new Date(fim.getFullYear(), fim.getMonth() + 2, 0).getDate()));
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  return ymd(d);
}

@Controller('comissoes')
export class ComissoesController {
  constructor(private db: Db) {}

  private param(): Param {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'comissoes_param'")?.valor;
    const p = v ? JSON.parse(v) : {};
    return { ...PADRAO, ...p, pagamento: { ...PADRAO.pagamento, ...(p.pagamento || {}) }, contas: p.contas || {} };
  }

  // ───────────── Parametrização ─────────────
  @Get('parametros')
  verParametros() {
    const p = this.param();
    const hoje = new Date();
    return {
      parametros: p,
      proxima: this.mesesFechados(p)[0] ?? null,
      filiais: this.db.all('SELECT id, nome FROM filiais ORDER BY nome'),
      contas: this.db.all('SELECT id, nome, banco FROM contas_bancarias WHERE ativo = 1 ORDER BY nome'),
      hoje: ymd(hoje),
    };
  }

  @Put('parametros')
  salvarParametros(@Body() b: any) {
    const dia = Number(b?.dia_inicio);
    if (!Number.isInteger(dia) || dia < 1 || dia > 28) throw new BadRequestException('O mês começa num dia de 1 a 28.');
    const pagamento = {} as Record<Tipo, number>;
    for (const t of TIPOS) {
      const d = Number(b?.pagamento?.[t]);
      if (!Number.isInteger(d) || d < 1 || d > 30) throw new BadRequestException(`O dia de pagamento de ${NOME_TIPO[t]} deve ser de 1 a 30.`);
      pagamento[t] = d;
    }
    if (!TIPOS.includes(b?.vales_de)) throw new BadRequestException('Escolha de qual pagamento saem os vales.');
    const pote = Number(b?.pote_pct);
    if (!(pote >= 0 && pote <= 100)) throw new BadRequestException('O pote deve ser de 0% a 100% da receita das assinaturas.');
    const contas: Param['contas'] = {};
    for (const [filial, porTipo] of Object.entries(b?.contas || {})) {
      if (!this.db.get('SELECT 1 FROM filiais WHERE id = ?', Number(filial))) continue;
      contas[filial] = {};
      for (const t of TIPOS) {
        const c = (porTipo as any)?.[t];
        if (c == null || c === '') { contas[filial][t] = null; continue; }
        if (!this.db.get('SELECT 1 FROM contas_bancarias WHERE id = ?', Number(c))) throw new BadRequestException('Conta bancária não encontrada.');
        contas[filial][t] = Number(c);
      }
    }
    const p: Param = { periodo: 'mes', dia_inicio: dia, pagamento, vales_de: b.vales_de, pote_pct: r2(pote), contas };
    this.db.run("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('comissoes_param', ?)", JSON.stringify(p));
    return { ok: true };
  }

  /** Últimos 12 períodos já encerrados que ainda não têm comissão enviada. */
  private mesesFechados(p = this.param()) {
    const hoje = ymd(new Date());
    const enviados = new Set(this.db.all<any>("SELECT de || '|' || ate k FROM comissao_fechamentos WHERE status = 'enviado'").map((x) => x.k));
    const out: { de: string; ate: string; rotulo: string }[] = [];
    const base = new Date();
    for (let i = 0; i < 14 && out.length < 12; i++) {
      const ref = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const per = periodoDoMes(ref.getFullYear(), ref.getMonth(), p.dia_inicio);
      if (per.ate >= hoje || enviados.has(`${per.de}|${per.ate}`)) continue;
      out.push({ ...per, rotulo: `${MESES[ref.getMonth()]} de ${ref.getFullYear()}` });
    }
    return out;
  }

  @Get('meses')
  meses() {
    return this.mesesFechados();
  }

  // ───────────── Cálculo ─────────────
  private calcular(de: string, ate: string, p: Param) {
    const profs = this.db.all<any>('SELECT id, nome, filial_id, comissao_servico_pct, comissao_produto_pct FROM profissionais WHERE ativo = 1 ORDER BY nome');
    // Valor líquido: o desconto pesa só no item em que foi dado
    const itens = this.db.all<any>(
      `SELECT i.profissional_id, i.tipo, SUM(i.qtd * i.valor_unit - i.desconto) v
       FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id
       WHERE co.status = 'fechada' AND i.profissional_id IS NOT NULL AND substr(COALESCE(co.fechada_em, co.data), 1, 10) BETWEEN ? AND ?
       GROUP BY i.profissional_id, i.tipo`, de, ate);
    // Comanda clube: serviço pago à parte por quem era assinante no dia
    const clube = this.db.all<any>(
      `SELECT i.profissional_id, SUM(i.qtd * i.valor_unit - i.desconto) v
       FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id
       WHERE co.status = 'fechada' AND i.tipo = 'servico' AND substr(COALESCE(co.fechada_em, co.data), 1, 10) BETWEEN ? AND ?
         AND EXISTS (SELECT 1 FROM assinaturas a WHERE a.cliente_id = COALESCE(i.cliente_id, co.cliente_id) AND a.data_inicio <= substr(COALESCE(co.fechada_em, co.data), 1, 10)
           AND (a.cancelada_em IS NULL OR substr(a.cancelada_em, 1, 10) >= substr(COALESCE(co.fechada_em, co.data), 1, 10)))
       GROUP BY i.profissional_id`, de, ate);
    const fichas = this.db.all<any>(
      `SELECT profissional_id, COUNT(*) n FROM agendamentos WHERE com_plano = 1 AND status = 'finalizado' AND substr(inicio, 1, 10) BETWEEN ? AND ?
       GROUP BY profissional_id`, de, ate);
    const receita = this.db.get<any>("SELECT COALESCE(SUM(valor), 0) v FROM transacoes WHERE tipo = 'assinatura' AND data BETWEEN ? AND ?", de, ate)!.v;
    const potePct = p.pote_pct;
    const poteTotal = r2((receita * potePct) / 100);
    const totalFichas = fichas.reduce((s, f) => s + f.n, 0);
    const linhas = profs.map((pr) => {
      const base = (t: string) => r2(itens.find((i) => i.profissional_id === pr.id && i.tipo === t)?.v || 0);
      const f = fichas.find((x) => x.profissional_id === pr.id)?.n || 0;
      const sb = base('servico'), pb = base('produto');
      return {
        profissional_id: pr.id, servicos_base: sb, servicos: r2((sb * pr.comissao_servico_pct) / 100),
        clube: r2(((clube.find((x) => x.profissional_id === pr.id)?.v || 0) * pr.comissao_servico_pct) / 100),
        produtos_base: pb, produtos: r2((pb * pr.comissao_produto_pct) / 100),
        fichas: f, pote: totalFichas ? r2((poteTotal * f) / totalFichas) : 0,
      };
    });
    return { linhas, receita: r2(receita), potePct };
  }

  // ───────────── Fechamentos ─────────────
  @Post('fechamentos')
  gerar(@Body() b: any, @Req() req: any) {
    const { de, ate } = b || {};
    if (!isYmd(de) || !isYmd(ate)) throw new BadRequestException('Escolha o período.');
    if (de > ate) throw new BadRequestException('A data inicial é depois da final.');
    if (ate >= ymd(new Date())) throw new BadRequestException('Só dá para gerar comissão de período que já terminou.');
    if (this.db.get("SELECT 1 FROM comissao_fechamentos WHERE status = 'enviado' AND de <= ? AND ate >= ?", ate, de))
      throw new BadRequestException('Já existe comissão enviada que cobre parte deste período.');
    const calc = this.calcular(de, ate, this.param());
    let id = 0;
    this.db.tx(() => {
      // Recalcular mantém o mesmo rascunho, com os vales, descontos e bônus já lançados
      const dados = [req?.user?.nome || null, calc.receita, calc.potePct, agoraLocal()];
      id = this.db.get<any>("SELECT id FROM comissao_fechamentos WHERE status = 'rascunho' AND de = ? AND ate = ?", de, ate)?.id
        ?? Number(this.db.run('INSERT INTO comissao_fechamentos (de, ate) VALUES (?, ?)', de, ate).lastInsertRowid);
      this.db.run('UPDATE comissao_fechamentos SET criado_por = ?, pote_receita = ?, pote_pct = ?, criado_em = ? WHERE id = ?', ...dados, id);
      this.db.run('DELETE FROM comissao_linhas WHERE fechamento_id = ?', id);
      for (const l of calc.linhas)
        this.db.run(`INSERT INTO comissao_linhas (fechamento_id, profissional_id, servicos_base, servicos, clube, produtos_base, produtos, fichas, pote)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, l.profissional_id, l.servicos_base, l.servicos, l.clube, l.produtos_base, l.produtos, l.fichas, l.pote);
      // Ajuste de quem foi desativado depois: mantém a linha para o valor não sumir do total
      this.db.run(`INSERT INTO comissao_linhas (fechamento_id, profissional_id) SELECT DISTINCT fechamento_id, profissional_id FROM comissao_ajustes
                   WHERE fechamento_id = ? AND profissional_id NOT IN (SELECT profissional_id FROM comissao_linhas WHERE fechamento_id = ?)`, id, id);
    });
    return { id };
  }

  private totais(id: number) {
    const linhas = this.db.all<any>(
      `SELECT l.*, p.nome profissional, p.filial_id, fi.nome filial FROM comissao_linhas l JOIN profissionais p ON p.id = l.profissional_id
       LEFT JOIN filiais fi ON fi.id = p.filial_id WHERE l.fechamento_id = ? ORDER BY p.nome`, id);
    const ajustes = this.db.all<any>(
      `SELECT a.*, p.nome profissional FROM comissao_ajustes a JOIN profissionais p ON p.id = a.profissional_id WHERE a.fechamento_id = ? ORDER BY a.id`, id);
    const sinal = (a: any) => (a.tipo === 'bonus' ? a.valor : -a.valor);
    const comAjuste = linhas.map((l) => {
      const meus = ajustes.filter((a) => a.profissional_id === l.profissional_id);
      const porTipo = {} as Record<Tipo, number>;
      for (const t of TIPOS) porTipo[t] = r2(l[t] + meus.filter((a) => a.sai_de === t).reduce((s, a) => s + sinal(a), 0));
      return { ...l, ajustes: r2(meus.reduce((s, a) => s + sinal(a), 0)), liquido: porTipo, total: r2(TIPOS.reduce((s, t) => s + porTipo[t], 0)) };
    });
    return { linhas: comAjuste, ajustes, total: r2(comAjuste.reduce((s, l) => s + l.total, 0)) };
  }

  @Get('fechamentos')
  listar() {
    return this.db.all<any>('SELECT * FROM comissao_fechamentos ORDER BY de DESC, id DESC').map((f) => {
      const pag = this.db.get<any>('SELECT COUNT(*) n, SUM(pago_em IS NOT NULL) pagos FROM movimentacoes WHERE comissao_id = ?', f.id)!;
      const t = this.totais(f.id);
      return { ...f, total: t.total, profissionais: t.linhas.length, contas: pag.n, pagas: pag.pagos || 0 };
    });
  }

  @Get('fechamentos/:id')
  ver(@Param('id') id: string) {
    const f = this.db.get<any>('SELECT * FROM comissao_fechamentos WHERE id = ?', Number(id));
    if (!f) throw new NotFoundException('Fechamento não encontrado.');
    const pagamentos = this.db.all('SELECT id, descricao, valor_final, vencimento, pago_em FROM movimentacoes WHERE comissao_id = ? ORDER BY vencimento, descricao', f.id);
    const p = this.param(), t = this.totais(f.id);
    const semConta = [...new Map(t.linhas.map((l) => [l.filial_id, l.filial]))].flatMap(([fid, nome]) => TIPOS.filter((k) => !p.contas[String(fid)]?.[k]
      && t.linhas.some((l) => l.filial_id === fid && l.liquido[k] > 0)).map((k) => `${nome} (${NOME_TIPO[k][0].toUpperCase()}${NOME_TIPO[k].slice(1)})`));
    return { ...f, ...t, sem_conta: semConta, pagamentos, vales_de: p.vales_de,
      pagamento: Object.fromEntries(TIPOS.map((t) => [t, diaDePagamento(f.ate, p.pagamento[t])])),
      profissionais: this.db.all('SELECT id, nome FROM profissionais WHERE ativo = 1 ORDER BY nome') };
  }

  private rascunho(id: string) {
    const f = this.db.get<any>('SELECT * FROM comissao_fechamentos WHERE id = ?', Number(id));
    if (!f) throw new NotFoundException('Fechamento não encontrado.');
    if (f.status !== 'rascunho') throw new BadRequestException('Este fechamento já foi enviado e não pode mais ser alterado.');
    return f;
  }

  @Post('fechamentos/:id/ajustes')
  ajustar(@Param('id') id: string, @Body() b: any) {
    const f = this.rascunho(id);
    if (!['vale', 'desconto', 'bonus'].includes(b?.tipo)) throw new BadRequestException('Escolha vale, desconto ou bônus.');
    const valor = r2(Number(b?.valor));
    if (!(valor > 0)) throw new BadRequestException('Informe um valor maior que zero.');
    if (!this.db.get('SELECT 1 FROM profissionais WHERE id = ?', Number(b?.profissional_id))) throw new BadRequestException('Escolha o profissional.');
    const sai = b?.sai_de || this.param().vales_de;
    if (!TIPOS.includes(sai)) throw new BadRequestException('Escolha de qual pagamento sai.');
    if (!this.db.get('SELECT 1 FROM comissao_linhas WHERE fechamento_id = ? AND profissional_id = ?', f.id, Number(b.profissional_id)))
      this.db.run('INSERT INTO comissao_linhas (fechamento_id, profissional_id) VALUES (?, ?)', f.id, Number(b.profissional_id));
    this.db.run('INSERT INTO comissao_ajustes (fechamento_id, profissional_id, tipo, valor, descricao, sai_de) VALUES (?, ?, ?, ?, ?, ?)',
      f.id, Number(b.profissional_id), b.tipo, valor, b.descricao ? String(b.descricao).trim() || null : null, sai);
    return { ok: true };
  }

  @Delete('fechamentos/:id/ajustes/:aid')
  removerAjuste(@Param('id') id: string, @Param('aid') aid: string) {
    const f = this.rascunho(id);
    const r = this.db.run('DELETE FROM comissao_ajustes WHERE id = ? AND fechamento_id = ?', Number(aid), f.id);
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }

  @Delete('fechamentos/:id')
  descartar(@Param('id') id: string) {
    const f = this.rascunho(id);
    this.db.run('DELETE FROM comissao_fechamentos WHERE id = ?', f.id);
    return { ok: true };
  }

  /** Confere e envia: gera uma conta a pagar por profissional e tipo (serviços, pote, produtos) no Financeiro. */
  @Post('fechamentos/:id/enviar')
  enviar(@Param('id') id: string) {
    const f = this.rascunho(id);
    const { linhas } = this.totais(f.id);
    if (!linhas.some((l) => l.total > 0)) throw new BadRequestException('Não há comissão a pagar neste fechamento.');
    for (const l of linhas) for (const t of TIPOS)
      if (l.liquido[t] < 0) throw new BadRequestException(`Os descontos de ${l.profissional} passam do valor de ${NOME_TIPO[t]}. Ajuste antes de enviar.`);
    const p = this.param();
    const cat = this.db.get<any>("SELECT id FROM categorias_financeiras WHERE tipo = 'pagar' AND pai_id IS NULL AND nome = 'Comissões' ORDER BY ativo DESC, id LIMIT 1")?.id ?? null;
    const periodo = `${br(f.de)} a ${br(f.ate)}`;
    this.db.tx(() => {
      for (const l of linhas) {
        const filial = this.db.get<any>('SELECT filial_id FROM profissionais WHERE id = ?', l.profissional_id)!.filial_id;
        for (const t of TIPOS) {
          const v = l.liquido[t];
          if (v <= 0) continue;
          this.db.run(`INSERT INTO movimentacoes (filial_id, tipo, descricao, valor, valor_final, categoria_id, observacoes, vencimento, conta_id, comissao_id)
                       VALUES (?, 'pagar', ?, ?, ?, ?, ?, ?, ?, ?)`,
            filial, `Comissão ${NOME_TIPO[t]} – ${l.profissional}`, v, v, cat, `Fechamento de comissões ${periodo}`,
            diaDePagamento(f.ate, p.pagamento[t]), p.contas[String(filial)]?.[t] ?? null, f.id);
        }
      }
      this.db.run("UPDATE comissao_fechamentos SET status = 'enviado', enviado_em = ? WHERE id = ?", agoraLocal(), f.id);
    });
    return { ok: true };
  }

  // ───────────── O que o próprio profissional vê ─────────────
  @Profissional()
  @Get('minhas')
  minhas(@Req() req: any, @Query('mes') m?: string) {
    // O profissional vem do login, nunca da tela
    const p = this.db.get<any>('SELECT * FROM profissionais WHERE id = ? AND ativo = 1', Number(req.user.profissional_id) || 0);
    if (!p) throw new ForbiddenException('Este acesso não está ligado a um profissional ativo.');
    const dia = ymd(new Date()), mes = /^\d{4}-\d{2}$/.test(m || '') ? m! : dia.slice(0, 7);
    const itens = this.db.all<any>(
      `SELECT i.id, co.id comanda, COALESCE(co.fechada_em, co.data) quando, i.tipo, i.descricao, i.qtd, i.qtd * i.valor_unit - i.desconto valor, cl.nome cliente
       FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id LEFT JOIN clientes cl ON cl.id = COALESCE(i.cliente_id, co.cliente_id)
       WHERE co.status = 'fechada' AND i.profissional_id = ? AND substr(COALESCE(co.fechada_em, co.data), 1, 7) = ? ORDER BY quando DESC, i.id DESC`, p.id, mes)
      .map((i) => { const pct = i.tipo === 'servico' ? p.comissao_servico_pct : p.comissao_produto_pct; return { ...i, valor: r2(i.valor), pct, comissao: r2((i.valor * pct) / 100) }; });
    const total = (l: any[]) => r2(['servico', 'produto'].reduce((s, t) => {
      const doTipo = l.filter((i) => i.tipo === t);
      return s + (doTipo.length ? r2((doTipo.reduce((x, i) => x + i.valor, 0) * doTipo[0].pct) / 100) : 0);
    }, 0));
    const gorjeta = (quando: string) => r2(this.db.get<any>("SELECT COALESCE(SUM(gorjeta), 0) v FROM comandas WHERE status = 'fechada' AND gorjeta_prof_id = ? AND fechada_em LIKE ?", p.id, `${quando}%`)!.v);
    const fechamentos = this.db.all<any>("SELECT id, de, ate FROM comissao_fechamentos WHERE status = 'enviado' ORDER BY de DESC LIMIT 12").flatMap((f) => {
      const l = this.totais(f.id).linhas.find((x) => x.profissional_id === p.id);
      return l ? [{ ...f, servicos: l.servicos, pote: l.pote, produtos: l.produtos, ajustes: l.ajustes, total: l.total }] : [];
    });
    const hoje = total(this.db.all<any>(
      `SELECT i.tipo, i.qtd * i.valor_unit - i.desconto valor, CASE i.tipo WHEN 'servico' THEN ? ELSE ? END pct FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id
       WHERE co.status = 'fechada' AND i.profissional_id = ? AND substr(COALESCE(co.fechada_em, co.data), 1, 10) = ?`, p.comissao_servico_pct, p.comissao_produto_pct, p.id, dia));
    return { profissional: p.nome, mes, comissao: { hoje, mes: total(itens) }, gorjetas: { hoje: gorjeta(dia), mes: gorjeta(mes) }, itens, fechamentos };
  }

  // ───────────── Ranking ─────────────
  @Get('ranking')
  ranking(@Query('fechamento') fid?: string) {
    const fechamentos = this.db.all<any>('SELECT id, de, ate, status FROM comissao_fechamentos ORDER BY de DESC, id DESC');
    if (!fechamentos.length) return { fechamentos, atual: null, linhas: [] };
    const atual = fechamentos.find((x) => x.id === Number(fid)) || fechamentos[0];
    // Só o que foi produzido: vales, descontos e bônus ficam fora do ranking
    const fichas = this.db.get<any>('SELECT SUM(fichas) n FROM comissao_linhas WHERE fechamento_id = ?', atual.id)?.n || 0;
    const receita = this.db.get<any>('SELECT pote_receita v FROM comissao_fechamentos WHERE id = ?', atual.id)!.v;
    const linhas = this.totais(atual.id).linhas.map((l) => ({
      profissional_id: l.profissional_id, profissional: l.profissional, filial_id: l.filial_id, filial: l.filial,
      assinatura: l.pote, comanda: l.servicos, produtos: l.produtos, total: r2(l.pote + l.servicos + l.produtos),
      servicos_bruto: l.servicos_base, produtos_bruto: l.produtos_base, assinatura_bruta: fichas ? r2((receita * l.fichas) / fichas) : 0,
    }));
    return { fechamentos, atual, linhas };
  }
}
