import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { Db } from './db';
import { agoraLocal } from './util';

const r2 = (v: number) => Math.round(v * 100) / 100;

@Controller('estoque')
export class EstoqueController {
  constructor(private db: Db) {}

  /** Entradas e saídas, da mais nova para a mais antiga. */
  @Get('movimentos')
  movimentos() {
    return this.db.all(
      `SELECT m.*, p.nome, f.nome filial FROM estoque_movimentos m JOIN produtos p ON p.id = m.produto_id LEFT JOIN filiais f ON f.id = m.filial_id
       ORDER BY m.criado_em DESC, m.id DESC`);
  }

  @Get('movimentos/:id')
  movimento(@Param('id') id: string) {
    const m = this.db.get<any>(
      `SELECT m.*, p.nome, f.nome filial FROM estoque_movimentos m JOIN produtos p ON p.id = m.produto_id LEFT JOIN filiais f ON f.id = m.filial_id WHERE m.id = ?`, Number(id));
    if (!m) throw new NotFoundException('Movimentação não encontrada.');
    return m;
  }

  /** Lança várias entradas/saídas de uma vez. Entrada com custo atualiza o custo do produto; saída não pode deixar o estoque negativo. */
  @Post('movimentos')
  lancar(@Body() b: any) {
    const itens: any[] = Array.isArray(b?.itens) ? b.itens : [];
    if (!itens.length) throw new BadRequestException('Adicione ao menos um produto.');
    const saldo = new Map<number, number>();
    const prontos = itens.map((it, n) => {
      const p = this.db.get<any>('SELECT * FROM produtos WHERE id = ?', Number(it?.produto_id));
      if (!p) throw new BadRequestException(`Item ${n + 1}: produto não encontrado.`);
      const qtd = Number(it.quantidade);
      if (!Number.isInteger(qtd) || qtd <= 0) throw new BadRequestException(`${p.nome}: a quantidade deve ser um número inteiro maior que zero.`);
      if (!['entrada', 'saida'].includes(it.tipo)) throw new BadRequestException(`${p.nome}: escolha entrada ou saída.`);
      const filial = Number(it.filial_id);
      if (!this.db.get('SELECT 1 FROM filiais WHERE id = ?', filial)) throw new BadRequestException(`${p.nome}: escolha a filial.`);
      if (filial !== p.filial_id) throw new BadRequestException(`${p.nome} é da outra filial.`);
      const custo = it.custo_unit === '' || it.custo_unit == null ? null : r2(Number(it.custo_unit));
      if (custo !== null && !(custo >= 0)) throw new BadRequestException(`${p.nome}: valor de custo inválido.`);
      const atual = saldo.has(p.id) ? saldo.get(p.id)! : p.estoque_atual;
      const novo = it.tipo === 'entrada' ? atual + qtd : atual - qtd;
      if (novo < 0) throw new BadRequestException(`${p.nome}: estoque insuficiente (há ${Math.max(atual, 0)}).`);
      saldo.set(p.id, novo);
      return { p, qtd, tipo: it.tipo, filial, custo, obs: it.observacao ? String(it.observacao).trim() || null : null };
    });
    const quando = agoraLocal();
    this.db.tx(() => {
      for (const it of prontos) {
        this.db.run('INSERT INTO estoque_movimentos (produto_id, filial_id, tipo, quantidade, custo_unit, observacao, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          it.p.id, it.filial, it.tipo, it.qtd, it.custo ?? it.p.custo ?? null, it.obs, quando, quando);
        this.db.run(`UPDATE produtos SET estoque_atual = estoque_atual ${it.tipo === 'entrada' ? '+' : '-'} ? ${it.tipo === 'entrada' && it.custo !== null ? ', custo = ?' : ''} WHERE id = ?`,
          it.qtd, ...(it.tipo === 'entrada' && it.custo !== null ? [it.custo] : []), it.p.id);
      }
    });
    return { ok: true, lancados: prontos.length };
  }

  /** Estoque atual com valor de estoque (custo) e potencial de venda (preço). */
  @Get('atual')
  atual(@Query('filial') f?: string, @Query('status') status?: string) {
    const w: string[] = [];
    const p: any[] = [];
    if (f) { w.push('p.filial_id = ?'); p.push(Number(f)); }
    if (status === 'acima') w.push('p.estoque_atual > p.estoque_minimo');
    if (status === 'abaixo') w.push('p.estoque_atual < p.estoque_minimo');
    return this.db.all<any>(
      `SELECT p.id, p.nome produto, f.nome filial, p.estoque_atual, p.estoque_minimo, p.custo, p.preco FROM produtos p LEFT JOIN filiais f ON f.id = p.filial_id
       ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY lower(p.nome)`, ...p)
      .map((x) => {
        const q = Math.max(x.estoque_atual, 0);
        return { ...x, valor_estoque: r2(q * (x.custo ?? 0)), potencial: r2(q * (x.preco ?? 0)) };
      });
  }

  /** Corrige o estoque atual (inventário). A diferença fica registrada como entrada ou saída de ajuste. */
  @Patch('atual/:id')
  ajustar(@Param('id') id: string, @Body() b: any) {
    const p = this.db.get<any>('SELECT * FROM produtos WHERE id = ?', Number(id));
    if (!p) throw new NotFoundException('Produto não encontrado.');
    const novo = Number(b?.estoque_atual);
    if (!Number.isInteger(novo) || novo < 0) throw new BadRequestException('O estoque atual deve ser um número inteiro de 0 para cima.');
    const dif = novo - p.estoque_atual;
    if (!dif) return { ok: true };
    const quando = agoraLocal();
    this.db.tx(() => {
      this.db.run('INSERT INTO estoque_movimentos (produto_id, filial_id, tipo, quantidade, custo_unit, observacao, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        p.id, p.filial_id, dif > 0 ? 'entrada' : 'saida', Math.abs(dif), p.custo ?? null, 'Ajuste de estoque', quando, quando);
      this.db.run('UPDATE produtos SET estoque_atual = ? WHERE id = ?', novo, p.id);
    });
    return { ok: true };
  }
}
