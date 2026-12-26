import { addDays, ymd } from './util';
import { DatabaseSync } from 'node:sqlite';
import * as bcrypt from 'bcryptjs';

/** Catálogo comercial da plataforma Navalha: o que cada plano libera. */
export type Modulo = { chave: string; nome: string; descricao: string; plano: 'start' | 'essential' | 'full'; em_breve?: boolean };

export const MODULOS: Modulo[] = [
  { chave: 'agenda', nome: 'Agenda', descricao: 'Agendamento por profissional, encaixe e bloqueio de horário.', plano: 'start' },
  { chave: 'caixa', nome: 'Caixa', descricao: 'Comanda, fechamento de turno, sangria e controle de estoque.', plano: 'start' },
  { chave: 'assinaturas', nome: 'Assinaturas', descricao: 'Planos, cobrança recorrente e Clube do Assinante.', plano: 'start' },
  { chave: 'marketing', nome: 'Marketing (promoções, banners, WhatsApp)', descricao: 'Promoções, banners e campanhas para a base.', plano: 'start' },
  { chave: 'dashboard', nome: 'Dashboard', descricao: 'Visão operacional da unidade em tempo real.', plano: 'start' },
  { chave: 'relatorios', nome: 'Relatórios', descricao: 'Exportações de faturamento, comissão e frequência.', plano: 'start' },
  { chave: 'academia', nome: 'Academia', descricao: 'Formação online e aula ao vivo toda semana.', plano: 'start' },
  { chave: 'clube', nome: 'Clube', descricao: 'Precificação de assinatura com base na sua capacidade.', plano: 'start' },
  { chave: 'financeiro', nome: 'Financeiro', descricao: 'Fluxo de caixa, contas a pagar e DRE da operação.', plano: 'start' },
  { chave: 'termometro', nome: 'Termômetro', descricao: 'Sua barbearia comparada com as parecidas, na cidade, no estado e no Brasil.', plano: 'start' },
  { chave: 'indicadores', nome: 'Indicadores', descricao: 'Retenção, ticket médio e quem parou de aparecer.', plano: 'essential' },
  { chave: 'margens', nome: 'Margens', descricao: 'Margem real por serviço e ponto de equilíbrio.', plano: 'essential' },
  { chave: 'carreira', nome: 'Carreira', descricao: 'Trilha de carreira com comissão por nível, metas e campanhas para a equipe.', plano: 'essential' },
  { chave: 'metas', nome: 'Metas', descricao: 'Meta do mês por unidade, dividida em quinzenas, com o ritmo do dia.', plano: 'essential' },
  { chave: 'uso', nome: 'Uso do clube', descricao: 'Frequência de visita por assinante e o que cada um consumiu.', plano: 'full' },
  { chave: 'reajuste', nome: 'Reajuste', descricao: 'Simule o reajuste dos seus planos e veja o impacto antes de decidir.', plano: 'full' },
  { chave: 'previsao', nome: 'Previsão', descricao: 'LTV, corte e projeção de base assinante.', plano: 'full', em_breve: true },
  { chave: 'aovivo', nome: 'Ao vivo', descricao: 'A operação ao vivo, da semana e do mês, por unidade e por profissional.', plano: 'full' },
];

export const ADDONS = [
  { chave: 'ia', nome: 'Navalha IA', area: 'Inteligência artificial', descricao: 'Economize custos de recepção: a Navalha IA agenda horários, envia lembretes e confirmações, cuida de alterações e cancelamentos, recupera clientes sumidos e coleta feedbacks e avaliações no Google.', preco: 199 },
  { chave: 'campanhas', nome: 'Campanhas', area: 'Atendimento', descricao: 'Atendimento dos seus clientes pelo WhatsApp, com fila, histórico de contatos, disparos e métricas.', preco: 149 },
  { chave: 'nf', nome: 'Navalha NF', area: 'Nota fiscal', descricao: 'Emissão de nota fiscal automática e ilimitada, integrada ao caixa. Regularize a operação sem digitar nota a nota.', preco: 99, em_breve: true },
  { chave: 'totem', nome: 'Totem', area: 'Autoatendimento', descricao: 'Autoatendimento na recepção e no celular ou tablet do profissional. Seu cliente agenda horário, faz check-in e paga a comanda — sozinho ou junto do profissional.', preco: 129 },
];

export const PLANOS = [
  { chave: 'start', nome: 'Navalha Start', mensal: 300, anual: 3000, assinantes: 300, unidades: 1,
    texto: 'Pra quem está começando na assinatura e quer organizar a operação.',
    extras: ['Implementação individual', 'Dashboards operacionais', 'Academia ao vivo', 'Cadeira do Dono ao vivo', 'Mentoria em grupo ao vivo'] },
  { chave: 'essential', nome: 'Navalha Essential', mensal: 500, anual: 5000, assinantes: 500, unidades: 2, popular: true,
    texto: 'A barbearia que já roda e quer escalar assinatura e abrir a segunda unidade.',
    extras: ['Tudo do Start', 'Dashboards estratégicas', 'Trilhas avançadas na Academia', 'Gravações Cadeira do Dono', 'Gravações da mentoria'] },
  { chave: 'full', nome: 'Navalha Full', mensal: 800, anual: 8000, assinantes: null, unidades: null,
    texto: 'Operação multiunidade, sem limite de assinantes nem de expansão.',
    extras: ['Tudo do Start', 'Tudo do Essential', 'Dashboards avançadas', 'Sem teto de assinantes', 'Suporte prioritário'] },
];

/** Taxa do Navalha Pay por tamanho da base de assinantes. */
export const FAIXAS = [
  { ate: 200, pct: 3.99, fixo: 1.99 }, { ate: 300, pct: 3.69, fixo: 1.69 }, { ate: 500, pct: 3.49, fixo: 1.49 },
  { ate: 700, pct: 3.29, fixo: 1.29 }, { ate: 850, pct: 2.99, fixo: 1.19 }, { ate: 1000, pct: 2.69, fixo: 1.09 }, { ate: null, pct: 2.49, fixo: 0.99 },
];

const ORDEM = { start: 0, essential: 1, full: 2 } as const;
export const planoInclui = (plano: string, m: Modulo) => (ORDEM[plano as keyof typeof ORDEM] ?? 0) >= ORDEM[m.plano];

export const HORAS_TESTE = 48;
/** Dias que o acesso continua depois do fim do plano pago, para dar tempo de renovar. */
const TOLERANCIA_DIAS = 3;

/** Se a barbearia pode usar o sistema agora, e por quê. */
export function situacao(e: { status: string; teste_ate?: string | null; pago_ate?: string | null }) {
  if (e.status === 'teste') return (e.teste_ate || '') > new Date().toISOString() ? { acesso: true, motivo: 'teste' } : { acesso: false, motivo: 'teste_vencido' };
  if (e.status !== 'ativa') return { acesso: false, motivo: e.status };
  if (e.pago_ate && e.pago_ate < ymd(addDays(new Date(), -TOLERANCIA_DIAS))) return { acesso: false, motivo: 'plano_vencido' };
  return { acesso: true, motivo: 'ativa' };
}

export const PLATAFORMA_SCHEMA = `
CREATE TABLE IF NOT EXISTS plataforma_empresas (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, razao TEXT, cnpj TEXT, responsavel TEXT, email TEXT,
  telefone TEXT, cidade TEXT, plano TEXT NOT NULL DEFAULT 'start', ciclo TEXT NOT NULL DEFAULT 'mensal', status TEXT NOT NULL DEFAULT 'ativa',
  local INTEGER NOT NULL DEFAULT 0, assinantes INTEGER NOT NULL DEFAULT 0, cartao TEXT, observacao TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS plataforma_modulos (empresa_id INTEGER NOT NULL, chave TEXT NOT NULL, ativo INTEGER NOT NULL, PRIMARY KEY (empresa_id, chave));
CREATE TABLE IF NOT EXISTS plataforma_faturas (id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL, descricao TEXT NOT NULL, vencimento TEXT NOT NULL,
  valor REAL NOT NULL, origem TEXT NOT NULL DEFAULT 'Recorrente · Cartão', status TEXT NOT NULL DEFAULT 'pendente', pago_em TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS plataforma_solicitacoes (id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL, tipo TEXT NOT NULL, plano TEXT, ciclo TEXT,
  addon TEXT, status TEXT NOT NULL DEFAULT 'pendente', criado_em TEXT NOT NULL, resolvido_em TEXT, resolvido_por TEXT);
CREATE TABLE IF NOT EXISTS grupos_acesso (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, permissoes TEXT NOT NULL DEFAULT '[]', criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS campanhas (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, publico TEXT NOT NULL, parametro INTEGER, mensagem TEXT NOT NULL,
  criado_em TEXT NOT NULL, criado_por TEXT);
CREATE TABLE IF NOT EXISTS campanha_envios (campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE, cliente_id INTEGER NOT NULL,
  enviado_em TEXT NOT NULL, usuario TEXT, PRIMARY KEY (campanha_id, cliente_id));
CREATE TABLE IF NOT EXISTS ia_conversas (id INTEGER PRIMARY KEY, telefone TEXT, cliente_id INTEGER, mensagem TEXT NOT NULL, resposta TEXT NOT NULL,
  intencao TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS totem_eventos (id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, cliente_id INTEGER,
  descricao TEXT NOT NULL, valor REAL, comanda_id INTEGER, agendamento_id INTEGER, forma TEXT, status TEXT NOT NULL DEFAULT 'ok', criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessoes (id TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, so TEXT NOT NULL, navegador TEXT NOT NULL,
  ip TEXT, visto_em TEXT NOT NULL, expira TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS usuario_passkeys (id TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, nome TEXT NOT NULL,
  publica TEXT NOT NULL, site TEXT NOT NULL, contador INTEGER NOT NULL, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS usuario_contratos (id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, nome TEXT NOT NULL,
  vencimento TEXT NOT NULL, arquivo TEXT, arquivo_nome TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS academia_inscricoes (usuario_id INTEGER NOT NULL, evento_id INTEGER NOT NULL, PRIMARY KEY (usuario_id, evento_id));
`;

/** Regras do programa Indique e ganhe do Navalha. */
export const REGRAS_INDICACAO = {
  pct_mensal: 80,     // % da primeira mensalidade, quando o indicado assina no mensal
  pct_anual: 15,      // % do valor do plano anual, quando o indicado assina no anual
  carencia_dias: 60,  // dias depois do primeiro pagamento do indicado para o crédito liberar
};

function prepararIndicacoes(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS indicacoes (id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL, oferta TEXT NOT NULL,
    barbearia TEXT NOT NULL, responsavel TEXT, telefone TEXT, cidade TEXT, status TEXT NOT NULL DEFAULT 'interessado',
    credito REAL NOT NULL DEFAULT 0, pago_em TEXT, libera_em TEXT, criado_em TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS indicacao_extrato (id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL, tipo TEXT NOT NULL,
    descricao TEXT NOT NULL, valor REAL NOT NULL, data TEXT NOT NULL, indicacao_id INTEGER, fatura_id INTEGER);
  CREATE TABLE IF NOT EXISTS indicacao_codigos (empresa_id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE);`);
  if (!db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_indicacoes'").get()) {
    const hoje = new Date();
    const d = (n: number) => ymd(addDays(hoje, n));
    const ins = (o: string, b: string, r: string, c: string, st: string, cred: number, pago: string | null, criado: string) =>
      db.prepare(`INSERT INTO indicacoes (empresa_id, oferta, barbearia, responsavel, cidade, status, credito, pago_em, libera_em, criado_em)
        VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(o, b, r, c, st, cred, pago, pago ? ymd(addDays(new Date(pago + 'T12:00:00'), REGRAS_INDICACAO.carencia_dias)) : null, criado + ' 10:00:00');
    ins('start-mensal', 'Barbearia Fio de Ouro', 'Renato P.', 'Feira de Santana', 'assinou', 240, d(-75), d(-80));
    ins('essential-mensal', 'Studio Bigode Fino', 'Caio M.', 'Lauro de Freitas', 'assinou', 400, d(-20), d(-24));
    ins('start-anual', 'Barbearia do Largo', 'Téo S.', 'Camaçari', 'interessado', 450, null, d(-3));
    db.exec("INSERT INTO configuracoes (chave, valor) VALUES ('seed_indicacoes', '1')");
  }
}

/** Tabelas e colunas novas: roda no banco central e no de cada barbearia. */
export function estruturaPlataforma(db: DatabaseSync) {
  db.exec(PLATAFORMA_SCHEMA);
  const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as any[]).map((c) => c.name);
  if (!cols('usuarios').includes('criador')) {
    db.exec('ALTER TABLE usuarios ADD COLUMN criador INTEGER NOT NULL DEFAULT 0');
    db.exec("UPDATE usuarios SET criador = 1 WHERE email = 'admin@barbearia.test'");
  }
  if (!cols('usuarios').includes('grupo_id')) db.exec('ALTER TABLE usuarios ADD COLUMN grupo_id INTEGER');
  if (!cols('usuarios').includes('profissional_id')) db.exec('ALTER TABLE usuarios ADD COLUMN profissional_id INTEGER'); // só no papel 'profissional'
  // Meu perfil e verificação em duas etapas (totp: segredo do aplicativo; recuperacao: hashes dos códigos de uso único)
  for (const [c, t] of [['perfil', 'TEXT'], ['foto', 'TEXT'], ['totp', 'TEXT'], ['totp_pendente', 'TEXT'], ['totp_passo', 'INTEGER NOT NULL DEFAULT 0'], ['recuperacao', 'TEXT']])
    if (!cols('usuarios').includes(c)) db.exec(`ALTER TABLE usuarios ADD COLUMN ${c} ${t}`);
  if (!cols('usuarios').includes('empresa_id')) db.exec('ALTER TABLE usuarios ADD COLUMN empresa_id INTEGER NOT NULL DEFAULT 1');
  // Cadastro pelo site: acesso = 1 tem login e banco próprios; teste_ate em UTC; pago_ate é o último dia do plano pago
  if (!cols('plataforma_empresas').includes('acesso')) db.exec(`ALTER TABLE plataforma_empresas ADD COLUMN acesso INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE plataforma_empresas ADD COLUMN teste_ate TEXT; ALTER TABLE plataforma_empresas ADD COLUMN pago_ate TEXT;`);
  // Compra por Pix: valor cobrado e quando a barbearia avisou que pagou
  if (!cols('plataforma_solicitacoes').includes('valor')) db.exec(`ALTER TABLE plataforma_solicitacoes ADD COLUMN valor REAL;
    ALTER TABLE plataforma_solicitacoes ADD COLUMN avisou_em TEXT;`);
  // Navalha IA: conversa em andamento por telefone, canal e id da mensagem do WhatsApp (para não responder duas vezes)
  db.exec('CREATE TABLE IF NOT EXISTS ia_sessoes (telefone TEXT PRIMARY KEY, estado TEXT NOT NULL, atualizado_em TEXT NOT NULL)');
  if (!cols('ia_conversas').includes('canal')) db.exec("ALTER TABLE ia_conversas ADD COLUMN canal TEXT NOT NULL DEFAULT 'simulador'");
  if (!cols('ia_conversas').includes('msg_id')) db.exec('ALTER TABLE ia_conversas ADD COLUMN msg_id TEXT');
}

export function prepararPlataforma(db: DatabaseSync) {
  estruturaPlataforma(db);
  prepararIndicacoes(db);
  if (!db.prepare('SELECT 1 FROM academia_inscricoes').get())
    db.exec('INSERT INTO academia_inscricoes (usuario_id, evento_id) SELECT 1, id FROM academia_eventos WHERE inscrito = 1; UPDATE academia_eventos SET inscrito = 0;');
  if (db.prepare("SELECT 1 FROM configuracoes WHERE chave = 'seed_plataforma'").get()) return;

  const agora = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const nome = (db.prepare("SELECT valor FROM configuracoes WHERE chave = 'empresa_nome'").get() as any)?.valor || 'Navalha Barbearia';
  // A barbearia desta instalação é a empresa 1. As outras são clientes fictícios da plataforma.
  run(`INSERT INTO plataforma_empresas (id, nome, razao, cnpj, responsavel, email, telefone, cidade, plano, ciclo, status, local, cartao, criado_em)
       VALUES (1, ?, 'Navalha Barbearia LTDA', '12345678000190', 'Administrador', 'admin@barbearia.test', '(71) 99999-0000', 'Salvador/BA', 'start', 'mensal', 'ativa', 1, 'Mastercard •••• 4242', '2026-01-08 16:27:24')`, nome);
  const outras: any[][] = [
    ['Barbearia Fio de Ouro', 'Fio de Ouro Serviços LTDA', '22333444000155', 'Carlos Menezes', 'carlos@fiodeouro.test', '(71) 98888-1111', 'Lauro de Freitas/BA', 'essential', 'anual', 'ativa', 214, 'Visa •••• 1881'],
    ['Studio Navalha Norte', 'Navalha Norte ME', '33444555000166', 'Renata Souza', 'renata@navalhanorte.test', '(81) 97777-2222', 'Recife/PE', 'full', 'mensal', 'ativa', 640, 'Mastercard •••• 5120'],
    ['Corte Raiz', 'Corte Raiz Barbearia LTDA', '44555666000177', 'Paulo Vieira', 'paulo@corteraiz.test', '(11) 96666-3333', 'São Paulo/SP', 'start', 'mensal', 'suspensa', 38, 'Elo •••• 0707'],
  ];
  for (const o of outras) run(`INSERT INTO plataforma_empresas (nome, razao, cnpj, responsavel, email, telefone, cidade, plano, ciclo, status, assinantes, cartao, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...o, agora);
  // Add-on Campanhas liberado como cortesia na Fio de Ouro, para mostrar o recurso
  run("INSERT INTO plataforma_modulos (empresa_id, chave, ativo) VALUES (2, 'addon:campanhas', 1)");

  const emps = db.prepare('SELECT id, plano, ciclo, status FROM plataforma_empresas').all() as any[];
  for (const e of emps) {
    const p = PLANOS.find((x) => x.chave === e.plano)!;
    const valor = e.ciclo === 'anual' ? p.anual / 12 : p.mensal;
    const rot = `${p.nome} ${e.ciclo === 'anual' ? 'Anual' : 'Mensal'}`;
    for (let m = 3; m >= 1; m--) {
      const d = new Date(2026, 11 - m + 1, 8);
      const venc = d.toISOString().slice(0, 10);
      const paga = !(e.status === 'suspensa' && m === 1);
      run(`INSERT INTO plataforma_faturas (empresa_id, descricao, vencimento, valor, status, pago_em, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        e.id, rot, venc, Math.round(valor * 100) / 100, paga ? 'paga' : 'atrasada', paga ? venc : null, agora);
    }
  }
  run("INSERT INTO plataforma_solicitacoes (empresa_id, tipo, plano, ciclo, criado_em) VALUES (4, 'plano', 'essential', 'mensal', ?)", agora);

  // Login de uma barbearia cliente, para ver o painel com as travas do plano
  if (!db.prepare("SELECT 1 FROM usuarios WHERE email = 'dono@barbearia.test'").get())
    run("INSERT INTO usuarios (nome, email, senha_hash, papel, criador) VALUES ('Dono da Barbearia', 'dono@barbearia.test', ?, 'admin', 0)", bcrypt.hashSync('dono123', 10));

  const g = (n: string, p: string[]) => run('INSERT INTO grupos_acesso (nome, permissoes, criado_em, atualizado_em) VALUES (?, ?, ?, ?)', n, JSON.stringify(p), agora, agora);
  g('Admin', ['*']);
  g('Recepção', ['agenda', 'caixa', 'assinaturas', 'gestao', 'bar']);
  run("INSERT INTO configuracoes (chave, valor) VALUES ('seed_plataforma', '1')");
}
