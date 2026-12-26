import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Grid, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { api, alertaErro, brl } from '../api';
import { useAppSelector } from '../store';
import { nomePlano, usePlano } from '../plano';
import { theme } from '../theme';

const AZUL = '#4c8df6';
// Paleta categórica validada sobre o fundo escuro (segura para daltonismo em todos os pares)
const SERIES = [
  { k: 'assinaturas', nome: 'Assinaturas', cor: AZUL },
  { k: 'servicos', nome: 'Serviços avulsos', cor: '#f47230' },
  { k: 'produtos', nome: 'Produtos', cor: '#00a383' },
] as const;
const STATUS = { alto: '#f0686a', medio: '#f5a05f' };
const TRILHO = '#26282F', TITULO = "'Bebas Neue', Impact, sans-serif", MONO = "ui-monospace, 'Cascadia Mono', Consolas, monospace";
const pctTxt = (n: number) => `${n.toFixed(1).replace('.', ',')}%`;
const reais = (n: number) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;
const diaMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Os cartões desta tela são escuros em qualquer tema da barbearia. */
const temaEscuro = createTheme(theme, {
  palette: { mode: 'dark', primary: { main: AZUL }, text: { primary: '#F4F4F5', secondary: '#A0A3AD' }, divider: TRILHO, background: { paper: '#17181C' }, action: { active: '#F4F4F5', hover: 'rgba(255,255,255,.06)' } },
  components: {
    MuiCard: { styleOverrides: { root: { border: `1px solid ${TRILHO}`, borderRadius: 16, boxShadow: 'none', backgroundImage: 'none', colorScheme: 'dark', color: '#F4F4F5' } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: TRILHO, padding: '8px 6px', fontSize: 13 }, head: { color: '#A0A3AD', backgroundColor: 'transparent' } } },
  },
});

const Rotulo = ({ children }: { children: ReactNode }) => (
  <Typography color="text.secondary" sx={{ fontFamily: MONO, fontSize: 11.5, letterSpacing: { xs: 0.4, sm: 1.6 }, textTransform: 'uppercase' }}>{children}</Typography>
);

/** Etiqueta "↓ 42,5%": azul quando sobe, vermelha quando cai. */
function Variacao({ v, rotulo = 'vs mês passado' }: { v: number | null; rotulo?: string }) {
  if (v === null || v === undefined) return <Typography fontSize={13} color="text.secondary">sem base de comparação</Typography>;
  const [fundo, cor] = v >= 0 ? ['#1B2C4A', '#A9C8FF'] : ['#43201F', '#FF9C98'];
  return (
    <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={1}>
      <Box component="span" sx={{ bgcolor: fundo, color: cor, borderRadius: 5, px: 1, py: 0.25, fontFamily: MONO, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{v >= 0 ? '↑' : '↓'} {pctTxt(Math.abs(v))}</Box>
      {rotulo && <Typography fontSize={13} color="text.secondary">{rotulo}</Typography>}
    </Stack>
  );
}

function Indicador({ titulo, valor, rodape }: { titulo: string; valor: ReactNode; rodape?: ReactNode }) {
  return (
    <Card className="nao-inverter" sx={{ p: 2.5, height: '100%' }}>
      <Rotulo>{titulo}</Rotulo>
      <Typography fontSize={{ xs: 22, sm: 28 }} fontWeight={800} lineHeight={1.25} my={0.75}>{valor}</Typography>
      {rodape}
    </Card>
  );
}

function Painel({ titulo, sub, acoes, children }: { titulo: string; sub?: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <Card className="nao-inverter" sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" flexWrap="wrap" useFlexGap spacing={1} mb={2}>
        <Box>{sub && <Rotulo>{sub}</Rotulo>}<Typography component="h2" sx={{ fontFamily: TITULO, fontSize: 26, lineHeight: 1.15 }}>{titulo}</Typography></Box>
        {acoes}
      </Stack>
      {children}
    </Card>
  );
}

/** "Atendimentos  R$ 10.529 · 72,3%" com a barra embaixo. */
function Barras({ itens }: { itens: { nome: string; v: number; pct: number; cor?: string }[] }) {
  return itens.map((o) => (
    <Box key={o.nome} mb={1.5}>
      <Stack direction="row" justifyContent="space-between" spacing={1} mb={0.6}>
        <Typography fontSize={{ xs: 13, sm: 14 }}>{o.nome}</Typography>
        <Typography fontSize={{ xs: 13, sm: 14 }} whiteSpace="nowrap">{reais(o.v)} <Box component="span" color="text.secondary">· {pctTxt(o.pct)}</Box></Typography>
      </Stack>
      <Box sx={{ height: 6, borderRadius: 3, bgcolor: TRILHO, overflow: 'hidden' }}>
        <Box sx={{ height: '100%', width: `${Math.min(100, Math.max(0, o.pct))}%`, bgcolor: o.cor || AZUL, borderRadius: 3 }} />
      </Box>
    </Box>
  ));
}

/** Linha do faturamento de cada dia do mês, do dia 1 até hoje. */
function Diario({ dias }: { dias: { data: string; v: number }[] }) {
  const max = Math.max(...dias.map((d) => d.v), 1), passo = 100 / (dias.length - 1 || 1);
  const x = (i: number) => i * passo, y = (v: number) => 100 - (Math.max(0, v) / max) * 94;
  // Curva com controle no meio do caminho: suave e nunca passa abaixo do zero nem acima do pico
  const linha = dias.map((d, i) => (i ? `C${x(i) - passo / 2},${y(dias[i - 1].v)} ${x(i) - passo / 2},${y(d.v)} ${x(i)},${y(d.v)}` : `M0,${y(d.v)}`)).join(' ');
  return (
    <Box>
      <Box role="img" aria-label={`Faturamento por dia: ${dias.map((d) => `${diaMes(d.data)} ${reais(d.v)}`).join(', ')}`} sx={{ position: 'relative', height: 220 }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>
          <defs><linearGradient id="nv-diario" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={AZUL} stopOpacity=".34" /><stop offset="1" stopColor={AZUL} stopOpacity="0" /></linearGradient></defs>
          {[25, 50, 75, 100].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} stroke={TRILHO} vectorEffect="non-scaling-stroke" />)}
          <path d={`${linha} L${x(dias.length - 1)},100 L0,100 Z`} fill="url(#nv-diario)" />
          <path d={linha} fill="none" stroke={AZUL} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {dias.map((d, i) => (
          <Tooltip key={d.data} arrow placement="top" enterTouchDelay={0} title={<><b>{brl(d.v)}</b> · {diaMes(d.data)}</>}>
            <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: `${x(i) - passo / 2}%`, width: `${passo}%`, '& > *': { opacity: 0 }, '&:hover > *': { opacity: 1 } }}>
              <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: '1px', bgcolor: '#5A5E6B' }} />
              <Box sx={{ position: 'absolute', top: `${y(d.v)}%`, left: '50%', width: 10, height: 10, m: '-5px', borderRadius: '50%', bgcolor: AZUL, border: '2px solid #17181C' }} />
            </Box>
          </Tooltip>
        ))}
      </Box>
      <Box sx={{ position: 'relative', height: 18, mt: 1 }}>
        {dias.map((d, i) => i % 5 === 0 && (
          <Typography key={d.data} color="text.secondary" sx={{ position: 'absolute', left: `${x(i)}%`, transform: `translateX(-${x(i)}%)`, fontFamily: MONO, fontSize: 11, display: { xs: i % 10 ? 'none' : 'block', sm: 'block' } }}>{diaMes(d.data)}</Typography>
        ))}
      </Box>
    </Box>
  );
}

/** Barras empilhadas de 12 meses: 2px de respiro entre segmentos, ponta arredondada só no topo. */
function Meses({ serie }: { serie: any[] }) {
  const max = Math.max(...serie.map((m) => m.assinaturas + m.servicos + m.produtos), 1);
  const ALT = 200;
  return (
    <Box>
      <Stack direction="row" spacing={2} mb={1.5} flexWrap="wrap">
        {SERIES.map((s) => (
          <Stack key={s.k} direction="row" spacing={0.8} alignItems="center">
            <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: s.cor }} /><Typography fontSize={13} color="text.secondary">{s.nome}</Typography>
          </Stack>
        ))}
      </Stack>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: ALT + 24, borderBottom: `1px solid ${TRILHO}` }}>
        {serie.map((m) => {
          const total = m.assinaturas + m.servicos + m.produtos;
          const segs = SERIES.map((s) => ({ ...s, v: m[s.k] as number })).filter((s) => s.v > 0);
          return (
            <Tooltip key={m.mes} arrow placement="top" enterTouchDelay={0} title={
              <Box p={0.5}>
                <Typography fontSize={13} fontWeight={700}>{m.rotulo}{m.parcial ? ' (até hoje)' : ''}</Typography>
                {SERIES.map((s) => (
                  <Stack key={s.k} direction="row" spacing={1} alignItems="center" justifyContent="space-between" minWidth={190}>
                    <Stack direction="row" spacing={0.8} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: s.cor }} /><span>{s.nome}</span></Stack>
                    <b>{brl(m[s.k])}</b>
                  </Stack>
                ))}
                <Stack direction="row" justifyContent="space-between" mt={0.5}><span>Total</span><b>{brl(total)}</b></Stack>
              </Box>}>
              <Box sx={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', cursor: 'default', '&:hover .col': { opacity: 0.85 } }}>
                <Box className="col" sx={{ display: 'flex', flexDirection: 'column-reverse', gap: '2px', opacity: m.parcial ? 0.75 : 1 }}>
                  {segs.map((s, i) => (
                    <Box key={s.k} sx={{ height: Math.max(2, (s.v / max) * ALT), bgcolor: s.cor, borderRadius: i === segs.length - 1 ? '4px 4px 0 0' : 0 }} />
                  ))}
                </Box>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
      <Box sx={{ display: 'flex', gap: '6px', mt: 0.5 }}>
        {serie.map((m) => <Typography key={m.mes} flex={1} textAlign="center" fontSize={{ xs: 9, sm: 11 }} color="text.secondary">{m.rotulo}</Typography>)}
      </Box>
    </Box>
  );
}

export default function VisaoDono() {
  const nav = useNavigate();
  const user = useAppSelector((s) => s.auth.user);
  const plano = usePlano();
  const [filial, setFilial] = useState(0);
  const [d, setD] = useState<any>(null);
  const [verTabela, setVerTabela] = useState(false);
  useEffect(() => { setD(null); api.get('/visao-dono', { params: { filial: filial || undefined } }).then((r) => setD(r.data)).catch(alertaErro); }, [filial]);
  if (!d) return <LinearProgress />;
  const i = d.indicadores;
  const h = new Date().getHours();
  const saudacao = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const maxEquipe = Math.max(...d.equipe.map((p: any) => p.faturamento), 1);

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} mb={3}>
        <Box>
          <Typography color="text.secondary" fontSize={15}>Visão do Dono · {plano ? nomePlano(plano) : ''}</Typography>
          <Typography variant="h4" fontWeight={800}>{saudacao}{user?.nome ? `, ${user.nome.split(' ')[0]}` : ''}</Typography>
          <Typography color="text.secondary">Como está o negócio em {d.mes_rotulo}: dia {d.dia} de {d.dias_mes}, comparado com o mês passado até o mesmo dia.</Typography>
        </Box>
        <TextField select size="small" label="Unidade" value={filial} onChange={(e) => setFilial(Number(e.target.value))} sx={{ minWidth: { md: 200 } }}>
          <MenuItem value={0}>Todas as unidades</MenuItem>
          {d.unidades_lista.map((u: any) => <MenuItem key={u.id} value={u.id}>{u.nome}</MenuItem>)}
        </TextField>
      </Stack>

      <ThemeProvider theme={temaEscuro}>
      {/* Indicadores logo na abertura */}
      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador titulo="Faturamento do mês" valor={reais(i.faturamento.v)}
          rodape={<Variacao v={i.faturamento.var} rotulo={`vs ${reais(i.faturamento.ant)} no mesmo período`} />} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador titulo="Projeção para o mês" valor={reais(i.projecao.v)}
          rodape={<Variacao v={i.projecao.var} rotulo={`vs ${reais(i.projecao.mes_passado)} do mês passado`} />} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador titulo="Resultado (faturamento − despesas)" valor={reais(i.resultado.v)}
          rodape={<Typography fontSize={13} color="text.secondary">margem {pctTxt(i.resultado.margem)} · despesas {brl(i.resultado.despesas)}</Typography>} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador titulo="Assinantes ativos" valor={i.assinantes.v}
          rodape={<Typography fontSize={13} color="text.secondary">{brl(i.assinantes.mrr)}/mês recorrente · +{i.assinantes.novas} / −{i.assinantes.canceladas} no mês</Typography>} /></Grid>
      </Grid>
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, lg: 3 }}><Indicador titulo="Ticket médio da comanda" valor={brl(i.ticket.v)} rodape={<Variacao v={i.ticket.var} />} /></Grid>
        <Grid size={{ xs: 6, lg: 3 }}><Indicador titulo="Clientes atendidos" valor={i.clientes.v} rodape={<Variacao v={i.clientes.var} />} /></Grid>
        <Grid size={{ xs: 6, lg: 3 }}><Indicador titulo="Atendimentos" valor={i.atendimentos.v}
          rodape={<Typography fontSize={13} color="text.secondary">{i.atendimentos.faltas} faltas ({pctTxt(i.atendimentos.no_show)} dos horários)</Typography>} /></Grid>
        <Grid size={{ xs: 6, lg: 3 }}><Indicador titulo="Ocupação da agenda" valor={pctTxt(i.ocupacao)}
          rodape={<Box mt={1}><LinearProgress variant="determinate" value={Math.min(100, i.ocupacao)} sx={{ height: 6, borderRadius: 3 }} /></Box>} /></Grid>
      </Grid>

      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 5 }}>
          <Painel titulo="Hoje" sub={new Date(d.data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
            acoes={<Button size="small" endIcon={<ChevronRight />} onClick={() => nav('/agenda')}>Agenda</Button>}>
            <Grid container spacing={2}>
              {[['Faturado hoje', brl(d.hoje.faturamento)], ['Agendamentos', d.hoje.agendamentos], ['Atendidos', d.hoje.atendidos], ['Ainda por vir', d.hoje.restantes]].map(([t, v]) => (
                <Grid key={t as string} size={6}><Typography fontSize={13} color="text.secondary">{t}</Typography><Typography fontSize={22} fontWeight={800}>{v}</Typography></Grid>
              ))}
            </Grid>
            <Box sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
              {d.hoje.proximo
                ? <Typography fontSize={14}>Próximo: <b>{d.hoje.proximo.inicio.slice(11, 16)}</b> · {d.hoje.proximo.cliente} · {d.hoje.proximo.servicos} com {d.hoje.proximo.prof.split(' ')[0]}</Typography>
                : <Typography fontSize={14} color="text.secondary">Nenhum horário pendente para hoje.</Typography>}
              <Typography fontSize={13} color="text.secondary" mt={0.5}>Caixa {d.hoje.caixa_aberto ? 'aberto' : 'fechado'}{d.hoje.faltas ? ` · ${d.hoje.faltas} falta(s) hoje` : ''}</Typography>
            </Box>
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <Painel titulo="Precisa da sua atenção" sub="O que pede uma decisão sua agora.">
            {!d.atencao.length && (
              <Stack direction="row" spacing={1} alignItems="center"><CheckCircleOutline sx={{ color: '#3CCB7F' }} /><Typography>Tudo em ordem por aqui.</Typography></Stack>
            )}
            {d.atencao.map((a: any, k: number) => (
              <Stack key={k} direction="row" spacing={1.5} alignItems="center" onClick={() => nav(a.link)}
                sx={{ py: 1.2, px: 1, borderRadius: 1.5, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' }, borderBottom: '1px solid #26282F' }}>
                {a.nivel === 'alto' ? <ErrorOutline sx={{ color: STATUS.alto }} /> : <WarningAmberOutlined sx={{ color: STATUS.medio }} />}
                <Box flex={1}><Typography fontWeight={600} fontSize={15}>{a.titulo}</Typography><Typography fontSize={13} color="text.secondary">{a.detalhe}</Typography></Box>
                <Chip size="small" variant="outlined" label={a.nivel === 'alto' ? 'Urgente' : 'Atenção'} />
                <ChevronRight sx={{ color: 'text.secondary' }} />
              </Stack>
            ))}
          </Painel>
        </Grid>
      </Grid>

      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Painel titulo="Mês atual" sub="Faturamento diário" acoes={
            <Stack alignItems={{ sm: 'flex-end' }} spacing={0.5}>
              <Typography sx={{ fontFamily: TITULO, fontSize: 32, lineHeight: 1.1 }}>{reais(i.faturamento.v)}</Typography>
              <Variacao v={i.faturamento.var} rotulo={`antes ${reais(i.faturamento.ant)} (${diaMes(d.comparado_de)} a ${diaMes(d.comparado_ate)})`} />
            </Stack>}>
            <Diario dias={d.diario.dias} />
            <Grid container spacing={2} sx={{ borderTop: `1px solid ${TRILHO}`, mt: 2, pt: 2, mb: 2.5 }}>
              {[['Atendimentos', i.atendimentos.v], ['Comandas e avulsos', d.diario.avulsas], ['Ticket médio', brl(i.ticket.v)], ['Clientes', i.clientes.v]].map(([r, v]) => (
                <Grid key={r} size={6}><Rotulo>{r}</Rotulo><Typography fontSize={20} fontWeight={700}>{v}</Typography></Grid>
              ))}
            </Grid>
            <Box mb={1.5}><Rotulo>Por origem</Rotulo></Box>
            <Barras itens={d.diario.origens} />
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Painel titulo="Últimos 12 meses" sub="Faturamento mensal"
            acoes={<ToggleButtonGroup size="small" exclusive value={verTabela ? 't' : 'g'} onChange={(_, v) => v && setVerTabela(v === 't')}>
              <ToggleButton value="g">Gráfico</ToggleButton><ToggleButton value="t">Tabela</ToggleButton></ToggleButtonGroup>}>
            {verTabela ? (
              <Box sx={{ overflowX: 'auto' }}><Table size="small">
                <TableHead><TableRow>{['Mês', ...SERIES.map((s) => s.nome), 'Total'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }} align={c === 'Mês' ? 'left' : 'right'}>{c}</TableCell>)}</TableRow></TableHead>
                <TableBody>{d.serie.map((m: any) => (
                  <TableRow key={m.mes}><TableCell>{m.rotulo}{m.parcial ? '*' : ''}</TableCell>
                    {SERIES.map((s) => <TableCell key={s.k} align="right">{brl(m[s.k])}</TableCell>)}
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{brl(m.assinaturas + m.servicos + m.produtos)}</TableCell></TableRow>
                ))}</TableBody>
              </Table><Typography fontSize={12} color="text.secondary" mt={1}>* até hoje</Typography></Box>
            ) : <Meses serie={d.serie} />}
            <Box sx={{ borderTop: `1px solid ${TRILHO}`, mt: 3, pt: 2, mb: 1.5 }}><Rotulo>De onde vem o dinheiro · {d.mes_rotulo}</Rotulo></Box>
            <Barras itens={d.mix.map((m: any) => { const s = SERIES.find((x) => x.nome.startsWith(m.categoria)); return { ...m, nome: s?.nome || m.categoria || 'Outros', cor: s?.cor || '#8A8D98' }; })} />
            <Typography fontSize={13} color="text.secondary">Quanto maior a parte das assinaturas, mais previsível é o seu mês.</Typography>
          </Painel>
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Painel titulo="Unidades" sub="Mês atual até hoje">
            <Box sx={{ overflowX: 'auto' }}><Table size="small">
              <TableHead><TableRow>{['Unidade', 'Faturamento', 'Variação', 'Comandas', 'Ticket'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
              <TableBody>{d.unidades.map((u: any) => (
                <TableRow key={u.id}><TableCell sx={{ fontWeight: 600 }}>{u.nome}</TableCell><TableCell>{brl(u.faturamento)}</TableCell>
                  <TableCell>{u.var === null ? '—' : <Variacao v={u.var} rotulo="" />}</TableCell><TableCell>{u.comandas}</TableCell><TableCell>{brl(u.ticket)}</TableCell></TableRow>
              ))}</TableBody>
            </Table></Box>
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Painel titulo="Equipe no mês" sub="Faturado nas comandas" acoes={<Button size="small" endIcon={<ChevronRight />} onClick={() => nav('/performance/indicadores')}>Indicadores</Button>}>
            {d.equipe.map((p: any, k: number) => (
              <Stack key={p.id} direction="row" spacing={1.5} alignItems="center" mb={1.2}>
                <Typography width={26} fontWeight={800} color={k < 3 ? 'primary' : 'text.secondary'}>{k + 1}º</Typography>
                <Typography width={{ xs: 90, sm: 150 }} fontWeight={600} noWrap>{p.nome}</Typography>
                <Box flex={1} sx={{ height: 6, borderRadius: 3, bgcolor: TRILHO, overflow: 'hidden' }}>
                  <Box sx={{ height: '100%', width: `${(p.faturamento / maxEquipe) * 100}%`, bgcolor: AZUL, borderRadius: 3 }} />
                </Box>
                <Typography width={100} textAlign="right" fontWeight={700}>{brl(p.faturamento)}</Typography>
                <Typography width={80} fontSize={13} color="text.secondary" display={{ xs: 'none', sm: 'block' }}>{p.atendimentos} atend.</Typography>
              </Stack>
            ))}
          </Painel>
        </Grid>
      </Grid>
      </ThemeProvider>
    </Box>
  );
}
