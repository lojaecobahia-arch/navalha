// Comissões: avulso x clube, recalcular sem perder vales, ranking sem ajustes e envio ao Financeiro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('comissões', async (t) => {
  const base = 'http://127.0.0.1:3396/api', dir = mkdtempSync(path.join(tmpdir(), 'navalha-')), arq = path.join(dir, 't.db');
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3396', DB_FILE: arq }, stdio: 'ignore' });
  t.after(async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 300)); } }
  let tk;
  const req = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(tk && { Authorization: `Bearer ${tk}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const sql = (q, ...a) => { const d = new DatabaseSync(arq); try { return d.prepare(q).all(...a); } finally { d.close(); } };
  tk = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;

  // Março de 2020, sem outros dados: um assinante, um ex-assinante e um cliente comum, 100 de serviço cada
  const [pr, outro] = sql('SELECT id FROM profissionais WHERE ativo = 1 ORDER BY id');
  sql('UPDATE profissionais SET comissao_servico_pct = 50, comissao_produto_pct = 10');
  const cli = (nome) => sql('INSERT INTO clientes (nome) VALUES (?) RETURNING id', nome)[0].id;
  const assina = (c, fim) => sql("INSERT INTO assinaturas (cliente_id, plano_id, valor, data_inicio, dia_cobranca, cancelada_em) VALUES (?, 1, 80, '2020-01-01', 1, ?)", c, fim);
  const comanda = (c) => {
    const id = sql("INSERT INTO comandas (filial_id, cliente_id, data, status, fechada_em, total) VALUES (1, ?, '2020-03-10', 'fechada', '2020-03-10T10:00', 100) RETURNING id", c)[0].id;
    sql("INSERT INTO comanda_itens (comanda_id, tipo, descricao, valor_unit, profissional_id) VALUES (?, 'servico', 'Corte', 100, ?)", id, pr.id);
    return id;
  };
  const ass = cli('Assinante'), ex = cli('Ex-assinante');
  assina(ass, null); assina(ass, null); assina(ex, '2020-02-15'); // duas assinaturas não contam em dobro
  comanda(ass); comanda(ex); const comum = comanda(null);
  sql("INSERT INTO comanda_itens (comanda_id, tipo, descricao, valor_unit, profissional_id) VALUES (?, 'produto', 'Pomada', 50, ?)", comum, pr.id);
  sql("INSERT INTO transacoes (filial_id, data, valor, tipo) VALUES (1, '2020-03-05', 1000, 'assinatura')");
  sql("INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, status, com_plano) VALUES (1, ?, ?, '[]', '2020-03-06T10:00', '2020-03-06T10:30', 'finalizado', 1)", pr.id, ass);

  const per = { de: '2020-03-01', ate: '2020-03-31' };
  const id = (await req('POST', '/comissoes/fechamentos', per)).body.id;
  const ver = async () => (await req('GET', `/comissoes/fechamentos/${id}`)).body, linha = (f) => f.linhas.find((l) => l.profissional_id === pr.id);
  let f = await ver(), l = linha(f);
  assert.deepEqual([l.servicos, l.clube, l.produtos, l.pote, f.total], [150, 50, 5, 400, 555]);
  assert.ok(f.linhas.some((x) => x.profissional_id === outro.id && x.total === 0)); // quem não produziu também aparece
  assert.equal(f.sem_conta.length, 3);

  // Vale lançado, novo atendimento e recalcular: mesmo rascunho, vale mantido
  assert.equal((await req('POST', `/comissoes/fechamentos/${id}/ajustes`, { profissional_id: pr.id, tipo: 'vale', valor: 30, sai_de: 'servicos' })).status, 201);
  comanda(null);
  assert.equal((await req('POST', '/comissoes/fechamentos', per)).body.id, id);
  f = await ver(); l = linha(f);
  assert.deepEqual([l.servicos, f.ajustes.length, f.total], [200, 1, 575]);
  const item = (await req('GET', '/comissoes/fechamentos')).body.find((x) => x.id === id);
  assert.deepEqual([item.total, item.profissionais], [575, f.linhas.length]);

  // Ranking ignora o vale
  const r = (await req('GET', `/comissoes/ranking?fechamento=${id}`)).body.linhas.find((x) => x.profissional_id === pr.id);
  assert.deepEqual([r.total, r.comanda, r.assinatura, r.produtos, r.servicos_bruto, r.produtos_bruto, r.assinatura_bruta], [605, 200, 400, 5, 400, 50, 1000]);

  // Enviar gera as contas e trava
  assert.equal((await req('POST', `/comissoes/fechamentos/${id}/enviar`)).status, 201);
  assert.deepEqual((await ver()).pagamentos.map((x) => x.valor_final).sort((a, b) => a - b), [5, 170, 400]);
  assert.equal((await req('POST', '/comissoes/fechamentos', per)).status, 400);
});
