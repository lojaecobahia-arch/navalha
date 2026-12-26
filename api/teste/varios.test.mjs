// Uma comanda com vários clientes e profissionais: comissão de cada um, um pagamento só, e o login do profissional.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('vários atendimentos na comanda', async (t) => {
  const base = 'http://127.0.0.1:3391/api', dir = mkdtempSync(path.join(tmpdir(), 'navalha-')), arq = path.join(dir, 't.db');
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3391', DB_FILE: arq }, stdio: 'ignore' });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 300)); } }
  let tk;
  const req = async (method, url, body, token = tk) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const sql = (q, ...a) => { const d = new DatabaseSync(arq); try { return d.prepare(q).all(...a); } finally { d.close(); } };
  tk = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;
  const [felipe, levi] = (await req('GET', '/agenda/opcoes?filial=1')).body.profissionais, serv = (await req('GET', '/cadastros/servicos')).body[0];
  sql('UPDATE profissionais SET comissao_servico_pct = 45');
  const cli = async (nome) => (await req('POST', '/cadastros/clientes', { nome })).body.id;
  const pai = await cli('Pai Exemplo'), filho = await cli('Filho Exemplo');
  if (!(await req('GET', '/caixa/atual?filial=1')).body.caixa) await req('POST', '/caixa/abrir', { filial_id: 1, saldo_inicial: 0 });
  const dia = new Date().toLocaleDateString('sv'), fat = async (q = '') => (await req('GET', `/inteligencia/faturamento?de=${dia}&ate=${dia}${q}`)).body.geral.faturamento;
  const igual = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} != ${b}`);
  const antes = { t: await fat(), f: await fat(`&profissional=${felipe.id}`), l: await fat(`&profissional=${levi.id}`) };

  // O horário do filho entra na comanda do pai; sair dela solta o horário
  const c = (await req('POST', '/comandas', { filial_id: 1, cliente_id: pai })).body.id;
  const add = (cliente_id, profissional_id, valor_unit = 30) => req('POST', `/comandas/${c}/itens`, { tipo: 'servico', ref_id: serv.id, valor_unit, profissional_id, cliente_id });
  await add(pai, felipe.id);
  const ag = (await req('POST', '/agendamentos', { profissional_id: levi.id, cliente_id: filho, servicos: [serv.id], data: '2031-01-07', hora: '10:00' })).body.id;
  assert.equal((await req('POST', `/agendamentos/${ag}/comanda`, { comanda_id: 999999 })).status, 400);
  assert.equal((await req('POST', `/agendamentos/${ag}/comanda`, { comanda_id: c })).body.id, c);
  let d = (await req('GET', `/comandas/${c}`)).body;
  assert.deepEqual(d.itens.map((i) => [i.cliente, i.profissional]), [['Pai Exemplo', felipe.nome], ['Filho Exemplo', levi.nome]]);
  await req('DELETE', `/comandas/${c}/itens/${d.itens[1].id}`);
  assert.equal(sql('SELECT comanda_id x FROM agendamentos WHERE id = ?', ag)[0].x, null);
  assert.equal((await add(999999, levi.id)).status, 400);
  await add(filho, levi.id);

  // Pai com Felipe 30 + filho com Levi 30, a 45%: 13,50 para cada, e um pagamento de 60
  assert.equal((await req('PATCH', `/comandas/${c}/fechar`, { pagamentos: [{ forma: 'pix', valor: 60 }], gorjeta: { valor: 7, forma: 'pix', profissional_id: levi.id } })).body.recebido, 60);
  d = (await req('GET', `/comandas/${c}`)).body;
  assert.deepEqual(d.comissoes.map((x) => [x.id, x.comissao]), [[felipe.id, 13.5], [levi.id, 13.5]]);
  assert.deepEqual(sql('SELECT valor FROM transacoes WHERE comanda_id = ?', c).map((x) => x.valor), [60]);
  igual(await fat() - antes.t, 60); igual(await fat(`&profissional=${felipe.id}`) - antes.f, 30); igual(await fat(`&profissional=${levi.id}`) - antes.l, 30);

  // Login do profissional: só o que é dele, e mais nada
  assert.equal((await req('PUT', `/auth/profissionais/${levi.id}`, { email: 'levi@barbearia.test', senha: 'curta' })).status, 400);
  assert.equal((await req('PUT', `/auth/profissionais/${levi.id}`, { email: 'admin@barbearia.test', senha: 'senha-de-teste' })).status, 400);
  assert.equal((await req('PUT', `/auth/profissionais/${levi.id}`, { email: 'levi@barbearia.test', senha: 'senha-de-teste' })).status, 200);
  const l = (await req('POST', '/auth/login', { email: 'levi@barbearia.test', senha: 'senha-de-teste' })).body;
  assert.equal(l.user.papel, 'profissional');
  const minhas = (await req('GET', `/comissoes/minhas?profissional_id=${felipe.id}`, undefined, l.token)).body;
  assert.equal(minhas.profissional, levi.nome); assert.equal(minhas.gorjetas.hoje, 7);
  const meus = minhas.itens.filter((i) => i.comanda === c);
  assert.deepEqual(meus.map((i) => [i.cliente, i.valor, i.comissao]), [['Filho Exemplo', 30, 13.5]]);
  for (const [m, u] of [['GET', '/comandas'], ['GET', `/comandas/${c}`], ['GET', '/caixa/gorjetas'], ['GET', '/comissoes/fechamentos'], ['GET', '/comissoes/ranking'], ['GET', '/cadastros/profissionais'],
    ['GET', `/auth/profissionais/${felipe.id}`], ['PUT', `/auth/profissionais/${felipe.id}`], ['DELETE', `/auth/profissionais/${levi.id}`], ['GET', '/dashboard/hoje'], ['PATCH', `/comandas/${c}/reabrir`]])
    assert.equal((await req(m, u, m === 'PUT' ? { email: 'x@barbearia.test', senha: 'senha-de-teste' } : undefined, l.token)).status, 403, u);
  await req('DELETE', `/auth/profissionais/${levi.id}`);
  assert.equal((await req('GET', '/comissoes/minhas', undefined, l.token)).status, 401);

  // Fechamento de comissões: cada um com o seu; só o filho é assinante, então só o serviço dele é "clube"
  sql("INSERT INTO assinaturas (cliente_id, plano_id, valor, data_inicio, dia_cobranca) VALUES (?, 1, 80, '2020-01-01', 1)", filho);
  sql("UPDATE comandas SET fechada_em = '2020-03-10T10:00' WHERE id = ?", c);
  const fid = (await req('POST', '/comissoes/fechamentos', { de: '2020-03-01', ate: '2020-03-31' })).body.id;
  const f = (await req('GET', `/comissoes/fechamentos/${fid}`)).body, li = (x) => { const y = f.linhas.find((z) => z.profissional_id === x.id); return [y.servicos, y.clube]; };
  assert.deepEqual([li(felipe), li(levi)], [[13.5, 0], [13.5, 13.5]]);

  // As telas que juntam cliente e comanda continuam respondendo
  for (const u of ['/clientes-recompras', `/relatorios/movimentacoes?de=${dia}&ate=${dia}&cliente=${filho}`, `/relatorios/vendas?de=${dia}&ate=${dia}`, '/visao-dono', '/comandas?filial=1', '/modulos/uso-clube', '/modulos/reajuste', '/modulos/carreira', '/modulos/indicadores', '/inteligencia/termometro'])
    assert.equal((await req('GET', u)).status, 200, u);

  // Visão do Dono: o dia a dia e as origens somam o faturamento do mês; quem tinha horário no dia conta como atendimento
  const visao = async () => { const v = (await req('GET', '/visao-dono?filial=1')).body; return { v, a: v.diario.origens[0].v, avulsas: v.diario.avulsas }; };
  const v1 = await visao(), total = v1.v.indicadores.faturamento.v;
  assert.equal(v1.v.diario.dias.length, new Date().getDate());
  for (const l of [v1.v.diario.dias, v1.v.diario.origens]) assert.ok(Math.abs(l.reduce((s, x) => s + x.v, 0) - total) < 0.05);
  const pago = sql('SELECT SUM(valor) v FROM transacoes WHERE comanda_id = ?', c)[0].v;
  sql("INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, status) VALUES (1, ?, ?, 'Corte', ?, ?, 'finalizado')", felipe.id, filho, `${dia}T09:00`, `${dia}T09:30`);
  const v2 = await visao();
  igual(v2.a - v1.a, pago); assert.equal(v1.avulsas - v2.avulsas, 1);
});
