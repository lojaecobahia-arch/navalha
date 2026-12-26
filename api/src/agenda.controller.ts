import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { auditar, STATUS_AGENDA } from './auditoria';
import { ComandasController } from './caixa.controller';
import { ClientesRecomprasController } from './clientes.controller';
import { Db } from './db';
import { EventsGateway } from './events.gateway';
import { agoraLocal, hm, isHm, isYmd, toMin, ymd, textoNovo } from './util';

const STATUS = ['agendado', 'chegou', 'faltou', 'finalizado'];

@Controller()
export class AgendaController {
  private comandas: ComandasController;
  constructor(private db: Db, private ev: EventsGateway) { this.comandas = new ComandasController(db, ev); }

  private naoBloqueado(cliente: number) {
    const bloqueio = this.db.get<any>('SELECT fim, motivo FROM cliente_bloqueios WHERE cliente_id = ? AND fim > ? ORDER BY fim DESC', cliente, agoraLocal().replace(' ', 'T'));
    if (!bloqueio) return;
    const f = bloqueio.fim;
    throw new BadRequestException(`Este cliente está bloqueado até ${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)} ${f.slice(11, 16)}${bloqueio.motivo ? ` (${bloqueio.motivo})` : ''}.`);
  }

  /** Expediente, conflito com outro agendamento, bloqueio do profissional e feriado. */
  private horarioLivre(prof: any, data: string, ini: number, fim: number, ignorarId = 0) {
    if (ini < toMin(prof.inicio_expediente) || fim > toMin(prof.fim_expediente))
      throw new BadRequestException(`Fora do expediente de ${prof.nome} (${prof.inicio_expediente}–${prof.fim_expediente}).`);
    const inicio = `${data}T${hm(ini)}`, fimStr = `${data}T${hm(fim)}`;
    if (this.db.get("SELECT id FROM agendamentos WHERE profissional_id = ? AND status <> 'faltou' AND inicio < ? AND fim > ? AND id <> ?", prof.id, fimStr, inicio, ignorarId))
      throw new BadRequestException('Já existe um agendamento nesse horário para este profissional.');
    if (this.db.get('SELECT id FROM bloqueios WHERE profissional_id = ? AND inicio < ? AND fim > ?', prof.id, fimStr, inicio))
      throw new BadRequestException('O profissional não atende nesse horário.');
    const feriado = this.db.get<any>('SELECT * FROM feriados WHERE dia = ? AND filial_id = ?', data, prof.filial_id);
    if (feriado?.status === 'fechado') throw new BadRequestException(`${feriado.nome}: a filial não abre neste dia.`);
    if (feriado && (ini < toMin(feriado.inicio) || fim > toMin(feriado.fim)))
      throw new BadRequestException(`${feriado.nome}: a filial funciona das ${feriado.inicio} às ${feriado.fim} neste dia.`);
  }

  private temPlano(cliente: number) {
    return this.db.get("SELECT id FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa','inadimplente')", cliente) ? 1 : 0;
  }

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
    this.naoBloqueado(cli.id);
    if (!servicoIds.length) throw new BadRequestException('Escolha ao menos um serviço.');
    const servs = this.db.all<any>(`SELECT * FROM servicos WHERE id IN (${servicoIds.map(() => '?').join(',')})`, ...servicoIds);
    if (servs.length !== servicoIds.length) throw new BadRequestException('Serviço inválido.');

    const ini = toMin(hora);
    const fim = ini + servs.reduce((s, x) => s + x.duracao_min, 0);
    this.horarioLivre(prof, data, ini, fim);
    const inicio = `${data}T${hora}`;
    const fimStr = `${data}T${hm(fim)}`;
    const r = this.db.run(
      'INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, com_plano, observacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      prof.filial_id, prof.id, Number(cliente_id), servs.map((s) => s.nome).join(', '), inicio, fimStr, this.temPlano(cli.id), b.observacao || null);
    const novo = Number(r.lastInsertRowid);
    auditar(this.db, { entidade: 'agendamento', id: novo, nome: cli.nome, data: inicio }, req?.user?.nome, 'Criação');
    this.ev.emit('agenda:alterada', { data, por: req?.user?.id, novo: textoNovo(cli.nome, servs.map((s) => s.nome).join(', '), inicio) });
    return { id: novo };
  }

  private achar(id: string) {
    const a = this.db.get<any>('SELECT * FROM agendamentos WHERE id = ?', Number(id));
    if (!a) throw new NotFoundException('Agendamento não encontrado.');
    return a;
  }

  /** Itens para recompra e últimos 3 agendamentos do cliente, para a tela de edição. */
  @Get('agenda/cliente/:id')
  doCliente(@Param('id') id: string, @Query('menos') menos: string) {
    return {
      recompras: new ClientesRecomprasController(this.db).listar(id),
      ultimos: this.db.all(`SELECT a.id, a.inicio, a.servicos, a.status, p.nome profissional FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id
        WHERE a.cliente_id = ? AND a.id <> ? AND a.inicio <= ? ORDER BY a.inicio DESC LIMIT 3`, Number(id), Number(menos) || 0, agoraLocal().replace(' ', 'T')),
    };
  }

  @Get('agendamentos/:id/historico')
  historico(@Param('id') id: string) {
    const a = this.achar(id);
    // Só depois da última exclusão: o SQLite pode reusar o número de um agendamento apagado.
    return this.db.all(`SELECT id, usuario, operacao, data, campo, antigo, novo FROM auditoria WHERE entidade = 'agendamento' AND entidade_id = ?
      AND id > COALESCE((SELECT MAX(id) FROM auditoria WHERE entidade = 'agendamento' AND entidade_id = ? AND operacao = 'Exclusão'), 0) ORDER BY id DESC`, a.id, a.id);
  }

  /** Edição completa. As regras de horário só valem se dia, hora ou profissional mudarem. */
  @Put('agendamentos/:id')
  editar(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const a = this.achar(id);
    if (!isYmd(b?.data) || !isHm(b?.inicio) || !isHm(b?.fim)) throw new BadRequestException('Informe data, início e término válidos.');
    const ini = toMin(b.inicio), fim = toMin(b.fim);
    if (fim <= ini) throw new BadRequestException('O término precisa ser depois do início.');
    const prof = this.db.get<any>('SELECT * FROM profissionais WHERE id = ? AND ativo = 1', Number(b.profissional_id));
    if (!prof) throw new BadRequestException('Profissional não encontrado.');
    const cli = this.db.get<any>('SELECT id, nome FROM clientes WHERE id = ?', Number(b.cliente_id));
    if (!cli) throw new BadRequestException('Cliente não encontrado.');
    // O agendamento guarda os nomes; um serviço já marcado continua valendo mesmo se saiu do cadastro.
    const nomes: string[] = Array.isArray(b.servicos) ? b.servicos.map(String) : [];
    if (!nomes.length) throw new BadRequestException('Escolha ao menos um serviço.');
    const antigos = a.servicos.split(', ');
    if (nomes.some((n) => !antigos.includes(n) && !this.db.get('SELECT id FROM servicos WHERE nome = ?', n))) throw new BadRequestException('Serviço inválido.');

    const n = {
      cliente_id: cli.id, profissional_id: prof.id, filial_id: prof.filial_id, servicos: nomes.join(', '), inicio: `${b.data}T${b.inicio}`, fim: `${b.data}T${b.fim}`,
      sem_preferencia: b.sem_preferencia ? 1 : 0, observacao: String(b.observacao ?? '').trim() || null,
    };
    const mudouHora = n.inicio !== a.inicio || n.fim !== a.fim;
    if (mudouHora || prof.id !== a.profissional_id) this.horarioLivre(prof, b.data, ini, fim, a.id);
    if (cli.id !== a.cliente_id) this.naoBloqueado(cli.id);
    // Mudou o dia ou a hora de chegada: a confirmação antiga não vale mais.
    const confirmado = n.inicio !== a.inicio || cli.id !== a.cliente_id ? 0 : a.confirmado;
    this.db.run(`UPDATE agendamentos SET cliente_id = ?, profissional_id = ?, filial_id = ?, servicos = ?, inicio = ?, fim = ?, sem_preferencia = ?, observacao = ?,
      com_plano = ?, confirmado = ? WHERE id = ?`, ...Object.values(n), cli.id === a.cliente_id ? a.com_plano : this.temPlano(cli.id), confirmado, a.id);

    const nome = (t: string, x: number) => this.db.get<any>(`SELECT nome FROM ${t} WHERE id = ?`, x)?.nome;
    const quando = (x: string) => `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)} ${x.slice(11, 16)}`;
    const simNao = (x: any) => (x ? 'Sim' : 'Não');
    const mudancas = ([
      ['Cliente', nome('clientes', a.cliente_id), cli.nome], ['Profissional', nome('profissionais', a.profissional_id), prof.nome],
      ['Filial', nome('filiais', a.filial_id), nome('filiais', prof.filial_id)], ['Serviços', a.servicos, n.servicos],
      ['Início', quando(a.inicio), quando(n.inicio)], ['Término', quando(a.fim), quando(n.fim)],
      ['Sem preferência', simNao(a.sem_preferencia), simNao(n.sem_preferencia)], ['Observação', a.observacao || '', n.observacao || ''],
      ['Confirmado', simNao(a.confirmado), simNao(confirmado)],
    ] as const).filter(([, x, y]) => x !== y).map(([campo, antigo, novo]) => ({ campo, antigo, novo }));
    if (mudancas.length) auditar(this.db, { entidade: 'agendamento', id: a.id, nome: cli.nome, data: n.inicio }, req?.user?.nome, 'Alteração', mudancas);
    for (const data of new Set([a.inicio.slice(0, 10), b.data])) this.ev.emit('agenda:alterada', { data });
    return { ok: true };
  }

  /** Abre a comanda do atendimento já com os serviços, ou devolve a que já foi aberta para ele. Com `comanda_id`, entra numa comanda aberta. */
  @Post('agendamentos/:id/comanda')
  abrirComanda(@Param('id') id: string, @Req() req: any, @Body() b?: any) {
    const a = this.achar(id);
    const produtos = this.comandas.conferirProdutos(b?.itens, a.filial_id, b?.profissional_id);
    if (a.comanda_id && this.db.get('SELECT id FROM comandas WHERE id = ?', a.comanda_id)) {
      if (produtos.length) throw new BadRequestException(`Este horário já está na comanda #${a.comanda_id}. Adicione os produtos nela.`);
      if (b?.comanda_id && Number(b.comanda_id) !== a.comanda_id) throw new BadRequestException(`Este horário já está na comanda #${a.comanda_id}.`);
      return { id: a.comanda_id, nova: false, fora: [] };
    }
    const c = b?.comanda_id ? this.db.get<any>("SELECT id FROM comandas WHERE id = ? AND filial_id = ? AND status = 'aberta'", Number(b.comanda_id), a.filial_id)
      : this.comandas.criar({ cliente_id: a.cliente_id, filial_id: a.filial_id });
    if (!c) throw new BadRequestException('A comanda precisa estar aberta e ser da mesma filial do agendamento.');
    this.db.run('UPDATE agendamentos SET comanda_id = ? WHERE id = ?', c.id, a.id);
    const fora: string[] = [];
    for (const nome of a.servicos.split(', ')) {
      const s = this.db.get<any>('SELECT id FROM servicos WHERE nome = ?', nome);
      if (s) this.comandas.addItem(String(c.id), { tipo: 'servico', ref_id: s.id, profissional_id: a.profissional_id, cliente_id: a.cliente_id });
      else fora.push(nome);
    }
    for (const i of produtos) this.comandas.addItem(String(c.id), i);
    auditar(this.db, this.ref(a), req?.user?.nome, 'Alteração', [{ campo: 'Comanda', novo: `#${c.id}` }]);
    this.ev.emit('agenda:alterada', { data: a.inicio.slice(0, 10) });
    return { id: c.id, nova: true, fora };
  }

  @Patch('agendamentos/:id')
  atualizar(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const a = this.achar(id);
    if (typeof b?.confirmado === 'boolean') {
      const v = b.confirmado ? 1 : 0;
      this.db.run('UPDATE agendamentos SET confirmado = ? WHERE id = ?', v, a.id);
      if (a.confirmado !== v) auditar(this.db, this.ref(a), req?.user?.nome, 'Alteração', [{ campo: 'Confirmado', antigo: a.confirmado ? 'Sim' : 'Não', novo: v ? 'Sim' : 'Não' }]);
    } else {
      if (!STATUS.includes(b?.status)) throw new BadRequestException('Status inválido.');
      this.db.run('UPDATE agendamentos SET status = ? WHERE id = ?', b.status, a.id);
      if (a.status !== b.status) auditar(this.db, this.ref(a), req?.user?.nome, 'Alteração', [{ campo: 'Status', antigo: STATUS_AGENDA[a.status], novo: STATUS_AGENDA[b.status] }]);
    }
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
