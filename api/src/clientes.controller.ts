import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Db } from './db';
import { addDays, agoraLocal, isYmd, ymd } from './util';

export const COMO_CONHECEU = ['Cortesia', 'Eventos', 'Facebook', 'Fachada da loja', 'Google', 'Indicação', 'Instagram', 'Panfleto', 'Site'];
export const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
const CAMPOS = ['nome', 'email', 'telefone', 'como_conheceu', 'data_nascimento', 'cpf', 'cep', 'logradouro', 'bairro', 'cidade', 'uf', 'numero',
  'complemento', 'notas', 'lembrar_notas', 'foto'];
const FOTO_MAX = 2 * 1024 * 1024;

const digitos = (s: any) => String(s ?? '').replace(/\D/g, '');
export function cpfValido(c: string) {
  const d = digitos(c);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (const n of [9, 10]) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(d[n])) return false;
  }
  return true;
}
const texto = (v: any) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());

// ───────────────────────────── Clientes ─────────────────────────────
@Controller('clientes')
export class ClientesController {
  constructor(private db: Db) {}

  @Get()
  listar() {
    return this.db.all(`SELECT id, ${CAMPOS.filter((c) => c !== 'foto').join(', ')}, criado_em, atualizado_em FROM clientes ORDER BY id DESC`);
  }

  @Get('opcoes')
  opcoes() {
    return { comoConheceu: COMO_CONHECEU, ufs: UFS };
  }

  @Get(':id')
  ver(@Param('id') id: string) {
    const c = this.db.get<any>(`SELECT id, ${CAMPOS.join(', ')}, criado_em, atualizado_em FROM clientes WHERE id = ?`, Number(id));
    if (!c) throw new NotFoundException('Cliente não encontrado.');
    return c;
  }

  private validar(b: any, id?: number) {
    const d: Record<string, any> = {};
    for (const c of CAMPOS) d[c] = texto(b?.[c]);
    d.lembrar_notas = b?.lembrar_notas ? 1 : 0;
    if (!d.nome) throw new BadRequestException('Informe o nome.');
    if (!d.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) throw new BadRequestException('Informe um e-mail válido.');
    d.email = d.email.toLowerCase();
    if (this.db.get('SELECT 1 FROM clientes WHERE lower(email) = ? AND id <> ?', d.email, id ?? 0)) throw new BadRequestException('Já existe um cliente com este e-mail.');
    if (!d.como_conheceu || !COMO_CONHECEU.includes(d.como_conheceu)) throw new BadRequestException('Informe como o cliente conheceu a barbearia.');
    const tel = digitos(d.telefone);
    if (tel.length < 10 || tel.length > 11) throw new BadRequestException('Informe um telefone com DDD.');
    if (!isYmd(d.data_nascimento) || d.data_nascimento >= ymd(new Date()) || d.data_nascimento < '1900-01-01')
      throw new BadRequestException('Informe uma data de nascimento válida.');
    if (d.cpf) {
      if (!cpfValido(d.cpf)) throw new BadRequestException('CPF inválido.');
      d.cpf = digitos(d.cpf).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    }
    if (d.cep && digitos(d.cep).length !== 8) throw new BadRequestException('CEP inválido.');
    if (d.uf && !UFS.includes(d.uf)) throw new BadRequestException('UF inválida.');
    if (d.foto) {
      if (!/^data:image\/(png|jpe?g|webp);base64,/.test(d.foto)) throw new BadRequestException('A foto deve ser uma imagem PNG, JPG ou WEBP.');
      if (d.foto.length * 0.75 > FOTO_MAX) throw new BadRequestException('A foto deve ter até 2 MB.');
    }
    return d;
  }

  @Post()
  criar(@Body() b: any) {
    const d = this.validar(b);
    const senha = String(b?.senha ?? '');
    if (senha.length < 6) throw new BadRequestException('A senha deve ter ao menos 6 caracteres.');
    const cols = [...CAMPOS, 'senha_hash', 'criado_em', 'atualizado_em'];
    const r = this.db.run(`INSERT INTO clientes (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      ...CAMPOS.map((c) => d[c]), bcrypt.hashSync(senha, 10), ymd(new Date()), agoraLocal().slice(0, 16));
    return { id: Number(r.lastInsertRowid) };
  }

  @Put(':id')
  editar(@Param('id') id: string, @Body() b: any) {
    const atual = this.db.get<any>('SELECT id FROM clientes WHERE id = ?', Number(id));
    if (!atual) throw new NotFoundException('Cliente não encontrado.');
    const d = this.validar(b, atual.id);
    const senha = String(b?.senha ?? '');
    if (senha && senha.length < 6) throw new BadRequestException('A senha deve ter ao menos 6 caracteres.');
    this.db.run(`UPDATE clientes SET ${CAMPOS.map((c) => `${c} = ?`).join(', ')}, atualizado_em = ?${senha ? ', senha_hash = ?' : ''} WHERE id = ?`,
      ...CAMPOS.map((c) => d[c]), agoraLocal().slice(0, 16), ...(senha ? [bcrypt.hashSync(senha, 10)] : []), atual.id);
    return { ok: true };
  }

  /** Só exclui cliente sem histórico; quem já tem atendimentos, comandas ou assinaturas fica para manter os relatórios certos. */
  @Delete(':id')
  remover(@Param('id') id: string) {
    const c = this.db.get<any>('SELECT id FROM clientes WHERE id = ?', Number(id));
    if (!c) throw new NotFoundException('Cliente não encontrado.');
    const uso = ['agendamentos', 'comandas', 'comanda_itens', 'assinaturas', 'pre_aprovacoes'].some((t) => this.db.get(`SELECT 1 FROM ${t} WHERE cliente_id = ?`, c.id));
    if (uso) throw new BadRequestException('Este cliente tem histórico (agendamentos, comandas ou assinaturas) e não pode ser excluído.');
    this.db.tx(() => {
      this.db.run('DELETE FROM cliente_bloqueios WHERE cliente_id = ?', c.id);
      this.db.run('DELETE FROM clientes WHERE id = ?', c.id);
    });
    return { ok: true };
  }
}

// ───────────────────────────── Clientes bloqueados ─────────────────────────────
@Controller('clientes-bloqueados')
export class ClientesBloqueadosController {
  constructor(private db: Db) {}

  /** Bloqueios que ainda valem (fim no futuro). */
  @Get()
  listar() {
    return this.db.all(
      `SELECT b.*, c.nome cliente FROM cliente_bloqueios b JOIN clientes c ON c.id = b.cliente_id WHERE b.fim > ? ORDER BY b.fim`,
      agoraLocal().replace(' ', 'T'));
  }

  @Post()
  criar(@Body() b: any) {
    const cli = this.db.get<any>('SELECT id FROM clientes WHERE id = ?', Number(b?.cliente_id));
    if (!cli) throw new BadRequestException('Escolha o cliente.');
    const fim = String(b?.fim ?? '').replace(' ', 'T');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(fim)) throw new BadRequestException('Informe a data fim do bloqueio.');
    const fimSeg = fim.length === 16 ? `${fim}:00` : fim;
    if (fimSeg <= agoraLocal().replace(' ', 'T')) throw new BadRequestException('A data fim do bloqueio deve ser no futuro.');
    if (this.db.get('SELECT 1 FROM cliente_bloqueios WHERE cliente_id = ? AND fim > ?', cli.id, agoraLocal().replace(' ', 'T')))
      throw new BadRequestException('Este cliente já está bloqueado. Exclua o bloqueio atual para criar outro.');
    const r = this.db.run('INSERT INTO cliente_bloqueios (cliente_id, fim, motivo) VALUES (?, ?, ?)', cli.id, fimSeg, texto(b?.motivo));
    return { id: Number(r.lastInsertRowid) };
  }

  @Delete(':id')
  remover(@Param('id') id: string) {
    const r = this.db.run('DELETE FROM cliente_bloqueios WHERE id = ?', Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }
}

// ───────────────────────────── Clientes recompras ─────────────────────────────
/** Última compra de cada cliente por serviço/produto que tem prazo de recompra; a data de recompra é a compra + o prazo. */
@Controller('clientes-recompras')
export class ClientesRecomprasController {
  constructor(private db: Db) {}

  @Get()
  listar(@Query('cliente') cliente?: string) {
    const linhas = this.db.all<any>(
      `SELECT i.id, c.id cliente_id, c.nome, c.telefone, i.descricao item, i.tipo, substr(COALESCE(co.fechada_em, co.data), 1, 10) data_compra,
              COALESCE(s.recompra_dias, p.recompra_dias) dias
       FROM comanda_itens i JOIN comandas co ON co.id = i.comanda_id JOIN clientes c ON c.id = COALESCE(i.cliente_id, co.cliente_id)
       LEFT JOIN servicos s ON i.tipo = 'servico' AND s.id = i.ref_id
       LEFT JOIN produtos p ON i.tipo = 'produto' AND p.id = i.ref_id
       WHERE co.status = 'fechada' AND COALESCE(s.recompra_dias, p.recompra_dias) > 0
         AND i.id = (SELECT MAX(i2.id) FROM comanda_itens i2 JOIN comandas co2 ON co2.id = i2.comanda_id
                     WHERE COALESCE(i2.cliente_id, co2.cliente_id) = c.id AND co2.status = 'fechada' AND i2.tipo = i.tipo AND i2.ref_id = i.ref_id)${cliente ? ' AND c.id = ?' : ''}`, ...(cliente ? [Number(cliente)] : []));
    return linhas
      .map((l) => {
        const [a, m, d] = l.data_compra.split('-').map(Number);
        return { ...l, data_recompra: ymd(addDays(new Date(a, m - 1, d), l.dias)) };
      })
      .sort((x, y) => x.data_recompra.localeCompare(y.data_recompra) || x.nome.localeCompare(y.nome));
  }
}
