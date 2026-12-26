import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, Link, MenuItem, Stack, Tab, Table, TableBody,
  TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import EventNote from '@mui/icons-material/EventNote';
import History from '@mui/icons-material/History';
import WarningAmber from '@mui/icons-material/WarningAmber';
import Check from '@mui/icons-material/Check';
import ArrowBack from '@mui/icons-material/ArrowBack';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import AddCircleOutline from '@mui/icons-material/AddCircleOutline';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import { lerDinheiro } from '../financeiro';
import { ymd } from '../datas';
import { MARCA } from '../theme';
import Ranking from './RankingComissoes';

const AZUL = 'var(--nv-primaria)';
const TIPOS = [['servicos', 'Serviços comanda'], ['pote', 'Pote'], ['produtos', 'Produtos']] as const;
const AJUSTE: Record<string, string> = { vale: 'Vale', desconto: 'Desconto', bonus: 'Bônus' };

const d = (s: string) => { const [a, m, x] = s.split('-').map(Number); return new Date(a, m - 1, x); };
const diasEntre = (de: string, ate: string) => Math.round((d(ate).getTime() - d(de).getTime()) / 86400000) + 1;
const periodoDoMes = (ano: number, mes0: number, dia: number) =>
  dia <= 1 ? { de: ymd(new Date(ano, mes0, 1)), ate: ymd(new Date(ano, mes0 + 1, 0)) } : { de: ymd(new Date(ano, mes0 - 1, dia)), ate: ymd(new Date(ano, mes0, dia - 1)) };
/** Último período "mês" já encerrado. */
function proximaSugestao(dia: number) {
  const hoje = ymd(new Date());
  for (let i = 0; i < 3; i++) {
    const r = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
    const p = periodoDoMes(r.getFullYear(), r.getMonth(), dia);
    if (p.ate < hoje) return p;
  }
  return null;
}

function Cartao({ icone, titulo, sub, children, acao }: { icone: ReactNode; titulo: string; sub?: ReactNode; children?: ReactNode; acao?: ReactNode }) {
  return (
    <Card sx={{ p: 2.5, mb: 2.5, borderRadius: 3, boxShadow: '0 1px 3px rgba(16,24,40,.06)' }}>
      <Stack direction="row" spacing={1.5} alignItems="flex-start" mb={children ? 2 : 0}>
        <Box sx={{ bgcolor: '#F9F7F4', color: AZUL, borderRadius: 2, width: 36, height: 36, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{icone}</Box>
        <Box flex={1}>
          <Typography fontWeight={700} fontSize={15}>{titulo}</Typography>
          {sub && <Typography fontSize={12.5} color="text.secondary">{sub}</Typography>}
        </Box>
        {acao}
      </Stack>
      {children}
    </Card>
  );
}
const Rotulo = ({ children }: { children: ReactNode }) => <Typography fontSize={11} fontWeight={700} letterSpacing={0.6} color="text.secondary" mb={0.8}>{children}</Typography>;
const BotaoAzul = (p: any) => <Button variant="contained" {...p} sx={{ bgcolor: AZUL, borderRadius: 2, textTransform: 'none', fontWeight: 600, px: 2.5, py: 1, ...(p.sx || {}) }} />;

// ───────────────────────────── Página ─────────────────────────────
export default function Comissoes() {
  const [sp, setSp] = useSearchParams();
  const aba = sp.get('aba') || 'fechamento';
  return (
    <Box>
      <Typography fontSize={30} fontWeight={700} fontFamily="Fraunces, Georgia, serif">Comissões</Typography>
      <Typography color="text.secondary" fontSize={14}>Gere o fechamento do período, confira, envie ao app e acompanhe o pagamento.</Typography>
      <Tabs value={aba} onChange={(_, v) => setSp(v === 'fechamento' ? {} : { aba: v })} sx={{ my: 2, minHeight: 40, position: 'sticky', top: { xs: 64, md: 78 }, zIndex: 9, bgcolor: 'background.default', borderBottom: '1px solid #E8E2DA', '& .MuiTab-root': { textTransform: 'none', minHeight: 40, fontSize: 13 } }}>
        <Tab value="fechamento" label="Fechamento" />
        <Tab value="ranking" label="Ranking" />
        <Tab value="parametrizacao" label="Parametrização" />
      </Tabs>
      {aba === 'fechamento' && <Fechamento />}
      {aba === 'ranking' && <Ranking />}
      {aba === 'parametrizacao' && <Parametrizacao />}
    </Box>
  );
}

// ───────────────────────────── Fechamento ─────────────────────────────
function Fechamento() {
  const [sp, setSp] = useSearchParams();
  const sel = Number(sp.get('fechamento')) || null;
  const setSel = (id: number | null) => setSp(id ? { fechamento: String(id) } : {});
  const [modo, setModo] = useState<'mes' | 'pers'>('mes');
  const [meses, setMeses] = useState<any[]>([]);
  const [mes, setMes] = useState('');
  const [per, setPer] = useState({ de: '', ate: '' });
  const [lista, setLista] = useState<any[]>([]);
  const [gerando, setGerando] = useState(false);

  const carregar = useCallback(() => {
    api.get('/comissoes/meses').then((r) => {
      setMeses(r.data);
      if (r.data[0]) { setMes((m) => m || `${r.data[0].de}|${r.data[0].ate}`); setPer((p) => (p.de ? p : { de: r.data[0].de, ate: r.data[0].ate })); }
    }).catch(alertaErro);
    api.get('/comissoes/fechamentos').then((r) => setLista(r.data)).catch(alertaErro);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const periodo = modo === 'mes' ? (mes ? { de: mes.split('|')[0], ate: mes.split('|')[1] } : null) : (per.de && per.ate ? per : null);
  const gerar = async () => {
    if (!periodo) return;
    setGerando(true);
    try { const r = await api.post('/comissoes/fechamentos', periodo); toast('Comissões geradas'); setSel(r.data.id); carregar(); }
    catch (e) { alertaErro(e); } finally { setGerando(false); }
  };

  // Atalhos do período personalizado, a partir do mês da data inicial
  const base = per.de ? d(per.de) : new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const a = base.getFullYear(), m = base.getMonth();
  const seg = new Date(); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7) - 7);
  const atalhos: [string, string, string][] = [
    ['1ª quinzena', ymd(new Date(a, m, 1)), ymd(new Date(a, m, 15))],
    ['2ª quinzena', ymd(new Date(a, m, 16)), ymd(new Date(a, m + 1, 0))],
    ['Última semana', ymd(seg), ymd(new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 6))],
    ['28 ao 27', ymd(new Date(a, m - 1, 28)), ymd(new Date(a, m, 27))],
    ['Mês inteiro', ymd(new Date(a, m, 1)), ymd(new Date(a, m + 1, 0))],
  ];

  const rascunho = lista.find((f) => f.status === 'rascunho');
  const doPeriodo = periodo && lista.find((f) => f.status === 'rascunho' && f.de === periodo.de && f.ate === periodo.ate);
  if (sel) return <Detalhe key={sel} id={sel} fechar={() => setSel(null)} mudou={carregar}
    trocar={(p) => { setModo('pers'); setPer(p); setSel(null); }} />;

  return (
    <>
      <Cartao icone={<EventNote fontSize="small" />} titulo="Gerar comissões"
        sub="Escolha o período e gere o cálculo. O sistema soma avulso, comanda clube, produtos e o pote do período. Nada vai para o app nem para o Financeiro antes de você conferir e enviar.">
        <Tabs value={modo} onChange={(_, v) => setModo(v)} sx={{ minHeight: 36, mb: 2, '& .MuiTab-root': { textTransform: 'none', minHeight: 36, fontSize: 13 } }}>
          <Tab value="mes" label="Mês fechado" /><Tab value="pers" label="Personalizado" />
        </Tabs>
        {modo === 'mes' ? (
          <Box maxWidth={320}>
            <Rotulo>MÊS</Rotulo>
            <TextField select fullWidth size="small" value={mes} onChange={(e) => setMes(e.target.value)} disabled={!meses.length}>
              {meses.map((x) => <MenuItem key={x.de} value={`${x.de}|${x.ate}`}>{x.rotulo}</MenuItem>)}
            </TextField>
            <Typography fontSize={12} color="text.secondary" mt={1}>
              {meses.length ? 'Só aparecem os meses fechados que ainda não têm comissão enviada.' : 'Todos os meses fechados já têm comissão enviada.'}
            </Typography>
          </Box>
        ) : (
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-end' }}>
            <Box><Rotulo>DE</Rotulo><TextField size="small" type="date" value={per.de} onChange={(e) => setPer({ ...per, de: e.target.value })} /></Box>
            <Box><Rotulo>ATÉ</Rotulo><TextField size="small" type="date" value={per.ate} onChange={(e) => setPer({ ...per, ate: e.target.value })} /></Box>
            <Box>
              <Typography fontSize={12} color="text.secondary" mb={0.8}>Atalhos</Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {atalhos.map(([t, x, y]) => {
                  const ativo = per.de === x && per.ate === y;
                  return <Chip key={t} label={t} onClick={() => setPer({ de: x, ate: y })} variant={ativo ? 'filled' : 'outlined'}
                    sx={{ borderRadius: 5, fontSize: 12, ...(ativo ? { bgcolor: '#E0E7FF', color: AZUL, border: `1px solid ${AZUL}` } : {}) }} />;
                })}
              </Stack>
            </Box>
          </Stack>
        )}
        {periodo && (
          <Typography fontSize={13} mt={2}>
            <b>{dataBR(periodo.de)} a {dataBR(periodo.ate)}</b> <Box component="span" color="text.secondary">· {diasEntre(periodo.de, periodo.ate)} dias</Box>
            <Box component="span" color="text.secondary" fontSize={11.5} ml={1}>O Pote usa a receita das assinaturas e as fichas deste período.</Box>
          </Typography>
        )}
        <Stack direction="row" justifyContent="flex-end" flexWrap="wrap" useFlexGap spacing={1.5} mt={1.5}>
          {doPeriodo && <Button variant="outlined" onClick={() => setSel(doPeriodo.id)} sx={{ textTransform: 'none', borderRadius: 2 }}>Abrir rascunho existente</Button>}
          <BotaoAzul onClick={gerar} disabled={!periodo || gerando}>Gerar comissões</BotaoAzul></Stack>
      </Cartao>

      <Cartao icone={<History fontSize="small" />} titulo="Fechamentos anteriores" sub={lista.length ? 'Abra um fechamento para consultar em modo leitura.' : 'Nenhum fechamento ainda. Gere o primeiro acima.'}>
        {rascunho && <Typography fontSize={13} mb={1.5}>Você tem um fechamento em andamento. <Link component="button" fontWeight={700} fontSize={13} sx={{ verticalAlign: 'baseline' }} onClick={() => setSel(rascunho.id)}>Abrir</Link></Typography>}
        {lista.length > 0 && (
          <Table size="small">
            <TableHead><TableRow>{['PERÍODO', 'SITUAÇÃO', 'PROFISSIONAIS', 'A PAGAR', ''].map((h) => <TableCell key={h} sx={{ fontWeight: 700, fontSize: 11 }}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {lista.map((f) => (
                <TableRow key={f.id} hover>
                  <TableCell>{dataBR(f.de)} a {dataBR(f.ate)}</TableCell>
                  <TableCell><Situacao f={f} /></TableCell>
                  <TableCell>{f.profissionais}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{brl(f.total)}</TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => setSel(f.id)}>Abrir</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Cartao>
    </>
  );
}

function Situacao({ f }: { f: any }) {
  if (f.status === 'rascunho') return <Chip size="small" label="Rascunho" sx={{ bgcolor: '#FFF4DE', color: '#B7791F' }} />;
  if (f.contas && f.pagas === f.contas) return <Chip size="small" label="Pago" sx={{ bgcolor: '#E8FFF3', color: '#2E7D5B' }} />;
  return <Chip size="small" label={`Enviado · ${f.pagas}/${f.contas} pagas`} sx={{ bgcolor: '#F9F7F4', color: AZUL }} />;
}

function Detalhe({ id, fechar, mudou, trocar }: { id: number; fechar: () => void; mudou: () => void; trocar: (p: { de: string; ate: string }) => void }) {
  const [f, setF] = useState<any>(null);
  const [aj, setAj] = useState<any | null>(null);
  const carregar = useCallback(() => { api.get(`/comissoes/fechamentos/${id}`).then((r) => setF(r.data)).catch((e) => { alertaErro(e); if (e?.response?.status === 404) fechar(); }); }, [id]);
  useEffect(() => { carregar(); }, [carregar]);
  if (!f) return null;
  const rascunho = f.status === 'rascunho';
  const soma = (k: string) => f.linhas.reduce((s: number, l: any) => s + l[k], 0);
  const salvarAjuste = async () => {
    try { await api.post(`/comissoes/fechamentos/${id}/ajustes`, aj); toast('Ajuste lançado'); setAj(null); carregar(); mudou(); } catch (e) { alertaErro(e); }
  };
  const tirarAjuste = async (a: any) => {
    try { await api.delete(`/comissoes/fechamentos/${id}/ajustes/${a.id}`); carregar(); mudou(); } catch (e) { alertaErro(e); }
  };
  const descartar = async () => {
    if (!(await confirmar('Descartar este fechamento?', 'O cálculo e os ajustes serão apagados.'))) return;
    try { await api.delete(`/comissoes/fechamentos/${id}`); toast('Fechamento descartado'); fechar(); mudou(); } catch (e) { alertaErro(e); }
  };
  const recalcular = async () => {
    try { await api.post('/comissoes/fechamentos', { de: f.de, ate: f.ate }); toast('Valores recalculados'); carregar(); mudou(); } catch (e) { alertaErro(e); }
  };
  const enviar = async () => {
    const venc = [...new Set(Object.values(f.pagamento as Record<string, string>))].map(dataBR).join(', ');
    if (!(await confirmar('Conferiu? Enviar comissões', `Será criada uma conta a pagar por profissional e tipo no Financeiro (vencimento ${venc}). Depois de enviado, o fechamento não pode ser alterado.`))) return;
    try { await api.post(`/comissoes/fechamentos/${id}/enviar`); toast('Comissões enviadas ao Financeiro'); carregar(); mudou(); } catch (e) { alertaErro(e); }
  };

  const doTipo = (t: string, prof?: number) => f.ajustes.filter((a: any) => a.tipo === t && (!prof || a.profissional_id === prof)).reduce((x: number, a: any) => x + a.valor, 0);
  const pagas = f.pagamentos.filter((p: any) => p.pago_em).length;
  const etapa = rascunho ? 1 : f.pagamentos.length && pagas === f.pagamentos.length ? 3 : 2;
  const profs = `${f.linhas.length} ${f.linhas.length === 1 ? 'profissional' : 'profissionais'}`;
  const claro = { color: '#fff', borderColor: 'rgba(255,255,255,.35)', textTransform: 'none', borderRadius: 2 };
  const cartoes: [string, number, string][] = [
    ['AVULSO', soma('servicos') - soma('clube'), 'cliente de comanda normal'], ['COMANDA CLUBE', soma('clube'), 'cliente do clube, fora da mensalidade'],
    ['POTE ASSINATURA', soma('pote'), `serviços do plano: ${f.pote_pct}% de ${brl(f.pote_receita)}`], ['PRODUTOS', soma('produtos'), 'venda no caixa'],
    ['TOTAL DO FECHAMENTO', f.total, `${brl(doTipo('vale'))} em vales, ${brl(doTipo('desconto'))} em descontos e ${brl(doTipo('bonus'))} em bônus`]];

  return (
    <>
      <Button startIcon={<ArrowBack />} onClick={fechar} color="inherit" sx={{ textTransform: 'none', mb: 1.5 }}>Voltar aos fechamentos</Button>
      <Grid container spacing={1.5} mb={2.5}>
        {[['Gerar', 'Comissões calculadas para o período.'], ['Conferir e enviar', 'Confira o pote, os ajustes e envie.'], ['Pagamento', 'Depois do envio, dê baixa em quem receber.']].map(([t, x], n) => (
          <Grid key={t} size={{ xs: 12, md: 4 }}>
            <Card sx={{ p: 2, borderRadius: 3, height: 1 }} aria-current={n === etapa ? 'step' : undefined}>
              <Stack direction="row" spacing={1.5}>
                <Box sx={{ width: 26, height: 26, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700,
                  ...(n === etapa ? { bgcolor: AZUL, color: '#fff' } : { bgcolor: '#F0EDEA', color: n < etapa ? AZUL : 'text.secondary' }) }}>{n < etapa ? <Check sx={{ fontSize: 16 }} /> : n + 1}</Box>
                <Box><Typography fontWeight={700} fontSize={14}>{t}</Typography><Typography fontSize={12} color="text.secondary">{x}</Typography></Box>
              </Stack>
            </Card>
          </Grid>
        ))}
      </Grid>
      <Card className="nao-inverter" sx={{ bgcolor: MARCA.cafe, color: '#fff', p: 3, borderRadius: 3, mb: 2.5 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography fontSize={11} fontWeight={700} letterSpacing={1} color="rgb(var(--nv-destaque-rgb))">FECHAMENTO DE {dataBR(f.de)} A {dataBR(f.ate)}</Typography>
          <Situacao f={{ ...f, contas: f.pagamentos.length, pagas }} />
        </Stack>
        <Typography fontSize={18} my={1.5}><b>{brl(f.total)} para {profs}.</b> {rascunho ? 'Confira e envie: as contas a pagar vão para o Financeiro.' : `Enviado em ${dataBR(f.enviado_em.slice(0, 10))} ${f.enviado_em.slice(11, 16)}.`}</Typography>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(5, 1fr)' } }}>
          {cartoes.map(([t, v, x]) => (
            <Box key={t} sx={{ bgcolor: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 2, p: 2 }}>
              <Typography fontSize={11} fontWeight={700} letterSpacing={0.8} sx={{ opacity: 0.75 }}>{t}</Typography>
              <Typography fontSize={22} fontWeight={700}>{brl(v)}</Typography>
              <Typography fontSize={12} sx={{ opacity: 0.8 }}>{x}</Typography>
            </Box>
          ))}
        </Box>
        {rascunho && <>
          <Typography fontSize={12.5} mt={1.5} sx={{ opacity: 0.8 }}>Próxima ação: conferir os avisos, lançar ajustes se preciso e enviar.</Typography>
          <Stack direction="row" justifyContent="flex-end" flexWrap="wrap" useFlexGap spacing={1.5} mt={2}>
            <Button onClick={descartar} sx={{ ...claro, mr: { md: 'auto' } }}>Descartar</Button>
            <Button variant="outlined" onClick={recalcular} sx={claro}>Recalcular valores</Button>
            <Button variant="outlined" onClick={() => trocar({ de: f.de, ate: f.ate })} sx={claro}>Trocar período</Button>
            <Button variant="contained" onClick={enviar} disabled={!f.linhas.some((l: any) => l.total > 0)}
              sx={{ textTransform: 'none', borderRadius: 2, bgcolor: '#fff', color: MARCA.cafe, '&:hover': { bgcolor: '#F0EDEA' }, '&.Mui-disabled': { bgcolor: 'rgba(255,255,255,.25)' } }}>Enviar e gerar movimentações</Button>
          </Stack>
        </>}
      </Card>
      {rascunho && f.sem_conta.length > 0 && (
        <Card sx={{ border: '1px solid #B9783A', px: 2, py: 1.5, borderRadius: 2, mb: 2.5 }}>
          <Stack direction="row" spacing={1.5} alignItems="center"><WarningAmber sx={{ color: '#B9783A' }} />
            <Typography fontSize={13}><b>{f.sem_conta.join(', ')}</b> sem conta pagadora: a conta a pagar sai sem conta definida. Você pode escolher depois na Parametrização.</Typography></Stack>
        </Card>
      )}
    <Cartao icone={<EventNote fontSize="small" />} titulo="Profissionais" sub="Valores do sistema não são editados: só dá para somar ou descontar com motivo.">
      {!f.linhas.some((l: any) => l.servicos || l.produtos || l.pote) && <Typography color="text.secondary" fontSize={13} mb={2}>Nenhuma comissão neste período: não houve comandas recebidas nem atendimentos de assinantes.</Typography>}
      {f.linhas.length > 0 && !f.linhas.some((l: any) => l.fichas) && f.pote_receita > 0 && (
        <Typography color="#B7791F" fontSize={12.5} mb={1.5}>Sem fichas (atendimentos de assinantes finalizados) no período: o pote não foi distribuído.</Typography>
      )}
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small" sx={{ '& td, & th': { fontSize: 13 } }}>
          <TableHead>
            <TableRow>{['PROFISSIONAL', 'AVULSO', 'COMANDA CLUBE', 'POTE ASSINATURA', 'PRODUTOS', 'VALES', 'DESCONTOS', 'BÔNUS', 'TOTAL', ...(rascunho ? [''] : [])].map((h) => <TableCell key={h} sx={{ fontWeight: 700, fontSize: '11px !important' }}>{h}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {f.linhas.map((l: any) => (
              <TableRow key={l.profissional_id}>
                <TableCell sx={{ fontWeight: 600 }}>{l.profissional}<Typography fontSize={11} color="text.secondary">{l.filial}</Typography></TableCell>
                <TableCell>{brl(l.servicos - l.clube)}</TableCell>
                <TableCell>{brl(l.clube)}</TableCell>
                <TableCell>{brl(l.pote)}<Typography fontSize={11} color="text.secondary">{l.fichas} fichas</Typography></TableCell>
                <TableCell>{brl(l.produtos)}</TableCell>
                {['vale', 'desconto', 'bonus'].map((t) => { const v = doTipo(t, l.profissional_id); return <TableCell key={t}>{v && t !== 'bonus' ? '− ' : ''}{brl(v)}</TableCell>; })}
                <TableCell sx={{ fontWeight: 700 }}>{brl(l.total)}</TableCell>
                {rascunho && (
                  <TableCell align="right">
                    <Tooltip title="Lançar vale, desconto ou bônus">
                      <IconButton size="small" onClick={() => setAj({ profissional_id: l.profissional_id, nome: l.profissional, tipo: 'vale', valor: 0, descricao: '', sai_de: f.vales_de })}>
                        <AddCircleOutline fontSize="small" sx={{ color: AZUL }} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      {f.ajustes.length > 0 && (
        <Box mt={2}>
          <Rotulo>AJUSTES</Rotulo>
          {f.ajustes.map((a: any) => (
            <Stack key={a.id} direction="row" alignItems="center" spacing={1} sx={{ fontSize: 13, py: 0.3 }}>
              <Typography fontSize={13} flex={1}>
                {AJUSTE[a.tipo]} · {a.profissional} · <b>{brl(a.tipo === 'bonus' ? a.valor : -a.valor)}</b> · sai de {TIPOS.find(([k]) => k === a.sai_de)?.[1].toLowerCase()}{a.descricao ? ` · ${a.descricao}` : ''}
              </Typography>
              {rascunho && <IconButton size="small" onClick={() => tirarAjuste(a)}><DeleteOutline fontSize="small" sx={{ color: '#8F2C2C' }} /></IconButton>}
            </Stack>
          ))}
        </Box>
      )}
      {!rascunho && f.pagamentos.length > 0 && (
        <Box mt={2}>
          <Rotulo>PAGAMENTOS (CONTAS A PAGAR)</Rotulo>
          <Table size="small" sx={{ '& td, & th': { fontSize: 12.5 } }}>
            <TableBody>
              {f.pagamentos.map((p: any) => (
                <TableRow key={p.id}>
                  <TableCell>{p.descricao}</TableCell>
                  <TableCell>{dataBR(p.vencimento)}</TableCell>
                  <TableCell>{brl(p.valor_final)}</TableCell>
                  <TableCell>{p.pago_em ? <Chip size="small" label={`Pago em ${dataBR(p.pago_em)}`} sx={{ bgcolor: '#E8FFF3', color: '#2E7D5B' }} /> : <Chip size="small" label="Em aberto" />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Link component={RouterLink} to="/financeiro/contas-pagar" fontSize={13} display="inline-block" mt={1}>Ver em Contas a pagar</Link>
        </Box>
      )}
      <Dialog open={!!aj} onClose={() => setAj(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Ajuste · {aj?.nome}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField select label="Tipo" value={aj?.tipo || 'vale'} onChange={(e) => setAj({ ...aj, tipo: e.target.value })}>
              {Object.entries(AJUSTE).map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
            </TextField>
            <TextField label="Valor" value={brl(aj?.valor || 0)} onChange={(e) => setAj({ ...aj, valor: lerDinheiro(e.target.value) })} />
            <TextField select label={aj?.tipo === 'bonus' ? 'Entra no pagamento de' : 'Sai do pagamento de'} value={aj?.sai_de || 'servicos'} onChange={(e) => setAj({ ...aj, sai_de: e.target.value })}>
              {TIPOS.map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
            </TextField>
            <TextField label="Descrição" value={aj?.descricao || ''} onChange={(e) => setAj({ ...aj, descricao: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAj(null)}>Cancelar</Button>
          <BotaoAzul onClick={salvarAjuste} disabled={!aj?.valor}>Lançar</BotaoAzul>
        </DialogActions>
      </Dialog>
    </Cartao>
    </>
  );
}

// ───────────────────────────── Parametrização ─────────────────────────────
function Parametrizacao() {
  const [dados, setDados] = useState<any>(null);
  const [p, setP] = useState<any>(null);
  const carregar = useCallback(() => api.get('/comissoes/parametros').then((r) => { setDados(r.data); setP(r.data.parametros); }).catch(alertaErro), []);
  useEffect(() => { carregar(); }, [carregar]);
  const sujo = useMemo(() => !!dados && JSON.stringify(p) !== JSON.stringify(dados.parametros), [p, dados]);
  if (!dados || !p) return null;
  const sug = proximaSugestao(p.dia_inicio);
  const conta = (f: number, t: string) => p.contas?.[f]?.[t] ?? '';
  const setConta = (f: number, t: string, v: any) => setP({ ...p, contas: { ...p.contas, [f]: { ...(p.contas?.[f] || {}), [t]: v === '' ? null : v } } });
  const semConta = dados.filiais.reduce((s: number, f: any) => s + TIPOS.filter(([t]) => !conta(f.id, t)).length, 0);
  const salvar = async () => {
    try { await api.put('/comissoes/parametros', p); toast('Parametrização salva'); carregar(); } catch (e) { alertaErro(e); }
  };
  const dias = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  return (
    <Box pb={sujo ? 10 : 0}>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Cartao icone={<EventNote fontSize="small" />} titulo="Período padrão do fechamento"
            sub="É o período que já vem sugerido em Gerar comissões. Na hora de gerar dá para trocar por outro mês ou por datas personalizadas.">
            <Grid container spacing={1.5} alignItems="flex-end" sx={{ '& .MuiInputBase-input': { fontSize: 13 } }}>
              <Grid size={{ xs: 12, sm: 3 }}><Rotulo>COSTUMA FECHAR POR</Rotulo>
                <TextField select fullWidth size="small" value="mes"><MenuItem value="mes">Mês</MenuItem></TextField></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><Rotulo>O MÊS COMEÇA NO DIA</Rotulo>
                <TextField select fullWidth size="small" value={p.dia_inicio} onChange={(e) => setP({ ...p, dia_inicio: Number(e.target.value) })}>
                  {dias(28).map((n) => <MenuItem key={n} value={n}>{n === 1 ? 'Dia 1 (mês cheio)' : `Dia ${n}`}</MenuItem>)}
                </TextField></Grid>
              <Grid size={{ xs: 12, sm: 5 }}><Rotulo>PRÓXIMA SUGESTÃO</Rotulo>
                <TextField fullWidth size="small" disabled value={sug ? `${dataBR(sug.de)} a ${dataBR(sug.ate)}` : '—'} /></Grid>
              <Grid size={8}><Rotulo>POTE: % DA RECEITA DAS ASSINATURAS</Rotulo>
                <TextField fullWidth size="small" type="number" value={p.pote_pct} onChange={(e) => setP({ ...p, pote_pct: Number(e.target.value) })}
                  slotProps={{ htmlInput: { min: 0, max: 100, step: 1 } }} helperText="Dividido entre os profissionais pelas fichas (atendimentos de assinantes finalizados)." /></Grid>
            </Grid>
          </Cartao>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Cartao icone={<EventNote fontSize="small" />} titulo="Quando paga"
            sub="Dia do pagamento de cada tipo, de 1 a 30. Vale o primeiro dia assim depois do fim do período. Dia não útil vai para o próximo útil.">
            <Grid container spacing={1.5}>
              {TIPOS.map(([k, t]) => (
                <Grid key={k} size={4}><Rotulo>{t.toUpperCase()}</Rotulo>
                  <TextField select fullWidth size="small" value={p.pagamento[k]} onChange={(e) => setP({ ...p, pagamento: { ...p.pagamento, [k]: Number(e.target.value) } })}>
                    {dias(30).map((n) => <MenuItem key={n} value={n}>Dia {n}</MenuItem>)}
                  </TextField></Grid>
              ))}
              <Grid size={8}><Rotulo>VALES E DESCONTOS SAEM DE</Rotulo>
                <TextField select fullWidth size="small" value={p.vales_de} onChange={(e) => setP({ ...p, vales_de: e.target.value })}>
                  {TIPOS.map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
                </TextField>
                <Typography fontSize={12} color="text.secondary" mt={1}>Como cada tipo pode ser pago em um dia diferente, o vale precisa saber de qual pagamento sai. Dá para trocar em cada ajuste.</Typography>
              </Grid>
            </Grid>
          </Cartao>
        </Grid>
      </Grid>

      <Cartao icone={<EventNote fontSize="small" />} titulo="De onde sai o dinheiro (opcional)"
        sub={'Opcional: a conta aparece como "pago por" no Financeiro. Para cada filial, a conta que paga cada tipo de comissão. As contas vêm do cadastro em Financeiro › Contas bancárias.'}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>FILIAL</TableCell>
              {[['SERVIÇOS COMANDA', 'avulso e comanda clube'], ['POTE', 'serviços do plano e líder'], ['PRODUTOS', 'venda no caixa']].map(([t, s]) => (
                <TableCell key={t} sx={{ fontWeight: 700, fontSize: 11 }}>{t}<Typography fontSize={11} color="text.secondary">{s}</Typography></TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {dados.filiais.map((f: any) => (
              <TableRow key={f.id}>
                <TableCell sx={{ fontWeight: 600, textTransform: 'uppercase', fontSize: 13 }}>{f.nome}</TableCell>
                {TIPOS.map(([k]) => (
                  <TableCell key={k}>
                    <TextField select fullWidth size="small" sx={{ minWidth: 130 }} value={conta(f.id, k)} onChange={(e) => setConta(f.id, k, e.target.value)}
                      slotProps={{ select: { displayEmpty: true } }}>
                      <MenuItem value="">Sem conta</MenuItem>
                      {dados.contas.map((c: any) => <MenuItem key={c.id} value={c.id}>{c.nome}</MenuItem>)}
                    </TextField>
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={2} alignItems="center" mt={1.5}>
          <Link component={RouterLink} to="/financeiro/contas-bancarias" fontSize={13}>Cadastrar conta bancária</Link>
          {semConta > 0 && <Typography fontSize={12} color="text.secondary">{semConta} combinações sem conta: a conta a pagar sai sem conta definida.</Typography>}
        </Stack>
      </Cartao>

      {sujo && (
        <Card sx={{ position: 'fixed', bottom: 0, left: { xs: 0, md: 280 }, right: 0, zIndex: 10, px: 3, py: 1.5, borderRadius: 0, boxShadow: '0 -2px 12px rgba(0,0,0,.08)' }}>
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#B9783A' }} />
            <Typography fontSize={13} flex={1}>Alterações não salvas</Typography>
            <Button variant="outlined" color="inherit" onClick={() => setP(dados.parametros)} sx={{ textTransform: 'none', borderRadius: 2 }}>Descartar</Button>
            <BotaoAzul onClick={salvar}>Salvar parametrização</BotaoAzul>
          </Stack>
        </Card>
      )}
    </Box>
  );
}
