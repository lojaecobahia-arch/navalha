import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Db } from './db';
import { liberados } from './plataforma.controller';
import { Atendente } from './atendente';
import { randomBytes } from 'crypto';
import { EventsGateway } from './events.gateway';
import { trocarTags } from './marketing.controller';
import { addDays, agoraLocal, pad, toMin, ymd } from './util';

const r2 = (n: number) => Math.round(n * 100) / 100;
const mesAtual = () => agoraLocal().slice(0, 7);
const fimDoMes = (m: string) => { const [a, b] = m.split('-').map(Number); return `${m}-${pad(new Date(a, b, 0).getDate())}`; };
const mesAnterior = (m: string, n = 1) => { const [a, b] = m.split('-').map(Number); const d = new Date(a, b - 1 - n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const validarMes = (m?: string) => (m && /^\d{4}-\d{2}$/.test(m) ? m : mesAtual());

/** Módulos pagos: o criador sempre passa; a barbearia só se o plano dela libera. */
function exigir(db: Db, req: any, chave: string) {
  const u = db.get<any>('SELECT criador FROM usuarios WHERE id = ?', req.user?.id);
  if (u?.criador) return;
  const l = liberados(db, db.empresaId);
  const ok = chave.startsWith('addon:') ? l.addons.find((a) => `addon:${a.chave}` === chave)?.ativo : l.modulos.find((m) => m.chave === chave)?.ativo;
  if (!ok) throw new ForbiddenException('Este recurso não faz parte do seu plano. Veja em Minha Empresa › Meu Plano.');
}

function config<T>(db: Db, chave: string, padrao: T): T {
  const v = db.get<any>('SELECT valor FROM configuracoes WHERE chave = ?', chave);
  if (!v) return padrao;
  try { const o = JSON.parse(v.valor); return Array.isArray(padrao) ? o : { ...padrao, ...o }; } catch { return padrao; }
}
function gravar(db: Db, chave: string, valor: any) {
  db.run('INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', chave, JSON.stringify(valor));
}

@Controller('modulos')
export class ModulosController {
  private atendente: Atendente;
  constructor(private db: Db, private ev: EventsGateway) {
    this.atendente = new Atendente(db, (data, novo) => ev.emit('agenda:alterada', { data, novo }));
  }

  // ───────── Margens ─────────
  @Get('margens')
  margens(@Req() req: any) {
    exigir(this.db, req, 'margens');
    const p = config(this.db, 'margens_param', { imposto_pct: 6, custos_fixos: null as number | null, insumos: {} as Record<string, number> });
    const comissao = this.db.get<any>('SELECT AVG(comissao_servico_pct) c FROM profissionais WHERE ativo = 1')!.c || 0;
    const formas = this.db.all<any>(`SELECT f.taxa_pct, COUNT(c.id) n FROM formas_pagamento f JOIN comandas c ON c.forma_pagamento = f.chave
      WHERE f.uso = 'comanda' GROUP BY f.chave, f.taxa_pct`);
    const totalN = formas.reduce((s, f) => s + f.n, 0) || 1;
    const taxa = formas.reduce((s, f) => s + f.taxa_pct * f.n, 0) / totalN;
    const hoje = agoraLocal().slice(0, 10);
    const de30 = ymd(addDays(new Date(hoje + 'T12:00'), -30));
    const vol = new Map(this.db.all<any>(`SELECT i.ref_id, SUM(i.qtd) n FROM comanda_itens i JOIN comandas c ON c.id = i.comanda_id
      WHERE i.tipo = 'servico' AND c.data BETWEEN ? AND ? GROUP BY i.ref_id`, de30, hoje).map((r) => [r.ref_id, r.n]));
    const servicos = this.db.all<any>('SELECT id, nome, preco, duracao_min FROM servicos ORDER BY nome').map((s) => {
      const insumo = Number(p.insumos[s.id] ?? 0);
      const cCom = s.preco * comissao / 100, cTaxa = s.preco * taxa / 100, cImp = s.preco * p.imposto_pct / 100;
      const mc = s.preco - cCom - cTaxa - cImp - insumo;
      const variavel = cTaxa + cImp + insumo + cCom;
      return { ...s, insumo, comissao: r2(cCom), taxa: r2(cTaxa), imposto: r2(cImp), mc: r2(mc), mc_pct: s.preco ? r2(mc / s.preco * 100) : 0,
        markup: variavel ? r2(s.preco / variavel) : null, mc_hora: s.duracao_min ? r2(mc / s.duracao_min * 60) : 0, volume: vol.get(s.id) || 0 };
    });
    // Custos fixos: média dos 3 meses fechados, sem compra de produto (é custo variável)
    const m = mesAtual();
    const de3 = `${mesAnterior(m, 3)}-01`, ate3 = fimDoMes(mesAnterior(m, 1));
    const media = (this.db.get<any>("SELECT IFNULL(SUM(valor),0) v FROM despesas WHERE vencimento BETWEEN ? AND ? AND categoria <> 'Produtos'", de3, ate3)!.v) / 3;
    const fixos = p.custos_fixos ?? r2(media);
    const fat = servicos.reduce((s, x) => s + x.preco * x.volume, 0);
    const mcTot = servicos.reduce((s, x) => s + x.mc * x.volume, 0);
    const mcPct = fat ? mcTot / fat : 0;
    const atend = servicos.reduce((s, x) => s + x.volume, 0);
    return {
      parametros: { imposto_pct: p.imposto_pct, comissao_pct: r2(comissao), taxa_pct: r2(taxa), custos_fixos: fixos, custos_fixos_media: r2(media), custos_fixos_manual: p.custos_fixos !== null },
      servicos, mes: { faturamento: r2(fat), mc: r2(mcTot), mc_pct: r2(mcPct * 100), atendimentos: atend, resultado: r2(mcTot - fixos) },
      equilibrio: { faturamento: mcPct ? r2(fixos / mcPct) : null, atendimentos: atend && mcTot ? Math.ceil(fixos / (mcTot / atend)) : null },
    };
  }

  @Put('margens')
  salvarMargens(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'margens');
    const imp = Number(b?.imposto_pct);
    if (!(imp >= 0 && imp < 50)) throw new BadRequestException('Imposto entre 0% e 50%.');
    const fixos = b?.custos_fixos === null || b?.custos_fixos === '' || b?.custos_fixos === undefined ? null : Number(b.custos_fixos);
    if (fixos !== null && !(fixos >= 0)) throw new BadRequestException('Custos fixos inválidos.');
    const ins: Record<string, number> = {};
    for (const [k, v] of Object.entries(b?.insumos || {})) { const n = Number(v); if (n < 0 || Number.isNaN(n)) throw new BadRequestException('Custo de insumo inválido.'); ins[k] = n; }
    gravar(this.db, 'margens_param', { imposto_pct: imp, custos_fixos: fixos, insumos: ins });
    return { ok: true };
  }

  // ───────── Uso do clube ─────────
  private consumo(de: string, ate: string) {
    return new Map(this.db.all<any>(`SELECT COALESCE(i.cliente_id, c.cliente_id) cliente_id, COUNT(DISTINCT c.id) visitas, IFNULL(SUM(CASE WHEN i.tipo = 'servico' THEN s.preco * i.qtd END), 0) valor
      FROM comandas c LEFT JOIN comanda_itens i ON i.comanda_id = c.id LEFT JOIN servicos s ON s.id = i.ref_id
      WHERE c.data BETWEEN ? AND ? AND COALESCE(i.cliente_id, c.cliente_id) IS NOT NULL GROUP BY COALESCE(i.cliente_id, c.cliente_id)`, de, ate).map((r) => [r.cliente_id, r]));
  }

  @Get('uso-clube')
  uso(@Req() req: any, @Query('mes') mesQ?: string) {
    exigir(this.db, req, 'uso');
    const mes = validarMes(mesQ);
    const de = `${mes}-01`, ate = fimDoMes(mes);
    const cons = this.consumo(de, ate);
    const ultima = new Map(this.db.all<any>('SELECT COALESCE(i.cliente_id, c.cliente_id) cliente_id, MAX(c.data) d FROM comandas c LEFT JOIN comanda_itens i ON i.comanda_id = c.id GROUP BY 1').map((r) => [r.cliente_id, r.d]));
    const ass = this.db.all<any>(`SELECT a.id, a.cliente_id, cl.nome cliente, cl.telefone, p.id plano_id, p.nome plano, a.valor FROM assinaturas a
      JOIN clientes cl ON cl.id = a.cliente_id JOIN planos p ON p.id = a.plano_id WHERE a.status = 'ativa' AND a.data_inicio <= ?`, ate).map((a) => {
      const c = cons.get(a.cliente_id) || { visitas: 0, valor: 0 };
      return { ...a, visitas: c.visitas, consumido: r2(c.valor), uso_pct: a.valor ? Math.round(c.valor / a.valor * 100) : 0, ultima_visita: ultima.get(a.cliente_id) || null };
    }).sort((x, y) => y.uso_pct - x.uso_pct);
    const planos = this.db.all<any>('SELECT id, nome, valor FROM planos WHERE ativo = 1 OR ativo IS NULL').map((p) => {
      const l = ass.filter((a) => a.plano_id === p.id);
      return { ...p, assinantes: l.length, visitas_media: l.length ? r2(l.reduce((s, a) => s + a.visitas, 0) / l.length) : 0,
        receita: r2(l.reduce((s, a) => s + a.valor, 0)), consumido: r2(l.reduce((s, a) => s + a.consumido, 0)) };
    });
    return {
      mes, assinantes: ass.length, receita: r2(ass.reduce((s, a) => s + a.valor, 0)), consumido: r2(ass.reduce((s, a) => s + a.consumido, 0)),
      sem_visita: ass.filter((a) => a.visitas === 0), alem: ass.filter((a) => a.consumido > a.valor),
      retencao: ass.filter((a) => a.visitas <= 1), lista: ass, planos,
    };
  }

  // ───────── Reajuste ─────────
  @Get('reajuste')
  reajuste(@Req() req: any) {
    exigir(this.db, req, 'reajuste');
    const m = mesAtual();
    const de = `${mesAnterior(m, 3)}-01`, ate = fimDoMes(mesAnterior(m, 1));
    const cons = this.consumo(de, ate);
    const regua = config(this.db, 'reajuste_regua', { desconto_alvo: 30, desconto_max: 45 });
    const planos = this.db.all<any>('SELECT id, nome, valor FROM planos ORDER BY valor').map((p) => {
      const ass = this.db.all<any>("SELECT cliente_id, valor FROM assinaturas WHERE status = 'ativa' AND plano_id = ?", p.id);
      const consumoMes = ass.length ? ass.reduce((s, a) => s + (cons.get(a.cliente_id)?.valor || 0), 0) / ass.length / 3 : 0;
      const desconto = consumoMes ? (1 - p.valor / consumoMes) * 100 : null;
      const sugerido = consumoMes ? r2(consumoMes * (1 - regua.desconto_alvo / 100)) : null;
      return { ...p, assinantes: ass.length, receita: r2(ass.reduce((s, a) => s + a.valor, 0)), consumo_mes: r2(consumoMes),
        desconto_real: desconto === null ? null : r2(desconto), sugerido,
        situacao: desconto === null ? 'sem dados' : desconto > regua.desconto_max ? 'acima da régua' : desconto > regua.desconto_alvo ? 'no limite' : 'saudável' };
    });
    return { periodo: { de, ate }, regua, planos, cenarios: config<any[]>(this.db, 'reajuste_cenarios', []) };
  }

  @Put('reajuste/regua')
  regua(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'reajuste');
    const alvo = Number(b?.desconto_alvo), max = Number(b?.desconto_max);
    if (!(alvo >= 0 && alvo < 100 && max >= alvo && max < 100)) throw new BadRequestException('O desconto máximo precisa ser maior ou igual ao alvo, abaixo de 100%.');
    gravar(this.db, 'reajuste_regua', { desconto_alvo: alvo, desconto_max: max });
    return { ok: true };
  }

  @Post('reajuste/cenarios')
  salvarCenario(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'reajuste');
    const nome = String(b?.nome || '').trim();
    if (!nome) throw new BadRequestException('Dê um nome ao cenário.');
    if (!Array.isArray(b?.planos) || !b.planos.length) throw new BadRequestException('O cenário precisa de ao menos um plano.');
    const l = config<any[]>(this.db, 'reajuste_cenarios', []);
    l.unshift({ id: Date.now(), nome, churn: Number(b.churn) || 0, planos: b.planos.map((p: any) => ({ id: Number(p.id), novo: Number(p.novo) })),
      criado_em: agoraLocal(), por: req.user?.nome || '' });
    gravar(this.db, 'reajuste_cenarios', l.slice(0, 30));
    return { ok: true };
  }

  @Delete('reajuste/cenarios/:id')
  apagarCenario(@Req() req: any, @Param('id') id: string) {
    exigir(this.db, req, 'reajuste');
    gravar(this.db, 'reajuste_cenarios', config<any[]>(this.db, 'reajuste_cenarios', []).filter((c) => String(c.id) !== id));
    return { ok: true };
  }

  // ───────── Metas ─────────
  @Get('metas')
  metas(@Req() req: any, @Query('mes') mesQ?: string) {
    exigir(this.db, req, 'metas');
    const mes = validarMes(mesQ);
    const de = `${mes}-01`, ate = fimDoMes(mes);
    const dias = Number(ate.slice(8));
    const hoje = agoraLocal().slice(0, 10);
    const cfg = config(this.db, 'metas', { valores: {} as Record<string, Record<string, number>>, premiacao: 'Bateu a meta do mês: churrasco da equipe e R$ 200 para cada profissional.' });
    const filiais = this.db.all<any>('SELECT id, nome FROM filiais ORDER BY id').map((f) => {
      const ant = mesAnterior(mes);
      const fatAnt = this.db.get<any>('SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE filial_id = ? AND data BETWEEN ? AND ?', f.id, `${ant}-01`, fimDoMes(ant))!.v;
      const meta = cfg.valores[mes]?.[f.id] ?? Math.round(fatAnt * 1.1 / 100) * 100;
      const porDia = new Map(this.db.all<any>('SELECT data, SUM(valor) v FROM transacoes WHERE filial_id = ? AND data BETWEEN ? AND ? GROUP BY data', f.id, de, ate)
        .map((r) => [r.data, r.v]));
      const serie = Array.from({ length: dias }, (_, i) => { const d = `${mes}-${pad(i + 1)}`; return { data: d, valor: r2(porDia.get(d) || 0), futuro: d > hoje }; });
      const quinzena = (q: 1 | 2) => {
        const ini = q === 1 ? 1 : 16, fim = q === 1 ? 15 : dias;
        const l = serie.slice(ini - 1, fim);
        const metaQ = r2(meta * l.length / dias);
        const feito = r2(l.reduce((s, x) => s + x.valor, 0));
        const passados = l.filter((x) => !x.futuro).length;
        const restantes = l.length - passados;
        const ritmo = passados ? feito / passados : 0;
        return { quinzena: q, de: l[0].data, ate: l[l.length - 1].data, meta: metaQ, feito, pct: metaQ ? r2(feito / metaQ * 100) : 0,
          restantes, por_dia: restantes ? r2(Math.max(0, metaQ - feito) / restantes) : 0, previsto: r2(ritmo * l.length),
          reta_final: l.slice(-5).map((x) => ({ ...x, alvo: r2(metaQ / l.length) })) };
      };
      const feito = r2(serie.reduce((s, x) => s + x.valor, 0));
      const passados = serie.filter((x) => !x.futuro).length;
      return { ...f, meta, feito, pct: meta ? r2(feito / meta * 100) : 0, previsto: passados ? r2(feito / passados * dias) : 0,
        quinzenas: [quinzena(1), quinzena(2)], serie };
    });
    return { mes, premiacao: cfg.premiacao, filiais };
  }

  @Put('metas')
  salvarMetas(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'metas');
    const mes = validarMes(b?.mes);
    const cfg = config(this.db, 'metas', { valores: {} as Record<string, Record<string, number>>, premiacao: '' });
    const v: Record<string, number> = {};
    for (const [k, n] of Object.entries(b?.valores || {})) { const x = Number(n); if (!(x > 0)) throw new BadRequestException('Meta precisa ser maior que zero.'); v[k] = x; }
    cfg.valores[mes] = v;
    if (typeof b?.premiacao === 'string') cfg.premiacao = b.premiacao.slice(0, 500);
    gravar(this.db, 'metas', cfg);
    return { ok: true };
  }

  // ───────── Carreira ─────────
  private niveis() {
    return config<any[]>(this.db, 'carreira_niveis', [
      { nome: 'Júnior', min: 0, comissao: 40 }, { nome: 'Pleno', min: 80, comissao: 45 },
      { nome: 'Sênior', min: 140, comissao: 50 }, { nome: 'Master', min: 200, comissao: 55 },
    ]).sort((a, b) => a.min - b.min);
  }

  @Get('carreira')
  carreira(@Req() req: any) {
    exigir(this.db, req, 'carreira');
    const niveis = this.niveis();
    const m = mesAtual(), ant = mesAnterior(m);
    const hoje = agoraLocal().slice(0, 10);
    const diaHoje = Number(hoje.slice(8)), diasMes = Number(fimDoMes(m).slice(8));
    const atend = (de: string, ate: string) => new Map(this.db.all<any>(`SELECT profissional_id, COUNT(*) n FROM agendamentos WHERE status = 'finalizado'
      AND substr(inicio,1,10) BETWEEN ? AND ? GROUP BY profissional_id`, de, ate).map((r) => [r.profissional_id, r.n]));
    const fat = new Map(this.db.all<any>(`SELECT i.profissional_id, SUM(i.valor_unit * i.qtd) v FROM comanda_itens i JOIN comandas c ON c.id = i.comanda_id
      WHERE i.tipo = 'servico' AND c.data BETWEEN ? AND ? GROUP BY i.profissional_id`, `${m}-01`, hoje).map((r) => [r.profissional_id, r.v]));
    const aAnt = atend(`${ant}-01`, fimDoMes(ant)), aMes = atend(`${m}-01`, hoje);
    const nivelDe = (n: number) => [...niveis].reverse().find((x) => n >= x.min) || niveis[0];
    const equipe = this.db.all<any>('SELECT id, nome, cor, filial_id, comissao_servico_pct FROM profissionais WHERE ativo = 1 ORDER BY nome').map((p) => {
      const fechado = aAnt.get(p.id) || 0, agora = aMes.get(p.id) || 0;
      const ritmo = Math.round(agora / Math.max(1, diaHoje) * diasMes);
      const atual = nivelDe(fechado), proj = nivelDe(ritmo);
      const idx = niveis.indexOf(atual), prox = niveis[idx + 1] || null;
      return { ...p, atendimentos_mes_passado: fechado, atendimentos_mes: agora, ritmo, faturamento_mes: r2(fat.get(p.id) || 0),
        nivel: atual.nome, comissao_nivel: atual.comissao, proximo: prox?.nome || null, faltam: prox ? Math.max(0, prox.min - ritmo) : 0,
        tendencia: niveis.indexOf(proj) > idx ? 'sobe' : niveis.indexOf(proj) < idx ? 'cai' : 'mantém', nivel_projetado: proj.nome,
        comissao_diferente: p.comissao_servico_pct !== atual.comissao };
    });
    return { niveis, equipe, mes: m, mes_base: ant };
  }

  @Put('carreira/niveis')
  salvarNiveis(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'carreira');
    const l = Array.isArray(b?.niveis) ? b.niveis : [];
    if (l.length < 2 || l.length > 8) throw new BadRequestException('Use de 2 a 8 níveis.');
    const n = l.map((x: any) => ({ nome: String(x.nome || '').trim(), min: Math.max(0, Math.round(Number(x.min) || 0)), comissao: Number(x.comissao) }));
    if (n.some((x: any) => !x.nome || !(x.comissao > 0 && x.comissao <= 100))) throw new BadRequestException('Cada nível precisa de nome e comissão entre 1% e 100%.');
    if (new Set(n.map((x: any) => x.min)).size !== n.length) throw new BadRequestException('Dois níveis não podem ter o mesmo mínimo de atendimentos.');
    n.sort((a: any, b: any) => a.min - b.min);
    n[0].min = 0;
    gravar(this.db, 'carreira_niveis', n);
    return { ok: true };
  }

  /** Aplica a comissão do nível atual (mês fechado) no cadastro de cada profissional. */
  @Post('carreira/aplicar')
  aplicar(@Req() req: any) {
    const c = this.carreira(req);
    let n = 0;
    this.db.tx(() => {
      for (const p of c.equipe) if (p.comissao_diferente) { this.db.run('UPDATE profissionais SET comissao_servico_pct = ? WHERE id = ?', p.comissao_nivel, p.id); n++; }
    });
    return { alterados: n };
  }

  // ───────── Indicadores ─────────
  @Get('indicadores')
  indicadores(@Req() req: any, @Query('mes') mesQ?: string) {
    exigir(this.db, req, 'indicadores');
    const mes = validarMes(mesQ);
    const calc = (m: string) => {
      const de = `${m}-01`, ate = fimDoMes(m);
      const fat = this.db.get<any>('SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE data BETWEEN ? AND ?', de, ate)!.v;
      const avulso = this.db.get<any>("SELECT IFNULL(SUM(total),0) v, COUNT(*) n FROM comandas WHERE status = 'fechada' AND data BETWEEN ? AND ?", de, ate)!;
      const at = this.db.get<any>(`SELECT COUNT(*) n, COUNT(DISTINCT cliente_id) c, SUM(CASE WHEN status = 'faltou' THEN 1 ELSE 0 END) f,
        IFNULL(SUM((julianday(fim) - julianday(inicio)) * 1440),0) min FROM agendamentos WHERE substr(inicio,1,10) BETWEEN ? AND ? AND status IN ('finalizado','chegou','faltou')`, de, ate)!;
      const novos = this.db.get<any>('SELECT COUNT(*) n FROM clientes WHERE substr(criado_em,1,10) BETWEEN ? AND ?', de, ate)!.n;
      const ant = mesAnterior(m);
      const base = this.db.all<any>(`SELECT DISTINCT cliente_id FROM agendamentos WHERE status = 'finalizado' AND substr(inicio,1,10) BETWEEN ? AND ?`, `${ant}-01`, fimDoMes(ant));
      const voltaram = base.length ? this.db.get<any>(`SELECT COUNT(DISTINCT cliente_id) n FROM agendamentos WHERE status = 'finalizado' AND substr(inicio,1,10) BETWEEN ? AND ?
        AND cliente_id IN (SELECT DISTINCT cliente_id FROM agendamentos WHERE status = 'finalizado' AND substr(inicio,1,10) BETWEEN ? AND ?)`, de, ate, `${ant}-01`, fimDoMes(ant))!.n : 0;
      // Capacidade: expediente dos profissionais ativos, de segunda a sábado
      const profs = this.db.all<any>('SELECT inicio_expediente i, fim_expediente f FROM profissionais WHERE ativo = 1');
      let diasUteis = 0;
      for (let d = new Date(de + 'T12:00'); ymd(d) <= ate; d = addDays(d, 1)) if (d.getDay() !== 0) diasUteis++;
      const cap = profs.reduce((s, p) => s + (toMin(p.f) - toMin(p.i)), 0) * diasUteis;
      return { mes: m, faturamento: r2(fat), atendimentos: at.n - (at.f || 0), faltas: at.f || 0, clientes: at.c, novos,
        ticket: avulso.n ? r2(avulso.v / avulso.n) : 0, retencao: base.length ? r2(voltaram / base.length * 100) : null,
        ocupacao: cap ? r2(at.min / cap * 100) : 0, no_show: at.n ? r2((at.f || 0) / at.n * 100) : 0 };
    };
    const serie = [5, 4, 3, 2, 1, 0].map((i) => calc(mesAnterior(mes, i)));
    const de = `${mes}-01`, ate = fimDoMes(mes);
    const profissionais = this.db.all<any>(`SELECT p.id, p.nome, p.cor, IFNULL(SUM(i.valor_unit * i.qtd),0) faturamento, COUNT(DISTINCT c.id) atendimentos,
      COUNT(DISTINCT COALESCE(i.cliente_id, c.cliente_id)) clientes FROM profissionais p LEFT JOIN comanda_itens i ON i.profissional_id = p.id
      LEFT JOIN comandas c ON c.id = i.comanda_id AND c.data BETWEEN ? AND ? WHERE p.ativo = 1 AND (c.id IS NOT NULL OR i.id IS NULL)
      GROUP BY p.id ORDER BY faturamento DESC`, de, ate).map((p) => ({ ...p, faturamento: r2(p.faturamento), ticket: p.atendimentos ? r2(p.faturamento / p.atendimentos) : 0 }));
    const hoje = agoraLocal().slice(0, 10);
    const sumiram = this.db.all<any>(`SELECT cl.id, cl.nome, cl.telefone, MAX(substr(a.inicio,1,10)) ultima, COUNT(*) visitas FROM agendamentos a JOIN clientes cl ON cl.id = a.cliente_id
      WHERE a.status = 'finalizado' GROUP BY cl.id HAVING ultima BETWEEN ? AND ? AND visitas >= 2 ORDER BY ultima DESC LIMIT 30`,
      ymd(addDays(new Date(hoje + 'T12:00'), -90)), ymd(addDays(new Date(hoje + 'T12:00'), -35)));
    return { atual: serie[serie.length - 1], anterior: serie[serie.length - 2], serie, profissionais, sumiram };
  }

  // ───────── Ao vivo ─────────
  @Get('ao-vivo')
  aoVivo(@Req() req: any) {
    exigir(this.db, req, 'aovivo');
    const agora = agoraLocal();
    const hoje = agora.slice(0, 10);
    const dHoje = new Date(hoje + 'T12:00');
    const ontem = ymd(addDays(dHoje, -1));
    const seg = ymd(addDays(dHoje, -((dHoje.getDay() + 6) % 7)));
    const periodos: [string, string, string][] = [['hoje', hoje, hoje], ['ontem', ontem, ontem], ['semana', seg, hoje], ['mes', `${hoje.slice(0, 7)}-01`, hoje]];
    const filiais = this.db.all<any>('SELECT id, nome FROM filiais ORDER BY id');
    const minAgora = toMin(agora.slice(11, 16));
    const fracao = Math.min(1, Math.max(0.05, (minAgora - 8 * 60) / (12 * 60)));
    const bloco = (de: string, ate: string, filial?: number) => {
      const f = filial ? ' AND filial_id = ' + Number(filial) : '';
      const fat = this.db.get<any>(`SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE data BETWEEN ? AND ?${f}`, de, ate)!.v;
      const com = this.db.get<any>(`SELECT COUNT(*) n, IFNULL(SUM(total),0) v FROM comandas WHERE status = 'fechada' AND data BETWEEN ? AND ?${f}`, de, ate)!;
      const ag = this.db.get<any>(`SELECT COUNT(*) n, SUM(CASE WHEN status = 'finalizado' THEN 1 ELSE 0 END) feitos, SUM(CASE WHEN status = 'faltou' THEN 1 ELSE 0 END) faltas,
        IFNULL(SUM((julianday(fim) - julianday(inicio)) * 1440),0) min FROM agendamentos WHERE substr(inicio,1,10) BETWEEN ? AND ?${f}`, de, ate)!;
      const profs = this.db.all<any>(`SELECT inicio_expediente i, fim_expediente f FROM profissionais WHERE ativo = 1${f}`);
      let dias = 0;
      for (let d = new Date(de + 'T12:00'); ymd(d) <= ate; d = addDays(d, 1)) if (d.getDay() !== 0) dias++;
      const cap = profs.reduce((s, p) => s + (toMin(p.f) - toMin(p.i)), 0) * dias;
      return { faturamento: r2(fat), comandas: com.n, ticket: com.n ? r2(com.v / com.n) : 0, agendamentos: ag.n, feitos: ag.feitos || 0, faltas: ag.faltas || 0,
        ocupacao: cap ? r2(ag.min / cap * 100) : 0 };
    };
    const res: any = {};
    for (const [k, de, ate] of periodos) res[k] = { de, ate, ...bloco(de, ate), filiais: filiais.map((f) => ({ ...f, ...bloco(de, ate, f.id) })) };
    res.hoje.projecao = r2(res.hoje.faturamento / fracao);
    res.hoje.media_mesmo_dia = r2((this.db.get<any>(`SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE data IN (?, ?, ?, ?)`,
      ...[7, 14, 21, 28].map((n) => ymd(addDays(dHoje, -n))))!.v) / 4);
    const ranking = (de: string, ate: string) => this.db.all<any>(`SELECT p.id, p.nome, p.cor, IFNULL(SUM(i.valor_unit * i.qtd),0) v, COUNT(DISTINCT c.id) n
      FROM comanda_itens i JOIN comandas c ON c.id = i.comanda_id JOIN profissionais p ON p.id = i.profissional_id
      WHERE c.data BETWEEN ? AND ? GROUP BY p.id ORDER BY v DESC`, de, ate).map((r) => ({ ...r, v: r2(r.v) }));
    const proximos = this.db.all<any>(`SELECT a.id, substr(a.inicio,12,5) hora, a.servicos, cl.nome cliente, p.nome profissional, a.status FROM agendamentos a
      JOIN clientes cl ON cl.id = a.cliente_id JOIN profissionais p ON p.id = a.profissional_id
      WHERE substr(a.inicio,1,10) = ? AND a.status IN ('agendado','chegou') ORDER BY a.inicio LIMIT 12`, hoje);
    return { agora, ...res, ranking: { hoje: ranking(hoje, hoje), semana: ranking(seg, hoje), mes: ranking(`${hoje.slice(0, 7)}-01`, hoje) }, proximos };
  }

  // ───────── Campanhas ─────────
  private empresa() {
    const d = config<any>(this.db, 'empresa_dados', {});
    return { nome: this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'empresa_nome'")?.valor || 'Navalha Barbearia', telefone: d.empresa?.telefone || '' };
  }

  private publico(tipo: string, param: number | null) {
    const hoje = agoraLocal().slice(0, 10);
    const base = 'SELECT cl.id, cl.nome, cl.telefone, cl.email FROM clientes cl';
    const tel = " AND cl.telefone IS NOT NULL AND cl.telefone <> ''";
    switch (tipo) {
      case 'todos': return this.db.all<any>(`${base} WHERE 1=1${tel} ORDER BY cl.nome`);
      case 'assinantes': return this.db.all<any>(`${base} WHERE cl.id IN (SELECT cliente_id FROM assinaturas WHERE status = 'ativa')${tel} ORDER BY cl.nome`);
      case 'sem_plano': return this.db.all<any>(`${base} WHERE cl.id NOT IN (SELECT cliente_id FROM assinaturas WHERE status = 'ativa')${tel} ORDER BY cl.nome`);
      case 'ausentes': {
        const corte = ymd(addDays(new Date(hoje + 'T12:00'), -(param || 45)));
        return this.db.all<any>(`${base} WHERE (SELECT MAX(substr(inicio,1,10)) FROM agendamentos a WHERE a.cliente_id = cl.id AND a.status = 'finalizado') < ?${tel} ORDER BY cl.nome`, corte);
      }
      case 'aniversariantes': return this.db.all<any>(`${base} WHERE substr(cl.data_nascimento,6,2) = ?${tel} ORDER BY substr(cl.data_nascimento,9,2)`, hoje.slice(5, 7));
      case 'novos': return this.db.all<any>(`${base} WHERE substr(cl.criado_em,1,10) >= ?${tel} ORDER BY cl.criado_em DESC`, ymd(addDays(new Date(hoje + 'T12:00'), -(param || 30))));
      default: throw new BadRequestException('Público inválido.');
    }
  }

  @Get('campanhas')
  campanhas(@Req() req: any) {
    exigir(this.db, req, 'addon:campanhas');
    return this.db.all<any>(`SELECT c.*, (SELECT COUNT(*) FROM campanha_envios e WHERE e.campanha_id = c.id) enviados FROM campanhas c ORDER BY c.id DESC`)
      .map((c) => ({ ...c, publico_total: this.publico(c.publico, c.parametro).length }));
  }

  @Get('campanhas/previa')
  previa(@Req() req: any, @Query('publico') p: string, @Query('parametro') par?: string) {
    exigir(this.db, req, 'addon:campanhas');
    const l = this.publico(p, par ? Number(par) : null);
    return { total: l.length, amostra: l.slice(0, 5) };
  }

  @Post('campanhas')
  criarCampanha(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'addon:campanhas');
    const nome = String(b?.nome || '').trim(), msg = String(b?.mensagem || '').trim();
    if (!nome) throw new BadRequestException('Dê um nome à campanha.');
    if (!msg) throw new BadRequestException('Escreva a mensagem.');
    const par = b?.parametro ? Number(b.parametro) : null;
    if (!this.publico(b?.publico, par).length) throw new BadRequestException('Nenhum cliente com telefone nesse público.');
    const r = this.db.run('INSERT INTO campanhas (nome, publico, parametro, mensagem, criado_em, criado_por) VALUES (?, ?, ?, ?, ?, ?)',
      nome, b.publico, par, msg.slice(0, 1000), agoraLocal(), req.user?.nome || '');
    return { id: Number(r.lastInsertRowid) };
  }

  @Get('campanhas/:id')
  campanha(@Req() req: any, @Param('id') id: string) {
    exigir(this.db, req, 'addon:campanhas');
    const c = this.db.get<any>('SELECT * FROM campanhas WHERE id = ?', Number(id));
    if (!c) throw new NotFoundException('Campanha não encontrada.');
    const env = new Map(this.db.all<any>('SELECT * FROM campanha_envios WHERE campanha_id = ?', c.id).map((e) => [e.cliente_id, e]));
    const emp = this.empresa();
    const destinos = this.publico(c.publico, c.parametro).map((cl) => ({
      ...cl, enviado_em: env.get(cl.id)?.enviado_em || null,
      mensagem: trocarTags(c.mensagem, { cliente: cl.nome, email: cl.email, empresa: emp.nome, telefone_empresa: emp.telefone }),
    }));
    return { ...c, destinos };
  }

  @Post('campanhas/:id/envios')
  marcar(@Req() req: any, @Param('id') id: string, @Body() b: { cliente_id?: number; desfazer?: boolean }) {
    exigir(this.db, req, 'addon:campanhas');
    if (!this.db.get('SELECT 1 FROM campanhas WHERE id = ?', Number(id))) throw new NotFoundException('Campanha não encontrada.');
    if (b?.desfazer) this.db.run('DELETE FROM campanha_envios WHERE campanha_id = ? AND cliente_id = ?', Number(id), Number(b.cliente_id));
    else this.db.run('INSERT OR IGNORE INTO campanha_envios (campanha_id, cliente_id, enviado_em, usuario) VALUES (?, ?, ?, ?)', Number(id), Number(b?.cliente_id), agoraLocal(), req.user?.nome || '');
    return { ok: true };
  }

  @Delete('campanhas/:id')
  apagarCampanha(@Req() req: any, @Param('id') id: string) {
    exigir(this.db, req, 'addon:campanhas');
    this.db.run('DELETE FROM campanha_envios WHERE campanha_id = ?', Number(id));
    this.db.run('DELETE FROM campanhas WHERE id = ?', Number(id));
    return { ok: true };
  }

  // ───────── Navalha IA ─────────
  private ia() { return this.atendente.config(); }

  @Get('ia')
  iaVer(@Req() req: any) {
    exigir(this.db, req, 'addon:ia');
    const meta = config<any>(this.db, 'meta_conexao', {});
    return { config: this.ia(), conectado: meta.status === 'conectado',
      conversas: this.db.all('SELECT * FROM ia_conversas ORDER BY id DESC LIMIT 30'),
      metricas: this.db.get<any>(`SELECT COUNT(*) total, SUM(CASE WHEN intencao = 'agendar' THEN 1 ELSE 0 END) agendar, SUM(CASE WHEN intencao = 'preco' THEN 1 ELSE 0 END) preco, SUM(CASE WHEN intencao = 'agendado' THEN 1 ELSE 0 END) marcados,
        SUM(CASE WHEN intencao IN ('remarcar','cancelar') THEN 1 ELSE 0 END) remarcar FROM ia_conversas`) };
  }

  @Put('ia')
  iaSalvar(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'addon:ia');
    const c = { ...this.ia(), ...(b || {}) };
    if (!String(c.nome).trim()) throw new BadRequestException('Dê um nome à assistente.');
    if (!/^\d{2}:\d{2}$/.test(c.inicio) || !/^\d{2}:\d{2}$/.test(c.fim) || c.inicio >= c.fim) throw new BadRequestException('Horário de atendimento inválido.');
    if (!['amigavel', 'formal', 'descontraido'].includes(c.tom)) throw new BadRequestException('Tom inválido.');
    if (c.link_google && !/^https?:\/\//.test(c.link_google)) throw new BadRequestException('O link do Google precisa começar com https://');
    if (c.modelo_url && !/^https?:\/\//.test(c.modelo_url)) throw new BadRequestException('O endereço do modelo local precisa começar com http://');
    if (c.ligada && config<any>(this.db, 'meta_conexao', {}).status !== 'conectado')
      throw new BadRequestException('Conecte o WhatsApp oficial em Conexão com a Meta antes de ligar a IA para os clientes. O simulador funciona sem conexão.');
    gravar(this.db, 'ia_config', c);
    return { ok: true };
  }

  /** Simulador: mesma conversa do WhatsApp. O que for confirmado aqui entra de verdade na agenda. */
  @Post('ia/simular')
  async simular(@Req() req: any, @Body() b: { mensagem?: string; telefone?: string }) {
    exigir(this.db, req, 'addon:ia');
    const msg = String(b?.mensagem || '').trim();
    if (!msg) throw new BadRequestException('Escreva uma mensagem.');
    return this.atendente.responder(String(b?.telefone || ''), msg.slice(0, 1000), 'simulador');
  }

  @Post('ia/simular/reiniciar')
  reiniciarSimulacao(@Req() req: any, @Body() b: { telefone?: string }) {
    exigir(this.db, req, 'addon:ia');
    this.atendente.reiniciar(String(b?.telefone || ''));
    return { ok: true };
  }

  // ───────── Conexão com a Meta ─────────
  @Get('meta')
  metaVer(@Req() req: any) {
    exigir(this.db, req, 'addon:ia');
    const m = config<any>(this.db, 'meta_conexao', { numero: '', phone_id: '', waba_id: '', token: '', status: 'desconectado' });
    if (!m.verify_token) { m.verify_token = randomBytes(12).toString('hex'); gravar(this.db, 'meta_conexao', m); }
    return { ...m, token: m.token ? `••••${String(m.token).slice(-4)}` : '', tem_token: !!m.token,
      app_secret: m.app_secret ? `••••${String(m.app_secret).slice(-4)}` : '', tem_app_secret: !!m.app_secret, webhook_caminho: `/api/whatsapp/webhook${this.db.empresaId === 1 ? '' : `/${this.db.empresaId}`}` };
  }

  @Put('meta')
  metaSalvar(@Req() req: any, @Body() b: any) {
    exigir(this.db, req, 'addon:ia');
    const atual = config<any>(this.db, 'meta_conexao', { status: 'desconectado' });
    const numero = String(b?.numero || '').replace(/\D/g, '');
    if (numero.length < 12) throw new BadRequestException('Número com DDI e DDD, ex.: 55 71 99999-0000.');
    if (!/^\d{6,}$/.test(String(b?.phone_id || ''))) throw new BadRequestException('Phone Number ID: só números, como aparece no painel da Meta.');
    if (!/^\d{6,}$/.test(String(b?.waba_id || ''))) throw new BadRequestException('WhatsApp Business Account ID: só números.');
    const token = b?.token && !String(b.token).startsWith('••••') ? String(b.token).trim() : atual.token;
    if (!token) throw new BadRequestException('Cole o token de acesso permanente.');
    const app_secret = b?.app_secret && !String(b.app_secret).startsWith('••••') ? String(b.app_secret).trim() : atual.app_secret || '';
    gravar(this.db, 'meta_conexao', { numero, phone_id: String(b.phone_id), waba_id: String(b.waba_id), token, app_secret,
      verify_token: atual.verify_token || randomBytes(12).toString('hex'), status: 'não testado' });
    return { ok: true };
  }

  @Post('meta/testar')
  async metaTestar(@Req() req: any) {
    exigir(this.db, req, 'addon:ia');
    const m = config<any>(this.db, 'meta_conexao', {});
    if (!m.token || !m.phone_id) throw new BadRequestException('Salve os dados da conexão antes de testar.');
    let status = 'erro', detalhe = '';
    try {
      const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(m.phone_id)}?fields=display_phone_number,verified_name,quality_rating`,
        { headers: { Authorization: `Bearer ${m.token}` }, signal: AbortSignal.timeout(10000) });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok) { status = 'conectado'; detalhe = `${j.verified_name || ''} · ${j.display_phone_number || ''}${j.quality_rating ? ` · qualidade ${j.quality_rating}` : ''}`; }
      else detalhe = j?.error?.message || `A Meta respondeu ${r.status}.`;
    } catch (e: any) { detalhe = `Sem resposta da Meta: ${e?.message || e}`; }
    gravar(this.db, 'meta_conexao', { ...m, status, detalhe, testado_em: agoraLocal() });
    return { status, detalhe };
  }
}
