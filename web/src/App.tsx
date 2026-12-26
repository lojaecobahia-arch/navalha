import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Box, Card, Typography } from '@mui/material';
import ConstructionOutlined from '@mui/icons-material/ConstructionOutlined';
import { useAppSelector } from './store';
import { localizar } from './menu';
import Layout from './components/Layout';
import Login from './pages/Login';
import Convite from './pages/Convite';
import { AcessoPausado, CriarConta, PlanosPublicos } from './pages/Entrada';
import Indicacoes from './pages/Indicacoes';
import Aparencia from './pages/Aparencia';
import Totem from './pages/Totem';
import TotemPainel from './pages/TotemPainel';
import Dashboard from './pages/Dashboard';
import Agenda from './pages/Agenda';
import Feriados, { FeriadoForm } from './pages/Feriados';
import AlterarAssinaturas from './pages/AlterarAssinaturas';
import PreAprovados, { NovoPreAprovado } from './pages/PreAprovados';
import PreCancelados, { NovoPreCancelado } from './pages/PreCancelados';
import ContratosAtivos, { Inadimplentes } from './pages/ContratosAtivos';
import DashboardPay from './pages/DashboardPay';
import Planos, { ExibicaoPlanos } from './pages/Planos';
import PlanoForm from './pages/PlanoForm';
import Saque from './pages/Saque';
import TransacoesFin from './pages/TransacoesFin';
import Cadastro from './pages/Cadastro';
import { EditarUsuario, Seguranca } from './pages/Usuario';
import MeusGanhos from './pages/MeusGanhos';
import Comandas from './pages/Comandas';
import FecharComanda from './pages/FecharComanda';
import HistoricoCaixas from './pages/HistoricoCaixas';
import ListaClientes, { ClienteForm, ClientesBloqueados, ClientesRecompras, NovoBloqueioCliente } from './pages/Clientes';
import EntradaSaida, { EstoqueAtual, NovoMovimentoEstoque, VerMovimentoEstoque } from './pages/Estoque';
import Auditorias from './pages/Auditorias';
import Comissoes from './pages/Comissoes';
import FechamentoCaixa from './pages/FechamentoCaixa';
import CalendarioAssinaturas from './pages/CalendarioAssinaturas';
import CalendarioRecebiveis from './pages/CalendarioRecebiveis';
import Balanco from './pages/Balanco';
import CadastroFinanceiro from './pages/CadastroFinanceiro';
import ContasFin from './pages/ContasFin';
import LancamentoFin from './pages/LancamentoFin';
import Relatorio from './pages/Relatorios';
import Faturamento, { ArquivosExportados } from './pages/Faturamento';
import HorariosPico from './pages/HorariosPico';
import { PoteDistribuicao, PoteHistoricos } from './pages/Pote';
import PrecoPlanos, { PrecoConfig } from './pages/PrecoPlanos';
import Termometro from './pages/Termometro';
import AcademiaInicio, { AcademiaAoVivo, AcademiaCatalogo, AcademiaCuradoria, AcademiaEquipe, AcademiaFavoritos, AcademiaPlayer, AcademiaTrilha } from './pages/Academia';
import { AcademiaEditarTrilha, AcademiaGerenciar } from './pages/AcademiaAdmin';
import { EmpresaDados, Fatura, GrupoForm, GruposAcesso, MeuPlano } from './pages/Empresa';
import { PlataformaEmpresa, PlataformaPainel } from './pages/Plataforma';
import { AoVivo, Carreira, Indicadores, Margens, Metas, Reajuste, UsoClube } from './pages/Modulos';
import { CampanhaNova, CampanhaVer, Campanhas, ConexaoMeta, NavalhaIA } from './pages/Addons';
import { liberado, usePlano } from './plano';
import VisaoDono from './pages/VisaoDono';

/** Página de módulo pago: se o plano não libera, mostra o aviso em vez da tela. */
function Modulo({ chave, children }: { chave: string; children: React.ReactNode }) {
  const p = usePlano();
  if (liberado(p, chave)) return <>{children}</>;
  return (
    <div style={{ textAlign: 'center', padding: '80px 20px' }}>
      <h2>Este recurso não faz parte do seu plano</h2>
      <p style={{ color: '#6B7280' }}>Veja o que cada plano libera em Minha Empresa › Meu Plano.</p>
      <a href="/empresa/meu-plano">Ver planos</a>
    </div>
  );
}
import { BannerClienteForm, BannersCliente, ClubeBannerForm, ClubeBanners, ConfigWhatsApp, EmpresaParceiraForm, EmpresasParceiras, PromocaoServicoForm, PromocoesServico, UtilizacaoCupons } from './pages/Marketing';

function EmConstrucao() {
  const { pathname } = useLocation();
  const t = localizar(pathname).at(-1) || 'Página';
  return (
    <Card sx={{ p: 6, textAlign: 'center' }}>
      <ConstructionOutlined sx={{ fontSize: 56, color: 'text.secondary' }} />
      <Typography variant="h5" mt={2}>{t}</Typography>
      <Typography color="text.secondary" mt={1}>Esta tela ainda será construída.</Typography>
    </Card>
  );
}

export default function App() {
  const token = useAppSelector((s) => s.auth.token);
  const papel = useAppSelector((s) => s.auth.user?.papel);
  const { pathname } = useLocation();
  if (pathname === '/totem') return <Totem />;
  if (pathname === '/planos') return <PlanosPublicos />;
  if (pathname.startsWith('/convite/')) return <Routes><Route path="/convite/:codigo" element={<Convite />} /></Routes>;
  if (!token) {
    return (
      <Routes>
        <Route path="/cadastro" element={<CriarConta />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  if (papel === 'profissional') return <MeusGanhos />;
  return <Painel />;
}

function Painel() {
  const plano = usePlano();
  if (plano && plano.empresa.id !== 1 && !plano.empresa.situacao.acesso) return <AcessoPausado plano={plano} />;
  return (
    <Layout>
      <Box>
        <Routes>
          <Route path="/" element={<Modulo chave="dashboard"><VisaoDono /></Modulo>} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/dashboard-operacional" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/cadastro" element={<Navigate to="/" replace />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/agenda/feriados" element={<Feriados />} />
          <Route path="/agenda/feriados/novo" element={<FeriadoForm />} />
          <Route path="/agenda/feriados/editar/:id" element={<FeriadoForm />} />
          <Route path="/assinaturas/alterar" element={<AlterarAssinaturas />} />
          <Route path="/assinaturas/calendario" element={<CalendarioAssinaturas />} />
          <Route path="/assinaturas/recebiveis" element={<CalendarioRecebiveis />} />
          <Route path="/assinaturas/pre-aprovado" element={<PreAprovados />} />
          <Route path="/assinaturas/pre-aprovado/novo" element={<NovoPreAprovado />} />
          <Route path="/assinaturas/pre-aprovacao" element={<Navigate to="/assinaturas/pre-aprovado" replace />} />
          <Route path="/assinaturas/pre-cancelado" element={<PreCancelados />} />
          <Route path="/assinaturas/pre-cancelado/novo" element={<NovoPreCancelado />} />
          <Route path="/assinaturas/ativas" element={<ContratosAtivos />} />
          <Route path="/assinaturas/inadimplentes" element={<Inadimplentes />} />
          <Route path="/assinaturas/dashboard-pay" element={<DashboardPay />} />
          <Route path="/assinaturas/planos" element={<Planos />} />
          <Route path="/assinaturas/planos/novo" element={<PlanoForm key="novo" />} />
          <Route path="/assinaturas/planos/editar/:id" element={<PlanoForm key="editar" />} />
          <Route path="/assinaturas/planos/exibicao" element={<ExibicaoPlanos />} />
          <Route path="/cadastros/planos" element={<Navigate to="/assinaturas/planos" replace />} />
          <Route path="/assinaturas/saque" element={<Saque />} />
          <Route path="/assinaturas/saque/antecipacao" element={<Saque />} />
          <Route path="/assinaturas/transacoes" element={<TransacoesFin />} />
          <Route path="/cadastros/:tabela" element={<Cadastro />} />
          <Route path="/caixa/comandas" element={<Comandas />} />
          <Route path="/caixa/comandas/fechar/:id" element={<FecharComanda />} />
          <Route path="/caixa/fechamento" element={<FechamentoCaixa />} />
          <Route path="/caixa/historico" element={<HistoricoCaixas />} />
          <Route path="/empresa/dados" element={<EmpresaDados />} />
          <Route path="/empresa/grupos" element={<GruposAcesso />} />
          <Route path="/empresa/grupos/novo" element={<GrupoForm key="n" />} />
          <Route path="/empresa/grupos/:id" element={<GrupoForm key="e" />} />
          <Route path="/empresa/meu-plano" element={<MeuPlano />} />
          <Route path="/empresa/fatura" element={<Fatura />} />
          <Route path="/empresa/configuracoes" element={<MeuPlano />} />
          <Route path="/usuario/editar" element={<EditarUsuario />} />
          <Route path="/seguranca" element={<Seguranca />} />
          <Route path="/plataforma" element={<PlataformaPainel />} />
          <Route path="/plataforma/empresas/:id" element={<PlataformaEmpresa />} />
          <Route path="/inteligencia/margens" element={<Modulo chave="margens"><Margens /></Modulo>} />
          <Route path="/clube/uso" element={<Modulo chave="uso"><UsoClube /></Modulo>} />
          <Route path="/clube/reajuste" element={<Modulo chave="reajuste"><Reajuste /></Modulo>} />
          <Route path="/performance/metas" element={<Modulo chave="metas"><Metas /></Modulo>} />
          <Route path="/performance/carreira" element={<Modulo chave="carreira"><Carreira /></Modulo>} />
          <Route path="/performance/indicadores" element={<Modulo chave="indicadores"><Indicadores /></Modulo>} />
          <Route path="/performance/ao-vivo" element={<Modulo chave="aovivo"><AoVivo /></Modulo>} />
          <Route path="/campanhas" element={<Modulo chave="addon:campanhas"><Campanhas /></Modulo>} />
          <Route path="/campanhas/nova" element={<Modulo chave="addon:campanhas"><CampanhaNova /></Modulo>} />
          <Route path="/campanhas/:id" element={<Modulo chave="addon:campanhas"><CampanhaVer /></Modulo>} />
          <Route path="/addons/ia" element={<Modulo chave="addon:ia"><NavalhaIA /></Modulo>} />
          <Route path="/addons/meta" element={<Modulo chave="addon:ia"><ConexaoMeta /></Modulo>} />
          <Route path="/marketing/indicacoes" element={<Indicacoes />} />
          <Route path="/empresa/aparencia" element={<Aparencia />} />
          <Route path="/addons/totem" element={<TotemPainel />} />
          <Route path="/marketing/banners" element={<BannersCliente />} />
          <Route path="/marketing/banners/novo" element={<BannerClienteForm key="n" />} />
          <Route path="/marketing/banners/editar/:id" element={<BannerClienteForm key="e" />} />
          <Route path="/marketing/clube/banners" element={<ClubeBanners />} />
          <Route path="/marketing/clube/banners/novo" element={<ClubeBannerForm key="n" />} />
          <Route path="/marketing/clube/banners/editar/:id" element={<ClubeBannerForm key="e" />} />
          <Route path="/marketing/clube/parceiros" element={<EmpresasParceiras />} />
          <Route path="/marketing/clube/parceiros/novo" element={<EmpresaParceiraForm key="n" />} />
          <Route path="/marketing/clube/parceiros/editar/:id" element={<EmpresaParceiraForm key="e" />} />
          <Route path="/marketing/clube/cupons" element={<UtilizacaoCupons />} />
          <Route path="/marketing/whatsapp" element={<ConfigWhatsApp />} />
          <Route path="/marketing/promocoes/servicos" element={<PromocoesServico />} />
          <Route path="/marketing/promocoes/servicos/novo" element={<PromocaoServicoForm key="n" />} />
          <Route path="/marketing/promocoes/servicos/editar/:id" element={<PromocaoServicoForm key="e" />} />
          <Route path="/inteligencia/horarios-pico" element={<HorariosPico />} />
          <Route path="/inteligencia/termometro" element={<Termometro />} />
          <Route path="/relatorios/faturamento" element={<Faturamento />} />
          <Route path="/relatorios/exportados" element={<ArquivosExportados />} />
          <Route path="/relatorios/:slug" element={<Relatorio />} />
          <Route path="/clube/preco" element={<PrecoPlanos />} />
          <Route path="/clube/preco/:versao" element={<PrecoConfig />} />
          <Route path="/clube/pote/historicos" element={<PoteHistoricos />} />
          <Route path="/clube/pote/distribuicao" element={<PoteDistribuicao />} />
          <Route path="/academia" element={<AcademiaInicio />} />
          <Route path="/academia/categorias" element={<AcademiaCatalogo />} />
          <Route path="/academia/aovivo" element={<AcademiaAoVivo />} />
          <Route path="/academia/favoritos" element={<AcademiaFavoritos />} />
          <Route path="/academia/equipe" element={<AcademiaEquipe />} />
          <Route path="/academia/curadoria" element={<AcademiaCuradoria />} />
          <Route path="/academia/trilha/:id" element={<AcademiaTrilha />} />
          <Route path="/academia/aula/:id" element={<AcademiaPlayer />} />
          <Route path="/academia/gerenciar" element={<AcademiaGerenciar />} />
          <Route path="/academia/gerenciar/:id" element={<AcademiaEditarTrilha />} />
          <Route path="/gestao/auditorias" element={<Auditorias />} />
          <Route path="/gestao/clientes" element={<ListaClientes />} />
          <Route path="/gestao/clientes/novo" element={<ClienteForm key="novo" />} />
          <Route path="/gestao/clientes/editar/:id" element={<ClienteForm key="editar" />} />
          <Route path="/gestao/clientes/bloqueados" element={<ClientesBloqueados />} />
          <Route path="/gestao/clientes/bloqueados/novo" element={<NovoBloqueioCliente />} />
          <Route path="/gestao/clientes/recompras" element={<ClientesRecompras />} />
          <Route path="/gestao/estoque" element={<EntradaSaida />} />
          <Route path="/gestao/estoque/novo" element={<NovoMovimentoEstoque />} />
          <Route path="/gestao/estoque/ver/:id" element={<VerMovimentoEstoque />} />
          <Route path="/gestao/estoque/atual" element={<EstoqueAtual />} />
          <Route path="/gestao/comissoes" element={<Comissoes />} />
          <Route path="/cadastros/clientes" element={<Navigate to="/gestao/clientes" replace />} />
          <Route path="/financeiro/balanco" element={<Balanco />} />
          <Route path="/financeiro/categorias" element={<CadastroFinanceiro key="c" tipo="categorias" />} />
          <Route path="/financeiro/contas-bancarias" element={<CadastroFinanceiro key="b" tipo="contas" />} />
          <Route path="/financeiro/formas-pagamento/comanda" element={<CadastroFinanceiro key="fc" tipo="formas-comanda" />} />
          <Route path="/financeiro/formas-pagamento/despesa" element={<CadastroFinanceiro key="fd" tipo="formas-despesa" />} />
          <Route path="/financeiro/contas-pagar" element={<ContasFin key="p" tipo="pagar" />} />
          <Route path="/financeiro/contas-receber" element={<ContasFin key="r" tipo="receber" />} />
          <Route path="/financeiro/criar-despesa" element={<LancamentoFin key="nd" tipo="pagar" />} />
          <Route path="/financeiro/despesa/:id" element={<LancamentoFin key="ed" tipo="pagar" />} />
          <Route path="/financeiro/criar-receita" element={<LancamentoFin key="nr" tipo="receber" />} />
          <Route path="/financeiro/receita/:id" element={<LancamentoFin key="er" tipo="receber" />} />
          <Route path="*" element={<EmConstrucao />} />
        </Routes>
      </Box>
    </Layout>
  );
}
