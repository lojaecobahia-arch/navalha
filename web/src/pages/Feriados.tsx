import { useCallback, useEffect, useState } from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import {
  Box, Button, ButtonGroup, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, MenuItem, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, TextField,
} from '@mui/material';
import AddBox from '@mui/icons-material/AddBox';
import EditNote from '@mui/icons-material/EditNote';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Refresh from '@mui/icons-material/Refresh';
import Description from '@mui/icons-material/Description';
import Secao, { baixarCSV } from '../components/Secao';
import { api, alertaErro, confirmar, dataBR, toast } from '../api';

export default function Feriados() {
  const [lista, setLista] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [filiais, setFiliais] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);

  const carregar = useCallback(() => {
    api.get('/feriados', { params: { q } }).then((r) => setLista(r.data)).catch(alertaErro);
  }, [q]);
  useEffect(() => { const t = setTimeout(carregar, 250); return () => clearTimeout(t); }, [carregar]);
  useEffect(() => { api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(alertaErro); }, []);

  const f = useFormik({
    enableReinitialize: true,
    initialValues: { nome: edit?.nome || '', dia: edit?.dia || '', filial_id: edit?.filial_id || filiais[0]?.id || '', inicio: edit?.inicio || '08:00', fim: edit?.fim || '18:00' },
    validationSchema: Yup.object({
      nome: Yup.string().min(2, 'Nome muito curto').required('Informe o nome'),
      dia: Yup.string().required('Informe a data'),
      filial_id: Yup.number().required('Escolha a filial'),
      inicio: Yup.string().required(),
      fim: Yup.string().required().test('depois', 'O fim deve ser depois do início', function (v) { return !!v && v > this.parent.inicio; }),
    }),
    onSubmit: async (v) => {
      try {
        if (edit?.id) await api.put(`/feriados/${edit.id}`, v);
        else await api.post('/feriados', v);
        toast(edit?.id ? 'Feriado atualizado' : 'Feriado cadastrado');
        setEdit(null);
        carregar();
      } catch (e) { alertaErro(e); }
    },
  });

  const excluir = async (h: any) => {
    if (!(await confirmar('Excluir horário de feriado?', `${h.nome} · ${dataBR(h.dia)}`))) return;
    try { await api.delete(`/feriados/${h.id}`); toast('Excluído'); carregar(); } catch (e) { alertaErro(e); }
  };

  return (
    <Secao titulo="Registros Ativos" sub="Horários de feriado no sistema.">
      <Button variant="contained" size="large" startIcon={<AddBox />} onClick={() => setEdit({})}>Novo</Button>
      <Divider sx={{ my: 3, borderStyle: 'dashed' }} />
      <Stack direction="row" justifyContent="flex-end" mb={2}>
        <TextField size="small" placeholder="Pesquise..." value={q} onChange={(e) => setQ(e.target.value)} sx={{ width: 280, mr: 1 }} />
        <ButtonGroup variant="contained">
          <Button startIcon={<Description />} onClick={() => baixarCSV('feriados.csv', ['ID', 'Nome', 'Dia', 'Filial', 'Início', 'Fim'], lista.map((h) => [h.id, h.nome, dataBR(h.dia), h.filial, h.inicio, h.fim]))}>CSV</Button>
          <Button onClick={carregar}><Refresh /></Button>
        </ButtonGroup>
      </Stack>
      <Box sx={{ border: '1px solid #F0ECE7', borderRadius: 2, overflow: 'hidden' }}>
        <Table>
          <TableHead><TableRow>{['ID', 'Nome', 'Dia', 'Filial', 'Início', 'Fim', 'Opções'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {lista.map((h, i) => (
              <TableRow key={h.id} sx={{ bgcolor: i % 2 ? '#FCFBFA' : undefined }}>
                <TableCell>{h.id}</TableCell><TableCell>{h.nome}</TableCell><TableCell>{dataBR(h.dia)}</TableCell>
                <TableCell>{h.filial}</TableCell><TableCell>{h.inicio}</TableCell><TableCell>{h.fim}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <IconButton onClick={() => setEdit(h)} sx={{ bgcolor: '#1FAF74', color: '#fff', borderRadius: 1.5, mr: 1, '&:hover': { bgcolor: '#17925F' } }}><EditNote /></IconButton>
                  <IconButton onClick={() => excluir(h)} sx={{ bgcolor: '#B23A3A', color: '#fff', borderRadius: 1.5, '&:hover': { bgcolor: '#D43266' } }}><DeleteOutline /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!lista.length && <TableRow><TableCell colSpan={7} align="center">Nenhum registro encontrado.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Box>

      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="xs">
        <form onSubmit={f.handleSubmit}>
          <DialogTitle>{edit?.id ? 'Editar horário de feriado' : 'Novo horário de feriado'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} mt={1}>
              <TextField label="Nome" name="nome" value={f.values.nome} onChange={f.handleChange} error={!!(f.touched.nome && f.errors.nome)} helperText={f.touched.nome && (f.errors.nome as string)} />
              <TextField type="date" label="Dia" name="dia" value={f.values.dia} onChange={f.handleChange} slotProps={{ inputLabel: { shrink: true } }} error={!!(f.touched.dia && f.errors.dia)} helperText={f.touched.dia && (f.errors.dia as string)} />
              <TextField select label="Filial" name="filial_id" value={f.values.filial_id} onChange={f.handleChange}>
                {filiais.map((x) => <MenuItem key={x.id} value={x.id}>{x.nome}</MenuItem>)}
              </TextField>
              <Stack direction="row" spacing={2}>
                <TextField type="time" label="Início" name="inicio" value={f.values.inicio} onChange={f.handleChange} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
                <TextField type="time" label="Fim" name="fim" value={f.values.fim} onChange={f.handleChange} fullWidth slotProps={{ inputLabel: { shrink: true } }} error={!!f.errors.fim} helperText={f.errors.fim as string} />
              </Stack>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ p: 2.5 }}><Button onClick={() => setEdit(null)}>Cancelar</Button><Button type="submit" variant="contained">Salvar</Button></DialogActions>
        </form>
      </Dialog>
    </Secao>
  );
}
