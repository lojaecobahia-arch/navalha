import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Public } from './auth';
import { Db } from './db';
import { PLANOS } from './plataforma-dados';
import { addDays, agoraLocal, ymd } from './util';

/** Regras do programa Indique e ganhe do Navalha. */
export const REGRAS_INDICACAO = {
  pct_mensal: 80,     // % da primeira mensalidade, quando o indicado assina no mensal
  pct_anual: 15,      // % do valor do plano anual, quando o indicado assina no anual
  carencia_dias: 60,  // dias depois do primeiro pagamento do indicado para o crédito liberar
};

const STATUS = ['interessado', 'assinou', 'liberado', 'cancelou'] as const;

export function prepararIndicacoes(db: Db) {
  db.conn.exec(`CREATE TABLE IF NOT EXISTS indicacoes (id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL, oferta TEXT NOT NULL,
    barbearia TEXT NOT NULL, responsavel TEXT, telefone TEXT, cidade TEXT, status TEXT NOT NULL DEFAULT 'interessado',
    credito REAL NOT NULL DEFAULT 0, pago_em TEXT, libera_em TEXT, criado_em TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS indicacao_extrato (id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL, tipo TEXT NOT NULL,
    descricao TEXT NOT NULL, valor REAL NOT NULL, data TEXT NOT NULL, indicacao_id INTEGER, fatura_id INTEGER);
  CREATE TABLE IF NOT EXISTS indicacao_codigos (empresa_id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE);`);
  if (!db.get("SELECT 1 FROM configuracoes WHERE chave = 'seed_indicacoes'")) {
    const hoje = new Date();
    const d = (n: number) => ymd(addDays(hoje, n));
    const ins = (o: string, b: string, r: string, c: string, st: string, cred: number, pago: string | null, criado: string) =>
      db.run(`INSERT INTO indicacoes (empresa_id, oferta, barbearia, responsavel, cidade, status, credito, pago_em, libera_em, criado_em)
        VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, o, b, r, c, st, cred, pago, pago ? ymd(addDays(new Date(pago + 'T12:00:00'), REGRAS_INDICACAO.carencia_dias)) : null, criado + ' 10:00:00');
    ins('start-mensal', 'Barbearia Fio de Ouro', 'Renato P.', 'Feira de Santana', 'assinou', 240, d(-75), d(-80));
    ins('essential-mensal', 'Studio Bigode Fino', 'Caio M.', 'Lauro de Freitas', 'assinou', 400, d(-20), d(-24));
    ins('start-anual', 'Barbearia do Largo', 'Téo S.', 'Camaçari', 'interessado', 450, null, d(-3));
    db.run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_indicacoes', '1')");
  }
}

/** Ofertas que a barbearia pode indicar: cada plano, no mensal e no anual. */
export function ofertas() {
  return PLANOS.flatMap((p) => (['mensal', 'anual'] as const).map((ciclo) => {
    const preco = ciclo === 'mensal' ? p.mensal : p.anual;
    const pct = ciclo === 'mensal' ? REGRAS_INDICACAO.pct_mensal : REGRAS_INDICACAO.pct_anual;
    return { chave: `${p.chave}-${ciclo}`, plano: p.chave, nome: p.nome, ciclo, preco, pct, ganho: Math.round(preco * pct) / 100 };
  }));
}

@Controller('indicacoes')
export class IndicacoesController {
  private pronto = false;
  constructor(private db: Db) {}
  private ok() { if (!this.pronto) { prepararIndicacoes(this.db); this.pronto = true; } }

  private codigo(empresaId: number) {
    let c = this.db.get<any>('SELECT codigo FROM indicacao_codigos WHERE empresa_id = ?', empresaId)?.codigo;
    if (!c) {
      c = randomBytes(4).toString('hex').toUpperCase();
      this.db.run('INSERT INTO indicacao_codigos (empresa_id, codigo) VALUES (?, ?)', empresaId, c);
    }
    return c as string;
  }

  /** Libera os créditos que passaram da carência e usa o saldo nas faturas em aberto. */
  private processar(empresaId: number) {
    const hoje = ymd(new Date());
    for (const i of this.db.all<any>("SELECT * FROM indicacoes WHERE empresa_id = ? AND status = 'assinou' AND libera_em <= ?", empresaId, hoje)) {
      this.db.run("UPDATE indicacoes SET status = 'liberado' WHERE id = ?", i.id);
      this.db.run('INSERT INTO indicacao_extrato (empresa_id, tipo, descricao, valor, data, indicacao_id) VALUES (?, ?, ?, ?, ?, ?)',
        empresaId, 'credito', `Indicação: ${i.barbearia}`, i.credito, i.libera_em, i.id);
    }
    let saldo = this.saldo(empresaId);
    if (saldo <= 0) return;
    for (const f of this.db.all<any>("SELECT * FROM plataforma_faturas WHERE empresa_id = ? AND status IN ('pendente','atrasada') ORDER BY vencimento", empresaId)) {
      if (saldo <= 0) break;
      const usado = Math.min(saldo, f.valor);
      this.db.run('INSERT INTO indicacao_extrato (empresa_id, tipo, descricao, valor, data, fatura_id) VALUES (?, ?, ?, ?, ?, ?)',
        empresaId, 'abatimento', `Abatido na fatura: ${f.descricao}`, -usado, hoje, f.id);
      const resto = Math.round((f.valor - usado) * 100) / 100;
      if (resto <= 0) this.db.run("UPDATE plataforma_faturas SET valor = 0, status = 'paga', pago_em = ?, origem = 'Crédito de indicação' WHERE id = ?", hoje, f.id);
      else this.db.run("UPDATE plataforma_faturas SET valor = ?, descricao = descricao || ' (com crédito de indicação)' WHERE id = ?", resto, f.id);
      saldo -= usado;
    }
  }

  private saldo(empresaId: number) {
    return Math.round((this.db.get<any>('SELECT IFNULL(SUM(valor),0) s FROM indicacao_extrato WHERE empresa_id = ?', empresaId)!.s) * 100) / 100;
  }

  @Get()
  painel() {
    this.ok();
    this.processar(1);
    const ind = this.db.all<any>('SELECT * FROM indicacoes WHERE empresa_id = 1 ORDER BY criado_em DESC');
    const nome = this.db.get<any>('SELECT nome FROM plataforma_empresas WHERE id = 1')?.nome || 'nossa barbearia';
    return {
      codigo: this.codigo(1), barbearia: nome, saldo: this.saldo(1), regras: REGRAS_INDICACAO, ofertas: ofertas(),
      a_liberar: ind.filter((i) => i.status === 'assinou').reduce((s, i) => s + i.credito, 0),
      total_ganho: ind.filter((i) => i.status === 'liberado').reduce((s, i) => s + i.credito, 0),
      indicados: ind,
      extrato: this.db.all('SELECT * FROM indicacao_extrato WHERE empresa_id = 1 ORDER BY data DESC, id DESC'),
    };
  }

  /** Página pública do convite: o que foi indicado e por quem. */
  @Public()
  @Get('convite/:codigo')
  convite(@Param('codigo') codigo: string) {
    this.ok();
    const r = this.db.get<any>('SELECT empresa_id FROM indicacao_codigos WHERE codigo = ?', String(codigo).toUpperCase());
    if (!r) throw new NotFoundException('Convite não encontrado.');
    const e = this.db.get<any>('SELECT nome FROM plataforma_empresas WHERE id = ?', r.empresa_id);
    return { quem_indicou: e?.nome || 'Uma barbearia parceira', ofertas: ofertas(), planos: PLANOS };
  }

  /** A barbearia convidada deixa os dados. Vira um indicado "interessado" para o criador acompanhar. */
  @Public()
  @Post('convite/:codigo')
  aceitar(@Param('codigo') codigo: string, @Body() b: any) {
    this.ok();
    const r = this.db.get<any>('SELECT empresa_id FROM indicacao_codigos WHERE codigo = ?', String(codigo).toUpperCase());
    if (!r) throw new NotFoundException('Convite não encontrado.');
    const of = ofertas().find((o) => o.chave === b?.oferta);
    if (!of) throw new BadRequestException('Escolha um plano.');
    const barbearia = String(b?.barbearia || '').trim().slice(0, 120);
    const telefone = String(b?.telefone || '').replace(/\D/g, '').slice(0, 13);
    if (barbearia.length < 2) throw new BadRequestException('Informe o nome da barbearia.');
    if (telefone.length < 10) throw new BadRequestException('Informe um WhatsApp com DDD.');
    this.db.run(`INSERT INTO indicacoes (empresa_id, oferta, barbearia, responsavel, telefone, cidade, credito, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      r.empresa_id, of.chave, barbearia, String(b?.responsavel || '').slice(0, 80), telefone, String(b?.cidade || '').slice(0, 80), of.ganho, agoraLocal());
    return { ok: true };
  }

  /** Criador: todas as indicações da plataforma. */
  @Get('plataforma')
  todas(@Req() req: any) {
    this.ok();
    this.soCriador(req);
    return this.db.all(`SELECT i.*, e.nome indicou FROM indicacoes i LEFT JOIN plataforma_empresas e ON e.id = i.empresa_id ORDER BY i.criado_em DESC`);
  }

  /** Criador: registra que o indicado assinou (com a data do primeiro pagamento) ou que desistiu. */
  @Post('plataforma/:id/status')
  mudar(@Req() req: any, @Param('id') id: string, @Body() b: any) {
    this.ok();
    this.soCriador(req);
    const i = this.db.get<any>('SELECT * FROM indicacoes WHERE id = ?', Number(id));
    if (!i) throw new NotFoundException('Indicação não encontrada.');
    if (!STATUS.includes(b?.status) || b.status === 'liberado') throw new BadRequestException('Status inválido.');
    if (i.status === 'liberado') throw new BadRequestException('Este crédito já foi liberado.');
    if (b.status === 'assinou') {
      const pago = /^\d{4}-\d{2}-\d{2}$/.test(b?.pago_em || '') ? b.pago_em : ymd(new Date());
      const libera = ymd(addDays(new Date(pago + 'T12:00:00'), REGRAS_INDICACAO.carencia_dias));
      this.db.run("UPDATE indicacoes SET status = 'assinou', pago_em = ?, libera_em = ? WHERE id = ?", pago, libera, i.id);
    } else this.db.run('UPDATE indicacoes SET status = ?, pago_em = NULL, libera_em = NULL WHERE id = ?', b.status, i.id);
    this.processar(i.empresa_id);
    return this.db.get('SELECT * FROM indicacoes WHERE id = ?', i.id);
  }

  private soCriador(req: any) {
    const u = this.db.get<any>('SELECT criador FROM usuarios WHERE id = ?', req.user?.id);
    if (!u?.criador) throw new ForbiddenException('Só o criador do Navalha gerencia as indicações.');
  }
}

