import {
  Body, CanActivate, Controller, ExecutionContext, Get, Injectable, Post, Req, SetMetadata, UnauthorizedException,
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

export const Public = () => SetMetadata('public', true);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const pub = this.reflector.getAllAndOverride<boolean>('public', [ctx.getHandler(), ctx.getClass()]);
    if (pub) return true;
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers['authorization'] || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    try {
      req.user = jwt.verify(token, secret());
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
    const user = { id: u.id, nome: u.nome, email: u.email, papel: u.papel };
    const token = jwt.sign(user, secret(), { expiresIn: '12h' });
    return { token, user };
  }

  @Get('me')
  me(@Req() req: any) {
    return req.user;
  }
}
