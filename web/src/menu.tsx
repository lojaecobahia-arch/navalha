import type { ReactNode } from 'react';
import EventOutlined from '@mui/icons-material/EventOutlined';
import CardMembershipOutlined from '@mui/icons-material/CardMembershipOutlined';
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import RedeemOutlined from '@mui/icons-material/RedeemOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import ForumOutlined from '@mui/icons-material/ForumOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import TrendingUpOutlined from '@mui/icons-material/TrendingUpOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import ThermostatOutlined from '@mui/icons-material/ThermostatOutlined';
import SellOutlined from '@mui/icons-material/SellOutlined';
import SavingsOutlined from '@mui/icons-material/SavingsOutlined';
import MonitorHeartOutlined from '@mui/icons-material/MonitorHeartOutlined';
import PercentOutlined from '@mui/icons-material/PercentOutlined';
import ShowChartOutlined from '@mui/icons-material/ShowChartOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import FitnessCenterOutlined from '@mui/icons-material/FitnessCenterOutlined';
import RadarOutlined from '@mui/icons-material/RadarOutlined';
import EmojiEventsOutlined from '@mui/icons-material/EmojiEventsOutlined';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import TabletAndroidOutlined from '@mui/icons-material/TabletAndroidOutlined';
import AddCircleOutlineOutlined from '@mui/icons-material/AddCircleOutlineOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';

export type ItemMenu = {
  titulo: string; path?: string; icone?: ReactNode; filhos?: ItemMenu[]; bloqueado?: boolean; selo?: string;
  /** Título do cabeçalho, quando diferente do item do menu. */
  cabecalho?: string;
  /** Prefixos de outras rotas que também ativam este item (ex.: edição). */
  extras?: string[];
  /** No cabeçalho, mostra só o título da página (sem o grupo). */
  soTitulo?: boolean;
  /** Item que ainda não faz parte do plano: abre o aviso em vez de navegar. */
  aviso?: Aviso;
  /** Módulo do plano que libera o item ('addon:x' para add-on). */
  modulo?: string;
  /** Só aparece para o criador da plataforma. */
  soCriador?: boolean;
};
export type Aviso = { descricao: string; plano: string; itens: string[]; comercial?: boolean };

/** A rota pertence a este item (ou a um item abaixo dele)? */
export const contem = (i: ItemMenu, pathname: string): boolean =>
  i.path === pathname || !!i.extras?.some((e) => pathname.startsWith(e)) || !!i.filhos?.some((f) => contem(f, pathname));
export type Secao = { titulo: string; itens: ItemMenu[] };

const R = (titulo: string, slug: string): ItemMenu => ({ titulo, path: `/relatorios/${slug}` });

export const MENU: Secao[] = [
  {
    titulo: 'Operação',
    itens: [
      { titulo: 'Agenda', icone: <EventOutlined />, modulo: 'agenda', filhos: [
        { titulo: 'Agenda do dia', path: '/agenda' },
        { titulo: 'Horários de feriados', path: '/agenda/feriados' },
      ] },
      { titulo: 'Assinaturas', icone: <CardMembershipOutlined />, modulo: 'assinaturas', filhos: [
        { titulo: 'Alterar assinaturas', path: '/assinaturas/alterar' },
        { titulo: 'Calendário de assinaturas', path: '/assinaturas/calendario' },
        { titulo: 'Calendário de recebíveis', path: '/assinaturas/recebiveis' },
        { titulo: 'Cliente pré aprovado', path: '/assinaturas/pre-aprovado', extras: ['/assinaturas/pre-aprovado/'] },
        { titulo: 'Cliente pré cancelado', path: '/assinaturas/pre-cancelado', extras: ['/assinaturas/pre-cancelado/'] },
        { titulo: 'Contratos ativos', path: '/assinaturas/ativas' },
        { titulo: 'Dashboard Navalha Pay', path: '/assinaturas/dashboard-pay' },
        { titulo: 'Inadimplentes', path: '/assinaturas/inadimplentes' },
        { titulo: 'Planos', filhos: [
          { titulo: 'Criar planos', path: '/assinaturas/planos/novo' },
          { titulo: 'Exibição de planos', path: '/assinaturas/planos/exibicao' },
          { titulo: 'Listagem de plano', path: '/assinaturas/planos', extras: ['/assinaturas/planos/editar/'] },
        ] },
        { titulo: 'Solicitar saque', path: '/assinaturas/saque', extras: ['/assinaturas/saque/'] },
        { titulo: 'Transações financeiras', path: '/assinaturas/transacoes' },
      ] },
      { titulo: 'Caixa', icone: <PointOfSaleOutlined />, modulo: 'caixa', filhos: [
        { titulo: 'Comandas', path: '/caixa/comandas' },
        { titulo: 'Fechamento de caixa', path: '/caixa/fechamento' },
        { titulo: 'Histórico de caixas', path: '/caixa/historico' },
      ] },
      { titulo: 'Campanhas', icone: <ForumOutlined />, path: '/campanhas', extras: ['/campanhas/'], modulo: 'addon:campanhas', aviso: {
        descricao: 'Atendimento dos seus clientes pelo WhatsApp, com fila, histórico de contatos, disparos e métricas.', plano: 'Add-on', comercial: true,
        itens: ['Disparo para públicos da sua base', 'Mensagem personalizada por cliente', 'Controle de quem já recebeu'] } },
      { titulo: 'Fidelidade', icone: <RedeemOutlined />, path: '/fidelidade', selo: 'Em breve' },
      { titulo: 'Financeiro', icone: <PaidOutlined />, modulo: 'financeiro', filhos: [
        { titulo: 'Balanço', path: '/financeiro/balanco' },
        { titulo: 'Cadastros', filhos: [
          { titulo: 'Categorias Financeiras', path: '/financeiro/categorias', cabecalho: 'Categorias financeiras' },
          { titulo: 'Contas bancárias', path: '/financeiro/contas-bancarias' },
          { titulo: 'Formas de pagamento', filhos: [
            { titulo: 'De comanda', path: '/financeiro/formas-pagamento/comanda', cabecalho: 'Formas de pagamento de comanda' },
            { titulo: 'De despesa', path: '/financeiro/formas-pagamento/despesa', cabecalho: 'Formas de pagamento de despesa' },
          ] },
        ] },
        { titulo: 'Contas a pagar', path: '/financeiro/contas-pagar' },
        { titulo: 'Contas a receber', path: '/financeiro/contas-receber' },
        { titulo: 'Criar despesa', path: '/financeiro/criar-despesa', extras: ['/financeiro/despesa/'] },
        { titulo: 'Criar receita', path: '/financeiro/criar-receita', extras: ['/financeiro/receita/'] },
      ], soTitulo: true },
      { titulo: 'Gestão', icone: <AssignmentOutlined />, filhos: [
        { titulo: 'Auditorias', path: '/gestao/auditorias' },
        { titulo: 'Clientes', filhos: [
          { titulo: 'Cadastrar cliente', path: '/gestao/clientes/novo' },
          { titulo: 'Clientes bloqueados', path: '/gestao/clientes/bloqueados', extras: ['/gestao/clientes/bloqueados/'] },
          { titulo: 'Clientes recompras', path: '/gestao/clientes/recompras' },
          { titulo: 'Lista de clientes', path: '/gestao/clientes', extras: ['/gestao/clientes/editar/'] },
        ] },
        { titulo: 'Estoque', filhos: [
          { titulo: 'Entrada e saída', path: '/gestao/estoque', extras: ['/gestao/estoque/novo', '/gestao/estoque/ver/'] },
          { titulo: 'Estoque atual', path: '/gestao/estoque/atual' },
        ] },
        { titulo: 'Gerar comissões', path: '/gestao/comissoes', soTitulo: true },
      ] },
      { titulo: 'Marketing', icone: <CampaignOutlined />, modulo: 'marketing', filhos: [
        { titulo: 'Banners Painel Cliente', path: '/marketing/banners', extras: ['/marketing/banners/'] },
        { titulo: 'Clube do assinante', filhos: [
          { titulo: 'Banners', path: '/marketing/clube/banners', extras: ['/marketing/clube/banners/'] },
          { titulo: 'Empresas Parceiras', path: '/marketing/clube/parceiros', extras: ['/marketing/clube/parceiros/'] },
          { titulo: 'Utilização dos cupons', path: '/marketing/clube/cupons' },
        ] },
        { titulo: 'Configurações de WhatsApp', path: '/marketing/whatsapp' },
        { titulo: 'Promoções', filhos: [
          { titulo: 'Serviços', path: '/marketing/promocoes/servicos', extras: ['/marketing/promocoes/servicos/'] },
        ] },
      ] },
    ],
  },
  {
    titulo: 'Inteligência',
    itens: [
      { titulo: 'Visão do Dono', icone: <VisibilityOutlined />, path: '/', modulo: 'dashboard' },
      { titulo: 'Dashboard', icone: <DashboardOutlined />, modulo: 'dashboard', filhos: [
        { titulo: 'Dashboard', path: '/dashboard' },
        { titulo: 'Horários de pico', path: '/inteligencia/horarios-pico' },
      ] },
      { titulo: 'Margens', icone: <TrendingUpOutlined />, path: '/inteligencia/margens', modulo: 'margens', aviso: {
        descricao: 'Precificação por margem de contribuição e ponto de equilíbrio.', plano: 'Plano Essential', comercial: true,
        itens: ['Margem de contribuição ao vivo', 'Markup e faixas de preço', 'Ponto de equilíbrio', 'Simulador de cenários'] } },
      { titulo: 'Relatórios', icone: <DescriptionOutlined />, modulo: 'relatorios', filhos: [
        { titulo: 'Assinaturas', filhos: [
          R('Alterações nas assinaturas', 'alteracoes-assinaturas'), R('Cancelados por período', 'cancelados'),
          R('Histórico de Transações', 'transacoes-assinaturas'), R('Quantidade de assinantes', 'quantidade-assinantes'),
          R('Vendas novas por período', 'vendas-novas'), R('Vendas por origem', 'vendas-origem'),
        ] },
        { titulo: 'Financeiro', filhos: [
          R('Estornos', 'estornos'), R('Faturamento', 'faturamento'), R('Movimentações', 'movimentacoes'), R('Vendas', 'vendas'),
        ] },
        { titulo: 'Clientes', filhos: [
          R('Frequência do cliente', 'frequencia'), R('Histórico de agendamentos', 'historico-agendamentos'),
          R('Histórico de venda produtos', 'venda-produtos'), R('Serviços', 'servicos'), R('Período e serviço', 'periodo-servico'),
        ] },
        { titulo: 'Marketing e experiência', filhos: [
          R('Aniversariantes por período', 'aniversariantes'), R('Avaliação', 'avaliacao'), R('Captação de clientes', 'captacao'),
          R('Clientes ausentes', 'ausentes'), R('Clientes sem preferência', 'sem-preferencia'), R('Lista de espera de plano', 'lista-espera'),
          R('Novos clientes', 'novos-clientes'),
        ] },
        { titulo: 'Profissional', filhos: [
          R('Comissão de produtos', 'comissao-produtos'), R('Comissões de serviços', 'comissoes-servicos'), R('Documentos', 'documentos'),
          R('Ticket médio de clientes distintos', 'ticket-distintos'), R('Ticket médio por atendimento', 'ticket-atendimento'),
        ] },
        { titulo: 'Arquivos exportados', path: '/relatorios/exportados' },
      ] },
      { titulo: 'Termômetro', icone: <ThermostatOutlined />, selo: 'Novo', path: '/inteligencia/termometro', modulo: 'termometro' },
    ],
  },
  {
    titulo: 'Clube',
    itens: [
      { titulo: 'Preço dos planos', icone: <SellOutlined />, path: '/clube/preco', extras: ['/clube/preco/'], modulo: 'clube' },
      { titulo: 'Pote', icone: <SavingsOutlined />, modulo: 'clube', filhos: [
        { titulo: 'Históricos', path: '/clube/pote/historicos' },
        { titulo: 'Distribuição', path: '/clube/pote/distribuicao' },
      ] },
      { titulo: 'Uso do clube', icone: <MonitorHeartOutlined />, path: '/clube/uso', modulo: 'uso', aviso: {
        descricao: 'Quantas vezes cada assinante veio no mês e o que consumiu. Veja quem usa além da conta.', plano: 'Plano Full', comercial: true,
        itens: ['Quem pagou e não veio', 'Quem usa além da conta', 'Uso por plano', 'Lista de retenção'] } },
      { titulo: 'Reajuste', icone: <PercentOutlined />, path: '/clube/reajuste', modulo: 'reajuste', aviso: {
        descricao: 'Defina a sua régua de desconto, veja quanto cada plano dá de verdade e simule o reajuste antes de mexer no preço.', plano: 'Plano Full', comercial: true,
        itens: ['Régua de desconto por tipo de plano', 'Desconto real de cada plano', 'Simulador de reajuste', 'Cenários salvos'] } },
    ],
  },
  {
    titulo: 'Performance',
    itens: [
      { titulo: 'Metas', icone: <ShowChartOutlined />, path: '/performance/metas', modulo: 'metas', aviso: {
        descricao: 'A meta do mês de cada unidade, dividida em duas quinzenas. Nos últimos 5 dias de cada quinzena o acompanhamento vira diário.', plano: 'Plano Essential', comercial: true,
        itens: ['Meta por quinzena', 'Quanto precisa por dia', 'Fechamento previsto', 'Premiação da equipe'] } },
      { titulo: 'Carreira', icone: <BoltOutlined />, path: '/performance/carreira', modulo: 'carreira', aviso: {
        descricao: 'Monte a trilha de carreira, defina a comissão de cada nível e acompanhe quem está pronto para subir.', plano: 'Plano Essential', comercial: true,
        itens: ['Níveis da equipe', 'Comissão por nível', 'Quem sobe e quem cai no ritmo do mês'] } },
      { titulo: 'Indicadores', icone: <FitnessCenterOutlined />, path: '/performance/indicadores', modulo: 'indicadores', aviso: {
        descricao: 'Indicadores avançados de gestão. Entenda o negócio a fundo.', plano: 'Plano Essential', comercial: true,
        itens: ['Indicadores avançados', 'Ocupação e produtividade', 'Faturamento por profissional', 'Visão consolidada'] } },
      { titulo: 'Ao vivo', icone: <RadarOutlined />, path: '/performance/ao-vivo', modulo: 'aovivo', aviso: {
        descricao: 'A operação ao vivo, de ontem, da semana e do mês, unidade por unidade.', plano: 'Plano Full', comercial: true,
        itens: ['Faturamento e projeção do dia', 'Ticket médio e agendamentos', 'Ocupação por unidade', 'Ranking por profissional'] } },
      { titulo: 'Liga Navalha', icone: <EmojiEventsOutlined />, selo: 'Em breve', aviso: {
        descricao: 'Competição de profissionais e barbearias.', plano: 'Plano Start', itens: ['Ranking de profissionais', 'Ranking de barbearias'] } },
    ],
  },
  {
    titulo: 'Add-ons',
    itens: [
      { titulo: 'Navalha IA', icone: <AutoAwesomeOutlined />, path: '/addons/ia', modulo: 'addon:ia', aviso: {
        descricao: 'A Navalha IA atende o WhatsApp da sua barbearia: agenda, confirma, remarca e chama de volta quem parou de vir, 24 horas por dia, direto na agenda.',
        plano: 'Add-on', comercial: true, itens: ['Atendimento 24 horas', 'Agendamento direto na agenda', 'Confirmação e remarcação', 'Recuperação de clientes'] } },
      { titulo: 'Conexão com a Meta', icone: <LinkOutlined />, path: '/addons/meta', modulo: 'addon:ia', aviso: {
        descricao: 'Liga o número oficial do WhatsApp da barbearia ao Navalha. Vem junto com a Navalha IA.', plano: 'Add-on', comercial: true,
        itens: ['WhatsApp oficial', 'Pagamento seguro', 'Liberada no menu assim que o produto estiver ativo'] } },
      { titulo: 'Navalha NF', icone: <ReceiptLongOutlined />, selo: 'Em breve', aviso: {
        descricao: 'Emissão automática de nota fiscal no fechamento da comanda.', plano: 'Add-on',
        itens: ['Emissão automática', 'Integração com prefeitura', 'Relatórios pro contador'] } },
      { titulo: 'Navalha Totem', icone: <TabletAndroidOutlined />, path: '/addons/totem', modulo: 'addon:totem', aviso: {
        descricao: 'Autoatendimento e check-in na recepção.', plano: 'Add-on', comercial: true,
        itens: ['Check-in autônomo', 'Reduz trabalho da recepção', 'Pagamento por Pix ou cartão'] } },
      { titulo: 'Explorar add-ons', icone: <AddCircleOutlineOutlined />, selo: 'Em breve', aviso: {
        descricao: 'Tudo o que dá para contratar à parte e o que está chegando.', plano: 'Add-on',
        itens: ['Add-ons contratados à parte', 'Lançamentos que estão chegando'] } },
    ],
  },
  {
    titulo: '',
    itens: [
      { titulo: 'Academia', icone: <SchoolOutlined />, path: '/academia', extras: ['/academia/'], modulo: 'academia' },
      { titulo: 'Minha Empresa', icone: <StorefrontOutlined />, filhos: [
        { titulo: 'Cadastros', filhos: [
          { titulo: 'Filiais', path: '/cadastros/filiais' },
          { titulo: 'Produtos', path: '/cadastros/produtos' },
          { titulo: 'Profissionais', path: '/cadastros/profissionais' },
          { titulo: 'Serviços', path: '/cadastros/servicos' },
        ] },
        { titulo: 'Dados', path: '/empresa/dados' },
        { titulo: 'Grupos de acesso', path: '/empresa/grupos', extras: ['/empresa/grupos/'] },
        { titulo: 'Meu Plano', path: '/empresa/meu-plano' },
        { titulo: 'Fatura', path: '/empresa/fatura' },
        { titulo: 'Aparência', path: '/empresa/aparencia' },
      ] },
      { titulo: 'Painel do criador', icone: <AdminPanelSettingsOutlined />, path: '/plataforma', extras: ['/plataforma/'], soCriador: true },
    ],
  },
];

/** Devolve a trilha do cabeçalho para a rota atual. */
/** Cabeçalhos de telas que não são itens do menu (formulários, abas). */
const ESPECIAIS: [string, string[]][] = [
  ['/usuario/editar', ['Editar usuário']],
  ['/seguranca', ['Segurança']],
  ['/agenda/feriados/novo', ['Criar novo horário de feriado']],
  ['/agenda/feriados/editar/', ['Editar horário de feriado']],
  ['/assinaturas/pre-aprovado/novo', ['Criar novo cliente com plano pré aprovado']],
  ['/assinaturas/pre-cancelado/novo', ['Criar novo cliente com plano pré cancelado']],
  ['/assinaturas/planos/editar/', ['Assinaturas', 'Planos', 'Editar plano']],
  ['/assinaturas/saque/antecipacao', ['Assinaturas', 'Solicitar saque', 'Antecipação']],
  ['/gestao/clientes/editar/', ['Gestão', 'Clientes', 'Editar cliente']],
  ['/gestao/clientes/bloqueados/novo', ['Gestão', 'Clientes', 'Criar novo bloqueio para cliente']],
  ['/gestao/estoque/novo', ['Alterar estoque']],
  ['/gestao/estoque/ver/', ['Gestão', 'Estoque', 'Visualizar estoque']],
  ['/clube/preco/', ['Preço dos planos', 'Configuração']],
  ['/academia/categorias', ['Academia', 'Catálogo']],
  ['/academia/aovivo', ['Academia', 'Ao vivo']],
  ['/academia/favoritos', ['Academia', 'Favoritos']],
  ['/academia/equipe', ['Academia', 'Equipe']],
  ['/academia/curadoria', ['Academia', 'Curadoria']],
  ['/caixa/comandas/fechar/', ['Fechar comanda']],
  ['/academia/trilha/', ['Academia', 'Trilha']],
  ['/academia/aula/', ['Academia', 'Aula']],
  ['/academia/gerenciar', ['Academia', 'Gerenciar cursos']],
  ['/academia/gerenciar/', ['Academia', 'Gerenciar cursos', 'Trilha']],
  ['/empresa/grupos/novo', ['Minha Empresa', 'Grupos de acesso', 'Novo grupo']],
  ['/empresa/grupos/', ['Minha Empresa', 'Grupos de acesso', 'Editar grupo']],
  ['/plataforma/empresas/', ['Painel do criador', 'Barbearia']],
  ['/campanhas/nova', ['Campanhas', 'Nova campanha']],
  ['/campanhas/', ['Campanhas', 'Campanha']],
];

export function localizar(pathname: string): string[] {
  const esp = ESPECIAIS.find(([p]) => pathname === p || (p.endsWith('/') && pathname.startsWith(p)));
  if (esp) return esp[1];
  const busca = (itens: ItemMenu[], trilha: ItemMenu[]): ItemMenu[] | null => {
    for (const i of itens) {
      if (i.path === pathname || i.extras?.some((e) => pathname.startsWith(e))) return [...trilha, i];
      const r = i.filhos && busca(i.filhos, [...trilha, i]);
      if (r) return r;
    }
    return null;
  };
  for (const s of MENU) {
    const r = busca(s.itens, []);
    if (!r) continue;
    const ult = r[r.length - 1];
    if (r[0].soTitulo) return [ult.cabecalho || ult.titulo];
    return r.map((i) => i.cabecalho || i.titulo);
  }
  return [];
}
