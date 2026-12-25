import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { MSG_PADRAO, trocarTags } from './marketing.controller';
import { auditar, refAssinatura } from './auditoria';
import { Db } from './db';
import { addDays, isYmd, ymd } from './util';
import { liquidacoes, r2, saldos, soma, TAXA_SAQUE } from './recebiveis';

const agora = () => {
  const d = new Date();
  return `${ymd(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};
const num = (v: any) => (v === '' || v === null || v === undefined ? null : Number(v));

// ───────────────────────────── Planos ─────────────────────────────

const PERIODICIDADES = [7, 15, 21, 30];
const BLOQUEIOS = [30, 60, 90];

/** Limpa as regras do plano (serviços, categorias, profissionais, dias e produtos) vindas do formulário. */
function regrasDe(r: any) {
  const lista = (v: any) => (Array.isArray(v) ? v : []);
  const pct = (v: any, campo: string) => {
    const n = Number(v);
    if (!(n >= 0 && n <= 100)) throw new BadRequestException(`${campo}: o desconto deve estar entre 0 e 100%.`);
    return n;
  };
  return {
    catServicos: lista(r?.catServicos).map((c: any) => ({ categoria: String(c.categoria), desconto: pct(c.desconto, c.categoria) })),
    servicos: lista(r?.servicos).map((s: any) => ({ servico_id: Number(s.servico_id), desconto: pct(s.desconto, 'Serviço'), gratuitos: Math.max(0, Math.floor(Number(s.gratuitos) || 0)) })),
    profissionais: lista(r?.profissionais).map(Number).filter(Boolean),
    dias: lista(r?.dias).map(Number).filter((d: number) => d >= 0 && d <= 6),
    catProdutos: lista(r?.catProdutos).map((c: any) => ({ categoria: String(c.categoria), desconto: pct(c.desconto, c.categoria) })),
    produtos: lista(r?.produtos).map((p: any) => {
      const valor = Number(p.valor);
      if (!(valor >= 0)) throw new BadRequestException('Produto: informe um valor válido.');
      return { produto_id: Number(p.produto_id), valor };
    }),
  };
}

@Controller('planos')
export class PlanosController {
  constructor(private db: Db) {}

  @Get()
  listar() {
    return this.db.all(`SELECT p.id, p.nome, p.valor, p.cor, p.oculto, p.mais_vendido, p.ordem, p.criado_em, p.atualizado_em,
      (SELECT COUNT(*) FROM assinaturas a WHERE a.plano_id = p.id AND a.status IN ('ativa','inadimplente')) assinantes
      FROM planos p WHERE p.ativo = 1 ORDER BY p.id`);
  }

  /** Listas usadas no formulário do plano. */
  @Get('opcoes')
  opcoes() {
    const servicos = this.db.all<any>("SELECT id, nome, preco, COALESCE(categoria, 'Barbearia') categoria FROM servicos ORDER BY nome");
    const produtos = this.db.all<any>("SELECT id, nome, preco, COALESCE(categoria, 'Produtos') categoria FROM produtos ORDER BY nome");
    return {
      servicos, produtos,
      categoriasServico: [...new Set(servicos.map((s) => s.categoria))].sort(),
      categoriasProduto: [...new Set(produtos.map((s) => s.categoria))].sort(),
      profissionais: this.db.all('SELECT id, nome FROM profissionais WHERE ativo = 1 ORDER BY nome'),
    };
  }

  @Get('exibicao')
  exibicao() {
    return this.db.all('SELECT id, nome, mais_vendido FROM planos WHERE ativo = 1 ORDER BY ordem, nome');
  }

  /** Ordem de exibição (a ordem da lista) e selo "Mais vendido". */
  @Put('exibicao')
  salvarExibicao(@Body() b: any) {
    const itens = Array.isArray(b?.itens) ? b.itens : [];
    if (!itens.length) throw new BadRequestException('Nada para salvar.');
    itens.forEach((i: any, n: number) => this.db.run('UPDATE planos SET ordem = ?, mais_vendido = ? WHERE id = ?', n + 1, i.mais_vendido ? 1 : 0, Number(i.id)));
    return { ok: true };
  }

  @Get(':id')
  ver(@Param('id') id: string) {
    const p = this.db.get<any>('SELECT * FROM planos WHERE id = ? AND ativo = 1', Number(id));
    if (!p) throw new NotFoundException('Plano não encontrado.');
    return { ...p, regras: regrasDe(p.regras ? JSON.parse(p.regras) : {}) };
  }

  private dados(b: any) {
    const nome = String(b?.nome || '').trim();
    if (!nome) throw new BadRequestException('Informe o nome do plano.');
    const valor = Number(b?.valor);
    if (!(valor > 0)) throw new BadRequestException('Informe o valor do plano.');
    const max = Number(b?.max_simultaneos) || 1;
    if (![1, 2, 4].includes(max)) throw new BadRequestException('Quantidade máxima de serviços simultâneos inválida.');
    const per = num(b?.periodicidade_dias);
    if (per !== null && !PERIODICIDADES.includes(per)) throw new BadRequestException('Periodicidade inválida.');
    const bloq = num(b?.bloqueio_dias);
    if (bloq !== null && !BLOQUEIOS.includes(bloq)) throw new BadRequestException('Bloqueio inválido.');
    const contrato = b?.contrato === undefined ? undefined : b.contrato ? String(b.contrato) : null;
    if (contrato && !/^data:application\/pdf;base64,/.test(contrato)) throw new BadRequestException('O contrato deve ser um arquivo PDF.');
    return {
      nome, valor, cor: b?.cor || '#1E88E5', taxa_cashback: num(b?.taxa_cashback), qtde_disponivel: num(b?.qtde_disponivel),
      bloqueio_dias: bloq, max_simultaneos: max, periodicidade_dias: per, oculto: b?.oculto ? 1 : 0,
      regras: JSON.stringify(regrasDe(b?.regras)), ...(contrato !== undefined && { contrato, contrato_nome: contrato ? String(b?.contrato_nome || 'contrato.pdf') : null }),
    };
  }

  @Post()
  criar(@Body() b: any) {
    const d = this.dados(b);
    const ordem = (this.db.get<any>('SELECT COALESCE(MAX(ordem), 0) + 1 n FROM planos').n);
    const cols = Object.keys(d);
    const r = this.db.run(`INSERT INTO planos (${cols.join(',')}, filial_id, ordem, criado_em, atualizado_em) VALUES (${cols.map(() => '?').join(',')}, 1, ?, ?, ?)`,
      ...Object.values(d), ordem, agora(), agora());
    return { id: Number(r.lastInsertRowid) };
  }

  @Put(':id')
  editar(@Param('id') id: string, @Body() b: any) {
    const d = this.dados(b);
    const cols = Object.keys(d);
    const r = this.db.run(`UPDATE planos SET ${cols.map((c) => `${c} = ?`).join(',')}, atualizado_em = ? WHERE id = ? AND ativo = 1`, ...Object.values(d), agora(), Number(id));
    if (!r.changes) throw new NotFoundException('Plano não encontrado.');
    return { ok: true };
  }

  /** Exclusão lógica: o histórico de assinaturas continua apontando para o plano. */
  @Delete(':id')
  remover(@Param('id') id: string) {
    const n = this.db.get<any>("SELECT COUNT(*) n FROM assinaturas WHERE plano_id = ? AND status IN ('ativa','inadimplente')", Number(id)).n;
    if (n) throw new BadRequestException(`Este plano tem ${n} assinatura(s) ativa(s). Migre ou cancele as assinaturas antes de excluir.`);
    const r = this.db.run('UPDATE planos SET ativo = 0 WHERE id = ?', Number(id));
    if (!r.changes) throw new NotFoundException('Plano não encontrado.');
    return { ok: true };
  }
}

// ───────────────────────── Cliente pré aprovado ─────────────────────────

@Controller('assinaturas/pre-aprovados')
export class PreAprovadosController {
  constructor(private db: Db) {}

  @Get()
  listar(@Query('status') status?: string) {
    return this.db.all(`SELECT pa.*, c.nome cliente, c.telefone, p.nome plano, p.valor, pr.nome vendedor FROM pre_aprovacoes pa
      JOIN clientes c ON c.id = pa.cliente_id JOIN planos p ON p.id = pa.plano_id LEFT JOIN profissionais pr ON pr.id = pa.vendedor_id
      ${status ? 'WHERE pa.status = ?' : ''} ORDER BY pa.id DESC`, ...(status ? [status] : []));
  }

  @Post()
  criar(@Body() b: any) {
    const cliente = Number(b?.cliente_id), plano = Number(b?.plano_id), vendedor = Number(b?.vendedor_id);
    if (!cliente) throw new BadRequestException('Selecione o cliente.');
    if (!plano || !this.db.get('SELECT 1 FROM planos WHERE id = ? AND ativo = 1', plano)) throw new BadRequestException('Selecione o plano.');
    if (!vendedor) throw new BadRequestException('Informe quem vendeu.');
    if (!isYmd(b?.data_inicio)) throw new BadRequestException('Informe a data de início.');
    if (this.db.get("SELECT 1 FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa','inadimplente')", cliente))
      throw new BadRequestException('Este cliente já tem uma assinatura ativa.');
    if (this.db.get("SELECT 1 FROM pre_aprovacoes WHERE cliente_id = ? AND status IN ('sem_cartao','aguardando_cartao')", cliente))
      throw new BadRequestException('Este cliente já tem uma pré-aprovação aguardando cartão.');
    const r = this.db.run('INSERT INTO pre_aprovacoes (cliente_id, plano_id, data_inicio, vendedor_id) VALUES (?, ?, ?, ?)', cliente, plano, b.data_inicio, vendedor);
    return { id: Number(r.lastInsertRowid) };
  }

  private msgPreAprovado() {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'whatsapp_mensagens'");
    return (v && JSON.parse(v.valor).pre_aprovado) || MSG_PADRAO.pre_aprovado;
  }

  /** Marca o link como enviado e devolve a mensagem de WhatsApp para o cliente cadastrar o cartão. */
  @Post(':id/link')
  link(@Param('id') id: string) {
    const pa = this.db.get<any>(`SELECT pa.*, c.nome cliente, c.telefone, p.nome plano, p.valor FROM pre_aprovacoes pa
      JOIN clientes c ON c.id = pa.cliente_id JOIN planos p ON p.id = pa.plano_id WHERE pa.id = ?`, Number(id));
    if (!pa) throw new NotFoundException();
    if (pa.status === 'sucesso') throw new BadRequestException('Esta assinatura já foi ativada.');
    this.db.run("UPDATE pre_aprovacoes SET status = 'aguardando_cartao', link_enviado_em = ? WHERE id = ?", agora(), pa.id);
    const valor = pa.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return {
      telefone: pa.telefone,
      // Texto da Marketing › Configurações de WhatsApp (link de plano pré-aprovado)
      mensagem: trocarTags(this.msgPreAprovado(), { cliente: pa.cliente, plano: `${pa.plano} (${valor}/mês)`, empresa: this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'empresa_nome'")?.valor || 'Navalha Barbearia' }),
    };
  }

  /** Ativa como assinatura manual (boleto/pix) enquanto o cartão não é cadastrado. */
  @Post(':id/ativar')
  ativar(@Param('id') id: string, @Req() req: any) {
    const pa = this.db.get<any>('SELECT pa.*, p.valor FROM pre_aprovacoes pa JOIN planos p ON p.id = pa.plano_id WHERE pa.id = ?', Number(id));
    if (!pa) throw new NotFoundException();
    if (pa.status === 'sucesso') throw new BadRequestException('Esta assinatura já foi ativada.');
    if (this.db.get("SELECT 1 FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa','inadimplente')", pa.cliente_id))
      throw new BadRequestException('Este cliente já tem uma assinatura ativa.');
    const dia = Math.min(Number(pa.data_inicio.slice(8, 10)), 28);
    const r = this.db.run(`INSERT INTO assinaturas (cliente_id, plano_id, tipo, valor, data_inicio, dia_cobranca, status, vendedor_id)
      VALUES (?, ?, 'boleto_pix', ?, ?, ?, 'ativa', ?)`, pa.cliente_id, pa.plano_id, pa.valor, pa.data_inicio, dia, pa.vendedor_id);
    this.db.run("UPDATE pre_aprovacoes SET status = 'sucesso', motivo = NULL, assinatura_id = ? WHERE id = ?", Number(r.lastInsertRowid), pa.id);
    auditar(this.db, refAssinatura(this.db, Number(r.lastInsertRowid)), req?.user?.nome, 'Criação');
    return { assinatura_id: Number(r.lastInsertRowid) };
  }

  @Delete(':id')
  remover(@Param('id') id: string) {
    const r = this.db.run('DELETE FROM pre_aprovacoes WHERE id = ?', Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }
}

// ───────────────────────── Cliente pré cancelado ─────────────────────────

export const MOTIVOS_CANCELAMENTO = [
  'Disponibilidade de horário', 'Financeiro', 'Frequência', 'Insatisfação com o atendimento', 'Mudança de bairro', 'Mudança de cidade',
  'Não quis informar', 'Reajuste', 'Saída de profissional', 'Upgrade', 'Downgrade', 'Cashback', 'Retentativas de cobrança excedidas',
];

/** Cancela as assinaturas cuja data final chegou. */
export function processarPreCancelamentos(db: Db) {
  const hoje = ymd(new Date());
  for (const pc of db.all<any>("SELECT pc.*, a.status st FROM pre_cancelamentos pc JOIN assinaturas a ON a.id = pc.assinatura_id WHERE pc.status = 'aguardando' AND pc.data_final <= ?", hoje)) {
    if (pc.st === 'cancelada') {
      db.run("UPDATE pre_cancelamentos SET status = 'erro', obs = 'A assinatura já estava cancelada.' WHERE id = ?", pc.id);
      continue;
    }
    db.run("UPDATE assinaturas SET status = 'cancelada', cancelada_em = ? WHERE id = ?", pc.data_final, pc.assinatura_id);
    db.run("UPDATE pre_cancelamentos SET status = 'sucesso' WHERE id = ?", pc.id);
    auditar(db, refAssinatura(db, pc.assinatura_id), 'Sistema (pré-cancelamento)', 'Alteração', [{ campo: 'Status', antigo: 'Ativa', novo: 'Cancelada' }]);
  }
}

@Controller('assinaturas/pre-cancelados')
export class PreCanceladosController {
  constructor(private db: Db) {}

  @Get()
  listar(@Query('status') status?: string) {
    processarPreCancelamentos(this.db);
    return this.db.all(`SELECT pc.*, c.nome cliente, p.nome plano FROM pre_cancelamentos pc JOIN assinaturas a ON a.id = pc.assinatura_id
      JOIN clientes c ON c.id = a.cliente_id JOIN planos p ON p.id = a.plano_id ${status ? 'WHERE pc.status = ?' : ''} ORDER BY pc.id DESC`, ...(status ? [status] : []));
  }

  /** Assinaturas que ainda podem ser pré-canceladas. */
  @Get('opcoes')
  opcoes() {
    return {
      motivos: MOTIVOS_CANCELAMENTO,
      assinaturas: this.db.all(`SELECT a.id, c.nome cliente, p.nome plano FROM assinaturas a JOIN clientes c ON c.id = a.cliente_id JOIN planos p ON p.id = a.plano_id
        WHERE a.status IN ('ativa','inadimplente') AND a.id NOT IN (SELECT assinatura_id FROM pre_cancelamentos WHERE status = 'aguardando') ORDER BY c.nome`),
    };
  }

  @Post()
  criar(@Body() b: any) {
    const a = this.db.get<any>("SELECT * FROM assinaturas WHERE id = ? AND status IN ('ativa','inadimplente')", Number(b?.assinatura_id));
    if (!a) throw new BadRequestException('Selecione o cliente.');
    if (!isYmd(b?.data_final)) throw new BadRequestException('Informe a data final.');
    if (b.data_final < ymd(new Date())) throw new BadRequestException('A data final não pode estar no passado.');
    if (!MOTIVOS_CANCELAMENTO.includes(b?.motivo)) throw new BadRequestException('Selecione o motivo do cancelamento.');
    if (this.db.get("SELECT 1 FROM pre_cancelamentos WHERE assinatura_id = ? AND status = 'aguardando'", a.id))
      throw new BadRequestException('Este cliente já tem um cancelamento agendado.');
    const r = this.db.run('INSERT INTO pre_cancelamentos (assinatura_id, data_final, motivo) VALUES (?, ?, ?)', a.id, b.data_final, b.motivo);
    processarPreCancelamentos(this.db);
    return { id: Number(r.lastInsertRowid) };
  }

  @Delete(':id')
  remover(@Param('id') id: string) {
    const pc = this.db.get<any>('SELECT * FROM pre_cancelamentos WHERE id = ?', Number(id));
    if (!pc) throw new NotFoundException();
    if (pc.status === 'sucesso') throw new BadRequestException('Este cancelamento já foi processado. Para reativar, crie uma nova assinatura.');
    this.db.run('DELETE FROM pre_cancelamentos WHERE id = ?', pc.id);
    return { ok: true };
  }
}

// ───────────────────────────── Navalha Pay ─────────────────────────────

/** Saque só em dias úteis, das 8h às 16h30. */
const horarioDeSaque = (d = new Date()) => {
  const min = d.getHours() * 60 + d.getMinutes();
  return d.getDay() >= 1 && d.getDay() <= 5 && min >= 8 * 60 && min <= 16 * 60 + 30;
};

@Controller('navalha-pay')
export class NavalhaPayController {
  constructor(private db: Db) {}

  private config<T>(chave: string, padrao: T): T {
    const v = this.db.get<any>('SELECT valor FROM configuracoes WHERE chave = ?', chave)?.valor;
    if (v === undefined) return padrao;
    try { return JSON.parse(v); } catch { return v as T; }
  }

  @Get('dashboard')
  dashboard() {
    processarPreCancelamentos(this.db);
    const c = this.db.get<any>(`SELECT COUNT(*) total, SUM(status = 'ativa') em_dia, SUM(status = 'inadimplente') atrasados,
      AVG(COALESCE(valor_proxima_fatura, valor)) ticket FROM assinaturas WHERE status IN ('ativa','inadimplente')`);
    const comandas = this.db.get<any>("SELECT AVG(total) t FROM comandas WHERE status = 'fechada' AND forma_pagamento = 'navalha_pay' AND data >= ?",
      ymd(addDays(new Date(), -30)));
    return {
      clientes: { total: c.total, emDia: c.em_dia || 0, atrasados: c.atrasados || 0, inadimplencia: c.total ? r2(((c.atrasados || 0) / c.total) * 100) : 0 },
      ticket: { assinaturas: r2(c.ticket || 0), comandas: r2(comandas?.t || 0) },
      saldos: saldos(this.db.conn),
    };
  }

  @Get('saque')
  saque() {
    return {
      saldos: saldos(this.db.conn), chave: this.config('pix_chave', ''), taxa: TAXA_SAQUE, horario: horarioDeSaque(),
      historico: this.db.all('SELECT * FROM saques ORDER BY criado_em DESC LIMIT 10'),
    };
  }

  @Post('saque')
  sacar(@Body() b: any) {
    const valor = r2(Number(b?.valor));
    const chave = this.config('pix_chave', '');
    if (!(valor > 0)) throw new BadRequestException('Informe um valor.');
    if (valor <= TAXA_SAQUE) throw new BadRequestException('O valor precisa ser maior que a taxa PIX.');
    if (!chave) throw new BadRequestException('Nenhuma chave PIX vinculada.');
    if (valor > saldos(this.db.conn).disponivel) throw new BadRequestException('Valor acima do saldo disponível.');
    if (!horarioDeSaque()) throw new BadRequestException('Saques são feitos em dias úteis, das 8h às 16h30.');
    const r = this.db.run('INSERT INTO saques (criado_em, chave_pix, valor, taxa) VALUES (?, ?, ?, ?)', agora(), chave, valor, TAXA_SAQUE);
    return { id: Number(r.lastInsertRowid) };
  }

  @Get('antecipacao')
  antecipacao() {
    return { ...this.config('antecipacao', { status: 'nao_solicitada', registro: [] as any[] }), saldos: saldos(this.db.conn), taxa: 2.49 };
  }

  @Post('antecipacao')
  solicitarAntecipacao() {
    const atual = this.config<any>('antecipacao', { status: 'nao_solicitada', registro: [] });
    if (atual.status !== 'nao_solicitada') throw new BadRequestException('A antecipação já foi solicitada.');
    const novo = { status: 'em_analise', registro: [{ em: agora(), texto: 'Condições aceitas e dados enviados para análise.' }] };
    this.db.run("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('antecipacao', ?)", JSON.stringify(novo));
    return novo;
  }

  /** Extrato da conta: créditos (liquidações) e débitos (saques) no período. */
  @Get('transacoes')
  transacoes(@Query() q: any) {
    const ate = isYmd(q.ate) ? q.ate : ymd(new Date());
    const de = isYmd(q.de) ? q.de : ymd(addDays(new Date(), -7));
    if (de > ate) throw new BadRequestException('A data inicial deve ser anterior à final.');
    const creditos = liquidacoes(this.db.conn, de, ate).filter((l) => !l.previsto).map((l) => ({
      id: l.id, data: l.data_liquidacao, descricao: `Assinatura ${l.plano} · ${l.cliente}`, tipo: 'Crédito', valor: l.valor_liquido, status: 'Liquidado',
    }));
    const debitos = this.db.all<any>("SELECT * FROM saques WHERE substr(criado_em, 1, 10) BETWEEN ? AND ? ORDER BY criado_em", de, ate).map((s) => ({
      id: `SQ-${s.id}`, data: s.criado_em.slice(0, 10), descricao: `Saque PIX · ${s.chave_pix}`, tipo: 'Débito', valor: s.valor,
      status: s.status === 'pago' ? 'Pago' : s.status === 'estornado' ? 'Estornado' : 'Em análise',
    }));
    const credito = soma(creditos.map((c) => ({ valor_liquido: c.valor })));
    const debito = r2(debitos.filter((d) => d.status !== 'Estornado').reduce((s, d) => s + d.valor, 0));
    return {
      de, ate, saldos: saldos(this.db.conn), totais: { credito, debito, saldo: r2(credito - debito) },
      transacoes: [...creditos, ...debitos].sort((x, y) => y.data.localeCompare(x.data)),
    };
  }
}
