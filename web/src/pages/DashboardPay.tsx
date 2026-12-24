import { useEffect, useState, type ReactNode } from 'react';
import { Box, Card, Divider, Grid, Stack, Tooltip, Typography } from '@mui/material';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import ReceiptOutlined from '@mui/icons-material/ReceiptOutlined';
import LocalAtmOutlined from '@mui/icons-material/LocalAtmOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import { api, alertaErro, brl } from '../api';

function Painel({ icone, titulo, children }: { icone: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <Card sx={{ p: 3, borderRadius: 4, height: '100%', boxShadow: '0 2px 10px rgba(16,24,40,.05)' }}>
      <Stack direction="row" spacing={1.5} alignItems="center" mb={2.5}>
        <Box sx={{ width: 40, height: 40, borderRadius: 2, bgcolor: '#F8F6F3', color: 'var(--nv-primaria)', display: 'grid', placeItems: 'center' }}>{icone}</Box>
        <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 600, fontSize: 17 }}>{titulo}</Typography>
      </Stack>
      <Grid container columnSpacing={3}>{children}</Grid>
    </Card>
  );
}

function Metrica({ rotulo, valor, cor, dica, md }: { rotulo: string; valor: string; cor?: string; dica?: string; md: number }) {
  return (
    <Grid size={{ xs: 12, sm: 6, md }}>
      <Divider sx={{ mb: 2 }} />
      <Stack direction="row" spacing={0.8} alignItems="center">
        <Typography color="text.secondary" fontSize={14}>{rotulo}</Typography>
        {dica && <Tooltip title={dica} arrow><InfoOutlined sx={{ fontSize: 16, color: 'text.secondary', cursor: 'help' }} /></Tooltip>}
      </Stack>
      <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 24, color: cor, mb: 1 }}>{valor}</Typography>
    </Grid>
  );
}

export default function DashboardPay() {
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get('/navalha-pay/dashboard').then((r) => setD(r.data)).catch(alertaErro); }, []);
  if (!d) return null;
  const pct = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

  return (
    <Grid container spacing={2.5}>
      <Grid size={12}>
        <Painel icone={<PeopleAltOutlined fontSize="small" />} titulo="Clientes ativos">
          <Metrica md={3} rotulo="Total" valor={String(d.clientes.total)} />
          <Metrica md={3} rotulo="Em dia" valor={String(d.clientes.emDia)} />
          <Metrica md={3} rotulo="Atrasados" valor={String(d.clientes.atrasados)} />
          <Metrica md={3} rotulo="Porcentagem de inadimplentes" valor={pct(d.clientes.inadimplencia)} />
        </Painel>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Painel icone={<ReceiptOutlined fontSize="small" />} titulo="Ticket médio">
          <Metrica md={6} rotulo="Ticket médio das assinaturas" valor={brl(d.ticket.assinaturas)} />
          <Metrica md={6} rotulo="Ticket médio das comandas" valor={brl(d.ticket.comandas)} />
        </Painel>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Painel icone={<LocalAtmOutlined fontSize="small" />} titulo="Saldos">
          <Metrica md={12} rotulo="Saldo em processamento" valor={brl(d.saldos.processamento)} cor="var(--nv-primaria)"
            dica="Cobranças já feitas que ainda não caíram na conta (cartão liquida em D+30)." />
        </Painel>
      </Grid>
    </Grid>
  );
}
