import { useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Card, CircularProgress, Divider, IconButton, MenuItem, Select, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ContentCopy from '@mui/icons-material/ContentCopy';
import { api, alertaErro, brl, dataBR, toast } from '../api';
import { ymd } from '../datas';
import { SEMANA, semanasDoMes } from './CalendarioAssinaturas';

const MES_CURTO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export default function CalendarioRecebiveis() {
  const hoje = new Date();
  const hojeStr = ymd(hoje);
  const [ref, setRef] = useState({ ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 });
  const [dados, setDados] = useState<any>(null);
  const [dia, setDia] = useState(hojeStr);
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(10);

  useEffect(() => {
    setDados(null);
    api.get('/assinaturas/recebiveis', { params: ref }).then((r) => setDados(r.data)).catch(alertaErro);
  }, [ref]);
  useEffect(() => setPagina(1), [dia, porPagina]);

  const mover = (n: number) => {
    const d = new Date(ref.ano, ref.mes - 1 + n, 1);
    setRef({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
    // Ao trocar de mês, a listagem mostra o dia 1 (ou hoje, se for o mês atual)
    setDia(d.getFullYear() === hoje.getFullYear() && d.getMonth() === hoje.getMonth() ? hojeStr : ymd(d));
  };
  const doDia = useMemo(() => (dados?.itens || []).filter((i: any) => i.data_liquidacao === dia), [dados, dia]);
  const paginas = Math.max(1, Math.ceil(doDia.length / porPagina));
  const ini = (pagina - 1) * porPagina;
  const vis = doDia.slice(ini, ini + porPagina);
  const copiar = (id: string) => navigator.clipboard?.writeText(id).then(() => toast('Transação copiada'));

  return (
    <Box>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} alignItems="flex-start" justifyContent="space-between" sx={{ mt: 2, mb: 3 }}>
        <Box>
          <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 34, fontWeight: 500 }}>Liquidações</Typography>
          <Typography color="text.secondary" fontSize={14}>Gerencie suas transações e acompanhe seu fluxo de caixa</Typography>
        </Box>
        <Stack direction="row" alignItems="center" sx={{ border: '1px solid var(--nv-primaria)', borderRadius: 5, color: 'var(--nv-primaria)', px: 0.5, mt: 1 }}>
          <IconButton size="small" onClick={() => mover(-1)} sx={{ color: 'var(--nv-primaria)' }}><ChevronLeft fontSize="small" /></IconButton>
          <Typography sx={{ px: 1.5, fontSize: 15, minWidth: 80, textAlign: 'center' }}>{MES_CURTO[ref.mes - 1]}, {ref.ano}</Typography>
          <IconButton size="small" onClick={() => mover(1)} sx={{ color: 'var(--nv-primaria)' }}><ChevronRight fontSize="small" /></IconButton>
        </Stack>
      </Stack>

      {!dados ? (
        <Box sx={{ display: 'grid', placeItems: 'center', height: 380 }}><CircularProgress /></Box>
      ) : (
        <Card sx={{ borderRadius: 4, overflowX: 'auto', '& > div': { minWidth: 720 }, boxShadow: '0 2px 10px rgba(16,24,40,.08)' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {SEMANA.map((s, i) => <Box key={s} sx={{ textAlign: 'center', py: 1.6, color: 'text.secondary', fontSize: 17, borderLeft: i ? '1px solid #F0ECE7' : 0, borderBottom: '1px solid #F0ECE7' }}>{s}</Box>)}
          </Box>
          {semanasDoMes(ref.ano, ref.mes).map((sem, i) => (
            <Box key={i} sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderTop: i ? '1px solid #F0ECE7' : 0 }}>
              {sem.map((d, j) => {
                const k = ymd(d);
                const fora = d.getMonth() !== ref.mes - 1;
                return (
                  <Box key={k} onClick={() => !fora && setDia(k)}
                    sx={{ borderLeft: j ? '1px solid #F0ECE7' : 0, height: 111, p: 1.5, cursor: fora ? 'default' : 'pointer',
                      bgcolor: fora ? '#FAF9F7' : k === dia ? '#F5ECDF' : '#fff', '&:hover': !fora && k !== dia ? { bgcolor: '#FCFAF8' } : undefined }}>
                    {k === hojeStr ? (
                      <Box sx={{ width: 22, height: 22, borderRadius: '50%', bgcolor: 'var(--nv-primaria)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{d.getDate()}</Box>
                    ) : <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{String(d.getDate()).padStart(2, '0')}</Typography>}
                    {!fora && <Typography align="center" sx={{ mt: 2, fontSize: 15, fontWeight: 600 }}>{brl(dados.dias[k] || 0)}</Typography>}
                  </Box>
                );
              })}
            </Box>
          ))}
        </Card>
      )}

      <Card sx={{ mt: 6, borderRadius: 3 }}>
        <Typography sx={{ px: 2.5, py: 2.2, fontWeight: 600, fontSize: 18 }}>Listagem - {dataBR(dia)}</Typography>
        <Divider />
        <Box sx={{ p: 2.5 }}>
          {!dados ? <Box sx={{ display: 'grid', placeItems: 'center', height: 300 }}><CircularProgress /></Box> : (
            <>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small" sx={{ '& td, & th': { borderBottom: 0, whiteSpace: 'nowrap' }, '& th': { color: 'text.secondary', fontWeight: 400, py: 2.5 } }}>
                  <TableHead>
                    <TableRow>{['ID', 'Plano', 'Cliente', 'Valor bruto', 'Descontos', 'Valor líquido', 'Tipo operação', 'Data transação', 'Data de liquidação', 'Situação'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
                  </TableHead>
                  <TableBody>
                    {vis.map((l: any, i: number) => (
                      <TableRow key={l.id} sx={{ bgcolor: i % 2 === 0 ? '#FAF9F7' : undefined, '& td': { py: 1.6 } }}>
                        <TableCell>
                          <Tooltip title={l.id}><Button variant="outlined" size="small" startIcon={<ContentCopy fontSize="small" />} onClick={() => copiar(l.id)}
                            sx={{ color: 'text.primary', borderColor: '#DCD7D1', bgcolor: '#fff', textTransform: 'none', fontWeight: 500 }}>Copiar transação</Button></Tooltip>
                        </TableCell>
                        <TableCell>{l.plano}</TableCell>
                        <TableCell>{l.cliente}</TableCell>
                        <TableCell>{brl(l.valor_bruto)}</TableCell>
                        <TableCell>{brl(l.descontos)}</TableCell>
                        <TableCell>{brl(l.valor_liquido)}</TableCell>
                        <TableCell>{l.tipo_operacao}</TableCell>
                        <TableCell>{dataBR(l.data_transacao)}</TableCell>
                        <TableCell>{dataBR(l.data_liquidacao)}</TableCell>
                        <TableCell>{l.previsto ? 'Prevista' : 'Liquidada'}</TableCell>
                      </TableRow>
                    ))}
                    {!vis.length && <TableRow><TableCell colSpan={10} align="center" sx={{ py: 5, color: 'text.secondary' }}>Nenhuma liquidação neste dia.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              <Stack direction="row" alignItems="center" justifyContent="space-between" mt={2} flexWrap="wrap" gap={1}>
                <Typography color="text.secondary" fontSize={14}>
                  {doDia.length ? `Mostrando ${ini + 1}-${Math.min(ini + porPagina, doDia.length)} de ${doDia.length} resultados` : 'Mostrando 0 resultados'}
                </Typography>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Button variant="outlined" size="small" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)} sx={{ textTransform: 'none', color: 'text.secondary', borderColor: '#F0ECE7' }}>Anterior</Button>
                  {Array.from({ length: paginas }, (_, i) => i + 1).filter((n) => Math.abs(n - pagina) <= 2).map((n) => (
                    <Button key={n} size="small" variant={n === pagina ? 'contained' : 'text'} onClick={() => setPagina(n)} sx={{ minWidth: 32 }}>{n}</Button>
                  ))}
                  <Button variant="outlined" size="small" disabled={pagina === paginas} onClick={() => setPagina(pagina + 1)} sx={{ textTransform: 'none', color: 'text.secondary', borderColor: '#F0ECE7' }}>Próximo</Button>
                  <Select size="small" value={porPagina} onChange={(e) => setPorPagina(Number(e.target.value))} sx={{ ml: 1, minWidth: 76 }}>
                    {[10, 25, 50].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
                  </Select>
                </Stack>
              </Stack>
            </>
          )}
        </Box>
      </Card>
    </Box>
  );
}
