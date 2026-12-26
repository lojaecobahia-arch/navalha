import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { Profissional, SemPlano, conferirCodigo, publico } from './auth';
import { UFS, cpfValido } from './clientes.controller';
import { Db } from './db';
import { agoraLocal, isYmd, ymd } from './util';
import { conferirCadastro, conferirTotp, novoDesafio, novoSegredo } from './verificacao';

const PARENTESCOS = ['Cônjuge', 'Pai', 'Mãe', 'Irmão', 'Outros'];
const OBRIGATORIOS: [string, string][] = [['nome_app', 'o nome no APP'], ['telefone', 'o telefone'], ['chave_pix', 'a chave Pix'], ['cep', 'o CEP'], ['logradouro', 'o logradouro'],
  ['bairro', 'o bairro'], ['cidade', 'a cidade'], ['uf', 'a UF'], ['numero', 'o número']];
const CAMPOS = [...OBRIGATORIOS.map((c) => c[0]), 'cpf', 'cnpj', 'data_nascimento', 'complemento'];
const digitos = (v: any) => String(v ?? '').replace(/\D/g, '');
const texto = (v: any) => String(v ?? '').trim().slice(0, 200);
const MB = 1024 * 1024;

function cnpjValido(c: string) {
  const d = digitos(c);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  return [12, 13].every((n) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (((n - 1 - i) % 8) + 2);
    return (s % 11 < 2 ? 0 : 11 - (s % 11)) === Number(d[n]);
  });
}

/** Meu perfil e Segurança: sempre de quem está logado. */
@Controller('usuario')
export class UsuarioController {
  constructor(private db: Db) {}
  private eu(req: any) { return this.db.get<any>('SELECT * FROM usuarios WHERE id = ?', req.user.id); }
  private conferirSenha(u: any, senha: any) {
    if (!bcrypt.compareSync(String(senha || ''), u.senha_hash)) throw new BadRequestException('A senha atual não confere.');
  }

  // ───────── Meu perfil ─────────
  @Get('perfil')
  perfil(@Req() req: any) {
    const u = this.eu(req), p = JSON.parse(u.perfil || '{}');
    return { ...Object.fromEntries(CAMPOS.map((c) => [c, p[c] || ''])), nome: u.nome, email: u.email, foto: u.foto || '', notificacoes: !!p.notificacoes, contatos: p.contatos || [],
      tipo: u.papel === 'dono' ? 'DONO' : 'ADMIN', grupo_id: u.grupo_id, grupos: this.db.all('SELECT id, nome FROM grupos_acesso ORDER BY id'),
      filial: this.db.all<any>('SELECT nome FROM filiais ORDER BY id').map((f) => f.nome).join(', '), ufs: UFS, parentescos: PARENTESCOS, contratos: this.contratos(u.id) };
  }

  @Put('perfil')
  salvar(@Req() req: any, @Body() b: any) {
    const u = this.eu(req), p: Record<string, any> = Object.fromEntries(CAMPOS.map((c) => [c, texto(b?.[c])]));
    const nome = texto(b?.nome), email = texto(b?.email).toLowerCase(), foto = String(b?.foto || '');
    if (!nome) throw new BadRequestException('Informe o nome completo.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Informe um e-mail válido.');
    for (const [c, rotulo] of OBRIGATORIOS) if (!p[c]) throw new BadRequestException(`Informe ${rotulo}.`);
    if (!/^\d{10,11}$/.test(digitos(p.telefone))) throw new BadRequestException('Informe um telefone com DDD.');
    if (p.cpf && !cpfValido(p.cpf)) throw new BadRequestException('CPF inválido.');
    if (p.cnpj && !cnpjValido(p.cnpj)) throw new BadRequestException('CNPJ inválido.');
    if (p.data_nascimento && (!isYmd(p.data_nascimento) || p.data_nascimento >= ymd(new Date()) || p.data_nascimento < '1900-01-01')) throw new BadRequestException('Informe uma data de nascimento válida.');
    if (digitos(p.cep).length !== 8) throw new BadRequestException('CEP inválido.');
    if (!UFS.includes(p.uf)) throw new BadRequestException('UF inválida.');
    if (foto && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) || foto.length > MB / 2)) throw new BadRequestException('A foto deve ser uma imagem PNG, JPG ou WEBP pequena.');
    const grupo = this.db.get<any>('SELECT id FROM grupos_acesso WHERE id = ?', Number(b?.grupo_id));
    if (!grupo) throw new BadRequestException('Escolha o grupo.');
    p.notificacoes = !!b?.notificacoes;
    p.contatos = (Array.isArray(b?.contatos) ? b.contatos : []).slice(0, 10).map((c: any) => ({ nome: texto(c?.nome), telefone: texto(c?.telefone), parentesco: texto(c?.parentesco) }));
    if (p.contatos.some((c: any) => !c.nome || !/^\d{10,11}$/.test(digitos(c.telefone)) || !PARENTESCOS.includes(c.parentesco)))
      throw new BadRequestException('Confira nome, telefone com DDD e grau de parentesco dos contatos de emergência.');
    if (email !== u.email) {
      this.conferirSenha(u, b?.senha_atual); // o e-mail é o login
      if (this.db.get('SELECT 1 FROM usuarios WHERE email = ? AND id <> ?', email, u.id)) throw new BadRequestException('Esse e-mail já é de outro usuário.');
    }
    this.db.run('UPDATE usuarios SET nome = ?, email = ?, foto = ?, grupo_id = ?, perfil = ? WHERE id = ?', nome, email, foto || null, grupo.id, JSON.stringify(p), u.id);
    return { user: publico(this.eu(req)) };
  }

  private contratos(uid: number) { return this.db.all('SELECT id, nome, vencimento, arquivo_nome FROM usuario_contratos WHERE usuario_id = ? ORDER BY vencimento DESC, id DESC', uid); }

  @Post('contratos')
  novoContrato(@Req() req: any, @Body() b: any) {
    const nome = texto(b?.nome), arquivo = String(b?.arquivo || '');
    if (!nome) throw new BadRequestException('Informe o nome do contrato.');
    if (!isYmd(b?.vencimento)) throw new BadRequestException('Informe a data de vencimento.');
    if (arquivo && !/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/.test(arquivo)) throw new BadRequestException('O anexo deve ser PDF, PNG, JPG ou WEBP.');
    if (arquivo.length * 0.75 > 5 * MB) throw new BadRequestException('O anexo deve ter até 5 MB.');
    this.db.run('INSERT INTO usuario_contratos (usuario_id, nome, vencimento, arquivo, arquivo_nome, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
      req.user.id, nome, b.vencimento, arquivo || null, arquivo ? texto(b?.arquivo_nome) || 'anexo' : null, agoraLocal());
    return this.contratos(req.user.id);
  }
  @Get('contratos/:id')
  anexo(@Req() req: any, @Param('id') id: string) {
    const c = this.db.get<any>('SELECT arquivo, arquivo_nome FROM usuario_contratos WHERE id = ? AND usuario_id = ? AND arquivo IS NOT NULL', Number(id), req.user.id);
    if (!c) throw new NotFoundException('Anexo não encontrado.');
    return c;
  }
  @Delete('contratos/:id')
  excluirContrato(@Req() req: any, @Param('id') id: string) {
    this.db.run('DELETE FROM usuario_contratos WHERE id = ? AND usuario_id = ?', Number(id), req.user.id);
    return this.contratos(req.user.id);
  }

  // ───────── Segurança ─────────
  @Profissional()
  @Get('seguranca')
  seguranca(@Req() req: any) {
    const u = this.eu(req);
    return { dois_fatores: !!u.totp, recuperacao: JSON.parse(u.recuperacao || '[]').length,
      passkeys: this.db.all('SELECT id, nome, criado_em FROM usuario_passkeys WHERE usuario_id = ? ORDER BY criado_em', u.id),
      sessoes: this.db.all<any>('SELECT id, so, navegador, ip, visto_em FROM sessoes WHERE usuario_id = ? AND expira > ? ORDER BY visto_em DESC', u.id, new Date().toISOString())
        .map((s) => ({ ...s, atual: s.id === req.user.sid })).sort((a, b) => Number(b.atual) - Number(a.atual)) };
  }

  /** id de uma sessão, 'outras' ou 'atual' (sair da conta). */
  @SemPlano()
  @Profissional()
  @Delete('sessoes/:id')
  encerrar(@Req() req: any, @Param('id') id: string) {
    if (id === 'outras') this.db.run('DELETE FROM sessoes WHERE usuario_id = ? AND id <> ?', req.user.id, req.user.sid);
    else this.db.run('DELETE FROM sessoes WHERE usuario_id = ? AND id = ?', req.user.id, id === 'atual' ? req.user.sid : id);
    return this.seguranca(req);
  }

  /** Passo 1: gera o segredo, que só passa a valer depois do primeiro código certo. */
  @Profissional()
  @Post('2fa')
  iniciar2fa(@Req() req: any, @Body() b: any) {
    const u = this.eu(req);
    if (u.totp) throw new BadRequestException('A verificação em duas etapas já está ativa.');
    this.conferirSenha(u, b?.senha);
    const segredo = novoSegredo();
    this.db.run('UPDATE usuarios SET totp_pendente = ? WHERE id = ?', segredo, u.id);
    return { segredo, uri: `otpauth://totp/Navalha:${encodeURIComponent(u.email)}?secret=${segredo}&issuer=Navalha` };
  }
  @Profissional()
  @Put('2fa')
  ativar2fa(@Req() req: any, @Body() b: any) {
    const u = this.eu(req), passo = u.totp_pendente && conferirTotp(u.totp_pendente, digitos(b?.codigo));
    if (!passo) throw new BadRequestException('Código inválido. Confira o aplicativo e o horário do celular.');
    const codigos = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex'));
    this.db.run('UPDATE usuarios SET totp = totp_pendente, totp_pendente = NULL, totp_passo = ?, recuperacao = ? WHERE id = ?', passo,
      JSON.stringify(codigos.map((c) => crypto.createHash('sha256').update(c).digest('hex'))), u.id);
    return { codigos };
  }
  @Profissional()
  @Post('2fa/desativar')
  desativar2fa(@Req() req: any, @Body() b: any) {
    const u = this.eu(req);
    this.conferirSenha(u, b?.senha);
    if (u.totp && !conferirCodigo(this.db, u, b?.codigo)) throw new BadRequestException('Código inválido.');
    this.db.tx(() => {
      this.db.run('UPDATE usuarios SET totp = NULL, totp_pendente = NULL, totp_passo = 0, recuperacao = NULL WHERE id = ?', u.id);
      this.db.run('DELETE FROM usuario_passkeys WHERE usuario_id = ?', u.id);
    });
    return { ok: true };
  }

  @Profissional()
  @Post('passkeys/desafio')
  desafioPasskey(@Req() req: any, @Body() b: any) {
    const u = this.eu(req);
    if (!u.totp) throw new BadRequestException('Ative a verificação em duas etapas para usar passkey.');
    this.conferirSenha(u, b?.senha);
    return { desafio: novoDesafio(`nova:${u.id}`), usuario: { id: Buffer.from(String(u.id)).toString('base64url'), email: u.email, nome: u.nome },
      existentes: this.db.all<any>('SELECT id FROM usuario_passkeys WHERE usuario_id = ?', u.id).map((p) => p.id) };
  }
  @Profissional()
  @Post('passkeys')
  novaPasskey(@Req() req: any, @Body() b: any) {
    let p: ReturnType<typeof conferirCadastro>;
    try { p = conferirCadastro(`nova:${req.user.id}`, b?.resposta); } catch { throw new BadRequestException('Não foi possível confirmar a passkey. Tente de novo.'); }
    this.db.run('INSERT INTO usuario_passkeys (id, usuario_id, nome, publica, site, contador, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      p.id, req.user.id, texto(b?.nome) || 'Passkey', p.publica, p.site, p.contador, agoraLocal());
    return { ok: true };
  }
  @Profissional()
  @Delete('passkeys/:id')
  excluirPasskey(@Req() req: any, @Param('id') id: string) {
    this.db.run('DELETE FROM usuario_passkeys WHERE id = ? AND usuario_id = ?', id, req.user.id);
    return { ok: true };
  }
}
