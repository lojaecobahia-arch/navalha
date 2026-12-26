// Fechar comanda: descontos por item, várias formas de pagamento, caixa, comissão e reabertura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('fechar comanda', async (t) => {
  const base = 'http://127.0.0.1:3393/api', dir = mkdtempSync(path.join(tmpdir(), 'navalha-')), arq = path.join(dir, 't.db');
  let p, tk;
  const subir = async () => {
    p = spawn(process.execPath, [path.join(import.meta.dirname, '../dist/main.js')], { env: { ...process.env, PORT: '3393', DB_FILE: arq }, stdio: 'ignore' });
    for (let i = 0; ; i++) { try { await fetch(`${base}/auth/me`); break; } catch (e) { if (i > 120) throw e; await new Promise((r) => setTimeout(r, 300)); } }
  };
  const parar = async () => { p.kill(); await new Promise((r) => p.once('exit', r)); };
  t.after(async () => { await parar(); rmSync(dir, { recursive: true, force: true }); });
  await subir();
  const req = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(tk && { Authorization: `Bearer ${tk}` }) }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const sql = (q, ...a) => { const d = new DatabaseSync(arq); try { return d.prepare(q).all(...a); } finally { d.close(); } };
  tk = (await req('POST', '/auth/login', { email: 'admin@barbearia.test', senha: 'admin123' })).body.token;
  const formas = (await req('GET', '/financeiro/cadastros/formas-comanda')).body.map((f) => f.nome);
  for (const f of ['Dinheiro', 'Pix', 'Cortesia', 'Convênio', 'Outros', 'Vale presente', 'Cartão de crédito', 'Cartão de débito', 'Cartão cadastrado']) assert.equal(formas.filter((x) => x === f).length, 1, f);

  const op = (await req('GET', '/agenda/opcoes?filial=1')).body, [p1, p2] = op.profissionais, [s1] = op.servicos;
  const prod = (await req('GET', '/cadastros/produtos')).body[0];
  const nova = async () => {
    const id = (await req('POST', '/comandas', { filial_id: 1 })).body.id;
    await req('POST', `/comandas/${id}/itens`, { tipo: 'servico', ref_id: s1.id, valor_unit: 30, profissional_id: p1.id });
    await req('POST', `/comandas/${id}/itens`, { tipo: 'servico', ref_id: s1.id, valor_unit: 50, profissional_id: p2.id });
    return (await req('POST', `/comandas/${id}/itens`, { tipo: 'produto', ref_id: prod.id, qtd: 3, valor_unit: 3.33 })).body;
  };
  const atual = async () => (await req('GET', '/caixa/atual?filial=1')).body.caixa;
  const fechar = (id, b) => req('PATCH', `/comandas/${id}/fechar`, b);
  const c = await nova(), [i1, , i3] = c.itens; // 30 + 50 + 9,99 = 89,99
  if (await atual()) await req('POST', '/caixa/fechar', { filial_id: 1, saldo_informado: 0, ignorarComandas: true });
  assert.equal((await fechar(c.id, { pagamentos: [{ forma: 'pix', valor: 89.99 }] })).status, 400); // sem caixa aberto
  await req('POST', '/caixa/abrir', { filial_id: 1, saldo_inicial: 0 });
  const cx = (await atual()).id, estoque = () => sql('SELECT estoque_atual e FROM produtos WHERE id = ?', prod.id)[0].e, antes = estoque();
  const desc = [{ item_id: i1.id, valor: 10 }, { item_id: i3.id, valor: 0.99 }]; // sobra 79,00: 70 de serviço e 9 de produto

  for (const [b, porque] of [
    [{ descontos: desc, pagamentos: [{ forma: 'pix', valor: 78.99 }] }, 'falta'], [{ descontos: desc, pagamentos: [{ forma: 'pix', valor: 79.01 }] }, 'passa'],
    [{ descontos: desc, pagamentos: [{ forma: 'inventada', valor: 79 }] }, 'forma'], [{ descontos: desc, pagamentos: [{ forma: 'pix', valor: 89 }, { forma: 'pix', valor: -10 }] }, 'negativo'],
    [{ descontos: [{ item_id: i1.id, valor: 30.01 }], pagamentos: [{ forma: 'pix', valor: 59.98 }] }, 'desconto maior'], [{ descontos: [{ item_id: i1.id, valor: -1 }], pagamentos: [{ forma: 'pix', valor: 90.99 }] }, 'desconto negativo'],
    [{ descontos: [{ item_id: 999999, valor: 1 }], pagamentos: [{ forma: 'pix', valor: 88.99 }] }, 'item de outra'], [{ pagamentos: [] }, 'sem pagamento'],
    [{ caixa_id: cx + 1, pagamentos: [{ forma: 'pix', valor: 89.99 }] }, 'outro caixa'], [{ forma_pagamento: 'pix', desconto: 5 }, 'tela antiga'],
  ]) assert.equal((await fechar(c.id, b)).status, 400, porque);
  assert.equal((await req('GET', `/comandas/${c.id}`)).body.status, 'aberta'); assert.equal(estoque(), antes);

  // Três formas, com o cartão cobrindo parte do serviço e parte do produto
  const ok = await fechar(c.id, { caixa_id: cx, descontos: desc, pagamentos: [{ forma: 'dinheiro', valor: 60 }, { forma: 'credito', valor: 15.5 }, { forma: 'pix', valor: 3.5 }] });
  assert.equal(ok.status, 200); assert.equal(ok.body.recebido, 79);
  const d = (await req('GET', `/comandas/${c.id}`)).body;
  assert.deepEqual([d.status, d.total, d.desconto, d.forma_pagamento], ['fechada', 89.99, 10.99, 'dinheiro']);
  assert.deepEqual(d.pagamentos.map((x) => [x.forma, x.valor]), [['dinheiro', 60], ['credito', 15.5], ['pix', 3.5]]);
  assert.deepEqual(sql('SELECT categoria c, ROUND(SUM(valor), 2) v FROM transacoes WHERE comanda_id = ? GROUP BY 1 ORDER BY 1', c.id).map((x) => [x.c, x.v]), [['Produtos', 9], ['Serviços', 70]]);
  assert.equal(estoque(), antes - 3);
  const r = await atual();
  assert.equal(r.totalEntradas, 79); assert.equal(r.esperadoDinheiro, 60); // só o dinheiro entra na gaveta
  assert.equal((await req('GET', `/caixa/${cx}/comandas`)).body.comandas.find((x) => x.id === c.id).forma.split(' + ').length, 3);
  assert.equal((await fechar(c.id, { pagamentos: [{ forma: 'pix', valor: 79 }] })).status, 400); // não recebe duas vezes
  const dia = new Date().toLocaleDateString('sv');
  const mov = (await req('GET', `/relatorios/movimentacoes?de=${dia}&ate=${dia}`)).body.blocos[0].linhas.filter((l) => l.comanda === c.id);
  assert.deepEqual(mov.map((l) => l.valor_comanda).sort((a, b) => a - b), [3.5, 15.5, 60]);

  // Comissão num mês sem outros atendimentos
  const comissao = async () => {
    sql("UPDATE comandas SET fechada_em = '2020-03-10T10:00' WHERE id = ?", c.id);
    const f = (await req('POST', '/comissoes/fechamentos', { de: '2020-03-01', ate: '2020-03-31' })).body.id;
    return sql('SELECT profissional_id p, servicos_base v FROM comissao_linhas WHERE servicos_base > 0 AND fechamento_id = ?', f).sort((a, b) => a.v - b.v).map((x) => [x.p, x.v]);
  };
  assert.deepEqual(await comissao(), [[p1.id, 20], [p2.id, 50]]); // o desconto pesa só em quem fez o serviço

  // Reabrir desfaz tudo
  assert.equal((await req('PATCH', `/comandas/${c.id}/reabrir`)).status, 200);
  const re = (await req('GET', `/comandas/${c.id}`)).body;
  assert.deepEqual([re.status, re.desconto, re.pagamentos.length, re.itens.reduce((s, i) => s + i.desconto, 0)], ['aberta', 0, 0, 0]);
  assert.equal(estoque(), antes); assert.equal((await atual()).totalEntradas, 0);

  // Gorjeta: com dois profissionais é preciso escolher, e ela não mexe em total, caixa nem comissão
  const pagar = { pagamentos: [{ forma: 'pix', valor: 89.99 }] };
  for (const g of [{ valor: 10, forma: 'inventada' }, { valor: 10 }, { valor: -1, forma: 'pix' }, { valor: 'x', forma: 'pix' }, { valor: 10, forma: 'pix', profissional_id: 999999 }, { valor: 10, forma: 'pix' }])
    assert.equal((await fechar(c.id, { ...pagar, gorjeta: g })).status, 400, JSON.stringify(g));
  const gorjetas = async () => (await req('GET', '/caixa/gorjetas?filial=1')).body.map((x) => [x.id, x.forma, x.hoje, x.mes]);
  assert.deepEqual(await gorjetas(), []);
  assert.equal((await fechar(c.id, { ...pagar, gorjeta: { valor: 10.5, forma: 'dinheiro', profissional_id: p1.id } })).body.recebido, 89.99);
  const cg = (await req('GET', `/comandas/${c.id}`)).body, cxg = await atual();
  assert.deepEqual([cg.total, cg.gorjeta, cg.gorjeta_forma, cg.gorjeta_profissional], [89.99, 10.5, 'dinheiro', p1.nome]);
  assert.deepEqual([cxg.totalEntradas, cxg.esperadoDinheiro], [89.99, 0]);
  assert.deepEqual(await gorjetas(), [[p1.id, 'dinheiro', 10.5, 10.5]]);
  assert.deepEqual(await comissao(), [[p1.id, 30], [p2.id, 50]]);
  assert.deepEqual(await gorjetas(), []); // comissao() levou a comanda para 2020: fora do dia e do mês
  assert.equal((await req('PATCH', `/comandas/${c.id}/reabrir`)).status, 200);
  assert.deepEqual([(await req('GET', `/comandas/${c.id}`)).body.gorjeta], [0]);
  await fechar(c.id, { ...pagar, gorjeta: { valor: 5, forma: 'pix', profissional_id: p2.id } });
  assert.deepEqual(await gorjetas(), [[p2.id, 'pix', 5, 5]]);
  await req('PATCH', `/comandas/${c.id}/reabrir`);

  // Totem (uma forma só) e comanda toda descontada
  assert.equal((await fechar(c.id, { forma_pagamento: 'pix', desconto: 0 })).body.recebido, 89.99);
  const g = await nova();
  assert.equal((await fechar(g.id, { pagamentos: [], descontos: g.itens.map((i) => ({ item_id: i.id, valor: i.qtd * i.valor_unit })) })).body.recebido, 0);

  // Nova comanda oferece os horários do cliente que ainda não têm comanda, e a comanda sai com serviço, valor e profissional
  const cli = op.clientes[0], livres = async () => (await req('GET', `/comandas/agendamentos/${cli.id}?filial=1`)).body;
  const marcar = async (hora) => (await req('POST', '/agendamentos', { profissional_id: p1.id, cliente_id: cli.id, servicos: [s1.id], data: '2031-01-07', hora })).body.id;
  const a1 = await marcar('10:00'), a2 = await marcar('15:00');
  await req('PATCH', `/agendamentos/${a2}`, { status: 'faltou' });
  const l = await livres();
  assert.ok(l.some((x) => x.id === a1 && x.profissional === p1.nome)); assert.ok(!l.some((x) => x.id === a2));
  const ca = (await req('GET', `/comandas/${(await req('POST', `/agendamentos/${a1}/comanda`)).body.id}`)).body;
  assert.deepEqual([ca.cliente, ca.agendamentos[0].cliente, ca.agendamentos[0].inicio, ca.itens[0].profissional, ca.itens[0].descricao.startsWith(s1.nome), ca.total > 0], [cli.nome, cli.nome, '2031-01-07T10:00', p1.nome, true, true]);
  assert.ok(!(await livres()).some((x) => x.id === a1));

  // Nova comanda de consumo: produtos e profissional salvos de uma vez; erro em um item não deixa comanda aberta
  const prods = (await req('GET', '/cadastros/produtos')).body, pf = prods.filter((x) => x.filial_id === 1), total = () => sql('SELECT COUNT(*) n FROM comandas')[0].n;
  const nc = { cliente_id: cli.id, filial_id: 1, profissional_id: p2.id };
  const consumo = (await req('GET', `/comandas/${(await req('POST', '/comandas', { ...nc, itens: [{ ref_id: pf[0].id, qtd: 2, valor_unit: 12.5 }, { ref_id: pf[1].id, qtd: 1 }] })).body.id}`)).body;
  assert.deepEqual([consumo.total, consumo.itens.map((i) => [i.tipo, i.qtd, i.valor_unit, i.profissional])], [Math.round((25 + pf[1].preco) * 100) / 100, [['produto', 2, 12.5, p2.nome], ['produto', 1, pf[1].preco, p2.nome]]]);
  const nAntes = total(), ok1 = { ref_id: pf[0].id, qtd: 1 };
  const fil2 = (await req('POST', '/cadastros/filiais', { nome: 'Filial teste' })).body.id, outro = (await req('POST', '/cadastros/produtos', { nome: 'Gel teste', filial_id: fil2, categoria: 'Finalização', preco: 5 })).body.id;
  assert.equal(sql('SELECT categoria FROM produtos WHERE id = ?', outro)[0].categoria, 'Finalização');
  await req('POST', '/cadastros/servicos', { nome: 'Luzes teste', categoria: 'Coloração', duracao_min: 60, preco: 90 });
  assert.ok((await req('GET', '/planos/opcoes')).body.categoriasServico.includes('Coloração')); // aparece em Criar planos
  for (const itens of [[ok1, { ref_id: 99999, qtd: 1 }], [ok1, { ref_id: outro, qtd: 1 }], [ok1, { ref_id: pf[0].id, qtd: 0 }], [ok1, { ref_id: pf[0].id, qtd: 1.5 }], [{ ...ok1, valor_unit: -1 }], 'x'])
    assert.equal((await req('POST', '/comandas', { ...nc, itens })).status, 400, JSON.stringify(itens));
  assert.equal((await req('POST', '/comandas', { ...nc, filial_id: fil2, itens: [{ ref_id: outro, qtd: 1 }] })).status, 400); // profissional de outra filial
  assert.equal(total(), nAntes);
  assert.equal((await req('POST', `/agendamentos/${a1}/comanda`, { itens: [ok1] })).status, 400); // já tem comanda: não perde o produto calado
  const a4 = (await req('POST', '/agendamentos', { profissional_id: p1.id, cliente_id: cli.id, data: '2031-01-09', hora: '10:00', servicos: [s1.id] })).body.id;
  const misto = (await req('GET', `/comandas/${(await req('POST', `/agendamentos/${a4}/comanda`, { itens: [ok1], profissional_id: p2.id })).body.id}`)).body;
  assert.deepEqual(misto.itens.map((i) => [i.tipo, i.profissional]), [['servico', p1.nome], ['produto', p2.nome]]);

  // Banco antigo: o desconto da comanda inteira vira desconto por item, sem mudar a comissão
  await parar();
  const db = new DatabaseSync(arq);
  db.exec('ALTER TABLE comanda_itens DROP COLUMN desconto'); db.exec("DELETE FROM formas_pagamento WHERE chave = 'cartao_cadastrado'");
  db.prepare('UPDATE comandas SET desconto = 9 WHERE id = ?').run(c.id); db.close();
  await subir();
  assert.deepEqual(await comissao(), [[p1.id, 27], [p2.id, 45]]); // 30 e 50 menos 10%
  assert.equal(sql("SELECT COUNT(*) n FROM formas_pagamento WHERE chave = 'cartao_cadastrado'")[0].n, 1);
});
