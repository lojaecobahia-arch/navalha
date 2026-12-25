// Cursos próprios de cada barbearia: quem está no teste sobe, só ela vê, e ninguém mexe no que é dos outros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('cursos por barbearia', async (t) => {
  const base = 'http://127.0.0.1:3394/api', dir = mkdtempSync(path.join(tmpdir(), 'navalha-')), pasta = path.join(dir, 'academia');
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3394', DB_FILE: path.join(dir, 't.db'), ACADEMIA_RESERVA_GB: '0', ACADEMIA_TESTE_GB: '0.00001' }, stdio: 'ignore' });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 500)); } }
  const req = async (method, url, body, tk) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(tk && { Authorization: `Bearer ${tk}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const enviar = async (tk, bytes, nome = 'aula.mp4') => {
    const r = await fetch(`${base}/academia/admin/arquivos?nome=${nome}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${tk}` }, body: Buffer.alloc(bytes, 1) });
    return { status: r.status, body: await r.json() };
  };
  const nova = async (n) => (await req('POST', '/auth/cadastro', { nome: 'Pessoa Teste', barbearia: `Curso ${n}`, telefone: `7197777000${n}`, email: `curso${n}@teste.test`, senha: 'senha-de-teste' })).body.token;
  const A = await nova(1), B = await nova(2), C = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;

  // A, no teste grátis, cria, envia o vídeo e publica
  const v = await enviar(A, 5000);
  assert.equal(v.status, 201); assert.match(v.body.url, /arquivos\/\d+_/);
  const id = (await req('POST', '/academia/admin/trilhas', { titulo: 'Curso da A', categoria: 'Da casa', autor: 'Dona A' }, A)).body.id;
  const aula = (await req('POST', `/academia/admin/trilhas/${id}/aulas`, { titulo: 'Aula 1', duracao_seg: 60, video_url: v.body.url }, A)).body.id;
  assert.equal((await req('GET', `/academia/trilhas/${id}`, null, A)).status, 200); // rascunho dela
  assert.equal((await req('PUT', `/academia/admin/trilhas/${id}/publicar`, { publicada: true }, A)).status, 200);
  assert.equal((await fetch(base + v.body.url.slice(4))).status, 200);

  // Só ela vê, junto com os cursos do criador
  const titulos = async (tk) => (await req('GET', '/academia/inicio', null, tk)).body.trilhas.map((x) => x.titulo);
  const [ta, tb, tc] = await Promise.all([titulos(A), titulos(B), titulos(C)]);
  assert.equal(ta[0], 'Curso da A'); assert.ok(ta.includes('Vendas no balcão'));
  for (const x of [tb, tc]) { assert.ok(!x.includes('Curso da A')); assert.ok(x.includes('Vendas no balcão')); }
  for (const tk of [B, C]) {
    for (const u of [`/academia/trilhas/${id}`, `/academia/aulas/${aula}`, `/academia/admin/trilhas/${id}`]) assert.equal((await req('GET', u, null, tk)).status, 404, u);
    assert.equal((await req('GET', '/academia/busca?q=Aula 1', null, tk)).body.aulas.filter((x) => x.id === aula).length, 0);
    assert.ok(!JSON.stringify((await req('GET', '/academia/curadoria', null, tk)).body).includes('Curso da A'));
    assert.ok(!(await req('GET', '/academia/admin/trilhas', null, tk)).body.some((x) => x.id === id));
  }

  // Ninguém altera curso de outra barbearia, nem o dono altera os do criador
  const doCriador = (await req('GET', '/academia/admin/trilhas', null, C)).body[0].id;
  const aulaCriador = (await req('GET', `/academia/admin/trilhas/${doCriador}`, null, C)).body.aulas[0].id;
  const dados = { titulo: 'Invadido', categoria: 'x', autor: 'x', duracao_seg: 10 };
  for (const [tk, tr, au] of [[B, id, aula], [C, id, aula], [A, doCriador, aulaCriador]])
    for (const [m, u, b] of [['PUT', `/academia/admin/trilhas/${tr}`, dados], ['PUT', `/academia/admin/trilhas/${tr}/publicar`, { publicada: false }], ['PUT', `/academia/admin/trilhas/${tr}/mover`, { direcao: 1 }],
      ['POST', `/academia/admin/trilhas/${tr}/aulas`, dados], ['PUT', `/academia/admin/aulas/${au}`, dados], ['PUT', `/academia/aulas/${au}`, { video_url: '' }], ['PUT', `/academia/admin/aulas/${au}/mover`, { direcao: 1 }],
      ['DELETE', `/academia/admin/aulas/${au}`], ['DELETE', `/academia/admin/trilhas/${tr}`]]) assert.equal((await req(m, u, b, tk)).status, 404, `${m} ${u}`);

  // Usar o vídeo de outra e apagar a aula não apaga o arquivo da dona
  const idB = (await req('POST', '/academia/admin/trilhas', { titulo: 'Curso da B', categoria: 'x', autor: 'B' }, B)).body.id;
  const aulaB = (await req('POST', `/academia/admin/trilhas/${idB}/aulas`, { titulo: 'x', duracao_seg: 5, video_url: v.body.url }, B)).body.id;
  assert.equal((await req('DELETE', `/academia/admin/aulas/${aulaB}`, null, B)).status, 200);
  assert.equal(readdirSync(pasta).length, 1);

  // Espaço do teste (aqui ~10 KB): recusa o que não cabe e recupera o envio abandonado
  const resto = await enviar(A, 4000);
  assert.equal(resto.status, 201);
  const cheio = await enviar(A, 4000);
  assert.equal(cheio.status, 400); assert.match(cheio.body.message, /YouTube/);
  const abandonado = path.join(pasta, path.basename(resto.body.url));
  utimesSync(abandonado, new Date(0), new Date(0));
  assert.equal((await enviar(A, 4000)).status, 201);
  assert.ok(!existsSync(abandonado)); assert.ok(existsSync(path.join(pasta, path.basename(v.body.url))));
  assert.equal((await enviar(B, 4000)).status, 201); // o espaço é de cada uma
  assert.equal((await enviar(C, 20000)).status, 201); // o criador não tem cota

  // Excluir a barbearia leva os cursos e os arquivos dela, e só os dela
  const emp = (await req('GET', '/plataforma/minha', null, A)).body.empresa.id;
  assert.equal((await req('DELETE', `/plataforma/empresas/${emp}`, null, C)).status, 200);
  assert.ok(!readdirSync(pasta).some((f) => f.startsWith(`${emp}_`))); assert.equal(readdirSync(pasta).length, 2);
  assert.ok((await titulos(C)).includes('Vendas no balcão'));
});
