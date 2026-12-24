import { Controller, Get, Query } from '@nestjs/common';
import { Db } from './db';
import { addDays, pad, toMin, ymd } from './util';

const filialId = (f: any) => Number(f) || 1;

@Controller('dashboard')
export class DashboardController {
  constructor(private db: Db) {}

  @Get('hoje')
  hoje(@Query('filial') f: string) {
    const filial = filialId(f);
    const hoje = new Date();
    const dHoje = ymd(hoje);
    const mes = dHoje.slice(0, 7);
    const pm = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const mesPassado = `${pm.getFullYear()}-${pad(pm.getMonth() + 1)}`;
    const ano = String(hoje.getFullYear());

    const soma = (like: string) =>
      this.db.get<any>('SELECT COALESCE(SUM(valor),0) v, COUNT(*) n FROM transacoes WHERE filial_id = ? AND data LIKE ?', filial, like + '%')!;
    const fMes = soma(mes);
    const fPassado = soma(mesPassado);
    const fAno = soma(ano);

    const ocupacao = this.ocupacao(filial, dHoje);
    const meta = Number(this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'meta_ocupacao'")?.valor || 65);

    const planosAtivos = this.db.get<any>(
      "SELECT COUNT(*) n FROM assinaturas a JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.status IN ('ativa','inadimplente')", filial)!.n;
    const vendidos = this.db.get<any>(
      'SELECT COUNT(*) n FROM assinaturas a JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.data_inicio LIKE ?', filial, mes + '%')!.n;
    const cancelados = this.db.get<any>(
      'SELECT COUNT(*) n FROM assinaturas a JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.cancelada_em LIKE ?', filial, mes + '%')!.n;
    const comandasAbertas = this.db.get<any>("SELECT COUNT(*) n FROM comandas WHERE filial_id = ? AND status = 'aberta'", filial)!.n;

    const erros = this.db.all(
      `SELECT a.id, c.nome cliente, p.nome plano, a.motivo_erro motivo FROM assinaturas a JOIN clientes c ON c.id = a.cliente_id
       JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.status = 'erro_pre_aprovacao' ORDER BY a.id DESC`, filial);
    const inadimplentes = this.db.all(
      `SELECT a.id, c.nome cliente, c.telefone, p.nome plano, a.valor FROM assinaturas a JOIN clientes c ON c.id = a.cliente_id
       JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.status = 'inadimplente' ORDER BY c.nome`, filial);
    const estoque = this.db.all(
      `SELECT pr.id, pr.nome, f.nome filial, pr.estoque_atual atual, pr.estoque_minimo minimo FROM produtos pr
       JOIN filiais f ON f.id = pr.filial_id WHERE pr.filial_id = ? AND pr.estoque_atual <= pr.estoque_minimo ORDER BY pr.estoque_atual`, filial);
    const limite = ymd(addDays(hoje, 60));
    const contratos = this.db.all(
      `SELECT id, nome, contrato_status, contrato_vence FROM profissionais WHERE filial_id = ? AND ativo = 1
       AND (contrato_status <> 'valido' OR contrato_vence IS NULL OR contrato_vence <= ?) ORDER BY nome`, filial, limite)
      .map((p: any) => ({ ...p, situacao: p.contrato_status !== 'valido' || !p.contrato_vence ? 'Sem contrato cadastrado' : `Vence em ${p.contrato_vence}` }));

    return {
      data: dHoje,
      faturamento: { mes: fMes.v, mesPassado: fPassado.v, ano: fAno.v },
      ocupacao: { percentual: ocupacao, meta },
      planos: { ativos: planosAtivos, vendidos, cancelados },
      ticketMedio: fMes.n ? fMes.v / fMes.n : 0,
      comandasAbertas,
      acoes: { erros, inadimplentes, estoque, contratos },
    };
  }

  @Get('crescimento')
  crescimento(@Query('filial') f: string) {
    const filial = filialId(f);
    const hoje = new Date();
    const meses: any[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const m = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      const t = this.db.get<any>(
        `SELECT COALESCE(SUM(CASE WHEN tipo='assinatura' THEN valor END),0) assinatura,
                COALESCE(SUM(CASE WHEN tipo<>'assinatura' THEN valor END),0) avulso, COUNT(*) atendimentos
         FROM transacoes WHERE filial_id = ? AND data LIKE ?`, filial, m + '%')!;
      const novos = this.db.get<any>(
        'SELECT COUNT(*) n FROM assinaturas a JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.data_inicio LIKE ?', filial, m + '%')!.n;
      const canc = this.db.get<any>(
        'SELECT COUNT(*) n FROM assinaturas a JOIN planos p ON p.id = a.plano_id WHERE p.filial_id = ? AND a.cancelada_em LIKE ?', filial, m + '%')!.n;
      const clientes = this.db.get<any>('SELECT COUNT(*) n FROM clientes WHERE filial_id = ? AND criado_em LIKE ?', filial, m + '%')!.n;
      meses.push({ mes: m, ...t, total: t.assinatura + t.avulso, novosPlanos: novos, cancelamentos: canc, novosClientes: clientes });
    }
    return { meses };
  }

  /** % do tempo disponível dos profissionais (expediente − bloqueios) ocupado por agendamentos no dia. */
  ocupacao(filial: number, dia: string): number {
    const profs = this.db.all<any>('SELECT * FROM profissionais WHERE filial_id = ? AND ativo = 1', filial);
    let disponivel = 0;
    let ocupado = 0;
    for (const p of profs) {
      const exp = toMin(p.fim_expediente) - toMin(p.inicio_expediente);
      const bloq = this.db.all<any>('SELECT inicio, fim FROM bloqueios WHERE profissional_id = ? AND inicio LIKE ?', p.id, dia + '%')
        .reduce((s, b) => s + (toMin(b.fim.slice(11)) - toMin(b.inicio.slice(11))), 0);
      disponivel += Math.max(0, exp - bloq);
      ocupado += this.db.all<any>(
        "SELECT inicio, fim FROM agendamentos WHERE profissional_id = ? AND inicio LIKE ? AND status <> 'faltou'", p.id, dia + '%')
        .reduce((s, a) => s + (toMin(a.fim.slice(11)) - toMin(a.inicio.slice(11))), 0);
    }
    return disponivel ? Math.round((ocupado / disponivel) * 1000) / 10 : 0;
  }
}
