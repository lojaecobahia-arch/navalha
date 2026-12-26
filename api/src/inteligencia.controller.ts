import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Db } from './db';
import { calcularPote, type Ajuste } from './pote';
import { faturamento, periodo } from './relatorios.controller';
import { addDays, agoraLocal, isYmd, ymd } from './util';

const num = (v?: any) => (v && Number(v) > 0 ? Number(v) : null);
const r2 = (n: number) => Math.round(n * 100) / 100;

@Controller('inteligencia')
export class InteligenciaController {
  constructor(private db: Db) {}

  /** Horários de pico: ocupação por dia da semana × hora nos últimos 30 dias. */
  @Get('horarios-pico')
  horariosPico(@Query() q: any) {
    const hoje = new Date();
    const de = ymd(addDays(hoje, -30)), ate = ymd(addDays(hoje, -1));
    const p: any[] = [de, ate];
    let w = '';
    if (num(q.filial)) { w += ' AND a.filial_id = ?'; p.push(num(q.filial)); }
    if (num(q.profissional)) { w += ' AND a.profissional_id = ?'; p.push(num(q.profissional)); }
    const ags = this.db.all<any>(`SELECT a.inicio, a.fim FROM agendamentos a WHERE a.status <> 'cancelado' AND substr(a.inicio, 1, 10) BETWEEN ? AND ?${w}`, ...p);
    const profs = num(q.profissional) ? 1 : (this.db.get<any>(`SELECT COUNT(*) n FROM profissionais WHERE ativo = 1${num(q.filial) ? ' AND filial_id = ?' : ''}`,
      ...(num(q.filial) ? [num(q.filial)] : []))?.n || 1);
    // Quantos de cada dia da semana existem no período
    const diasSemana = [0, 0, 0, 0, 0, 0, 0];
    for (let d = new Date(de + 'T12:00'); ymd(d) <= ate; d = addDays(d, 1)) diasSemana[d.getDay()]++;
    const HORAS = Array.from({ length: 12 }, (_, i) => 8 + i); // 08h–19h
    const min: Record<string, number> = {};
    const comMovimento = new Set<number>();
    for (const a of ags) {
      const d = new Date(a.inicio.slice(0, 10) + 'T12:00').getDay();
      comMovimento.add(d);
      const ini = Number(a.inicio.slice(11, 13)) * 60 + Number(a.inicio.slice(14, 16));
      const fim = Number(a.fim.slice(11, 13)) * 60 + Number(a.fim.slice(14, 16));
      for (const h of HORAS) {
        const sob = Math.min(fim, (h + 1) * 60) - Math.max(ini, h * 60);
        if (sob > 0) min[`${d}|${h}`] = (min[`${d}|${h}`] || 0) + sob;
      }
    }
    const ORDEM = [1, 2, 3, 4, 5, 6, 0];
    const NOMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    return {
      de, ate, horas: HORAS,
      dias: ORDEM.map((d) => ({
        dia: NOMES[d], fechado: !comMovimento.has(d),
        horas: HORAS.map((h) => {
          const cap = diasSemana[d] * profs * 60;
          const m = min[`${d}|${h}`] || 0;
          return { hora: h, pct: cap ? Math.min(100, Math.round(m / cap * 100)) : 0, agendamentos: Math.round(m / 30) };
        }),
      })),
    };
  }

  @Get('faturamento')
  faturamento(@Query() q: any) {
    return faturamento(this.db, q);
  }

  /** Termômetro: os seus números do mês fechado contra referências de pares (demonstração até existir base real). */
  @Get('termometro')
  termometro(@Query('mes') mesQ?: string) {
    const hoje = new Date();
    const fechado = (n: number) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - n, 1); return [ymd(d), ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))]; };
    const n = Math.max(1, Math.min(6, Number(mesQ) || 1));
    const meses = [n + 2, n + 1, n].map(fechado);
    const res = meses.map(([de, ate]) => this.indicadores(de, ate));
    const atual = res[2];
    const [de, ate] = meses[2];
    const rotulo = new Date(de + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return { de, ate, rotulo, pares: 27, estado: 'Bahia', estado_total: 48, brasil_total: 2140, demonstracao: true,
      ...atual, historico: res.map((r, i) => ({ mes: meses[i][0].slice(0, 7), posicao: r.posicao, nota: r.nota })),
      variacao: res[1].posicao - atual.posicao,
      indicadores: atual.indicadores.map((x: any) => ({ ...x, variacao: (res[1].indicadores.find((y: any) => y.k === x.k)?.posicao ?? x.posicao) - x.posicao })) };
  }

  private indicadores(de: string, ate: string) {
    const q = (sql: string, ...p: any[]) => this.db.get<any>(sql, ...p) || {};
    const P = Math.max(1, q('SELECT COUNT(*) n FROM profissionais WHERE ativo = 1').n);
    const ass = q("SELECT COALESCE(SUM(valor), 0) v FROM transacoes WHERE tipo = 'assinatura' AND valor > 0 AND data BETWEEN ? AND ?", de, ate).v;
    const itens = this.db.all<any>(`SELECT i.tipo, i.qtd * i.valor_unit v, COALESCE(i.cliente_id, c.cliente_id) cliente_id, c.id cmd, CASE WHEN i.tipo = 'servico' THEN (SELECT categoria FROM servicos WHERE id = i.ref_id) END cat
      FROM comanda_itens i JOIN comandas c ON c.id = i.comanda_id WHERE c.status = 'fechada' AND c.data BETWEEN ? AND ?`, de, ate);
    const sm = (f: (i: any) => boolean) => itens.filter(f).reduce((s, i) => s + i.v, 0);
    const extras = sm((i) => i.tipo === 'servico' && i.cat === 'Serviços extras'), avulsos = sm((i) => i.tipo === 'servico' && i.cat !== 'Serviços extras'), prod = sm((i) => i.tipo === 'produto');
    const total = ass + extras + avulsos + prod || 1;
    const mix = { assinatura: r2(ass / total * 100), avulsos: r2(avulsos / total * 100), extras: r2(extras / total * 100), produtos: r2(prod / total * 100) };
    const atendidos = q("SELECT COUNT(DISTINCT cliente_id) n FROM agendamentos WHERE status = 'finalizado' AND substr(inicio, 1, 10) BETWEEN ? AND ?", de, ate).n;
    const cliCmd = new Set(itens.map((i) => i.cliente_id)), cliProd = new Set(itens.filter((i) => i.tipo === 'produto').map((i) => i.cliente_id));
    const ativas = q("SELECT COUNT(*) n FROM assinaturas WHERE data_inicio <= ? AND (cancelada_em IS NULL OR cancelada_em > ?)", ate, ate).n;
    const canc = q('SELECT COUNT(*) n FROM assinaturas WHERE cancelada_em BETWEEN ? AND ?', de, ate).n;
    const cmds = new Set(itens.map((i) => i.cmd)).size;
    const ocup = (() => {
      const m = q(`SELECT COALESCE(SUM((strftime('%s', fim) - strftime('%s', inicio)) / 60), 0) m FROM agendamentos WHERE status <> 'cancelado' AND substr(inicio, 1, 10) BETWEEN ? AND ?`, de, ate).m;
      const dias = Math.round((new Date(ate + 'T12:00').getTime() - new Date(de + 'T12:00').getTime()) / 86400000) + 1;
      return r2(m / (P * dias * 6 / 7 * 12 * 60) * 100);
    })();
    // [chave, nome, valor, referência dos pares, formato, maior é melhor]
    const base: [string, string, number, number, string, boolean][] = [
      ['faturamento_prof', 'Faturamento por profissional', total / P, 7800, 'brl', true],
      ['clientes_prof', 'Clientes por profissional', atendidos / P, 38, 'int', true],
      ['assinantes_prof', 'Assinantes por profissional', ativas / P, 16, 'int', true],
      ['assinatura_fat', 'Assinatura no faturamento', mix.assinatura, 48, 'pct', true],
      ['produtos_fat', 'Produtos no faturamento', mix.produtos, 4, 'pct', true],
      ['extras_fat', 'Serviços extras no faturamento', mix.extras, 7, 'pct', true],
      ['levaram_produto', 'Clientes que levaram produto', cliCmd.size ? cliProd.size / cliCmd.size * 100 : 0, 9, 'pct', true],
      ['ticket', 'Ticket médio da comanda', cmds ? (extras + avulsos + prod) / cmds : 0, 52, 'brl', true],
      ['ocupacao', 'Ocupação da agenda', ocup, 55, 'pct', true],
      ['cancelamento', 'Cancelamento', ativas ? canc / ativas * 100 : 0, 4, 'pct', false],
    ];
    const indicadores = base.map(([k, nome, valor, ref, f, maior]) => {
      // Pares de demonstração: 26 barbearias em volta da referência, fixas para o mês
      let semente = [...(k + de)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7);
      const rnd = () => (semente = (semente * 48271) % 2147483647) / 2147483647;
      const pares = Array.from({ length: 26 }, () => ref * (0.55 + rnd() * 0.9));
      const melhores = pares.filter((v) => (maior ? v > valor : v < valor)).length;
      return { k, nome, valor: r2(valor), referencia: ref, f, maior, posicao: melhores + 1, percentil: (26 - melhores) / 26 };
    });
    const nota = Math.round(indicadores.reduce((s, i) => s + i.percentil, 0) / indicadores.length * 100);
    const posicao = Math.max(1, Math.round(27 - (nota / 100) * 26));
    return { nota, posicao, estagio: nota < 25 ? 'Em estruturação' : nota < 50 ? 'Em evolução' : nota < 75 ? 'Consolidada' : 'Referência',
      mix, mix_comandas: (() => { const t = avulsos + extras + prod || 1; return { avulsos: r2(avulsos / t * 100), extras: r2(extras / t * 100), produtos: r2(prod / t * 100) }; })(),
      referencias: { pares: { assinatura: 48, avulsos: 41, extras: 7, produtos: 4 }, estado: { assinatura: 46.5, avulsos: 42, extras: 7.5, produtos: 4 },
        brasil: { assinatura: 44, avulsos: 43, extras: 8.5, produtos: 4.5 } },
      na_mesa: r2(indicadores.filter((i) => i.f === 'pct' && i.maior && i.valor < i.referencia).reduce((s, i) => s + (i.referencia - i.valor) / 100 * total, 0)),
      indicadores };
  }

  // ───────────── Preço dos planos (configuração salva) ─────────────

  @Get('precos')
  precos() {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'precificacao'");
    const de = ymd(addDays(new Date(), -30)), ate = ymd(addDays(new Date(), -1));
    const g = (sql: string, ...p: any[]) => this.db.get<any>(sql, ...p) || {};
    const base = {
      profissionais: g('SELECT COUNT(*) n FROM profissionais WHERE ativo = 1').n,
      atendimentos: g("SELECT COUNT(*) n FROM agendamentos WHERE status = 'finalizado' AND substr(inicio, 1, 10) BETWEEN ? AND ?", de, ate).n,
      clientes: g("SELECT COUNT(DISTINCT cliente_id) n FROM agendamentos WHERE status = 'finalizado' AND substr(inicio, 1, 10) BETWEEN ? AND ?", de, ate).n,
      faturamento: r2(g('SELECT COALESCE(SUM(valor), 0) v FROM transacoes WHERE valor > 0 AND data BETWEEN ? AND ?', de, ate).v),
      assinantes: g("SELECT COUNT(*) n FROM assinaturas WHERE status IN ('ativa', 'inadimplente')").n,
    };
    return { config: v ? JSON.parse(v.valor) : null, base, servicos: this.db.all('SELECT id, nome, preco, duracao_min, categoria FROM servicos ORDER BY id') };
  }

  @Put('precos')
  salvarPrecos(@Body() b: any) {
    if (!b || !['completa', 'simplificada'].includes(b.versao)) throw new BadRequestException('Configuração inválida.');
    const cfg = { ...b, salva_em: agoraLocal() };
    this.db.run(`INSERT INTO configuracoes (chave, valor) VALUES ('precificacao', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`, JSON.stringify(cfg));
    return cfg;
  }
}

/** Arquivos exportados: ficam 3 dias e depois são apagados. */
@Controller('exportacoes')
export class ExportacoesController {
  constructor(private db: Db) {}

  private limpar() { this.db.run('DELETE FROM exportacoes WHERE expira_em < ?', agoraLocal()); }

  @Get()
  listar() {
    this.limpar();
    return this.db.all('SELECT id, arquivo, de, ate, usuario, pedido_em, expira_em, situacao FROM exportacoes ORDER BY pedido_em DESC');
  }

  @Post()
  criar(@Body() b: any, @Req() req: any) {
    const f = faturamento(this.db, b || {});
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [['ID', 'Data', 'Filial', 'Origem', 'Referência', 'Cliente', 'Categoria', 'Forma de pagamento', 'Valor'],
      ...f.transacoes.map((t) => [t.id, t.data.split('-').reverse().join('/'), t.filial, t.origem, t.referencia, t.cliente, t.categoria, t.forma, String(t.valor).replace('.', ',')])];
    const csv = '\uFEFF' + linhas.map((l) => l.map(esc).join(';')).join('\r\n');
    const agora = agoraLocal();
    const expira = new Date(); expira.setDate(expira.getDate() + 3);
    const nome = `faturamento_${f.de}_${f.ate}.csv`;
    const r = this.db.run('INSERT INTO exportacoes (arquivo, de, ate, usuario, pedido_em, expira_em, situacao, conteudo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      nome, f.de, f.ate, req.user?.nome || 'Administrador', agora, `${ymd(expira)} ${agora.slice(11)}`, 'pronto', csv);
    return { id: Number(r.lastInsertRowid), arquivo: nome };
  }

  @Get(':id/arquivo')
  arquivo(@Param('id') id: string) {
    this.limpar();
    const e = this.db.get<any>('SELECT arquivo, conteudo FROM exportacoes WHERE id = ?', Number(id));
    if (!e) throw new NotFoundException('Arquivo não encontrado ou já expirado.');
    return e;
  }

  @Delete(':id')
  remover(@Param('id') id: string) {
    this.db.run('DELETE FROM exportacoes WHERE id = ?', Number(id));
    return { ok: true };
  }
}

/** Pote: históricos guardados e a distribuição de cada um. */
@Controller('pote')
export class PoteController {
  constructor(private db: Db) {}

  private abrir(id: number) {
    const h = this.db.get<any>('SELECT * FROM pote_historicos WHERE id = ?', id);
    if (!h) throw new NotFoundException('Histórico não encontrado.');
    return { ...h, dados: JSON.parse(h.dados), ajustes: JSON.parse(h.ajustes) };
  }

  @Get('historicos')
  listar(@Query() q: any) {
    const p: any[] = [];
    let w = '';
    if (isYmd(q.de)) { w += ' AND ate >= ?'; p.push(q.de); }
    if (isYmd(q.ate)) { w += ' AND de <= ?'; p.push(q.ate); }
    const lista = this.db.all<any>(`SELECT * FROM pote_historicos WHERE 1 = 1${w} ORDER BY de DESC, versao DESC`, ...p);
    const hoje = ymd(new Date());
    return lista.map((h) => {
      const d = JSON.parse(h.dados);
      const versoes = this.db.get<any>('SELECT COUNT(*) n FROM pote_historicos WHERE de = ? AND ate = ?', h.de, h.ate)!.n;
      const unid = d.unidades.filter((u: any) => !num(q.filial) || u.filial_id === num(q.filial));
      const profs = d.profissionais.filter((x: any) => (!num(q.filial) || x.filial_id === num(q.filial)) && (!num(q.profissional) || x.profissional_id === num(q.profissional)));
      if (num(q.profissional) && !profs.length) return null;
      const ultimo = this.db.get<any>('SELECT MAX(versao) v FROM pote_historicos WHERE de = ? AND ate = ?', h.de, h.ate)!.v;
      const selos = [h.ate >= hoje ? 'Em aberto' : null, h.atualizado_em ? 'Alterado' : null, h.versao < ultimo ? 'Anterior' : null,
        JSON.parse(h.ajustes).length ? 'Com ajuste' : null, versoes > 1 ? `${versoes} versões` : null].filter(Boolean);
      return { id: h.id, de: h.de, ate: h.ate, rotulo: h.rotulo, versao: h.versao, selos, filiais: unid.map((u: any) => u.filial),
        profissionais: profs.length, pote: r2(unid.reduce((s: number, u: any) => s + u.pote, 0)), gerado_em: h.gerado_em, gerado_por: h.gerado_por,
        atualizado_em: h.atualizado_em, atualizado_por: h.atualizado_por, status: h.status };
    }).filter(Boolean);
  }

  @Post('historicos')
  gerar(@Body() b: any, @Req() req: any) {
    const { de, ate } = periodo(b || {}, 62);
    const pct = Number(b.pct) > 0 && Number(b.pct) <= 100 ? Number(b.pct) : this.pctAtual();
    const ant = this.db.get<any>('SELECT MAX(versao) v FROM pote_historicos WHERE de = ? AND ate = ?', de, ate);
    const versao = (ant?.v || 0) + 1;
    const inicio = new Date(de + 'T12:00');
    const rot = de.slice(0, 7) === ate.slice(0, 7) && de.endsWith('-01') && ymd(new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0)) === ate
      ? inicio.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : `${de.split('-').reverse().join('/')} a ${ate.split('-').reverse().join('/')}`;
    const r = this.db.run(`INSERT INTO pote_historicos (de, ate, rotulo, pct, gerado_em, gerado_por, versao, status, dados) VALUES (?, ?, ?, ?, ?, ?, ?, 'aberto', ?)`,
      de, ate, rot.charAt(0).toUpperCase() + rot.slice(1), pct, agoraLocal(), req.user?.nome || 'Administrador', versao, JSON.stringify(calcularPote(this.db.conn, de, ate, pct)));
    return { id: Number(r.lastInsertRowid) };
  }

  private pctAtual() {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'comissoes_param'");
    try { return Number(JSON.parse(v?.valor || '{}').pote_pct) || 40; } catch { return 40; }
  }

  @Get('historicos/:id')
  ver(@Param('id') id: string) {
    const h = this.abrir(Number(id));
    const ultimo = this.db.get<any>('SELECT MAX(versao) v FROM pote_historicos WHERE de = ? AND ate = ?', h.de, h.ate)!.v;
    return { ...h, atual: h.versao === ultimo };
  }

  /** Ajustes na receita (soma/subtração por filial): recalcula a distribuição. */
  @Post('historicos/:id/ajustes')
  ajustar(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const h = this.abrir(Number(id));
    if (h.status === 'salvo') throw new BadRequestException('A distribuição já foi salva. Gere um novo histórico para alterar.');
    const valor = Number(b?.valor);
    if (!['soma', 'subtracao'].includes(b?.tipo)) throw new BadRequestException('Escolha se o ajuste soma ou subtrai.');
    if (!(valor > 0)) throw new BadRequestException('Informe um valor maior que zero.');
    if (!String(b?.descricao || '').trim()) throw new BadRequestException('Descreva o motivo do ajuste.');
    if (!h.dados.unidades.some((u: any) => u.filial_id === Number(b.filial_id))) throw new BadRequestException('Filial inválida.');
    const ajustes: Ajuste[] = [...h.ajustes, { filial_id: Number(b.filial_id), tipo: b.tipo, valor: r2(valor), descricao: String(b.descricao).trim(),
      usuario: req.user?.nome || 'Administrador', em: agoraLocal() }];
    return this.recalcular(h, ajustes, req);
  }

  @Delete('historicos/:id/ajustes/:i')
  removerAjuste(@Param('id') id: string, @Param('i') i: string, @Req() req: any) {
    const h = this.abrir(Number(id));
    if (h.status === 'salvo') throw new BadRequestException('A distribuição já foi salva.');
    return this.recalcular(h, h.ajustes.filter((_: any, k: number) => k !== Number(i)), req);
  }

  private recalcular(h: any, ajustes: Ajuste[], req: any) {
    const dados = calcularPote(this.db.conn, h.de, h.ate, h.pct, null, ajustes);
    this.db.run('UPDATE pote_historicos SET dados = ?, ajustes = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?',
      JSON.stringify(dados), JSON.stringify(ajustes), agoraLocal(), req.user?.nome || 'Administrador', h.id);
    return this.ver(String(h.id));
  }

  @Post('historicos/:id/salvar')
  salvar(@Param('id') id: string, @Req() req: any) {
    const h = this.abrir(Number(id));
    this.db.run("UPDATE pote_historicos SET status = 'salvo', atualizado_em = ?, atualizado_por = ? WHERE id = ?", agoraLocal(), req.user?.nome || 'Administrador', h.id);
    return { ok: true };
  }
}
