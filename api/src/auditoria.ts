import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { Db } from './db';
import { agoraLocal, isYmd } from './util';

export type Entidade = 'agendamento' | 'bloqueio' | 'assinatura';
export type Ref = { entidade: Entidade; id: number; nome?: string | null; data?: string | null; extra?: string | null };
export type Mudanca = { campo: string; antigo?: any; novo?: any };

/** Grava uma linha de auditoria por mudança (ou uma só, sem campo, para criação/exclusão). */
export function auditar(db: Db, ref: Ref, usuario: string | undefined, operacao: 'Criação' | 'Alteração' | 'Exclusão', mudancas: Mudanca[] = []) {
  const quando = agoraLocal();
  const linhas = mudancas.length ? mudancas : [{ campo: null, antigo: null, novo: null } as any];
  for (const m of linhas)
    db.run(`INSERT INTO auditoria (entidade, entidade_id, ref_nome, ref_data, ref_extra, usuario, operacao, data, campo, antigo, novo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ref.entidade, ref.id, ref.nome ?? null, ref.data ?? quando.slice(0, 16).replace(' ', 'T'), ref.extra ?? null, usuario || 'Sistema', operacao, quando,
      m.campo, m.antigo == null ? null : String(m.antigo), m.novo == null ? null : String(m.novo));
}

export const STATUS_AGENDA: Record<string, string> = { agendado: 'Agendado', chegou: 'Chegou', faltou: 'Faltou', finalizado: 'Finalizado' };
export const STATUS_ASSINATURA: Record<string, string> = { ativa: 'Ativa', inadimplente: 'Inadimplente', cancelada: 'Cancelada', erro_pre_aprovacao: 'Erro de pré-aprovação' };

const TIPOS: Record<string, Entidade> = { agendamentos: 'agendamento', bloqueados: 'bloqueio', assinaturas: 'assinatura' };

@Controller('auditorias')
export class AuditoriasController {
  constructor(private db: Db) {}

  /** Registros do tipo com data de referência no período, cada um com seu histórico (mais antigo primeiro). */
  @Get()
  listar(@Query('tipo') tipo: string, @Query('de') de: string, @Query('ate') ate: string) {
    const ent = TIPOS[tipo];
    if (!ent) throw new BadRequestException('Escolha o tipo.');
    if (!isYmd(de) || !isYmd(ate)) throw new BadRequestException('Informe a data inicial e a final.');
    if (de > ate) throw new BadRequestException('A data inicial é depois da final.');
    const regs = this.db.all<any>(
      `SELECT entidade_id id, MAX(ref_nome) nome, MIN(ref_data) data, MAX(ref_extra) extra FROM auditoria
       WHERE entidade = ? AND substr(ref_data, 1, 10) BETWEEN ? AND ? GROUP BY entidade_id ORDER BY MIN(ref_data), entidade_id LIMIT 2000`, ent, de, ate);
    if (!regs.length) return [];
    const ids = regs.map((r) => r.id);
    const hist = this.db.all<any>(
      `SELECT entidade_id, usuario, operacao, data, campo, antigo, novo FROM auditoria WHERE entidade = ? AND entidade_id IN (${ids.map(() => '?').join(',')})
       ORDER BY data, id`, ent, ...ids);
    const por = new Map<number, any[]>();
    for (const h of hist) { if (!por.has(h.entidade_id)) por.set(h.entidade_id, []); por.get(h.entidade_id)!.push(h); }
    return regs.map((r) => ({ ...r, historico: por.get(r.id) || [] }));
  }
}

/** Referência de auditoria de uma assinatura (cliente e plano); a data é a do evento. */
export function refAssinatura(db: Db, id: number): Ref {
  const a = db.get<any>('SELECT a.id, c.nome cliente, p.nome plano FROM assinaturas a JOIN clientes c ON c.id = a.cliente_id JOIN planos p ON p.id = a.plano_id WHERE a.id = ?', id);
  return { entidade: 'assinatura', id, nome: a?.cliente, extra: a?.plano };
}
