/**
 * Navalha IA — atendente de WhatsApp que marca horário.
 *
 * Quem decide se o horário está livre e quem grava o agendamento é sempre este código, lendo a agenda
 * (mesmas regras da tela Agenda: expediente, choque, bloqueio e feriado). Não há custo de token:
 * a leitura da mensagem é feita por regras. Um modelo local (Ollama) é opcional e só ajuda a entender
 * frases que as regras não pegaram.
 */
import { Db } from './db';
import { auditar } from './auditoria';
import { trocarTags } from './marketing.controller';
import { addDays, agoraLocal, hm, pad, toMin, ymd, textoNovo } from './util';

type Opcao = { prof_id: number; data: string; hora: string };
export type Estado = {
  etapa: 'livre' | 'confirmar' | 'nome' | 'cancelar';
  servico_id?: number;
  servicos_opcoes?: number[];
  prof_id?: number; // 0 = qualquer profissional
  data?: string;
  hora?: string;
  periodo?: 'manha' | 'tarde' | 'noite';
  opcoes?: Opcao[];
  proposta?: Opcao & { servico_id: number };
  remarcar_id?: number;
  cancelar_id?: number;
  esperando?: 'servico' | 'data' | 'hora';
};
export type Resposta = { resposta: string; intencao: string; agendamento_id?: number; cliente?: string | null };

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const SEMANA_N = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const dinheiro = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`;
const SIM = /^(sim|s|ss|pode|pode sim|pode ser|confirmo|confirma|confirmado|confirmar|ok|okay|fechado|fecha|isso|isso mesmo|beleza|blz|bora|perfeito|certo|top|show|marca|marque|pode marcar|claro|quero|esse|esse mesmo|fechou|demorou|massa|otimo)\b/;
const NAO = /^(nao|n|negativo|nem|melhor nao|prefiro outro|outro horario|outro)\b/;

export class Atendente {
  constructor(private db: Db, private avisarAgenda: (data: string, novo?: string) => void) {}

  // ───────── configuração ─────────
  config() {
    const r = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'ia_config'");
    return {
      ligada: false, nome: 'Navi', tom: 'amigavel', inicio: '08:00', fim: '20:00',
      acoes: { agendar: true, confirmar: true, remarcar: true, recuperar: true, avaliacao: true },
      boas_vindas: 'Oi! Eu sou a Navi, assistente da #nome_empresa. Posso marcar seu horário, ver preços ou remarcar. Como posso ajudar?',
      link_google: '', dias_recuperar: 45, modelo_url: '', modelo_nome: '',
      ...(r ? JSON.parse(r.valor) : {}),
    };
  }
  private empresa() {
    const nome = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'empresa_nome'")?.valor || 'Navalha Barbearia';
    const d = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'empresa_dados'");
    return { nome, telefone: d ? JSON.parse(d.valor).empresa?.telefone || '' : '' };
  }

  // ───────── sessão por telefone ─────────
  private ler(chave: string): Estado {
    const r = this.db.get<any>('SELECT estado, atualizado_em FROM ia_sessoes WHERE telefone = ?', chave);
    if (!r) return { etapa: 'livre' };
    const idadeMin = (Date.parse(agoraLocal().replace(' ', 'T')) - Date.parse(r.atualizado_em.replace(' ', 'T'))) / 60000;
    return idadeMin > 180 ? { etapa: 'livre' } : JSON.parse(r.estado);
  }
  private salvar(chave: string, e: Estado) {
    this.db.run(`INSERT INTO ia_sessoes (telefone, estado, atualizado_em) VALUES (?, ?, ?)
      ON CONFLICT(telefone) DO UPDATE SET estado = excluded.estado, atualizado_em = excluded.atualizado_em`, chave, JSON.stringify(e), agoraLocal());
  }
  reiniciar(telefone: string) { this.db.run('DELETE FROM ia_sessoes WHERE telefone = ?', telefone.replace(/\D/g, '') || 'simulador'); }

  private clientePorTelefone(digs: string) {
    if (digs.length < 10) return null;
    return this.db.get<any>(`SELECT id, nome FROM clientes WHERE replace(replace(replace(replace(replace(telefone,'(',''),')',''),' ',''),'-',''),'+','') LIKE ?
      ORDER BY id LIMIT 1`, `%${digs.slice(-9)}`) || null;
  }

  // ───────── leitura da mensagem ─────────
  private hoje() { return agoraLocal().slice(0, 10); }
  private somaDias(d: string, n: number) { return ymd(addDays(new Date(d + 'T12:00'), n)); }

  /** Acha a data no texto e devolve o texto sem ela (para a hora não confundir "dia 23" com 23h). */
  lerData(t: string): { data?: string; resto: string } {
    const hoje = this.hoje();
    let m: RegExpMatchArray | null;
    if ((m = t.match(/\bdepois de amanha\b/))) return { data: this.somaDias(hoje, 2), resto: t.replace(m[0], ' ') };
    if ((m = t.match(/\bamanha\b/))) return { data: this.somaDias(hoje, 1), resto: t.replace(m[0], ' ') };
    if ((m = t.match(/\bhoje\b/))) return { data: hoje, resto: t.replace(m[0], ' ') };
    if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      const [d, mes] = [Number(m[1]), Number(m[2])];
      let ano = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(hoje.slice(0, 4));
      if (!m[3] && `${ano}-${pad(mes)}-${pad(d)}` < hoje) ano++;
      const s = `${ano}-${pad(mes)}-${pad(d)}`;
      if (mes >= 1 && mes <= 12 && d >= 1 && d <= 31 && !isNaN(Date.parse(s))) return { data: s, resto: t.replace(m[0], ' ') };
    }
    if ((m = t.match(/\bdia (\d{1,2})\b/))) {
      const d = Number(m[1]);
      let [a, mes] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
      if (d < Number(hoje.slice(8, 10))) { mes++; if (mes > 12) { mes = 1; a++; } }
      if (d >= 1 && d <= 31) return { data: `${a}-${pad(mes)}-${pad(d)}`, resto: t.replace(m[0], ' ') };
    }
    const sem = t.match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado|sab|seg|ter|qua|qui|sex|dom)(-feira| feira)?\b/);
    if (sem) {
      const alvo = SEMANA_N.findIndex((n) => n.startsWith(sem[1].slice(0, 3)));
      const que = /(que vem|proxim)/.test(t);
      const hojeDow = new Date(hoje + 'T12:00').getDay();
      let n = (alvo - hojeDow + 7) % 7;
      if (n === 0 && que) n = 7;
      return { data: this.somaDias(hoje, n), resto: t.replace(sem[0], ' ') };
    }
    return { resto: t };
  }

  lerHora(t: string): { hora?: string; periodo?: 'manha' | 'tarde' | 'noite' } {
    const periodo = /\b(manha|cedo)\b/.test(t) ? 'manha' : /\b(tarde)\b/.test(t) ? 'tarde' : /\b(noite)\b/.test(t) ? 'noite' : undefined;
    if (/\bmeio[ -]dia\b/.test(t)) return { hora: '12:00', periodo };
    const m = t.match(/\b(\d{1,2})\s*(?:h|:|hs|hrs?|horas?)\s*(\d{2})?\b/) || t.match(/\b(?:as|a partir das|depois das|umas|lá pelas|la pelas)\s+(\d{1,2})(?::(\d{2}))?\b/);
    if (!m) return { periodo };
    let h = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    if ((periodo === 'tarde' || periodo === 'noite') && h < 12) h += 12;
    else if (!periodo && h >= 1 && h <= 7) h += 12; // "às 3" numa barbearia é 15h
    if (h > 23 || min > 59) return { periodo };
    return { hora: `${pad(h)}:${pad(min)}`, periodo };
  }

  private profissionais() { return this.db.all<any>('SELECT id, nome, filial_id, inicio_expediente i, fim_expediente f FROM profissionais WHERE ativo = 1 ORDER BY nome'); }
  private servicos() { return this.db.all<any>('SELECT id, nome, duracao_min, preco FROM servicos ORDER BY id'); }

  lerProfissional(t: string): number | undefined {
    if (/\b(qualquer|tanto faz|quem tiver|quem estiver|qualquer um|nao importa)\b/.test(t)) return 0;
    for (const p of this.profissionais()) {
      const primeiro = norm(p.nome).split(' ')[0];
      if (new RegExp(`\\b${primeiro}\\b`).test(t)) return p.id;
    }
    return undefined;
  }

  /** Um serviço certo, ou a lista de candidatos quando é ambíguo ("corte" → degradê, social, infantil). */
  lerServico(t: string): { id?: number; candidatos?: number[] } {
    const txt = t.replace(/\b(corte|cortar|cabelo)( e | com | mais |\+ ?)(a )?barba\b|\bbarba( e | com | mais |\+ ?)(o )?(corte|cabelo)\b/g, 'cabelo e barba')
      .replace(/\bcortar\b|\bcortes\b/g, 'corte').replace(/\bdegrad[eê]\b/g, 'degrade');
    const fracas = new Set(['e', 'de', 'do', 'da', 'completa', 'completo']);
    const servs = this.servicos().map((s) => ({ ...s, pal: norm(s.nome).split(' ').filter((p: string) => !fracas.has(p)) }));
    const inteiro = servs.find((s) => txt.includes(norm(s.nome)));
    if (inteiro) return { id: inteiro.id };
    const pontos = servs.map((s) => ({ s, n: s.pal.filter((p: string) => new RegExp(`\\b${p}\\b`).test(txt)).length }));
    const cheios = pontos.filter((x) => x.n && x.n === x.s.pal.length);
    if (cheios.length === 1) return { id: cheios[0].s.id };
    const max = Math.max(0, ...pontos.map((x) => x.n));
    if (!max) return {};
    const melhores = (cheios.length ? cheios : pontos.filter((x) => x.n === max)).map((x) => x.s.id);
    return melhores.length === 1 ? { id: melhores[0] } : { candidatos: melhores };
  }

  // ───────── agenda ─────────
  /** null = livre; senão o motivo. Mesmas regras da tela Agenda. */
  verificar(prof: any, data: string, hora: string, dur: number, ignorarId?: number): string | null {
    const ini = toMin(hora), fim = ini + dur;
    if (`${data} ${hora}` < agoraLocal().slice(0, 16)) return 'esse horário já passou';
    if (ini < toMin(prof.i) || fim > toMin(prof.f)) return `não atende nesse horário (expediente das ${prof.i} às ${prof.f})`;
    const a = `${data}T${hora}`, b = `${data}T${hm(fim)}`;
    if (this.db.get("SELECT id FROM agendamentos WHERE profissional_id = ? AND status <> 'faltou' AND inicio < ? AND fim > ? AND id <> ?", prof.id, b, a, ignorarId || 0))
      return `já tem cliente às ${hora}`;
    if (this.db.get('SELECT id FROM bloqueios WHERE profissional_id = ? AND inicio < ? AND fim > ?', prof.id, b, a)) return 'não atende nesse horário';
    const fer = this.db.get<any>('SELECT * FROM feriados WHERE dia = ? AND filial_id = ?', data, prof.filial_id);
    if (fer?.status === 'fechado') return `${fer.nome}: a casa não abre neste dia`;
    if (fer && (ini < toMin(fer.inicio) || fim > toMin(fer.fim))) return `${fer.nome}: a casa abre das ${fer.inicio} às ${fer.fim}`;
    return null;
  }

  /** Horários livres do dia, de 30 em 30 minutos. */
  livres(data: string, dur: number, profId?: number, periodo?: string, ignorarId?: number) {
    const agoraMin = data === this.hoje() ? toMin(agoraLocal().slice(11, 16)) + 20 : 0;
    const faixa = periodo === 'manha' ? [0, 720] : periodo === 'tarde' ? [720, 1080] : periodo === 'noite' ? [1080, 1440] : [0, 1440];
    const out: Opcao[] = [];
    for (const p of this.profissionais().filter((x) => !profId || x.id === profId)) {
      for (let m = toMin(p.i); m + dur <= toMin(p.f); m += 30) {
        if (m < agoraMin || m < faixa[0] || m >= faixa[1]) continue;
        if (!this.verificar(p, data, hm(m), dur, ignorarId)) out.push({ prof_id: p.id, data, hora: hm(m) });
      }
    }
    return out.sort((a, b) => a.hora.localeCompare(b.hora) || a.prof_id - b.prof_id);
  }

  private nomeProf(id: number) { return (this.profissionais().find((p) => p.id === id)?.nome || '').split(' ')[0]; }
  private diaTexto(d: string) {
    if (d === this.hoje()) return `hoje (${d.slice(8, 10)}/${d.slice(5, 7)})`;
    if (d === this.somaDias(this.hoje(), 1)) return `amanhã (${d.slice(8, 10)}/${d.slice(5, 7)})`;
    return `${SEMANA[new Date(d + 'T12:00').getDay()]}, ${d.slice(8, 10)}/${d.slice(5, 7)}`;
  }

  /** Lista curta: um horário por profissional/hora, sem repetir a mesma hora muitas vezes. */
  private resumirOpcoes(ops: Opcao[], max = 5) {
    const vistos = new Set<string>(), out: Opcao[] = [];
    for (const o of ops) { if (vistos.has(o.hora)) continue; vistos.add(o.hora); out.push(o); if (out.length >= max) break; }
    return out;
  }
  private listar(ops: Opcao[], mostrarDia = false) {
    return ops.map((o, i) => `${i + 1}) ${mostrarDia ? this.diaTexto(o.data) + ' ' : ''}${o.hora} com ${this.nomeProf(o.prof_id)}`).join('\n');
  }

  // ───────── conversa ─────────
  async responder(telefone: string, mensagem: string, canal: 'simulador' | 'whatsapp', nomeContato?: string): Promise<Resposta> {
    const c = this.config();
    const emp = this.empresa();
    const digs = telefone.replace(/\D/g, '');
    const chave = digs || 'simulador';
    let cli = this.clientePorTelefone(digs);
    const e = this.ler(chave);
    const t = norm(mensagem);
    const nome1 = cli ? cli.nome.split(' ')[0] : '';
    const falar = (s: string) => (c.tom === 'formal' ? s : c.tom === 'descontraido' ? `Fala${nome1 ? ' ' + nome1 : ''}! ${s}` : `${nome1 && e.etapa === 'livre' && !e.servico_id ? 'Oi, ' + nome1 + '! ' : ''}${s}`);
    let r: Resposta;

    try {
      r = await this.passo(e, t, mensagem, cli, digs, c, emp, falar, nomeContato);
    } catch (err: any) {
      r = { resposta: 'Tive um problema para consultar a agenda agora. Vou chamar alguém da recepção para te ajudar.', intencao: 'erro' };
    }
    this.salvar(chave, e);
    cli = cli || this.clientePorTelefone(digs);
    this.db.run('INSERT INTO ia_conversas (telefone, cliente_id, mensagem, resposta, intencao, criado_em, canal) VALUES (?, ?, ?, ?, ?, ?, ?)',
      digs || null, cli?.id || null, mensagem.slice(0, 500), r.resposta, r.intencao, agoraLocal(), canal);
    return { ...r, cliente: cli?.nome || null };
  }

  private async passo(e: Estado, t: string, original: string, cli: any, digs: string, c: any, emp: any, falar: (s: string) => string, nomeContato?: string): Promise<Resposta> {
    // 1) Esperando o nome para cadastrar o cliente
    if (e.etapa === 'nome') {
      const nome = original.replace(/^(meu nome e|me chamo|sou o|sou a|e o|e a)\s+/i, '').replace(/[^\p{L} ']/gu, '').trim();
      if (nome.length < 3 || nome.length > 60) return { resposta: 'Me diz seu nome completo, por favor, para eu deixar o horário no seu nome.', intencao: 'agendar' };
      const nomeOk = nome.split(/\s+/).map((w) => (/^(da|de|do|das|dos|e)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ');
      const tel = digs.length >= 10 ? `(${digs.slice(-11, -9)}) ${digs.slice(-9, -4)}-${digs.slice(-4)}` : null;
      const id = Number(this.db.run('INSERT INTO clientes (nome, telefone, filial_id, criado_em) VALUES (?, ?, 1, ?)', nomeOk, tel, this.hoje()).lastInsertRowid);
      return this.gravar(e, { id, nome: nomeOk }, c, emp);
    }

    // 2) Esperando o sim/não de uma proposta
    if (e.etapa === 'confirmar' && e.proposta) {
      if (SIM.test(t)) {
        if (cli) return this.gravar(e, cli, c, emp);
        if (nomeContato && nomeContato.trim().length >= 3) {
          e.etapa = 'nome';
          return this.passo(e, t, nomeContato, cli, digs, c, emp, falar);
        }
        e.etapa = 'nome';
        return { resposta: 'Fechado! Para eu deixar no seu nome: qual é o seu nome completo?', intencao: 'agendar' };
      }
      if (NAO.test(t) && t.split(' ').length <= 3) {
        e.etapa = 'livre'; e.proposta = undefined; e.hora = undefined;
        return { resposta: falar('Sem problema. Me diz outro horário ou outro dia que eu vejo na agenda.'), intencao: 'agendar' };
      }
      e.etapa = 'livre'; // mandou outra coisa: segue lendo como pedido novo
    }

    // 3) Esperando o sim/não de um cancelamento
    if (e.etapa === 'cancelar' && e.cancelar_id) {
      const id = e.cancelar_id;
      e.etapa = 'livre'; e.cancelar_id = undefined;
      if (SIM.test(t)) {
        const a = this.db.get<any>('SELECT a.*, c.nome cli FROM agendamentos a JOIN clientes c ON c.id = a.cliente_id WHERE a.id = ?', id);
        if (a) {
          this.db.run('DELETE FROM agendamentos WHERE id = ?', id);
          auditar(this.db, { entidade: 'agendamento', id, nome: a.cli, data: a.inicio }, 'Navalha IA (WhatsApp)', 'Exclusão');
          this.avisarAgenda(a.inicio.slice(0, 10));
        }
        return { resposta: falar('Pronto, cancelei seu horário. Quando quiser marcar de novo é só chamar aqui.'), intencao: 'cancelar' };
      }
      return { resposta: falar('Beleza, mantive seu horário.'), intencao: 'cancelar' };
    }

    // 4) Escolha numa lista que mandamos ("2", "o das 15h")
    const num = t.match(/^(?:o |a |opcao |numero )?(\d)\)?$/);
    if (e.opcoes?.length && num && Number(num[1]) >= 1 && Number(num[1]) <= e.opcoes.length) {
      const o = e.opcoes[Number(num[1]) - 1];
      Object.assign(e, { prof_id: o.prof_id, data: o.data, hora: o.hora, opcoes: undefined });
      return this.decidir(e, c, falar);
    }
    if (e.servicos_opcoes?.length && num && Number(num[1]) >= 1 && Number(num[1]) <= e.servicos_opcoes.length) {
      e.servico_id = e.servicos_opcoes[Number(num[1]) - 1]; e.servicos_opcoes = undefined;
      return this.decidir(e, c, falar);
    }

    // 4b) "sim"/"não" solto, sem proposta na mesa
    if ((SIM.test(t) || NAO.test(t)) && t.split(' ').length <= 3) {
      const n = e.opcoes?.length || e.servicos_opcoes?.length || 0;
      if (n && SIM.test(t)) return { resposta: falar(`Qual deles? Responda com o número (1 a ${n}).`), intencao: 'agendar' };
      if (n) { e.opcoes = undefined; e.hora = undefined; return { resposta: falar('Tranquilo. Me diz outro dia ou horário que eu procuro na agenda.'), intencao: 'agendar' }; }
      if (SIM.test(t)) return { resposta: falar('Certo! Me diz o dia, o horário e o serviço que eu vejo na agenda.'), intencao: 'agendar' };
    }

    // 5) Lê o que der da mensagem
    const { data, resto } = this.lerData(t);
    let { hora, periodo } = this.lerHora(resto);
    if (!hora && e.esperando === 'hora') { const n = resto.match(/^\s*(\d{1,2})\s*$/); if (n && Number(n[1]) <= 23) hora = this.lerHora(`as ${n[1]}`).hora; }
    const prof = this.lerProfissional(t);
    const serv = this.lerServico(t);
    let algo = !!(data || hora || periodo || prof !== undefined || serv.id || serv.candidatos);

    // Modelo local opcional: só quando as regras não pegaram nada
    if (!algo && !SIM.test(t) && !NAO.test(t) && c.modelo_url && c.modelo_nome && t.split(' ').length >= 3) {
      const x = await this.perguntarModelo(c, original).catch(() => null);
      if (x) {
        if (x.intencao === 'cancelar' || x.intencao === 'remarcar' || x.intencao === 'preco') t = `${x.intencao} ${t}`;
        const d2 = x.data && /^\d{4}-\d{2}-\d{2}$/.test(x.data) ? x.data : undefined;
        const h2 = x.hora && /^\d{2}:\d{2}$/.test(x.hora) ? x.hora : undefined;
        const p2 = x.profissional ? this.lerProfissional(norm(x.profissional)) : undefined;
        const s2 = x.servico ? this.lerServico(norm(x.servico)) : {};
        Object.assign(serv, s2);
        if (d2 || h2 || p2 !== undefined || s2.id) { algo = true; if (d2) e.data = d2; if (h2) hora = h2; if (p2 !== undefined) e.prof_id = p2; }
      }
    }

    // 6) Intenções que não são marcar
    if (/(cancel|desmarc)/.test(t)) return this.pedirCancelamento(e, cli, c, falar);
    if (/(remarc|reagend|adiar|mudar|trocar|passar).{0,25}(horario|hora|dia|agendamento|marcado)/.test(t) || /^remarc/.test(t)) return this.pedirRemarcacao(e, cli, c, falar, { data, hora, prof });
    if (/(meus? horario|meu agendamento|que horas (e|eh|ficou|marquei)|quando (e|eh) meu|tenho horario marcado)/.test(t)) return this.meusHorarios(cli, falar);
    if (/(atendente|humano|uma pessoa|recepcao|falar com alguem|falar com (o|a) )/.test(t))
      return { resposta: 'Certo! Vou chamar alguém da recepção para falar com você por aqui. 🙂', intencao: 'humano' };
    if (/(preco|valor|quanto (custa|e|eh|fica|ta|sai|cobra)|tabela)/.test(t) && !data && !hora) {
      const servs = this.servicos();
      if (serv.id) { const s = servs.find((x) => x.id === serv.id)!; e.servico_id = s.id; return { resposta: falar(`${s.nome} sai ${dinheiro(s.preco)} (${s.duracao_min} min). Quer que eu marque? Me diz o dia e o horário.`), intencao: 'preco' }; }
      return { resposta: falar(`Nossos serviços:\n${servs.map((s) => `• ${s.nome}: ${dinheiro(s.preco)} (${s.duracao_min} min)`).join('\n')}\nQuer marcar algum?`), intencao: 'preco' };
    }
    if (/(endereco|onde fica|onde voces ficam|localiza|que horas abre|que horas fecha|horario de funcionamento|funciona (hoje|domingo|sabado))/.test(t))
      return { resposta: falar(`Atendemos das ${c.inicio} às ${c.fim}.${emp.telefone ? ` Telefone: ${emp.telefone}.` : ''} Quer marcar um horário?`), intencao: 'info' };
    const querMarcar = /(agend|marc|horario|vaga|disponiv|encaix|tem como|consegue|atende|cortar|corte|barba|cabelo|livre)/.test(t);
    if (!algo && !querMarcar) {
      if (/^(oi|ola|bom dia|boa tarde|boa noite|e ai|eai|opa|salve|hey|oie)\b/.test(t) || t.length <= 3)
        return { resposta: trocarTags(c.boas_vindas, { empresa: emp.nome, cliente: cli?.nome || '' }), intencao: 'saudacao' };
      if (/^(obrigad|valeu|vlw|obg|brigad)/.test(t)) return { resposta: falar('Por nada! Qualquer coisa é só chamar.'), intencao: 'outro' };
      return { resposta: falar('Não entendi bem. Posso marcar horário (me diz o dia, a hora e o serviço), passar os preços ou remarcar. Se preferir, chamo alguém da recepção.'), intencao: 'outro' };
    }
    if (!c.acoes.agendar) return { resposta: falar('Para agendar, fale com a recepção, por favor.'), intencao: 'agendar' };

    // 7) Junta com o que já sabíamos
    if (data) { e.data = data; if (!hora) e.hora = undefined; }
    if (hora) e.hora = hora;
    if (periodo) e.periodo = periodo;
    if (prof !== undefined) e.prof_id = prof;
    if (serv.id) { e.servico_id = serv.id; e.servicos_opcoes = undefined; }
    else if (serv.candidatos && !e.servico_id) e.servicos_opcoes = serv.candidatos;
    e.opcoes = undefined;
    return this.decidir(e, c, falar);
  }

  /** Com o que já sabemos, pergunta o que falta ou propõe o horário. */
  private decidir(e: Estado, c: any, falar: (s: string) => string): Resposta {
    const servs = this.servicos();
    if (!e.servico_id) {
      const ids = e.servicos_opcoes?.length ? e.servicos_opcoes : servs.map((s) => s.id);
      e.servicos_opcoes = ids; e.esperando = 'servico';
      const lista = ids.map((id, i) => { const s = servs.find((x) => x.id === id)!; return `${i + 1}) ${s.nome} – ${dinheiro(s.preco)}`; }).join('\n');
      return { resposta: falar(`${ids.length < servs.length ? 'Qual deles?' : 'Qual serviço você quer?'}\n${lista}`), intencao: 'agendar' };
    }
    const s = servs.find((x) => x.id === e.servico_id)!;
    if (!e.data && e.hora) e.data = `${this.hoje()} ${e.hora}` > agoraLocal().slice(0, 16) ? this.hoje() : this.somaDias(this.hoje(), 1);
    if (!e.data) {
      e.esperando = 'data';
      return { resposta: falar(`${s.nome}, anotado. Para qual dia? (hoje, amanhã, sexta, 28/12…)`), intencao: 'agendar' };
    }
    const profs = this.profissionais();
    const profEsc = e.prof_id ? profs.find((p) => p.id === e.prof_id) : undefined;
    const comQuem = profEsc ? ` com ${profEsc.nome.split(' ')[0]}` : '';

    if (!e.hora) {
      let ops = this.livres(e.data, s.duracao_min, e.prof_id || undefined, e.periodo, e.remarcar_id);
      if (!ops.length) {
        for (let i = 1; i <= 7 && !ops.length; i++) {
          const d = this.somaDias(e.data, i);
          ops = this.livres(d, s.duracao_min, e.prof_id || undefined, e.periodo, e.remarcar_id);
        }
        if (!ops.length) return { resposta: falar(`Não achei horário livre${comQuem} nos próximos dias. Quer tentar com outro profissional?`), intencao: 'agendar' };
        e.opcoes = this.resumirOpcoes(ops); e.esperando = 'hora';
        return { resposta: falar(`Não tenho vaga ${this.diaTexto(e.data)}${comQuem}${e.periodo ? (e.periodo === 'manha' ? ' de manhã' : ` à ${e.periodo}`) : ''}. O próximo dia com vaga:\n${this.listar(e.opcoes, true)}\nResponda com o número ou diga outro horário.`), intencao: 'agendar' };
      }
      e.opcoes = this.resumirOpcoes(ops); e.esperando = 'hora';
      return { resposta: falar(`Livres ${this.diaTexto(e.data)}${comQuem}${e.periodo ? (e.periodo === 'manha' ? ' de manhã' : ` à ${e.periodo}`) : ''}:\n${this.listar(e.opcoes)}\nQual fica melhor? Responda com o número ou diga o horário.`), intencao: 'agendar' };
    }

    // Data e hora conhecidas: vê na agenda
    if (profEsc) {
      const motivo = this.verificar(profEsc, e.data, e.hora, s.duracao_min, e.remarcar_id);
      if (!motivo) return this.propor(e, profEsc.id, s, falar);
      const mesmos = this.livres(e.data, s.duracao_min, profEsc.id, undefined, e.remarcar_id)
        .sort((a, b) => Math.abs(toMin(a.hora) - toMin(e.hora!)) - Math.abs(toMin(b.hora) - toMin(e.hora!))).slice(0, 3)
        .sort((a, b) => a.hora.localeCompare(b.hora));
      const outros = motivo === 'esse horário já passou' ? [] : profs.filter((p) => p.id !== profEsc.id && !this.verificar(p, e.data!, e.hora!, s.duracao_min, e.remarcar_id))
        .slice(0, 2).map((p) => ({ prof_id: p.id, data: e.data!, hora: e.hora! }));
      e.opcoes = [...mesmos, ...outros]; e.esperando = 'hora'; e.hora = undefined;
      if (!e.opcoes.length) return { resposta: falar(`O ${profEsc.nome.split(' ')[0]} ${motivo} e não tem outra vaga ${this.diaTexto(e.data)}. Quer ver outro dia?`), intencao: 'agendar' };
      return { resposta: falar(`${motivo === 'esse horário já passou' ? 'Esse horário já passou' : `O ${profEsc.nome.split(' ')[0]} ${motivo}`}. Livres ${this.diaTexto(e.data)}:\n${this.listar(e.opcoes)}\nQual prefere?`), intencao: 'agendar' };
    }
    const livresAgora = profs.filter((p) => !this.verificar(p, e.data!, e.hora!, s.duracao_min, e.remarcar_id));
    if (livresAgora.length) {
      // Quem tem menos clientes no dia
      const carga = (id: number) => this.db.get<any>("SELECT COUNT(*) n FROM agendamentos WHERE profissional_id = ? AND substr(inicio,1,10) = ?", id, e.data)!.n;
      livresAgora.sort((a, b) => carga(a.id) - carga(b.id));
      return this.propor(e, livresAgora[0].id, s, falar);
    }
    const passou = `${e.data} ${e.hora}` < agoraLocal().slice(0, 16);
    const perto = this.livres(e.data, s.duracao_min, undefined, undefined, e.remarcar_id)
      .sort((a, b) => Math.abs(toMin(a.hora) - toMin(e.hora!)) - Math.abs(toMin(b.hora) - toMin(e.hora!)));
    e.opcoes = this.resumirOpcoes(perto, 4).sort((a, b) => a.hora.localeCompare(b.hora)); e.esperando = 'hora';
    const pedida = e.hora; e.hora = undefined;
    if (!e.opcoes.length) return { resposta: falar(`${passou ? 'Esse horário já passou' : `Às ${pedida} não tenho ninguém livre`} e o dia está cheio. Quer ver outro dia?`), intencao: 'agendar' };
    return { resposta: falar(`${passou ? 'Esse horário já passou.' : `Às ${pedida} ${this.diaTexto(e.data)} já está tudo ocupado.`} Os mais próximos livres:\n${this.listar(e.opcoes)}\nQual prefere?`), intencao: 'agendar' };
  }

  private propor(e: Estado, profId: number, s: any, falar: (x: string) => string): Resposta {
    e.proposta = { prof_id: profId, data: e.data!, hora: e.hora!, servico_id: s.id };
    e.etapa = 'confirmar'; e.esperando = undefined; e.opcoes = undefined;
    const acao = e.remarcar_id ? 'Dá para mudar sim! ✅ Fica assim:' : 'Tenho sim! ✅';
    return { resposta: falar(`${acao}\n*${s.nome}* ${this.diaTexto(e.data!)} às *${e.hora}* com *${this.nomeProf(profId)}* (${s.duracao_min} min, ${dinheiro(s.preco)}).\nPosso confirmar?`), intencao: 'agendar' };
  }

  /** Grava (ou move, na remarcação) depois do "sim". Confere a agenda de novo antes. */
  private gravar(e: Estado, cli: { id: number; nome: string }, c: any, emp: any): Resposta {
    const p = e.proposta!;
    const prof = this.profissionais().find((x) => x.id === p.prof_id)!;
    const s = this.servicos().find((x) => x.id === p.servico_id)!;
    const bloq = this.db.get<any>('SELECT fim FROM cliente_bloqueios WHERE cliente_id = ? AND fim > ?', cli.id, agoraLocal().replace(' ', 'T'));
    if (bloq) { Object.assign(e, { etapa: 'livre', proposta: undefined }); return { resposta: 'Não consigo marcar pelo WhatsApp agora. Vou pedir para a recepção falar com você.', intencao: 'humano' }; }
    const motivo = this.verificar(prof, p.data, p.hora, s.duracao_min, e.remarcar_id);
    if (motivo) {
      Object.assign(e, { etapa: 'livre', proposta: undefined, hora: undefined, prof_id: prof.id, data: p.data });
      return { ...this.decidir(e, c, (x) => `Puxa, esse horário acabou de ser ocupado. ${x}`), intencao: 'agendar' };
    }
    const inicio = `${p.data}T${p.hora}`, fim = `${p.data}T${hm(toMin(p.hora) + s.duracao_min)}`;
    let id: number;
    if (e.remarcar_id) {
      id = e.remarcar_id;
      const antes = this.db.get<any>('SELECT inicio FROM agendamentos WHERE id = ?', id);
      this.db.run('UPDATE agendamentos SET profissional_id = ?, filial_id = ?, servicos = ?, inicio = ?, fim = ?, confirmado = 0 WHERE id = ?', prof.id, prof.filial_id, s.nome, inicio, fim, id);
      auditar(this.db, { entidade: 'agendamento', id, nome: cli.nome, data: inicio }, 'Navalha IA (WhatsApp)', 'Alteração', [{ campo: 'Início', antigo: antes?.inicio, novo: inicio }]);
      if (antes) this.avisarAgenda(antes.inicio.slice(0, 10));
    } else {
      const comPlano = this.db.get("SELECT id FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa','inadimplente')", cli.id) ? 1 : 0;
      id = Number(this.db.run('INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, com_plano, observacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        prof.filial_id, prof.id, cli.id, s.nome, inicio, fim, comPlano, 'Marcado pela Navalha IA').lastInsertRowid);
      auditar(this.db, { entidade: 'agendamento', id, nome: cli.nome, data: inicio }, 'Navalha IA (WhatsApp)', 'Criação');
    }
    this.avisarAgenda(p.data, e.remarcar_id ? undefined : textoNovo(cli.nome, s.nome, inicio));
    const remarcou = !!e.remarcar_id;
    for (const k of Object.keys(e)) delete (e as any)[k];
    e.etapa = 'livre';
    return {
      resposta: `${remarcou ? 'Remarcado' : 'Agendado'}, ${cli.nome.split(' ')[0]}! ✂️\n*${s.nome}* ${this.diaTexto(p.data)} às *${p.hora}* com *${this.nomeProf(prof.id)}*.\n${emp.nome}${emp.telefone ? ` · ${emp.telefone}` : ''}\nSe precisar remarcar ou cancelar é só mandar mensagem aqui.`,
      intencao: remarcou ? 'remarcar' : 'agendado', agendamento_id: id,
    };
  }

  private proximo(cli: any) {
    if (!cli) return null;
    return this.db.get<any>(`SELECT a.*, p.nome prof FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id
      WHERE a.cliente_id = ? AND a.status = 'agendado' AND a.inicio >= ? ORDER BY a.inicio LIMIT 1`, cli.id, agoraLocal().replace(' ', 'T').slice(0, 16));
  }
  private pedirCancelamento(e: Estado, cli: any, c: any, falar: (s: string) => string): Resposta {
    if (!c.acoes.remarcar) return { resposta: falar('Para cancelar, fale com a recepção, por favor.'), intencao: 'cancelar' };
    const a = this.proximo(cli);
    if (!a) return { resposta: falar(cli ? 'Não achei horário marcado no seu número. Quer marcar um?' : 'Não achei cadastro com este número. Quer marcar um horário?'), intencao: 'cancelar' };
    e.etapa = 'cancelar'; e.cancelar_id = a.id;
    return { resposta: falar(`Achei: *${a.servicos}* ${this.diaTexto(a.inicio.slice(0, 10))} às ${a.inicio.slice(11, 16)} com ${a.prof.split(' ')[0]}. Confirma o cancelamento?`), intencao: 'cancelar' };
  }
  private pedirRemarcacao(e: Estado, cli: any, c: any, falar: (s: string) => string, novo: { data?: string; hora?: string; prof?: number }): Resposta {
    if (!c.acoes.remarcar) return { resposta: falar('Para remarcar, fale com a recepção, por favor.'), intencao: 'remarcar' };
    const a = this.proximo(cli);
    if (!a) return { resposta: falar(cli ? 'Não achei horário marcado no seu número. Quer marcar um novo?' : 'Não achei cadastro com este número. Quer marcar um horário?'), intencao: 'remarcar' };
    const serv = this.servicos().find((s) => s.nome === a.servicos) || this.servicos().find((s) => String(a.servicos).startsWith(s.nome));
    for (const k of Object.keys(e)) delete (e as any)[k];
    Object.assign(e, { etapa: 'livre', remarcar_id: a.id, servico_id: serv?.id, prof_id: novo.prof ?? a.profissional_id, data: novo.data, hora: novo.hora });
    if (!novo.data && !novo.hora)
      return { resposta: falar(`Seu horário é ${this.diaTexto(a.inicio.slice(0, 10))} às ${a.inicio.slice(11, 16)} com ${a.prof.split(' ')[0]}. Para qual dia e horário você quer mudar?`), intencao: 'remarcar' };
    return { ...this.decidir(e, c, falar), intencao: 'remarcar' };
  }
  private meusHorarios(cli: any, falar: (s: string) => string): Resposta {
    if (!cli) return { resposta: falar('Não achei cadastro com este número. Quer marcar um horário?'), intencao: 'consulta' };
    const l = this.db.all<any>(`SELECT a.inicio, a.servicos, p.nome prof FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id
      WHERE a.cliente_id = ? AND a.status = 'agendado' AND a.inicio >= ? ORDER BY a.inicio LIMIT 3`, cli.id, agoraLocal().replace(' ', 'T').slice(0, 16));
    if (!l.length) return { resposta: falar('Você não tem horário marcado. Quer marcar um?'), intencao: 'consulta' };
    return { resposta: falar(`Seus horários:\n${l.map((a) => `• ${a.servicos} ${this.diaTexto(a.inicio.slice(0, 10))} às ${a.inicio.slice(11, 16)} com ${a.prof.split(' ')[0]}`).join('\n')}`), intencao: 'consulta' };
  }

  // ───────── modelo local opcional (Ollama) ─────────
  private async perguntarModelo(c: any, texto: string): Promise<any> {
    const hoje = this.hoje();
    const sistema = `Você extrai dados de mensagens de clientes de uma barbearia. Hoje é ${SEMANA[new Date(hoje + 'T12:00').getDay()]}, ${hoje}.
Serviços: ${this.servicos().map((s) => s.nome).join(', ')}. Profissionais: ${this.profissionais().map((p) => p.nome.split(' ')[0]).join(', ')}.
Responda só JSON: {"intencao":"agendar|cancelar|remarcar|preco|outro","servico":"nome ou null","profissional":"nome ou null","data":"YYYY-MM-DD ou null","hora":"HH:MM ou null"}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(`${String(c.modelo_url).replace(/\/$/, '')}/api/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({ model: c.modelo_nome, stream: false, format: 'json', options: { temperature: 0 }, messages: [{ role: 'system', content: sistema }, { role: 'user', content: texto }] }),
      });
      if (!r.ok) return null;
      const j: any = await r.json();
      return JSON.parse(j?.message?.content || 'null');
    } finally { clearTimeout(timer); }
  }
}
