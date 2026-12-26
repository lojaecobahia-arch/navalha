import {
  BadRequestException, Body, CallHandler, CanActivate, Controller, Delete, ExecutionContext, ForbiddenException, Get, HttpException, Injectable, NestInterceptor, NotFoundException, Param, Post, Put, Req, SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { Reflector } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Db, DB_FILE } from './db';
import { HORAS_TESTE, situacao } from './plataforma-dados';
import { agoraLocal } from './util';
import { aparelho, conferirPasskey, conferirTotp, novoDesafio } from './verificacao';

function loadSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const f = path.join(path.dirname(DB_FILE), '.jwt-secret');
  if (!fs.existsSync(f)) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, crypto.randomBytes(48).toString('hex'));
  }
  return fs.readFileSync(f, 'utf8').trim();
}
let SECRET: string | null = null;
const secret = () => (SECRET ??= loadSecret());

/** Marca a versão da senha no token: trocar a senha derruba as sessões abertas com a antiga. */
const versao = (hash: string) => crypto.createHash('sha256').update(hash).digest('hex').slice(0, 16);
const HORAS_SESSAO = 12;
const daqui = (ms: number) => new Date(Date.now() + ms).toISOString();

/** O que o painel guarda de quem está logado. */
export const publico = (u: any) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel, foto: u.foto || null, notificacoes: !!JSON.parse(u.perfil || '{}').notificacoes });

/** Entra (sessão nova) ou renova o token da sessão atual. */
function sessao(db: Db, u: any, req: any, sid?: string) {
  const id = sid || crypto.randomUUID(), a = aparelho(String(req.headers['user-agent'] || ''));
  db.run('DELETE FROM sessoes WHERE expira < ?', daqui(0));
  db.run(`INSERT INTO sessoes (id, usuario_id, so, navegador, ip, visto_em, expira) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET expira = excluded.expira`, id, u.id, a.so, a.navegador, req.ip || '', daqui(0), daqui(HORAS_SESSAO * 3_600_000));
  return { token: jwt.sign({ id: u.id, nome: u.nome, email: u.email, papel: u.papel, sid: id, v: versao(u.senha_hash) }, secret(), { expiresIn: `${HORAS_SESSAO}h` }), user: publico(u) };
}

/** Código do aplicativo, ou um código de recuperação (cada um vale uma vez). */
export function conferirCodigo(db: Db, u: any, codigo: any) {
  const c = String(codigo ?? '').replace(/\s/g, '').toLowerCase();
  const passo = conferirTotp(u.totp, c, u.totp_passo);
  if (passo) { db.run('UPDATE usuarios SET totp_passo = ? WHERE id = ?', passo, u.id); return true; }
  const hashes: string[] = JSON.parse(u.recuperacao || '[]'), h = crypto.createHash('sha256').update(c).digest('hex');
  if (!hashes.includes(h)) return false;
  db.run('UPDATE usuarios SET recuperacao = ? WHERE id = ?', JSON.stringify(hashes.filter((x) => x !== h)), u.id);
  return true;
}

export const Public = () => SetMetadata('public', true);
/** Rota que continua aberta com o teste ou o plano vencido (ver planos, pagar, trocar a senha). */
export const SemPlano = () => SetMetadata('semPlano', true);

/** Rota aberta ao login de profissional. Sem isto, ele recebe 403: a lista do que ele pode ver é só o que estiver marcado. */
export const Profissional = () => SetMetadata('profissional', true);

/** Usuário do token, ou null se o token não vale mais. */
export function usuarioDoToken(db: Db, token: string) {
  try {
    const t = jwt.verify(token, secret()) as any;
    const u = db.get<any>(`SELECT u.senha_hash, u.papel, u.profissional_id, u.criador, u.empresa_id, s.visto_em FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.id = ? AND u.id = ?`, t.sid ?? '', t.id);
    if (u && u.visto_em < daqui(-60_000)) db.run('UPDATE sessoes SET visto_em = ? WHERE id = ?', daqui(0), t.sid);
    return u && t.v === versao(u.senha_hash) ? { ...t, papel: u.papel, profissional_id: u.profissional_id, criador: !!u.criador, empresa_id: u.empresa_id as number } : null;
  } catch { return null; }
}

/** Põe a requisição inteira nos dados da barbearia de quem chamou. */
@Injectable()
export class EmpresaInterceptor implements NestInterceptor {
  constructor(private db: Db) {}
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    // Sem login só o totem (número no começo da chave do aparelho) e o webhook do WhatsApp (número no endereço) são de uma barbearia.
    const id = req.user?.empresa_id ?? Number(/^(\d+)-/.exec(req.headers['x-totem'] || '')?.[1] ?? req.params?.empresa ?? 1);
    return new Observable((sub) => this.db.na(id, () => next.handle().subscribe(sub)));
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private db: Db) {}
  canActivate(ctx: ExecutionContext): boolean {
    const pub = this.reflector.getAllAndOverride<boolean>('public', [ctx.getHandler(), ctx.getClass()]);
    if (pub) return true;
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers['authorization'] || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    req.user = usuarioDoToken(this.db, token);
    if (!req.user) throw new UnauthorizedException('Sessão expirada. Entre novamente.');
    if (req.user.papel === 'profissional' && !this.reflector.getAllAndOverride<boolean>('profissional', [ctx.getHandler(), ctx.getClass()]))
      throw new ForbiddenException('Seu acesso mostra só as suas comissões e gorjetas.');
    if (req.user.empresa_id !== 1 && !this.reflector.getAllAndOverride<boolean>('semPlano', [ctx.getHandler(), ctx.getClass()])) {
      const e = this.db.get<any>('SELECT status, teste_ate, pago_ate FROM plataforma_empresas WHERE id = ?', req.user.empresa_id);
      if (!e || !situacao(e).acesso) throw new HttpException('Seu acesso está pausado. Escolha um plano para continuar.', 402);
    }
    return true;
  }
}

const tentativas = new Map<string, { n: number; ate: number }>();
/** Conta um erro; depois de 10 em 10 minutos, bloqueado() passa a recusar. */
function errou(chave: string) {
  const t = tentativas.get(chave), cur = t && t.ate > Date.now() ? t : { n: 0, ate: Date.now() + 10 * 60_000 };
  cur.n++;
  tentativas.set(chave, cur);
}
function bloqueado(chave: string) {
  const t = tentativas.get(chave);
  if (t && t.n >= 10 && t.ate > Date.now()) throw new UnauthorizedException('Muitas tentativas. Aguarde alguns minutos.');
}
const cadastros = new Map<string, { n: number; ate: number }>();

@Controller('auth')
export class AuthController {
  constructor(private db: Db) {}

  @Public()
  @Post('login')
  login(@Body() body: { email?: string; senha?: string }, @Req() req: any) {
    const ip = req.ip || 'x';
    bloqueado(ip);
    const u = this.db.get<any>('SELECT * FROM usuarios WHERE email = ?', String(body.email || '').toLowerCase().trim());
    if (!u || !bcrypt.compareSync(String(body.senha || ''), u.senha_hash)) {
      errou(ip);
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }
    tentativas.delete(ip);
    if (!u.totp) return sessao(this.db, u, req);
    // Senha certa, falta o segundo fator: este token não abre o painel, só os dois endpoints abaixo.
    return { etapa: '2fa', desafio: jwt.sign({ id: u.id, v: versao(u.senha_hash), etapa: '2fa' }, secret(), { expiresIn: '5m' }),
      passkey: !!this.db.get('SELECT 1 FROM usuario_passkeys WHERE usuario_id = ?', u.id) };
  }

  private segundaEtapa(desafio: any) {
    let t: any;
    try { t = jwt.verify(String(desafio || ''), secret()); } catch { /* vencido ou inválido */ }
    const u = t?.etapa === '2fa' && this.db.get<any>('SELECT * FROM usuarios WHERE id = ?', t.id);
    if (!u?.totp || t.v !== versao(u.senha_hash)) throw new UnauthorizedException('O tempo para confirmar acabou. Entre de novo.');
    bloqueado(`2fa:${u.id}`);
    return u;
  }

  @Public()
  @Post('login/codigo')
  loginCodigo(@Body() b: any, @Req() req: any) {
    const u = this.segundaEtapa(b?.desafio);
    if (!conferirCodigo(this.db, u, b?.codigo)) { errou(`2fa:${u.id}`); throw new BadRequestException('Código inválido.'); }
    tentativas.delete(`2fa:${u.id}`);
    return sessao(this.db, u, req);
  }

  @Public()
  @Post('login/passkey/desafio')
  loginPasskeyDesafio(@Body() b: any) {
    const u = this.segundaEtapa(b?.desafio);
    return { desafio: novoDesafio(`login:${u.id}`), passkeys: this.db.all<any>('SELECT id FROM usuario_passkeys WHERE usuario_id = ?', u.id).map((p) => p.id) };
  }

  @Public()
  @Post('login/passkey')
  loginPasskey(@Body() b: any, @Req() req: any) {
    const u = this.segundaEtapa(b?.desafio);
    const p = this.db.get<any>('SELECT * FROM usuario_passkeys WHERE id = ? AND usuario_id = ?', String(b?.resposta?.id || ''), u.id);
    try {
      this.db.run('UPDATE usuario_passkeys SET contador = ? WHERE id = ?', conferirPasskey(`login:${u.id}`, b?.resposta, p), p.id);
    } catch { errou(`2fa:${u.id}`); throw new BadRequestException('Não foi possível confirmar a passkey. Use o código do aplicativo.'); }
    tentativas.delete(`2fa:${u.id}`);
    return sessao(this.db, u, req);
  }

  /** Cadastro pelo site: cria a barbearia com banco próprio e 48h de teste, e já entra. */
  @Public()
  @Post('cadastro')
  async cadastro(@Body() b: any, @Req() req: any) {
    const nome = String(b?.nome || '').trim().slice(0, 80), barbearia = String(b?.barbearia || '').trim().slice(0, 80);
    const telefone = String(b?.telefone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''), email = String(b?.email || '').toLowerCase().trim().slice(0, 160);
    const senha = String(b?.senha || '');
    if (nome.length < 2) throw new BadRequestException('Informe seu nome.');
    if (barbearia.length < 2) throw new BadRequestException('Informe o nome da barbearia.');
    if (!/^\d{10,11}$/.test(telefone)) throw new BadRequestException('Informe o WhatsApp com DDD.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Informe um e-mail válido.');
    if (senha.length < 8) throw new BadRequestException('A senha deve ter ao menos 8 caracteres.');

    // shortcut: limite por IP em memória; com ataques de vários IPs, confirmar o e-mail ou o WhatsApp antes de criar.
    const ip = req.ip || 'x', agora = Date.now();
    const c = cadastros.get(ip);
    const cur = c && c.ate > agora ? c : { n: 0, ate: agora + 3_600_000 };
    if (cur.n >= 20) throw new HttpException('Muitos cadastros seguidos. Tente de novo mais tarde.', 429);
    cur.n++;
    cadastros.set(ip, cur);

    const hash = await bcrypt.hash(senha, 10);
    if (this.db.get('SELECT 1 FROM usuarios WHERE email = ?', email)) throw new BadRequestException('Já existe um cadastro com esse e-mail. Entre com seu login.');
    if (this.db.all<any>('SELECT telefone FROM plataforma_empresas WHERE acesso = 1').some((e) => String(e.telefone || '').replace(/\D/g, '') === telefone))
      throw new BadRequestException('Já existe um cadastro com esse WhatsApp. Entre com seu login.');
    const { id, uid } = this.db.tx(() => {
      const id = Number(this.db.run(`INSERT INTO plataforma_empresas (nome, responsavel, email, telefone, plano, ciclo, status, acesso, teste_ate, criado_em)
        VALUES (?, ?, ?, ?, 'full', 'mensal', 'teste', 1, ?, ?)`, barbearia, nome, email, telefone, new Date(agora + HORAS_TESTE * 3_600_000).toISOString(), agoraLocal()).lastInsertRowid);
      // papel 'dono' e não 'admin': na Academia, o dono só gerencia os cursos da barbearia dele
      const uid = Number(this.db.run("INSERT INTO usuarios (nome, email, senha_hash, papel, empresa_id) VALUES (?, ?, ?, 'dono', ?)", nome, email, hash, id).lastInsertRowid);
      return { id, uid };
    });
    try {
      this.db.criarBarbearia(id, { nome: barbearia, telefone, email });
    } catch (e) {
      this.db.tx(() => { this.db.run('DELETE FROM usuarios WHERE id = ?', uid); this.db.run('DELETE FROM plataforma_empresas WHERE id = ?', id); });
      throw e;
    }
    return sessao(this.db, this.db.get('SELECT * FROM usuarios WHERE id = ?', uid), req);
  }

  /** Troca o e-mail e, se informada, a senha de quem está logado. */
  @SemPlano()
  @Profissional()
  @Put('acesso')
  acesso(@Body() b: { senha_atual?: string; email?: string; nova_senha?: string }, @Req() req: any) {
    const u = this.db.get<any>('SELECT * FROM usuarios WHERE id = ?', req.user.id);
    // 400 e não 401: o painel encerra a sessão quando recebe 401.
    if (!bcrypt.compareSync(String(b?.senha_atual || ''), u.senha_hash)) throw new BadRequestException('A senha atual não confere.');
    const email = String(b?.email || '').toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Informe um e-mail válido.');
    if (this.db.get('SELECT 1 FROM usuarios WHERE email = ? AND id <> ?', email, u.id)) throw new BadRequestException('Esse e-mail já é de outro usuário.');
    const nova = String(b?.nova_senha || '');
    if (nova && nova.length < 8) throw new BadRequestException('A nova senha deve ter ao menos 8 caracteres.');
    const senha_hash = nova ? bcrypt.hashSync(nova, 10) : u.senha_hash;
    this.db.run('UPDATE usuarios SET email = ?, senha_hash = ? WHERE id = ?', email, senha_hash, u.id);
    if (nova) this.db.run('DELETE FROM sessoes WHERE usuario_id = ? AND id <> ?', u.id, req.user.sid);
    return sessao(this.db, { ...u, email, senha_hash }, req, req.user.sid);
  }

  /** Login do profissional (só vê o que é dele): quem administra cria, troca a senha e remove. */
  @Get('profissionais/:id')
  acessoProfissional(@Param('id') id: string) {
    return this.db.get('SELECT email FROM usuarios WHERE profissional_id = ? AND empresa_id = ?', Number(id), this.db.empresaId) || { email: null };
  }

  @Put('profissionais/:id')
  salvarProfissional(@Param('id') id: string, @Body() b: { email?: string; senha?: string }) {
    const p = this.db.get<any>('SELECT id, nome FROM profissionais WHERE id = ?', Number(id));
    if (!p) throw new NotFoundException('Profissional não encontrado.');
    const u = this.db.get<any>('SELECT id, senha_hash FROM usuarios WHERE profissional_id = ? AND empresa_id = ?', p.id, this.db.empresaId);
    const email = String(b?.email || '').toLowerCase().trim().slice(0, 160), senha = String(b?.senha || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Informe um e-mail válido.');
    if ((!u || senha) && senha.length < 8) throw new BadRequestException('A senha deve ter ao menos 8 caracteres.');
    if (this.db.get('SELECT 1 FROM usuarios WHERE email = ? AND id <> ?', email, u?.id ?? 0)) throw new BadRequestException('Esse e-mail já é de outro usuário.');
    if (u) this.db.run('UPDATE usuarios SET nome = ?, email = ?, senha_hash = ? WHERE id = ?', p.nome, email, senha ? bcrypt.hashSync(senha, 10) : u.senha_hash, u.id);
    if (u && senha) this.db.run('DELETE FROM sessoes WHERE usuario_id = ?', u.id);
    if (!u) this.db.run("INSERT INTO usuarios (nome, email, senha_hash, papel, empresa_id, profissional_id) VALUES (?, ?, ?, 'profissional', ?, ?)", p.nome, email, bcrypt.hashSync(senha, 10), this.db.empresaId, p.id);
    return { ok: true };
  }

  @Delete('profissionais/:id')
  removerProfissional(@Param('id') id: string) {
    this.db.run("DELETE FROM usuarios WHERE papel = 'profissional' AND profissional_id = ? AND empresa_id = ?", Number(id), this.db.empresaId);
    return { ok: true };
  }

  @SemPlano()
  @Profissional()
  @Get('me')
  me(@Req() req: any) {
    return req.user;
  }
}
