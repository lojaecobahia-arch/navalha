// Cadastro pelo site, dados separados por barbearia, teste de 48h e compra por Pix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('cadastro, isolamento, teste de 48h e compra', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'navalha-')), arq = path.join(dir, 't.db'), base = 'http://127.0.0.1:3398/api';
  mkdirSync(path.join(dir, 'barbearias')); writeFileSync(path.join(dir, 'barbearias', '5.db'), 'sobra de outro banco');
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3398', DB_FILE: arq }, stdio: ['ignore', 'ignore', 'pipe'] });
  let erros = ''; p.stderr.on('data', (d) => { erros += d; });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  const req = async (method, url, body, token, h = {}) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...h }, body: body && JSON.stringify(body) });
    const txt = await r.text();
    let b = txt; try { b = JSON.parse(txt); } catch { /* texto */ }
    return { status: r.status, body: b };
  };
  for (let i = 0; ; i++) {
    try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 500)); }
  }
  const cad = (n, extra = {}) => req('POST', '/auth/cadastro', { nome: 'Pessoa Teste', barbearia: `Barbearia ${n}`, telefone: `(71) 98888-000${n}`, email: `dona${n}@teste.test`, senha: 'senha-de-teste', ...extra });

  // Validações do cadastro
  for (const ruim of [{ nome: '' }, { barbearia: '' }, { telefone: '123' }, { email: 'x' }, { senha: 'curta' }, { email: 'admin@barbearia.test' }]) assert.equal((await cad(9, ruim)).status, 400);
  const a = await cad(1), b = await cad(2);
  assert.equal(a.status, 201); assert.equal(b.status, 201);
  assert.equal((await cad(3, { email: 'dona1@teste.test' })).status, 400);
  assert.equal((await cad(3, { telefone: '+55 71 98888-0001' })).status, 400);
  assert.ok(readdirSync(path.join(dir, 'barbearias')).some((f) => f.startsWith('5.db.antigo-')));
  const A = a.body.token, B = b.body.token;
  const C = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;

  // Começa vazio e um não vê o outro, nem ao mesmo tempo
  const nomes = async (tk) => (await req('GET', '/cadastros/clientes', null, tk)).body.map((c) => c.nome);
  const deC = (await nomes(C)).length;
  assert.ok(deC > 10);
  assert.deepEqual(await nomes(A), []);
  await Promise.all(Array.from({ length: 30 }, (_, i) => req('POST', '/cadastros/clientes', { nome: `${i % 2 ? 'A' : 'B'}${i}` }, i % 2 ? A : B)));
  const [na, nb, nc] = await Promise.all([nomes(A), nomes(B), nomes(C)]);
  assert.equal(na.length, 15); assert.ok(na.every((n) => n.startsWith('A')));
  assert.equal(nb.length, 15); assert.ok(nb.every((n) => n.startsWith('B')));
  assert.equal(nc.length, deC);

  // Nenhuma tela quebra com o banco vazio
  const src = path.join(import.meta.dirname, '../src'), rotas = [];
  for (const f of readdirSync(src).filter((x) => x.endsWith('.controller.ts'))) {
    let pre = '';
    for (const l of readFileSync(path.join(src, f), 'utf8').split('\n')) {
      const c = /@Controller\('([^']*)'\)/.exec(l); if (c) pre = c[1];
      const g = /@Get\((?:'([^']*)')?\)/.exec(l); if (g) rotas.push(`/${pre}${g[1] ? `/${g[1]}` : ''}`);
    }
  }
  assert.ok(rotas.length > 80);
  const quebradas = [];
  for (const r of rotas) {
    const s = (await req('GET', r.replace(/:\w+/g, '1'), null, A)).status;
    if (s >= 500) quebradas.push(`${s} ${r}`);
  }
  assert.deepEqual(quebradas, [], erros.slice(-3000));

  // Só o criador entra na plataforma e na gestão dos cursos; add-ons ficam fora do teste
  assert.equal((await req('GET', '/plataforma/empresas', null, A)).status, 403);
  assert.equal((await req('PUT', '/plataforma/pix', { chave: '' }, A)).status, 403);
  assert.deepEqual((await req('GET', '/academia/admin/trilhas', null, A)).body, []);
  const minha = async (tk) => (await req('GET', '/plataforma/minha', null, tk)).body;
  let m = await minha(A);
  assert.equal(m.empresa.situacao.motivo, 'teste');
  assert.ok(Math.abs(Date.parse(m.empresa.teste_ate) - Date.now() - 48 * 3600e3) < 60e3);
  assert.ok(m.modulos.filter((x) => !x.em_breve).every((x) => x.ativo)); assert.ok(m.addons.every((x) => !x.ativo));
  assert.deepEqual(m.faturas, []);

  // Totem: a chave leva à barbearia certa; número trocado ou inexistente não abre nada
  await req('PUT', `/plataforma/empresas/${m.empresa.id}/modulos`, { chave: 'addon:totem', ativo: true }, C);
  const chave = (await req('GET', '/totem/config', null, A)).body.config.chave;
  assert.ok(chave?.startsWith(`${m.empresa.id}-`));
  assert.equal((await req('GET', '/totem/p/inicio', null, null, { 'x-totem': chave })).body.empresa.nome, 'Barbearia 1');
  assert.equal((await req('GET', '/totem/p/inicio', null, null, { 'x-totem': chave.replace(/^\d+/, String(m.empresa.id + 1)) })).status, 403);
  assert.equal((await req('GET', '/totem/p/inicio', null, null, { 'x-totem': '999-abc' })).status, 404);

  // Fim das 48h: só planos; os dados ficam guardados
  const db = new DatabaseSync(arq); db.exec('PRAGMA busy_timeout = 5000');
  db.prepare("UPDATE plataforma_empresas SET teste_ate = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(m.empresa.id);
  assert.equal((await req('GET', '/cadastros/clientes', null, A)).status, 402);
  assert.equal((await req('POST', '/cadastros/clientes', { nome: 'x' }, A)).status, 402);
  assert.equal((await req('GET', '/cadastros/clientes', null, B)).status, 200);
  assert.equal((await minha(A)).empresa.situacao.motivo, 'teste_vencido');

  // Compra: Pix com valor, aviso, e só o criador libera
  assert.equal((await req('PUT', '/plataforma/pix', { chave: '11999', nome: 'N', cidade: 'S' }, C)).status, 400);
  assert.equal((await req('PUT', '/plataforma/pix', { chave: 'pix@teste.test', nome: 'Navalha', cidade: 'Salvador' }, C)).status, 200);
  assert.equal((await req('POST', '/plataforma/minha/paguei', {}, A)).status, 400);
  await req('POST', '/plataforma/minha/solicitacoes', { tipo: 'plano', plano: 'full', ciclo: 'anual' }, A);
  assert.equal((await req('POST', '/plataforma/minha/solicitacoes', { tipo: 'plano', plano: 'start', ciclo: 'mensal' }, A)).status, 201);
  m = await minha(A);
  assert.equal(m.solicitacoes.length, 1);
  assert.match(m.solicitacoes[0].copia_e_cola, /pix@teste\.test.*5406300\.00/);
  assert.equal((await req('POST', '/plataforma/minha/paguei', {}, A)).status, 201);
  assert.equal((await req('POST', '/plataforma/minha/solicitacoes', { tipo: 'plano', plano: 'full', ciclo: 'mensal' }, A)).status, 400);
  assert.equal((await req('GET', '/cadastros/clientes', null, A)).status, 402);
  const sid = m.solicitacoes[0].id;
  assert.equal((await req('PUT', `/plataforma/solicitacoes/${sid}`, { aprovar: true }, A)).status, 402);
  assert.equal((await req('PUT', `/plataforma/solicitacoes/${sid}`, { aprovar: true }, B)).status, 403);
  assert.equal((await req('PUT', `/plataforma/solicitacoes/${sid}`, { aprovar: true }, C)).status, 200);
  assert.equal((await nomes(A)).length, 15);
  m = await minha(A);
  assert.equal(m.empresa.plano, 'start'); assert.equal(m.empresa.status, 'ativa');
  const dias = (Date.parse(m.empresa.pago_ate) - Date.now()) / 864e5; assert.ok(dias > 26 && dias < 32);
  assert.equal(m.faturas[0].status, 'paga'); assert.equal(m.faturas[0].valor, 300);

  // Plano pago que venceu (além da tolerância) também pausa; mais teste vale só para quem não tem plano
  db.prepare("UPDATE plataforma_empresas SET pago_ate = '2020-01-01' WHERE id = ?").run(m.empresa.id);
  assert.equal((await req('GET', '/cadastros/clientes', null, A)).status, 402);
  const idB = (await minha(B)).empresa.id;
  db.prepare("UPDATE plataforma_empresas SET teste_ate = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(idB);
  assert.equal((await req('POST', `/plataforma/empresas/${idB}/mais-teste`, { horas: 48 }, C)).status, 201);
  assert.equal((await nomes(B)).length, 15);

  // Excluir apaga o login e o arquivo da barbearia
  assert.equal((await req('DELETE', `/plataforma/empresas/${idB}`, null, C)).status, 200);
  assert.equal((await req('GET', '/auth/me', null, B)).status, 401);
  assert.ok(!readdirSync(path.join(dir, 'barbearias')).some((f) => f.startsWith(`${idB}.db`)));
  db.close();
});
