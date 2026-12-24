import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Chip, Grid, Stack, TextField, Typography } from '@mui/material';
import Secao from '../components/Secao';
import { BotaoFiltrar, CardEscuro, COR, Nada, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, brl, dataBR } from '../api';
import { ymd } from '../datas';

const dias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

/** Atalhos de período: [rótulo, de, até]. */
export function atalhos(): [string, string, string][] {
  const h = new Date();
  const seg = dias(-((h.getDay() + 6) % 7)); // segunda-feira desta semana
  const segPassada = new Date(seg); segPassada.setDate(seg.getDate() - 7);
  const domPassado = new Date(seg); domPassado.setDate(seg.getDate() - 1);
  return [
    ['Mês passado', ymd(new Date(h.getFullYear(), h.getMonth() - 1, 1)), ymd(new Date(h.getFullYear(), h.getMonth(), 0))],
    ['Mês atual', ymd(new Date(h.getFullYear(), h.getMonth(), 1)), ymd(h)],
    ['Últimos 30 dias', ymd(dias(-30)), ymd(h)],
    ['Semana passada', ymd(segPassada), ymd(domPassado)],
    ['Semana atual', ymd(seg), ymd(h)],
  ];
}

export default function TransacoesFin() {
  const [de, setDe] = useState(ymd(dias(-7)));
  const [ate, setAte] = useState(ymd(new Date()));
  const [d, setD] = useState<any>(null);
  const carregar = useCallback((a = de, b = ate) => {
    api.get('/navalha-pay/transacoes', { params: { de: a, ate: b } }).then((r) => setD(r.data)).catch(alertaErro);
  }, [de, ate]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, []);

  const atalho = (a: string, b: string) => { setDe(a); setAte(b); carregar(a, b); };
  const corStatus: Record<string, string> = { Liquidado: '#12804A', Pago: '#12804A', Estornado: '#A86B00', 'Em análise': 'var(--nv-primaria)' };

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Grid container spacing={3} alignItems="flex-end">
          <Grid size={{ xs: 12, md: 5 }}>
            <Typography color="text.secondary" fontSize={15} mb={0.8}>Data Inicial *</Typography>
            <TextField fullWidth type="date" value={de} onChange={(e) => setDe(e.target.value)} />
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Typography color="text.secondary" fontSize={15} mb={0.8}>Data Final *</Typography>
            <TextField fullWidth type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}><Box sx={{ '& button': { width: '100%', minHeight: 56 } }}><BotaoFiltrar onClick={() => carregar()} /></Box></Grid>
        </Grid>
        <Stack direction="row" spacing={1} mt={1.5} flexWrap="wrap" useFlexGap>
          {atalhos().map(([t, a, b]) => (
            <Button key={t} size="small" variant="contained" onClick={() => atalho(a, b)}
              sx={{ bgcolor: COR.lilas, textTransform: 'none', fontWeight: 600, '&:hover': { bgcolor: 'var(--nv-primaria-media)' } }}>{t}</Button>
          ))}
        </Stack>
      </Secao>

      {d && (
        <>
          <Secao titulo="Saldos" sub="Seu saldo total da conta não é afetado pelo filtro de datas">
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><CardEscuro titulo="Saldo disponível" valor={brl(d.saldos.disponivel)} /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><CardEscuro titulo="Saldo pendente" valor={brl(d.saldos.processamento)} /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><CardEscuro titulo="Saldo reservado" valor={brl(d.saldos.reservado)} /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><CardEscuro titulo="Saldo bloqueado" valor={brl(d.saldos.bloqueado)} /></Grid>
            </Grid>
          </Secao>
          <Secao titulo="Totalizadores">
            <Grid container spacing={4} justifyContent="flex-end">
              <Grid size={{ xs: 12, md: 3 }}><CardEscuro titulo="Crédito" valor={brl(d.totais.credito)} /></Grid>
              <Grid size={{ xs: 12, md: 3 }} offset={{ md: 1 }}><CardEscuro titulo="Débito" valor={brl(d.totais.debito)} /></Grid>
              <Grid size={{ xs: 12, md: 3 }} offset={{ md: 1 }}><CardEscuro titulo="Saldo" valor={brl(d.totais.saldo)} /></Grid>
            </Grid>
          </Secao>
          <Secao titulo="Transações">
            {!d.transacoes.length ? <Nada /> : (
              <TabelaRegistros nomeCsv={`transacoes-${d.de}-a-${d.ate}.csv`} carregar={() => carregar()} linhas={d.transacoes}
                colunas={[
                  { titulo: 'Data', valor: (t: any) => dataBR(t.data), largura: 120 },
                  { titulo: 'Descrição', valor: (t: any) => t.descricao },
                  { titulo: 'Tipo', valor: (t: any) => t.tipo, largura: 110 },
                  { titulo: 'Valor', valor: (t: any) => brl(t.valor), largura: 140,
                    render: (t: any) => <Typography fontSize={14} fontWeight={600} color={t.tipo === 'Débito' ? '#E5484D' : '#12804A'}>{t.tipo === 'Débito' ? '– ' : ''}{brl(t.valor)}</Typography> },
                  { titulo: 'Status', valor: (t: any) => t.status, largura: 130,
                    render: (t: any) => <Chip size="small" label={t.status} variant="outlined" sx={{ color: corStatus[t.status], borderColor: corStatus[t.status] }} /> },
                ]} />
            )}
          </Secao>
        </>
      )}
    </Box>
  );
}
