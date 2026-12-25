import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import { apagarArquivosDe } from './academia.controller';
import { Db } from './db';
import { Public, SemPlano } from './auth';
import { ADDONS, FAIXAS, HORAS_TESTE, MODULOS, PLANOS, planoInclui, situacao } from './plataforma-dados';
import { agoraLocal, brCodePix, isYmd, somaMes, ymd } from './util';

const soDigitos = (v: any) => String(v ?? '').replace(/\D/g, '');

/** Módulos e add-ons que valem para uma empresa: o plano dela mais as exceções que o criador ligou ou desligou. */
export function liberados(db: Db, empresaId: number) {
  const e = db.get<any>('SELECT * FROM plataforma_empresas WHERE id = ?', empresaId);
  if (!e) throw new NotFoundException('Empresa não encontrada.');
  const ov = new Map(db.all<any>('SELECT chave, ativo FROM plataforma_modulos WHERE empresa_id = ?', empresaId).map((r) => [r.chave, !!r.ativo]));
  e.situacao = situacao(e);
  const suspensa = !e.situacao.acesso;
  const modulos = MODULOS.map((m) => {
    const doPlano = planoInclui(e.plano, m);
    const excecao = ov.has(m.chave) ? ov.get(m.chave)! : null;
    return { ...m, do_plano: doPlano, excecao, ativo: !suspensa && !m.em_breve && (excecao ?? doPlano) };
  });
  const addons = ADDONS.map((a) => {
    const excecao = ov.has(`addon:${a.chave}`) ? ov.get(`addon:${a.chave}`)! : null;
    return { ...a, excecao, ativo: !suspensa && !a.em_breve && !!excecao };
  });
  return { empresa: e, modulos, addons };
}

@Controller('plataforma')
export class PlataformaController {
  constructor(private db: Db) {}

  private criador(req: any) {
    const u = this.db.get<any>('SELECT criador FROM usuarios WHERE id = ?', req.user?.id);
    return !!u?.criador;
  }
  private soCriador(req: any) {
    if (!this.criador(req)) throw new ForbiddenException('Só o criador do Navalha acessa o painel da plataforma.');
  }
  private assinantes(empresaId = this.db.empresaId): number {
    if (empresaId !== this.db.empresaId) return this.db.na(empresaId, () => this.assinantes());
    return this.db.get<any>("SELECT COUNT(*) n FROM assinaturas WHERE status = 'ativa'")!.n as number;
  }

  /** Conta Pix que recebe os planos. Fica no banco central. */
  private pix(): { chave: string; nome: string; cidade: string } {
    const v = this.db.na(1, () => this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'plataforma_pix'")?.valor);
    return v ? JSON.parse(v) : { chave: '', nome: '', cidade: '' };
  }

  /** Planos para a página pública de venda. */
  @Public()
  @Get('planos')
  planos() {
    return { planos: PLANOS, modulos: MODULOS, horas_teste: HORAS_TESTE };
  }

  /** O que a barbearia logada contratou. Para o criador, tudo vem liberado. */
  @SemPlano()
  @Get('minha')
  minha(@Req() req: any) {
    const criador = this.criador(req);
    const id = this.db.empresaId, pix = this.pix();
    const l = liberados(this.db, id);
    const n = this.assinantes();
    const faixa = FAIXAS.findIndex((f) => f.ate === null || n <= f.ate);
    return {
      criador, pix: !!pix.chave, empresa: l.empresa, planos: PLANOS, faixas: FAIXAS, faixa_atual: faixa, assinantes: n,
      modulos: l.modulos.map((m) => ({ ...m, liberado: criador || m.ativo })),
      addons: l.addons.map((a) => ({ ...a, liberado: criador || a.ativo })),
      faturas: this.db.all('SELECT * FROM plataforma_faturas WHERE empresa_id = ? ORDER BY vencimento DESC, id DESC', id),
      solicitacoes: this.db.all<any>("SELECT * FROM plataforma_solicitacoes WHERE empresa_id = ? AND status = 'pendente' ORDER BY id DESC", id).map((s) => ({
        ...s, copia_e_cola: s.valor && pix.chave ? brCodePix(pix.chave, s.valor, pix.nome, pix.cidade, `NAVALHA${s.id}`) : null })),
    };
  }

  /** A barbearia pede para mudar de plano, de ciclo ou para adicionar um add-on. O criador aprova. */
  @SemPlano()
  @Post('minha/solicitacoes')
  solicitar(@Body() b: any) {
    const tipo = b?.tipo, id = this.db.empresaId;
    if (tipo === 'plano') {
      if (!PLANOS.some((p) => p.chave === b.plano)) throw new BadRequestException('Plano inválido.');
      if (!['mensal', 'anual'].includes(b.ciclo)) throw new BadRequestException('Escolha mensal ou anual.');
    } else if (tipo === 'addon') {
      const a = ADDONS.find((x) => x.chave === b.addon);
      if (!a || a.em_breve) throw new BadRequestException('Add-on indisponível.');
    } else throw new BadRequestException('Pedido inválido.');
    // Com a conta Pix cadastrada, o pedido de plano já nasce com o valor e o código para pagar.
    if (tipo === 'plano' && this.pix().chave) {
      if (this.db.get("SELECT 1 FROM plataforma_solicitacoes WHERE empresa_id = ? AND status = 'pendente' AND avisou_em IS NOT NULL", id))
        throw new BadRequestException('Seu pagamento já está em conferência. Assim que ele for confirmado, o plano é liberado.');
      const p = PLANOS.find((x) => x.chave === b.plano)!;
      this.db.run("DELETE FROM plataforma_solicitacoes WHERE empresa_id = ? AND status = 'pendente' AND tipo = 'plano'", id);
      this.db.run('INSERT INTO plataforma_solicitacoes (empresa_id, tipo, plano, ciclo, valor, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
        id, tipo, p.chave, b.ciclo, b.ciclo === 'anual' ? p.anual : p.mensal, agoraLocal());
      return { ok: true };
    }
    if (this.db.get("SELECT 1 FROM plataforma_solicitacoes WHERE empresa_id = ? AND status = 'pendente' AND tipo = ? AND IFNULL(plano,'') = ? AND IFNULL(addon,'') = ?",
      id, tipo, b.plano || '', b.addon || '')) throw new BadRequestException('Esse pedido já está em análise.');
    this.db.run('INSERT INTO plataforma_solicitacoes (empresa_id, tipo, plano, ciclo, addon, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
      id, tipo, b.plano || null, b.ciclo || null, b.addon || null, agoraLocal());
    return { ok: true };
  }

  /** A barbearia avisa que fez o Pix. Quem libera é o criador, depois de conferir. */
  @SemPlano()
  @Post('minha/paguei')
  paguei() {
    const r = this.db.run("UPDATE plataforma_solicitacoes SET avisou_em = ? WHERE empresa_id = ? AND status = 'pendente' AND valor IS NOT NULL AND avisou_em IS NULL",
      agoraLocal(), this.db.empresaId);
    if (!r.changes) throw new BadRequestException('Não há pagamento esperando aviso.');
    return { ok: true };
  }

  // ───────── Painel do criador ─────────

  @Get('pix')
  verPix(@Req() req: any) {
    this.soCriador(req);
    return this.pix();
  }

  @Put('pix')
  salvarPix(@Req() req: any, @Body() b: any) {
    this.soCriador(req);
    const chave = String(b?.chave || '').trim(), nome = String(b?.nome || '').trim(), cidade = String(b?.cidade || '').trim();
    const cpfCnpj = /^[\d.\/-]+$/.test(chave) && [11, 14].includes(soDigitos(chave).length);
    if (chave && !cpfCnpj && !/^\+55\d{10,11}$/.test(chave) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chave) && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(chave))
      throw new BadRequestException('Chave Pix inválida. Use CPF, CNPJ, e-mail, chave aleatória ou celular no formato +5571999990000.');
    if (chave && (!nome || !cidade)) throw new BadRequestException('Informe o nome do titular e a cidade da conta.');
    this.db.run("INSERT INTO configuracoes (chave, valor) VALUES ('plataforma_pix', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor",
      JSON.stringify({ chave: cpfCnpj ? soDigitos(chave) : chave, nome, cidade }));
    return { ok: true };
  }

  /** Dá mais horas de teste, contando de agora ou do fim do teste atual. */
  @Post('empresas/:id/mais-teste')
  maisTeste(@Req() req: any, @Param('id') id: string, @Body() b: { horas?: number }) {
    this.soCriador(req);
    const e = liberados(this.db, Number(id)).empresa;
    const horas = Number(b?.horas);
    if (!e.acesso) throw new BadRequestException('Esta barbearia não tem login no sistema.');
    if (e.status === 'ativa') throw new BadRequestException('Esta barbearia já tem um plano.');
    if (!(horas > 0 && horas <= 720)) throw new BadRequestException('Informe de 1 a 720 horas.');
    const base = Math.max(Date.now(), e.teste_ate ? Date.parse(e.teste_ate) : 0);
    this.db.run("UPDATE plataforma_empresas SET status = 'teste', plano = 'full', teste_ate = ? WHERE id = ?", new Date(base + horas * 3_600_000).toISOString(), e.id);
    return { ok: true };
  }

  @Get('resumo')
  resumo(@Req() req: any) {
    this.soCriador(req);
    const emps = this.db.all<any>('SELECT * FROM plataforma_empresas').map((e) => ({ ...e, situacao: situacao(e) }));
    const mrr = emps.filter((e) => e.status === 'ativa').reduce((s, e) => {
      const p = PLANOS.find((x) => x.chave === e.plano)!;
      return s + (e.ciclo === 'anual' ? p.anual / 12 : p.mensal);
    }, 0);
    return {
      empresas: emps.length, ativas: emps.filter((e) => e.status === 'ativa').length, mrr,
      testando: emps.filter((e) => e.situacao.motivo === 'teste').length, vencidas: emps.filter((e) => /vencido$/.test(e.situacao.motivo)).length,
      atrasadas: this.db.get<any>("SELECT COUNT(*) n, IFNULL(SUM(valor),0) v FROM plataforma_faturas WHERE status IN ('atrasada','pendente')"),
      por_plano: PLANOS.map((p) => ({ plano: p.nome, n: emps.filter((e) => e.plano === p.chave && e.status === 'ativa').length })),
      solicitacoes: this.db.all(`SELECT s.*, e.nome empresa FROM plataforma_solicitacoes s JOIN plataforma_empresas e ON e.id = s.empresa_id
        WHERE s.status = 'pendente' ORDER BY s.id DESC`),
    };
  }

  @Get('empresas')
  empresas(@Req() req: any) {
    this.soCriador(req);
    return this.db.all<any>(`SELECT e.*, (SELECT COUNT(*) FROM plataforma_faturas f WHERE f.empresa_id = e.id AND f.status IN ('atrasada','pendente')) em_aberto
      FROM plataforma_empresas e ORDER BY e.local DESC, e.nome`).map((e) => ({ ...e, situacao: situacao(e), assinantes: e.local || e.acesso ? this.assinantes(e.id) : e.assinantes }));
  }

  @Get('empresas/:id')
  empresa(@Req() req: any, @Param('id') id: string) {
    this.soCriador(req);
    const l = liberados(this.db, Number(id));
    if (l.empresa.local || l.empresa.acesso) l.empresa.assinantes = this.assinantes(l.empresa.id);
    return {
      ...l, planos: PLANOS,
      faturas: this.db.all('SELECT * FROM plataforma_faturas WHERE empresa_id = ? ORDER BY vencimento DESC, id DESC', Number(id)),
      solicitacoes: this.db.all('SELECT * FROM plataforma_solicitacoes WHERE empresa_id = ? ORDER BY id DESC LIMIT 20', Number(id)),
    };
  }

  private validarEmpresa(b: any) {
    if (!String(b?.nome || '').trim()) throw new BadRequestException('Informe o nome da barbearia.');
    if (b.cnpj && soDigitos(b.cnpj).length !== 14) throw new BadRequestException('CNPJ precisa ter 14 dígitos.');
    if (b.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) throw new BadRequestException('E-mail inválido.');
    if (!PLANOS.some((p) => p.chave === b.plano)) throw new BadRequestException('Escolha o plano.');
    if (!['mensal', 'anual'].includes(b.ciclo)) throw new BadRequestException('Escolha mensal ou anual.');
    if (!['teste', 'ativa', 'suspensa', 'cancelada'].includes(b.status)) throw new BadRequestException('Status inválido.');
    return [String(b.nome).trim(), b.razao || null, soDigitos(b.cnpj) || null, b.responsavel || null, b.email || null, b.telefone || null,
      b.cidade || null, b.plano, b.ciclo, b.status, Number(b.assinantes) || 0, b.cartao || null, b.observacao || null];
  }

  @Post('empresas')
  criar(@Req() req: any, @Body() b: any) {
    this.soCriador(req);
    const v = this.validarEmpresa({ status: 'ativa', ciclo: 'mensal', ...b });
    const r = this.db.run(`INSERT INTO plataforma_empresas (nome, razao, cnpj, responsavel, email, telefone, cidade, plano, ciclo, status, assinantes, cartao, observacao, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...v, agoraLocal());
    return { id: Number(r.lastInsertRowid) };
  }

  @Put('empresas/:id')
  editar(@Req() req: any, @Param('id') id: string, @Body() b: any) {
    this.soCriador(req);
    const e = liberados(this.db, Number(id)).empresa;
    const v = this.validarEmpresa(b);
    this.db.run(`UPDATE plataforma_empresas SET nome = ?, razao = ?, cnpj = ?, responsavel = ?, email = ?, telefone = ?, cidade = ?, plano = ?, ciclo = ?,
      status = ?, assinantes = ?, cartao = ?, observacao = ? WHERE id = ?`, ...v, e.id);
    return { ok: true };
  }

  @Delete('empresas/:id')
  excluir(@Req() req: any, @Param('id') id: string) {
    this.soCriador(req);
    const e = liberados(this.db, Number(id)).empresa;
    if (e.local) throw new BadRequestException('A barbearia desta instalação não pode ser excluída. Suspenda se precisar.');
    this.db.tx(() => {
      this.db.run('DELETE FROM usuarios WHERE empresa_id = ?', e.id);
      for (const t of ['plataforma_modulos', 'plataforma_faturas', 'plataforma_solicitacoes', 'indicacoes', 'indicacao_extrato', 'indicacao_codigos']) this.db.run(`DELETE FROM ${t} WHERE empresa_id = ?`, e.id);
      for (const t of ['academia_avaliacoes', 'academia_aulas']) this.db.run(`DELETE FROM ${t} WHERE trilha_id IN (SELECT id FROM academia_trilhas WHERE empresa_id = ?)`, e.id);
      this.db.run('DELETE FROM academia_trilhas WHERE empresa_id = ?', e.id);
      this.db.run('DELETE FROM plataforma_empresas WHERE id = ?', e.id);
    });
    if (e.acesso) { this.db.apagarBarbearia(e.id); apagarArquivosDe(e.id); }
    return { ok: true };
  }

  /** Liga ou desliga um módulo/add-on só para esta empresa. ativo null volta ao que o plano define. */
  @Put('empresas/:id/modulos')
  modulo(@Req() req: any, @Param('id') id: string, @Body() b: { chave?: string; ativo?: boolean | null }) {
    this.soCriador(req);
    const e = liberados(this.db, Number(id)).empresa;
    const chave = String(b?.chave || '');
    const valida = MODULOS.some((m) => m.chave === chave) || ADDONS.some((a) => `addon:${a.chave}` === chave);
    if (!valida) throw new BadRequestException('Módulo inválido.');
    if (b.ativo === null || b.ativo === undefined) this.db.run('DELETE FROM plataforma_modulos WHERE empresa_id = ? AND chave = ?', e.id, chave);
    else this.db.run('INSERT INTO plataforma_modulos (empresa_id, chave, ativo) VALUES (?, ?, ?) ON CONFLICT(empresa_id, chave) DO UPDATE SET ativo = excluded.ativo',
      e.id, chave, b.ativo ? 1 : 0);
    return { ok: true };
  }

  @Post('empresas/:id/faturas')
  novaFatura(@Req() req: any, @Param('id') id: string, @Body() b: any) {
    this.soCriador(req);
    const e = liberados(this.db, Number(id)).empresa;
    const p = PLANOS.find((x) => x.chave === e.plano)!;
    const valor = b?.valor !== undefined && b.valor !== '' ? Number(b.valor) : Math.round((e.ciclo === 'anual' ? p.anual / 12 : p.mensal) * 100) / 100;
    if (!(valor > 0)) throw new BadRequestException('Valor inválido.');
    const venc = /^\d{4}-\d{2}-\d{2}$/.test(b?.vencimento || '') ? b.vencimento : agoraLocal().slice(0, 10);
    const desc = String(b?.descricao || `${p.nome} ${e.ciclo === 'anual' ? 'Anual' : 'Mensal'}`).trim();
    this.db.run('INSERT INTO plataforma_faturas (empresa_id, descricao, vencimento, valor, origem, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
      e.id, desc, venc, valor, b?.origem || 'Avulsa · Boleto/Pix', agoraLocal());
    return { ok: true };
  }

  @Put('faturas/:id')
  fatura(@Req() req: any, @Param('id') id: string, @Body() b: { status?: string }) {
    this.soCriador(req);
    if (!['paga', 'pendente', 'atrasada', 'cancelada'].includes(String(b?.status))) throw new BadRequestException('Status inválido.');
    const f = this.db.get<any>('SELECT * FROM plataforma_faturas WHERE id = ?', Number(id));
    if (!f) throw new NotFoundException('Fatura não encontrada.');
    this.db.run('UPDATE plataforma_faturas SET status = ?, pago_em = ? WHERE id = ?', b.status, b.status === 'paga' ? agoraLocal().slice(0, 10) : null, f.id);
    return { ok: true };
  }

  @Put('solicitacoes/:id')
  resolver(@Req() req: any, @Param('id') id: string, @Body() b: { aprovar?: boolean }) {
    this.soCriador(req);
    const s = this.db.get<any>("SELECT * FROM plataforma_solicitacoes WHERE id = ? AND status = 'pendente'", Number(id));
    if (!s) throw new NotFoundException('Pedido não encontrado ou já resolvido.');
    this.db.tx(() => {
      if (b?.aprovar) {
        if (s.valor) {
          // Pix recebido: soma ao que ainda faltava do plano atual
          const hoje = ymd(new Date()), e = liberados(this.db, s.empresa_id).empresa;
          const ate = somaMes(isYmd(e.pago_ate) && e.pago_ate > hoje ? e.pago_ate : hoje, s.ciclo === 'anual' ? 12 : 1);
          this.db.run("UPDATE plataforma_empresas SET plano = ?, ciclo = ?, status = 'ativa', pago_ate = ? WHERE id = ?", s.plano, s.ciclo, ate, s.empresa_id);
          this.db.run("INSERT INTO plataforma_faturas (empresa_id, descricao, vencimento, valor, origem, status, pago_em, criado_em) VALUES (?, ?, ?, ?, 'Pix', 'paga', ?, ?)",
            s.empresa_id, `${PLANOS.find((x) => x.chave === s.plano)!.nome} ${s.ciclo === 'anual' ? 'Anual' : 'Mensal'}`, hoje, s.valor, hoje, agoraLocal());
        } else if (s.tipo === 'plano') {
          this.db.run('UPDATE plataforma_empresas SET plano = ?, ciclo = ? WHERE id = ?', s.plano, s.ciclo, s.empresa_id);
          const p = PLANOS.find((x) => x.chave === s.plano)!;
          this.db.run('INSERT INTO plataforma_faturas (empresa_id, descricao, vencimento, valor, origem, criado_em) VALUES (?, ?, ?, ?, ?, ?)', s.empresa_id,
            `${p.nome} ${s.ciclo === 'anual' ? 'Anual' : 'Mensal'}`, agoraLocal().slice(0, 10), s.ciclo === 'anual' ? p.anual : p.mensal, 'Recorrente · Cartão', agoraLocal());
        } else {
          this.db.run(`INSERT INTO plataforma_modulos (empresa_id, chave, ativo) VALUES (?, ?, 1) ON CONFLICT(empresa_id, chave) DO UPDATE SET ativo = 1`,
            s.empresa_id, `addon:${s.addon}`);
          const a = ADDONS.find((x) => x.chave === s.addon)!;
          this.db.run('INSERT INTO plataforma_faturas (empresa_id, descricao, vencimento, valor, origem, criado_em) VALUES (?, ?, ?, ?, ?, ?)', s.empresa_id,
            `Add-on ${a.nome}`, agoraLocal().slice(0, 10), a.preco, 'Recorrente · Cartão', agoraLocal());
        }
      }
      this.db.run('UPDATE plataforma_solicitacoes SET status = ?, resolvido_em = ?, resolvido_por = ? WHERE id = ?',
        b?.aprovar ? 'aprovada' : 'recusada', agoraLocal(), req.user?.nome || 'Criador', s.id);
    });
    return { ok: true };
  }
}

// ───────── Minha Empresa › Dados ─────────

const PADRAO_DADOS = {
  empresa: { razao: 'Navalha Barbearia LTDA', fantasia: 'Navalha Barbearia', cnpj: '12345678000190', telefone: '(71) 99999-0000', email: 'contato@navalha.test', fuso: 'GMT-3' },
  app: { slug: 'navalha-barbearia', cor: '#2F5BEA', logo: '', icone: '', nome_clube: 'Clube Navalha',
    telas: [
      { imagem: '', titulo: 'A barbearia que cuida de você', frase: 'Agende em segundos, escolha o profissional e chegue na hora certa.' },
      { imagem: '', titulo: 'Assine e corte quando quiser', frase: 'Com o clube você paga uma vez por mês e vem quantas vezes o plano deixar.' },
      { imagem: '', titulo: 'Vantagens só para assinantes', frase: 'Descontos em produtos e cupons das empresas parceiras do clube.' },
    ] },
  pote: { base: 'bruto_estornos', ocultar_fichas: false },
  agendamento: { tolerancia: 60, penalidade: 0 },
  financeiro: { vale: 'todos' },
};

@Controller('empresa')
export class EmpresaController {
  constructor(private db: Db) {}

  private ler() {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'empresa_dados'");
    const d = v ? JSON.parse(v.valor) : {};
    const out: any = {};
    for (const k of Object.keys(PADRAO_DADOS)) out[k] = { ...(PADRAO_DADOS as any)[k], ...(d[k] || {}) };
    return out;
  }
  private potePct() {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'comissoes_param'");
    try { return Number(JSON.parse(v?.valor || '{}').pote_pct) || 40; } catch { return 40; }
  }

  /** Tema e cor dos botões escolhidos pela barbearia (Minha Empresa › Aparência). */
  @SemPlano()
  @Get('aparencia')
  aparencia() {
    try { return JSON.parse(this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'aparencia'")?.valor || 'null') || { tema: 'classico', botao: null }; }
    catch { return { tema: 'classico', botao: null }; }
  }

  @Put('aparencia')
  salvarAparencia(@Body() b: any) {
    const tema = ['classico', 'verde', 'bordo', 'grafite'].includes(b?.tema) ? b.tema : null;
    if (!tema) throw new BadRequestException('Tema inválido.');
    const botao = b?.botao == null || b.botao === '' ? null : String(b.botao);
    if (botao !== null && !/^#[0-9a-fA-F]{6}$/.test(botao)) throw new BadRequestException('Cor inválida. Use o formato #RRGGBB.');
    const v = JSON.stringify({ tema, botao: botao?.toUpperCase() ?? null });
    this.db.run("INSERT INTO configuracoes (chave, valor) VALUES ('aparencia', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", v);
    return JSON.parse(v);
  }

  @Get('dados')
  dados() {
    const d = this.ler();
    d.pote.pct = this.potePct();
    const n = this.db.get<any>("SELECT COUNT(*) n FROM assinaturas WHERE status = 'ativa'")!.n;
    const f = FAIXAS.find((x) => x.ate === null || n <= x.ate)!;
    const pix = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'pix_chave'")?.valor || '';
    d.pagamentos = { pix, taxa_fixa: f.fixo, taxa_pct: f.pct, cashback: 5, antecipacao: false };
    return d;
  }

  @Put('dados')
  salvar(@Body() b: any) {
    const atual = this.ler();
    const e = { ...atual.empresa, ...(b?.empresa || {}) };
    for (const [k, n] of [['razao', 'a razão social'], ['fantasia', 'o nome fantasia'], ['telefone', 'o telefone'], ['email', 'o e-mail']])
      if (!String(e[k] || '').trim()) throw new BadRequestException(`Informe ${n}.`);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.email)) throw new BadRequestException('E-mail inválido.');
    e.cnpj = atual.empresa.cnpj || soDigitos(e.cnpj); // depois de informado, o CNPJ não muda pelo painel
    if (e.cnpj && e.cnpj.length !== 14) throw new BadRequestException('CNPJ precisa ter 14 dígitos.');
    const app = { ...atual.app, ...(b?.app || {}) };
    if (!/^[a-z0-9-]{3,40}$/.test(app.slug)) throw new BadRequestException('Endereço do app: só letras minúsculas, números e hífen (3 a 40).');
    if (!/^#[0-9a-fA-F]{6}$/.test(app.cor)) throw new BadRequestException('Cor principal inválida.');
    if (String(app.nome_clube || '').length > 28) throw new BadRequestException('O nome do clube aceita até 28 caracteres.');
    if (!Array.isArray(app.telas) || app.telas.length !== 3 || app.telas.some((t: any) => !String(t.titulo || '').trim() || !String(t.frase || '').trim()))
      throw new BadRequestException('Preencha título e frase das três telas de abertura.');
    const pote = { ...atual.pote, ...(b?.pote || {}) };
    if (!['bruto', 'bruto_estornos', 'bruto_estornos_taxas', 'liquido'].includes(pote.base)) throw new BadRequestException('Base do pote inválida.');
    const pct = Number(b?.pote?.pct ?? this.potePct());
    if (!(pct > 0 && pct <= 100)) throw new BadRequestException('Percentual do pote entre 1 e 100.');
    delete pote.pct;
    const ag = { ...atual.agendamento, ...(b?.agendamento || {}) };
    const fin = { ...atual.financeiro, ...(b?.financeiro || {}) };
    if (!['todos', 'avulsos', 'assinatura', 'produtos'].includes(fin.vale)) throw new BadRequestException('Opção de vale inválida.');
    const novo = { empresa: e, app, pote, agendamento: { tolerancia: Number(ag.tolerancia) || 0, penalidade: Number(ag.penalidade) || 0 }, financeiro: fin };
    this.db.tx(() => {
      const up = (k: string, v: string) => this.db.run('INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', k, v);
      up('empresa_dados', JSON.stringify(novo));
      up('empresa_nome', e.fantasia);
      const cp = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'comissoes_param'");
      let obj: any = {}; try { obj = JSON.parse(cp?.valor || '{}'); } catch { /* */ }
      up('comissoes_param', JSON.stringify({ ...obj, pote_pct: pct }));
      this.db.run('UPDATE plataforma_empresas SET nome = ?, razao = ?, cnpj = ?, email = ?, telefone = ? WHERE id = ?', e.fantasia, e.razao, e.cnpj || null, e.email, e.telefone, this.db.empresaId);
    });
    return { ok: true };
  }
}

// ───────── Minha Empresa › Grupos de acesso ─────────

export const AREAS = ['agenda', 'assinaturas', 'bar', 'caixa', 'campanhas', 'financeiro', 'gestao', 'marketing', 'inteligencia', 'clube', 'performance', 'addons', 'academia', 'empresa'];

@Controller('grupos')
export class GruposController {
  constructor(private db: Db) {}

  @Get()
  lista() {
    return this.db.all<any>('SELECT * FROM grupos_acesso ORDER BY id').map((g) => ({ ...g, permissoes: JSON.parse(g.permissoes),
      usuarios: this.db.get<any>('SELECT COUNT(*) n FROM usuarios WHERE grupo_id = ? AND empresa_id = ?', g.id, this.db.empresaId)!.n }));
  }
  @Get(':id')
  ver(@Param('id') id: string) {
    const g = this.db.get<any>('SELECT * FROM grupos_acesso WHERE id = ?', Number(id));
    if (!g) throw new NotFoundException('Grupo não encontrado.');
    return { ...g, permissoes: JSON.parse(g.permissoes) };
  }
  private validar(b: any) {
    const nome = String(b?.nome || '').trim();
    if (!nome) throw new BadRequestException('Informe o nome do grupo.');
    const p: string[] = Array.isArray(b?.permissoes) ? b.permissoes.filter((x: string) => x === '*' || AREAS.includes(x)) : [];
    if (!p.length) throw new BadRequestException('Marque ao menos uma área.');
    return [nome, JSON.stringify(p.includes('*') ? ['*'] : p)];
  }
  @Post()
  criar(@Body() b: any) {
    const [n, p] = this.validar(b);
    const r = this.db.run('INSERT INTO grupos_acesso (nome, permissoes, criado_em, atualizado_em) VALUES (?, ?, ?, ?)', n, p, agoraLocal(), agoraLocal());
    return { id: Number(r.lastInsertRowid) };
  }
  @Put(':id')
  editar(@Param('id') id: string, @Body() b: any) {
    this.ver(id);
    const [n, p] = this.validar(b);
    this.db.run('UPDATE grupos_acesso SET nome = ?, permissoes = ?, atualizado_em = ? WHERE id = ?', n, p, agoraLocal(), Number(id));
    return { ok: true };
  }
  @Delete(':id')
  excluir(@Param('id') id: string) {
    this.ver(id);
    if (this.db.get('SELECT 1 FROM usuarios WHERE grupo_id = ? AND empresa_id = ?', Number(id), this.db.empresaId)) throw new BadRequestException('Há usuários neste grupo. Troque o grupo deles antes de excluir.');
    this.db.run('DELETE FROM grupos_acesso WHERE id = ?', Number(id));
    return { ok: true };
  }
}
