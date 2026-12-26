import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert, Box, Button, Card, Chip, Grid, IconButton, InputAdornment, LinearProgress, Slider, Stack, Tab, Table, TableBody, TableCell, TableHead,
  TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Refresh from '@mui/icons-material/Refresh';
import TrendingUp from '@mui/icons-material/TrendingUp';
import TrendingDown from '@mui/icons-material/TrendingDown';
import { api, alertaErro, brl, confirmar, dataBR, toast, whatsapp } from '../api';
import { COR } from '../components/Fin';
import { lerDinheiro } from '../financeiro';

const pct = (n: number | null | undefined, c = 1) => (n === null || n === undefined ? '—' : `${n.toFixed(c).replace('.', ',')}%`);
const mesHoje = () => new Date().toISOString().slice(0, 7);
const nomeMes = (m: string) => { const s = new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };

function useDados<T = any>(url: string, params?: any) {
  const [d, setD] = useState<T | null>(null);
  const chave = JSON.stringify(params || {});
  const carregar = () => api.get(url, { params }).then((r) => setD(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, [url, chave]);
  return [d, carregar] as const;
}

function Cabeca({ titulo, sub, acoes }: { titulo: string; sub: string; acoes?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} mb={3}>
      <Box><Typography variant="h4" fontWeight={800}>{titulo}</Typography><Typography color="text.secondary" fontSize={17}>{sub}</Typography></Box>
      {acoes}
    </Stack>
  );
}
function Kpi({ t, v, s, cor }: { t: string; v: ReactNode; s?: ReactNode; cor?: string }) {
  return (
    <Card sx={{ p: { xs: 1.5, sm: 2.5 }, height: '100%' }}>
      <Typography fontSize={13} fontWeight={600} color="text.secondary">{t}</Typography>
      <Typography fontSize={{ xs: 18, sm: 28 }} fontWeight={800} color={cor}>{v}</Typography>
      {s && <Typography fontSize={13} color="text.secondary">{s}</Typography>}
    </Card>
  );
}
function Painel({ titulo, sub, children, acoes }: { titulo: string; sub?: string; children: ReactNode; acoes?: ReactNode }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" flexWrap="wrap" useFlexGap spacing={1} mb={2}>
        <Box><Typography fontWeight={700} fontSize={18}>{titulo}</Typography>{sub && <Typography color="text.secondary" fontSize={14}>{sub}</Typography>}</Box>{acoes}
      </Stack>
      {children}
    </Card>
  );
}
function Barra({ v, max, cor = COR.azul, h = 10 }: { v: number; max: number; cor?: string; h?: number }) {
  return <Box sx={{ height: h, borderRadius: h, bgcolor: '#F6F2EE', overflow: 'hidden' }}><Box sx={{ height: '100%', width: `${max ? Math.min(100, v / max * 100) : 0}%`, bgcolor: cor }} /></Box>;
}
function Colunas({ dados, alvo, rot }: { dados: { r: string; v: number; apagado?: boolean }[]; alvo?: number; rot?: (v: number) => string }) {
  const max = Math.max(...dados.map((d) => d.v), alvo || 0, 1);
  return (
    <Box sx={{ position: 'relative', height: 180, display: 'flex', alignItems: 'flex-end', gap: { xs: '2px', sm: 0.5 }, pt: 2 }}>
      {alvo ? <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: `${alvo / max * 150 + 22}px`, borderTop: `2px dashed ${COR.rosa}` }} /> : null}
      {dados.map((d) => (
        <Tooltip key={d.r} title={`${d.r}: ${rot ? rot(d.v) : d.v}`}>
          <Box flex={1} minWidth={0} textAlign="center">
            <Box sx={{ height: `${d.v / max * 150}px`, minHeight: d.v ? 3 : 0, bgcolor: d.apagado ? '#E7E1DA' : COR.azul, borderRadius: '4px 4px 0 0' }} />
            <Typography fontSize={{ xs: dados.length > 15 ? 7 : 10, sm: 10 }} color="text.secondary" mt={0.3}>{d.r}</Typography>
          </Box>
        </Tooltip>
      ))}
    </Box>
  );
}
function SeletorMes({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  return <TextField type="month" size="small" label="Mês" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />;
}

// ───────────── Margens ─────────────

export function Margens() {
  const [d, carregar] = useDados<any>('/modulos/margens');
  const [p, setP] = useState<any>(null);
  const [sim, setSim] = useState({ preco: 0, volume: 0 });
  useEffect(() => { if (d) setP({ imposto_pct: d.parametros.imposto_pct, custos_fixos: d.parametros.custos_fixos_manual ? brl(d.parametros.custos_fixos) : '',
    insumos: Object.fromEntries(d.servicos.map((s: any) => [s.id, s.insumo ? brl(s.insumo) : ''])) }); }, [d]);
  if (!d || !p) return <LinearProgress />;
  const salvar = async () => {
    try {
      await api.put('/modulos/margens', { imposto_pct: Number(String(p.imposto_pct).replace(',', '.')), custos_fixos: p.custos_fixos ? lerDinheiro(p.custos_fixos) : null,
        insumos: Object.fromEntries(Object.entries(p.insumos).map(([k, v]) => [k, v ? lerDinheiro(String(v)) : 0])) });
      toast('Parâmetros salvos'); carregar();
    } catch (e) { alertaErro(e); }
  };
  const mcPct = d.mes.mc_pct / 100;
  const fatSim = d.mes.faturamento * (1 + sim.preco / 100) * (1 + sim.volume / 100);
  const mcSim = fatSim - (d.mes.faturamento - d.mes.mc) * (1 + sim.volume / 100) * (1 + sim.preco / 100 * (d.parametros.comissao_pct + d.parametros.taxa_pct + d.parametros.imposto_pct) / 100 / Math.max(0.01, 1 - mcPct));
  const resSim = mcSim - d.parametros.custos_fixos;
  return (
    <Box>
      <Cabeca titulo="Margens" sub="Quanto sobra de cada serviço depois de comissão, taxa, imposto e insumo, e quanto você precisa vender para pagar a casa." />
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Faturamento de serviços (30 dias)" v={brl(d.mes.faturamento)} s={`${d.mes.atendimentos} serviços`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Margem de contribuição" v={brl(d.mes.mc)} s={pct(d.mes.mc_pct)} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Ponto de equilíbrio" v={d.equilibrio.faturamento ? brl(d.equilibrio.faturamento) : '—'} s={d.equilibrio.atendimentos ? `≈ ${d.equilibrio.atendimentos} serviços no mês` : ''} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Resultado (MC − custos fixos)" v={brl(d.mes.resultado)} cor={d.mes.resultado >= 0 ? COR.verde : COR.rosa} s={`custos fixos ${brl(d.parametros.custos_fixos)}`} /></Grid>
      </Grid>
      <Painel titulo="Margem de contribuição ao vivo" sub={`Comissão média ${pct(d.parametros.comissao_pct)} · taxa média das maquininhas ${pct(d.parametros.taxa_pct, 2)} · imposto ${pct(d.parametros.imposto_pct)}`}>
        <Table size="small">
          <TableHead><TableRow>{['Serviço', 'Preço', 'Comissão', 'Taxa', 'Imposto', 'Insumo', 'Margem', 'Margem/hora', 'Markup', 'Vendidos 30d'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {d.servicos.map((s: any) => (
              <TableRow key={s.id}>
                <TableCell sx={{ fontWeight: 600 }}>{s.nome}</TableCell><TableCell>{brl(s.preco)}</TableCell><TableCell>{brl(s.comissao)}</TableCell><TableCell>{brl(s.taxa)}</TableCell>
                <TableCell>{brl(s.imposto)}</TableCell>
                <TableCell sx={{ width: 120 }}><TextField size="small" variant="standard" placeholder="R$ 0,00" value={p.insumos[s.id] || ''}
                  onChange={(e) => setP({ ...p, insumos: { ...p.insumos, [s.id]: brl(lerDinheiro(e.target.value)) } })} /></TableCell>
                <TableCell><Box minWidth={130}><Typography fontWeight={700} color={s.mc_pct >= 30 ? COR.verde : s.mc_pct >= 15 ? COR.laranja : COR.rosa}>{brl(s.mc)} · {pct(s.mc_pct)}</Typography>
                  <Barra v={Math.max(0, s.mc_pct)} max={100} cor={s.mc_pct >= 30 ? COR.verde : s.mc_pct >= 15 ? COR.laranja : COR.rosa} h={6} /></Box></TableCell>
                <TableCell>{brl(s.mc_hora)}</TableCell><TableCell>{s.markup ? `${s.markup.toFixed(2).replace('.', ',')}x` : '—'}</TableCell><TableCell>{s.volume}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Typography fontSize={13} color="text.secondary" mt={1.5}>Faixas: verde a partir de 30% de margem, laranja entre 15% e 30%, vermelho abaixo de 15%. Markup = preço ÷ custos variáveis.</Typography>
      </Painel>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Painel titulo="Parâmetros" sub="Custos fixos em branco usam a média das despesas dos últimos 3 meses (sem compra de produto)." acoes={<Button variant="contained" onClick={salvar}>Salvar</Button>}>
            <Stack spacing={2}>
              <TextField label="Imposto sobre o faturamento" value={p.imposto_pct} onChange={(e) => setP({ ...p, imposto_pct: e.target.value.replace(/[^\d,.]/g, '') })}
                slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }} helperText="Simples Nacional costuma ficar entre 6% e 11%." />
              <TextField label="Custos fixos do mês" placeholder={brl(d.parametros.custos_fixos_media)} value={p.custos_fixos}
                onChange={(e) => setP({ ...p, custos_fixos: e.target.value ? brl(lerDinheiro(e.target.value)) : '' })} helperText={`Média das despesas: ${brl(d.parametros.custos_fixos_media)}`} />
            </Stack>
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Painel titulo="Simulador de cenários" sub="Mexa no preço e no volume e veja o resultado do mês.">
            <Typography fontSize={14}>Preço dos serviços: <b>{sim.preco > 0 ? '+' : ''}{sim.preco}%</b></Typography>
            <Slider value={sim.preco} min={-20} max={30} onChange={(_, v) => setSim({ ...sim, preco: v as number })} />
            <Typography fontSize={14}>Volume de atendimentos: <b>{sim.volume > 0 ? '+' : ''}{sim.volume}%</b></Typography>
            <Slider value={sim.volume} min={-30} max={50} onChange={(_, v) => setSim({ ...sim, volume: v as number })} />
            <Grid container spacing={2} mt={1}>
              <Grid size={6}><Kpi t="Faturamento" v={brl(fatSim)} /></Grid>
              <Grid size={6}><Kpi t="Resultado" v={brl(resSim)} cor={resSim >= 0 ? COR.verde : COR.rosa} s={`${resSim - d.mes.resultado >= 0 ? '+' : ''}${brl(resSim - d.mes.resultado)} vs hoje`} /></Grid>
            </Grid>
          </Painel>
        </Grid>
      </Grid>
    </Box>
  );
}

// ───────────── Uso do clube ─────────────

export function UsoClube() {
  const [mes, setMes] = useState(mesHoje());
  const [aba, setAba] = useState(0);
  const [d] = useDados<any>('/modulos/uso-clube', { mes });
  if (!d) return <LinearProgress />;
  const listas = [d.sem_visita, d.alem, d.retencao, d.lista];
  const textos = ['Pagaram e não vieram no mês. Risco alto de cancelar.', 'Consumiram mais do que pagam. Bom para fidelizar, ruim se virar regra no plano.',
    'Vieram no máximo uma vez. Chame antes do próximo débito.', 'Todos os assinantes ativos, do maior uso para o menor.'];
  return (
    <Box>
      <Cabeca titulo="Uso do clube" sub="Quantas vezes cada assinante veio no mês e o que consumiu. Veja quem usa além da conta." acoes={<SeletorMes mes={mes} setMes={setMes} />} />
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Assinantes ativos" v={d.assinantes} s={`receita ${brl(d.receita)}`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Consumido no mês (preço de tabela)" v={brl(d.consumido)} s={d.receita ? `${pct(d.consumido / d.receita * 100, 0)} da receita` : ''} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Pagaram e não vieram" v={d.sem_visita.length} cor={COR.rosa} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Usam além da conta" v={d.alem.length} cor={COR.laranja} /></Grid>
      </Grid>
      <Painel titulo="Uso por plano">
        <Table size="small">
          <TableHead><TableRow>{['Plano', 'Valor', 'Assinantes', 'Visitas/assinante', 'Receita', 'Consumido', 'Uso'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>{d.planos.map((p: any) => {
            const u = p.receita ? p.consumido / p.receita * 100 : 0;
            return (
              <TableRow key={p.id}><TableCell sx={{ fontWeight: 600 }}>{p.nome}</TableCell><TableCell>{brl(p.valor)}</TableCell><TableCell>{p.assinantes}</TableCell>
                <TableCell>{String(p.visitas_media).replace('.', ',')}</TableCell><TableCell>{brl(p.receita)}</TableCell><TableCell>{brl(p.consumido)}</TableCell>
                <TableCell sx={{ width: 180 }}><Typography fontSize={13} fontWeight={700}>{pct(u, 0)}</Typography><Barra v={u} max={150} cor={u > 100 ? COR.rosa : COR.verde} h={6} /></TableCell></TableRow>
            );
          })}</TableBody>
        </Table>
      </Painel>
      <Card sx={{ p: 3 }}>
        <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 1 }}>
          {[`Quem pagou e não veio (${d.sem_visita.length})`, `Quem usa além da conta (${d.alem.length})`, `Lista de retenção (${d.retencao.length})`, `Todos (${d.lista.length})`]
            .map((t) => <Tab key={t} label={t} sx={{ textTransform: 'none', fontWeight: 600 }} />)}
        </Tabs>
        <Typography color="text.secondary" fontSize={14} mb={2}>{textos[aba]}</Typography>
        <Table size="small">
          <TableHead><TableRow>{['Assinante', 'Plano', 'Paga', 'Visitas', 'Consumido', 'Uso', 'Última visita', ''].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {listas[aba].map((a: any) => (
              <TableRow key={a.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{a.cliente}</TableCell><TableCell>{a.plano}</TableCell><TableCell>{brl(a.valor)}</TableCell><TableCell>{a.visitas}</TableCell>
                <TableCell>{brl(a.consumido)}</TableCell><TableCell><Chip size="small" label={`${a.uso_pct}%`} color={a.uso_pct > 100 ? 'error' : a.uso_pct === 0 ? 'warning' : 'default'} variant="outlined" /></TableCell>
                <TableCell>{a.ultima_visita ? dataBR(a.ultima_visita) : 'nunca'}</TableCell>
                <TableCell align="right">{a.telefone && <IconButton size="small" href={whatsapp(a.telefone, `Oi ${a.cliente.split(' ')[0]}, tudo bem? Sentimos sua falta por aqui! Quer que eu reserve um horário para você esta semana?`)} target="_blank"><WhatsApp color="success" fontSize="small" /></IconButton>}</TableCell>
              </TableRow>
            ))}
            {!listas[aba].length && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>Ninguém nesta lista no mês.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </Box>
  );
}

// ───────────── Reajuste ─────────────

export function Reajuste() {
  const [d, carregar] = useDados<any>('/modulos/reajuste');
  const [novos, setNovos] = useState<Record<number, string>>({});
  const [churn, setChurn] = useState(5);
  const [regua, setRegua] = useState<any>(null);
  const [nome, setNome] = useState('');
  useEffect(() => { if (d) { setRegua(d.regua); setNovos(Object.fromEntries(d.planos.map((p: any) => [p.id, brl(p.valor)]))); } }, [d]);
  if (!d || !regua) return <LinearProgress />;
  const linhas = d.planos.map((p: any) => {
    const novo = lerDinheiro(novos[p.id] || '0') || p.valor;
    const ficam = Math.round(p.assinantes * (novo > p.valor ? 1 - churn / 100 : 1));
    const desc = p.consumo_mes ? (1 - novo / p.consumo_mes) * 100 : null;
    return { ...p, novo, ficam, receita_nova: novo * ficam, desc_novo: desc };
  });
  const antes = linhas.reduce((s: number, l: any) => s + l.receita, 0), depois = linhas.reduce((s: number, l: any) => s + l.receita_nova, 0);
  const salvarRegua = async () => { try { await api.put('/modulos/reajuste/regua', regua); toast('Régua salva'); carregar(); } catch (e) { alertaErro(e); } };
  const salvarCenario = async () => {
    try { await api.post('/modulos/reajuste/cenarios', { nome, churn, planos: linhas.map((l: any) => ({ id: l.id, novo: l.novo })) }); setNome(''); toast('Cenário salvo'); carregar(); } catch (e) { alertaErro(e); }
  };
  const abrir = (c: any) => { setChurn(c.churn); setNovos(Object.fromEntries(c.planos.map((p: any) => [p.id, brl(p.novo)]))); };
  const apagar = async (c: any) => { if (await confirmar(`Apagar o cenário ${c.nome}?`, '')) { await api.delete(`/modulos/reajuste/cenarios/${c.id}`).catch(alertaErro); carregar(); } };
  const corSit: Record<string, any> = { 'saudável': 'success', 'no limite': 'warning', 'acima da régua': 'error', 'sem dados': 'default' };
  return (
    <Box>
      <Cabeca titulo="Reajuste" sub="Defina a sua régua de desconto, veja quanto cada plano dá de verdade e simule o reajuste antes de mexer no preço." />
      <Painel titulo="Régua de desconto" sub="Desconto real = quanto o assinante economiza em relação ao preço de tabela do que ele consome. Base: média mensal dos últimos 3 meses fechados."
        acoes={<Button variant="contained" onClick={salvarRegua}>Salvar régua</Button>}>
        <Stack direction="row" spacing={2}>
          <TextField label="Desconto alvo" value={regua.desconto_alvo} onChange={(e) => setRegua({ ...regua, desconto_alvo: e.target.value.replace(/\D/g, '') })} slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }} />
          <TextField label="Desconto máximo" value={regua.desconto_max} onChange={(e) => setRegua({ ...regua, desconto_max: e.target.value.replace(/\D/g, '') })} slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }} />
        </Stack>
      </Painel>
      <Painel titulo="Desconto real de cada plano e simulador de reajuste" sub="Digite o preço novo. Quem aumenta perde uma parte dos assinantes, conforme o cancelamento esperado.">
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap mb={2} maxWidth={500}>
          <Typography fontSize={14} whiteSpace={{ md: 'nowrap' }}>Cancelamento esperado nos planos reajustados: <b>{churn}%</b></Typography>
          <Slider value={churn} min={0} max={30} onChange={(_, v) => setChurn(v as number)} />
        </Stack>
        <Table size="small">
          <TableHead><TableRow>{['Plano', 'Assinantes', 'Consumo/mês', 'Desconto real', 'Situação', 'Sugerido pela régua', 'Preço novo', 'Desconto novo', 'Receita depois'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {linhas.map((l: any) => (
              <TableRow key={l.id}>
                <TableCell sx={{ fontWeight: 600 }}>{l.nome}<Typography fontSize={13} color="text.secondary">hoje {brl(l.valor)}</Typography></TableCell>
                <TableCell>{l.assinantes}</TableCell><TableCell>{brl(l.consumo_mes)}</TableCell><TableCell>{pct(l.desconto_real)}</TableCell>
                <TableCell><Chip size="small" label={l.situacao} color={corSit[l.situacao]} variant="outlined" /></TableCell>
                <TableCell>{l.sugerido ? <Button size="small" onClick={() => setNovos({ ...novos, [l.id]: brl(l.sugerido) })}>{brl(l.sugerido)}</Button> : '—'}</TableCell>
                <TableCell sx={{ width: 130 }}><TextField size="small" value={novos[l.id] || ''} onChange={(e) => setNovos({ ...novos, [l.id]: brl(lerDinheiro(e.target.value)) })} /></TableCell>
                <TableCell>{pct(l.desc_novo)}</TableCell>
                <TableCell>{brl(l.receita_nova)}<Typography fontSize={12} color="text.secondary">{l.ficam} assinantes</Typography></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Grid container spacing={2} mt={1}>
          <Grid size={{ xs: 12, md: 4 }}><Kpi t="Receita hoje" v={brl(antes)} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><Kpi t="Receita no cenário" v={brl(depois)} cor={depois >= antes ? COR.verde : COR.rosa} s={`${depois >= antes ? '+' : ''}${brl(depois - antes)} por mês`} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card sx={{ p: 2.5, height: '100%' }}>
              <Typography fontSize={13} fontWeight={600} color="text.secondary" mb={1}>Salvar este cenário</Typography>
              <Stack direction="row" spacing={1}><TextField size="small" fullWidth placeholder="Ex.: Reajuste março" value={nome} onChange={(e) => setNome(e.target.value)} />
                <Button variant="contained" onClick={salvarCenario}>Salvar</Button></Stack>
            </Card>
          </Grid>
        </Grid>
      </Painel>
      <Painel titulo="Cenários salvos">
        {!d.cenarios.length ? <Typography color="text.secondary">Nenhum cenário salvo ainda.</Typography> : d.cenarios.map((c: any) => (
          <Stack key={c.id} direction="row" alignItems="center" spacing={2} sx={{ py: 1, borderBottom: '1px solid #F4F1EE' }}>
            <Box flex={1}><Typography fontWeight={600}>{c.nome}</Typography><Typography fontSize={13} color="text.secondary">{c.criado_em.slice(0, 16)} · {c.por} · cancelamento {c.churn}%</Typography></Box>
            <Button onClick={() => abrir(c)}>Abrir no simulador</Button><IconButton onClick={() => apagar(c)}><DeleteOutline /></IconButton>
          </Stack>
        ))}
      </Painel>
    </Box>
  );
}

// ───────────── Metas ─────────────

export function Metas() {
  const [mes, setMes] = useState(mesHoje());
  const [d, carregar] = useDados<any>('/modulos/metas', { mes });
  const [ed, setEd] = useState<any>(null);
  if (!d) return <LinearProgress />;
  const salvar = async () => {
    try { await api.put('/modulos/metas', { mes, premiacao: ed.premiacao, valores: Object.fromEntries(Object.entries(ed.valores).map(([k, v]) => [k, lerDinheiro(String(v))])) }); setEd(null); toast('Metas salvas'); carregar(); }
    catch (e) { alertaErro(e); }
  };
  return (
    <Box>
      <Cabeca titulo="Metas" sub="A meta do mês de cada unidade, dividida em duas quinzenas. Nos últimos 5 dias de cada quinzena o acompanhamento vira diário."
        acoes={<Stack direction="row" spacing={1.5}><SeletorMes mes={mes} setMes={setMes} />
          <Button variant="contained" onClick={() => setEd({ premiacao: d.premiacao, valores: Object.fromEntries(d.filiais.map((f: any) => [f.id, brl(f.meta)])) })}>Definir metas</Button></Stack>} />
      {ed && (
        <Painel titulo={`Metas de ${nomeMes(mes)}`} acoes={<Stack direction="row" spacing={1}><Button onClick={() => setEd(null)}>Cancelar</Button><Button variant="contained" onClick={salvar}>Salvar</Button></Stack>}>
          <Grid container spacing={2}>
            {d.filiais.map((f: any) => <Grid key={f.id} size={{ xs: 12, md: 4 }}><TextField fullWidth label={`Meta ${f.nome}`} value={ed.valores[f.id]} onChange={(e) => setEd({ ...ed, valores: { ...ed.valores, [f.id]: brl(lerDinheiro(e.target.value)) } })} /></Grid>)}
            <Grid size={12}><TextField fullWidth multiline label="Premiação da equipe" value={ed.premiacao} onChange={(e) => setEd({ ...ed, premiacao: e.target.value })} /></Grid>
          </Grid>
        </Painel>
      )}
      <Alert severity="success" icon={false} sx={{ mb: 3 }}><b>Premiação:</b> {d.premiacao}</Alert>
      {d.filiais.map((f: any) => (
        <Painel key={f.id} titulo={f.nome} sub={`Meta ${brl(f.meta)} · feito ${brl(f.feito)} (${pct(f.pct, 0)}) · fechamento previsto ${brl(f.previsto)}`}
          acoes={<Chip label={f.previsto >= f.meta ? 'No ritmo de bater' : 'Abaixo do ritmo'} color={f.previsto >= f.meta ? 'success' : 'warning'} />}>
          <Barra v={f.feito} max={f.meta} cor={f.pct >= 100 ? COR.verde : COR.azul} h={14} />
          <Grid container spacing={2} mt={1}>
            {f.quinzenas.map((q: any) => (
              <Grid key={q.quinzena} size={{ xs: 12, md: 6 }}>
                <Card variant="outlined" sx={{ p: 2.5 }}>
                  <Stack direction="row" justifyContent="space-between"><Typography fontWeight={700}>{q.quinzena}ª quinzena</Typography><Typography color="text.secondary" fontSize={14}>{dataBR(q.de)} a {dataBR(q.ate)}</Typography></Stack>
                  <Typography fontSize={24} fontWeight={800} mt={1}>{brl(q.feito)} <Typography component="span" color="text.secondary">de {brl(q.meta)}</Typography></Typography>
                  <Barra v={q.feito} max={q.meta} cor={q.pct >= 100 ? COR.verde : COR.azul} />
                  <Grid container spacing={1} mt={1.5}>
                    <Grid size={{ xs: 6, sm: 4 }}><Typography fontSize={12} color="text.secondary">Quanto precisa por dia</Typography><Typography fontWeight={700}>{q.restantes ? brl(q.por_dia) : '—'}</Typography></Grid>
                    <Grid size={{ xs: 6, sm: 4 }}><Typography fontSize={12} color="text.secondary">Dias restantes</Typography><Typography fontWeight={700}>{q.restantes}</Typography></Grid>
                    <Grid size={{ xs: 6, sm: 4 }}><Typography fontSize={12} color="text.secondary">Fechamento previsto</Typography><Typography fontWeight={700} color={q.previsto >= q.meta ? COR.verde : COR.laranja}>{brl(q.previsto)}</Typography></Grid>
                  </Grid>
                  <Typography fontSize={13} fontWeight={600} mt={2} mb={0.5}>Reta final (dia a dia)</Typography>
                  {q.reta_final.map((x: any) => (
                    <Stack key={x.data} direction="row" spacing={1.5} alignItems="center" mb={0.5}>
                      <Typography fontSize={13} width={50}>{x.data.slice(8)}/{x.data.slice(5, 7)}</Typography>
                      <Box flex={1}><Barra v={x.valor} max={Math.max(x.alvo * 1.5, x.valor)} cor={x.futuro ? '#E7E1DA' : x.valor >= x.alvo ? COR.verde : COR.laranja} /></Box>
                      <Typography fontSize={13} width={110} textAlign="right">{x.futuro ? `alvo ${brl(x.alvo)}` : brl(x.valor)}</Typography>
                    </Stack>
                  ))}
                </Card>
              </Grid>
            ))}
          </Grid>
          <Typography fontSize={13} fontWeight={600} mt={2}>Faturamento por dia (linha rosa = média diária da meta)</Typography>
          <Colunas dados={f.serie.map((x: any) => ({ r: x.data.slice(8), v: x.valor, apagado: x.futuro }))} alvo={f.meta / f.serie.length} rot={brl} />
        </Painel>
      ))}
    </Box>
  );
}

// ───────────── Carreira ─────────────

export function Carreira() {
  const [d, carregar] = useDados<any>('/modulos/carreira');
  const [niv, setNiv] = useState<any[] | null>(null);
  if (!d) return <LinearProgress />;
  const salvar = async () => { try { await api.put('/modulos/carreira/niveis', { niveis: niv }); setNiv(null); toast('Níveis salvos'); carregar(); } catch (e) { alertaErro(e); } };
  const aplicar = async () => {
    if (!(await confirmar('Aplicar a comissão do nível no cadastro de cada profissional?', 'Vale para os próximos atendimentos. O nível é o do mês fechado.'))) return;
    try { const r = await api.post('/modulos/carreira/aplicar'); toast(`${r.data.alterados} profissionais atualizados`); carregar(); } catch (e) { alertaErro(e); }
  };
  const dif = d.equipe.filter((p: any) => p.comissao_diferente).length;
  return (
    <Box>
      <Cabeca titulo="Carreira" sub="Monte a trilha de carreira, defina a comissão de cada nível e acompanhe quem está pronto para subir."
        acoes={<Stack direction="row" spacing={1}><Button variant="outlined" onClick={() => setNiv(d.niveis.map((n: any) => ({ ...n })))}>Editar níveis</Button>
          <Button variant="contained" disabled={!dif} onClick={aplicar}>Aplicar comissões{dif ? ` (${dif})` : ''}</Button></Stack>} />
      {niv ? (
        <Painel titulo="Níveis da equipe" sub="Mínimo de atendimentos finalizados no mês para estar no nível." acoes={<Stack direction="row" spacing={1}><Button onClick={() => setNiv(null)}>Cancelar</Button><Button variant="contained" onClick={salvar}>Salvar</Button></Stack>}>
          {niv.map((n, i) => (
            <Stack key={i} direction="row" spacing={2} mb={1.5} alignItems="center">
              <TextField size="small" label="Nível" value={n.nome} onChange={(e) => setNiv(niv.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
              <TextField size="small" label="Mínimo de atendimentos" type="number" value={n.min} disabled={i === 0} onChange={(e) => setNiv(niv.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)))} />
              <TextField size="small" label="Comissão" type="number" value={n.comissao} onChange={(e) => setNiv(niv.map((x, j) => (j === i ? { ...x, comissao: e.target.value } : x)))}
                slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }} />
              <IconButton disabled={niv.length <= 2} onClick={() => setNiv(niv.filter((_, j) => j !== i))}><DeleteOutline /></IconButton>
            </Stack>
          ))}
          <Button onClick={() => setNiv([...niv, { nome: 'Novo nível', min: (Number(niv[niv.length - 1].min) || 0) + 50, comissao: 50 }])}>Adicionar nível</Button>
        </Painel>
      ) : (
        <Grid container spacing={2} mb={3}>
          {d.niveis.map((n: any, i: number) => (
            <Grid key={n.nome} size={{ xs: 6, md: 12 / Math.min(4, d.niveis.length) }}>
              <Card sx={{ p: { xs: 1.5, sm: 2.5 }, borderTop: `4px solid ${[COR.lilas, COR.azul, COR.verde, COR.laranja, COR.rosa][i % 5]}` }}>
                <Typography fontWeight={800} fontSize={20}>{n.nome}</Typography>
                <Typography color="text.secondary" fontSize={{ xs: 13, sm: 16 }}>a partir de {n.min} atend./mês</Typography>
                <Typography fontWeight={700} fontSize={22} mt={1}>{n.comissao}% <Typography component="span" color="text.secondary" fontSize={14}>de comissão</Typography></Typography>
                <Typography fontSize={13} color="text.secondary">{d.equipe.filter((p: any) => p.nivel === n.nome).length} profissionais</Typography>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
      <Painel titulo="Quem sobe e quem cai no ritmo do mês" sub={`Nível atual pelo mês fechado (${nomeMes(d.mes_base)}). Tendência pelo ritmo de ${nomeMes(d.mes)}.`}>
        <Table>
          <TableHead><TableRow>{['Profissional', 'Nível', 'Mês fechado', 'Mês atual', 'Ritmo (projeção)', 'Faturamento do mês', 'Tendência', 'Comissão'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {d.equipe.map((p: any) => (
              <TableRow key={p.id}>
                <TableCell><Stack direction="row" spacing={1} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: 5, bgcolor: p.cor || COR.azul }} /><Typography fontWeight={600}>{p.nome}</Typography></Stack></TableCell>
                <TableCell><Chip label={p.nivel} size="small" color="primary" variant="outlined" /></TableCell>
                <TableCell>{p.atendimentos_mes_passado}</TableCell><TableCell>{p.atendimentos_mes}</TableCell>
                <TableCell>{p.ritmo}{p.proximo && <Typography fontSize={12} color="text.secondary">{p.faltam ? `faltam ${p.faltam} para ${p.proximo}` : `ritmo de ${p.proximo}`}</Typography>}</TableCell>
                <TableCell>{brl(p.faturamento_mes)}</TableCell>
                <TableCell>{p.tendencia === 'sobe' ? <Chip size="small" icon={<TrendingUp />} label={`sobe p/ ${p.nivel_projetado}`} color="success" />
                  : p.tendencia === 'cai' ? <Chip size="small" icon={<TrendingDown />} label={`cai p/ ${p.nivel_projetado}`} color="error" /> : <Chip size="small" label="mantém" />}</TableCell>
                <TableCell>{p.comissao_servico_pct}%{p.comissao_diferente && <Typography fontSize={12} color={COR.laranja}>nível pede {p.comissao_nivel}%</Typography>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Painel>
    </Box>
  );
}

// ───────────── Indicadores ─────────────

export function Indicadores() {
  const [mes, setMes] = useState(mesHoje());
  const [d] = useDados<any>('/modulos/indicadores', { mes });
  if (!d) return <LinearProgress />;
  const a = d.atual, b = d.anterior;
  const varia = (x: number, y: number) => (y ? `${x >= y ? '▲' : '▼'} ${pct(Math.abs((x - y) / y * 100), 0)} vs mês anterior` : '');
  const maxFat = Math.max(...d.profissionais.map((p: any) => p.faturamento), 1);
  return (
    <Box>
      <Cabeca titulo="Indicadores" sub="Indicadores avançados de gestão. Entenda o negócio a fundo." acoes={<SeletorMes mes={mes} setMes={setMes} />} />
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Faturamento" v={brl(a.faturamento)} s={varia(a.faturamento, b.faturamento)} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Ticket médio (comanda)" v={brl(a.ticket)} s={varia(a.ticket, b.ticket)} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Retenção" v={pct(a.retencao, 0)} s="clientes do mês anterior que voltaram" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Ocupação da agenda" v={pct(a.ocupacao, 0)} s="horas atendidas ÷ horas de expediente" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Atendimentos" v={a.atendimentos} s={varia(a.atendimentos, b.atendimentos)} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Clientes atendidos" v={a.clientes} s={`${a.novos} novos cadastros`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Faltas (no-show)" v={a.faltas} s={pct(a.no_show)} cor={a.no_show > 8 ? COR.rosa : undefined} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Produtividade" v={a.atendimentos && d.profissionais.length ? (a.atendimentos / d.profissionais.length).toFixed(0) : '—'} s="atendimentos por profissional" /></Grid>
      </Grid>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Painel titulo="Faturamento, 6 meses"><Colunas dados={d.serie.map((x: any) => ({ r: x.mes.slice(5) + '/' + x.mes.slice(2, 4), v: x.faturamento }))} rot={brl} /></Painel>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Painel titulo="Retenção e ocupação, 6 meses">
            <Table size="small"><TableHead><TableRow>{['Mês', 'Retenção', 'Ocupação', 'Ticket', 'No-show'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
              <TableBody>{d.serie.map((x: any) => <TableRow key={x.mes}><TableCell>{x.mes.slice(5)}/{x.mes.slice(0, 4)}</TableCell><TableCell>{pct(x.retencao, 0)}</TableCell><TableCell>{pct(x.ocupacao, 0)}</TableCell><TableCell>{brl(x.ticket)}</TableCell><TableCell>{pct(x.no_show)}</TableCell></TableRow>)}</TableBody></Table>
          </Painel>
        </Grid>
      </Grid>
      <Painel titulo="Faturamento por profissional">
        {d.profissionais.map((p: any) => (
          <Stack key={p.id} direction="row" flexWrap={{ xs: 'wrap', md: 'nowrap' }} useFlexGap spacing={{ xs: 1, md: 2 }} alignItems="center" mb={1.2}>
            <Typography width={{ xs: '100%', md: 180 }} fontWeight={600} noWrap>{p.nome}</Typography>
            <Box flex={1}><Barra v={p.faturamento} max={maxFat} cor={p.cor || COR.azul} h={12} /></Box>
            <Typography width={110} textAlign="right" fontWeight={700}>{brl(p.faturamento)}</Typography>
            <Typography width={{ xs: '100%', md: 190 }} fontSize={13} color="text.secondary">{p.atendimentos} atend. · ticket {brl(p.ticket)}</Typography>
          </Stack>
        ))}
      </Painel>
      <Painel titulo="Quem parou de aparecer" sub="Clientes com 2 ou mais visitas que não voltam há 35 a 90 dias.">
        <Table size="small"><TableBody>
          {d.sumiram.map((c: any) => (
            <TableRow key={c.id}><TableCell sx={{ fontWeight: 600 }}>{c.nome}</TableCell><TableCell>{c.visitas} visitas</TableCell><TableCell>última em {dataBR(c.ultima)}</TableCell>
              <TableCell align="right">{c.telefone && <Button size="small" startIcon={<WhatsApp />} color="success" href={whatsapp(c.telefone, `Oi ${c.nome.split(' ')[0]}, faz tempo que você não aparece! Bora marcar um horário?`)} target="_blank">Chamar</Button>}</TableCell></TableRow>
          ))}
          {!d.sumiram.length && <TableRow><TableCell sx={{ color: 'text.secondary' }}>Ninguém sumido no período.</TableCell></TableRow>}
        </TableBody></Table>
      </Painel>
    </Box>
  );
}

// ───────────── Ao vivo ─────────────

const PERIODOS: [string, string][] = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['semana', 'Semana'], ['mes', 'Mês']];

export function AoVivo() {
  const [d, carregar] = useDados<any>('/modulos/ao-vivo');
  const [per, setPer] = useState('hoje');
  useEffect(() => { const t = setInterval(carregar, 60000); return () => clearInterval(t); }, []);
  if (!d) return <LinearProgress />;
  const b = d[per];
  const rk = d.ranking[per === 'ontem' ? 'hoje' : per === 'mes' ? 'mes' : per === 'semana' ? 'semana' : 'hoje'];
  const maxRk = Math.max(...rk.map((r: any) => r.v), 1);
  return (
    <Box>
      <Cabeca titulo="Ao vivo" sub={`A operação ao vivo, de ontem, da semana e do mês, unidade por unidade. Atualizado às ${d.agora.slice(11, 16)}.`}
        acoes={<Stack direction="row" spacing={1}>
          <Tabs value={per} onChange={(_, v) => setPer(v)}>{PERIODOS.map(([k, t]) => <Tab key={k} value={k} label={t} sx={{ textTransform: 'none', fontWeight: 600 }} />)}</Tabs>
          <IconButton onClick={carregar}><Refresh /></IconButton></Stack>} />
      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Faturamento" v={brl(b.faturamento)} s={per === 'hoje' ? `projeção do dia ${brl(d.hoje.projecao)} · média do dia da semana ${brl(d.hoje.media_mesmo_dia)}` : `${dataBR(b.de)} a ${dataBR(b.ate)}`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Ticket médio" v={brl(b.ticket)} s={`${b.comandas} comandas`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Agendamentos" v={b.agendamentos} s={`${b.feitos} atendidos · ${b.faltas} faltas`} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Kpi t="Ocupação" v={pct(b.ocupacao, 0)} s="da capacidade de expediente" /></Grid>
      </Grid>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Painel titulo="Por unidade">
            <Table size="small"><TableHead><TableRow>{['Unidade', 'Faturamento', 'Ticket', 'Agend.', 'Ocupação'].map((c) => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
              <TableBody>{b.filiais.map((f: any) => (
                <TableRow key={f.id}><TableCell sx={{ fontWeight: 600 }}>{f.nome}</TableCell><TableCell>{brl(f.faturamento)}</TableCell><TableCell>{brl(f.ticket)}</TableCell><TableCell>{f.agendamentos}</TableCell>
                  <TableCell sx={{ width: 160 }}><Typography fontSize={13}>{pct(f.ocupacao, 0)}</Typography><Barra v={f.ocupacao} max={100} h={6} cor={f.ocupacao >= 65 ? COR.verde : COR.laranja} /></TableCell></TableRow>
              ))}</TableBody></Table>
          </Painel>
          <Painel titulo={`Ranking por profissional · ${PERIODOS.find((p) => p[0] === (per === 'ontem' ? 'hoje' : per))![1]}`}>
            {!rk.length && <Typography color="text.secondary">Sem comandas no período.</Typography>}
            {rk.map((r: any, i: number) => (
              <Stack key={r.id} direction="row" spacing={2} alignItems="center" mb={1}>
                <Typography width={24} fontWeight={800} color={i < 3 ? 'primary' : 'text.secondary'}>{i + 1}º</Typography>
                <Typography width={170} fontWeight={600} noWrap>{r.nome}</Typography>
                <Box flex={1}><Barra v={r.v} max={maxRk} cor={r.cor || COR.azul} /></Box>
                <Typography width={100} textAlign="right" fontWeight={700}>{brl(r.v)}</Typography>
                <Typography width={70} fontSize={13} color="text.secondary">{r.n} atend.</Typography>
              </Stack>
            ))}
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Painel titulo="Próximos de hoje">
            {!d.proximos.length && <Typography color="text.secondary">Nenhum horário pendente hoje.</Typography>}
            {d.proximos.map((a: any) => (
              <Stack key={a.id} direction="row" spacing={2} sx={{ py: 1, borderBottom: '1px solid #F4F1EE' }}>
                <Typography fontWeight={800} width={50}>{a.hora}</Typography>
                <Box flex={1}><Typography fontWeight={600}>{a.cliente}</Typography><Typography fontSize={13} color="text.secondary">{a.servicos} · {a.profissional}</Typography></Box>
                {a.status === 'chegou' && <Chip size="small" label="chegou" color="success" />}
              </Stack>
            ))}
          </Painel>
        </Grid>
      </Grid>
    </Box>
  );
}

