import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Pagination, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import ChevronRight from '@mui/icons-material/ChevronRight';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import AddOutlined from '@mui/icons-material/AddOutlined';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import { ymd } from '../datas';
import { lerDinheiro } from '../financeiro';
import { useOpcoes } from './Relatorios';

const pct = (n: number) => `${(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
const int = (n: number) => (n || 0).toLocaleString('pt-BR');
const dh = (s?: string | null) => (s ? `${dataBR(s)} ${s.slice(11, 16)}` : '—');
const SELO: Record<string, [string, string]> = {
  'Em aberto': ['#FEF3C7', '#92400E'], Alterado: ['#E0E7FF', '#3730A3'], Anterior: ['#F6F5F3', '#4F463C'], 'Com ajuste': ['#FCE7F3', '#9D174D'],
};

function Rotulo({ children }: { children: ReactNode }) {
  return <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.2, color: 'text.secondary', textTransform: 'uppercase' }}>{children}</Typography>;
}
function Cab({ titulo, sub, acoes }: { titulo: string; sub: string; acoes?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} mb={3}>
      <Box><Typography variant="h5" fontWeight={700}>{titulo}</Typography><Typography color="text.secondary">{sub}</Typography></Box>
      {acoes}
    </Stack>
  );
}

/** Gerar histórico: escolhe o período e o % do pote. */
function GerarHistorico({ aberto, onClose }: { aberto: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const h = new Date();
  const [f, setF] = useState({ de: ymd(new Date(h.getFullYear(), h.getMonth() - 1, 1)), ate: ymd(new Date(h.getFullYear(), h.getMonth(), 0)), pct: '' });
  const gerar = async () => {
    try {
      const r = await api.post('/pote/historicos', { de: f.de, ate: f.ate, pct: f.pct ? Number(f.pct) : undefined });
      toast('Histórico gerado');
      onClose();
      nav(`/clube/pote/distribuicao?id=${r.data.id}`);
    } catch (e) { alertaErro(e); }
  };
  return (
    <Dialog open={aberto} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle fontWeight={700}>Gerar histórico</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" fontSize={14} mb={2}>Calcula o pote do período com as assinaturas pagas e as fichas dos serviços de assinante, e guarda o resultado. Se o período já tiver histórico, vira uma nova versão.</Typography>
        <Stack spacing={2}>
          <TextField type="date" label="Data inicial" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label="Data final" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="% do pote" placeholder="Usa o da parametrização de comissões" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value.replace(/[^\d.]/g, '') })} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Cancelar</Button><Button variant="contained" onClick={gerar}>Gerar</Button></DialogActions>
    </Dialog>
  );
}

export function PoteHistoricos() {
  const opc = useOpcoes();
  const nav = useNavigate();
  const [f, setF] = useState({ de: '', ate: '', filial: '', profissional: '' });
  const [lista, setLista] = useState<any[]>([]);
  const [pag, setPag] = useState(1);
  const [gerar, setGerar] = useState(false);
  const carregar = (filtro = f) => api.get('/pote/historicos', { params: Object.fromEntries(Object.entries(filtro).filter(([, v]) => v)) })
    .then((r) => { setLista(r.data); setPag(1); }).catch(alertaErro);
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const h = new Date();
  const atalhos: [string, string, string][] = [
    ['Últimos 12 meses', ymd(new Date(h.getFullYear(), h.getMonth() - 12, 1)), ymd(h)], ['Últimos 6 meses', ymd(new Date(h.getFullYear(), h.getMonth() - 6, 1)), ymd(h)],
    ['Últimos 3 meses', ymd(new Date(h.getFullYear(), h.getMonth() - 3, 1)), ymd(h)], ['Mês passado', ymd(new Date(h.getFullYear(), h.getMonth() - 1, 1)), ymd(new Date(h.getFullYear(), h.getMonth(), 0))],
  ];
  const pagina = lista.slice((pag - 1) * 10, pag * 10);
  return (
    <Box>
      <Card sx={{ p: 4, mb: 3 }}>
        <Cab titulo="Históricos do Pote" sub="Potes já calculados e guardados, do mais recente para o mais antigo."
          acoes={<Box><Button variant="contained" startIcon={<AddOutlined />} onClick={() => setGerar(true)}>Gerar histórico</Button></Box>} />
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mb={2.5}>
          <Rotulo>Atalho</Rotulo>
          {atalhos.map(([n, de, ate]) => <Chip key={n} label={n} clickable variant={f.de === de && f.ate === ate ? 'filled' : 'outlined'} color={f.de === de && f.ate === ate ? 'primary' : 'default'}
            onClick={() => { const x = { ...f, de, ate }; setF(x); carregar(x); }} />)}
        </Stack>
        <Grid container spacing={2} alignItems="center">
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}><TextField fullWidth type="date" label="DATA INICIAL" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}><TextField fullWidth type="date" label="DATA FINAL" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <TextField select fullWidth label="FILIAL" value={f.filial} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} onChange={(e) => setF({ ...f, filial: e.target.value })}>
              <MenuItem value="">Todas</MenuItem>{(opc?.filiais || []).map((o) => <MenuItem key={o.id} value={o.id}>{o.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <TextField select fullWidth label="PROFISSIONAL" value={f.profissional} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} onChange={(e) => setF({ ...f, profissional: e.target.value })}>
              <MenuItem value="">Todos</MenuItem>{(opc?.profissionais || []).map((o) => <MenuItem key={o.id} value={o.id}>{o.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}><Button fullWidth variant="contained" size="large" onClick={() => carregar()}>Filtrar</Button></Grid>
        </Grid>
      </Card>
      <Card sx={{ p: 4 }}>
        <Typography variant="h6" fontWeight={600}>Históricos</Typography>
        <Typography color="text.secondary" mb={2}>{lista.length} {lista.length === 1 ? 'histórico' : 'históricos'}. Clique em um para abrir a distribuição.</Typography>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>{['Período', 'Filiais', 'Profissionais', 'Pote', 'Gerado em', 'Abrir distribuição'].map((c) => (
                <TableCell key={c} sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>{c}</TableCell>))}</TableRow>
            </TableHead>
            <TableBody>
              {!lista.length && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>Nenhum histórico no período.</TableCell></TableRow>}
              {pagina.map((x) => (
                <TableRow key={x.id} hover sx={{ cursor: 'pointer' }} onClick={() => nav(`/clube/pote/distribuicao?id=${x.id}`)}>
                  <TableCell>
                    <Typography fontWeight={600}>{x.rotulo}</Typography>
                    <Typography fontSize={13} color="text.secondary">{dataBR(x.de)} a {dataBR(x.ate)} · Versão {x.versao}</Typography>
                    <Stack direction="row" spacing={0.5} mt={0.5} flexWrap="wrap" useFlexGap>
                      {x.status === 'salvo' && <Chip size="small" label="Salva" sx={{ bgcolor: '#DCFCE7', color: '#166534' }} />}
                      {x.selos.map((s: string) => <Chip key={s} size="small" label={s} sx={{ bgcolor: (SELO[s] || ['#F6F5F3'])[0], color: (SELO[s] || ['', '#514437'])[1] }} />)}
                    </Stack>
                  </TableCell>
                  <TableCell>{x.filiais.join(', ')}</TableCell>
                  <TableCell>{x.profissionais}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{brl(x.pote)}</TableCell>
                  <TableCell>
                    <Typography fontSize={14}>{dh(x.gerado_em)} por {x.gerado_por}</Typography>
                    {x.atualizado_em && <Typography fontSize={12} color="text.secondary">Atualizado em {dh(x.atualizado_em)} por {x.atualizado_por}</Typography>}
                  </TableCell>
                  <TableCell><Button endIcon={<ChevronRight />}>Ver distribuição</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {lista.length > 0 && (
          <Stack direction="row" justifyContent="space-between" alignItems="center" mt={2}>
            <Typography fontSize={14} color="text.secondary">Mostrando {(pag - 1) * 10 + 1}–{Math.min(pag * 10, lista.length)} de {lista.length} históricos</Typography>
            <Pagination count={Math.ceil(lista.length / 10)} page={pag} onChange={(_, p) => setPag(p)} color="primary" />
          </Stack>
        )}
      </Card>
      <GerarHistorico aberto={gerar} onClose={() => setGerar(false)} />
    </Box>
  );
}

/** Ajustar receita de uma filial (soma ou subtração). */
function AjustarReceita({ h, aberto, onClose, onSalvo }: { h: any; aberto: boolean; onClose: () => void; onSalvo: (d: any) => void }) {
  const [f, setF] = useState({ filial_id: '', tipo: 'subtracao', valor: '', descricao: '' });
  useEffect(() => { if (aberto) setF({ filial_id: String(h?.dados.unidades[0]?.filial_id || ''), tipo: 'subtracao', valor: '', descricao: '' }); }, [aberto, h]);
  const salvar = async () => {
    try {
      const r = await api.post(`/pote/historicos/${h.id}/ajustes`, { ...f, filial_id: Number(f.filial_id), valor: lerDinheiro(f.valor) });
      toast('Receita ajustada');
      onSalvo(r.data);
      onClose();
    } catch (e) { alertaErro(e); }
  };
  return (
    <Dialog open={aberto} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle fontWeight={700}>Ajustar receita</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" fontSize={14} mb={2}>O ajuste muda a base do pote da filial e recalcula a distribuição.</Typography>
        <Stack spacing={2}>
          <TextField select label="Filial" value={f.filial_id} onChange={(e) => setF({ ...f, filial_id: e.target.value })}>
            {(h?.dados.unidades || []).map((u: any) => <MenuItem key={u.filial_id} value={String(u.filial_id)}>{u.filial}</MenuItem>)}
          </TextField>
          <TextField select label="Tipo" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            <MenuItem value="subtracao">Subtração</MenuItem><MenuItem value="soma">Soma</MenuItem>
          </TextField>
          <TextField label="Valor" placeholder="R$ 0,00" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />
          <TextField label="Descrição" placeholder="Ex.: estorno de mensalidade" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Cancelar</Button><Button variant="contained" onClick={salvar}>Ajustar</Button></DialogActions>
    </Dialog>
  );
}

export function PoteDistribuicao() {
  const [sp, setSp] = useSearchParams();
  const [lista, setLista] = useState<any[]>([]);
  const [h, setH] = useState<any>(null);
  const [filial, setFilial] = useState('');
  const [aba, setAba] = useState(0);
  const [ajustar, setAjustar] = useState(false);
  const id = sp.get('id');

  useEffect(() => { api.get('/pote/historicos').then((r) => { setLista(r.data); if (!id && r.data[0]) setSp({ id: String(r.data[0].id) }, { replace: true }); }).catch(alertaErro); }, []); // eslint-disable-line
  useEffect(() => { if (id) api.get(`/pote/historicos/${id}`).then((r) => setH(r.data)).catch(alertaErro); }, [id]);

  const unid = useMemo(() => (h ? h.dados.unidades.filter((u: any) => !filial || u.filial_id === Number(filial)) : []), [h, filial]);
  const profs = useMemo(() => (h ? h.dados.profissionais.filter((p: any) => !filial || p.filial_id === Number(filial)) : []), [h, filial]);
  if (!lista.length && !h) return <Card sx={{ p: 6, textAlign: 'center' }}><Typography color="text.secondary">Nenhum histórico ainda. Gere um em Pote › Históricos.</Typography></Card>;
  if (!h) return null;

  const soma = (k: string) => unid.reduce((s: number, u: any) => s + (u[k] || 0), 0);
  const fichas = soma('fichas'), pote = soma('pote'), base = soma('base'), fica = soma('fica');
  const salvar = async () => {
    if (!(await confirmar('Salvar a distribuição?', 'Depois de salva, ajustes só com um novo histórico.'))) return;
    try { await api.post(`/pote/historicos/${h.id}/salvar`); toast('Distribuição salva'); setH({ ...h, status: 'salvo' }); } catch (e) { alertaErro(e); }
  };
  const removerAjuste = async (i: number) => {
    if (!(await confirmar('Remover este ajuste?'))) return;
    try { setH((await api.delete(`/pote/historicos/${h.id}/ajustes/${i}`)).data); } catch (e) { alertaErro(e); }
  };
  const pdfProf = (p: any) => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><head><title>Pote ${h.rotulo} - ${p.nome}</title><style>body{font-family:Arial;padding:32px}td{padding:6px 12px;border-bottom:1px solid #ddd}</style></head><body>
      <h2>Pote · ${h.rotulo}</h2><p>${dataBR(h.de)} a ${dataBR(h.ate)} · Versão ${h.versao}</p><h3>${p.nome}</h3><table>
      <tr><td>Serviços de assinante</td><td>${int(p.servicos)}</td></tr><tr><td>Fichas</td><td>${int(p.fichas)}</td></tr>
      <tr><td>Participação nas fichas</td><td>${pct(p.part_fichas)}</td></tr><tr><td>Receita considerada</td><td>${brl(p.receita_considerada)}</td></tr>
      <tr><td><b>Comissão do pote</b></td><td><b>${brl(p.comissao)}</b></td></tr></table></body></html>`);
    w.document.close();
    w.print();
  };
  const cab = (c: string[]) => <TableRow>{c.map((x, i) => <TableCell key={x} align={i ? 'right' : 'left'} sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{x}</TableCell>)}</TableRow>;

  return (
    <Box>
      <Card sx={{ p: 4, mb: 3 }}>
        <Cab titulo="Distribuição do Pote" sub="Resultado guardado do período, por unidade e por profissional."
          acoes={<Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<PictureAsPdfOutlined />} onClick={() => window.print()}>Gerar PDF</Button>
            <Button variant="contained" disabled={h.status === 'salvo'} onClick={salvar}>{h.status === 'salvo' ? 'Distribuição salva' : 'Salvar distribuição'}</Button>
          </Stack>} />
        <Grid container spacing={2} mb={2}>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField select fullWidth label="FILIAL" value={filial} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} onChange={(e) => setFilial(e.target.value)}>
              <MenuItem value="">Todas</MenuItem>{h.dados.unidades.map((u: any) => <MenuItem key={u.filial_id} value={String(u.filial_id)}>{u.filial}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <TextField select fullWidth label="HISTÓRICO" value={String(h.id)} onChange={(e) => setSp({ id: e.target.value })}>
              {lista.map((x) => <MenuItem key={x.id} value={String(x.id)}>{x.rotulo} · versão {x.versao}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
        <Grid container spacing={2}>
          {[['Período', `${dataBR(h.de)} a ${dataBR(h.ate)}`], ['Filiais', h.dados.unidades.map((u: any) => u.filial).join(', ')], ['Gerado em', `${dh(h.gerado_em)} por ${h.gerado_por}`],
            ['Versão', `Versão ${h.versao}${h.atual ? ' (atual)' : ''}`], ['Distribuição', h.status === 'salvo' ? 'Salva' : 'Em aberto']].map(([a, b]) => (
            <Grid key={a} size={{ xs: 6, md: 2.4 }}><Rotulo>{a}</Rotulo><Typography fontWeight={600} mt={0.5}>{b}</Typography></Grid>
          ))}
        </Grid>
      </Card>

      <Card sx={{ p: 4, mb: 3 }}>
        <Rotulo>Pote · {h.rotulo} — Um pote por filial · {h.pct}%</Rotulo>
        <Typography color="text.secondary" mt={1} mb={3}>
          O pote é {h.pct}% da receita dos assinantes pagantes de cada filial, depois dos ajustes. Ele é dividido entre os profissionais pelas fichas: cada serviço de assinante finalizado vale as fichas daquele serviço.
        </Typography>
        <Grid container spacing={2}>
          {[['Pote', brl(pote), `${pct(h.pct)} das assinaturas`], ['Pago aos profissionais', brl(pote), `${profs.length} profissionais`], ['Fica na empresa', brl(fica), `Margem ${pct(base ? (fica / base) * 100 : 0)}`],
            ['A cada 100 fichas', brl(fichas ? (pote / fichas) * 100 : 0), 'média da rede']].map(([a, b, c]) => (
            <Grid key={a} size={{ xs: 12, sm: 6, md: 3 }}>
              <Box sx={{ border: '1px solid #F0ECE7', borderRadius: 3, p: 2.5 }}><Rotulo>{a}</Rotulo><Typography variant="h5" fontWeight={700} mt={1}>{b}</Typography><Typography fontSize={13} color="text.secondary">{c}</Typography></Box>
            </Grid>
          ))}
        </Grid>
        <Typography fontSize={14} color="text.secondary" mt={2}>{int(soma('servicos'))} serviços de assinante geraram as fichas do período.</Typography>
      </Card>

      <Card sx={{ p: 4, mb: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6" fontWeight={600}>Pote por unidade</Typography>
          <Button variant="outlined" disabled={h.status === 'salvo'} onClick={() => setAjustar(true)}>Ajustar receita</Button>
        </Stack>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>{cab(['Unidade', 'Assinantes pagantes', 'Receita dos assinantes pagantes', 'Ajustes', 'Base do pote', `Pote base · ${h.pct}%`, 'Diferenciada', 'Pago aos profissionais',
              'Fica na empresa', 'Margem', 'Fichas', 'Vale a cada 100 fichas', 'Com a diferenciada'])}</TableHead>
            <TableBody>
              {unid.map((u: any) => (
                <TableRow key={u.filial_id}>
                  {[u.filial, int(u.assinantes_pagantes), brl(u.receita), brl(u.ajustes), brl(u.base), brl(u.pote), brl(u.diferenciada), brl(u.pago), brl(u.fica), pct(u.margem), int(u.fichas),
                    brl(u.a_cada_100), brl(u.a_cada_100)].map((v, i) => <TableCell key={i} align={i ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap', fontWeight: i ? 400 : 600 }}>{v}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {h.ajustes.length > 0 && (
          <Box mt={2}>
            <Rotulo>Ajustes</Rotulo>
            {h.ajustes.map((a: any, i: number) => (
              <Stack key={i} direction="row" spacing={2} alignItems="center" sx={{ py: 1, borderBottom: '1px solid #F4F1EE' }}>
                <Chip size="small" label={a.tipo === 'soma' ? 'Soma' : 'Subtração'} color={a.tipo === 'soma' ? 'success' : 'error'} variant="outlined" />
                <Typography sx={{ width: 120 }}>{h.dados.unidades.find((u: any) => u.filial_id === a.filial_id)?.filial}</Typography>
                <Typography flex={1}>{a.descricao}</Typography>
                <Typography fontSize={13} color="text.secondary">{a.usuario} · {dh(a.em)}</Typography>
                <Typography fontWeight={700} sx={{ width: 120, textAlign: 'right' }}>{a.tipo === 'soma' ? '+' : '−'} {brl(a.valor)}</Typography>
                {h.status !== 'salvo' && <IconButton size="small" onClick={() => removerAjuste(i)}><DeleteOutline fontSize="small" /></IconButton>}
              </Stack>
            ))}
          </Box>
        )}
      </Card>

      <Card sx={{ p: 4 }}>
        <Typography variant="h6" fontWeight={600}>Resultado por filial e profissional</Typography>
        <Typography color="text.secondary" mb={1}>Fichas, participação e comissão de cada um.</Typography>
        <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 2 }}><Tab label="Resumo" /><Tab label="Serviços" /><Tab label="Fichas" /></Tabs>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>{cab(aba === 0 ? ['Filial e profissional', 'Serviços', 'Fichas', 'Particip. fichas %', 'Receita bruta', 'Receita considerada', 'Particip. receita %', 'A cada 100 fichas', 'Comissão', 'Fica na empresa', 'PDF']
              : aba === 1 ? ['Filial e profissional', 'Serviços de assinante', 'Média de fichas por serviço', 'Comissão por serviço', 'Comissão']
                : ['Filial e profissional', 'Fichas', 'Particip. fichas %', 'A cada 100 fichas', 'Comissão'])}</TableHead>
            <TableBody>
              {unid.map((u: any) => (
                <Box component="tbody" key={u.filial_id} sx={{ display: 'contents' }}>
                  <TableRow sx={{ bgcolor: '#FAF8F6' }}><TableCell colSpan={11} sx={{ fontWeight: 700 }}>{u.filial}</TableCell></TableRow>
                  {profs.filter((p: any) => p.filial_id === u.filial_id).map((p: any) => {
                    const linha = aba === 0 ? [p.nome, int(p.servicos), int(p.fichas), pct(p.part_fichas), brl(p.receita_bruta), brl(p.receita_considerada), pct(p.part_fichas), brl(p.a_cada_100), brl(p.comissao), brl(p.fica)]
                      : aba === 1 ? [p.nome, int(p.servicos), (p.servicos ? p.fichas / p.servicos : 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }), brl(p.servicos ? p.comissao / p.servicos : 0), brl(p.comissao)]
                        : [p.nome, int(p.fichas), pct(p.part_fichas), brl(p.a_cada_100), brl(p.comissao)];
                    return (
                      <TableRow key={p.profissional_id} hover>
                        {linha.map((v, i) => <TableCell key={i} align={i ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap', pl: i ? undefined : 4 }}>{v}</TableCell>)}
                        {aba === 0 && <TableCell align="right"><IconButton size="small" onClick={() => pdfProf(p)}><PictureAsPdfOutlined fontSize="small" /></IconButton></TableCell>}
                      </TableRow>
                    );
                  })}
                  {!profs.some((p: any) => p.filial_id === u.filial_id) && <TableRow><TableCell colSpan={11} sx={{ color: 'text.secondary', pl: 4 }}>Nenhum serviço de assinante no período.</TableCell></TableRow>}
                </Box>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Card>
      <AjustarReceita h={h} aberto={ajustar} onClose={() => setAjustar(false)} onSalvo={setH} />
    </Box>
  );
}
