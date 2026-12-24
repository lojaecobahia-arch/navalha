import { useEffect, useState } from 'react';
import { Box, Button, Card, Grid, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import Secao from '../components/Secao';
import { api, alertaErro, dataBR } from '../api';
import { useOpcoes } from './Relatorios';

/** Faixas de ocupação (mesmas cores da legenda). */
const FAIXAS: [number, string, string][] = [[20, '#22D3EE', '0-20%'], [40, '#22C55E', '21-40%'], [60, '#FACC15', '41-60%'], [80, '#FB923C', '61-80%'], [100, '#EF4444', '81-100%']];
const cor = (p: number) => FAIXAS.find(([max]) => p <= max)![1];

export default function HorariosPico() {
  const opc = useOpcoes();
  const [f, setF] = useState({ filial: '', profissional: '' });
  const [d, setD] = useState<any>(null);
  const carregar = (filtro = f) => api.get('/inteligencia/horarios-pico', { params: Object.fromEntries(Object.entries(filtro).filter(([, v]) => v)) })
    .then((r) => setD(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const profs = (opc?.profissionais || []).filter((p) => p.ativo && (!f.filial || (p as any).filial_id === Number(f.filial)));

  return (
    <Box>
      <Secao titulo="Filtros">
        <Grid container spacing={2.5} alignItems="center">
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth label="Filial" value={f.filial} onChange={(e) => setF({ filial: e.target.value, profissional: '' })}>
              <MenuItem value="">Todas</MenuItem>{(opc?.filiais || []).map((o) => <MenuItem key={o.id} value={o.id}>{o.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth label="Profissional" value={f.profissional} onChange={(e) => setF({ ...f, profissional: e.target.value })}>
              <MenuItem value="">Todos</MenuItem>{profs.map((o) => <MenuItem key={o.id} value={o.id}>{o.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}><Button fullWidth variant="contained" size="large" onClick={() => carregar()}>Aplicar</Button></Grid>
        </Grid>
      </Secao>

      <Card sx={{ p: 4 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} mb={3}>
          <Box>
            <Typography variant="h6" fontWeight={600}>Agendamentos</Typography>
            <Typography color="text.secondary">Últimos 30 dias{d ? ` · ${dataBR(d.de)} a ${dataBR(d.ate)}` : ''}</Typography>
          </Box>
          <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
            {FAIXAS.map(([, c, t]) => (
              <Stack key={t} direction="row" spacing={0.8} alignItems="center">
                <Box sx={{ width: 14, height: 14, borderRadius: 0.5, bgcolor: c }} /><Typography fontSize={13}>{t}</Typography>
              </Stack>
            ))}
          </Stack>
        </Stack>
        {d && (
          <Box sx={{ overflowX: 'auto' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: `60px repeat(${d.dias.length}, minmax(80px, 1fr))`, gap: 0.6, minWidth: 680 }}>
              <Box />
              {d.dias.map((x: any) => <Typography key={x.dia} textAlign="center" fontWeight={600} py={0.5}>{x.dia}</Typography>)}
              {d.horas.map((h: number, i: number) => (
                <Box key={h} sx={{ display: 'contents' }}>
                  <Typography fontSize={14} color="text.secondary" sx={{ alignSelf: 'center' }}>{String(h).padStart(2, '0')}h</Typography>
                  {d.dias.map((x: any) => {
                    const c = x.horas[i];
                    return x.fechado ? (
                      <Box key={x.dia} sx={{ height: 38, borderRadius: 1, bgcolor: '#EBE8E5', display: 'grid', placeItems: 'center' }}>
                        <Typography fontSize={12} color="text.secondary">Fechado</Typography>
                      </Box>
                    ) : (
                      <Tooltip key={x.dia} arrow title={`${x.dia} ${String(h).padStart(2, '0')}h · ${c.pct}% de ocupação · ~${c.agendamentos} agendamentos`}>
                        <Box sx={{ height: 38, borderRadius: 1, bgcolor: cor(c.pct), opacity: 0.35 + (c.pct / 100) * 0.65, cursor: 'default',
                          display: 'grid', placeItems: 'center', transition: 'transform .1s', '&:hover': { transform: 'scale(1.06)', opacity: 1 } }}>
                          <Typography fontSize={12} fontWeight={600} sx={{ color: '#241D18' }}>{c.pct}%</Typography>
                        </Box>
                      </Tooltip>
                    );
                  })}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Card>
    </Box>
  );
}
