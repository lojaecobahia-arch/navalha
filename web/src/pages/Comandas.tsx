import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Avatar, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, Link,
  List, ListItemButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import ContentCut from '@mui/icons-material/ContentCut';
import Inventory2 from '@mui/icons-material/Inventory2';
import PointOfSale from '@mui/icons-material/PointOfSale';
import ReceiptLong from '@mui/icons-material/ReceiptLong';
import { api, alertaErro, brl, confirmar, dataBR, iniciais, socket, toast } from '../api';
import { nomeForma } from '../financeiro';
import { useAppSelector } from '../store';

function NovaComanda({ aberto, fechar, criada }: { aberto: boolean; fechar: () => void; criada: (id: number) => void }) {
  const filial = useAppSelector((s) => s.ui.filial);
  const [clientes, setClientes] = useState<any[]>([]);
  const [cliente, setCliente] = useState<any>(null);
  const [ags, setAgs] = useState<any[]>([]);
  const [ag, setAg] = useState<number>(0); // 0 = sem agendamento
  useEffect(() => { if (aberto) { setCliente(null); api.get('/cadastros/clientes').then((r) => setClientes(r.data)).catch(alertaErro); } }, [aberto]);
  useEffect(() => {
    let vale = true;
    setAgs([]); setAg(0);
    if (cliente) api.get(`/comandas/agendamentos/${cliente.id}`, { params: { filial } }).then((r) => { if (vale) { setAgs(r.data); setAg(r.data[0]?.id || 0); } }).catch(alertaErro);
    return () => { vale = false; };
  }, [cliente, filial]);
  const criar = async () => {
    try {
      const { data } = ag ? await api.post(`/agendamentos/${ag}/comanda`) : await api.post('/comandas', { cliente_id: cliente?.id, filial_id: filial });
      if (data.fora?.length) toast(`Fora do cadastro, lance à mão: ${data.fora.join(', ')}`, 'info');
      fechar(); criada(data.id);
    } catch (e) { alertaErro(e); }
  };
  return (
    <Dialog open={aberto} onClose={fechar} fullWidth maxWidth="xs">
      <DialogTitle>Nova comanda</DialogTitle>
      <DialogContent>
        <Autocomplete sx={{ mt: 1 }} options={clientes} value={cliente} onChange={(_, v) => setCliente(v)} getOptionLabel={(o: any) => o.nome}
          isOptionEqualToValue={(a: any, b: any) => a.id === b.id} renderInput={(p) => <TextField {...p} label="Cliente (opcional)" />} />
        {!!ags.length && (
          <TextField select fullWidth sx={{ mt: 2.5 }} label="Agendamento" value={ag} onChange={(e) => setAg(Number(e.target.value))}
            helperText={ag ? 'A comanda já abre com os serviços e o profissional deste horário.' : 'A comanda abre vazia.'}>
            {ags.map((a) => <MenuItem key={a.id} value={a.id}>{dataBR(a.inicio.slice(0, 10))} {a.inicio.slice(11, 16)} · {a.servicos} · {a.profissional}</MenuItem>)}
            <MenuItem value={0}>Sem agendamento</MenuItem>
          </TextField>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}><Button onClick={fechar}>Cancelar</Button><Button variant="contained" onClick={criar}>Abrir comanda</Button></DialogActions>
    </Dialog>
  );
}

function Detalhe({ id, mudou }: { id: number; mudou: (removida?: boolean) => void }) {
  const [c, setC] = useState<any>(null);
  const [op, setOp] = useState<any>({ servicos: [], produtos: [], profissionais: [] });
  const [item, setItem] = useState<any>({ tipo: 'servico', ref: null, qtd: 1, profissional_id: '' });
  const filial = useAppSelector((s) => s.ui.filial);
  const nav = useNavigate();

  const carregar = useCallback(() => { api.get(`/comandas/${id}`).then((r) => setC(r.data)).catch(alertaErro); }, [id]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    Promise.all([api.get('/cadastros/servicos'), api.get('/cadastros/produtos'), api.get('/agenda/opcoes', { params: { filial } })])
      .then(([s, p, o]) => setOp({ servicos: s.data, produtos: p.data, profissionais: o.data.profissionais })).catch(alertaErro);
  }, [filial]);

  if (!c) return null;
  const aberta = c.status === 'aberta';
  const lista = item.tipo === 'servico' ? op.servicos : op.produtos;

  const adicionar = async () => {
    if (!item.ref) return;
    try {
      const { data } = await api.post(`/comandas/${id}/itens`, { tipo: item.tipo, ref_id: item.ref.id, qtd: item.qtd, profissional_id: item.profissional_id || undefined });
      setC(data); setItem({ ...item, ref: null, qtd: 1 }); mudou();
    } catch (e) { alertaErro(e); }
  };
  const remover = async (i: any) => {
    try { const { data } = await api.delete(`/comandas/${id}/itens/${i.id}`); setC(data); mudou(); } catch (e) { alertaErro(e); }
  };
  const cancelar = async () => {
    if (!(await confirmar(`Cancelar a comanda #${c.id}?`, 'Os itens serão descartados.'))) return;
    try { await api.delete(`/comandas/${id}`); toast('Comanda cancelada'); mudou(true); } catch (e) { alertaErro(e); }
  };

  return (
    <Card sx={{ flex: 1, minWidth: 0 }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ p: 3 }}>
        <Avatar sx={{ bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', width: 48, height: 48 }}>{c.cliente ? iniciais(c.cliente) : <ReceiptLong />}</Avatar>
        <Box flex={1}>
          <Typography variant="h6">Comanda #{c.id} · {c.cliente || 'Sem cliente'}</Typography>
          <Typography color="text.secondary" fontSize={14}>{dataBR(c.data)}{c.fechada_em && ` · recebida ${c.fechada_em.slice(11)} em ${c.pagamentos.map((p: any) => (c.pagamentos.length > 1 ? `${nomeForma(p.forma)} ${brl(p.valor)}` : nomeForma(p.forma))).join(' + ') || nomeForma(c.forma_pagamento)}`}</Typography>
        </Box>
        <Chip label={aberta ? 'Aberta' : 'Fechada'} color={aberta ? 'warning' : 'default'} />
      </Stack>
      <Divider />

      {aberta && (
        <Stack direction="row" flexWrap="wrap" useFlexGap gap={1.5} alignItems="center" sx={{ p: 3, bgcolor: '#FCFBFA' }}>
          <ToggleButtonGroup size="small" exclusive value={item.tipo} onChange={(_, v) => v && setItem({ ...item, tipo: v, ref: null })}>
            <ToggleButton value="servico"><ContentCut fontSize="small" sx={{ mr: 0.5 }} />Serviço</ToggleButton>
            <ToggleButton value="produto"><Inventory2 fontSize="small" sx={{ mr: 0.5 }} />Produto</ToggleButton>
          </ToggleButtonGroup>
          <Autocomplete size="small" sx={{ flex: '1 1 220px' }} options={lista} value={item.ref} onChange={(_, v) => setItem({ ...item, ref: v })}
            getOptionLabel={(o: any) => `${o.nome} · ${brl(o.preco)}${item.tipo === 'produto' ? ` (estoque ${o.estoque_atual})` : ''}`}
            isOptionEqualToValue={(a: any, b: any) => a.id === b.id} renderInput={(p) => <TextField {...p} label={item.tipo === 'servico' ? 'Serviço' : 'Produto'} />} />
          <TextField size="small" type="number" label="Qtd" value={item.qtd} onChange={(e) => setItem({ ...item, qtd: Math.max(1, Number(e.target.value)) })} sx={{ width: 80 }} />
          <TextField size="small" select label="Profissional" value={item.profissional_id} onChange={(e) => setItem({ ...item, profissional_id: e.target.value })} sx={{ flex: '1 1 160px' }}>
            <MenuItem value="">—</MenuItem>
            {op.profissionais.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
          </TextField>
          <Button variant="contained" startIcon={<Add />} onClick={adicionar} disabled={!item.ref}>Adicionar</Button>
        </Stack>
      )}

      <List disablePadding>
        {c.itens.map((i: any) => (
          <Stack key={i.id} direction="row" alignItems="center" spacing={2} sx={{ px: 3, py: 1.5, borderBottom: '1px solid #F6F3F0' }}>
            {i.tipo === 'servico' ? <ContentCut color="primary" fontSize="small" /> : <Inventory2 color="warning" fontSize="small" />}
            <Box flex={1} minWidth={0}>
              <Typography fontWeight={600} noWrap>{i.qtd > 1 && `${i.qtd}× `}{i.descricao}</Typography>
              <Typography fontSize={13} color="text.secondary">{brl(i.valor_unit)} un.{!!i.desconto && ` · desconto ${brl(i.desconto)}`}{i.profissional && ` · ${i.profissional}`}</Typography>
            </Box>
            <Typography fontWeight={600}>{brl(i.qtd * i.valor_unit)}</Typography>
            {aberta && <IconButton size="small" onClick={() => remover(i)}><DeleteOutline fontSize="small" /></IconButton>}
          </Stack>
        ))}
        {!c.itens.length && <Typography color="text.secondary" sx={{ p: 3 }}>Nenhum item. Adicione serviços ou produtos acima.</Typography>}
      </List>

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ p: 3 }}>
        <Box>
          {!!c.gorjeta && <Typography color="text.secondary" fontSize={14}>Gorjeta à parte: {brl(c.gorjeta)} para {c.gorjeta_profissional} ({nomeForma(c.gorjeta_forma)})</Typography>}
          {!!c.desconto && <Typography color="text.secondary" fontSize={14}>Subtotal {brl(c.total)} · desconto {brl(c.desconto)}</Typography>}
          <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 28 }}>{brl(c.total - (c.desconto || 0))}</Typography>
        </Box>
        {aberta && (
          <Stack direction="row" spacing={1.5}>
            <Button color="error" onClick={cancelar}>Cancelar comanda</Button>
            <Button variant="contained" color="success" size="large" startIcon={<PointOfSale />} disabled={!c.itens.length}
              onClick={() => nav(`/caixa/comandas/fechar/${c.id}`)}>Fechar comanda</Button>
          </Stack>
        )}
      </Stack>
    </Card>
  );
}

export default function Comandas() {
  const filial = useAppSelector((s) => s.ui.filial);
  const [params] = useSearchParams();
  const pedida = Number(params.get('id')) || null;
  const [status, setStatus] = useState(pedida ? '' : 'aberta');
  const [lista, setLista] = useState<any[]>([]);
  const [sel, setSel] = useState<number | null>(pedida);
  const [nova, setNova] = useState(false);
  const [caixa, setCaixa] = useState<any>(undefined);

  const carregar = useCallback(() => {
    api.get('/comandas', { params: { filial, ...(status ? { status } : {}) } }).then((r) => setLista(r.data)).catch(alertaErro);
    api.get('/caixa/atual', { params: { filial } }).then((r) => setCaixa(r.data.caixa)).catch(() => {});
  }, [status, filial]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { socket.on('agenda:alterada', carregar); return () => { socket.off('agenda:alterada', carregar); }; }, [carregar]);

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={2} mb={3}>
        <Typography variant="h5">Comandas</Typography>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <ToggleButtonGroup size="small" exclusive value={status} onChange={(_, v) => v !== null && setStatus(v)} sx={{ bgcolor: '#fff' }}>
            <ToggleButton value="aberta">Abertas</ToggleButton>
            <ToggleButton value="fechada">Fechadas</ToggleButton>
            <ToggleButton value="">Todas</ToggleButton>
          </ToggleButtonGroup>
          <Button variant="contained" startIcon={<Add />} onClick={() => setNova(true)}>Nova comanda</Button>
        </Stack>
      </Stack>
      {caixa === null && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          O caixa está fechado: dá para lançar itens, mas para receber é preciso <Link component={RouterLink} to="/caixa/fechamento">abrir o caixa</Link>.
        </Alert>
      )}
      <Stack direction={{ xs: 'column', md: 'row' }} gap={2.5} alignItems="flex-start">
        <Card sx={{ width: { xs: '100%', md: 340 }, flexShrink: 0 }}>
          <List disablePadding sx={{ maxHeight: 'calc(100vh - 260px)', overflow: 'auto' }}>
            {lista.map((c) => (
              <ListItemButton key={c.id} selected={sel === c.id} onClick={() => setSel(c.id)} sx={{ borderBottom: '1px solid #F6F3F0', py: 1.5 }}>
                <Box flex={1} minWidth={0}>
                  <Typography fontWeight={600} noWrap>#{c.id} · {c.cliente || 'Sem cliente'}</Typography>
                  <Typography fontSize={13} color="text.secondary">{dataBR(c.data)} · {c.itens} item(ns)</Typography>
                </Box>
                <Stack alignItems="flex-end">
                  <Typography fontWeight={600}>{brl(c.total - (c.desconto || 0))}</Typography>
                  <Chip size="small" label={c.status === 'aberta' ? 'Aberta' : 'Fechada'} color={c.status === 'aberta' ? 'warning' : 'default'} sx={{ height: 20, fontSize: 11 }} />
                </Stack>
              </ListItemButton>
            ))}
            {!lista.length && <Typography color="text.secondary" sx={{ p: 3 }}>Nenhuma comanda.</Typography>}
          </List>
        </Card>
        {sel ? <Detalhe key={sel} id={sel} mudou={(removida?: any) => { if (removida === true) setSel(null); carregar(); }} />
          : <Card sx={{ flex: 1, p: 6, textAlign: 'center' }}><ReceiptLong sx={{ fontSize: 48, color: 'text.disabled' }} /><Typography color="text.secondary" mt={1}>Selecione uma comanda ou abra uma nova.</Typography></Card>}
      </Stack>
      <NovaComanda aberto={nova} fechar={() => setNova(false)} criada={(id) => { setStatus('aberta'); setSel(id); carregar(); }} />
    </Box>
  );
}
