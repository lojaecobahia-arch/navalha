import { Fragment, useState } from 'react';
import { Box, Button, Grid, Link, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import Description from '@mui/icons-material/Description';
import Secao, { baixarCSV } from '../components/Secao';
import { BotaoFiltrar, COR, Nada } from '../components/Fin';
import { api, alertaErro } from '../api';
import { ymd } from '../datas';
import { atalhos } from './TransacoesFin';

const TIPOS: Record<string, { rotulo: string; nome: string; data: string }> = {
  agendamentos: { rotulo: 'Agendamentos', nome: 'Cliente', data: 'Início do agendamento' },
  bloqueados: { rotulo: 'Agendamentos bloqueados', nome: 'Profissional', data: 'Início do bloqueio' },
  assinaturas: { rotulo: 'Assinaturas', nome: 'Cliente', data: 'Data' },
};
/** "2026-12-14T10:40" → "14/12/26 10:40" */
const curta = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)} ${s.slice(11, 16)}`;
const longa = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)} ${s.slice(11, 19)}`;

export default function Auditorias() {
  const hoje = new Date();
  const [f, setF] = useState({ tipo: 'agendamentos', de: ymd(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 7)), ate: ymd(hoje) });
  const [res, setRes] = useState<{ tipo: string; linhas: any[] } | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);

  const filtrar = async (filtro = f) => {
    try {
      const r = await api.get('/auditorias', { params: filtro });
      setRes({ tipo: filtro.tipo, linhas: r.data });
      setAberto(null);
    } catch (e) { alertaErro(e); }
  };
  const cfg = res ? TIPOS[res.tipo] : null;
  const csv = () => {
    if (!res || !cfg) return;
    const linhas: (string | number)[][] = [];
    for (const r of res.linhas) for (const h of r.historico)
      linhas.push([r.id, r.nome || '', curta(r.data), h.usuario, h.operacao, longa(h.data), h.campo || 'N/A', h.antigo || '', h.novo || '']);
    baixarCSV(`auditoria-${res.tipo}.csv`, ['ID', cfg.nome, cfg.data, 'Responsável', 'Operação', 'Data', 'Campo', 'Valor antigo', 'Valor novo'], linhas);
  };

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo">
        <Grid container spacing={2.5} alignItems="center">
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField select fullWidth label="Tipo *" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              {Object.entries(TIPOS).map(([k, t]) => <MenuItem key={k} value={k}>{t.rotulo}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField fullWidth type="date" label="Data Inicial *" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField fullWidth type="date" label="Data Final *" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}><BotaoFiltrar onClick={() => filtrar()} /></Grid>
        </Grid>
        <Stack direction="row" spacing={1} mt={2} flexWrap="wrap" useFlexGap>
          {atalhos().map(([t, a, b]) => (
            <Button key={t} size="small" variant="contained" onClick={() => { const n = { ...f, de: a, ate: b }; setF(n); filtrar(n); }}
              sx={{ bgcolor: COR.lilas, textTransform: 'none', fontWeight: 600, '&:hover': { bgcolor: 'var(--nv-primaria-media)' } }}>{t}</Button>
          ))}
        </Stack>
      </Secao>

      <Secao titulo="Resultados">
        {!res || !res.linhas.length ? <Nada /> : (
          <>
            <Stack direction="row" justifyContent="flex-end" mb={2}>
              <Button variant="contained" startIcon={<Description />} onClick={csv} sx={{ bgcolor: COR.lilas, '&:hover': { bgcolor: 'var(--nv-primaria-media)' } }}>CSV</Button>
            </Stack>
            <Box sx={{ border: '1px solid #F3EFEB', overflowX: 'auto' }}>
              <Table size="small" sx={{ '& td, & th': { borderRight: '1px solid #F3EFEB' }, '& td': { py: 1.3 } }}>
                <TableHead>
                  <TableRow>{['ID', cfg!.nome, cfg!.data, 'Histórico'].map((h) => <TableCell key={h} sx={{ fontWeight: 600, py: 1.8 }}>{h}</TableCell>)}</TableRow>
                </TableHead>
                <TableBody>
                  {res.linhas.map((r, i) => (
                    <Fragment key={r.id}>
                      <TableRow sx={{ bgcolor: i % 2 === 0 ? '#FAF9F7' : undefined }}>
                        <TableCell sx={{ width: 120 }}>{r.id}</TableCell>
                        <TableCell>{r.nome || '—'}{res.tipo === 'assinaturas' && r.extra ? <Typography component="span" fontSize={12} color="text.secondary"> · {r.extra}</Typography> : null}</TableCell>
                        <TableCell sx={{ width: 260 }}>{curta(r.data)}</TableCell>
                        <TableCell sx={{ width: 200 }} align="center">
                          <Link component="button" underline={aberto === r.id ? 'always' : 'hover'} color="inherit" onClick={() => setAberto(aberto === r.id ? null : r.id)}
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 14 }}>
                            Exibir detalhes {aberto === r.id ? <KeyboardArrowUp fontSize="small" /> : <KeyboardArrowDown fontSize="small" />}
                          </Link>
                        </TableCell>
                      </TableRow>
                      {aberto === r.id && (
                        <TableRow>
                          <TableCell colSpan={4} sx={{ py: 3, px: 2 }}>
                            <Table size="small" sx={{ bgcolor: '#F6F5F3', '& td, & th': { border: 0, fontSize: 13, py: 0.6 } }}>
                              <TableHead>
                                <TableRow sx={{ borderBottom: '2px solid #241D18' }}>
                                  {['Responsável', 'Operação', 'Data', 'Auditoria'].map((h) => <TableCell key={h} sx={{ fontWeight: 600, py: '12px !important' }}>{h}</TableCell>)}
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {r.historico.map((h: any, j: number) => (
                                  <TableRow key={j} sx={{ bgcolor: j % 2 ? '#ECEDF0' : undefined }}>
                                    <TableCell>{h.usuario}</TableCell>
                                    <TableCell>{h.operacao}</TableCell>
                                    <TableCell>{longa(h.data)}</TableCell>
                                    <TableCell>
                                      {h.campo ? (
                                        <>
                                          <div><b>Campo:</b> {h.campo}</div>
                                          <div><b>Valor antigo:</b> {h.antigo ?? '—'}</div>
                                          <div><b>Valor novo:</b> {h.novo ?? '—'}</div>
                                        </>
                                      ) : 'N/A'}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </>
        )}
      </Secao>
    </Box>
  );
}
