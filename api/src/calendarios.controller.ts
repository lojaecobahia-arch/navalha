import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { Db } from './db';
import { isYmd } from './util';
import { assinaturasCobradas, cobrou, diaNoMes, liquidacoes, r2, soma } from './recebiveis';

const pad = (n: number) => String(n).padStart(2, '0');

/** Mês pedido (ano/mes) ou o atual. */
function mesDe(q: any) {
  const hoje = new Date();
  const ano = Number(q.ano) || hoje.getFullYear();
  const mes = Number(q.mes) || hoje.getMonth() + 1;
  if (mes < 1 || mes > 12 || ano < 2000 || ano > 2100) throw new BadRequestException('Mês inválido.');
  return { ano, mes, ultimo: new Date(ano, mes, 0).getDate() };
}
@Controller('assinaturas')
export class CalendariosController {
  constructor(private db: Db) {}

  /** Cobranças de cada assinatura no mês: uma por mês, no dia de cobrança, entre o início e o cancelamento. */
  @Get('calendario')
  calendario(@Query() q: any) {
    const { ano, mes } = mesDe(q);
    const eventos: any[] = [];
    for (const a of assinaturasCobradas(this.db.conn, q.tipo)) {
      const data = diaNoMes(ano, mes, a.dia_cobranca);
      if (!cobrou(a, data)) continue;
      eventos.push({
        id: a.id, data, cliente: a.cliente, telefone: a.telefone, plano: a.plano, plano_cor: a.plano_cor, tipo: a.tipo, status: a.status,
        valor: a.valor_proxima_fatura ?? a.valor, data_inicio: a.data_inicio, dia_cobranca: a.dia_cobranca,
      });
    }
    eventos.sort((x, y) => x.data.localeCompare(y.data) || x.cliente.localeCompare(y.cliente));
    return { ano, mes, eventos, total: r2(eventos.reduce((s, e) => s + e.valor, 0)) };
  }

  /** Liquidações (recebíveis) do mês, com o total líquido de cada dia. */
  @Get('recebiveis')
  recebiveis(@Query() q: any) {
    const { ano, mes, ultimo } = mesDe(q);
    const itens = liquidacoes(this.db.conn, `${ano}-${pad(mes)}-01`, `${ano}-${pad(mes)}-${pad(ultimo)}`);
    const dias: Record<string, number> = {};
    for (let i = 1; i <= ultimo; i++) dias[`${ano}-${pad(mes)}-${pad(i)}`] = 0;
    for (const i of itens) dias[i.data_liquidacao] = r2(dias[i.data_liquidacao] + i.valor_liquido);
    const dia = isYmd(q.dia) ? q.dia : null;
    return { ano, mes, dias, total: soma(itens), itens: dia ? itens.filter((i) => i.data_liquidacao === dia) : itens };
  }
}
