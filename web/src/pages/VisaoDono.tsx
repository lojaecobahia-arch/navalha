import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Grid, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { api, alertaErro, brl } from '../api';
import { useAppSelector } from '../store';
import { nomePlano, usePlano } from '../plano';

// Paleta categórica validada (3 primeiras posições, seguras para daltonismo em todos os pares)
const SERIES = [
  { k: 'assinaturas', nome: 'Assinaturas', cor: '#257de0' },
  { k: 'servicos', nome: 'Serviços avulsos', cor: '#f47230' },
  { k: 'produtos', nome: 'Produtos', cor: '#00b894' },
] as const;
const CAT_COR: Record<string, string> = { Assinaturas: '#257de0', 'Serviços': '#f47230', Produtos: '#00b894' };
const STATUS = { alto: '#dc3c3d', medio: '#f18a59' };
const pctTxt = (n: number) => `${n.toFixed(1).replace('.', ',')}%`;

function Variacao({ v, rotulo = 'vs mês passado' }: { v: number | null; rotulo?: string }) {
  if (v === null || v === undefined) return <Typography fontSize={13} color="text.secondary">sem base de comparação</Typography>;
  const sobe = v >= 0;
  return (
    <Stack direction="row" alignItems="center" spacing={0.3}>
      {sobe ? <ArrowUpward sx={{ fontSize: 15, color: '#0aac23' }} /> : <ArrowDownward sx={{ fontSize: 15, color: '#dc3c3d' }} />}
      <Typography fontSize={13} fontWeight={700} color="text.primary">{pctTxt(Math.abs(v))}</Typography>
      <Typography fontSize={13} color="text.secondary">{rotulo}</Typography>
    </Stack>
  );
}

function Indicador({ titulo, valor, rodape, destaque }: { titulo: string; valor: ReactNode; rodape?: ReactNode; destaque?: boolean }) {
  return (
    <Card sx={{ p: 2.5, height: '100%', ...(destaque ? { bgcolor: '#4F4030', color: '#fff' } : {}) }}>
      <Typography fontSize={13} fontWeight={600} sx={{ opacity: destaque ? 0.8 : 1 }} color={destaque ? 'inherit' : 'text.secondary'}>{titulo}</Typography>
      <Typography fontSize={30} fontWeight={800} lineHeight={1.25} my={0.5}>{valor}</Typography>
      {rodape}
    </Card>
  );
}

function Painel({ titulo, sub, acoes, children }: { titulo: string; sub?: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <Card sx={{ p: 3, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={2}>
        <Box><Typography fontWeight={700} fontSize={18}>{titulo}</Typography>{sub && <Typography color="text.secondary" fontSize={14}>{sub}</Typography>}</Box>
        {acoes}
      </Stack>
      {children}
    </Card>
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
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: ALT + 24, borderBottom: '1px solid #ECE8E3' }}>
        {serie.map((m) => {
          const total = m.assinaturas + m.servicos + m.produtos;
          const segs = SERIES.map((s) => ({ ...s, v: m[s.k] as number })).filter((s) => s.v > 0);
          return (
            <Tooltip key={m.mes} arrow placement="top" title={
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
        {serie.map((m) => <Typography key={m.mes} flex={1} textAlign="center" fontSize={11} color="text.secondary">{m.rotulo}</Typography>)}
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
        <TextField select size="small" label="Unidade" value={filial} onChange={(e) => setFilial(Number(e.target.value))} sx={{ minWidth: 200 }}>
          <MenuItem value={0}>Todas as unidades</MenuItem>
          {d.unidades_lista.map((u: any) => <MenuItem key={u.id} value={u.id}>{u.nome}</MenuItem>)}
        </TextField>
      </Stack>

      {/* Indicadores logo na abertura */}
      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador destaque titulo="Faturamento do mês" valor={brl(i.faturamento.v)}
          rodape={<Typography fontSize={13} sx={{ opacity: 0.85 }}>{i.faturamento.var === null ? 'sem base de comparação' : `${i.faturamento.var >= 0 ? '▲' : '▼'} ${pctTxt(Math.abs(i.faturamento.var))} vs ${brl(i.faturamento.ant)} no mesmo período`}</Typography>} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador titulo="Projeção para o mês" valor={brl(i.projecao.v)}
          rodape={<Variacao v={i.projecao.var} rotulo={`vs ${brl(i.projecao.mes_passado)} do mês passado`} />} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Indicador titulo="Resultado (faturamento − despesas)" valor={brl(i.resultado.v)}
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
            <Box sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: '#FAF7F4' }}>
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
              <Stack direction="row" spacing={1} alignItems="center"><CheckCircleOutline sx={{ color: '#0aac23' }} /><Typography>Tudo em ordem por aqui.</Typography></Stack>
            )}
            {d.atencao.map((a: any, k: number) => (
              <Stack key={k} direction="row" spacing={1.5} alignItems="center" onClick={() => nav(a.link)}
                sx={{ py: 1.2, px: 1, borderRadius: 1.5, cursor: 'pointer', '&:hover': { bgcolor: '#FAF7F4' }, borderBottom: '1px solid #F4F1EE' }}>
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
        <Grid size={{ xs: 12, lg: 8 }}>
          <Painel titulo="Faturamento dos últimos 12 meses" sub="Assinaturas, serviços avulsos e produtos. O mês atual vai até hoje."
            acoes={<ToggleButtonGroup size="small" exclusive value={verTabela ? 't' : 'g'} onChange={(_, v) => v && setVerTabela(v === 't')}>
              <ToggleButton value="g">Gráfico</ToggleButton><ToggleButton value="t">Tabela</ToggleButton></ToggleButtonGroup>}>
            {verTabela ? (
              <Table size="small">
                <TableHead><TableRow>{['Mês', ...SERIES.map((s) => s.nome), 'Total'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }} align={c === 'Mês' ? 'left' : 'right'}>{c}</TableCell>)}</TableRow></TableHead>
                <TableBody>{d.serie.map((m: any) => (
                  <TableRow key={m.mes}><TableCell>{m.rotulo}{m.parcial ? ' (até hoje)' : ''}</TableCell>
                    {SERIES.map((s) => <TableCell key={s.k} align="right">{brl(m[s.k])}</TableCell>)}
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{brl(m.assinaturas + m.servicos + m.produtos)}</TableCell></TableRow>
                ))}</TableBody>
              </Table>
            ) : <Meses serie={d.serie} />}
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Painel titulo="De onde vem o dinheiro" sub={`Mix de ${d.mes_rotulo}`}>
            <Box sx={{ display: 'flex', gap: '2px', height: 14, borderRadius: '4px', overflow: 'hidden', mb: 2.5 }}>
              {d.mix.map((m: any) => <Box key={m.categoria} sx={{ width: `${m.pct}%`, bgcolor: CAT_COR[m.categoria] || '#958574' }} />)}
            </Box>
            {d.mix.map((m: any) => (
              <Stack key={m.categoria} direction="row" alignItems="center" spacing={1.2} mb={1.5}>
                <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: CAT_COR[m.categoria] || '#958574' }} />
                <Typography flex={1}>{m.categoria === 'Serviços' ? 'Serviços avulsos' : m.categoria}</Typography>
                <Typography fontWeight={700}>{brl(m.v)}</Typography>
                <Typography width={56} textAlign="right" color="text.secondary">{pctTxt(m.pct)}</Typography>
              </Stack>
            ))}
            <Typography fontSize={13} color="text.secondary" mt={1}>Quanto maior a parte das assinaturas, mais previsível é o seu mês.</Typography>
          </Painel>
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Painel titulo="Unidades" sub="Mês atual até hoje. Variação contra o mês passado até o mesmo dia.">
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
          <Painel titulo="Equipe no mês" sub="Faturado nas comandas de cada profissional." acoes={<Button size="small" endIcon={<ChevronRight />} onClick={() => nav('/performance/indicadores')}>Indicadores</Button>}>
            {d.equipe.map((p: any, k: number) => (
              <Stack key={p.id} direction="row" spacing={1.5} alignItems="center" mb={1.2}>
                <Typography width={22} fontWeight={800} color={k < 3 ? 'primary' : 'text.secondary'}>{k + 1}º</Typography>
                <Typography width={150} fontWeight={600} noWrap>{p.nome}</Typography>
                <Box flex={1} sx={{ height: 10, borderRadius: '4px', bgcolor: '#F6F2EE', overflow: 'hidden' }}>
                  <Box sx={{ height: '100%', width: `${(p.faturamento / maxEquipe) * 100}%`, bgcolor: '#257de0', borderRadius: '0 4px 4px 0' }} />
                </Box>
                <Typography width={100} textAlign="right" fontWeight={700}>{brl(p.faturamento)}</Typography>
                <Typography width={80} fontSize={13} color="text.secondary">{p.atendimentos} atend.</Typography>
              </Stack>
            ))}
          </Painel>
        </Grid>
      </Grid>
    </Box>
  );
}
