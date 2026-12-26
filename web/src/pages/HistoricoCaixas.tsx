import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Avatar, Box, Button, Card, Grid, IconButton, MenuItem, Pagination, Select, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import CheckBox from '@mui/icons-material/CheckBox';
import Person from '@mui/icons-material/Person';
import FirstPage from '@mui/icons-material/FirstPage';
import LastPage from '@mui/icons-material/LastPage';
import { COR, Dica } from '../components/Fin';
import { api, alertaErro, brl, confirmar, toast } from '../api';
import { ymd } from '../datas';
import { useAppSelector } from '../store';

const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "2026-12-19..." → "sábado, 19 dezembro 2026" */
const diaExtenso = (s: string) => {
  const [a, m, d] = s.slice(0, 10).split('-').map(Number);
  return `${SEMANA[new Date(a, m - 1, d).getDay()]}, ${d} ${MESES[m - 1]} ${a}`;
};
const data = (s: string) => s.slice(0, 10).split('-').reverse().join('/');
const hora = (s: string) => { const h = s.slice(11, 19); return h.length === 5 ? `${h}:00` : h; };

function Pessoa({ nome }: { nome?: string }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Avatar variant="rounded" sx={{ width: 26, height: 26, bgcolor: '#EEEAE5', color: '#fff' }}><Person fontSize="small" /></Avatar>
      <Typography fontSize={13}>{nome || '—'}</Typography>
    </Stack>
  );
}

export default function HistoricoCaixas() {
  const navigate = useNavigate();
  const filial = useAppSelector((s) => s.ui.filial);
  const hoje = new Date();
  const [f, setF] = useState({ de: ymd(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 7)), ate: ymd(hoje), operador: '' });
  const [operadores, setOperadores] = useState<string[]>([]);
  const [caixas, setCaixas] = useState<any[]>([]);
  const [sel, setSel] = useState<any | null>(null);
  const [pag, setPag] = useState({ pagina: 1, tam: 10 });

  const filtrar = useCallback(async (filtro: typeof f) => {
    try {
      const r = await api.get('/caixa/lista', { params: { filial, de: filtro.de, ate: filtro.ate, operador: filtro.operador || undefined } });
      setCaixas(r.data);
      setSel(null);
    } catch (e) { alertaErro(e); }
  }, [filial]);
  useEffect(() => {
    api.get('/caixa/operadores', { params: { filial } }).then((r) => setOperadores(r.data)).catch(alertaErro);
    filtrar(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrar]);

  const abrir = async (id: number) => {
    try { const r = await api.get(`/caixa/${id}/comandas`); setSel(r.data); setPag((p) => ({ ...p, pagina: 1 })); } catch (e) { alertaErro(e); }
  };
  const reabrir = async (id: number) => {
    if (!(await confirmar(`Reabrir a comanda ${id}? O recebimento será desfeito.`))) return;
    try { await api.patch(`/comandas/${id}/reabrir`); toast('Comanda reaberta'); abrir(sel.caixa.id); } catch (e) { alertaErro(e); }
  };

  const comandas: any[] = sel?.comandas || [];
  const total = useMemo(() => comandas.reduce((s, c) => s + c.total, 0), [comandas]);
  const paginas = Math.max(1, Math.ceil(comandas.length / pag.tam));
  const visiveis = comandas.slice((pag.pagina - 1) * pag.tam, pag.pagina * pag.tam);
  const aberto = sel && !sel.caixa.fechado_em;
  const corStatus = aberto ? COR.verde : COR.rosa;

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 4 }}>
        <Card sx={{ p: 2.5, position: 'relative' }}>
          <Box sx={{ position: 'absolute', top: 12, right: 12 }}>
            <Dica texto="Escolha o período e clique em um caixa para ver as comandas recebidas nele." />
          </Box>
          <Stack spacing={2.5} mt={1}>
            <TextField type="date" label="Data Inicial *" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="date" label="Data Final *" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField select label="Caixa" value={f.operador} onChange={(e) => setF({ ...f, operador: e.target.value })} slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
              <MenuItem value="">Todos</MenuItem>
              {operadores.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
            </TextField>
            <Box>
              <Button variant="contained" startIcon={<CheckBox />} onClick={() => filtrar(f)}
                sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, boxShadow: 'none' }}>Filtrar</Button>
            </Box>
          </Stack>
        </Card>
        <Stack spacing={1} sx={{ mt: 1, maxHeight: 260, overflowY: 'auto', pr: 0.5 }}>
          {caixas.map((c) => {
            const cor = c.fechado_em ? COR.rosa : COR.verde;
            const ativo = sel?.caixa.id === c.id;
            return (
              <Box key={c.id} onClick={() => abrir(c.id)}
                sx={{ border: `1px solid ${cor}`, bgcolor: ativo ? '#F4F3F1' : '#fff', px: 1.5, py: 1.5, cursor: 'pointer', '&:hover': { bgcolor: '#FAF9F7' } }}>
                <Typography fontSize={18} color={ativo ? COR.azul : cor}>{c.aberto_por || 'Caixa'}</Typography>
                <Typography fontSize={12} color="text.secondary">{diaExtenso(c.aberto_em)}</Typography>
              </Box>
            );
          })}
          {!caixas.length && <Typography color="text.secondary" fontSize={14} sx={{ p: 1 }}>Nenhum caixa no período.</Typography>}
        </Stack>
      </Grid>

      <Grid size={{ xs: 12, md: 8 }}>
        {sel && (
          <>
            <Box sx={{ border: `1px solid ${corStatus}`, bgcolor: '#fff', p: 1.5, mb: 2 }}>
              <Typography fontSize={18} color={corStatus}>{aberto ? 'Aberto' : 'Fechado'}</Typography>
              <Typography fontSize={13} color={corStatus} mt={0.5}>
                Aberto em {data(sel.caixa.aberto_em)} às {hora(sel.caixa.aberto_em)} por {sel.caixa.aberto_por || '—'}
              </Typography>
              {sel.caixa.fechado_em && (
                <Typography fontSize={13} color={corStatus} mt={1.5}>
                  Fechado em {data(sel.caixa.fechado_em)} às {hora(sel.caixa.fechado_em)} por {sel.caixa.fechado_por || '—'}
                </Typography>
              )}
            </Box>
            <Box className="nao-inverter" sx={{ bgcolor: '#353A40', color: '#fff', px: 2, py: 2, mb: 2, textAlign: 'right' }}>
              <Typography fontSize={18}>Valor inicial {brl(sel.caixa.saldo_inicial)}</Typography>
            </Box>
          </>
        )}
        <Stack direction="row" justifyContent="space-between" sx={{ mb: 1.5, mt: sel ? 0 : 3 }}>
          <Typography fontSize={18}>{comandas.length} registros</Typography>
          <Typography fontSize={18}>Total {brl(total)}</Typography>
        </Stack>
        <Card>
          <Table size="small" sx={{ '& th': { fontWeight: 600, py: 2 }, '& td': { fontSize: 13 } }}>
            <TableHead>
              <TableRow>{['Comanda', 'Cliente', 'Profissional', 'Horário', 'Total', 'Pagamento'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
            </TableHead>
            <TableBody>
              {visiveis.map((c, i) => (
                <TableRow key={c.id} sx={{ bgcolor: i % 2 ? '#FAF9F7' : undefined }}>
                  <TableCell sx={{ width: 120 }}>
                    <Stack spacing={0.5} alignItems="center">
                      <Typography fontSize={13}>{c.id}</Typography>
                      {aberto && (
                        <Button fullWidth size="small" variant="contained" onClick={() => reabrir(c.id)}
                          sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, boxShadow: 'none', textTransform: 'none' }}>reabrir</Button>
                      )}
                      <Button fullWidth size="small" variant="contained" onClick={() => navigate(`/caixa/comandas?id=${c.id}`)}
                        sx={{ bgcolor: '#B98147', '&:hover': { bgcolor: '#A7743F' }, boxShadow: 'none', textTransform: 'none' }}>detalhes</Button>
                    </Stack>
                  </TableCell>
                  <TableCell><Pessoa nome={c.cliente} /></TableCell>
                  <TableCell><Pessoa nome={c.profissional} /></TableCell>
                  <TableCell>{c.fechada_em ? <>{data(c.fechada_em)}<br />{hora(c.fechada_em)}</> : '—'}</TableCell>
                  <TableCell>{brl(c.total)}</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700, textTransform: 'uppercase' }}>{c.forma || c.forma_pagamento || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!comandas.length && <Typography variant="h6" sx={{ px: 2, py: 2.5 }}>Nenhum registro encontrado</Typography>}
          <Stack direction="row" alignItems="center" justifyContent="center" spacing={1.5} sx={{ py: 2, borderTop: '1px solid #F3EFEB' }}>
            <IconButton size="small" disabled={pag.pagina <= 1} onClick={() => setPag({ ...pag, pagina: 1 })}><FirstPage fontSize="small" /></IconButton>
            <Pagination size="small" shape="rounded" color="primary" count={paginas} page={pag.pagina} onChange={(_, p) => setPag({ ...pag, pagina: p })} disabled={!comandas.length} />
            <IconButton size="small" disabled={pag.pagina >= paginas} onClick={() => setPag({ ...pag, pagina: paginas })}><LastPage fontSize="small" /></IconButton>
            <Typography fontSize={13} color="text.secondary">
              {comandas.length
                ? `Página ${(pag.pagina - 1) * pag.tam + 1} - ${Math.min(pag.pagina * pag.tam, comandas.length)} de ${comandas.length} registros`
                : 'Página 0 - 0 de 0 registros'}
            </Typography>
            <Select size="small" value={pag.tam} onChange={(e) => setPag({ pagina: 1, tam: Number(e.target.value) })} sx={{ fontSize: 13 }}>
              {[10, 25, 50].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
            </Select>
          </Stack>
        </Card>
      </Grid>
    </Grid>
  );
}
