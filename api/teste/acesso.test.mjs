// Sobe a API com um banco temporário e confere a troca de login e senha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('troca de login e senha', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'navalha-'));
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3399', DB_FILE: path.join(dir, 't.db') }, stdio: 'ignore' });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  const req = async (method, url, body, token) => {
    const r = await fetch(`http://127.0.0.1:3399/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  for (let i = 0; ; i++) {
    try { await fetch('http://127.0.0.1:3399/api/auth/me'); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 500)); }
  }
  const antigo = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;
  const troca = (b, tk = antigo) => req('PUT', '/auth/acesso', { senha_atual: 'admin123', email: 'novo@barbearia.test', ...b }, tk);
  assert.equal((await req('PUT', '/auth/acesso', {})).status, 401);
  assert.equal((await troca({ senha_atual: 'errada' })).status, 400);
  assert.equal((await troca({ nova_senha: 'curta' })).status, 400);
  assert.equal((await troca({ email: 'dono@barbearia.test' })).status, 400);
  assert.equal((await troca({ email: 'invalido' })).status, 400);
  const so = await troca({});
  assert.equal(so.status, 200);
  assert.equal((await req('GET', '/auth/me', null, antigo)).status, 200);
  const novo = await troca({ nova_senha: 'uma-senha-nova' });
  assert.equal(novo.status, 200);
  assert.equal((await req('GET', '/auth/me', null, antigo)).status, 401);
  assert.equal((await req('GET', '/plataforma/empresas', null, novo.body.token)).status, 200);
  assert.equal((await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).status, 401);
  assert.equal((await req('POST', '/auth/login', { email: 'novo@barbearia.test', senha: 'uma-senha-nova' })).status, 201);
});
