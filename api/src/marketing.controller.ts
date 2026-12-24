import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Public } from './auth';
import { Db, DB_FILE } from './db';
import { agoraLocal, ymd } from './util';

const PASTA = path.join(path.dirname(DB_FILE), 'marketing');
const MAX = 5 * 1024 * 1024;
const TIPOS: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
const ARQ = /^\/api\/marketing\/arquivos\/[0-9a-f-]{36}\.[a-z]{3,4}$/;

const txt = (v: any) => String(v ?? '').trim();
const obrig = (v: any, nome: string) => { const s = txt(v); if (!s) throw new BadRequestException(`Preencha ${nome}.`); return s; };
const img = (v: any) => { const s = txt(v); if (!s) return null; if (!ARQ.test(s)) throw new BadRequestException('Imagem inválida: envie o arquivo pelo botão.'); return s; };
const url = (v: any, nome: string) => {
  const s = txt(v); if (!s) return null;
  if (!/^https?:\/\/\S+$/.test(s)) throw new BadRequestException(`${nome} precisa começar com https://`);
  return s;
};
function apagar(...urls: (string | null | undefined)[]) {
  for (const u of urls) if (u && ARQ.test(u)) fs.rmSync(path.join(PASTA, path.basename(u)), { force: true });
}

/** Mensagens padrão de WhatsApp (as tags são trocadas na hora do envio). */
export const MSG_PADRAO = {
  confirmacao: 'Olá #nome_cliente, você possui um agendamento com o #nome_profissional em #data às #hora',
  confirmacao_link: true,
  pre_aprovado: 'Finalize a compra do seu #plano_nome na #nome_empresa, preenchendo os dados de cartão de crédito no link abaixo:',
  aniversario: 'Olá #cliente_primeiro_nome, nós da #nome_empresa desejamos um feliz aniversário para você!',
};

@Controller('marketing')
export class MarketingController {
  constructor(private db: Db) {}

  // ───────────── Imagens ─────────────

  @Post('arquivos')
  async enviar(@Req() req: any, @Query('nome') nome = '') {
    const ext = path.extname(String(nome)).toLowerCase();
    if (!TIPOS[ext]) throw new BadRequestException('Envie uma imagem JPG, PNG, WEBP ou GIF.');
    if (Number(req.headers['content-length'] || 0) > MAX) throw new BadRequestException('A imagem passa de 5 MB.');
    fs.mkdirSync(PASTA, { recursive: true });
    const arquivo = `${randomUUID()}${ext}`, destino = path.join(PASTA, arquivo);
    await new Promise<void>((ok, erro) => {
      let n = 0;
      const out = fs.createWriteStream(destino);
      req.on('data', (c: Buffer) => { n += c.length; if (n > MAX) { req.destroy(); out.destroy(); erro(new BadRequestException('A imagem passa de 5 MB.')); } });
      req.on('error', erro); out.on('error', erro); out.on('finish', () => ok());
      req.pipe(out);
    }).catch((e) => { fs.rmSync(destino, { force: true }); throw e; });
    return { url: `/api/marketing/arquivos/${arquivo}`, nome: String(nome) };
  }

  @Public()
  @Get('arquivos/:arquivo')
  arquivo(@Param('arquivo') arquivo: string, @Res() res: any) {
    if (!/^[0-9a-f-]{36}\.[a-z]{3,4}$/.test(arquivo)) throw new NotFoundException();
    const f = path.join(PASTA, arquivo);
    if (!fs.existsSync(f)) throw new NotFoundException();
    res.type(TIPOS[path.extname(arquivo)] || 'application/octet-stream');
    res.sendFile(f, { maxAge: '7d' });
  }

  // ───────────── Banners do painel do cliente ─────────────

  @Get('banners')
  banners() { return this.db.all('SELECT * FROM mkt_banners ORDER BY id DESC'); }

  @Get('banners/:id')
  banner(@Param('id') id: string) {
    const b = this.db.get('SELECT * FROM mkt_banners WHERE id = ?', Number(id));
    if (!b) throw new NotFoundException();
    return b;
  }

  private dadosBanner(b: any) {
    const d = [obrig(b?.nome, 'o nome'), img(b?.mobile_url), img(b?.tablet_url), img(b?.web_url), url(b?.link, 'O link')];
    if (!d[1] && !d[2] && !d[3]) throw new BadRequestException('Adicione ao menos uma imagem do banner.');
    return d;
  }

  @Post('banners')
  criarBanner(@Body() b: any) {
    const r = this.db.run('INSERT INTO mkt_banners (nome, mobile_url, tablet_url, web_url, link, criado_em) VALUES (?, ?, ?, ?, ?, ?)', ...this.dadosBanner(b), agoraLocal());
    return { id: Number(r.lastInsertRowid) };
  }

  @Put('banners/:id')
  editarBanner(@Param('id') id: string, @Body() b: any) {
    const antes = this.db.get<any>('SELECT * FROM mkt_banners WHERE id = ?', Number(id));
    if (!antes) throw new NotFoundException();
    const d = this.dadosBanner(b);
    this.db.run('UPDATE mkt_banners SET nome = ?, mobile_url = ?, tablet_url = ?, web_url = ?, link = ? WHERE id = ?', ...d, antes.id);
    apagar(...[antes.mobile_url, antes.tablet_url, antes.web_url].filter((u) => !d.includes(u)));
    return { ok: true };
  }

  @Delete('banners/:id')
  excluirBanner(@Param('id') id: string) {
    const b = this.db.get<any>('SELECT * FROM mkt_banners WHERE id = ?', Number(id));
    if (!b) throw new NotFoundException();
    this.db.run('DELETE FROM mkt_banners WHERE id = ?', b.id);
    apagar(b.mobile_url, b.tablet_url, b.web_url);
    return { ok: true };
  }

  // ───────────── Clube do assinante: banners ─────────────

  @Get('clube/banners')
  clubeBanners() { return this.db.all('SELECT * FROM clube_banners ORDER BY id DESC'); }

  @Get('clube/banners/:id')
  clubeBanner(@Param('id') id: string) {
    const b = this.db.get('SELECT * FROM clube_banners WHERE id = ?', Number(id));
    if (!b) throw new NotFoundException();
    return b;
  }

  @Post('clube/banners')
  criarClubeBanner(@Body() b: any) {
    const imagem = img(b?.imagem_url);
    if (!imagem) throw new BadRequestException('Adicione o banner.');
    const r = this.db.run('INSERT INTO clube_banners (arquivo, imagem_url, link, criado_em) VALUES (?, ?, ?, ?)', txt(b?.arquivo) || 'banner', imagem, url(b?.link, 'O link'), agoraLocal());
    return { id: Number(r.lastInsertRowid) };
  }

  @Put('clube/banners/:id')
  editarClubeBanner(@Param('id') id: string, @Body() b: any) {
    const antes = this.db.get<any>('SELECT * FROM clube_banners WHERE id = ?', Number(id));
    if (!antes) throw new NotFoundException();
    const imagem = img(b?.imagem_url);
    if (!imagem) throw new BadRequestException('Adicione o banner.');
    this.db.run('UPDATE clube_banners SET arquivo = ?, imagem_url = ?, link = ? WHERE id = ?', txt(b?.arquivo) || antes.arquivo, imagem, url(b?.link, 'O link'), antes.id);
    if (antes.imagem_url !== imagem) apagar(antes.imagem_url);
    return { ok: true };
  }

  @Delete('clube/banners/:id')
  excluirClubeBanner(@Param('id') id: string) {
    const b = this.db.get<any>('SELECT * FROM clube_banners WHERE id = ?', Number(id));
    if (!b) throw new NotFoundException();
    this.db.run('DELETE FROM clube_banners WHERE id = ?', b.id);
    apagar(b.imagem_url);
    return { ok: true };
  }

  // ───────────── Clube do assinante: empresas parceiras e cupons ─────────────

  @Get('clube/parceiros')
  parceiros() {
    return this.db.all<any>(`SELECT p.*, (SELECT COUNT(*) FROM clube_cupons c WHERE c.parceiro_id = p.id) cupons FROM clube_parceiros p ORDER BY p.id DESC`)
      .map((p) => ({ ...p, destaque: !!p.destaque, ativo: !!p.ativo }));
  }

  @Get('clube/parceiros/:id')
  parceiro(@Param('id') id: string) {
    const p = this.db.get<any>('SELECT * FROM clube_parceiros WHERE id = ?', Number(id));
    if (!p) throw new NotFoundException();
    return { ...p, destaque: !!p.destaque, ativo: !!p.ativo, cupons: this.db.all('SELECT * FROM clube_cupons WHERE parceiro_id = ? ORDER BY id', p.id) };
  }

  private dadosParceiro(b: any) {
    const cnpj = obrig(b?.cnpj, 'o CNPJ').replace(/\D/g, '');
    if (cnpj.length !== 14) throw new BadRequestException('O CNPJ precisa ter 14 números.');
    const email = obrig(b?.email, 'o e-mail');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new BadRequestException('E-mail inválido.');
    const cep = obrig(b?.cep, 'o CEP').replace(/\D/g, '');
    if (cep.length !== 8) throw new BadRequestException('O CEP precisa ter 8 números.');
    return [obrig(b?.empresa, 'a empresa'), cnpj, email, obrig(b?.telefone, 'o telefone'), cep, obrig(b?.endereco, 'o endereço'), obrig(b?.bairro, 'o bairro'),
      obrig(b?.numero, 'o número'), txt(b?.complemento) || null, obrig(b?.estado, 'o estado'), obrig(b?.categoria, 'a categoria'), obrig(b?.cidade, 'a cidade'),
      b?.destaque === false ? 0 : 1, b?.ativo === false ? 0 : 1, url(b?.site, 'O site'), txt(b?.facebook_usuario) || null, url(b?.facebook_link, 'O link do Facebook'),
      txt(b?.instagram_usuario) || null, url(b?.instagram_link, 'O link do Instagram'), img(b?.logo_url)];
  }

  private dadosCupons(lista: any[]) {
    return (Array.isArray(lista) ? lista : []).map((c, i) => {
      const pct = Number(c?.pct);
      if (!(pct > 0 && pct <= 100)) throw new BadRequestException(`Cupom ${i + 1}: a porcentagem de desconto vai de 1 a 100.`);
      const exp = obrig(c?.expira_em, `a data de expiração do cupom ${i + 1}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) throw new BadRequestException(`Cupom ${i + 1}: data de expiração inválida.`);
      return { id: c?.id ? Number(c.id) : null, v: [obrig(c?.nome, `o nome da promoção do cupom ${i + 1}`), obrig(c?.codigo, `o código do cupom ${i + 1}`).toUpperCase(), exp,
        obrig(c?.descricao, `a descrição do cupom ${i + 1}`), pct, img(c?.imagem_url)] };
    });
  }

  /** Grava os cupons do parceiro: atualiza os que vieram com id, cria os novos e apaga os que saíram. */
  private salvarCupons(parceiro: number, cupons: { id: number | null; v: any[] }[]) {
    const antes = this.db.all<any>('SELECT * FROM clube_cupons WHERE parceiro_id = ?', parceiro);
    const ficam = new Set(cupons.filter((c) => c.id).map((c) => c.id));
    for (const c of antes.filter((x) => !ficam.has(x.id))) {
      this.db.run('DELETE FROM clube_cupons_uso WHERE cupom_id = ?', c.id);
      this.db.run('DELETE FROM clube_cupons WHERE id = ?', c.id);
      apagar(c.imagem_url);
    }
    for (const c of cupons) {
      const velho = c.id ? antes.find((x) => x.id === c.id) : null;
      if (velho) {
        this.db.run('UPDATE clube_cupons SET nome = ?, codigo = ?, expira_em = ?, descricao = ?, pct = ?, imagem_url = ? WHERE id = ?', ...c.v, velho.id);
        if (velho.imagem_url !== c.v[5]) apagar(velho.imagem_url);
      } else this.db.run('INSERT INTO clube_cupons (nome, codigo, expira_em, descricao, pct, imagem_url, parceiro_id) VALUES (?, ?, ?, ?, ?, ?, ?)', ...c.v, parceiro);
    }
  }

  @Post('clube/parceiros')
  criarParceiro(@Body() b: any) {
    const d = this.dadosParceiro(b), cupons = this.dadosCupons(b?.cupons);
    let id = 0;
    this.db.tx(() => {
      id = Number(this.db.run(`INSERT INTO clube_parceiros (empresa, cnpj, email, telefone, cep, endereco, bairro, numero, complemento, estado, categoria, cidade, destaque, ativo,
        site, facebook_usuario, facebook_link, instagram_usuario, instagram_link, logo_url, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...d, agoraLocal()).lastInsertRowid);
      this.salvarCupons(id, cupons);
    });
    return { id };
  }

  @Put('clube/parceiros/:id')
  editarParceiro(@Param('id') id: string, @Body() b: any) {
    const antes = this.db.get<any>('SELECT * FROM clube_parceiros WHERE id = ?', Number(id));
    if (!antes) throw new NotFoundException();
    const d = this.dadosParceiro(b), cupons = this.dadosCupons(b?.cupons);
    this.db.tx(() => {
      this.db.run(`UPDATE clube_parceiros SET empresa = ?, cnpj = ?, email = ?, telefone = ?, cep = ?, endereco = ?, bairro = ?, numero = ?, complemento = ?, estado = ?,
        categoria = ?, cidade = ?, destaque = ?, ativo = ?, site = ?, facebook_usuario = ?, facebook_link = ?, instagram_usuario = ?, instagram_link = ?, logo_url = ? WHERE id = ?`, ...d, antes.id);
      this.salvarCupons(antes.id, cupons);
    });
    if (antes.logo_url !== d[19]) apagar(antes.logo_url);
    return { ok: true };
  }

  @Delete('clube/parceiros/:id')
  excluirParceiro(@Param('id') id: string) {
    const p = this.db.get<any>('SELECT * FROM clube_parceiros WHERE id = ?', Number(id));
    if (!p) throw new NotFoundException();
    const cupons = this.db.all<any>('SELECT * FROM clube_cupons WHERE parceiro_id = ?', p.id);
    this.db.tx(() => {
      for (const c of cupons) this.db.run('DELETE FROM clube_cupons_uso WHERE cupom_id = ?', c.id);
      this.db.run('DELETE FROM clube_cupons WHERE parceiro_id = ?', p.id);
      this.db.run('DELETE FROM clube_parceiros WHERE id = ?', p.id);
    });
    apagar(p.logo_url, ...cupons.map((c) => c.imagem_url));
    return { ok: true };
  }

  /** Registra que um assinante usou o cupom no parceiro. */
  @Post('clube/cupons/:id/usos')
  registrarUso(@Param('id') id: string, @Body() b: any, @Req() req: any) {
    const c = this.db.get<any>('SELECT * FROM clube_cupons WHERE id = ?', Number(id));
    if (!c) throw new NotFoundException('Cupom não encontrado.');
    const cli = this.db.get<any>('SELECT id FROM clientes WHERE id = ?', Number(b?.cliente_id));
    if (!cli) throw new BadRequestException('Escolha o cliente.');
    if (c.expira_em < ymd(new Date())) throw new BadRequestException('Este cupom já expirou.');
    if (!this.db.get("SELECT 1 FROM assinaturas WHERE cliente_id = ? AND status IN ('ativa', 'inadimplente')", cli.id))
      throw new BadRequestException('O cupom é do clube do assinante: este cliente não tem assinatura ativa.');
    this.db.run('INSERT INTO clube_cupons_uso (cupom_id, cliente_id, usado_em, usuario) VALUES (?, ?, ?, ?)', c.id, cli.id, agoraLocal(), req.user?.nome || null);
    return { ok: true };
  }

  @Get('clube/utilizacao')
  utilizacao(@Query('parceiro') parceiro?: string) {
    const p = Number(parceiro) || 0;
    return this.db.all(`SELECT u.id, u.usado_em, u.usuario, cl.nome cliente, c.nome promocao, c.codigo, c.pct, pa.empresa parceiro
      FROM clube_cupons_uso u JOIN clube_cupons c ON c.id = u.cupom_id JOIN clube_parceiros pa ON pa.id = c.parceiro_id JOIN clientes cl ON cl.id = u.cliente_id
      WHERE (? = 0 OR pa.id = ?) ORDER BY u.usado_em DESC`, p, p);
  }

  // ───────────── WhatsApp ─────────────

  private msgs() {
    const v = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'whatsapp_mensagens'");
    return { ...MSG_PADRAO, ...(v ? JSON.parse(v.valor) : {}) };
  }

  @Get('whatsapp')
  whatsapp() {
    const emp = this.db.get<any>("SELECT valor FROM configuracoes WHERE chave = 'empresa_nome'");
    return { ...this.msgs(), empresa: emp?.valor || 'Navalha Barbearia' };
  }

  @Put('whatsapp')
  salvarWhatsapp(@Body() b: any) {
    const v = { confirmacao: obrig(b?.confirmacao, 'a mensagem de confirmação de agendamento'), confirmacao_link: !!b?.confirmacao_link,
      pre_aprovado: obrig(b?.pre_aprovado, 'a mensagem do link de plano pré-aprovado'), aniversario: obrig(b?.aniversario, 'a mensagem de aniversário') };
    for (const [k, t] of Object.entries(v)) if (typeof t === 'string' && t.length > 1000) throw new BadRequestException(`A mensagem (${k}) passa de 1000 caracteres.`);
    this.db.run("INSERT INTO configuracoes (chave, valor) VALUES ('whatsapp_mensagens', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", JSON.stringify(v));
    return { ok: true };
  }

  /** Monta a mensagem pronta para o WhatsApp de um agendamento ou de um cliente. */
  @Get('whatsapp/mensagem')
  mensagem(@Query('tipo') tipo: string, @Query('agendamento') ag?: string, @Query('cliente') cli?: string) {
    const m = this.msgs();
    const empresa = this.whatsapp().empresa;
    if (tipo === 'confirmacao') {
      const a = this.db.get<any>(`SELECT a.inicio, c.nome cliente, c.email, c.telefone, p.nome profissional FROM agendamentos a
        JOIN clientes c ON c.id = a.cliente_id LEFT JOIN profissionais p ON p.id = a.profissional_id WHERE a.id = ?`, Number(ag));
      if (!a) throw new NotFoundException('Agendamento não encontrado.');
      return { telefone: a.telefone, mensagem: trocarTags(m.confirmacao, { ...a, empresa, data: a.inicio.slice(0, 10).split('-').reverse().join('/'), hora: a.inicio.slice(11, 16) }) };
    }
    if (tipo === 'aniversario') {
      const c = this.db.get<any>('SELECT nome cliente, email, telefone FROM clientes WHERE id = ?', Number(cli));
      if (!c) throw new NotFoundException('Cliente não encontrado.');
      return { telefone: c.telefone, mensagem: trocarTags(m.aniversario, { ...c, empresa }) };
    }
    throw new BadRequestException('Tipo de mensagem inválido.');
  }

  // ───────────── Promoções de serviço ─────────────

  @Get('promocoes')
  promocoes() {
    return this.db.all<any>('SELECT pr.*, s.nome servico, s.preco FROM promocoes_servico pr JOIN servicos s ON s.id = pr.servico_id ORDER BY pr.id DESC')
      .map((p) => ({ ...p, dias: JSON.parse(p.dias) }));
  }

  @Get('promocoes/:id')
  promocao(@Param('id') id: string) {
    const p = this.db.get<any>('SELECT * FROM promocoes_servico WHERE id = ?', Number(id));
    if (!p) throw new NotFoundException();
    return { ...p, dias: JSON.parse(p.dias) };
  }

  private dadosPromocao(b: any) {
    const s = this.db.get<any>('SELECT * FROM servicos WHERE id = ?', Number(b?.servico_id));
    if (!s) throw new BadRequestException('Escolha o serviço.');
    const valor = Number(String(b?.valor_desconto ?? '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.'));
    if (!(valor > 0)) throw new BadRequestException('Informe o valor do desconto.');
    if (valor >= s.preco) throw new BadRequestException(`O desconto precisa ser menor que o preço do serviço (${s.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`);
    const inicio = obrig(b?.inicio, 'o início');
    const fim = b?.indeterminado ? null : obrig(b?.fim, 'o fim (ou marque Indeterminado)');
    if (fim && fim < inicio) throw new BadRequestException('O fim não pode ser antes do início.');
    const dias = (Array.isArray(b?.dias) ? b.dias : []).map(Number).filter((d: number) => d >= 0 && d <= 6);
    if (!dias.length) throw new BadRequestException('Escolha ao menos um dia de vigência.');
    return [s.id, Math.round(valor * 100) / 100, inicio, fim, JSON.stringify([...new Set(dias)].sort())];
  }

  @Post('promocoes')
  criarPromocao(@Body() b: any) {
    const r = this.db.run('INSERT INTO promocoes_servico (servico_id, valor_desconto, inicio, fim, dias, criado_em) VALUES (?, ?, ?, ?, ?, ?)', ...this.dadosPromocao(b), agoraLocal());
    return { id: Number(r.lastInsertRowid) };
  }

  @Put('promocoes/:id')
  editarPromocao(@Param('id') id: string, @Body() b: any) {
    const r = this.db.run('UPDATE promocoes_servico SET servico_id = ?, valor_desconto = ?, inicio = ?, fim = ?, dias = ? WHERE id = ?', ...this.dadosPromocao(b), Number(id));
    if (!r.changes) throw new NotFoundException();
    return { ok: true };
  }

  @Delete('promocoes/:id')
  excluirPromocao(@Param('id') id: string) {
    if (!this.db.run('DELETE FROM promocoes_servico WHERE id = ?', Number(id)).changes) throw new NotFoundException();
    return { ok: true };
  }
}

/** Troca as tags (#nome_cliente, #data…) pelos dados reais. */
export function trocarTags(t: string, d: Record<string, any>) {
  const primeiro = (s?: string) => (s || '').split(' ')[0];
  const mapa: Record<string, string> = {
    nome_cliente: d.cliente || '', cliente_primeiro_nome: primeiro(d.cliente), email: d.email || '', telefone_empresa: d.telefone_empresa || '',
    nome_empresa: d.empresa || '', nome_profissional: d.profissional || '', profissional_primeiro_nome: primeiro(d.profissional),
    data: d.data || '', hora: d.hora || '', plano_nome: d.plano || '',
  };
  return t.replace(/#([a-z_]+)/g, (m, k) => (k in mapa ? mapa[k] : m));
}

/** Desconto da promoção válida hoje para o serviço (0 se não houver). */
export function descontoPromocao(db: Db, servico: number, data = ymd(new Date())) {
  const dia = new Date(data + 'T12:00').getDay();
  const ps = db.all<any>('SELECT * FROM promocoes_servico WHERE servico_id = ? AND inicio <= ? AND (fim IS NULL OR fim >= ?)', servico, data, data);
  return ps.filter((p) => JSON.parse(p.dias).includes(dia)).reduce((m, p) => Math.max(m, p.valor_desconto), 0);
}
