import {
  BadRequestException, Body, CanActivate, Controller, ExecutionContext, Get, Injectable, Post, Put, Req, SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Db, DB_FILE } from './db';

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
function sessao(u: any) {
  const user = { id: u.id, nome: u.nome, email: u.email, papel: u.papel };
  return { token: jwt.sign({ ...user, v: versao(u.senha_hash) }, secret(), { expiresIn: '12h' }), user };
}

export const Public = () => SetMetadata('public', true);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private db: Db) {}
  canActivate(ctx: ExecutionContext): boolean {
    const pub = this.reflector.getAllAndOverride<boolean>('public', [ctx.getHandler(), ctx.getClass()]);
    if (pub) return true;
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers['authorization'] || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    try {
      const t = jwt.verify(token, secret()) as any;
      const u = this.db.get<any>('SELECT senha_hash FROM usuarios WHERE id = ?', t.id);
      if (!u || t.v !== versao(u.senha_hash)) throw new Error('senha trocada');
      req.user = t;
      return true;
    } catch {
      throw new UnauthorizedException('Sessão expirada. Entre novamente.');
    }
  }
}

const tentativas = new Map<string, { n: number; ate: number }>();

@Controller('auth')
export class AuthController {
  constructor(private db: Db) {}

  @Public()
  @Post('login')
  login(@Body() body: { email?: string; senha?: string }, @Req() req: any) {
    const ip = req.ip || 'x';
    const t = tentativas.get(ip);
    if (t && t.n >= 10 && t.ate > Date.now()) throw new UnauthorizedException('Muitas tentativas. Aguarde alguns minutos.');
    const u = this.db.get<any>('SELECT * FROM usuarios WHERE email = ?', String(body.email || '').toLowerCase().trim());
    if (!u || !bcrypt.compareSync(String(body.senha || ''), u.senha_hash)) {
      const cur = t && t.ate > Date.now() ? t : { n: 0, ate: Date.now() + 10 * 60_000 };
      cur.n++;
      tentativas.set(ip, cur);
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }
    tentativas.delete(ip);
    return sessao(u);
  }

  /** Troca o e-mail e, se informada, a senha de quem está logado. */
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
    return sessao({ ...u, email, senha_hash });
  }

  @Get('me')
  me(@Req() req: any) {
    return req.user;
  }
}
