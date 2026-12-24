import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Divider, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material';
import CheckBox from '@mui/icons-material/CheckBox';
import Secao from '../components/Secao';
import { COR, Dica } from '../components/Fin';
import { api, alertaErro, socket, toast } from '../api';
import { useAppSelector } from '../store';

/** "2026-12-19T12:59:53" → "19/12/2026 12:59:53" */
const quando = (s: string) => {
  const [d, h = '00:00'] = s.split('T');
  return `${d.split('-').reverse().join('/')} ${h.length === 5 ? `${h}:00` : h}`;
};

export default function Bar() {
  const filialPadrao = useAppSelector((s) => s.ui.filial);
  const [filiais, setFiliais] = useState<any[]>([]);
  const [filial, setFilial] = useState<number>(filialPadrao || 1);
  const [pedidos, setPedidos] = useState<any[] | null>(null);
  const [entregando, setEntregando] = useState<number | null>(null);

  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(alertaErro); }, []);
  const carregar = useCallback(() => {
    api.get('/bar', { params: { filial } }).then((r) => setPedidos(r.data)).catch(alertaErro);
  }, [filial]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { socket.on('bar:alterado', carregar); return () => { socket.off('bar:alterado', carregar); }; }, [carregar]);

  const entregar = async (id: number) => {
    setEntregando(id);
    try { await api.patch(`/bar/${id}/entregar`); toast('Pedido entregue'); setPedidos((p) => p?.filter((x) => x.id !== id) ?? null); }
    catch (e) { alertaErro(e); }
    finally { setEntregando(null); }
  };

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
          <TextField select label="Filial" value={filial} onChange={(e) => setFilial(Number(e.target.value))} sx={{ width: { xs: '100%', md: 460 } }}>
            {filiais.map((f) => <MenuItem key={f.id} value={f.id}>{f.nome}</MenuItem>)}
          </TextField>
          <Dica texto="Aqui aparecem os produtos lançados nas comandas que ainda não foram entregues ao cliente. Ao entregar, o pedido sai da lista." />
        </Stack>
      </Secao>

      <Grid container spacing={4}>
        {pedidos?.map((p) => (
          <Grid key={p.id} size={{ xs: 12, md: 6 }}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Box sx={{ px: 3, pt: 2.5, pb: 2 }}>
                <Typography fontSize={17} color="#544A3F">Pedido #{p.id} - {p.cliente || 'Sem cliente'} ({quando(p.criado_em)})</Typography>
                <Typography fontSize={17} color="#544A3F" mt={2.5}>Profissional - {p.profissional ? p.profissional.toUpperCase() : 'Sem profissional'}</Typography>
              </Box>
              <Divider />
              <Box sx={{ px: 3, py: 2.5, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 2 }}>
                <Typography fontSize={14}>{p.qtd} x {p.descricao}</Typography>
                <Button fullWidth variant="contained" startIcon={<CheckBox />} disabled={entregando === p.id} onClick={() => entregar(p.id)}
                  sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, boxShadow: 'none', py: 1 }}>
                  Entregar
                </Button>
              </Box>
            </Card>
          </Grid>
        ))}
      </Grid>
      {pedidos && !pedidos.length && (
        <Card sx={{ p: 5, textAlign: 'center' }}><Typography color="text.secondary">Nenhum pedido pendente.</Typography></Card>
      )}
    </Box>
  );
}
