import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { auditar, STATUS_AGENDA } from './auditoria';
import { Db } from './db';
import { EventsGateway } from './events.gateway';
import { agoraLocal, hm, isHm, isYmd, toMin, ymd } from './util';

const STATUS = ['agendado', 'chegou', 'faltou', 'finalizado'];

@Controller()
export class AgendaController {
  constructor(private db: Db, private ev: EventsGateway) {}

  private ref(a: any) {
    const c = this.db.get<any>('SELECT nome FROM clientes WHERE id = ?', a.cliente_id);
    return { entidade: 'agendamento' as const, id: a.id, nome: c?.nome, data: a.inicio };
  }

  @Get('agenda')
  agenda(@Query('data') data: string, @Query('filial') f: string) {
    const dia = isYmd(data) ? data : ymd(new Date());
    const filial = Number(f) || 1;
    const profs = this.db.all<any>('SELECT * FROM profissionais WHERE filial_id = ? AND ativo = 1 ORDER BY nome', filial);
    const ags = this.db.all<any>(
      `SELECT a.*, c.nome cliente, c.telefone,
        (SELECT p.nome FROM assinaturas s JOIN planos p ON p.id = s.plano_id WHERE s.cliente_id = a.cliente_id
           AND s.status IN ('ativa','inadimplente') ORDER BY s.id DESC LIMIT 1) plano,
        (SELECT p.cor FROM assinaturas s JOIN planos p ON p.id = s.plano_id WHERE s.cliente_id = a.cliente_id
           AND s.status IN ('ativa','inadimplente') ORDER BY s.id DESC LIMIT 1) plano_cor,
        (SELECT s.status FROM assinaturas s WHERE s.cliente_id = a.cliente_id ORDER BY s.id DESC LIMIT 1) plano_status
       FROM agendamentos a JOIN clientes c ON c.id = a.cliente_id
       WHERE a.filial_id = ? AND a.inicio LIKE ? ORDER BY a.inicio`, filial, dia + '%');
    const bloqueios = this.db.all<any>(
      `SELECT b.* FROM bloqueios b JOIN profissionais p ON p.id = b.profissional_id WHERE p.filial_id = ? AND b.inicio LIKE ?`,
      filial, dia + '%');

    const profissionais = profs.map((p) => {
      const meus = ags.filter((a) => a.profissional_id === p.id && a.status !== 'faltou');
      const bloq = bloqueios.filter((b) => b.profissional_id === p.id)
        .reduce((s, b) => s + toMin(b.fim.slice(11)) - toMin(b.inicio.slice(11)), 0);
      const disp = toMin(p.fim_expediente) - toMin(p.inicio_expediente) - bloq;
      const ocup = meus.reduce((s, a) => s + toMin(a.fim.slice(11)) - toMin(a.inicio.slice(11)), 0);
      return { ...p, qtd: meus.length, ocupacao: disp > 0 ? Math.round((ocup / disp) * 100) : 0 };
    });

    const comandas = this.db.get<any>(
      `SELECT SUM(CASE WHEN data = ? THEN 1 ELSE 0 END) hoje, SUM(CASE WHEN data <> ? THEN 1 ELSE 0 END) outros
       FROM comandas WHERE filial_id = ? AND status = 'aberta'`, dia, dia, filial)!;

    return {
      data: dia,
      profissionais,
      agendamentos: ags,
      bloqueios,
      contadores: {
        total: ags.length,
        comClube: ags.filter((a) => a.com_plano).length,
        semClube: ags.filter((a) => !a.com_plano).length,
        chegaram: ags.filter((a) => a.status === 'chegou').length,
        faltaram: ags.filter((a) => a.status === 'faltou').length,
        comandasAbertas: (comandas.hoje || 0) + (comandas.outros || 0),
        comandasOutrosDias: comandas.outros || 0,
      },
    };
  }

  @Get('agenda/opcoes')
  opcoes(@Query('filial') f: string) {
    const filial = Number(f) || 1;
    return {
      profissionais: this.db.all('SELECT id, nome FROM profissionais WHERE filial_id = ? AND ativo = 1 ORDER BY nome', filial),
      clientes: this.db.all('SELECT id, nome, telefone FROM clientes ORDER BY nome'),
      servicos: this.db.all('SELECT * FROM servicos ORDER BY nome'),
    };
  }

  @Post('agendamentos')
  criar(@Body() b: any, @Req() req: any) {
    const { profissional_id, cliente_id, data, hora } = b || {};
    const servicoIds: number[] = Array.isArray(b?.servicos) ? b.servicos.map(Number) : [];
    if (!isYmd(data) || !isHm(hora)) throw new BadRequestException('Informe data e horário válidos.');
    const prof = this.db.get<any>('SELECT * FROM profissionais WHERE id = ?', Number(profissional_id));
    if (!prof) throw new BadRequestException('Profissional não encontrado.');
    const cli = this.db.get<any>('SELECT id, nome FROM clientes WHERE id = ?', Number(cliente_id));
    if (!cli) throw new BadRequestException('Cliente não encontrado.');
    const bloqueio = this.db.get<any>('SELECT fim, motivo FROM cliente_bloqueios WHERE cliente_id = ? AND fim > ? ORDER BY fim DESC', cli.id, agoraLocal().replace(' ', 'T'));
    if (bloqueio) {
      const f = bloqueio.fim;
      throw new BadRequestException(`Este cliente está bloqueado até ${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)} ${f.slice(11, 16)}${bloqueio.motivo ? ` (${bloqueio.motivo})` : ''}.`);
    }
    if (!servicoIds.length) throw new BadRequestException('Escolha ao menos um serviço.');
    const servs = this.db.all<any>(`SELECT * FROM servicos WHERE id IN (${servicoIds.map(() => '?').join(',')})`, ...servicoIds);
    if (servs.length !== servicoIds.length) throw new BadRequestException('Serviço inválido.');

    const ini = toMin(hora);
    const fim = ini + servs.reduce((s, x) => s + x.duracao_min, 0);
    if (ini < toMin(prof.inicio_expediente) || fim > toMin(prof.fim_expediente))
      throw new BadRequestException(`Fora do expediente de ${prof.nome} (${prof.inicio_expediente}–${prof.fim_expediente}).`);
    const inicio = `${data}T${hora}`;
    const fimStr = `${data}T${hm(fim)}`;
    const choque = this.db.get<any>(
      "SELECT id FROM agendamentos WHERE profissional_id = ? AND status <> 'faltou' AND inicio < ? AND fim > ?", prof.id, fimStr, inicio);
    if (choque) throw new BadRequestException('Já existe um agendamento nesse horário para este profissional.');
    const bloq = this.db.get<any>('SELECT id FROM bloqueios WHERE profissional_id = ? AND inicio < ? AND fim > ?', prof.id, fimStr, inicio);
    if (bloq) throw new BadRequestException('O profissional não atende nesse horário.');
    const feriado = this.db.get<any>('SELECT * FROM feriados WHERE dia = ? AND filial_id = ?', data, prof.filial_id);
    if (feriado && (ini < toMin(feriado.inicio) || fim > toMin(feriado.fim)))
      throw new BadRequestException(`${feriado.nome}: a filial funciona das ${feriado.inicio} às ${feriado.fim} neste dia.`);

    const comPlano = this.db.get("SELECT id FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa','inadimplente')", Number(cliente_id)) ? 1 : 0;
    const r = this.db.run(
      'INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, com_plano, observacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      prof.filial_id, prof.id, Number(cliente_id), servs.map((s) => s.nome).join(', '), inicio, fimStr, comPlano, b.observacao || null);
    const novo = Number(r.lastInsertRowid);
    auditar(this.db, { entidade: 'agendamento', id: novo, nome: cli.nome, data: inicio }, req?.user?.nome, 'Criação');
    this.ev.emit('agenda:alterada', { data });
    return { id: novo };
  }

  @Patch('agendamentos/:id')
  atualizar(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const a = this.db.get<any>('SELECT * FROM agendamentos WHERE id = ?', Number(id));
    if (!a) throw new NotFoundException();
    if (!STATUS.includes(b?.status)) throw new BadRequestException('Status inválido.');
    this.db.run('UPDATE agendamentos SET status = ? WHERE id = ?', b.status, a.id);
    if (a.status !== b.status) auditar(this.db, this.ref(a), req?.user?.nome, 'Alteração', [{ campo: 'Status', antigo: STATUS_AGENDA[a.status], novo: STATUS_AGENDA[b.status] }]);
    this.ev.emit('agenda:alterada', { data: a.inicio.slice(0, 10) });
    return { ok: true };
  }

  @Delete('agendamentos/:id')
  remover(@Param('id') id: string, @Req() req: any) {
    const a = this.db.get<any>('SELECT * FROM agendamentos WHERE id = ?', Number(id));
    if (!a) throw new NotFoundException();
    this.db.run('DELETE FROM agendamentos WHERE id = ?', a.id);
    auditar(this.db, this.ref(a), req?.user?.nome, 'Exclusão');
    this.ev.emit('agenda:alterada', { data: a.inicio.slice(0, 10) });
    return { ok: true };
  }
}
