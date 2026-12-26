// Meu perfil e Segurança: validação, contratos de cada um, sessões, duas etapas e passkey (com um autenticador simulado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
const { codigoTotp, aparelho } = createRequire(import.meta.url)('../dist/verificacao.js');

test('TOTP confere com a RFC 6238', () => {
  const seg = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"
  assert.equal(codigoTotp(seg, 1), '287082');
  assert.equal(codigoTotp(seg, Math.floor(1111111109 / 30)), '081804');
  assert.equal(codigoTotp(seg, Math.floor(20000000000 / 30)), '353130');
  assert.equal(aparelho('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36').navegador, 'Chrome 159 em Windows');
  assert.equal(aparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1').navegador, 'Safari 26 em iOS');
});

test('perfil e segurança', async (t) => {
  const base = 'http://127.0.0.1:3392/api', dir = mkdtempSync(path.join(tmpdir(), 'navalha-')), arq = path.join(dir, 't.db');
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3392', DB_FILE: arq }, stdio: 'ignore' });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 300)); } }
  const req = async (method, url, body, token) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const sql = (q, ...a) => { const d = new DatabaseSync(arq); try { return d.prepare(q).all(...a); } finally { d.close(); } };
  const login = (senha = 'admin123', email = 'admin@barbearia.test') => req('POST', '/auth/login', { email, senha });
  const tk = (await login()).body.token, outro = (await login('dono123', 'dono@barbearia.test')).body.token;

  // Perfil
  const atual = (await req('GET', '/usuario/perfil', null, tk)).body;
  assert.ok(!('senha_hash' in atual) && !('totp' in atual));
  const bom = { nome: 'Pessoa Exemplo', nome_app: 'Exemplo', email: atual.email, grupo_id: atual.grupos[0].id, telefone: '(11) 90000-0000', chave_pix: 'pix@exemplo.test', cep: '01001-000', logradouro: 'Rua Exemplo',
    bairro: 'Centro', cidade: 'São Paulo', uf: 'SP', numero: '1', cpf: '529.982.247-25', cnpj: '11.222.333/0001-81', notificacoes: true, contatos: [{ nome: 'Contato', telefone: '(11) 90000-0001', parentesco: 'Mãe' }] };
  const salvar = (m = {}) => req('PUT', '/usuario/perfil', { ...bom, ...m }, tk);
  for (const m of [{ nome: '' }, { chave_pix: '' }, { cpf: '111.111.111-11' }, { cnpj: '11.222.333/0001-80' }, { uf: 'XX' }, { grupo_id: 999 }, { foto: 'data:text/html;base64,AAAA' }, { email: 'novo@barbearia.test' },
    { email: 'novo@barbearia.test', senha_atual: 'errada' }, { email: 'dono@barbearia.test', senha_atual: 'admin123' }, { contatos: [{ nome: 'X', telefone: '1', parentesco: 'Pai' }] }]) assert.equal((await salvar(m)).status, 400, JSON.stringify(m));
  const ok = await salvar({ papel: 'x', criador: 1 });
  assert.equal(ok.status, 200);
  assert.deepEqual([ok.body.user.nome, ok.body.user.notificacoes, ok.body.user.papel], ['Pessoa Exemplo', true, 'admin']);
  assert.equal((await req('GET', '/usuario/perfil', null, tk)).body.contatos[0].parentesco, 'Mãe');
  assert.equal((await salvar({ email: 'novo@barbearia.test', senha_atual: 'admin123' })).status, 200);
  assert.equal((await salvar({ email: 'admin@barbearia.test', senha_atual: 'admin123' })).status, 200);

  // Contratos: só do dono
  const pdf = `data:application/pdf;base64,${Buffer.from('%PDF-1.4').toString('base64')}`;
  assert.equal((await req('POST', '/usuario/contratos', { nome: 'C', vencimento: '2027-01-01', arquivo: 'data:text/html;base64,AAAA' }, tk)).status, 400);
  const [c] = (await req('POST', '/usuario/contratos', { nome: 'Contrato', vencimento: '2027-01-01', arquivo: pdf, arquivo_nome: 'c.pdf' }, tk)).body;
  assert.equal((await req('GET', `/usuario/contratos/${c.id}`, null, tk)).body.arquivo, pdf);
  assert.equal((await req('GET', `/usuario/contratos/${c.id}`, null, outro)).status, 404);
  await req('DELETE', `/usuario/contratos/${c.id}`, null, outro);
  assert.equal((await req('GET', '/usuario/perfil', null, tk)).body.contratos.length, 1);

  // Sessões
  const tk2 = (await login()).body.token, sess = (await req('GET', '/usuario/seguranca', null, tk)).body.sessoes;
  assert.equal(sess.length, 2);
  assert.ok(sess[0].atual && !sess[1].atual);
  await req('DELETE', `/usuario/sessoes/${sess[1].id}`, null, outro); // de outra pessoa: não encerra
  assert.equal((await req('GET', '/auth/me', null, tk2)).status, 200);
  await req('DELETE', '/usuario/sessoes/outras', null, tk);
  assert.deepEqual([(await req('GET', '/auth/me', null, tk2)).status, (await req('GET', '/auth/me', null, tk)).status, (await req('GET', '/auth/me', null, outro)).status], [401, 200, 200]);
  const tk3 = (await login()).body.token;
  await req('DELETE', '/usuario/sessoes/atual', null, tk3);
  assert.equal((await req('GET', '/auth/me', null, tk3)).status, 401);

  // Duas etapas
  const passo = () => Math.floor(Date.now() / 30_000);
  assert.equal((await req('POST', '/usuario/passkeys/desafio', { senha: 'admin123' }, tk)).status, 400);
  assert.equal((await req('POST', '/usuario/2fa', { senha: 'errada' }, tk)).status, 400);
  const { segredo } = (await req('POST', '/usuario/2fa', { senha: 'admin123' }, tk)).body;
  assert.ok((await login()).body.token, 'só vale depois de confirmar');
  assert.equal((await req('PUT', '/usuario/2fa', { codigo: '000000' }, tk)).status, 400);
  const usado = codigoTotp(segredo, passo()), { codigos } = (await req('PUT', '/usuario/2fa', { codigo: usado }, tk)).body;
  assert.equal(codigos.length, 8);
  const meio = (await login()).body;
  assert.ok(!meio.token && meio.desafio && !meio.passkey);
  assert.equal((await req('GET', '/auth/me', null, meio.desafio)).status, 401, 'o token da etapa não abre o painel');
  const codigo = (c, desafio = meio.desafio) => req('POST', '/auth/login/codigo', { desafio, codigo: c });
  assert.equal((await codigo(usado)).status, 400, 'código repetido');
  assert.equal((await codigo(usado, tk)).status, 401, 'token comum não serve de desafio');
  assert.ok((await codigo(codigos[0])).body.token);
  assert.equal((await codigo(codigos[0])).status, 400, 'recuperação vale uma vez');
  sql('UPDATE usuarios SET totp_passo = 0');
  assert.ok((await codigo(codigoTotp(segredo, passo()))).body.token);

  // Passkey: autenticador simulado
  const sha = (b) => crypto.createHash('sha256').update(b).digest(), par = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), id = crypto.randomBytes(16);
  const cliente = (type, challenge, origin = 'http://localhost:3392') => Buffer.from(JSON.stringify({ type, challenge, origin }));
  const cab = (n, site = 'localhost') => { const b = Buffer.alloc(5); b[0] = 5; b.writeUInt32BE(n, 1); return Buffer.concat([sha(site), b]); };
  const tam = Buffer.from([0, id.length]), criar = async (origem, tipo = 'webauthn.create') => {
    const { desafio } = (await req('POST', '/usuario/passkeys/desafio', { senha: 'admin123' }, tk)).body;
    return req('POST', '/usuario/passkeys', { nome: 'Teste', resposta: { id: id.toString('base64url'), clientDataJSON: cliente(tipo, desafio, origem).toString('base64url'),
      authenticatorData: Buffer.concat([cab(0), Buffer.alloc(16), tam, id]).toString('base64url'), publicKey: par.publicKey.export({ format: 'der', type: 'spki' }).toString('base64url') } }, tk);
  };
  assert.equal((await criar('https://golpe.test')).status, 400);
  assert.equal((await criar(undefined, 'webauthn.get')).status, 400);
  assert.equal((await criar()).status, 201);
  const m2 = (await login()).body;
  assert.equal(m2.passkey, true);
  const entrar = async (n, { chave = par.privateKey, origem, reusar } = {}) => {
    const desafio = reusar || (await req('POST', '/auth/login/passkey/desafio', { desafio: m2.desafio })).body.desafio, cd = cliente('webauthn.get', desafio, origem), ad = cab(n);
    return { desafio, ...(await req('POST', '/auth/login/passkey', { desafio: m2.desafio, resposta: { id: id.toString('base64url'), clientDataJSON: cd.toString('base64url'), authenticatorData: ad.toString('base64url'),
      signature: crypto.sign('sha256', Buffer.concat([ad, sha(cd)]), chave).toString('base64url') } })) };
  };
  assert.equal((await entrar(1, { chave: crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey })).status, 400);
  assert.equal((await entrar(1, { origem: 'https://golpe.test' })).status, 400);
  const certa = await entrar(1);
  assert.ok(certa.body.token);
  assert.equal((await entrar(2, { reusar: certa.desafio })).status, 400, 'desafio repetido');
  assert.equal((await entrar(1)).status, 400, 'contador parado');

  // Muitos erros travam; desativar pede senha e código e apaga a passkey
  for (let i = 0; i < 10; i++) await codigo('000000', m2.desafio);
  assert.equal((await codigo(codigos[1], m2.desafio)).status, 401);
  assert.equal((await req('POST', '/usuario/2fa/desativar', { senha: 'admin123', codigo: '000000' }, tk)).status, 400);
  assert.equal((await req('POST', '/usuario/2fa/desativar', { senha: 'admin123', codigo: codigos[1] }, tk)).status, 201);
  assert.equal(sql('SELECT COUNT(*) n FROM usuario_passkeys')[0].n, 0);
  assert.ok((await login()).body.token);

  // Trocar a senha derruba as outras sessões e mantém a atual
  const antes = (await login()).body.token, novo = (await req('PUT', '/auth/acesso', { senha_atual: 'admin123', email: 'admin@barbearia.test', nova_senha: 'uma-senha-nova' }, tk)).body.token;
  assert.deepEqual([(await req('GET', '/auth/me', null, antes)).status, (await req('GET', '/usuario/seguranca', null, novo)).body.sessoes.length], [401, 1]);

  // Barbearia com banco próprio usa as mesmas telas; o profissional só a Segurança
  const cad = (await req('POST', '/auth/cadastro', { nome: 'Dono Dois', barbearia: 'Barbearia Dois', telefone: '11900000002', email: 'dois@barbearia.test', senha: 'senha-dois-1' })).body.token;
  const g = (await req('GET', '/usuario/perfil', null, cad)).body;
  assert.equal(g.tipo, 'DONO');
  assert.equal((await req('PUT', '/usuario/perfil', { ...bom, email: 'dois@barbearia.test', grupo_id: g.grupos[0].id }, cad)).status, 200);
  assert.equal((await req('GET', '/usuario/seguranca', null, cad)).body.sessoes.length, 1);
  await req('PUT', '/auth/profissionais/1', { email: 'prof@barbearia.test', senha: 'senha-prof-1' }, novo);
  const prof = (await login('senha-prof-1', 'prof@barbearia.test')).body.token;
  assert.deepEqual([(await req('GET', '/usuario/seguranca', null, prof)).status, (await req('GET', '/usuario/perfil', null, prof)).status], [200, 403]);
  await req('DELETE', '/auth/profissionais/1', null, novo);
  assert.equal(sql("SELECT COUNT(*) n FROM sessoes WHERE usuario_id NOT IN (SELECT id FROM usuarios)")[0].n, 0);
});
