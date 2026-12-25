import { DatabaseSync } from 'node:sqlite';
import * as bcrypt from 'bcryptjs';
import { ymd, addDays, hm } from './util';
import { calcularPote } from './pote';

// Dados de demonstração: todos os nomes são fictícios.
// Login de teste: admin@barbearia.test / admin123
export const SEED_LOGIN = { email: 'admin@barbearia.test', senha: 'admin123' };

const NOMES = [
  'Rafael Moura', 'Diego Paiva', 'Bruno Teles', 'Caio Fontes', 'André Lacerda', 'Lucas Farias', 'Marcelo Viana',
  'Tiago Rezende', 'Felipe Duarte', 'Gustavo Prado', 'Henrique Sales', 'Igor Bastos', 'João Pedro Lima', 'Kauã Ribeiro',
  'Leandro Costa', 'Mateus Arruda', 'Nicolas Barros', 'Otávio Pinheiro', 'Paulo Sérgio Nunes', 'Renan Queiroz',
  'Samuel Torres', 'Thiago Moreira', 'Vitor Hugo Dias', 'Wesley Campos', 'Yuri Cardoso', 'Alan Medeiros',
  'Breno Siqueira', 'Cauê Martins', 'Danilo Freitas', 'Eduardo Gomes', 'Fábio Rocha', 'Gabriel Antunes',
  'Hugo Lopes', 'Ícaro Mendes', 'Júlio César Brito', 'Kevin Albuquerque', 'Luan Correia', 'Murilo Peixoto',
  'Natan Esteves', 'Pedro Henrique Sá', 'Ricardo Neves', 'Sérgio Matos', 'Tomás Araújo', 'Ulisses Pires',
  'Vinícius Castro', 'Washington Leal', 'Xavier Monteiro', 'Yago Fernandes', 'Zeca Batista', 'Arthur Moraes',
  'Benício Tavares', 'Cristiano Melo', 'Davi Lucena', 'Enzo Carvalho', 'Flávio Ramos', 'Geraldo Souto',
  'Heitor Vasconcelos', 'Ivan Godoy', 'Jonas Bezerra', 'Lorenzo Aguiar', 'Miguel Sampaio', 'Noah Coelho',
  'Oscar Teixeira', 'Pietro Lins', 'Raul Fagundes', 'Saulo Brandão', 'Teodoro Vale', 'Valter Cunha',
  'Wagner Pacheco', 'Alexandre Barreto', 'Bernardo Simões', 'César Ventura', 'Douglas Amaral', 'Elias Miranda',
];

let s = 42;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

export function seed(db: DatabaseSync) {
  const hoje = new Date();
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  db.exec('BEGIN');

  run('INSERT INTO filiais (id, nome) VALUES (1, ?), (2, ?)', 'Centro', 'Jardins');
  run('INSERT INTO usuarios (nome, email, senha_hash) VALUES (?, ?, ?)', 'Administrador', SEED_LOGIN.email,
    bcrypt.hashSync(SEED_LOGIN.senha, 10));
  run("INSERT INTO configuracoes (chave, valor) VALUES ('meta_ocupacao', '65')");

  const profs = [
    ['Felipe Andrade', '#5C6BC0', 'pendente'], ['Gilson Moura', '#26A69A', 'pendente'], ['Gustavo Reis', '#8D6E63', 'valido'],
    ['Jadson Pereira', '#EF5350', 'pendente'], ['Levi Soares', '#7E57C2', 'valido'], ['Vinícius Nogueira', '#29B6F6', 'vencendo'],
  ];
  profs.forEach(([nome, cor, st], i) => {
    const vence = st === 'valido' ? ymd(addDays(hoje, 200)) : st === 'vencendo' ? ymd(addDays(hoje, 35)) : null;
    run('INSERT INTO profissionais (id, nome, filial_id, cor, contrato_status, contrato_vence) VALUES (?, ?, 1, ?, ?, ?)',
      i + 1, nome, cor, st === 'vencendo' ? 'valido' : st, vence);
  });

  const servicos: [string, number, number][] = [
    ['Corte Degradê', 30, 45], ['Corte Social', 30, 40], ['Barba Completa', 30, 35], ['Cabelo e Barba', 40, 70],
    ['Corte Infantil', 20, 35], ['Pezinho', 10, 15], ['Penteado', 20, 30], ['Sobrancelha', 10, 15],
  ];
  servicos.forEach(([n, d, p]) => run('INSERT INTO servicos (nome, duracao_min, preco) VALUES (?, ?, ?)', n, d, p));

  NOMES.forEach((n) => {
    const tel = `(71) 9${int(8000, 9999)}-${int(1000, 9999)}`;
    run('INSERT INTO clientes (nome, telefone, filial_id, criado_em) VALUES (?, ?, 1, ?)', n, tel, ymd(addDays(hoje, -int(10, 600))));
  });

  run("INSERT INTO planos (id, nome, valor, filial_id, cor) VALUES (1, 'Clube Corte (seg a qui)', 79.9, 1, '#1E88E5')");
  run("INSERT INTO planos (id, nome, valor, filial_id, cor) VALUES (2, 'Clube Corte & Barba (seg a qui)', 119.9, 1, '#43A047')");
  run("INSERT INTO planos (id, nome, valor, filial_id, cor) VALUES (3, 'Clube Ilimitado', 149.9, 1, '#FB8C00')");

  // Assinaturas: maioria ativas, algumas com erro de pré-aprovação, inadimplentes e canceladas
  const nCli = NOMES.length;
  for (let c = 1; c <= nCli; c++) {
    if (rnd() < 0.15) continue;
    const plano = rnd() < 0.6 ? 1 : rnd() < 0.7 ? 2 : 3;
    const valor = plano === 1 ? pick([79.9, 79.9, 89.9]) : plano === 2 ? 119.9 : 149.9;
    const inicio = addDays(hoje, -int(5, 340));
    const r = rnd();
    const status = r < 0.12 ? 'erro_pre_aprovacao' : r < 0.2 ? 'inadimplente' : r < 0.26 ? 'cancelada' : 'ativa';
    const motivo = status === 'erro_pre_aprovacao' ? pick(['Cartão recusado pelo emissor', 'Cartão expirado', 'Saldo insuficiente']) : null;
    const cancel = status === 'cancelada' ? ymd(addDays(hoje, -int(0, 25))) : null;
    run(`INSERT INTO assinaturas (cliente_id, plano_id, tipo, valor, data_inicio, dia_cobranca, status, motivo_erro, cancelada_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, c, plano, rnd() < 0.8 ? 'recorrente' : 'boleto_pix', valor, ymd(inicio),
      inicio.getDate() > 28 ? 28 : inicio.getDate(), status, motivo, cancel);
  }

  // Agendamentos de -7 a +7 dias
  for (let d = -7; d <= 7; d++) {
    const dia = addDays(hoje, d);
    if (dia.getDay() === 0) continue;
    for (let p = 1; p <= 6; p++) {
      if (p === 5) { // um profissional com bloqueio na manhã
        run('INSERT INTO bloqueios (profissional_id, inicio, fim) VALUES (?, ?, ?)', p, `${ymd(dia)}T08:00`, `${ymd(dia)}T14:00`);
      }
      let min = 8 * 60 + (p === 5 ? 6 * 60 : 0);
      const qtd = p === 3 ? int(0, 2) : int(2, 9);
      for (let k = 0; k < qtd && min < 19 * 60; k++) {
        min += pick([0, 0, 10, 20, 40]);
        const sv = pick(servicos);
        const fim = min + sv[1];
        const cliente = int(1, nCli);
        const comPlano = rnd() < 0.35 ? 1 : 0;
        let status = 'agendado';
        if (d < 0) status = rnd() < 0.9 ? 'finalizado' : 'faltou';
        run(`INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, status, com_plano)
             VALUES (1, ?, ?, ?, ?, ?, ?, ?)`, p, cliente, sv[0], `${ymd(dia)}T${hm(min)}`, `${ymd(dia)}T${hm(fim)}`, status, comPlano);
        min = fim;
      }
    }
  }

  // Faturamento dos últimos 14 meses
  for (let d = -420; d <= 0; d++) {
    const dia = addDays(hoje, d);
    if (dia.getDay() === 0) continue;
    const n = int(8, 22);
    for (let k = 0; k < n; k++) {
      const assin = rnd() < 0.3;
      run('INSERT INTO transacoes (filial_id, data, valor, tipo, descricao) VALUES (1, ?, ?, ?, ?)', ymd(dia),
        assin ? pick([79.9, 89.9, 119.9]) : pick([35, 40, 45, 70, 15, 30]), assin ? 'assinatura' : 'avulso',
        assin ? 'Mensalidade de plano' : 'Atendimento avulso');
    }
  }

  // Comandas
  run('INSERT INTO comandas (filial_id, cliente_id, data, status, total) VALUES (1, 3, ?, ?, 85)', ymd(hoje), 'aberta');
  run('INSERT INTO comandas (filial_id, cliente_id, data, status, total) VALUES (1, 7, ?, ?, 45)', ymd(addDays(hoje, -2)), 'aberta');

  // Produtos
  const prods: [string, number, number, number][] = [
    ['Pomada Modeladora 80g', 39.9, -11, 1], ['Leave-in Masculino', 49.9, -6, 1], ['Pomada Efeito Matte 150g', 59.9, -4, 1],
    ['Óleo para Barba 30ml', 34.9, 0, 2], ['Shampoo Anticaspa', 29.9, 1, 3], ['Balm para Barba', 44.9, 0, 2],
    ['Cera Capilar', 32.9, 2, 3], ['Gel Fixador', 19.9, 25, 5], ['Minoxidil 60ml', 89.9, 8, 2], ['Pente de Madeira', 15.0, 30, 5],
  ];
  prods.forEach(([n, pr, e, m]) => run('INSERT INTO produtos (nome, filial_id, preco, estoque_atual, estoque_minimo) VALUES (?, 1, ?, ?, ?)', n, pr, e, m));

  // Feriados
  const ano = hoje.getFullYear();
  ([['São João', `${ano}-06-23`, '07:00', '19:00'], ['São João', `${ano}-06-24`, '08:00', '14:00'],
    ['Véspera de Natal', `${ano}-12-24`, '07:00', '18:00'], ['Natal', `${ano}-12-25`, '09:00', '14:00'],
    ['Véspera de Ano Novo', `${ano}-12-31`, '07:00', '16:00']] as const)
    .forEach(([n, d, i, f]) => run('INSERT INTO feriados (nome, dia, filial_id, inicio, fim) VALUES (?, ?, 1, ?, ?)', n, d, i, f));

  db.exec('COMMIT');
}

/** Dados de exemplo do Caixa/Financeiro. Roda uma vez por banco (marca em configuracoes). */
export function seedFinanceiro(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_financeiro'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const hoje = new Date();
  db.exec('BEGIN');

  // Forma de pagamento e categoria das entradas antigas
  const formas = ['pix', 'pix', 'pix', 'credito', 'credito', 'debito', 'dinheiro', 'dinheiro'];
  const ids = db.prepare('SELECT id, tipo FROM transacoes WHERE forma_pagamento IS NULL').all() as any[];
  const up = db.prepare('UPDATE transacoes SET forma_pagamento = ?, categoria = ? WHERE id = ?');
  for (const t of ids) up.run(t.tipo === 'assinatura' ? 'credito' : pick(formas), t.tipo === 'assinatura' ? 'Assinaturas' : 'Serviços', t.id);

  // Contas a pagar: 13 meses para trás e 2 para frente
  const fixas: [string, string, string, number, number][] = [
    ['Aluguel do salão', 'Aluguel', 'Imobiliária Central', 3200, 5],
    ['Energia elétrica', 'Contas de consumo', 'Concessionária de energia', 640, 12],
    ['Água', 'Contas de consumo', 'Companhia de água', 180, 15],
    ['Internet', 'Contas de consumo', 'Provedor', 129.9, 10],
    ['Sistema e software', 'Tecnologia', 'Fornecedores de software', 199, 8],
    ['Contador', 'Serviços', 'Escritório contábil', 450, 20],
  ];
  for (let m = -12; m <= 1; m++) {
    const ref = new Date(hoje.getFullYear(), hoje.getMonth() + m, 1);
    const ym = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
    for (const [d, c, f, v, dia] of fixas) {
      const venc = `${ym}-${String(dia).padStart(2, '0')}`;
      const valor = c === 'Contas de consumo' ? Math.round(v * (0.85 + rnd() * 0.3) * 100) / 100 : v;
      const pago = venc < ymd(hoje) && !(m === 0 && rnd() < 0.35) ? venc : null;
      run(`INSERT INTO despesas (filial_id, descricao, categoria, fornecedor, valor, vencimento, pago_em, forma_pagamento)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?)`, d, c, f, valor, venc, pago, pago ? pick(['pix', 'boleto']) : null);
    }
    const compra = `${ym}-${String(int(3, 25)).padStart(2, '0')}`;
    const pagoC = compra < ymd(hoje) ? compra : null;
    run(`INSERT INTO despesas (filial_id, descricao, categoria, fornecedor, valor, vencimento, pago_em, forma_pagamento)
         VALUES (1, 'Reposição de produtos', 'Produtos', 'Distribuidora de cosméticos', ?, ?, ?, ?)`, int(600, 1400), compra, pagoC, pagoC ? 'boleto' : null);
  }

  // Itens das comandas de exemplo que ainda não têm itens
  const comandas = db.prepare('SELECT c.id FROM comandas c WHERE NOT EXISTS (SELECT 1 FROM comanda_itens i WHERE i.comanda_id = c.id)').all() as any[];
  for (const c of comandas) {
    run("INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit, profissional_id) VALUES (?, 'servico', 1, 'Corte Degradê', 1, 45, 1)", c.id);
    run("INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit) VALUES (?, 'produto', 4, 'Óleo para Barba 30ml', 1, 34.9)", c.id);
    run('UPDATE comandas SET total = 79.9 WHERE id = ?', c.id);
  }

  // Histórico de caixas fechados nos últimos dias
  for (let d = -6; d <= -1; d++) {
    const dia = addDays(hoje, d);
    if (dia.getDay() === 0) continue;
    const esperado = 200 + int(150, 700);
    const diff = pick([0, 0, 0, -5, 10, -20]);
    run(`INSERT INTO caixas (filial_id, aberto_em, aberto_por, saldo_inicial, fechado_em, fechado_por, saldo_esperado, saldo_informado)
         VALUES (1, ?, 'Administrador', 200, ?, 'Administrador', ?, ?)`, `${ymd(dia)}T08:00`, `${ymd(dia)}T20:05`, esperado, esperado + diff);
  }

  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_financeiro', '1')");
  db.exec('COMMIT');
}

/** Categorias financeiras e formas de pagamento que toda barbearia precisa ter para usar o Caixa e o Financeiro. */
export function cadastrosFinanceiros(db: DatabaseSync) {
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const id = (sql: string, ...p: any[]) => Number(run(sql, ...p).lastInsertRowid);
  // Categorias financeiras: primárias e subcategorias
  const cat: Record<string, number> = {};
  const primaria = (nome: string, tipo: string) => (cat[`${tipo}:${nome}`] = id('INSERT INTO categorias_financeiras (nome, tipo) VALUES (?, ?)', nome, tipo));
  const sub = (nome: string, pai: string, tipo: string) => (cat[`${tipo}:${pai}/${nome}`] = id('INSERT INTO categorias_financeiras (nome, pai_id, tipo) VALUES (?, ?, ?)', nome, cat[`${tipo}:${pai}`], tipo));
  for (const n of ['Comandas', 'Assinatura', 'Comissões', 'Outras receitas']) primaria(n, 'receber');
  for (const n of ['Aluguel', 'Contas de consumo', 'Produtos', 'Tecnologia', 'Serviços', 'Taxa', 'Comissões', 'Salários']) primaria(n, 'pagar');
  sub('Padrão', 'Comandas', 'receber');
  sub('Padrão', 'Assinatura', 'receber');
  sub('Vale', 'Comissões', 'receber');
  sub('Aluguel de cadeira', 'Outras receitas', 'receber');
  sub('Padrão', 'Taxa', 'pagar');
  sub('Cashback', 'Comissões', 'pagar');
  sub('Energia', 'Contas de consumo', 'pagar');
  sub('Água', 'Contas de consumo', 'pagar');
  sub('Internet', 'Contas de consumo', 'pagar');

  // Formas de pagamento de comanda e de despesa
  const fc: [string, string, string, number][] = [
    ['Dinheiro', 'dinheiro', 'avista', 0], ['Pix', 'pix', 'avista', 0], ['Cortesia', 'cortesia', 'avista', 0], ['Convênio', 'convenio', 'avista', 0],
    ['Outros', 'outros', 'avista', 0], ['Vale presente', 'vale_presente', 'avista', 0], ['Cartão de crédito', 'credito', 'aprazo', 3.49],
    ['Cartão de débito', 'debito', 'aprazo', 1.39], ['Cartão cadastrado', 'cartao_cadastrado', 'aprazo', 3.49], ['Navalha Pay', 'navalha_pay', 'aprazo', 2.49],
  ];
  for (const [n, k, p, t] of fc) run("INSERT INTO formas_pagamento (nome, uso, chave, prazo, taxa_pct) VALUES (?, 'comanda', ?, ?, ?)", n, k, p, t);
  const fd: Record<string, number> = {};
  for (const [n, k] of [['PIX', 'pix'], ['Dinheiro', 'dinheiro'], ['Cartão de crédito PJ', 'credito'], ['Cartão de crédito PF', 'credito_pf'], ['Boleto', 'boleto']])
    fd[k] = id("INSERT INTO formas_pagamento (nome, uso, chave) VALUES (?, 'despesa', ?)", n, k);

  return { cat, fd };
}

/** Cadastros financeiros (categorias, contas, formas) e contas a pagar/receber no modelo novo. */
export function seedMovimentacoes(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_movimentacoes'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const id = (sql: string, ...p: any[]) => Number(run(sql, ...p).lastInsertRowid);
  db.exec('BEGIN');
  const { cat, fd } = cadastrosFinanceiros(db);

  // Contas bancárias (fictícias)
  const nubank = id("INSERT INTO contas_bancarias (nome, banco, agencia, conta, tipo_conta) VALUES ('Nubank', '260 - NUBANK', '0001', '1234567-8', 'Conta corrente')");
  const stone = id("INSERT INTO contas_bancarias (nome, banco, agencia, conta, tipo_conta) VALUES ('STONE', '000 - Outros', '0001', '998877-1', 'Conta corrente')");

  // Despesas antigas viram contas a pagar
  const mapa: Record<string, string> = { Aluguel: 'pagar:Aluguel', Produtos: 'pagar:Produtos', Tecnologia: 'pagar:Tecnologia', Serviços: 'pagar:Serviços' };
  const subMapa: Record<string, string> = { 'Energia elétrica': 'Energia', Água: 'Água', Internet: 'Internet' };
  for (const d of db.prepare('SELECT * FROM despesas ORDER BY id').all() as any[]) {
    const c = d.categoria === 'Contas de consumo' ? cat['pagar:Contas de consumo'] : cat[mapa[d.categoria] || 'pagar:Serviços'];
    const s = subMapa[d.descricao] ? cat[`pagar:Contas de consumo/${subMapa[d.descricao]}`] : null;
    run(`INSERT INTO movimentacoes (filial_id, tipo, descricao, valor, valor_final, categoria_id, subcategoria_id, observacoes, forma_id, conta_id, vencimento, pago_em, caixa_id)
         VALUES (?, 'pagar', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, d.filial_id, d.descricao, d.valor, d.valor, c, s, d.observacao,
      fd[d.forma_pagamento] || fd.boleto, nubank, d.vencimento, d.pago_em, d.caixa_id);
  }
  // Comissões dos profissionais e taxas da maquininha
  const hoje = new Date();
  for (let m = -3; m <= 0; m++) {
    const ref = new Date(hoje.getFullYear(), hoje.getMonth() + m, 1);
    const ym = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
    for (const venc of [`${ym}-15`, `${ym}-28`]) {
      const v = int(1800, 3200);
      const pago = venc < ymd(hoje) ? venc : null;
      run(`INSERT INTO movimentacoes (filial_id, tipo, descricao, valor, valor_final, categoria_id, forma_id, conta_id, vencimento, pago_em)
           VALUES (1, 'pagar', 'Comissões dos profissionais', ?, ?, ?, ?, ?, ?, ?)`, v, v, cat['pagar:Comissões'], fd.pix, stone, venc, pago);
    }
  }
  // Contas a receber manuais: aluguel de cadeira e vales
  for (let m = -2; m <= 1; m++) {
    const ref = new Date(hoje.getFullYear(), hoje.getMonth() + m, 10);
    const venc = ymd(ref);
    const pago = venc < ymd(hoje) && m < 0 ? venc : null;
    run(`INSERT INTO movimentacoes (filial_id, tipo, descricao, valor, valor_final, categoria_id, subcategoria_id, forma_id, conta_id, vencimento, pago_em)
         VALUES (1, 'receber', 'Aluguel de cadeira – barbeiro parceiro', 900, 900, ?, ?, NULL, ?, ?, ?)`,
      cat['receber:Outras receitas'], cat['receber:Outras receitas/Aluguel de cadeira'], nubank, venc, pago);
  }
  run(`INSERT INTO movimentacoes (filial_id, tipo, descricao, valor, valor_final, categoria_id, subcategoria_id, conta_id, vencimento)
       VALUES (1, 'receber', 'Vale – Gilson Moura', 150, 150, ?, ?, ?, ?)`, cat['receber:Comissões'], cat['receber:Comissões/Vale'], stone, ymd(addDays(hoje, -3)));

  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_movimentacoes', '1')");
  db.exec('COMMIT');
}

/** Planos completos, pré-aprovações, pré-cancelamentos e saques de exemplo. Roda uma vez por banco. */
export function seedAssinaturas(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_assinaturas'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const all = (sql: string, ...p: any[]) => db.prepare(sql).all(...p) as any[];
  const hoje = new Date();
  db.exec('BEGIN');

  // Categorias de serviço e de produto
  run("UPDATE servicos SET categoria = CASE WHEN nome IN ('Sobrancelha', 'Penteado', 'Pezinho') THEN 'Serviços extras' ELSE 'Barbearia' END WHERE categoria IS NULL");
  run(`UPDATE produtos SET categoria = CASE WHEN nome LIKE 'Pente%' THEN 'Acessórios' WHEN nome LIKE 'Minoxidil%' OR nome LIKE 'Shampoo%' THEN 'Tratamento'
       ELSE 'Cosméticos' END WHERE categoria IS NULL`);

  // Regras dos planos
  const sv = (nome: string) => (db.prepare('SELECT id FROM servicos WHERE nome = ?').get(nome) as any)?.id;
  const profs = all('SELECT id FROM profissionais').map((p) => p.id);
  const regras = (servicos: [string, number, number][], dias: number[], catProd: [string, number][]) => JSON.stringify({
    catServicos: [], servicos: servicos.filter(([n]) => sv(n)).map(([n, desconto, gratuitos]) => ({ servico_id: sv(n), desconto, gratuitos })),
    profissionais: profs, dias, catProdutos: catProd.map(([categoria, desconto]) => ({ categoria, desconto })), produtos: [],
  });
  run('UPDATE planos SET regras = ?, max_simultaneos = 1, periodicidade_dias = 7, mais_vendido = 1, ordem = 1 WHERE id = 1',
    regras([['Corte Degradê', 100, 0], ['Corte Social', 100, 0], ['Sobrancelha', 50, 0]], [1, 2, 3, 4], [['Cosméticos', 10]]));
  run('UPDATE planos SET regras = ?, max_simultaneos = 2, periodicidade_dias = 7, mais_vendido = 1, ordem = 2 WHERE id = 2',
    regras([['Corte Degradê', 100, 0], ['Corte Social', 100, 0], ['Barba Completa', 100, 0], ['Cabelo e Barba', 100, 0]], [1, 2, 3, 4], [['Cosméticos', 15]]));
  run('UPDATE planos SET regras = ?, max_simultaneos = 2, taxa_cashback = 5, ordem = 3 WHERE id = 3',
    regras([['Corte Degradê', 100, 0], ['Corte Social', 100, 0], ['Barba Completa', 100, 0], ['Cabelo e Barba', 100, 0], ['Sobrancelha', 100, 0]], [0, 1, 2, 3, 4, 5, 6], [['Cosméticos', 20], ['Tratamento', 10]]));

  // Pré-aprovações: as assinaturas que deram erro viram registros de pré-aprovação com erro
  for (const a of all("SELECT * FROM assinaturas WHERE status = 'erro_pre_aprovacao'")) {
    run(`INSERT INTO pre_aprovacoes (cliente_id, plano_id, data_inicio, vendedor_id, status, motivo, criado_em) VALUES (?, ?, ?, ?, 'erro', ?, ?)`,
      a.cliente_id, a.plano_id, a.data_inicio, profs[a.id % profs.length], a.motivo_erro, `${a.data_inicio} 10:00:00`);
    run('DELETE FROM assinaturas WHERE id = ?', a.id);
  }
  const semPlano = all('SELECT id FROM clientes WHERE id NOT IN (SELECT cliente_id FROM assinaturas) AND id NOT IN (SELECT cliente_id FROM pre_aprovacoes) ORDER BY id');
  const extras: [string, number][] = [['sem_cartao', 1], ['aguardando_cartao', 2], ['aguardando_cartao', 1]];
  extras.forEach(([st, plano], i) => {
    const c = semPlano[i];
    if (!c) return;
    const d = ymd(addDays(hoje, -i - 1));
    run(`INSERT INTO pre_aprovacoes (cliente_id, plano_id, data_inicio, vendedor_id, status, link_enviado_em, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      c.id, plano, d, profs[i % profs.length], st, st === 'aguardando_cartao' ? `${d} 11:20:00` : null, `${d} 09:40:00`);
  });

  // Pré-cancelamentos: um agendado e um já processado
  const ativa = db.prepare("SELECT id FROM assinaturas WHERE status = 'ativa' ORDER BY id DESC LIMIT 1").get() as any;
  if (ativa) run("INSERT INTO pre_cancelamentos (assinatura_id, data_final, motivo, status) VALUES (?, ?, 'Mudança de cidade', 'aguardando')", ativa.id, ymd(addDays(hoje, 9)));
  const cancelada = db.prepare("SELECT id, cancelada_em FROM assinaturas WHERE status = 'cancelada' ORDER BY id LIMIT 1").get() as any;
  if (cancelada) run("INSERT INTO pre_cancelamentos (assinatura_id, data_final, motivo, status, criado_em) VALUES (?, ?, 'Financeiro', 'sucesso', ?)",
    cancelada.id, cancelada.cancelada_em, `${ymd(addDays(hoje, -40))} 15:10:00`);

  // Conta Navalha Pay: chave PIX fictícia e saques mensais do que liquidou em cada mês
  const chave = '12.345.678/0001-90';
  run("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('pix_chave', ?)", chave);
  db.exec('COMMIT');

  // Saques: um por mês, do líquido do mês anterior (o cálculo usa as assinaturas já gravadas)
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { liquidacoes, soma, TAXA_SAQUE } = require('./recebiveis');
  db.exec('BEGIN');
  for (let m = 11; m >= 1; m--) {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() - m, 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth() - m + 1, 0);
    const valor = soma(liquidacoes(db, ymd(ini), ymd(fim)));
    if (valor < 50) continue;
    const dia = new Date(fim.getFullYear(), fim.getMonth() + 1, int(1, 5));
    if (dia > hoje) continue;
    if (m === 4) run("INSERT INTO saques (criado_em, chave_pix, valor, taxa, status) VALUES (?, ?, ?, ?, 'estornado')", `${ymd(addDays(dia, -1))} 15:21:00`, chave, valor, TAXA_SAQUE);
    run("INSERT INTO saques (criado_em, chave_pix, valor, taxa, status) VALUES (?, ?, ?, ?, 'pago')", `${ymd(dia)} ${hm(int(8 * 60, 16 * 60))}:00`, chave, valor, TAXA_SAQUE);
  }
  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_assinaturas', '1')");
  db.exec('COMMIT');
}

/** Histórico de caixas e Bar/Cozinha: liga os recebimentos de exemplo dos caixas já fechados a comandas fictícias,
 *  com serviço e profissional, e acrescenta algumas vendas de produto (as do último caixa ficam por entregar). */
export function seedCaixas(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_caixas'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const all = (sql: string, ...p: any[]) => db.prepare(sql).all(...p) as any[];
  const caixas = all('SELECT * FROM caixas WHERE filial_id = 1 AND fechado_em IS NOT NULL ORDER BY aberto_em');
  const servicos = all('SELECT * FROM servicos');
  const produtos = all('SELECT * FROM produtos WHERE filial_id = 1');
  const profs = all('SELECT id FROM profissionais WHERE filial_id = 1').map((p) => p.id);
  const clientes = all('SELECT id FROM clientes').map((c) => c.id);
  if (!caixas.length || !servicos.length || !profs.length || !clientes.length) return;
  const operadores = ['Larissa', 'Bianca'];

  db.exec('BEGIN');
  caixas.forEach((cx, n) => {
    const dia = cx.aberto_em.slice(0, 10);
    const op = operadores[n % 2];
    run('UPDATE caixas SET aberto_por = ?, fechado_por = ? WHERE id = ?', op, op, cx.id);
    const txs = all("SELECT * FROM transacoes WHERE filial_id = 1 AND data = ? AND tipo = 'avulso' AND comanda_id IS NULL ORDER BY id", dia);
    const horas = txs.map(() => int(9 * 60, 19 * 60 + 30)).sort((a, b) => a - b);
    const ultimo = n === caixas.length - 1;
    txs.forEach((t, i) => {
      const quando = `${dia}T${hm(horas[i])}:${String(int(0, 59)).padStart(2, '0')}`;
      const sv = servicos.reduce((m, x) => (Math.abs(x.preco - t.valor) < Math.abs(m.preco - t.valor) ? x : m), servicos[0]);
      const prof = pick(profs);
      const c = run("INSERT INTO comandas (filial_id, cliente_id, data, status, total, forma_pagamento, fechada_em) VALUES (1, ?, ?, 'fechada', ?, ?, ?)",
        pick(clientes), dia, t.valor, t.forma_pagamento, quando);
      const cid = Number(c.lastInsertRowid);
      run("INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit, profissional_id, criado_em) VALUES (?, 'servico', ?, ?, 1, ?, ?, ?)",
        cid, sv.id, sv.nome, t.valor, prof, quando);
      run('UPDATE transacoes SET comanda_id = ?, caixa_id = ?, descricao = ? WHERE id = ?', cid, cx.id, `Comanda #${cid}`, t.id);
      // Uma em cada quatro comandas leva também um produto
      if (produtos.length && i % 4 === 1) {
        const pr = pick(produtos);
        const qtd = rnd() < 0.2 ? 2 : 1;
        run("INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit, profissional_id, criado_em, entregue_em) VALUES (?, 'produto', ?, ?, ?, ?, ?, ?, ?)",
          cid, pr.id, pr.nome, qtd, pr.preco, rnd() < 0.3 ? null : prof, quando, ultimo ? null : quando);
        const v = Math.round(qtd * pr.preco * 100) / 100;
        run("INSERT INTO transacoes (filial_id, data, valor, tipo, descricao, forma_pagamento, categoria, comanda_id, caixa_id) VALUES (1, ?, ?, 'avulso', ?, ?, 'Produtos', ?, ?)",
          dia, v, `Comanda #${cid}`, t.forma_pagamento, cid, cx.id);
        run('UPDATE comandas SET total = total + ? WHERE id = ?', v, cid);
      }
    });
  });
  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_caixas', '1')");
  db.exec('COMMIT');
}

/** Gestão: dados completos dos clientes, custo/recompra, estoque, bloqueios e histórico de auditoria. Tudo fictício. */
export function seedGestao(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_gestao'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const all = (sql: string, ...p: any[]) => db.prepare(sql).all(...p) as any[];
  const hoje = new Date();
  const agora = `${ymd(hoje)}T${hm(hoje.getHours() * 60 + hoje.getMinutes())}:00`;
  const iso = (d: Date) => `${ymd(d)}T${hm(d.getHours() * 60 + d.getMinutes())}:${String(d.getSeconds()).padStart(2, '0')}`;
  const doIso = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)), Number(s.slice(11, 13) || 0), Number(s.slice(14, 16) || 0));
  const usuarios = ['Administrador', 'Larissa', 'Bianca'];
  db.exec('BEGIN');

  // Clientes: como conheceu, nascimento e endereço fictícios
  const origens = ['Instagram', 'Indicação', 'Google', 'Fachada da loja', 'Facebook', 'Panfleto', 'Site', 'Eventos', 'Cortesia'];
  const bairros = ['Centro', 'Jardim das Flores', 'Vila Nova', 'Boa Vista', 'Santa Luzia', 'Parque Verde'];
  for (const c of all('SELECT id FROM clientes WHERE como_conheceu IS NULL')) {
    const nasc = new Date(int(1965, 2006), int(0, 11), int(1, 28));
    run(`UPDATE clientes SET como_conheceu = ?, data_nascimento = ?, cidade = ?, uf = 'BA', bairro = ?, cep = ?, logradouro = ?, numero = ? WHERE id = ?`,
      pick(origens), ymd(nasc), 'Cidade Exemplo', pick(bairros), `40${int(100, 999)}-${int(100, 999)}`, `Rua Exemplo ${int(1, 90)}`, String(int(1, 999)), c.id);
  }
  run("UPDATE clientes SET notas = 'Prefere máquina 2 nas laterais.', lembrar_notas = 1 WHERE id = (SELECT MIN(id) FROM clientes)");
  for (const c of all('SELECT id, nome FROM clientes WHERE email IS NULL'))
    run('UPDATE clientes SET email = ? WHERE id = ?', `${c.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '.')}${c.id}@exemplo.com`, c.id);

  // Custo dos produtos e prazos de recompra
  const recompraProduto: Record<string, number> = { Pomada: 30, Cera: 30, Gel: 30, Óleo: 45, Balm: 45, Shampoo: 40, Leave: 40, Minoxidil: 30 };
  for (const p of all('SELECT id, nome, preco FROM produtos')) {
    const chave = Object.keys(recompraProduto).find((k) => p.nome.startsWith(k));
    run('UPDATE produtos SET custo = ?, recompra_dias = ? WHERE id = ?', Math.round(p.preco * 0.55 * 100) / 100, chave ? recompraProduto[chave] : null, p.id);
  }
  const recompraServico: Record<string, number> = { 'Corte Degradê': 21, 'Corte Social': 30, 'Barba Completa': 15, 'Cabelo e Barba': 21, 'Corte Infantil': 30, Pezinho: 10 };
  for (const s of all('SELECT id, nome FROM servicos')) run('UPDATE servicos SET recompra_dias = ? WHERE id = ?', recompraServico[s.nome] ?? null, s.id);

  // Estoque: compras dos últimos 60 dias e alguns ajustes; corrige estoques negativos com uma reposição
  const produtos = all('SELECT * FROM produtos');
  for (const p of produtos) {
    const custo = Math.round(p.preco * 0.55 * 100) / 100;
    for (let k = 0; k < int(1, 3); k++) {
      const quando = iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - int(5, 60), int(9, 17), int(0, 59), int(0, 59)));
      run("INSERT INTO estoque_movimentos (produto_id, filial_id, tipo, quantidade, custo_unit, observacao, criado_em, atualizado_em) VALUES (?, ?, 'entrada', ?, ?, ?, ?, ?)",
        p.id, p.filial_id, int(6, 24), custo, pick([null, 'Compra fornecedor', 'Reposição mensal']), quando.replace('T', ' '), quando.replace('T', ' '));
    }
    if (rnd() < 0.3) {
      const quando = iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - int(1, 20), int(9, 17), int(0, 59)));
      run("INSERT INTO estoque_movimentos (produto_id, filial_id, tipo, quantidade, custo_unit, observacao, criado_em, atualizado_em) VALUES (?, ?, 'saida', ?, ?, ?, ?, ?)",
        p.id, p.filial_id, int(1, 3), custo, pick(['Avaria', 'Uso interno', 'Vencido']), quando.replace('T', ' '), quando.replace('T', ' '));
    }
    if (p.estoque_atual < 0) {
      const q = -p.estoque_atual + int(8, 15);
      const quando = iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1, 10, int(0, 59)));
      run("INSERT INTO estoque_movimentos (produto_id, filial_id, tipo, quantidade, custo_unit, observacao, criado_em, atualizado_em) VALUES (?, ?, 'entrada', ?, ?, 'Reposição', ?, ?)",
        p.id, p.filial_id, q, custo, quando.replace('T', ' '), quando.replace('T', ' '));
      run('UPDATE produtos SET estoque_atual = estoque_atual + ? WHERE id = ?', q, p.id);
    }
  }

  // Clientes bloqueados
  const cli = all('SELECT id FROM clientes ORDER BY id DESC LIMIT 2');
  if (cli[0]) run('INSERT INTO cliente_bloqueios (cliente_id, fim, motivo) VALUES (?, ?, ?)', cli[0].id, `${ymd(addDays(hoje, 15))}T23:59:00`, 'Faltou 3 vezes sem avisar');
  if (cli[1]) run('INSERT INTO cliente_bloqueios (cliente_id, fim, motivo) VALUES (?, ?, ?)', cli[1].id, `${ymd(addDays(hoje, 45))}T23:59:00`, 'Pagamento pendente');

  // Auditoria: criação e mudanças de status dos agendamentos
  const NOME_STATUS: Record<string, string> = { agendado: 'Agendado', chegou: 'Chegou', faltou: 'Faltou', finalizado: 'Finalizado' };
  const aud = db.prepare(`INSERT INTO auditoria (entidade, entidade_id, ref_nome, ref_data, ref_extra, usuario, operacao, data, campo, antigo, novo)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const a of all('SELECT a.*, c.nome cliente FROM agendamentos a JOIN clientes c ON c.id = a.cliente_id')) {
    const ini = doIso(a.inicio);
    let criado = new Date(ini.getTime() - int(60, 72 * 60) * 60000);
    if (criado > hoje) criado = new Date(hoje.getTime() - int(10, 600) * 60000);
    const u = pick(usuarios);
    aud.run('agendamento', a.id, a.cliente, a.inicio, null, u, 'Criação', iso(criado).replace('T', ' '), null, null, null);
    if (a.status !== 'agendado' && a.inicio < agora) {
      const fim = doIso(a.fim);
      let mudou = new Date(fim.getTime() + int(2, 40) * 60000);
      if (mudou > hoje) mudou = hoje;
      aud.run('agendamento', a.id, a.cliente, a.inicio, null, u, 'Alteração', iso(mudou).replace('T', ' '), 'Status', 'Agendado', NOME_STATUS[a.status]);
    }
  }
  for (const b of all('SELECT b.*, p.nome profissional FROM bloqueios b JOIN profissionais p ON p.id = b.profissional_id')) {
    const criado = new Date(doIso(b.inicio).getTime() - int(1, 7) * 86400000);
    aud.run('bloqueio', b.id, b.profissional, b.inicio, b.motivo, 'Administrador', 'Criação', iso(criado > hoje ? hoje : criado).replace('T', ' '), null, null, null);
  }
  for (const a of all(`SELECT a.*, c.nome cliente, p.nome plano FROM assinaturas a JOIN clientes c ON c.id = a.cliente_id JOIN planos p ON p.id = a.plano_id
                       WHERE a.data_inicio >= ? OR a.cancelada_em >= ?`, ymd(addDays(hoje, -90)), ymd(addDays(hoje, -90)))) {
    if (a.data_inicio >= ymd(addDays(hoje, -90)) && a.data_inicio <= ymd(hoje))
      aud.run('assinatura', a.id, a.cliente, `${a.data_inicio}T10:00`, a.plano, pick(usuarios), 'Criação', `${a.data_inicio} ${hm(int(9 * 60, 18 * 60))}:00`, null, null, null);
    if (a.status === 'cancelada' && a.cancelada_em && a.cancelada_em <= ymd(hoje))
      aud.run('assinatura', a.id, a.cliente, `${a.cancelada_em}T10:00`, a.plano, pick(usuarios), 'Alteração', `${a.cancelada_em} ${hm(int(9 * 60, 18 * 60))}:00`, 'Status', 'Ativa', 'Cancelada');
  }

  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_gestao', '1')");
  db.exec('COMMIT');
}

/** Inteligência: 90 dias de histórico (comandas, agendamentos de avulsos e de assinantes), avaliações,
 *  lista de espera, documentos dos profissionais e históricos do pote. Tudo fictício. */
export function seedInteligencia(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_inteligencia'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const all = (sql: string, ...p: any[]) => db.prepare(sql).all(...p) as any[];
  const hoje = new Date();
  const servicos = all('SELECT * FROM servicos');
  const produtos = all('SELECT * FROM produtos WHERE filial_id = 1');
  const profs = all('SELECT id FROM profissionais WHERE filial_id = 1 AND ativo = 1').map((p) => p.id);
  const clientes = all('SELECT id FROM clientes').map((c) => c.id);
  if (!servicos.length || !profs.length || !clientes.length) return;
  const sv = (nome: string) => servicos.find((x) => x.nome === nome) || servicos[0];
  const primeiroAgendado = (all("SELECT MIN(substr(inicio, 1, 10)) d FROM agendamentos")[0]?.d) || ymd(hoje);
  const ini = addDays(hoje, -90);
  db.exec('BEGIN');

  // Ocupação por profissional/dia, para não sobrepor horários
  const ocup: Record<string, [number, number][]> = {};
  const livre = (prof: number, dia: string, a: number, b: number) => !(ocup[`${prof}|${dia}`] || []).some(([x, y]) => a < y && b > x);
  const marcar = (prof: number, dia: string, a: number, b: number) => (ocup[`${prof}|${dia}`] ||= []).push([a, b]);
  const encaixar = (dia: string, dur: number, preferido?: number): [number, number] | null => {
    for (let t = 0; t < 30; t++) {
      // Mais movimento de manhã e no fim da tarde
      const h = rnd() < 0.55 ? int(8 * 6, 11 * 6) : int(13 * 6, 19 * 6 + 2);
      const a = h * 10, b = a + dur;
      const ordem = preferido ? [preferido] : [...profs].sort(() => rnd() - 0.5);
      for (const p of ordem) if (livre(p, dia, a, b)) { marcar(p, dia, a, b); return [p, a]; }
    }
    return null;
  };
  const insAg = db.prepare(`INSERT INTO agendamentos (filial_id, profissional_id, cliente_id, servicos, inicio, fim, status, com_plano, origem, sem_preferencia, criado_em)
                            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const criadoAntes = (dia: string, min: number) => {
    const d = new Date(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)), Math.floor(min / 60), min % 60);
    d.setMinutes(d.getMinutes() - int(60, 5 * 24 * 60));
    return `${ymd(d)} ${hm(d.getHours() * 60 + d.getMinutes())}:00`;
  };

  for (let d = new Date(ini); ymd(d) < primeiroAgendado; d = addDays(d, 1)) {
    const dia = ymd(d);
    // Avulsos: cada transação de serviço sem comanda vira comanda fechada + agendamento finalizado
    const txs = all("SELECT * FROM transacoes WHERE filial_id = 1 AND data = ? AND tipo = 'avulso' AND categoria = 'Serviços' AND comanda_id IS NULL ORDER BY id", dia);
    txs.forEach((t, i) => {
      const s = servicos.reduce((m, x) => (Math.abs(x.preco - t.valor) < Math.abs(m.preco - t.valor) ? x : m), servicos[0]);
      const slot = encaixar(dia, s.duracao_min);
      if (!slot) return;
      const [prof, a] = slot;
      const cli = pick(clientes);
      const quando = `${dia}T${hm(a + s.duracao_min)}:${String(int(0, 59)).padStart(2, '0')}`;
      insAg.run(prof, cli, s.nome, `${dia}T${hm(a)}`, `${dia}T${hm(a + s.duracao_min)}`, 'finalizado', 0, rnd() < 0.3 ? 'app' : 'recepcao', rnd() < 0.15 ? 1 : 0, criadoAntes(dia, a));
      const c = run("INSERT INTO comandas (filial_id, cliente_id, data, status, total, forma_pagamento, fechada_em) VALUES (1, ?, ?, 'fechada', ?, ?, ?)",
        cli, dia, t.valor, t.forma_pagamento, quando);
      const cid = Number(c.lastInsertRowid);
      run("INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit, profissional_id, criado_em) VALUES (?, 'servico', ?, ?, 1, ?, ?, ?)",
        cid, s.id, s.nome, t.valor, prof, quando);
      run('UPDATE transacoes SET comanda_id = ?, descricao = ? WHERE id = ?', cid, `Comanda #${cid}`, t.id);
      if (produtos.length && i % 5 === 2) {
        const pr = pick(produtos);
        const qtd = rnd() < 0.2 ? 2 : 1;
        run("INSERT INTO comanda_itens (comanda_id, tipo, ref_id, descricao, qtd, valor_unit, profissional_id, criado_em, entregue_em) VALUES (?, 'produto', ?, ?, ?, ?, ?, ?, ?)",
          cid, pr.id, pr.nome, qtd, pr.preco, rnd() < 0.3 ? null : prof, quando, quando);
        const v = Math.round(qtd * pr.preco * 100) / 100;
        run("INSERT INTO transacoes (filial_id, data, valor, tipo, descricao, forma_pagamento, categoria, comanda_id) VALUES (1, ?, ?, 'avulso', ?, ?, 'Produtos', ?)",
          dia, v, `Comanda #${cid}`, t.forma_pagamento, cid);
        run('UPDATE comandas SET total = total + ? WHERE id = ?', v, cid);
      }
    });
    // Alguns clientes faltam
    for (let k = 0; k < int(0, 2); k++) {
      const s = sv('Corte Degradê');
      const slot = encaixar(dia, s.duracao_min);
      if (slot) insAg.run(slot[0], pick(clientes), s.nome, `${dia}T${hm(slot[1])}`, `${dia}T${hm(slot[1] + s.duracao_min)}`, 'faltou', 0, rnd() < 0.4 ? 'app' : 'recepcao', 0, criadoAntes(dia, slot[1]));
    }
  }

  // Assinantes: visitas a cada 6–12 dias, finalizadas com plano (geram as fichas do pote)
  const assin = all("SELECT a.*, p.nome plano FROM assinaturas a JOIN planos p ON p.id = a.plano_id WHERE a.status IN ('ativa', 'inadimplente')");
  for (const a of assin) {
    const preferido = rnd() < 0.7 ? pick(profs) : undefined;
    let d = addDays(ini, int(0, 8));
    while (ymd(d) < primeiroAgendado) {
      const dia = ymd(d);
      if (dia >= a.data_inicio && d.getDay() !== 0) {
        const nome = a.plano_id === 1 ? 'Corte Degradê' : a.plano_id === 2 ? 'Cabelo e Barba' : pick(['Corte Degradê', 'Cabelo e Barba', 'Barba Completa']);
        const s = sv(nome);
        const slot = encaixar(dia, s.duracao_min, preferido) || encaixar(dia, s.duracao_min);
        if (slot) insAg.run(slot[0], a.cliente_id, s.nome, `${dia}T${hm(slot[1])}`, `${dia}T${hm(slot[1] + s.duracao_min)}`, rnd() < 0.05 ? 'faltou' : 'finalizado', 1,
          rnd() < 0.55 ? 'app' : 'recepcao', preferido ? 0 : 1, criadoAntes(dia, slot[1]));
      }
      d = addDays(d, int(6, 12));
    }
  }
  run("UPDATE agendamentos SET criado_em = substr(inicio, 1, 10) || ' 08:00:00' WHERE criado_em IS NULL");
  run("UPDATE agendamentos SET origem = 'app' WHERE origem = 'recepcao' AND id % 3 = 0 AND criado_em >= ?", ymd(addDays(hoje, -7)));

  // Assinaturas: quem vendeu e motivo dos cancelamentos
  const motivos = ['Financeiro', 'Disponibilidade de horário', 'Frequência', 'Mudança de bairro', 'Mudança de cidade', 'Não quis informar', 'Reajuste', 'Insatisfação com o atendimento'];
  for (const a of all('SELECT id, status FROM assinaturas')) {
    run('UPDATE assinaturas SET vendedor_id = ? WHERE id = ? AND vendedor_id IS NULL', rnd() < 0.45 ? null : pick(profs), a.id);
    if (a.status === 'cancelada') run('UPDATE assinaturas SET motivo_cancelamento = COALESCE(motivo_cancelamento, ?) WHERE id = ?', pick(motivos), a.id);
  }
  run(`UPDATE assinaturas SET motivo_cancelamento = (SELECT pc.motivo FROM pre_cancelamentos pc WHERE pc.assinatura_id = assinaturas.id)
       WHERE status = 'cancelada' AND EXISTS (SELECT 1 FROM pre_cancelamentos pc WHERE pc.assinatura_id = assinaturas.id)`);

  // Avaliações depois do atendimento
  const comentarios = [null, null, null, 'Atendimento excelente!', 'Muito bom, voltarei.', 'Pontual e caprichoso.', 'Gostei do corte.', 'Demorou um pouco para começar.', 'Ambiente top.'];
  for (const a of all("SELECT * FROM agendamentos WHERE status = 'finalizado' AND inicio < ?", `${ymd(hoje)}T00:00`)) {
    if (rnd() > 0.35) continue;
    const x = rnd();
    const nota = x < 0.62 ? 5 : x < 0.87 ? 4 : x < 0.96 ? 3 : x < 0.98 ? 2 : 1;
    run('INSERT INTO avaliacoes (agendamento_id, cliente_id, profissional_id, filial_id, nota, comentario, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      a.id, a.cliente_id, a.profissional_id, a.filial_id, nota, nota <= 3 ? pick(['Demorou um pouco para começar.', 'Poderia ter caprichado mais na barba.']) : pick(comentarios),
      a.fim.replace('T', ' ') + ':00');
  }

  // Lista de espera do plano mais procurado
  const semPlano = all("SELECT id FROM clientes WHERE id NOT IN (SELECT cliente_id FROM assinaturas WHERE status <> 'cancelada') LIMIT 30").map((c) => c.id);
  for (let k = 0; k < 4 && semPlano.length; k++)
    run('INSERT INTO lista_espera_planos (cliente_id, plano_id, criado_em) VALUES (?, 3, ?)', semPlano.splice(int(0, semPlano.length - 1), 1)[0], `${ymd(addDays(hoje, -int(2, 40)))} 1${int(0, 8)}:${int(10, 59)}:00`);

  // Documentos dos profissionais
  for (const p of all('SELECT * FROM profissionais')) {
    const env = ymd(addDays(hoje, -int(30, 400)));
    run("INSERT INTO profissional_documentos (profissional_id, nome, tipo, enviado_em, validade, status) VALUES (?, 'Documento de identidade', 'Identidade', ?, NULL, 'valido')", p.id, env);
    run("INSERT INTO profissional_documentos (profissional_id, nome, tipo, enviado_em, validade, status) VALUES (?, 'Comprovante de residência', 'Endereço', ?, NULL, 'valido')", p.id, env);
    if (p.contrato_status === 'valido')
      run("INSERT INTO profissional_documentos (profissional_id, nome, tipo, enviado_em, validade, status) VALUES (?, 'Contrato de parceria', 'Contrato', ?, ?, 'valido')", p.id, env, p.contrato_vence);
  }

  // Históricos do pote dos três últimos meses fechados
  for (let m = 3; m >= 1; m--) {
    const de = ymd(new Date(hoje.getFullYear(), hoje.getMonth() - m, 1));
    const ate = ymd(new Date(hoje.getFullYear(), hoje.getMonth() - m + 1, 0));
    const rot = new Date(hoje.getFullYear(), hoje.getMonth() - m, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const gerado = `${ymd(addDays(new Date(ate + 'T12:00'), 1))} 1${int(0, 8)}:${int(10, 59)}:00`;
    run(`INSERT INTO pote_historicos (de, ate, rotulo, pct, gerado_em, gerado_por, status, dados) VALUES (?, ?, ?, 40, ?, 'Administrador', 'fechado', ?)`,
      de, ate, rot.charAt(0).toUpperCase() + rot.slice(1), gerado, JSON.stringify(calcularPote(db, de, ate, 40)));
  }

  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_inteligencia', '1')");
  db.exec('COMMIT');
}

/** Liga cada mensalidade (transação de assinatura) a uma assinatura, para os relatórios saberem o cliente e o plano. */
export function ligarMensalidades(db: DatabaseSync) {
  const soltas = db.prepare("SELECT id, data FROM transacoes WHERE tipo = 'assinatura' AND assinatura_id IS NULL ORDER BY data, id").all() as any[];
  if (!soltas.length) return;
  const assin = db.prepare('SELECT id, data_inicio, cancelada_em FROM assinaturas ORDER BY id').all() as any[];
  if (!assin.length) return;
  const upd = db.prepare('UPDATE transacoes SET assinatura_id = ? WHERE id = ?');
  let i = 0;
  db.exec('BEGIN');
  for (const t of soltas) {
    const vivas = assin.filter((a) => a.data_inicio <= t.data && (!a.cancelada_em || a.cancelada_em >= t.data));
    const lista = vivas.length ? vivas : assin;
    upd.run(lista[i++ % lista.length].id, t.id);
  }
  db.exec('COMMIT');
}

/** Academia: trilhas e aulas próprias do Navalha (conteúdo fictício de demonstração, sem vídeos). */
export function seedAcademia(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_academia'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const hoje = new Date();
  const T: [string, string, string, string, string, string, number, number, number, [string, number][]][] = [
    ['Mesa do Dono', 'Mesa do Dono', 'Rafael Tavares', 'Assinatura, cultura e arquitetura de negócio.',
      'A Mesa do Dono é um encontro ao vivo a cada 15 dias, exclusivo para clientes Navalha. Sem palestra motivacional: números e decisões reais de quem opera clube de assinatura há anos. Quem senta aqui é dono.',
      '#0B1B4D', 1, 0, 0, [['Mesa do Dono 01 - Assinatura vale a pena?', 6346], ['Mesa do Dono 02 - Assinatura é desconto?', 7790], ['Mesa do Dono 03 - Assinatura fase 2, 3 e 4. Avançado!', 7663],
        ['Mesa do Dono 04 - Construção e Metas', 6956], ['Mesa do Dono 05 - Metas e Performance da Barbearia', 6356]]],
    ['Atendimento pelo WhatsApp', 'Atendimento', 'Juliana Prado', 'Atendimento e experiência do cliente.',
      'Todas as conversas com os seus clientes num só lugar: fila, etiquetas e respostas rápidas para não perder nenhum agendamento.',
      '#13235E', 0, 0, 0, [['Por que centralizar o WhatsApp', 420], ['Fila de atendimento', 540], ['Etiquetas e filtros', 480], ['Respostas rápidas', 390],
        ['Transferir conversa para a equipe', 450], ['Agendar direto da conversa', 600], ['Lembretes automáticos', 510], ['Recuperar cliente sumido', 660],
        ['Mensagens de aniversário', 360], ['Horário de atendimento', 300], ['Relatório de conversas', 420], ['Boas práticas da recepção', 640]]],
    ['Originais Navalha', 'Navalha', 'Rafael Tavares', 'Produto e estratégia.',
      'As funções que só o Navalha tem, explicadas por quem desenhou cada uma: Pote, Horários de pico, Termômetro e Metas.',
      '#101935', 0, 0, 0, [['O que é o Pote', 1080], ['Fichas e participação', 1140], ['Horários de pico na prática', 960], ['Termômetro: comparação com os pares', 1200],
        ['Metas por quinzena', 1320], ['Relatório de faturamento', 1260], ['Fechando o mês', 1600]]],
    ['Navalha: configurações', 'Sistema', 'Henrique Azevedo', 'Implantação e suporte.',
      'Do cadastro da filial ao primeiro fechamento de caixa: tudo o que você precisa configurar no Navalha, tela por tela.',
      '#E8EEFF', 0, 0, 0, Array.from({ length: 12 }, (_, i) => [[
        'Primeiro acesso', 'Cadastro de filiais', 'Profissionais e expediente', 'Serviços e preços', 'Produtos e estoque', 'Planos de assinatura',
        'Formas de pagamento', 'Contas bancárias', 'Abrindo o caixa', 'Comandas', 'Fechando o caixa', 'Comissões e pote'][i], 480 + i * 37] as [string, number])],
    ['Clube de assinatura - fase 1', 'Assinatura fase 1', 'Rafael Tavares', 'Assinatura, cultura e arquitetura de negócio.',
      'Recorrência que sustenta o mês e margem que paga a conta: como montar, precificar e vender o seu clube do zero.',
      '#7A0E1A', 0, 0, 0, Array.from({ length: 10 }, (_, i) => [[
        'Por que ter um clube', 'Quanto cobrar', 'Planos de entrada', 'Planos limitados', 'Plano ilimitado', 'Regras e horários', 'Contrato do plano',
        'Lançamento para a base', 'Metas de assinantes', 'Retenção e cancelamentos'][i], 900 + i * 61] as [string, number])],
    ['Navalha IA', 'Navalha IA', 'Lucas Pires', 'Automação e atendimento.',
      'Como a Navalha IA atende o WhatsApp, agenda, confirma e chama de volta quem parou de vir — e como acompanhar o que ela faz.',
      '#0E3A8A', 0, 0, 1, [['O que a IA faz por você', 600], ['Conectando o número', 540], ['Treinando com os seus serviços', 720], ['Acompanhando as conversas', 660]]],
    ['Vendas no balcão', 'Vendas', 'Marina Lopes', 'Vendas e treinamento de equipe.',
      'Produto na mão do cliente certo, na hora certa: roteiro simples para a equipe vender sem empurrar.',
      '#1F2937', 0, 0, 0, [['O momento da venda', 540], ['Conhecendo os produtos', 600], ['Recomendação na cadeira', 480], ['Objeções comuns', 570], ['Fechando a venda', 420], ['Metas de produto', 450]]],
    ['Vendendo assinatura', 'Vendas', 'Marina Lopes', 'Vendas e treinamento de equipe.',
      'Como a equipe apresenta o clube durante o atendimento e transforma cliente avulso em assinante.',
      '#312E81', 0, 0, 0, [['O cliente ideal do clube', 480], ['Apresentando os planos', 540], ['Quanto ele economiza', 420], ['Respondendo objeções', 600], ['Pós-venda', 360]]],
    ['Equipe que vende', 'Vendas', 'Marina Lopes', 'Vendas e treinamento de equipe.',
      'Rotina, metas e premiação para a equipe inteira vender mais todo mês.',
      '#3F1D5C', 0, 0, 0, [['Reunião de 10 minutos', 420], ['Meta individual', 480], ['Premiação justa', 510], ['Acompanhamento semanal', 450]]],
    ['Recepção nota 10', 'Treinamento de recepção', 'Juliana Prado', 'Atendimento e experiência do cliente.',
      'Da chegada ao pagamento: o padrão de atendimento da recepção, com roteiro e checklist.',
      '#0F3D3E', 0, 0, 0, Array.from({ length: 9 }, (_, i) => [[
        'Recebendo o cliente', 'Confirmação de horários', 'Encaixes e atrasos', 'Faltas', 'Comanda aberta', 'Pagamento', 'Indicações', 'Reclamações', 'Checklist do dia'][i], 360 + i * 23] as [string, number])],
    ['Navalha ao vivo', 'Navalha ao vivo', 'Equipe Navalha', 'Encontros abertos com o time.',
      'Encontros ao vivo com o time do Navalha para tirar dúvidas e mostrar novidades.',
      '#14532D', 1, 0, 0, [['Novidades de dezembro', 3600], ['Perguntas e respostas', 3300]]],
    ['Os 3 indicadores que todo dono precisa olhar', 'Gestão', 'Rafael Tavares', 'Assinatura, cultura e arquitetura de negócio.',
      'Conteúdo avulso: os três números da barbearia que mostram se o mês vai fechar bem.',
      '#1E3A8A', 0, 1, 1, [['Os 3 principais indicadores de uma barbearia', 2100]]],
  ];
  db.exec('BEGIN');
  T.forEach(([titulo, cat, autor, bio, desc, cor, aoVivo, avulso, bloq, aulas], i) => {
    const prox = aoVivo ? `${ymd(addDays(hoje, 3 + i))} 20:00` : null;
    const t = Number(run(`INSERT INTO academia_trilhas (titulo, categoria, autor, autor_bio, descricao, cor, ao_vivo, avulso, bloqueada, proxima_ao_vivo, ordem)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, titulo, cat, autor, bio, desc, cor, aoVivo, avulso, bloq, prox, i).lastInsertRowid);
    aulas.forEach(([a, d], k) => run('INSERT INTO academia_aulas (trilha_id, modulo, ordem, titulo, duracao_seg) VALUES (?, ?, ?, ?, ?)',
      t, aoVivo ? 'Primeira temporada' : 'Módulo 1', k + 1, a, d));
    // Avaliações de outras barbearias (fictícias)
    const n = int(8, 60);
    for (let k = 0; k < n; k++) run('INSERT INTO academia_avaliacoes (trilha_id, usuario_id, nota, criado_em) VALUES (?, NULL, ?, ?)',
      t, rnd() < 0.9 ? 5 : rnd() < 0.8 ? 4 : 3, `${ymd(addDays(hoje, -int(1, 200)))} 10:00:00`);
  });
  // Progresso: o administrador começou uma aula de vendas; dois profissionais estudando
  const aula = db.prepare("SELECT a.id, a.duracao_seg FROM academia_aulas a JOIN academia_trilhas t ON t.id = a.trilha_id WHERE t.titulo = 'Vendas no balcão' AND a.ordem = 2").get() as any;
  const agora = `${ymd(hoje)} 09:00:00`;
  if (aula) {
    run("INSERT INTO academia_progresso (pessoa, aula_id, segundos, concluida, atualizado_em) VALUES ('u:1', ?, 0, 1, ?)", aula.id - 1, agora);
    run("INSERT INTO academia_progresso (pessoa, aula_id, segundos, concluida, atualizado_em) VALUES ('u:1', ?, 33, 0, ?)", aula.id, agora);
  }
  const recepcao = db.prepare("SELECT a.id FROM academia_aulas a JOIN academia_trilhas t ON t.id = a.trilha_id WHERE t.titulo = 'Recepção nota 10' ORDER BY a.ordem LIMIT 3").all() as any[];
  for (const p of [1, 4]) recepcao.forEach((a, k) => run('INSERT INTO academia_progresso (pessoa, aula_id, segundos, concluida, atualizado_em) VALUES (?, ?, 0, 1, ?)',
    `p:${p}`, a.id, `${ymd(addDays(hoje, -k - p))} 14:00:00`));
  run("INSERT INTO academia_favoritos (usuario_id, trilha_id) SELECT 1, id FROM academia_trilhas WHERE titulo IN ('Mesa do Dono', 'Vendas no balcão')");
  run("INSERT INTO academia_curadoria (tipo, ref) VALUES ('categoria', 'Treinamento de recepção')");
  run("INSERT INTO academia_curadoria (tipo, ref) SELECT 'trilha', id FROM academia_trilhas WHERE titulo IN ('Vendas no balcão', 'Vendendo assinatura')");
  run("INSERT INTO configuracoes (chave, valor) VALUES ('academia_equipe', '1') ON CONFLICT(chave) DO NOTHING");
  const mesa = (db.prepare("SELECT id FROM academia_trilhas WHERE titulo = 'Mesa do Dono'").get() as any)?.id ?? null;
  run("INSERT INTO academia_eventos (titulo, descricao, trilha_id, inicio, duracao_min, inscrito) VALUES (?, ?, ?, ?, 120, 0)",
    'Mesa do Dono 06 - Fechando o ano no azul', 'Encontro ao vivo: como planejar janeiro com o clube cheio.', mesa, `${ymd(addDays(hoje, 9))} 20:00`);
  run("INSERT INTO academia_eventos (titulo, descricao, trilha_id, inicio, duracao_min, inscrito) VALUES (?, ?, ?, ?, 60, 1)",
    'Navalha ao vivo - Perguntas e respostas', 'Tire suas dúvidas sobre o sistema com o time do Navalha.', null, `${ymd(addDays(hoje, 2))} 19:00`);
  for (const [t, d] of [['Mesa do Dono 05 - Metas e Performance da Barbearia', -12], ['Navalha ao vivo - Novidades de dezembro', -20]] as [string, number][])
    run("INSERT INTO academia_eventos (titulo, descricao, trilha_id, inicio, duracao_min, inscrito) VALUES (?, ?, ?, ?, 90, 1)", t, 'Gravação disponível na trilha.', mesa, `${ymd(addDays(hoje, d))} 20:00`);
  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_academia', '1')");
  db.exec('COMMIT');
}

/** Marketing de demonstração: parceiros do clube com cupons e alguns usos, e uma promoção de serviço. Dados fictícios. */
export function seedMarketing(db: DatabaseSync) {
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_marketing'").get()) return;
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const agora = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const daqui = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const P: any[][] = [
    ['Café Grão Fino', '11222333000181', 'contato@graofino.test', '(71) 3333-1010', '40140110', 'Rua das Laranjeiras', 'Pelourinho', '25', null, 'BA', 'Gastronomia', 'Salvador', 1, 'graofino.cafe',
      [['Café + pão de queijo', 'NAVALHA10', 60, 'Café coado e pão de queijo com 10% para assinantes.', 10], ['Combo da manhã', 'MANHA15', 30, 'Combo do café da manhã com 15% de desconto.', 15]]],
    ['Academia Forma Viva', '44555666000172', 'recepcao@formaviva.test', '(71) 3333-2020', '41820020', 'Avenida Tancredo Neves', 'Caminho das Árvores', '1200', 'Sala 3', 'BA', 'Esportes', 'Salvador', 1, 'formaviva.academia',
      [['Matrícula sem taxa', 'FORMA0', 90, 'Isenção da taxa de matrícula no plano mensal.', 100]]],
    ['Lavanderia Bolha', '77888999000163', 'oi@lavbolha.test', '(71) 3333-3030', '41750000', 'Rua Professor Sabino Silva', 'Ondina', '88', null, 'BA', 'Limpeza', 'Salvador', 0, null,
      [['Lavagem de tênis', 'TENIS20', 45, 'Lavagem completa de tênis com 20% de desconto.', 20]]],
  ];
  const clientes = (db.prepare("SELECT DISTINCT cliente_id id FROM assinaturas WHERE status IN ('ativa', 'inadimplente') LIMIT 20").all() as any[]).map((c) => c.id);
  let k = 0;
  for (const [empresa, cnpj, email, tel, cep, end, bairro, num, comp, uf, cat, cidade, dest, insta, cupons] of P) {
    const pid = Number(run(`INSERT INTO clube_parceiros (empresa, cnpj, email, telefone, cep, endereco, bairro, numero, complemento, estado, categoria, cidade, destaque, ativo,
      instagram_usuario, instagram_link, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`, empresa, cnpj, email, tel, cep, end, bairro, num, comp, uf, cat, cidade, dest,
      insta, insta ? `https://www.instagram.com/${insta}` : null, agora).lastInsertRowid);
    for (const [nome, codigo, dias, desc, pct] of cupons) {
      const cid = Number(run('INSERT INTO clube_cupons (parceiro_id, nome, codigo, expira_em, descricao, pct) VALUES (?, ?, ?, ?, ?, ?)', pid, nome, codigo, daqui(dias), desc, pct).lastInsertRowid);
      for (let i = 0; i < 4 && clientes.length; i++) {
        const usado = new Date(Date.now() - (3 + ((k * 7) % 40)) * 86400000 - (k % 9) * 3600000).toISOString().slice(0, 19).replace('T', ' ');
        run('INSERT INTO clube_cupons_uso (cupom_id, cliente_id, usado_em, usuario) VALUES (?, ?, ?, ?)', cid, clientes[k++ % clientes.length], usado, 'Administrador');
      }
    }
  }
  const barba = db.prepare("SELECT id, preco FROM servicos WHERE nome LIKE 'Barba%' ORDER BY id LIMIT 1").get() as any;
  if (barba) run('INSERT INTO promocoes_servico (servico_id, valor_desconto, inicio, fim, dias, criado_em) VALUES (?, ?, ?, NULL, ?, ?)',
    barba.id, Math.min(10, Math.round(barba.preco * 0.2)), daqui(-10), '[2,3]', agora);
  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_marketing', '1')");
}
