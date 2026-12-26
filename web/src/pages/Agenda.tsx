import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import moment from 'moment';
import { useNavigate } from 'react-router-dom';
import {
  Autocomplete, Avatar, Badge, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, ListItemIcon,
  Menu, MenuItem, Select, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import CalendarMonth from '@mui/icons-material/CalendarMonth';
import Add from '@mui/icons-material/Add';
import ReceiptLong from '@mui/icons-material/ReceiptLong';
import Tv from '@mui/icons-material/Tv';
import Store from '@mui/icons-material/Store';
import Groups from '@mui/icons-material/Groups';
import ViewAgenda from '@mui/icons-material/ViewAgenda';
import Notes from '@mui/icons-material/Notes';
import History from '@mui/icons-material/History';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Cancel from '@mui/icons-material/Cancel';
import DoneAll from '@mui/icons-material/DoneAll';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Undo from '@mui/icons-material/Undo';
import EventAvailable from '@mui/icons-material/EventAvailable';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { api, alertaErro, confirmar, iniciais, socket, toast, whatsapp } from '../api';
import EditarAgendamento from '../components/EditarAgendamento';
import NovaComanda from '../components/NovaComanda';
import { setFilial, useAppDispatch, useAppSelector } from '../store';

const INI = 8 * 60;
const FIM = 20 * 60;
const PASSO = 10;
const ALT = 41; // px por 10 min
const toMin = (s: string) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

type Ag = any;

function estilo(a: Ag) {
  if (a.status === 'faltou') return { bg: '#FDECEC', borda: '#E5484D', rotulo: 'Faltou' };
  if (a.status === 'finalizado') return { bg: '#F2EFEC', borda: '#958574', rotulo: 'Finalizado' };
  if (a.status === 'chegou') return a.com_plano ? { bg: '#FFDDA8', borda: '#E08A00', rotulo: 'Chegou (com plano)' } : { bg: '#BDEED5', borda: '#128A57', rotulo: 'Chegou (sem plano)' };
  if (a.plano_status === 'inadimplente') return { bg: '#F1E9FF', borda: '#7C3AED', rotulo: 'Cliente inadimplente' };
  if (a.com_plano) return { bg: '#FFF8E6', borda: '#F5C46B', rotulo: 'Cliente com plano' };
  return { bg: '#F2FBF6', borda: '#8FD9B6', rotulo: 'Cliente sem plano' };
}

const LEGENDA = [
  ['#E5484D', 'Faltou'], ['#E08A00', 'Chegou (com plano)'], ['#128A57', 'Chegou (sem plano)'], ['#7C3AED', 'Cliente inadimplente'],
  ['#F5C46B', 'Cliente com plano'], ['#8FD9B6', 'Cliente sem plano'], ['#958574', 'Agendamento finalizado'], ['#D7D0C8', 'Profissional não atende'],
];

function NovoAgendamento({ aberto, fechar, data, inicial, salvo }: { aberto: boolean; fechar: () => void; data: string; inicial: { prof?: number; hora?: string }; salvo: () => void }) {
  const filial = useAppSelector((s) => s.ui.filial);
  const [op, setOp] = useState<any>({ profissionais: [], clientes: [], servicos: [] });
  const enviando = useRef(false);
  useEffect(() => { if (aberto) api.get('/agenda/opcoes', { params: { filial } }).then((r) => setOp(r.data)).catch(alertaErro); }, [aberto, filial]);
  const f = useFormik({
    enableReinitialize: true,
    initialValues: { profissional_id: inicial.prof || '', cliente: null as any, servicos: [] as any[], data, hora: inicial.hora || '09:00', observacao: '' },
    validationSchema: Yup.object({
      profissional_id: Yup.number().required('Escolha o profissional'),
      cliente: Yup.object().nullable().required('Escolha o cliente'),
      servicos: Yup.array().min(1, 'Escolha ao menos um serviço'),
      hora: Yup.string().required(),
    }),
    onSubmit: async (v) => {
      if (enviando.current) return;
      enviando.current = true;
      try {
        await api.post('/agendamentos', { profissional_id: v.profissional_id, cliente_id: v.cliente.id, servicos: v.servicos.map((s) => s.id), data: v.data, hora: v.hora, observacao: v.observacao });
        toast('Agendamento criado');
        salvo();
        fechar();
      } catch (e) { alertaErro(e); } finally { enviando.current = false; }
    },
  });
  const dur = f.values.servicos.reduce((s, x) => s + x.duracao_min, 0);
  return (
    <Dialog open={aberto} onClose={fechar} fullWidth maxWidth="sm">
      <form onSubmit={f.handleSubmit}>
        <DialogTitle>Novo agendamento</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Autocomplete options={op.clientes} getOptionLabel={(o: any) => `${o.nome}${o.telefone ? ' · ' + o.telefone : ''}`} value={f.values.cliente}
              onChange={(_, v) => f.setFieldValue('cliente', v)} isOptionEqualToValue={(a: any, b: any) => a.id === b.id}
              renderInput={(p) => <TextField {...p} label="Cliente" error={!!(f.touched.cliente && f.errors.cliente)} helperText={f.touched.cliente && (f.errors.cliente as string)} />} />
            <TextField select label="Profissional" name="profissional_id" value={f.values.profissional_id} onChange={f.handleChange}
              error={!!(f.touched.profissional_id && f.errors.profissional_id)} helperText={f.touched.profissional_id && f.errors.profissional_id}>
              {op.profissionais.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
            </TextField>
            <Autocomplete multiple options={op.servicos} getOptionLabel={(o: any) => `${o.nome} (${o.duracao_min} min)`} value={f.values.servicos}
              onChange={(_, v) => f.setFieldValue('servicos', v)} isOptionEqualToValue={(a: any, b: any) => a.id === b.id}
              renderInput={(p) => <TextField {...p} label="Serviços" error={!!(f.touched.servicos && f.errors.servicos)} helperText={(f.touched.servicos && (f.errors.servicos as string)) || (dur ? `Duração total: ${dur} min` : '')} />} />
            <Stack direction="row" spacing={2}>
              <TextField type="date" label="Data" name="data" value={f.values.data} onChange={f.handleChange} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
              <TextField type="time" label="Horário" name="hora" value={f.values.hora} onChange={f.handleChange} fullWidth slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 600 } }} />
            </Stack>
            <TextField label="Observação" name="observacao" value={f.values.observacao} onChange={f.handleChange} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={fechar}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={f.isSubmitting}>Agendar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export default function Agenda() {
  const filial = useAppSelector((s) => s.ui.filial);
  const dispatch = useAppDispatch();
  const nav = useNavigate();
  const [data, setData] = useState(moment().format('YYYY-MM-DD'));
  const [d, setD] = useState<any>(null);
  const [filiais, setFiliais] = useState<any[]>([]);
  const [filtro, setFiltro] = useState<'hoje' | 'todos' | 'cheia'>('hoje');
  const [modo, setModo] = useState<'detalhado' | 'resumo'>('detalhado');
  const [novo, setNovo] = useState<{ prof?: number; hora?: string } | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; a: Ag } | null>(null);
  const [editar, setEditar] = useState<Ag>(null);
  const [comanda, setComanda] = useState(false);
  const grade = useRef<HTMLDivElement>(null);
  const inputData = useRef<HTMLInputElement>(null);

  const carregar = useCallback(() => {
    api.get('/agenda', { params: { data, filial } }).then((r) => setD(r.data)).catch(alertaErro);
  }, [data, filial]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(() => {}); }, []);
  useEffect(() => {
    const h = (e: any) => { if (e?.data === data) carregar(); };
    socket.on('agenda:alterada', h);
    return () => { socket.off('agenda:alterada', h); };
  }, [data, carregar]);

  const profs = useMemo(() => {
    if (!d) return [];
    if (filtro === 'todos') return d.profissionais;
    if (filtro === 'cheia') return d.profissionais.filter((p: any) => p.ocupacao >= 80);
    return d.profissionais.filter((p: any) => {
      const bloq = d.bloqueios.filter((b: any) => b.profissional_id === p.id).reduce((s: number, b: any) => s + toMin(b.fim) - toMin(b.inicio), 0);
      return p.qtd > 0 || bloq < FIM - INI;
    });
  }, [d, filtro]);

  const mudar = async (a: Ag, campos: { status?: string; confirmado?: boolean }) => {
    setMenu(null);
    try { await api.patch(`/agendamentos/${a.id}`, campos); setEditar(null); carregar(); } catch (e) { alertaErro(e); }
  };
  const abrirComanda = async (a: Ag) => {
    setMenu(null);
    try {
      const { data: r } = await api.post(`/agendamentos/${a.id}/comanda`);
      if (r.fora.length) toast(`Fora do cadastro, lance à mão: ${r.fora.join(', ')}`, 'info');
      nav(`/caixa/comandas?id=${r.id}`);
    } catch (e) { alertaErro(e); }
  };
  const excluir = async (a: Ag) => {
    setMenu(null);
    if (!(await confirmar('Excluir agendamento?', `${a.cliente} · ${a.inicio.slice(11)}`))) return;
    try { await api.delete(`/agendamentos/${a.id}`); toast('Agendamento excluído'); setEditar(null); carregar(); } catch (e) { alertaErro(e); }
  };
  const telaCheia = () => grade.current?.requestFullscreen?.();

  const m = moment(data);
  const c = d?.contadores;
  const horas: number[] = [];
  for (let t = INI; t < FIM; t += PASSO) horas.push(t);

  // Mensagem de Marketing › Configurações de WhatsApp com os dados do agendamento
  const confirmarWhats = async (a: any) => {
    setMenu(null);
    const w = window.open('', '_blank');
    try {
      const r = await api.get('/marketing/whatsapp/mensagem', { params: { tipo: 'confirmacao', agendamento: a.id } });
      if (w) w.location.href = whatsapp(r.data.telefone, r.data.mensagem);
    } catch (e) { w?.close(); alertaErro(e); }
  };
  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={2} mb={3}>
        <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={{ xs: 0.75, sm: 1.5 }}>
          <Typography variant="h4" fontSize={{ xs: 22, sm: 32 }}>
            {m.format('dddd').replace(/^./, (x) => x.toUpperCase())}, <Box component="span" color="primary.main">{m.format('D MMM.').replace(/^(\d+ )(.)/, (_, a, b) => a + b.toUpperCase())}</Box> {m.format('YYYY')}
          </Typography>
          <Box sx={{ position: 'relative' }}>
            <IconButton sx={{ border: '1px solid #EBE6E1', borderRadius: 2 }} size="small" onClick={() => inputData.current?.showPicker?.()}><CalendarMonth fontSize="small" /></IconButton>
            <input ref={inputData} type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', left: 0, top: 0, width: 1 }} />
          </Box>
          <IconButton sx={{ border: '1px solid #EBE6E1', borderRadius: 2 }} size="small" onClick={() => setData(m.clone().subtract(1, 'day').format('YYYY-MM-DD'))}><ChevronLeft fontSize="small" /></IconButton>
          <IconButton sx={{ border: '1px solid #EBE6E1', borderRadius: 2 }} size="small" onClick={() => setData(m.clone().add(1, 'day').format('YYYY-MM-DD'))}><ChevronRight fontSize="small" /></IconButton>
          {data !== moment().format('YYYY-MM-DD') && <Button size="small" onClick={() => setData(moment().format('YYYY-MM-DD'))}>Hoje</Button>}
        </Stack>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5}>
          <Button variant="outlined" color="inherit" startIcon={<Tv />} onClick={telaCheia}>Modo TV</Button>
          <Button variant="outlined" color="inherit" startIcon={<ReceiptLong />} onClick={() => setComanda(true)}>Nova comanda</Button>
          <Button variant="contained" startIcon={<Add />} onClick={() => setNovo({})}>Novo agendamento</Button>
        </Stack>
      </Stack>

      <Stack direction="row" gap={2} flexWrap="wrap" mb={2.5}>
        {[
          [c?.total, 'Agendamentos', 'var(--nv-primaria)', true], [c?.comClube, 'Com plano', '#F5C46B'], [c?.semClube, 'Sem plano', '#241D18'],
          [c?.chegaram, 'Chegaram', '#1FAF74'], [c?.faltaram, 'Faltaram', '#E5484D'], [c?.comandasAbertas, 'Comandas abertas', '#A855F7'],
        ].map(([v, t, cor, destaque]) => (
          <Card key={t as string} sx={{ p: 2.5, flex: '1 1 150px', ...(destaque && { borderColor: 'primary.main' }) }}>
            <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 30, color: destaque ? 'primary.main' : 'text.primary' }}>{v ?? '–'}</Typography>
            <Stack direction="row" alignItems="center" spacing={0.8}>
              <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: cor as string }} />
              <Typography fontSize={13} fontWeight={600} color="text.secondary" textTransform="uppercase">{t}</Typography>
            </Stack>
            {t === 'Comandas abertas' && !!c?.comandasOutrosDias && <Typography fontSize={13} color="text.secondary">{c.comandasOutrosDias} de outros dias</Typography>}
          </Card>
        ))}
      </Stack>

      <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center" mb={2}>
        <Select size="small" value={filial} onChange={(e) => dispatch(setFilial(Number(e.target.value)))} startAdornment={<Store fontSize="small" sx={{ mr: 1 }} />} sx={{ bgcolor: '#fff', minWidth: 150 }}>
          {filiais.map((f) => <MenuItem key={f.id} value={f.id}>{f.nome}</MenuItem>)}
        </Select>
        <Button variant="outlined" color="inherit" startIcon={<Groups />} sx={{ bgcolor: '#fff' }} onClick={() => nav('/cadastros/profissionais')}>
          Profissionais <Chip size="small" label={d?.profissionais.length ?? 0} color="primary" sx={{ ml: 1, height: 20 }} />
        </Button>
        <ToggleButtonGroup size="small" exclusive value={filtro} onChange={(_, v) => v && setFiltro(v)} sx={{ bgcolor: '#fff' }}>
          <ToggleButton value="hoje" sx={{ px: 2 }}>Quem trabalha hoje</ToggleButton>
          <ToggleButton value="todos" sx={{ px: 2 }}>Todos</ToggleButton>
          <ToggleButton value="cheia" sx={{ px: 2 }}>Com agenda cheia</ToggleButton>
        </ToggleButtonGroup>
        <Box flex={1} />
        <ToggleButtonGroup size="small" exclusive value={modo} onChange={(_, v) => v && setModo(v)} sx={{ bgcolor: '#fff' }}>
          <ToggleButton value="detalhado" sx={{ px: 2 }}><ViewAgenda fontSize="small" sx={{ mr: 1 }} />Detalhado</ToggleButton>
          <ToggleButton value="resumo" sx={{ px: 2 }}><Notes fontSize="small" sx={{ mr: 1 }} />Resumo</ToggleButton>
        </ToggleButtonGroup>
        <Button variant="outlined" color="inherit" sx={{ bgcolor: '#fff' }} startIcon={<ReceiptLong />} onClick={() => nav('/caixa/comandas')}>
          Comandas <Chip size="small" label={c?.comandasAbertas ?? 0} sx={{ ml: 1, height: 20, bgcolor: '#FDE8E8', color: '#E5484D' }} />
        </Button>
        <Button variant="outlined" color="inherit" sx={{ bgcolor: '#fff' }} startIcon={<History />} onClick={() => setModo('resumo')}>Histórico</Button>
      </Stack>

      {modo === 'resumo' ? (
        <Card>
          <Table>
            <TableHead><TableRow><TableCell>Horário</TableCell><TableCell>Cliente</TableCell><TableCell>Profissional</TableCell><TableCell>Serviços</TableCell><TableCell>Situação</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {d?.agendamentos.map((a: Ag) => {
                const e = estilo(a);
                return (
                  <TableRow key={a.id} hover>
                    <TableCell>{a.inicio.slice(11)} – {a.fim.slice(11)}</TableCell>
                    <TableCell><Button size="small" sx={{ textAlign: 'left' }} onClick={() => setEditar(a)}>{a.cliente}</Button></TableCell>
                    <TableCell>{d.profissionais.find((p: any) => p.id === a.profissional_id)?.nome}</TableCell>
                    <TableCell>{a.servicos}</TableCell>
                    <TableCell><Chip size="small" label={a.status === 'agendado' ? e.rotulo : a.status[0].toUpperCase() + a.status.slice(1)} sx={{ bgcolor: e.bg, color: e.borda, fontWeight: 600 }} /></TableCell>
                    <TableCell align="right"><Button size="small" onClick={(ev) => setMenu({ el: ev.currentTarget, a })}>Ações</Button></TableCell>
                  </TableRow>
                );
              })}
              {d && !d.agendamentos.length && <TableRow><TableCell colSpan={6} align="center">Nenhum agendamento neste dia.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Card>
      ) : (
        <Card ref={grade} sx={{ bgcolor: '#fff' }}>
          <Box sx={{ overflow: 'auto', maxHeight: 'calc(100vh - 260px)' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: `70px repeat(${profs.length}, minmax(230px, 1fr))`, minWidth: 70 + profs.length * 230 }}>
              <Box sx={{ position: 'sticky', top: 0, left: 0, zIndex: 4, bgcolor: '#fff', borderBottom: '1px solid #F0ECE7' }} />
              {profs.map((p: any) => (
                <Stack key={p.id} direction="row" spacing={1.5} alignItems="center" sx={{ position: 'sticky', top: 0, zIndex: 3, bgcolor: '#fff', p: 1.5, borderBottom: '1px solid #F0ECE7', borderLeft: '1px solid #F0ECE7' }}>
                  <Badge overlap="circular" variant="dot" color={p.ocupacao >= 80 ? 'error' : 'success'}>
                    <Avatar sx={{ bgcolor: p.cor, width: 44, height: 44, fontSize: 16 }}>{iniciais(p.nome)}</Avatar>
                  </Badge>
                  <Box minWidth={0}>
                    <Typography fontWeight={600} noWrap>{p.nome}</Typography>
                    <Typography fontSize={13} color="text.secondary"><b>{p.qtd}</b> agend. <b>{p.ocupacao}%</b> ocupado</Typography>
                  </Box>
                </Stack>
              ))}

              <Box sx={{ position: 'sticky', left: 0, zIndex: 2, bgcolor: '#fff' }}>
                {horas.map((t) => (
                  <Box key={t} sx={{ height: ALT, px: 1.5, pt: 0.3, fontSize: 13, color: 'text.secondary', borderBottom: '1px solid #F8F5F2' }}>{hhmm(t)}</Box>
                ))}
              </Box>
              {profs.map((p: any) => (
                <Box key={p.id} sx={{ position: 'relative', borderLeft: '1px solid #F0ECE7' }}>
                  {horas.map((t) => (
                    <Box key={t} onClick={() => setNovo({ prof: p.id, hora: hhmm(t) })}
                      sx={{ height: ALT, borderBottom: '1px solid #F8F5F2', cursor: 'pointer', '&:hover': { bgcolor: '#FCFAF8' } }} />
                  ))}
                  {d.bloqueios.filter((b: any) => b.profissional_id === p.id).map((b: any) => (
                    <Box key={'b' + b.id} sx={{ position: 'absolute', left: 4, right: 4, top: ((toMin(b.inicio) - INI) / PASSO) * ALT + 2, height: ((toMin(b.fim) - toMin(b.inicio)) / PASSO) * ALT - 4, bgcolor: '#EDE9E4', borderRadius: 1.5, p: 1.2 }}>
                      <Typography fontWeight={600} fontSize={14}>{b.motivo}</Typography>
                      <Typography fontSize={13} color="text.secondary">{b.inicio.slice(11)} - {b.fim.slice(11)}</Typography>
                    </Box>
                  ))}
                  {d.agendamentos.filter((a: Ag) => a.profissional_id === p.id).map((a: Ag) => {
                    const e = estilo(a);
                    const top = ((toMin(a.inicio) - INI) / PASSO) * ALT;
                    const h = ((toMin(a.fim) - toMin(a.inicio)) / PASSO) * ALT;
                    return (
                      <Box key={a.id} role="button" tabIndex={0} onClick={() => setEditar(a)} onKeyDown={(ev) => { if (ev.key === 'Enter') setEditar(a); }}
                        sx={{ position: 'absolute', left: 4, right: 4, top: top + 2, height: h - 4, bgcolor: e.bg, borderLeft: `4px solid ${e.borda}`, borderRadius: 1.5, px: 1.2, py: 0.6, cursor: 'pointer', overflow: 'hidden', '&:hover': { boxShadow: '0 2px 8px rgba(0,0,0,.12)' } }}>
                        <Typography fontWeight={600} fontSize={14} noWrap>{a.status === 'chegou' && '✓ '}{a.status === 'faltou' && '✗ '}{a.cliente}</Typography>
                        <Typography fontSize={12.5} color="text.secondary" noWrap>{a.confirmado ? 'Confirmado · ' : ''}{a.sem_preferencia ? 'Sem preferência · ' : ''}{a.servicos}</Typography>
                        {h > 60 && <Typography fontSize={12.5} color="text.secondary">{a.inicio.slice(11)} - {a.fim.slice(11)}</Typography>}
                      </Box>
                    );
                  })}
                </Box>
              ))}
            </Box>
            {d && !profs.length && <Typography sx={{ p: 4 }} color="text.secondary">Nenhum profissional para este filtro.</Typography>}
          </Box>
          <Stack direction="row" flexWrap="wrap" gap={2.5} sx={{ p: 2, borderTop: '1px solid #F0ECE7' }}>
            {LEGENDA.map(([cor, t]) => (
              <Stack key={t} direction="row" alignItems="center" spacing={0.8}>
                <Box sx={{ width: 11, height: 11, borderRadius: 0.5, bgcolor: cor }} /><Typography fontSize={13} color="text.secondary">{t}</Typography>
              </Stack>
            ))}
          </Stack>
        </Card>
      )}

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {menu && [
          <MenuItem key="h" disabled sx={{ opacity: '1 !important' }}><Box><Typography fontWeight={600}>{menu.a.cliente}</Typography><Typography fontSize={13} color="text.secondary">{menu.a.inicio.slice(11)} - {menu.a.fim.slice(11)} · {menu.a.plano || 'Sem plano'}</Typography></Box></MenuItem>,
          menu.a.status !== 'chegou' && <MenuItem key="c" onClick={() => mudar(menu.a, { status: 'chegou' })}><ListItemIcon><CheckCircle color="success" /></ListItemIcon>Cliente chegou</MenuItem>,
          menu.a.status !== 'finalizado' && <MenuItem key="f" onClick={() => mudar(menu.a, { status: 'finalizado' })}><ListItemIcon><DoneAll /></ListItemIcon>Finalizar atendimento</MenuItem>,
          menu.a.status !== 'faltou' && <MenuItem key="x" onClick={() => mudar(menu.a, { status: 'faltou' })}><ListItemIcon><Cancel color="error" /></ListItemIcon>Marcar falta</MenuItem>,
          menu.a.status !== 'agendado' && <MenuItem key="u" onClick={() => mudar(menu.a, { status: 'agendado' })}><ListItemIcon><Undo /></ListItemIcon>Voltar para agendado</MenuItem>,
          <MenuItem key="ok" onClick={() => mudar(menu.a, { confirmado: !menu.a.confirmado })}><ListItemIcon><EventAvailable color="success" /></ListItemIcon>{menu.a.confirmado ? 'Desfazer confirmação' : 'Marcar como confirmado'}</MenuItem>,
          <MenuItem key="cm" onClick={() => abrirComanda(menu.a)}><ListItemIcon><ReceiptLong /></ListItemIcon>{menu.a.comanda_id ? 'Ver comanda' : 'Abrir comanda'}</MenuItem>,
          menu.a.telefone && <MenuItem key="wc" onClick={() => confirmarWhats(menu.a)}><ListItemIcon><WhatsApp color="success" /></ListItemIcon>Enviar confirmação</MenuItem>,
          menu.a.telefone && <MenuItem key="w" component="a" href={whatsapp(menu.a.telefone)} target="_blank" onClick={() => setMenu(null)}><ListItemIcon><WhatsApp color="success" /></ListItemIcon>Chamar no WhatsApp</MenuItem>,
          <MenuItem key="d" onClick={() => excluir(menu.a)}><ListItemIcon><DeleteOutline color="error" /></ListItemIcon>Excluir</MenuItem>,
        ]}
      </Menu>

      {editar && <EditarAgendamento key={editar.id} a={editar} filiais={filiais} fechar={() => setEditar(null)} salvo={carregar} opcoes={(el) => setMenu({ el, a: editar })} />}
      {comanda && <NovaComanda fechar={() => setComanda(false)} criada={carregar} />}
      <NovoAgendamento aberto={!!novo} fechar={() => setNovo(null)} data={data} inicial={novo || {}} salvo={carregar} />
    </Box>
  );
}
