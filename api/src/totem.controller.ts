import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Public } from './auth';
import { Atendente } from './atendente';
import { auditar } from './auditoria';
import { Db } from './db';
import { EventsGateway } from './events.gateway';
import { liberados } from './plataforma.controller';
import { agoraLocal, hm, isHm, isYmd, toMin } from './util';

const PADRAO = {
  ligado: true,
  boas_vindas: 'Bem-vindo! Toque para começar.',
  permitir_agendar: true,
  permitir_pagar: true,
  pix: true,
  cartao: true,
  pin: '1234',
  chave: '',
};

/** Pix copia e cola (BR Code estático) com valor. */
export function brCodePix(chave: string, valor: number, nome: string, cidade: string, txid: string) {
  const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase();
  const k = /^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$|^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(chave.trim()) ? chave.replace(/\D/g, '') : chave.trim();
  const f = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v;
  const conta = f('00', 'br.gov.bcb.pix') + f('01', k);
  let p = f('00', '01') + f('26', conta) + f('52', '0000') + f('53', '986') + f('54', valor.toFixed(2)) + f('58', 'BR')
    + f('59', sem(nome).slice(0, 25) || 'BARBEARIA') + f('60', sem(cidade.split('/')[0]).slice(0, 15) || 'BRASIL')
    + f('62', f('05', txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) + '6304';
  let crc = 0xffff;
  for (const ch of Buffer.from(p, 'utf8')) {
    crc ^= ch << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return p + crc.toString(16).toUpperCase().padStart(4, '0');
}

@Controller('totem')
export class TotemController {
  private at: Atendente;
  private pronto = false;
  constructor(private db: Db, private ev: EventsGateway) {
    this.at = new Atendente(db, (data) => ev.emit('agenda:alterada', { data }));
  }

  private ok() {
    if (this.pronto) return;
    this.db.conn.exec(`CREATE TABLE IF NOT EXISTS totem_eventos (id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, cliente_id INTEGER,
      descricao TEXT NOT NULL, valor REAL, comanda_id INTEGER, agendamento_id INTEGER, forma TEXT, status TEXT NOT NULL DEFAULT 'ok', criado_em TEXT NOT NULL)`);
    this.pronto = true;
  }

  private config() {
    this.ok();
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'totem_config'")?.valor;
    const c = { ...PADRAO, ...(v ? JSON.parse(v) : {}) };
    if (!c.chave) { c.chave = randomBytes(12).toString('hex'); this.gravarConfig(c); }
    return c;
  }
  private gravarConfig(c: any) {
    this.db.run("INSERT INTO configuracoes (chave, valor) VALUES ('totem_config', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", JSON.stringify(c));
  }
  private addonAtivo() { return !!liberados(this.db, 1).addons.find((a) => a.chave === 'totem')?.ativo; }
  private empresa() {
    const e = this.db.get<any>('SELECT nome, cidade FROM plataforma_empresas WHERE id = 1');
    return { nome: e?.nome || 'Barbearia', cidade: e?.cidade || '' };
  }
  private evento(tipo: string, cliente_id: number | null, descricao: string, extra: any = {}) {
    return Number(this.db.run(`INSERT INTO totem_eventos (tipo, cliente_id, descricao, valor, comanda_id, agendamento_id, forma, status, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, tipo, cliente_id, descricao, extra.valor ?? null, extra.comanda_id ?? null, extra.agendamento_id ?? null,
      extra.forma ?? null, extra.status ?? 'ok', agoraLocal()).lastInsertRowid);
  }

  /** O tablet só fala com a API se mandar a chave do aparelho e o totem estiver ligado. */
  private aparelho(chave?: string) {
    const c = this.config();
    if (!chave || chave !== c.chave) throw new ForbiddenException('Este aparelho não está autorizado. Abra o totem pelo painel do Navalha.');
    if (!c.ligado) throw new ForbiddenException('O totem está desligado.');
    if (!this.addonAtivo()) throw new ForbiddenException('O add-on Navalha Totem não está ativo nesta barbearia.');
    return c;
  }
  private cliente(id: any) {
    const c = this.db.get<any>('SELECT id, nome, telefone FROM clientes WHERE id = ?', Number(id));
    if (!c) throw new NotFoundException('Cliente não encontrado.');
    return c;
  }
  private hoje() { return agoraLocal().slice(0, 10); }

  // ───────── painel (usuário logado) ─────────
  @Get('config')
  painel() {
    const c = this.config();
    const hoje = this.hoje();
    const ev = this.db.all<any>(`SELECT t.*, cl.nome cliente FROM totem_eventos t LEFT JOIN clientes cl ON cl.id = t.cliente_id ORDER BY t.id DESC LIMIT 40`);
    const doDia = this.db.all<any>('SELECT tipo, status FROM totem_eventos WHERE substr(criado_em, 1, 10) = ?', hoje);
    return {
      config: c, addon_ativo: this.addonAtivo(), empresa: this.empresa(),
      tem_pix: !!this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'pix_chave'")?.valor,
      hoje: {
        checkins: doDia.filter((e) => e.tipo === 'checkin').length,
        agendamentos: doDia.filter((e) => e.tipo === 'agendamento').length,
        pagamentos: doDia.filter((e) => e.tipo === 'pagamento').length,
        cadastros: doDia.filter((e) => e.tipo === 'cadastro').length,
      },
      a_confirmar: ev.filter((e) => e.tipo === 'pagamento' && e.status === 'aguardando'),
      eventos: ev,
    };
  }

  @Put('config')
  salvar(@Body() b: any) {
    const c = this.config();
    const pin = String(b?.pin ?? c.pin);
    if (!/^\d{4,6}$/.test(pin)) throw new BadRequestException('O PIN de saída precisa ter de 4 a 6 números.');
    const novo = {
      ...c, pin,
      ligado: !!b?.ligado, permitir_agendar: !!b?.permitir_agendar, permitir_pagar: !!b?.permitir_pagar, pix: !!b?.pix, cartao: !!b?.cartao,
      boas_vindas: String(b?.boas_vindas || PADRAO.boas_vindas).slice(0, 120),
    };
    if (novo.permitir_pagar && !novo.pix && !novo.cartao) throw new BadRequestException('Escolha ao menos uma forma de pagamento, ou desligue o pagamento no totem.');
    this.gravarConfig(novo);
    return novo;
  }

  /** Gera uma chave nova: os tablets com a chave antiga param de funcionar. */
  @Post('config/nova-chave')
  novaChave() {
    const c = this.config();
    c.chave = randomBytes(12).toString('hex');
    this.gravarConfig(c);
    return { chave: c.chave };
  }

  /** Depois que a recepção recebeu a comanda no Caixa, marca o pagamento do totem como conferido. */
  @Post('pagamentos/:id/conferido')
  conferido(@Param('id') id: string) {
    this.ok();
    this.db.run("UPDATE totem_eventos SET status = 'conferido' WHERE id = ? AND tipo = 'pagamento'", Number(id));
    return { ok: true };
  }

  // ───────── tablet (público, com a chave do aparelho) ─────────
  @Public()
  @Get('p/inicio')
  inicio(@Headers('x-totem') chave?: string) {
    const c = this.aparelho(chave);
    return {
      empresa: this.empresa(), boas_vindas: c.boas_vindas, permitir_agendar: c.permitir_agendar,
      permitir_pagar: c.permitir_pagar, pix: c.pix && !!this.db.get("SELECT 1 FROM configuracoes WHERE chave = 'pix_chave' AND valor <> ''"), cartao: c.cartao,
      servicos: this.db.all('SELECT id, nome, duracao_min, preco FROM servicos ORDER BY nome'),
      profissionais: this.db.all('SELECT id, nome FROM profissionais WHERE ativo = 1 ORDER BY nome'),
    };
  }

  @Public()
  @Post('p/sair')
  sair(@Headers('x-totem') chave: string, @Body() b: any) {
    const c = this.aparelho(chave);
    return { ok: String(b?.pin || '') === c.pin };
  }

  /** O cliente digita o celular: devolve quem é, os horários de hoje e a comanda aberta. */
  @Public()
  @Post('p/identificar')
  identificar(@Headers('x-totem') chave: string, @Body() b: any) {
    this.aparelho(chave);
    const digs = String(b?.telefone || '').replace(/\D/g, '');
    if (digs.length < 10 || digs.length > 13) throw new BadRequestException('Digite o celular com DDD.');
    const fim8 = digs.slice(-8);
    const cli = this.db.all<any>('SELECT id, nome, telefone FROM clientes').find((x) => String(x.telefone || '').replace(/\D/g, '').endsWith(fim8));
    if (!cli) return { novo: true };
    return this.situacao(cli);
  }

  private situacao(cli: any) {
    const hoje = this.hoje();
    const ags = this.db.all<any>(`SELECT a.id, a.servicos, a.inicio, a.status, p.nome profissional FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id
      WHERE a.cliente_id = ? AND substr(a.inicio, 1, 10) = ? AND a.status IN ('agendado', 'chegou') ORDER BY a.inicio`, cli.id, hoje);
    const com = this.db.get<any>("SELECT id, data FROM comandas WHERE cliente_id = ? AND status = 'aberta' ORDER BY id DESC", cli.id);
    let comanda: any = null;
    if (com) {
      const itens = this.db.all<any>('SELECT descricao, qtd, valor_unit FROM comanda_itens WHERE comanda_id = ?', com.id);
      const total = Math.round(itens.reduce((s, i) => s + i.qtd * i.valor_unit, 0) * 100) / 100;
      const pend = this.db.get<any>("SELECT forma FROM totem_eventos WHERE tipo = 'pagamento' AND comanda_id = ? AND status = 'aguardando'", com.id);
      comanda = { id: com.id, itens, total, pagamento_informado: pend?.forma || null };
    }
    return { cliente: { id: cli.id, nome: cli.nome.split(' ')[0] }, agendamentos: ags.map((a) => ({ ...a, hora: a.inicio.slice(11, 16) })), comanda };
  }

  @Public()
  @Post('p/cadastrar')
  cadastrar(@Headers('x-totem') chave: string, @Body() b: any) {
    this.aparelho(chave);
    const digs = String(b?.telefone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    const nome = String(b?.nome || '').trim().replace(/\s+/g, ' ').slice(0, 80)
      .split(' ').map((p, i) => (i && /^(da|de|do|das|dos|e)$/i.test(p) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
    if (nome.length < 3) throw new BadRequestException('Digite seu nome.');
    if (digs.length < 10 || digs.length > 11) throw new BadRequestException('Digite o celular com DDD.');
    const tel = digs.length === 11 ? `(${digs.slice(0, 2)}) ${digs.slice(2, 7)}-${digs.slice(7)}` : `(${digs.slice(0, 2)}) ${digs.slice(2, 6)}-${digs.slice(6)}`;
    const id = Number(this.db.run('INSERT INTO clientes (nome, telefone, filial_id) VALUES (?, ?, 1)', nome, tel).lastInsertRowid);
    this.evento('cadastro', id, `Cadastro pelo totem: ${nome}`);
    return this.situacao({ id, nome });
  }

  @Public()
  @Post('p/checkin')
  checkin(@Headers('x-totem') chave: string, @Body() b: any) {
    this.aparelho(chave);
    const cli = this.cliente(b?.cliente_id);
    const a = this.db.get<any>('SELECT * FROM agendamentos WHERE id = ? AND cliente_id = ?', Number(b?.agendamento_id), cli.id);
    if (!a || a.inicio.slice(0, 10) !== this.hoje()) throw new BadRequestException('Esse horário não é de hoje.');
    if (a.status === 'agendado') {
      this.db.run("UPDATE agendamentos SET status = 'chegou' WHERE id = ?", a.id);
      auditar(this.db, { entidade: 'agendamento', id: a.id, nome: cli.nome, data: a.inicio }, 'Totem', 'Alteração', [{ campo: 'Status', antigo: 'agendado', novo: 'chegou' }]);
      this.evento('checkin', cli.id, `Check-in: ${a.servicos} às ${a.inicio.slice(11, 16)}`, { agendamento_id: a.id });
      this.ev.emit('agenda:alterada', { data: a.inicio.slice(0, 10) });
    }
    return this.situacao(cli);
  }

  /** Horários livres de hoje e amanhã para o serviço (e o profissional, se escolhido). */
  @Public()
  @Post('p/horarios')
  horarios(@Headers('x-totem') chave: string, @Body() b: any) {
    const c = this.aparelho(chave);
    if (!c.permitir_agendar) throw new ForbiddenException('O agendamento pelo totem está desligado.');
    const s = this.db.get<any>('SELECT * FROM servicos WHERE id = ?', Number(b?.servico_id));
    if (!s) throw new BadRequestException('Escolha o serviço.');
    const data = isYmd(b?.data) ? b.data : this.hoje();
    const profs = this.db.all<any>('SELECT id, nome FROM profissionais WHERE ativo = 1');
    const profId = Number(b?.profissional_id) || undefined;
    let livres = this.at.livres(data, s.duracao_min, profId);
    if (!profId) {
      // "Qualquer profissional": um por horário, quem tem menos clientes no dia.
      const carga = new Map(this.db.all<any>("SELECT profissional_id id, COUNT(*) n FROM agendamentos WHERE substr(inicio, 1, 10) = ? AND status <> 'faltou' GROUP BY profissional_id", data).map((r) => [r.id, r.n]));
      const porHora = new Map<string, any>();
      for (const o of livres) { const x = porHora.get(o.hora); if (!x || (carga.get(o.prof_id) || 0) < (carga.get(x.prof_id) || 0)) porHora.set(o.hora, o); }
      livres = [...porHora.values()];
    }
    const lista = livres.map((o) => ({ ...o, profissional: (profs.find((p) => p.id === o.prof_id)?.nome || '').split(' ')[0] }));
    return { data, horarios: lista.slice(0, 60) };
  }

  @Public()
  @Post('p/agendar')
  agendar(@Headers('x-totem') chave: string, @Body() b: any) {
    const c = this.aparelho(chave);
    if (!c.permitir_agendar) throw new ForbiddenException('O agendamento pelo totem está desligado.');
    const cli = this.cliente(b?.cliente_id);
    const s = this.db.get<any>('SELECT * FROM servicos WHERE id = ?', Number(b?.servico_id));
    const prof = this.db.get<any>('SELECT id, nome, filial_id, inicio_expediente i, fim_expediente f FROM profissionais WHERE id = ? AND ativo = 1', Number(b?.profissional_id));
    if (!s || !prof || !isYmd(b?.data) || !isHm(b?.hora)) throw new BadRequestException('Escolha serviço, profissional, dia e horário.');
    if (this.db.get('SELECT 1 FROM cliente_bloqueios WHERE cliente_id = ? AND fim > ?', cli.id, agoraLocal().replace(' ', 'T')))
      throw new BadRequestException('Não foi possível agendar por aqui. Fale com a recepção.');
    const motivo = this.at.verificar(prof, b.data, b.hora, s.duracao_min);
    if (motivo) throw new BadRequestException(`Esse horário não está mais livre (${motivo}). Escolha outro.`);
    const inicio = `${b.data}T${b.hora}`, fim = `${b.data}T${hm(toMin(b.hora) + s.duracao_min)}`;
    const comPlano = this.db.get("SELECT id FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa','inadimplente')", cli.id) ? 1 : 0;
    const id = Number(this.db.run('INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, com_plano, observacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      prof.filial_id, prof.id, cli.id, s.nome, inicio, fim, comPlano, 'Marcado no totem').lastInsertRowid);
    auditar(this.db, { entidade: 'agendamento', id, nome: cli.nome, data: inicio }, 'Totem', 'Criação');
    this.evento('agendamento', cli.id, `Agendou ${s.nome} com ${prof.nome.split(' ')[0]} em ${b.data.split('-').reverse().join('/')} às ${b.hora}`, { agendamento_id: id });
    this.ev.emit('agenda:alterada', { data: b.data });
    return { ok: true, agendamento: { id, servico: s.nome, profissional: prof.nome.split(' ')[0], data: b.data, hora: b.hora }, ...this.situacao(cli) };
  }

  /** O cliente escolhe pagar a comanda: Pix gera o copia e cola; cartão avisa a recepção para passar na maquininha. */
  @Public()
  @Post('p/pagar')
  pagar(@Headers('x-totem') chave: string, @Body() b: any) {
    const c = this.aparelho(chave);
    if (!c.permitir_pagar) throw new ForbiddenException('O pagamento pelo totem está desligado.');
    const cli = this.cliente(b?.cliente_id);
    const com = this.db.get<any>("SELECT * FROM comandas WHERE id = ? AND cliente_id = ? AND status = 'aberta'", Number(b?.comanda_id), cli.id);
    if (!com) throw new BadRequestException('Não há comanda aberta para pagar.');
    const total = Math.round(this.db.all<any>('SELECT qtd, valor_unit FROM comanda_itens WHERE comanda_id = ?', com.id).reduce((s, i) => s + i.qtd * i.valor_unit, 0) * 100) / 100;
    if (total <= 0) throw new BadRequestException('A comanda ainda não tem itens.');
    const forma = b?.forma === 'pix' ? 'pix' : b?.forma === 'cartao' ? 'cartao' : null;
    if (!forma || !c[forma]) throw new BadRequestException('Forma de pagamento indisponível.');
    this.db.run("UPDATE totem_eventos SET status = 'substituido' WHERE tipo = 'pagamento' AND comanda_id = ? AND status = 'aguardando'", com.id);
    const evId = this.evento('pagamento', cli.id, `Comanda #${com.id} · ${forma === 'pix' ? 'Pix' : 'Cartão na maquininha'}`, { valor: total, comanda_id: com.id, forma, status: 'aguardando' });
    this.ev.emit('agenda:alterada', { data: this.hoje() });
    if (forma === 'cartao') return { forma, total };
    const pix = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'pix_chave'")?.valor;
    if (!pix) throw new BadRequestException('A barbearia ainda não cadastrou a chave Pix.');
    const e = this.empresa();
    return { forma, total, copia_e_cola: brCodePix(pix, total, e.nome, e.cidade, `TOTEM${evId}`) };
  }
}
