import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import moment from 'moment';
import {
  Avatar, Box, Button, Card, Chip, Divider, IconButton, LinearProgress, Link, Skeleton, Stack, Tooltip, Typography,
} from '@mui/material';
import AttachMoney from '@mui/icons-material/AttachMoney';
import EventAvailable from '@mui/icons-material/EventAvailable';
import WorkspacePremium from '@mui/icons-material/WorkspacePremium';
import LocalOffer from '@mui/icons-material/LocalOffer';
import ReceiptLong from '@mui/icons-material/ReceiptLong';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import WarningAmber from '@mui/icons-material/WarningAmber';
import HourglassBottom from '@mui/icons-material/HourglassBottom';
import Inventory2 from '@mui/icons-material/Inventory2';
import Description from '@mui/icons-material/Description';
import WhatsApp from '@mui/icons-material/WhatsApp';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import FirstPage from '@mui/icons-material/FirstPage';
import LastPage from '@mui/icons-material/LastPage';
import AccessTime from '@mui/icons-material/AccessTime';
import ShowChart from '@mui/icons-material/ShowChart';
import PlayArrow from '@mui/icons-material/PlayArrow';
import { api, alertaErro, brl, iniciais, socket, whatsapp } from '../api';
import { useAppSelector } from '../store';

const saudacao = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
};

function Icone({ cor, fundo, children }: { cor: string; fundo: string; children: ReactNode }) {
  return <Box sx={{ width: 48, height: 48, borderRadius: 2, bgcolor: fundo, color: cor, display: 'grid', placeItems: 'center' }}>{children}</Box>;
}

function CardKpi({ icone, titulo, valor, ajuda, extra, topo }: { icone: ReactNode; titulo: string; valor: ReactNode; ajuda?: string; extra?: ReactNode; topo?: ReactNode }) {
  return (
    <Card sx={{ p: 2.5, flex: '1 1 220px', minWidth: 220 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        {icone}
        {topo || (ajuda && <Tooltip title={ajuda}><InfoOutlined sx={{ color: 'text.disabled', fontSize: 20 }} /></Tooltip>)}
      </Stack>
      <Typography color="text.secondary" fontWeight={500} mt={2}>{titulo}</Typography>
      <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 32, lineHeight: 1.3 }}>{valor}</Typography>
      {extra && <Box mt={1}>{extra}</Box>}
    </Card>
  );
}

type Linha = { id: number; titulo: string; sub: string; acao?: ReactNode };

function CardAcao({ cor, fundo, icone, titulo, sub, total, linhas, rodape, paginar }: {
  cor: string; fundo: string; icone: ReactNode; titulo: string; sub: string; total: number; linhas: Linha[]; rodape: ReactNode; paginar?: boolean;
}) {
  const [pag, setPag] = useState(0);
  const POR = 3;
  const paginas = Math.max(1, Math.ceil(linhas.length / POR));
  const vis = paginar ? linhas.slice(pag * POR, pag * POR + POR) : linhas.slice(0, POR);
  const urgente = cor === '#E5484D';
  return (
    <Card sx={{ flex: '1 1 460px', borderColor: urgente && total ? '#F3B4B6' : undefined }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ p: 2.5 }}>
        <Icone cor={cor} fundo={fundo}>{icone}</Icone>
        <Box flex={1}>
          <Typography variant="subtitle1">{titulo}</Typography>
          <Typography color="text.secondary" fontSize={14}>{sub}</Typography>
        </Box>
        <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 26, color: total ? cor : 'text.secondary' }}>{total}</Typography>
      </Stack>
      <Divider />
      {vis.length === 0 && <Typography color="text.secondary" sx={{ p: 3 }}>Nada pendente por aqui. 👍</Typography>}
      {vis.map((l) => (
        <Stack key={l.id} direction="row" alignItems="center" spacing={2} sx={{ px: 2.5, py: 1.5, borderBottom: '1px solid #F6F3F0' }}>
          <Avatar sx={{ bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', fontSize: 14, fontWeight: 700 }}>{iniciais(l.titulo)}</Avatar>
          <Box flex={1} minWidth={0}>
            <Typography fontWeight={600} noWrap>{l.titulo}</Typography>
            <Typography color="text.secondary" fontSize={14} noWrap>{l.sub}</Typography>
          </Box>
          {l.acao}
        </Stack>
      ))}
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2.5, py: 1.5 }}>
        {paginar ? (
          <Stack direction="row" alignItems="center">
            <IconButton size="small" onClick={() => setPag(0)} disabled={pag === 0}><FirstPage /></IconButton>
            <IconButton size="small" onClick={() => setPag(pag - 1)} disabled={pag === 0}><ChevronLeft /></IconButton>
            <Typography fontSize={14} mx={1}>{linhas.length ? `${pag * POR + 1} - ${Math.min(linhas.length, pag * POR + POR)} de ${linhas.length}` : '0'}</Typography>
            <IconButton size="small" onClick={() => setPag(pag + 1)} disabled={pag >= paginas - 1}><ChevronRight /></IconButton>
            <IconButton size="small" onClick={() => setPag(paginas - 1)} disabled={pag >= paginas - 1}><LastPage /></IconButton>
          </Stack>
        ) : (
          <Typography color="text.secondary" fontSize={14}>{linhas.length > POR ? `+${linhas.length - POR} outros` : ''}</Typography>
        )}
        {rodape}
      </Stack>
    </Card>
  );
}

const VerLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link component={RouterLink} to={to} underline="none" fontWeight={600} sx={{ display: 'flex', alignItems: 'center' }}>{children}<ChevronRight fontSize="small" /></Link>
);

function Hoje({ d }: { d: any }) {
  const a = d.acoes;
  const variacao = d.faturamento.mesPassado ? ((d.faturamento.mes - d.faturamento.mesPassado) / d.faturamento.mesPassado) * 100 : 0;
  return (
    <>
      <Titulo cor="primary.main" titulo="Saúde do negócio" sub="como você está agora" />
      <Stack direction="row" flexWrap="wrap" gap={2.5} mb={5}>
        <CardKpi icone={<Icone cor="#1FAF74" fundo="#E3F7EE"><AttachMoney /></Icone>} titulo="Faturamento do mês" valor={brl(d.faturamento.mes)}
          ajuda={`Soma das entradas do mês. ${variacao >= 0 ? '+' : ''}${variacao.toFixed(1)}% vs. mês passado inteiro.`}
          extra={<>
            <Stack direction="row" justifyContent="space-between"><Typography fontSize={14} color="text.secondary">Mês passado</Typography><Typography fontSize={14} fontWeight={600}>{brl(d.faturamento.mesPassado)}</Typography></Stack>
            <Divider sx={{ my: 1 }} />
            <Stack direction="row" justifyContent="space-between"><Typography fontSize={14} color="text.secondary">Acumulado no ano</Typography><Typography fontSize={14} fontWeight={700}>{brl(d.faturamento.ano)}</Typography></Stack>
          </>} />
        <CardKpi icone={<Icone cor="var(--nv-primaria)" fundo="var(--nv-primaria-claro)"><EventAvailable /></Icone>} titulo="Ocupação da agenda"
          valor={`${d.ocupacao.percentual.toLocaleString('pt-BR')}%`} ajuda="Minutos agendados hoje ÷ minutos disponíveis dos profissionais."
          extra={<>
            <LinearProgress variant="determinate" value={Math.min(100, d.ocupacao.percentual)} color={d.ocupacao.percentual >= d.ocupacao.meta ? 'success' : 'error'} sx={{ height: 6, borderRadius: 3 }} />
            <Stack direction="row" justifyContent="space-between" mt={1.5}><Typography fontSize={14} color="text.secondary">Meta</Typography><Typography fontSize={14} fontWeight={600}>{d.ocupacao.meta}%</Typography></Stack>
            <Box mt={1.5}><VerLink to="/agenda">Ver detalhes</VerLink></Box>
          </>} />
        <CardKpi icone={<Icone cor="#7C3AED" fundo="#F1E9FF"><WorkspacePremium /></Icone>} titulo="Planos ativos" valor={d.planos.ativos}
          topo={<Stack direction="row" spacing={0.5}>
            <Chip size="small" icon={<ArrowUpward sx={{ fontSize: 14 }} />} label={d.planos.vendidos} sx={{ bgcolor: '#E3F7EE', color: '#1FAF74', fontWeight: 700, '& svg': { color: '#1FAF74' } }} />
            <Chip size="small" icon={<ArrowDownward sx={{ fontSize: 14 }} />} label={d.planos.cancelados} sx={{ bgcolor: '#FDE8E8', color: '#E5484D', fontWeight: 700, '& svg': { color: '#E5484D' } }} />
          </Stack>}
          extra={<><Divider sx={{ mb: 1 }} /><Typography fontSize={14} color="text.secondary">Vendidos · cancelados no mês</Typography></>} />
        <CardKpi icone={<Icone cor="#F59E0B" fundo="#FEF3DC"><LocalOffer /></Icone>} titulo="Ticket médio" valor={brl(d.ticketMedio)}
          ajuda="Faturamento do mês ÷ número de entradas." extra={<><Divider sx={{ mb: 1 }} /><Typography fontSize={14} color="text.secondary">Geral · assinatura + avulso</Typography></>} />
        <CardKpi icone={<Icone cor="#544739" fundo="#F5F2EE"><ReceiptLong /></Icone>} titulo="Comandas abertas" valor={d.comandasAbertas}
          extra={<VerLink to="/caixa/comandas">Ver comandas</VerLink>} />
      </Stack>

      <Titulo cor="error.main" titulo="Precisa de ação hoje" sub="dinheiro parado e pendências — resolva direto daqui" />
      <Stack direction="row" flexWrap="wrap" gap={2.5}>
        <CardAcao cor="#E5484D" fundo="#FDE8E8" icone={<WarningAmber />} titulo="Erros de pré-aprovação de planos" sub="planos que não passaram — receita travada"
          total={a.erros.length} linhas={a.erros.map((e: any) => ({ id: e.id, titulo: e.cliente, sub: `${e.plano} · ${e.motivo || 'Erro na cobrança'}` }))}
          rodape={<VerLink to="/assinaturas/pre-aprovacao">Ver todos</VerLink>} />
        <CardAcao cor="#F59E0B" fundo="#FEF3DC" icone={<HourglassBottom />} titulo="Clientes com pagamento incompleto" sub="mensalidade em aberto — veja os inadimplentes"
          total={a.inadimplentes.length} paginar
          linhas={a.inadimplentes.map((e: any) => ({
            id: e.id, titulo: e.cliente, sub: e.plano,
            acao: <IconButton href={whatsapp(e.telefone)} target="_blank" sx={{ bgcolor: '#1FAF74', color: '#fff', '&:hover': { bgcolor: '#17925F' } }} size="small"><WhatsApp fontSize="small" /></IconButton>,
          }))}
          rodape={<VerLink to="/assinaturas/inadimplentes">Ver inadimplentes</VerLink>} />
        <CardAcao cor="#E5484D" fundo="#FDE8E8" icone={<Inventory2 />} titulo="Produtos com estoque mínimo" sub="repõe antes de faltar na venda"
          total={a.estoque.length}
          linhas={a.estoque.map((p: any) => ({
            id: p.id, titulo: p.nome, sub: `Filial ${p.filial} · atual ${p.atual} / mín ${p.minimo}`,
            acao: <Chip size="small" label="repor" sx={{ bgcolor: '#FDE8E8', color: '#E5484D', fontWeight: 600 }} />,
          }))}
          rodape={<VerLink to="/cadastros/produtos">Ver produtos</VerLink>} />
        <CardAcao cor="var(--nv-primaria)" fundo="var(--nv-primaria-claro)" icone={<Description />} titulo="Contratos de profissionais" sub="sem contrato válido ou vencendo em até 60 dias"
          total={a.contratos.length}
          linhas={a.contratos.map((p: any) => ({
            id: p.id, titulo: p.nome, sub: p.situacao,
            acao: <Chip size="small" label={p.contrato_status === 'valido' ? 'Vencendo' : 'Pendente'} sx={{ bgcolor: '#FDE7D6', color: '#C2410C', fontWeight: 600 }} />,
          }))}
          rodape={<VerLink to="/cadastros/profissionais">Ver profissionais</VerLink>} />
      </Stack>
    </>
  );
}

function Titulo({ cor, titulo, sub }: { cor: string; titulo: string; sub: string }) {
  return (
    <Stack direction="row" alignItems="baseline" spacing={1.5} mb={2}>
      <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: cor, alignSelf: 'center' }} />
      <Typography variant="subtitle1" fontSize={18}>{titulo}</Typography>
      <Typography color="text.secondary" fontSize={14}>{sub}</Typography>
    </Stack>
  );
}

function Crescimento() {
  const filial = useAppSelector((s) => s.ui.filial);
  const [m, setM] = useState<any[] | null>(null);
  useEffect(() => {
    api.get('/dashboard/crescimento', { params: { filial } }).then((r) => setM(r.data.meses)).catch(alertaErro);
  }, [filial]);
  if (!m) return <Skeleton variant="rounded" height={360} />;
  const max = Math.max(...m.map((x) => x.total), 1);
  return (
    <Stack gap={2.5}>
      <Card sx={{ p: 3 }}>
        <Typography variant="subtitle1" mb={0.5}>Faturamento por mês</Typography>
        <Stack direction="row" spacing={2} mb={2}>
          <Legenda cor="var(--nv-primaria)" t="Assinaturas" /><Legenda cor="#DDCEBF" t="Avulso" />
        </Stack>
        <Stack direction="row" alignItems="flex-end" spacing={1.5} sx={{ height: 260 }}>
          {m.map((x) => (
            <Tooltip key={x.mes} title={`${moment(x.mes + '-01').format('MMM/YY')}: ${brl(x.total)}`}>
              <Stack flex={1} alignItems="center" justifyContent="flex-end" height="100%">
                <Box sx={{ width: '100%', maxWidth: 46, height: `${(x.avulso / max) * 220}px`, bgcolor: '#DDCEBF', borderRadius: '6px 6px 0 0' }} />
                <Box sx={{ width: '100%', maxWidth: 46, height: `${(x.assinatura / max) * 220}px`, bgcolor: 'var(--nv-primaria)' }} />
                <Typography fontSize={12} color="text.secondary" mt={1}>{moment(x.mes + '-01').format('MMM')}</Typography>
              </Stack>
            </Tooltip>
          ))}
        </Stack>
      </Card>
      <Stack direction="row" gap={2.5} flexWrap="wrap">
        {[
          ['Novos planos (12 meses)', m.reduce((s, x) => s + x.novosPlanos, 0), '#1FAF74'],
          ['Cancelamentos (12 meses)', m.reduce((s, x) => s + x.cancelamentos, 0), '#E5484D'],
          ['Novos clientes (12 meses)', m.reduce((s, x) => s + x.novosClientes, 0), 'var(--nv-primaria)'],
          ['Atendimentos (12 meses)', m.reduce((s, x) => s + x.atendimentos, 0).toLocaleString('pt-BR'), '#544739'],
        ].map(([t, v, c]) => (
          <Card key={t as string} sx={{ p: 2.5, flex: '1 1 220px' }}>
            <Typography color="text.secondary">{t}</Typography>
            <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 30, color: c as string }}>{v}</Typography>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
}
const Legenda = ({ cor, t }: { cor: string; t: string }) => (
  <Stack direction="row" alignItems="center" spacing={0.7}><Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: cor }} /><Typography fontSize={13} color="text.secondary">{t}</Typography></Stack>
);

export default function Dashboard() {
  const user = useAppSelector((s) => s.auth.user);
  const filial = useAppSelector((s) => s.ui.filial);
  const [aba, setAba] = useState<'hoje' | 'crescimento'>('hoje');
  const [d, setD] = useState<any>(null);

  const carregar = useCallback(() => {
    api.get('/dashboard/hoje', { params: { filial } }).then((r) => setD(r.data)).catch(alertaErro);
  }, [filial]);
  useEffect(() => {
    carregar();
    socket.on('agenda:alterada', carregar);
    return () => { socket.off('agenda:alterada', carregar); };
  }, [carregar]);

  return (
    <Box>
      <Card sx={{ p: 5, mb: 5, borderRadius: 4, color: '#fff', border: 0, position: 'relative', overflow: 'hidden',
        background: 'radial-gradient(circle at 80% 50%, #6C4B29 0%, #1E1915 55%, #18130E 100%)' }}>
        <Typography variant="h4" fontSize={32}>Tutoriais Navalha</Typography>
        <Typography sx={{ opacity: 0.8, mt: 1 }}>Aprenda a tirar o máximo de cada função do sistema.</Typography>
        <Button variant="contained" sx={{ mt: 4, bgcolor: '#fff', color: '#1E1915', '&:hover': { bgcolor: 'var(--nv-primaria-claro)' } }} startIcon={<PlayArrow />}>
          Assistir
        </Button>
      </Card>

      <Typography variant="h4" fontSize={34}>{saudacao()}, {user?.nome.split(' ')[0]}</Typography>
      <Typography color="text.secondary" fontSize={17} mt={0.5} mb={3}>
        {moment().format('dddd, D [de] MMMM [de] YYYY').replace(/^./, (c) => c.toUpperCase())} · visão geral da empresa
      </Typography>

      <Card sx={{ display: 'inline-flex', p: 0.75, mb: 4, gap: 0.5 }}>
        <Button variant={aba === 'hoje' ? 'contained' : 'text'} color={aba === 'hoje' ? 'primary' : 'inherit'} startIcon={<AccessTime />} onClick={() => setAba('hoje')} sx={{ px: 3, py: 1.2 }}>Hoje</Button>
        <Button variant={aba === 'crescimento' ? 'contained' : 'text'} color={aba === 'crescimento' ? 'primary' : 'inherit'} startIcon={<ShowChart />} onClick={() => setAba('crescimento')} sx={{ px: 3, py: 1.2 }}>Crescimento</Button>
      </Card>

      {aba === 'hoje' ? (d ? <Hoje d={d} /> : <Skeleton variant="rounded" height={300} />) : <Crescimento />}
    </Box>
  );
}
