import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { auditar, refAssinatura, STATUS_ASSINATURA } from './auditoria';
import { Db } from './db';
import { isHm, isYmd, toMin } from './util';
import { processarPreCancelamentos } from './navalhapay.controller';

@Controller('feriados')
export class FeriadosController {
  constructor(private db: Db) {}

  @Get()
  listar(@Query('q') q?: string) {
    const like = `%${q || ''}%`;
    return this.db.all(
      `SELECT h.*, f.nome filial FROM feriados h JOIN filiais f ON f.id = h.filial_id
       WHERE h.nome LIKE ? OR f.nome LIKE ? OR h.dia LIKE ? ORDER BY h.dia`, like, like, like);
  }

  private validar(b: any, id = 0) {
    if (!b?.nome || String(b.nome).trim().length < 2) throw new BadRequestException('Informe o nome do feriado.');
    if (!isYmd(b.dia)) throw new BadRequestException('Data inválida.');
    if (!['aberto', 'fechado'].includes(b.status ?? 'aberto')) throw new BadRequestException('Status inválido.');
    if (!isHm(b.inicio) || !isHm(b.fim) || toMin(b.inicio) >= toMin(b.fim)) throw new BadRequestException('Horário inválido: o início deve ser antes do fim.');
    if (!this.db.get('SELECT id FROM filiais WHERE id = ?', Number(b.filial_id))) throw new BadRequestException('Filial inválida.');
    if (this.db.get('SELECT 1 FROM feriados WHERE dia = ? AND filial_id = ? AND id <> ?', b.dia, Number(b.filial_id), id)) throw new BadRequestException('Esta filial já tem um horário de feriado neste dia.');
  }

  /** Quantos agendamentos já marcados ficaram fora do horário do feriado. */
  private fora(b: any) {
    return this.db.get<any>(`SELECT COUNT(*) n FROM agendamentos WHERE filial_id = ? AND substr(inicio, 1, 10) = ? AND status = 'agendado' AND (? = 'fechado' OR substr(inicio, 12, 5) < ? OR substr(fim, 12, 5) > ?)`,
      Number(b.filial_id), b.dia, b.status ?? 'aberto', b.inicio, b.fim)!.n;
  }

  @Post()
  criar(@Body() b: any) {
    this.validar(b);
    const r = this.db.run('INSERT INTO feriados (nome, dia, filial_id, inicio, fim, status) VALUES (?, ?, ?, ?, ?, ?)',
      String(b.nome).trim(), b.dia, Number(b.filial_id), b.inicio, b.fim, b.status ?? 'aberto');
    return { id: Number(r.lastInsertRowid), fora: this.fora(b) };
  }

  @Put(':id')
  editar(@Param('id') id: string, @Body() b: any) {
    this.validar(b, Number(id));
    const r = this.db.run('UPDATE feriados SET nome = ?, dia = ?, filial_id = ?, inicio = ?, fim = ?, status = ? WHERE id = ?',
      String(b.nome).trim(), b.dia, Number(b.filial_id), b.inicio, b.fim, b.status ?? 'aberto', Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true, fora: this.fora(b) };
  }

  @Delete(':id')
  remover(@Param('id') id: string) {
    const r = this.db.run('DELETE FROM feriados WHERE id = ?', Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }
}

@Controller('assinaturas')
export class AssinaturasController {
  constructor(private db: Db) {}

  @Get()
  listar(@Query() q: any) {
    const where: string[] = [];
    const p: any[] = [];
    if (q.tipo) { where.push('a.tipo = ?'); p.push(q.tipo); }
    processarPreCancelamentos(this.db);
    if (q.plano) { where.push('a.plano_id = ?'); p.push(Number(q.plano)); }
    if (q.cliente) { where.push('a.cliente_id = ?'); p.push(Number(q.cliente)); }
    if (isYmd(q.ate)) { where.push('a.data_inicio <= ?'); p.push(q.ate); }
    if (q.status === 'vigentes') where.push("a.status IN ('ativa','inadimplente')");
    else if (q.status) { where.push('a.status = ?'); p.push(q.status); }
    else where.push("a.status <> 'cancelada'");
    const ord = q.ordem === 'valor' ? 'a.valor' : 'c.nome';
    const dir = q.dir === 'desc' ? 'DESC' : 'ASC';
    return this.db.all(
      `SELECT a.*, c.nome cliente, c.telefone, p.nome plano, p.cor plano_cor FROM assinaturas a
       JOIN clientes c ON c.id = a.cliente_id JOIN planos p ON p.id = a.plano_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${ord} ${dir}`, ...p);
  }

  @Get('planos')
  planos() {
    return this.db.all('SELECT * FROM planos WHERE ativo = 1 ORDER BY ordem, nome');
  }

  /** Alteração em lote: valor (todas as faturas ou só a próxima) ou dia de cobrança. */
  @Patch('lote')
  lote(@Body() b: any, @Req() req: any) {
    const ids: number[] = Array.isArray(b?.ids) ? b.ids.map(Number).filter(Boolean) : [];
    if (!ids.length) throw new BadRequestException('Selecione ao menos uma assinatura.');
    const marks = ids.map(() => '?').join(',');
    const antes = this.db.all<any>(`SELECT * FROM assinaturas WHERE id IN (${marks})`, ...ids);
    const registrar = (col: string, campo: string, novo: any, fmt = (v: any) => v) => {
      for (const a of antes) if (a[col] !== novo) auditar(this.db, refAssinatura(this.db, a.id), req?.user?.nome, 'Alteração', [{ campo, antigo: a[col] == null ? '—' : fmt(a[col]), novo: fmt(novo) }]);
    };
    const real = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;
    if (b.valor !== undefined) {
      const v = Number(b.valor);
      if (!(v > 0)) throw new BadRequestException('Informe um valor maior que zero.');
      const col = b.apenasProximaFatura ? 'valor_proxima_fatura' : 'valor';
      const r = this.db.run(`UPDATE assinaturas SET ${col} = ? WHERE id IN (${marks})`, v, ...ids);
      registrar(col, b.apenasProximaFatura ? 'Valor da próxima fatura' : 'Valor', v, real);
      return { alteradas: Number(r.changes) };
    }
    if (b.diaCobranca !== undefined) {
      const d = Number(b.diaCobranca);
      if (!Number.isInteger(d) || d < 1 || d > 28) throw new BadRequestException('O dia de cobrança deve estar entre 1 e 28.');
      const r = this.db.run(`UPDATE assinaturas SET dia_cobranca = ? WHERE id IN (${marks})`, d, ...ids);
      registrar('dia_cobranca', 'Dia de cobrança', d);
      return { alteradas: Number(r.changes) };
    }
    throw new BadRequestException('Nada para alterar.');
  }

  @Patch(':id/status')
  status(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const ok = ['ativa', 'inadimplente', 'cancelada', 'erro_pre_aprovacao'];
    if (!ok.includes(b?.status)) throw new BadRequestException('Status inválido.');
    const antes = this.db.get<any>('SELECT status FROM assinaturas WHERE id = ?', Number(id));
    const r = this.db.run("UPDATE assinaturas SET status = ?, cancelada_em = CASE WHEN ? = 'cancelada' THEN date('now') ELSE NULL END WHERE id = ?",
      b.status, b.status, Number(id));
    if (!r.changes) throw new NotFoundException();
    if (antes && antes.status !== b.status)
      auditar(this.db, refAssinatura(this.db, Number(id)), req?.user?.nome, 'Alteração', [{ campo: 'Status', antigo: STATUS_ASSINATURA[antes.status], novo: STATUS_ASSINATURA[b.status] }]);
    return { ok: true };
  }
}

/** Cadastros simples (clientes, profissionais, serviços, produtos, planos) com lista de colunas permitidas. */
const TABELAS: Record<string, { cols: string[]; ordem: string; obrig: string[] }> = {
  clientes: { cols: ['nome', 'telefone', 'email', 'filial_id'], ordem: 'nome', obrig: ['nome'] },
  profissionais: { cols: ['nome', 'filial_id', 'cor', 'ativo', 'contrato_status', 'contrato_vence', 'inicio_expediente', 'fim_expediente', 'comissao_servico_pct', 'comissao_produto_pct'], ordem: 'nome', obrig: ['nome', 'filial_id'] },
  servicos: { cols: ['nome', 'categoria', 'duracao_min', 'preco', 'recompra_dias'], ordem: 'nome', obrig: ['nome', 'duracao_min', 'preco'] },
  produtos: { cols: ['nome', 'filial_id', 'categoria', 'preco', 'custo', 'estoque_atual', 'estoque_minimo', 'recompra_dias'], ordem: 'nome', obrig: ['nome', 'filial_id'] },
  planos: { cols: ['nome', 'valor', 'filial_id', 'cor'], ordem: 'nome', obrig: ['nome', 'valor'] },
  filiais: { cols: ['nome'], ordem: 'nome', obrig: ['nome'] },
};

@Controller('cadastros')
export class CadastrosController {
  constructor(private db: Db) {}

  private cfg(t: string) {
    const c = TABELAS[t];
    if (!c) throw new NotFoundException('Cadastro inexistente.');
    return c;
  }
  private dados(c: (typeof TABELAS)[string], b: any, criar: boolean) {
    const cols = c.cols.filter((k) => b?.[k] !== undefined);
    if (criar) for (const k of c.obrig) if (b?.[k] === undefined || b[k] === '') throw new BadRequestException(`Campo obrigatório: ${k}`);
    return { cols, vals: cols.map((k) => (b[k] === '' ? null : b[k])) };
  }

  @Get(':t')
  listar(@Param('t') t: string) {
    const c = this.cfg(t);
    return this.db.all(`SELECT * FROM ${t} ORDER BY ${c.ordem}`);
  }

  @Post(':t')
  criar(@Param('t') t: string, @Body() b: any) {
    const c = this.cfg(t);
    const { cols, vals } = this.dados(c, b, true);
    const r = this.db.run(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...vals);
    return { id: Number(r.lastInsertRowid) };
  }

  @Put(':t/:id')
  editar(@Param('t') t: string, @Param('id') id: string, @Body() b: any) {
    const c = this.cfg(t);
    const { cols, vals } = this.dados(c, b, false);
    if (!cols.length) throw new BadRequestException('Nada para alterar.');
    const r = this.db.run(`UPDATE ${t} SET ${cols.map((k) => `${k} = ?`).join(',')} WHERE id = ?`, ...vals, Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }

  @Delete(':t/:id')
  remover(@Param('t') t: string, @Param('id') id: string) {
    this.cfg(t);
    try {
      const r = this.db.run(`DELETE FROM ${t} WHERE id = ?`, Number(id));
      if (!r.changes) throw new NotFoundException();
      // O número pode ser reusado: o login não pode passar para o próximo profissional
      if (t === 'profissionais') this.db.run("DELETE FROM usuarios WHERE papel = 'profissional' AND profissional_id = ? AND empresa_id = ?", Number(id), this.db.empresaId);
    } catch (e: any) {
      if (e instanceof NotFoundException) throw e;
      throw new BadRequestException('Não é possível excluir: o registro está em uso.');
    }
    return { ok: true };
  }
}

@Controller('produtos')
export class ProdutosController {
  constructor(private db: Db) {}
  @Get('estoque-minimo')
  estoque(@Query('filial') f: string) {
    return this.db.all(
      `SELECT pr.*, fi.nome filial FROM produtos pr JOIN filiais fi ON fi.id = pr.filial_id
       WHERE pr.filial_id = ? AND pr.estoque_atual <= pr.estoque_minimo ORDER BY pr.estoque_atual`, Number(f) || 1);
  }
}
