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
`;

export function prepararPlataforma(db: DatabaseSync) {
  db.exec(PLATAFORMA_SCHEMA);
  const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as any[]).map((c) => c.name);
  if (!cols('usuarios').includes('criador')) {
    db.exec('ALTER TABLE usuarios ADD COLUMN criador INTEGER NOT NULL DEFAULT 0');
    db.exec("UPDATE usuarios SET criador = 1 WHERE email = 'admin@barbearia.test'");
  }
  if (!cols('usuarios').includes('grupo_id')) db.exec('ALTER TABLE usuarios ADD COLUMN grupo_id INTEGER');
  // Navalha IA: conversa em andamento por telefone, canal e id da mensagem do WhatsApp (para não responder duas vezes)
  db.exec('CREATE TABLE IF NOT EXISTS ia_sessoes (telefone TEXT PRIMARY KEY, estado TEXT NOT NULL, atualizado_em TEXT NOT NULL)');
  if (!cols('ia_conversas').includes('canal')) db.exec("ALTER TABLE ia_conversas ADD COLUMN canal TEXT NOT NULL DEFAULT 'simulador'");
  if (!cols('ia_conversas').includes('msg_id')) db.exec('ALTER TABLE ia_conversas ADD COLUMN msg_id TEXT');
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
