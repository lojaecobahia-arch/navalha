// Edição completa do agendamento: regras de horário, histórico, confirmação e comanda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('editar agendamento', async (t) => {
  const base = 'http://127.0.0.1:3395/api', dir = mkdtempSync(path.join(tmpdir(), 'navalha-'));
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3395', DB_FILE: path.join(dir, 't.db') }, stdio: 'ignore' });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 500)); } }
  let tk;
  const req = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(tk && { Authorization: `Bearer ${tk}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  tk = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;
  const op = (await req('GET', '/agenda/opcoes?filial=1')).body, dia = '2031-01-07';
  const [prof] = op.profissionais, [c1, c2] = op.clientes, [s1, s2] = op.servicos;
  const criar = (hora) => req('POST', '/agendamentos', { profissional_id: prof.id, cliente_id: c1.id, servicos: [s1.id], data: dia, hora });
  const a = (await criar('10:00')).body.id, b = (await criar('14:00')).body.id;
  assert.ok(a && b);
  const ver = async (id, d = dia) => (await req('GET', `/agenda?data=${d}&filial=1`)).body.agendamentos.find((x) => x.id === id);
  const ok = { cliente_id: c1.id, profissional_id: prof.id, data: dia, inicio: '10:00', fim: '10:40', servicos: [s1.nome], sem_preferencia: false, observacao: '' };
  const editar = (x) => req('PUT', `/agendamentos/${a}`, { ...ok, ...x });

  for (const ruim of [{ data: 'x' }, { fim: '10:00' }, { inicio: '14:00', fim: '14:20' }, { inicio: '03:00', fim: '03:30' }, { servicos: [] }, { servicos: ['Inventado'] }, { cliente_id: 999999 }, { profissional_id: 999999 }])
    assert.equal((await editar(ruim)).status, 400, JSON.stringify(ruim));
  assert.equal((await ver(a)).inicio, `${dia}T10:00`);

  // Confirmação cai quando o horário muda, e o próprio horário não conta como conflito
  await req('PATCH', `/agendamentos/${a}`, { confirmado: true });
  assert.equal((await ver(a)).confirmado, 1);
  assert.equal((await editar({})).status, 200);
  assert.equal((await ver(a)).confirmado, 1);
  assert.equal((await editar({ inicio: '10:10', fim: '11:00', cliente_id: c2.id, servicos: [s1.nome, s2.nome], sem_preferencia: true, observacao: 'tesoura' })).status, 200);
  const n = await ver(a);
  assert.deepEqual([n.inicio, n.fim, n.cliente_id, n.servicos, n.sem_preferencia, n.observacao, n.confirmado], [`${dia}T10:10`, `${dia}T11:00`, c2.id, `${s1.nome}, ${s2.nome}`, 1, 'tesoura', 0]);
  const h = (await req('GET', `/agendamentos/${a}/historico`)).body.map((x) => x.campo);
  for (const campo of ['Cliente', 'Serviços', 'Início', 'Término', 'Observação', 'Confirmado']) assert.ok(h.includes(campo), campo);

  // Comanda sai com os dois serviços e não duplica
  const c = (await req('POST', `/agendamentos/${a}/comanda`)).body;
  assert.equal((await req('POST', `/agendamentos/${a}/comanda`)).body.id, c.id);
  const com = (await req('GET', `/comandas/${c.id}`)).body;
  assert.equal(com.itens.length, 2); assert.equal(com.cliente_id, c2.id); assert.ok(com.total > 0);
  // Cancelada a comanda, o número reusado por outro cliente não volta para este agendamento
  await req('DELETE', `/comandas/${c.id}`);
  await req('POST', '/comandas', { cliente_id: c1.id, filial_id: 1 });
  const nova = (await req('POST', `/agendamentos/${a}/comanda`)).body;
  assert.ok(nova.nova); assert.equal((await req('GET', `/comandas/${nova.id}`)).body.cliente_id, c2.id);
  // Número de agendamento reusado não herda o histórico do apagado
  await req('DELETE', `/agendamentos/${b}`);
  const r = (await criar('15:00')).body.id;
  assert.equal((await req('GET', `/agendamentos/${r}/historico`)).body.length, 1);
  const ex = (await req('GET', `/agenda/cliente/${c1.id}?menos=${b}`)).body;
  assert.ok(Array.isArray(ex.recompras) && ex.ultimos.length <= 3);

  // Horário de feriado: aberto limita as horas, fechado não aceita ninguém, um por dia em cada filial
  const fe = { nome: 'Feriado teste', dia: '2031-02-04', status: 'aberto', inicio: '10:00', fim: '12:00', filial_id: 1 };
  const marcar = (hora) => req('POST', '/agendamentos', { profissional_id: prof.id, cliente_id: c1.id, servicos: [s1.id], data: fe.dia, hora });
  assert.equal((await marcar('15:00')).status, 201);
  const novo = await req('POST', '/feriados', fe);
  assert.deepEqual([novo.status, novo.body.fora], [201, 1]);
  assert.equal((await req('POST', '/feriados', fe)).status, 400);
  for (const ruim of [{ status: 'x' }, { nome: '' }, { dia: 'x' }, { fim: '09:00' }, { filial_id: 999 }]) assert.equal((await req('PUT', `/feriados/${novo.body.id}`, { ...fe, ...ruim })).status, 400, JSON.stringify(ruim));
  assert.equal((await marcar('16:00')).status, 400); assert.equal((await marcar('10:00')).status, 201);
  assert.equal((await req('PUT', `/feriados/${novo.body.id}`, { ...fe, status: 'fechado' })).body.fora, 2);
  const neg = await marcar('11:00'); assert.equal(neg.status, 400); assert.match(neg.body.message, /não abre/);
  assert.equal((await req('GET', '/feriados')).body.find((x) => x.id === novo.body.id).status, 'fechado');
});
