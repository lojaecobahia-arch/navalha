import { useEffect, useState } from 'react';
import moment from 'moment';
import {
  Button, Checkbox, Chip, FormControlLabel, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel, TextField, Typography,
} from '@mui/material';
import CheckBox from '@mui/icons-material/CheckBox';
import Secao from '../components/Secao';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';

const TIPOS = [['recorrente', 'Recorrente (cartão)'], ['boleto_pix', 'Boleto / Pix']];
const STATUS: Record<string, [string, string]> = {
  ativa: ['Ativa', '#1FAF74'], inadimplente: ['Inadimplente', '#F59E0B'], erro_pre_aprovacao: ['Erro na pré-aprovação', '#E5484D'],
};

/** Converte "R$ 1.234,56" digitado em número, aceitando só dígitos (máscara de centavos). */
const mascara = (s: string) => {
  const n = Number(s.replace(/\D/g, '') || 0) / 100;
  return { n, txt: brl(n) };
};

export default function AlterarAssinaturas() {
  const [planos, setPlanos] = useState<any[]>([]);
  const [filtro, setFiltro] = useState({ tipo: 'recorrente', plano: '', ate: moment().format('YYYY-MM-DD') });
  const [lista, setLista] = useState<any[] | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [ordem, setOrdem] = useState<{ campo: 'cliente' | 'valor'; dir: 'asc' | 'desc' }>({ campo: 'cliente', dir: 'asc' });
  const [valor, setValor] = useState({ n: 0, txt: brl(0) });
  const [proxima, setProxima] = useState(false);
  const [dia, setDia] = useState('');

  useEffect(() => { api.get('/assinaturas/planos').then((r) => setPlanos(r.data)).catch(alertaErro); }, []);

  const filtrar = async () => {
    try {
      const { data } = await api.get('/assinaturas', { params: { ...filtro, ordem: ordem.campo === 'valor' ? 'valor' : 'cliente', dir: ordem.dir } });
      setLista(data);
      setSel(new Set());
    } catch (e) { alertaErro(e); }
  };
  useEffect(() => { filtrar(); }, [ordem]); // eslint-disable-line react-hooks/exhaustive-deps

  const todos = !!lista?.length && sel.size === lista.length;
  const alternar = (id: number) => { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSel(s); };

  const aplicar = async (body: any, descricao: string) => {
    if (!sel.size) return;
    if (!(await confirmar(`Alterar ${sel.size} assinatura(s)?`, descricao))) return;
    try {
      const { data } = await api.patch('/assinaturas/lote', { ids: [...sel], ...body });
      toast(`${data.alteradas} assinatura(s) alterada(s)`);
      filtrar();
    } catch (e) { alertaErro(e); }
  };

  const ord = (campo: 'cliente' | 'valor') => setOrdem({ campo, dir: ordem.campo === campo && ordem.dir === 'asc' ? 'desc' : 'asc' });

  return (
    <>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Stack direction="row" flexWrap="wrap" useFlexGap gap={3} alignItems="center">
          <TextField select sx={{ flex: '1 1 220px' }} label="Tipo de Assinatura" value={filtro.tipo} onChange={(e) => setFiltro({ ...filtro, tipo: e.target.value })}>
            {TIPOS.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
          </TextField>
          <TextField select sx={{ flex: '1 1 220px' }} label="Plano" value={filtro.plano} onChange={(e) => setFiltro({ ...filtro, plano: e.target.value })} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            <MenuItem value="">Todos</MenuItem>
            {planos.map((p) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
          </TextField>
          <TextField sx={{ flex: '1 1 220px' }} type="date" label="Planos iniciados até" value={filtro.ate} onChange={(e) => setFiltro({ ...filtro, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <Button variant="contained" color="success" size="large" startIcon={<CheckBox />} onClick={filtrar} sx={{ minWidth: { xs: '100%', sm: 200 }, py: 1.8 }}>Filtrar</Button>
        </Stack>
      </Secao>

      <Secao titulo="Alterar valor">
        <Stack direction="row" flexWrap="wrap" useFlexGap gap={3} alignItems="center">
          <TextField sx={{ flex: '1 1 220px' }} label="Valor *" value={valor.txt} onChange={(e) => setValor(mascara(e.target.value))} />
          <Button variant="contained" size="large" startIcon={<CheckBox />} disabled={!sel.size || valor.n <= 0} sx={{ minWidth: { xs: '100%', sm: 280 }, py: 1.8 }}
            onClick={() => aplicar({ valor: valor.n, apenasProximaFatura: proxima }, `Novo valor ${valor.txt}${proxima ? ' (somente na próxima fatura)' : ''}.`)}>
            Alterar valor das assinaturas
          </Button>
          <FormControlLabel sx={{ minWidth: 220 }} control={<Checkbox checked={proxima} onChange={(e) => setProxima(e.target.checked)} />} label="Apenas a próxima fatura" />
        </Stack>
      </Secao>

      <Secao titulo="Alterar data">
        <Stack direction="row" flexWrap="wrap" useFlexGap gap={3} alignItems="center">
          <TextField sx={{ flex: '1 1 220px' }} label="Dia de cobrança *" placeholder="Insira um número entre 1 e 28" value={dia}
            onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))}
            error={!!dia && (Number(dia) < 1 || Number(dia) > 28)} helperText={dia && (Number(dia) < 1 || Number(dia) > 28) ? 'Use um dia entre 1 e 28' : ' '} />
          <Button variant="contained" size="large" startIcon={<CheckBox />} disabled={!sel.size || !dia || Number(dia) < 1 || Number(dia) > 28} sx={{ minWidth: { xs: '100%', sm: 340 }, py: 1.8, mb: 2.5 }}
            onClick={() => aplicar({ diaCobranca: Number(dia) }, `Novo dia de cobrança: ${dia}.`)}>
            Alterar dia de cobrança das assinaturas
          </Button>
        </Stack>
      </Secao>

      <Secao titulo="Resultados" acoes={<Typography color="text.secondary">{sel.size} selecionada(s) de {lista?.length ?? 0}</Typography>}>
        <Table sx={{ border: '1px solid #F0ECE7' }}>
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox"><Checkbox checked={todos} indeterminate={!!sel.size && !todos} onChange={() => setSel(todos ? new Set() : new Set(lista!.map((a) => a.id)))} /></TableCell>
              <TableCell>ID</TableCell>
              <TableCell><TableSortLabel active={ordem.campo === 'cliente'} direction={ordem.dir} onClick={() => ord('cliente')}>Cliente</TableSortLabel></TableCell>
              <TableCell>Plano</TableCell>
              <TableCell><TableSortLabel active={ordem.campo === 'valor'} direction={ordem.dir} onClick={() => ord('valor')}>Valor</TableSortLabel></TableCell>
              <TableCell>Data de início</TableCell>
              <TableCell>Dia de cobrança</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {lista?.map((a, i) => (
              <TableRow key={a.id} hover selected={sel.has(a.id)} onClick={() => alternar(a.id)} sx={{ cursor: 'pointer', bgcolor: i % 2 ? '#FCFBFA' : undefined }}>
                <TableCell padding="checkbox"><Checkbox checked={sel.has(a.id)} /></TableCell>
                <TableCell>{a.id}</TableCell>
                <TableCell>{a.cliente}</TableCell>
                <TableCell sx={{ maxWidth: 220, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.plano}</TableCell>
                <TableCell>
                  {brl(a.valor)}
                  {a.valor_proxima_fatura != null && <Typography fontSize={12} color="text.secondary">próxima: {brl(a.valor_proxima_fatura)}</Typography>}
                </TableCell>
                <TableCell>{dataBR(a.data_inicio)}</TableCell>
                <TableCell>{a.dia_cobranca}</TableCell>
                <TableCell>{STATUS[a.status] && <Chip size="small" label={STATUS[a.status][0]} sx={{ color: STATUS[a.status][1], bgcolor: STATUS[a.status][1] + '1A', fontWeight: 600 }} />}</TableCell>
              </TableRow>
            ))}
            {lista && !lista.length && <TableRow><TableCell colSpan={8} align="center">Nenhuma assinatura encontrada com esses filtros.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Secao>
    </>
  );
}
