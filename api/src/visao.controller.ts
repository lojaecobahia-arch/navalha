import { Controller, Get, Query } from '@nestjs/common';
import { Db } from './db';
import { addDays, agoraLocal, pad, toMin, ymd } from './util';

const r2 = (n: number) => Math.round((n || 0) * 100) / 100;
const pct = (a: number, b: number) => (b ? r2(((a - b) / b) * 100) : null);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * Visão do Dono: a tela de abertura. Junta numa página só o que o dono olha primeiro:
 * como está o mês contra o mês passado (até o mesmo dia), o dia de hoje, o clube, as unidades,
 * a equipe e o que precisa de atenção.
 */
@Controller('visao-dono')
export class VisaoController {
  constructor(private db: Db) {}

  @Get()
  visao(@Query('filial') f?: string) {
    const filial = Number(f) || 0; // 0 = todas as unidades
    const fil = filial ? ' AND filial_id = ' + filial : '';
    const agora = agoraLocal();
    const hoje = agora.slice(0, 10);
    const [ano, mes] = hoje.split('-').map(Number);
    const dia = Number(hoje.slice(8, 10));
    const diasMes = new Date(ano, mes, 0).getDate();
    const ini = `${ano}-${pad(mes)}-01`;
    const pm = new Date(ano, mes - 2, 1);
    const iniAnt = ymd(pm);
    const diasAnt = new Date(pm.getFullYear(), pm.getMonth() + 1, 0).getDate();
    const fimAntMesmoDia = `${iniAnt.slice(0, 8)}${pad(Math.min(dia, diasAnt))}`;

    const fat = (de: string, ate: string) => this.db.get<any>(`SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE data BETWEEN ? AND ?${fil}`, de, ate)!.v;
    const porCat = (de: string, ate: string) => this.db.all<any>(`SELECT categoria, IFNULL(SUM(valor),0) v FROM transacoes WHERE data BETWEEN ? AND ?${fil} GROUP BY categoria`, de, ate);
    const comandas = (de: string, ate: string) => this.db.get<any>(`SELECT COUNT(*) n, (SELECT COUNT(DISTINCT COALESCE(i.cliente_id, co.cliente_id)) FROM comandas co LEFT JOIN comanda_itens i ON i.comanda_id = co.id
      WHERE co.status = 'fechada' AND co.data BETWEEN ? AND ?${fil}) c FROM comandas WHERE status = 'fechada' AND data BETWEEN ? AND ?${fil}`, de, ate, de, ate)!;
    const despesas = (de: string, ate: string) => this.db.get<any>(`SELECT IFNULL(SUM(valor),0) v FROM despesas WHERE vencimento BETWEEN ? AND ?${fil}`, de, ate)!.v;
    const atend = (de: string, ate: string) => this.db.get<any>(`SELECT COUNT(*) n, SUM(CASE WHEN status = 'faltou' THEN 1 ELSE 0 END) faltas
      FROM agendamentos WHERE substr(inicio,1,10) BETWEEN ? AND ?${fil}`, de, ate)!;

    // ── Indicadores do mês (até hoje) contra o mês passado até o mesmo dia
    const fMes = fat(ini, hoje), fAnt = fat(iniAnt, fimAntMesmoDia), fAntTotal = fat(iniAnt, `${iniAnt.slice(0, 8)}${pad(diasAnt)}`);
    const cMes = comandas(ini, hoje), cAnt = comandas(iniAnt, fimAntMesmoDia);
    const dMes = despesas(ini, hoje), dAnt = despesas(iniAnt, fimAntMesmoDia);
    const aMes = atend(ini, hoje), aAnt = atend(iniAnt, fimAntMesmoDia);
    // Ticket da comanda: só o que passa no caixa (serviços e produtos avulsos), sem a mensalidade do clube
    const avulso = (de: string, ate: string) => this.db.get<any>(`SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE tipo = 'avulso' AND data BETWEEN ? AND ?${fil}`, de, ate)!.v;
    const ticket = cMes.n ? avulso(ini, hoje) / cMes.n : 0, ticketAnt = cAnt.n ? avulso(iniAnt, fimAntMesmoDia) / cAnt.n : 0;
    const projecao = dia ? (fMes / dia) * diasMes : 0;

    const ativas = this.db.get<any>("SELECT COUNT(*) n, IFNULL(SUM(valor),0) mrr FROM assinaturas WHERE status IN ('ativa','inadimplente')")!;
    const inad = this.db.get<any>("SELECT COUNT(*) n, IFNULL(SUM(valor),0) v FROM assinaturas WHERE status = 'inadimplente'")!;
    const novas = this.db.get<any>('SELECT COUNT(*) n FROM assinaturas WHERE data_inicio BETWEEN ? AND ?', ini, hoje)!.n;
    const canceladas = this.db.get<any>('SELECT COUNT(*) n FROM assinaturas WHERE substr(cancelada_em,1,10) BETWEEN ? AND ?', ini, hoje)!.n;

    // Ocupação do mês: minutos agendados ÷ minutos de expediente dos dias já passados
    const profs = this.db.all<any>(`SELECT id, inicio_expediente i, fim_expediente f FROM profissionais WHERE ativo = 1${fil}`);
    const capDia = profs.reduce((s, p) => s + toMin(p.f) - toMin(p.i), 0);
    const ocupadoMin = this.db.get<any>(`SELECT IFNULL(SUM((julianday(fim) - julianday(inicio)) * 1440),0) m FROM agendamentos
      WHERE status <> 'faltou' AND substr(inicio,1,10) BETWEEN ? AND ?${fil}`, ini, hoje)!.m;
    const ocupacao = capDia && dia ? r2((ocupadoMin / (capDia * dia)) * 100) : 0;

    const indicadores = {
      faturamento: { v: r2(fMes), ant: r2(fAnt), var: pct(fMes, fAnt) },
      projecao: { v: r2(projecao), mes_passado: r2(fAntTotal), var: pct(projecao, fAntTotal) },
      resultado: { v: r2(fMes - dMes), ant: r2(fAnt - dAnt), despesas: r2(dMes), margem: fMes ? r2(((fMes - dMes) / fMes) * 100) : 0 },
      ticket: { v: r2(ticket), ant: r2(ticketAnt), var: pct(ticket, ticketAnt) },
      clientes: { v: cMes.c, ant: cAnt.c, var: pct(cMes.c, cAnt.c) },
      atendimentos: { v: aMes.n - (aMes.faltas || 0), ant: aAnt.n - (aAnt.faltas || 0), var: pct(aMes.n - (aMes.faltas || 0), aAnt.n - (aAnt.faltas || 0)),
        faltas: aMes.faltas || 0, no_show: aMes.n ? r2(((aMes.faltas || 0) / aMes.n) * 100) : 0 },
      assinantes: { v: ativas.n, mrr: r2(ativas.mrr), novas, canceladas, inadimplentes: inad.n, inadimplencia: r2(inad.v) },
      ocupacao,
    };

    // ── Hoje
    const agHoje = this.db.all<any>(`SELECT a.status, a.inicio, a.servicos, c.nome cliente, p.nome prof FROM agendamentos a
      JOIN clientes c ON c.id = a.cliente_id JOIN profissionais p ON p.id = a.profissional_id
      WHERE substr(a.inicio,1,10) = ?${filial ? ' AND a.filial_id = ' + filial : ''} ORDER BY a.inicio`, hoje);
    const agoraHm = `${hoje}T${agora.slice(11, 16)}`;
    const hojeBloco = {
      faturamento: r2(fat(hoje, hoje)),
      agendamentos: agHoje.length,
      atendidos: agHoje.filter((a) => a.status === 'finalizado' || a.status === 'chegou').length,
      faltas: agHoje.filter((a) => a.status === 'faltou').length,
      restantes: agHoje.filter((a) => a.status === 'agendado' && a.inicio >= agoraHm).length,
      proximo: agHoje.find((a) => a.status === 'agendado' && a.inicio >= agoraHm) || null,
      caixa_aberto: !!this.db.get(`SELECT id FROM caixas WHERE fechado_em IS NULL${fil}`),
    };

    // ── Mês atual dia a dia e de onde veio cada valor
    const porDia = new Map(this.db.all<any>(`SELECT data, SUM(valor) v FROM transacoes WHERE data BETWEEN ? AND ?${fil} GROUP BY data`, ini, hoje).map((x) => [x.data, x.v]));
    // A comanda não guarda o agendamento: vale como atendimento se algum cliente dela tinha horário no mesmo dia e unidade
    const daAgenda = `SELECT c.id FROM comandas c LEFT JOIN comanda_itens i ON i.comanda_id = c.id
      JOIN agendamentos a ON a.cliente_id = COALESCE(i.cliente_id, c.cliente_id) AND a.filial_id = c.filial_id AND substr(a.inicio,1,10) = c.data AND a.status <> 'faltou'`;
    const origens = Object.fromEntries(this.db.all<any>(`SELECT CASE WHEN tipo = 'assinatura' THEN 'Assinaturas' WHEN comanda_id IN (${daAgenda}) THEN 'Atendimentos' ELSE 'Comandas e avulsos' END o, SUM(valor) v
      FROM transacoes WHERE data BETWEEN ? AND ?${fil} GROUP BY o`, ini, hoje).map((x) => [x.o, x.v]));
    const diario = {
      dias: Array.from({ length: dia }, (_, i) => { const d = `${ini.slice(0, 8)}${pad(i + 1)}`; return { data: d, v: r2(porDia.get(d) || 0) }; }),
      avulsas: this.db.get<any>(`SELECT COUNT(*) n FROM comandas WHERE status = 'fechada' AND data BETWEEN ? AND ?${fil} AND id NOT IN (${daAgenda})`, ini, hoje)!.n,
      origens: ['Atendimentos', 'Comandas e avulsos', 'Assinaturas'].map((nome) => ({ nome, v: r2(origens[nome]), pct: fMes ? r2(((origens[nome] || 0) / fMes) * 100) : 0 })),
    };

    // ── 12 meses por categoria
    const serie: any[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(ano, mes - 1 - i, 1);
      const m = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      const fim = `${m}-${pad(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())}`;
      const cats = Object.fromEntries(porCat(`${m}-01`, fim).map((x) => [x.categoria, r2(x.v)]));
      serie.push({ mes: m, rotulo: `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, assinaturas: cats['Assinaturas'] || 0,
        servicos: cats['Serviços'] || 0, produtos: cats['Produtos'] || 0, parcial: m === hoje.slice(0, 7) });
    }
    const mix = porCat(ini, hoje).map((x) => ({ categoria: x.categoria, v: r2(x.v), pct: fMes ? r2((x.v / fMes) * 100) : 0 })).sort((a, b) => b.v - a.v);

    // ── Unidades e equipe
    const unidades = this.db.all<any>('SELECT id, nome FROM filiais ORDER BY id').filter((u) => !filial || u.id === filial).map((u) => {
      const v = this.db.get<any>('SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE filial_id = ? AND data BETWEEN ? AND ?', u.id, ini, hoje)!.v;
      const va = this.db.get<any>('SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE filial_id = ? AND data BETWEEN ? AND ?', u.id, iniAnt, fimAntMesmoDia)!.v;
      const n = this.db.get<any>("SELECT COUNT(*) n FROM comandas WHERE status = 'fechada' AND filial_id = ? AND data BETWEEN ? AND ?", u.id, ini, hoje)!.n;
      const av = this.db.get<any>("SELECT IFNULL(SUM(valor),0) v FROM transacoes WHERE tipo = 'avulso' AND filial_id = ? AND data BETWEEN ? AND ?", u.id, ini, hoje)!.v;
      return { id: u.id, nome: u.nome, faturamento: r2(v), var: pct(v, va), comandas: n, ticket: n ? r2(av / n) : 0 };
    });
    const equipe = this.db.all<any>(`SELECT p.id, p.nome, p.cor,
        (SELECT IFNULL(SUM(i.valor_unit * i.qtd),0) FROM comanda_itens i JOIN comandas c ON c.id = i.comanda_id
          WHERE i.profissional_id = p.id AND c.status = 'fechada' AND c.data BETWEEN ? AND ?) v,
        (SELECT COUNT(*) FROM agendamentos a WHERE a.profissional_id = p.id AND a.status IN ('finalizado','chegou') AND substr(a.inicio,1,10) BETWEEN ? AND ?) n
      FROM profissionais p WHERE p.ativo = 1${filial ? ' AND p.filial_id = ' + filial : ''} ORDER BY v DESC`, ini, hoje, ini, hoje)
      .map((p) => ({ id: p.id, nome: p.nome, cor: p.cor, faturamento: r2(p.v), atendimentos: p.n }));

    // ── Precisa da sua atenção
    const em7 = ymd(addDays(new Date(hoje + 'T12:00'), 7));
    const pagar = this.db.get<any>(`SELECT COUNT(*) n, IFNULL(SUM(valor),0) v FROM despesas WHERE pago_em IS NULL AND vencimento <= ?${fil}`, em7)!;
    const vencidas = this.db.get<any>(`SELECT COUNT(*) n, IFNULL(SUM(valor),0) v FROM despesas WHERE pago_em IS NULL AND vencimento < ?${fil}`, hoje)!;
    const estoque = this.db.get<any>(`SELECT COUNT(*) n FROM produtos WHERE estoque_atual <= estoque_minimo${fil}`)!.n;
    const sumidos = this.db.get<any>(`SELECT COUNT(*) n FROM (SELECT cliente_id, MAX(substr(inicio,1,10)) u, COUNT(*) q FROM agendamentos
      WHERE status IN ('finalizado','chegou') GROUP BY cliente_id HAVING q >= 2 AND u BETWEEN ? AND ?)`,
      ymd(addDays(new Date(hoje + 'T12:00'), -90)), ymd(addDays(new Date(hoje + 'T12:00'), -35)))!.n;
    const atencao: { tipo: string; titulo: string; detalhe: string; link: string; nivel: 'alto' | 'medio' }[] = [];
    if (vencidas.n) atencao.push({ tipo: 'pagar', titulo: `${vencidas.n} conta(s) vencida(s)`, detalhe: `R$ ${vencidas.v.toFixed(2).replace('.', ',')} em aberto`, link: '/financeiro/contas-pagar', nivel: 'alto' });
    if (pagar.n - vencidas.n > 0) atencao.push({ tipo: 'pagar', titulo: `${pagar.n - vencidas.n} conta(s) vencem em 7 dias`, detalhe: `R$ ${(pagar.v - vencidas.v).toFixed(2).replace('.', ',')}`, link: '/financeiro/contas-pagar', nivel: 'medio' });
    if (inad.n) atencao.push({ tipo: 'inadimplentes', titulo: `${inad.n} assinante(s) inadimplente(s)`, detalhe: `R$ ${inad.v.toFixed(2).replace('.', ',')} por mês em risco`, link: '/assinaturas/inadimplentes', nivel: 'alto' });
    if (canceladas) atencao.push({ tipo: 'cancelamentos', titulo: `${canceladas} cancelamento(s) no mês`, detalhe: `${novas} assinatura(s) nova(s) no mesmo período`, link: '/assinaturas/ativas', nivel: canceladas > novas ? 'alto' : 'medio' });
    if (estoque) atencao.push({ tipo: 'estoque', titulo: `${estoque} produto(s) com estoque baixo`, detalhe: 'No mínimo ou abaixo dele', link: '/gestao/estoque/atual', nivel: 'medio' });
    if (sumidos) atencao.push({ tipo: 'sumidos', titulo: `${sumidos} cliente(s) pararam de vir`, detalhe: 'Vinham com frequência e sumiram há 35 a 90 dias', link: '/gestao/clientes/recompras', nivel: 'medio' });
    if (indicadores.atendimentos.no_show > 8) atencao.push({ tipo: 'faltas', titulo: `Faltas em ${indicadores.atendimentos.no_show}% dos horários`, detalhe: `${aMes.faltas} faltas no mês`, link: '/agenda', nivel: 'medio' });
    if (!hojeBloco.caixa_aberto && agHoje.length) atencao.push({ tipo: 'caixa', titulo: 'Caixa fechado com agenda no dia', detalhe: 'Abra o caixa para receber as comandas', link: '/caixa/fechamento', nivel: 'medio' });

    return {
      data: hoje, dia, dias_mes: diasMes, mes_rotulo: `${MESES[mes - 1]}/${ano}`, comparado_de: iniAnt, comparado_ate: fimAntMesmoDia,
      unidades_lista: this.db.all('SELECT id, nome FROM filiais ORDER BY id'),
      indicadores, hoje: hojeBloco, diario, serie, mix, unidades, equipe, atencao,
    };
  }
}
