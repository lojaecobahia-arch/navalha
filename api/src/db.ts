import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { AsyncLocalStorage } from 'node:async_hooks';
import * as fs from 'fs';
import * as path from 'path';
import { estruturaPlataforma, prepararPlataforma } from './plataforma-dados';
import { cadastrosFinanceiros, seed, seedAssinaturas, seedCaixas, seedInteligencia, ligarMensalidades, seedAcademia, seedMarketing, seedFinanceiro, seedGestao, seedMovimentacoes } from './seed-data';

import { agoraLocal } from './util';

export const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'barbearia.db');

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS filiais (id INTEGER PRIMARY KEY, nome TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS usuarios (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  senha_hash TEXT NOT NULL, papel TEXT NOT NULL DEFAULT 'admin');
CREATE TABLE IF NOT EXISTS profissionais (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, filial_id INTEGER NOT NULL,
  cor TEXT, ativo INTEGER NOT NULL DEFAULT 1, contrato_status TEXT NOT NULL DEFAULT 'pendente', contrato_vence TEXT,
  inicio_expediente TEXT NOT NULL DEFAULT '08:00', fim_expediente TEXT NOT NULL DEFAULT '20:00');
CREATE TABLE IF NOT EXISTS clientes (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, telefone TEXT, email TEXT,
  filial_id INTEGER, criado_em TEXT NOT NULL DEFAULT (date('now')));
CREATE TABLE IF NOT EXISTS servicos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, duracao_min INTEGER NOT NULL, preco REAL NOT NULL);
CREATE TABLE IF NOT EXISTS planos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, valor REAL NOT NULL, filial_id INTEGER, cor TEXT);
CREATE TABLE IF NOT EXISTS assinaturas (id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL, plano_id INTEGER NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'recorrente', valor REAL NOT NULL, valor_proxima_fatura REAL, data_inicio TEXT NOT NULL,
  dia_cobranca INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativa', motivo_erro TEXT, cancelada_em TEXT);
CREATE TABLE IF NOT EXISTS agendamentos (id INTEGER PRIMARY KEY, filial_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL,
  cliente_id INTEGER NOT NULL, servicos TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'agendado', com_plano INTEGER NOT NULL DEFAULT 0, observacao TEXT);
CREATE TABLE IF NOT EXISTS bloqueios (id INTEGER PRIMARY KEY, profissional_id INTEGER NOT NULL, inicio TEXT NOT NULL,
  fim TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT 'Não atende');
CREATE TABLE IF NOT EXISTS comandas (id INTEGER PRIMARY KEY, filial_id INTEGER NOT NULL, cliente_id INTEGER, data TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta', total REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS transacoes (id INTEGER PRIMARY KEY, filial_id INTEGER NOT NULL, data TEXT NOT NULL, valor REAL NOT NULL,
  tipo TEXT NOT NULL, descricao TEXT);
CREATE TABLE IF NOT EXISTS produtos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, filial_id INTEGER NOT NULL, preco REAL NOT NULL DEFAULT 0,
  estoque_atual INTEGER NOT NULL DEFAULT 0, estoque_minimo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS feriados (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, dia TEXT NOT NULL, filial_id INTEGER NOT NULL,
  inicio TEXT NOT NULL, fim TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS configuracoes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS comanda_itens (id INTEGER PRIMARY KEY, comanda_id INTEGER NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, ref_id INTEGER, descricao TEXT NOT NULL, qtd INTEGER NOT NULL DEFAULT 1, valor_unit REAL NOT NULL,
  profissional_id INTEGER);
CREATE TABLE IF NOT EXISTS caixas (id INTEGER PRIMARY KEY, filial_id INTEGER NOT NULL, aberto_em TEXT NOT NULL, aberto_por TEXT,
  saldo_inicial REAL NOT NULL DEFAULT 0, fechado_em TEXT, fechado_por TEXT, saldo_esperado REAL, saldo_informado REAL, observacao TEXT);
CREATE TABLE IF NOT EXISTS caixa_movimentos (id INTEGER PRIMARY KEY, caixa_id INTEGER NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL,
  motivo TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS despesas (id INTEGER PRIMARY KEY, filial_id INTEGER NOT NULL, descricao TEXT NOT NULL, categoria TEXT NOT NULL,
  fornecedor TEXT, valor REAL NOT NULL, vencimento TEXT NOT NULL, pago_em TEXT, forma_pagamento TEXT, caixa_id INTEGER, observacao TEXT);
CREATE TABLE IF NOT EXISTS categorias_financeiras (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, pai_id INTEGER, tipo TEXT NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS contas_bancarias (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, banco TEXT NOT NULL, agencia TEXT, conta TEXT,
  tipo_conta TEXT NOT NULL DEFAULT 'Conta corrente', ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS formas_pagamento (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, uso TEXT NOT NULL, chave TEXT, prazo TEXT NOT NULL DEFAULT 'avista',
  taxa_pct REAL NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS movimentacoes (id INTEGER PRIMARY KEY, filial_id INTEGER NOT NULL, tipo TEXT NOT NULL, descricao TEXT NOT NULL,
  valor REAL NOT NULL, desconto_pct REAL NOT NULL DEFAULT 0, juros_pct REAL NOT NULL DEFAULT 0, valor_final REAL NOT NULL,
  categoria_id INTEGER, subcategoria_id INTEGER, observacoes TEXT, condicao TEXT NOT NULL DEFAULT 'avista', parcela INTEGER NOT NULL DEFAULT 1,
  parcelas INTEGER NOT NULL DEFAULT 1, grupo TEXT, forma_id INTEGER, conta_id INTEGER, vencimento TEXT NOT NULL, pago_em TEXT,
  taxa REAL NOT NULL DEFAULT 0, caixa_id INTEGER, comanda_id INTEGER, criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS ix_mov_venc ON movimentacoes (tipo, vencimento);
CREATE TABLE IF NOT EXISTS pre_aprovacoes (id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL, plano_id INTEGER NOT NULL,
  data_inicio TEXT NOT NULL, vendedor_id INTEGER, status TEXT NOT NULL DEFAULT 'sem_cartao', motivo TEXT, assinatura_id INTEGER,
  link_enviado_em TEXT, criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS pre_cancelamentos (id INTEGER PRIMARY KEY, assinatura_id INTEGER NOT NULL, data_final TEXT NOT NULL,
  motivo TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'aguardando', obs TEXT, criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS saques (id INTEGER PRIMARY KEY, criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  chave_pix TEXT NOT NULL, valor REAL NOT NULL, taxa REAL NOT NULL, status TEXT NOT NULL DEFAULT 'em_analise');
CREATE TABLE IF NOT EXISTS cliente_bloqueios (id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL, fim TEXT NOT NULL, motivo TEXT,
  criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS estoque_movimentos (id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL, filial_id INTEGER NOT NULL,
  tipo TEXT NOT NULL, quantidade INTEGER NOT NULL, custo_unit REAL, observacao TEXT,
  criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')), atualizado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY, entidade TEXT NOT NULL, entidade_id INTEGER NOT NULL, ref_nome TEXT,
  ref_data TEXT, ref_extra TEXT, usuario TEXT, operacao TEXT NOT NULL, data TEXT NOT NULL, campo TEXT, antigo TEXT, novo TEXT);
CREATE INDEX IF NOT EXISTS ix_aud ON auditoria (entidade, ref_data);
CREATE TABLE IF NOT EXISTS comissao_fechamentos (id INTEGER PRIMARY KEY, de TEXT NOT NULL, ate TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'rascunho', criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')), criado_por TEXT,
  enviado_em TEXT, pote_receita REAL NOT NULL DEFAULT 0, pote_pct REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS comissao_linhas (id INTEGER PRIMARY KEY, fechamento_id INTEGER NOT NULL REFERENCES comissao_fechamentos(id) ON DELETE CASCADE,
  profissional_id INTEGER NOT NULL, servicos_base REAL NOT NULL DEFAULT 0, servicos REAL NOT NULL DEFAULT 0,
  produtos_base REAL NOT NULL DEFAULT 0, produtos REAL NOT NULL DEFAULT 0, fichas INTEGER NOT NULL DEFAULT 0, pote REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS comissao_ajustes (id INTEGER PRIMARY KEY, fechamento_id INTEGER NOT NULL REFERENCES comissao_fechamentos(id) ON DELETE CASCADE,
  profissional_id INTEGER NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, sai_de TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS avaliacoes (id INTEGER PRIMARY KEY, agendamento_id INTEGER, cliente_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL,
  filial_id INTEGER NOT NULL, nota INTEGER NOT NULL, comentario TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS lista_espera_planos (id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL, plano_id INTEGER NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS profissional_documentos (id INTEGER PRIMARY KEY, profissional_id INTEGER NOT NULL, nome TEXT NOT NULL,
  tipo TEXT NOT NULL, enviado_em TEXT NOT NULL, validade TEXT, status TEXT NOT NULL DEFAULT 'valido');
CREATE TABLE IF NOT EXISTS exportacoes (id INTEGER PRIMARY KEY, arquivo TEXT NOT NULL, de TEXT, ate TEXT, usuario TEXT,
  pedido_em TEXT NOT NULL, expira_em TEXT NOT NULL, situacao TEXT NOT NULL DEFAULT 'pronto', conteudo TEXT);
CREATE TABLE IF NOT EXISTS pote_historicos (id INTEGER PRIMARY KEY, de TEXT NOT NULL, ate TEXT NOT NULL, rotulo TEXT NOT NULL,
  pct REAL NOT NULL, gerado_em TEXT NOT NULL, gerado_por TEXT, atualizado_em TEXT, atualizado_por TEXT,
  versao INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'aberto', dados TEXT NOT NULL, ajustes TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS academia_trilhas (id INTEGER PRIMARY KEY, capa_url TEXT, publicada INTEGER NOT NULL DEFAULT 1, titulo TEXT NOT NULL, categoria TEXT NOT NULL, autor TEXT NOT NULL,
  autor_bio TEXT, descricao TEXT, cor TEXT NOT NULL DEFAULT '#1E3A8A', ao_vivo INTEGER NOT NULL DEFAULT 0, avulso INTEGER NOT NULL DEFAULT 0,
  bloqueada INTEGER NOT NULL DEFAULT 0, proxima_ao_vivo TEXT, ordem INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS academia_aulas (id INTEGER PRIMARY KEY, material_url TEXT, trilha_id INTEGER NOT NULL REFERENCES academia_trilhas(id) ON DELETE CASCADE,
  modulo TEXT NOT NULL, ordem INTEGER NOT NULL, titulo TEXT NOT NULL, duracao_seg INTEGER NOT NULL, video_url TEXT, resumo TEXT);
CREATE TABLE IF NOT EXISTS academia_progresso (pessoa TEXT NOT NULL, aula_id INTEGER NOT NULL, segundos INTEGER NOT NULL DEFAULT 0,
  concluida INTEGER NOT NULL DEFAULT 0, atualizado_em TEXT NOT NULL, PRIMARY KEY (pessoa, aula_id));
CREATE TABLE IF NOT EXISTS academia_favoritos (usuario_id INTEGER NOT NULL, trilha_id INTEGER NOT NULL, PRIMARY KEY (usuario_id, trilha_id));
CREATE TABLE IF NOT EXISTS academia_avaliacoes (id INTEGER PRIMARY KEY, trilha_id INTEGER NOT NULL, usuario_id INTEGER, nota INTEGER NOT NULL,
  comentario TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS academia_curadoria (tipo TEXT NOT NULL, ref TEXT NOT NULL, PRIMARY KEY (tipo, ref));
CREATE TABLE IF NOT EXISTS academia_eventos (id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, descricao TEXT, trilha_id INTEGER, inicio TEXT NOT NULL,
  duracao_min INTEGER NOT NULL DEFAULT 60, inscrito INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS mkt_banners (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, mobile_url TEXT, tablet_url TEXT, web_url TEXT, link TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clube_banners (id INTEGER PRIMARY KEY, arquivo TEXT NOT NULL, imagem_url TEXT NOT NULL, link TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clube_parceiros (id INTEGER PRIMARY KEY, empresa TEXT NOT NULL, cnpj TEXT NOT NULL, email TEXT NOT NULL, telefone TEXT NOT NULL,
  cep TEXT NOT NULL, endereco TEXT NOT NULL, bairro TEXT NOT NULL, numero TEXT NOT NULL, complemento TEXT, estado TEXT NOT NULL, categoria TEXT NOT NULL,
  cidade TEXT NOT NULL, destaque INTEGER NOT NULL DEFAULT 1, ativo INTEGER NOT NULL DEFAULT 1, site TEXT, facebook_usuario TEXT, facebook_link TEXT,
  instagram_usuario TEXT, instagram_link TEXT, logo_url TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clube_cupons (id INTEGER PRIMARY KEY, parceiro_id INTEGER NOT NULL, nome TEXT NOT NULL, codigo TEXT NOT NULL, expira_em TEXT NOT NULL,
  descricao TEXT NOT NULL, pct REAL NOT NULL, imagem_url TEXT);
CREATE TABLE IF NOT EXISTS clube_cupons_uso (id INTEGER PRIMARY KEY, cupom_id INTEGER NOT NULL, cliente_id INTEGER NOT NULL, usado_em TEXT NOT NULL, usuario TEXT);
CREATE TABLE IF NOT EXISTS promocoes_servico (id INTEGER PRIMARY KEY, servico_id INTEGER NOT NULL, valor_desconto REAL NOT NULL, inicio TEXT NOT NULL, fim TEXT,
  dias TEXT NOT NULL, criado_em TEXT NOT NULL);
`;

/** Alterações em bancos já existentes (colunas novas). Cada uma só roda se a coluna faltar. */
function migrar(db: DatabaseSync) {
  const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as any[]).map((c) => c.name);
  const add = (t: string, c: string, def: string) => { if (!cols(t).includes(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
  add('transacoes', 'forma_pagamento', 'TEXT');
  add('transacoes', 'categoria', 'TEXT');
  add('transacoes', 'comanda_id', 'INTEGER');
  add('transacoes', 'caixa_id', 'INTEGER');
  add('comandas', 'desconto', 'REAL NOT NULL DEFAULT 0');
  add('comandas', 'forma_pagamento', 'TEXT');
  add('comandas', 'fechada_em', 'TEXT');
  // Gorjeta: fica só na comanda, fora de `transacoes`, para não somar no faturamento nem na comissão
  add('comandas', 'gorjeta', 'REAL NOT NULL DEFAULT 0');
  add('comandas', 'gorjeta_forma', 'TEXT');
  add('comandas', 'gorjeta_prof_id', 'INTEGER');
  add('comanda_itens', 'cliente_id', 'INTEGER'); // cliente atendido; vazio = o cliente da comanda
  // Planos completos (tela Criar planos)
  for (const [c, d] of [['taxa_cashback', 'REAL'], ['qtde_disponivel', 'INTEGER'], ['bloqueio_dias', 'INTEGER'],
    ['max_simultaneos', 'INTEGER NOT NULL DEFAULT 1'], ['periodicidade_dias', 'INTEGER'], ['oculto', 'INTEGER NOT NULL DEFAULT 0'],
    ['mais_vendido', 'INTEGER NOT NULL DEFAULT 0'], ['ordem', 'INTEGER NOT NULL DEFAULT 0'], ['ativo', 'INTEGER NOT NULL DEFAULT 1'],
    ['contrato_nome', 'TEXT'], ['contrato', 'TEXT'], ['regras', 'TEXT'], ['criado_em', 'TEXT'], ['atualizado_em', 'TEXT']]) add('planos', c, d);
  db.exec("UPDATE planos SET criado_em = datetime('now','localtime','-200 days'), atualizado_em = datetime('now','localtime','-3 days') WHERE criado_em IS NULL");
  // Academia: capa enviada, rascunho/publicado e material de apoio (só se a tabela já existir)
  if (cols('academia_trilhas').length) { add('academia_trilhas', 'capa_url', 'TEXT'); add('academia_trilhas', 'publicada', 'INTEGER NOT NULL DEFAULT 1');
    add('academia_trilhas', 'empresa_id', 'INTEGER'); } // vazio = curso do criador, para todas as barbearias
  if (cols('academia_aulas').length) add('academia_aulas', 'material_url', 'TEXT');
  add('servicos', 'categoria', 'TEXT');
  add('produtos', 'categoria', 'TEXT');
  add('feriados', 'status', "TEXT NOT NULL DEFAULT 'aberto'"); // 'fechado' = a filial não atende no dia
  add('assinaturas', 'vendedor_id', 'INTEGER');
  // Cadastro completo de clientes
  for (const c of ['como_conheceu', 'senha_hash', 'data_nascimento', 'cpf', 'cep', 'logradouro', 'bairro', 'cidade', 'uf', 'numero',
    'complemento', 'notas', 'foto', 'atualizado_em']) add('clientes', c, 'TEXT');
  add('clientes', 'lembrar_notas', 'INTEGER NOT NULL DEFAULT 0');
  db.exec("UPDATE clientes SET atualizado_em = criado_em || ' 12:00' WHERE atualizado_em IS NULL");
  // Estoque, recompra e comissões
  add('produtos', 'custo', 'REAL');
  add('movimentacoes', 'comissao_id', 'INTEGER');
  add('comissao_linhas', 'clube', 'REAL NOT NULL DEFAULT 0'); // parte de `servicos` que veio de assinantes
  add('produtos', 'recompra_dias', 'INTEGER');
  add('servicos', 'recompra_dias', 'INTEGER');
  add('profissionais', 'comissao_servico_pct', 'REAL NOT NULL DEFAULT 50');
  add('profissionais', 'comissao_produto_pct', 'REAL NOT NULL DEFAULT 10');
  // Inteligência: origem do agendamento, preferência, fichas do pote e motivo do cancelamento
  add('agendamentos', 'origem', "TEXT NOT NULL DEFAULT 'recepcao'");
  add('agendamentos', 'sem_preferencia', 'INTEGER NOT NULL DEFAULT 0');
  add('agendamentos', 'criado_em', 'TEXT');
  add('agendamentos', 'confirmado', 'INTEGER NOT NULL DEFAULT 0');
  add('agendamentos', 'comanda_id', 'INTEGER');
  if (!cols('servicos').includes('fichas')) { add('servicos', 'fichas', 'INTEGER'); db.exec('UPDATE servicos SET fichas = duracao_min'); }
  add('assinaturas', 'motivo_cancelamento', 'TEXT');
  add('transacoes', 'assinatura_id', 'INTEGER');
  // Bar / Cozinha: quando o item foi lançado e quando foi entregue ao cliente
  if (!cols('comanda_itens').includes('entregue_em')) {
    add('comanda_itens', 'criado_em', 'TEXT');
    add('comanda_itens', 'entregue_em', 'TEXT');
    db.exec(`UPDATE comanda_itens SET criado_em = (SELECT COALESCE(c.fechada_em, c.data || 'T09:00') FROM comandas c WHERE c.id = comanda_id)`);
    db.exec(`UPDATE comanda_itens SET entregue_em = criado_em WHERE tipo = 'produto' AND comanda_id IN (SELECT id FROM comandas WHERE status = 'fechada')`);
  }
  // Desconto por item: o das comandas antigas era da comanda inteira, rateado pelo valor de cada item
  if (!cols('comanda_itens').includes('desconto')) {
    add('comanda_itens', 'desconto', 'REAL NOT NULL DEFAULT 0');
    db.exec(`UPDATE comanda_itens SET desconto = qtd * valor_unit * (SELECT c.desconto / c.total FROM comandas c WHERE c.id = comanda_id)
      WHERE comanda_id IN (SELECT id FROM comandas WHERE desconto > 0 AND total > 0)`);
  }
  db.exec(`INSERT INTO formas_pagamento (nome, uso, chave, prazo, taxa_pct) SELECT 'Cartão cadastrado', 'comanda', 'cartao_cadastrado', 'aprazo', taxa_pct
    FROM formas_pagamento WHERE uso = 'comanda' AND chave = 'credito' AND NOT EXISTS (SELECT 1 FROM formas_pagamento WHERE chave = 'cartao_cadastrado') LIMIT 1`);
}

/** Tabelas que valem para todas as barbearias. Todas as outras são de cada barbearia, no arquivo dela. */
const CENTRAIS = ['usuarios', 'sessoes', 'usuario_passkeys', 'usuario_contratos', 'plataforma_empresas', 'plataforma_modulos', 'plataforma_faturas', 'plataforma_solicitacoes',
  'indicacoes', 'indicacao_extrato', 'indicacao_codigos', 'academia_trilhas', 'academia_aulas', 'academia_eventos', 'academia_avaliacoes'];

/**
 * Cada barbearia que se cadastra tem o próprio arquivo em data/barbearias/<id>.db, com o banco central anexado:
 * as tabelas CENTRAIS não existem no arquivo dela, então as consultas a elas caem no central sem mudar o SQL.
 * A empresa 1 (esta instalação) usa o próprio banco central.
 */
@Injectable()
export class Db implements OnModuleInit {
  private central: DatabaseSync;
  // shortcut: as conexões ficam abertas; com mais de ~500 barbearias, fechar as menos usadas.
  private abertas = new Map<number, DatabaseSync>();
  private atual = new AsyncLocalStorage<number>();

  /** Barbearia da requisição em andamento. */
  get empresaId() { return this.atual.getStore() ?? 1; }
  get conn(): DatabaseSync { return this.conexao(this.empresaId); }

  /** Roda fn com os dados da barbearia informada. */
  na<T>(empresaId: number, fn: () => T): T {
    this.conexao(empresaId);
    return this.atual.run(empresaId, fn);
  }

  private arquivo(id: number) { return path.join(path.dirname(DB_FILE), 'barbearias', `${id}.db`); }

  private conexao(id: number) {
    if (id === 1) return this.central;
    const c = this.abertas.get(id);
    if (c) return c;
    // Sem o arquivo, falha: nunca responder com os dados de outra barbearia.
    if (!Number.isInteger(id) || !fs.existsSync(this.arquivo(id))) throw new NotFoundException('Barbearia não encontrada.');
    return this.abrir(id);
  }

  private abrir(id: number) {
    const db = new DatabaseSync(this.arquivo(id));
    try {
      db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
      db.exec(SCHEMA);
      migrar(db);
      estruturaPlataforma(db);
      for (const t of [...CENTRAIS].reverse()) db.exec(`DROP TABLE IF EXISTS main.${t}`);
      db.prepare('ATTACH DATABASE ? AS central').run(DB_FILE);
      const tabelas = (s: string) => (db.prepare(`SELECT name FROM ${s}.sqlite_master WHERE type = 'table'`).all() as any[]).map((r) => r.name as string);
      const dela = new Set(tabelas('main'));
      const vazam = tabelas('central').filter((t) => !dela.has(t) && !CENTRAIS.includes(t) && !t.startsWith('sqlite_'));
      if (vazam.length) throw new Error(`Tabelas só no banco central, ponha em SCHEMA ou em CENTRAIS: ${vazam.join(', ')}`);
    } catch (e) { db.close(); throw e; }
    this.abertas.set(id, db);
    return db;
  }

  /** Banco novo, sem clientes nem vendas: só a unidade, os grupos de acesso e os cadastros financeiros básicos. */
  criarBarbearia(id: number, d: { nome: string; telefone: string; email: string }) {
    fs.mkdirSync(path.dirname(this.arquivo(id)), { recursive: true });
    // Sobra de um backup central restaurado: guarda de lado, nunca apaga nem reaproveita dados de outra barbearia.
    const sobra = `${this.arquivo(id)}.antigo-${Date.now()}`;
    for (const s of ['', '-wal', '-shm']) if (fs.existsSync(this.arquivo(id) + s)) fs.renameSync(this.arquivo(id) + s, sobra + s);
    try {
      this.abrir(id);
      this.na(id, () => this.tx(() => {
        const cfg = (k: string, v: string) => this.run('INSERT INTO configuracoes (chave, valor) VALUES (?, ?)', k, v);
        const slug = d.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
        this.run('INSERT INTO filiais (id, nome) VALUES (1, ?)', d.nome);
        cfg('empresa_nome', d.nome);
        cfg('empresa_dados', JSON.stringify({ empresa: { razao: '', fantasia: d.nome, cnpj: '', telefone: d.telefone, email: d.email },
          app: { slug: `${slug || 'barbearia'}-${id}`, nome_clube: 'Clube de assinatura' } }));
        cfg('meta_ocupacao', '65');
        cfg('academia_equipe', '1');
        cadastrosFinanceiros(this.conn);
        this.run("INSERT INTO contas_bancarias (nome, banco) VALUES ('Conta principal', '000 - Outros')");
        const agora = agoraLocal();
        for (const [n, p] of [['Admin', ['*']], ['Recepção', ['agenda', 'caixa', 'assinaturas', 'gestao', 'bar']]] as const)
          this.run('INSERT INTO grupos_acesso (nome, permissoes, criado_em, atualizado_em) VALUES (?, ?, ?, ?)', n, JSON.stringify(p), agora, agora);
      }));
    } catch (e) { this.apagarBarbearia(id); throw e; }
  }

  apagarBarbearia(id: number) {
    if (id === 1) throw new Error('O banco central não pode ser apagado.');
    this.abertas.get(id)?.close();
    this.abertas.delete(id);
    for (const s of ['', '-wal', '-shm']) fs.rmSync(this.arquivo(id) + s, { force: true });
  }

  onModuleInit() {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const novo = !fs.existsSync(DB_FILE);
    this.central = new DatabaseSync(DB_FILE);
    this.conn.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.conn.exec(SCHEMA);
    migrar(this.conn);
    if (novo) seed(this.conn);
    seedFinanceiro(this.conn);
    seedMovimentacoes(this.conn);
    seedAssinaturas(this.conn);
    seedCaixas(this.conn);
    seedGestao(this.conn);
    seedInteligencia(this.conn);
    ligarMensalidades(this.conn);
    seedAcademia(this.conn);
    seedMarketing(this.conn);
    prepararPlataforma(this.conn);
  }

  all<T = any>(sql: string, ...params: any[]): T[] {
    return this.conn.prepare(sql).all(...params) as T[];
  }
  get<T = any>(sql: string, ...params: any[]): T | undefined {
    return this.conn.prepare(sql).get(...params) as T | undefined;
  }
  run(sql: string, ...params: any[]) {
    return this.conn.prepare(sql).run(...params);
  }
  tx<T>(fn: () => T): T {
    this.conn.exec('BEGIN');
    try {
      const r = fn();
      this.conn.exec('COMMIT');
      return r;
    } catch (e) {
      this.conn.exec('ROLLBACK');
      throw e;
    }
  }
}
