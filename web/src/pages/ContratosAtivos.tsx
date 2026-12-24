import { useEffect, useMemo, useState } from 'react';
import { Autocomplete, Box, Button, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import Description from '@mui/icons-material/Description';
import WhatsApp from '@mui/icons-material/WhatsApp';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Block from '@mui/icons-material/Block';
import Secao, { baixarCSV } from '../components/Secao';
import { BotaoFiltrar, botaoQuadrado, CardEscuro, COR, Nada } from '../components/Fin';
import { api, alertaErro, brl, confirmar, dataBR, toast, whatsapp } from '../api';
import { ymd } from '../datas';

export const COBRANCA: Record<string, string> = { recorrente: 'Navalha Pay', boleto_pix: 'Manual' };
const SITUACAO: Record<string, string> = { ativa: 'Regular', inadimplente: 'Atrasado' };

/** Data da cobrança do mês (dia de cobrança ajustado ao tamanho do mês). */
export function vencimentoNoMes(dia: number, ref = new Date(), desloc = 0) {
  const ano = ref.getFullYear(), mes = ref.getMonth() + desloc;
  const ultimo = new Date(ano, mes + 1, 0).getDate();
  return ymd(new Date(ano, mes, Math.min(dia, ultimo)));
}

/** Tabela simples com cabeçalho cinza, no estilo "Resultados". */
function Tabela({ cab, linhas }: { cab: string[]; linhas: React.ReactNode[][] }) {
  return (
    <Box sx={{ border: '1px solid #F3EFEB', overflowX: 'auto' }}>
      <Table size="small" sx={{ '& td, & th': { borderRight: '1px solid #F3EFEB' }, '& td': { py: 1.1 } }}>
        <TableHead><TableRow>{cab.map((h) => <TableCell key={h} sx={{ fontWeight: 600, py: 1.8 }}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {linhas.map((l, i) => <TableRow key={i} sx={{ bgcolor: i % 2 === 0 ? '#FAF9F7' : undefined }}>{l.map((c, j) => <TableCell key={j}>{c}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </Box>
  );
}

function usePlanos() {
  const [planos, setPlanos] = useState<any[]>([]);
  useEffect(() => { api.get('/assinaturas/planos').then((r) => setPlanos(r.data)).catch(alertaErro); }, []);
  return planos;
}

export default function ContratosAtivos() {
  const planos = usePlanos();
  const [clientes, setClientes] = useState<any[]>([]);
  const [f, setF] = useState<any>({ plano: '', cliente: null, status: '', tipo: '' });
  const [res, setRes] = useState<any[] | null>(null);
  useEffect(() => { api.get('/cadastros/clientes').then((r) => setClientes(r.data)).catch(alertaErro); }, []);

  const filtrar = async () => {
    try {
      const r = await api.get('/assinaturas', { params: {
        status: f.status || 'vigentes', plano: f.plano || undefined, cliente: f.cliente?.id, tipo: f.tipo || undefined,
      } });
      setRes(r.data.map((a: any) => ({ ...a, vencimento: vencimentoNoMes(a.dia_cobranca), cobrado: a.valor_proxima_fatura ?? a.valor })));
    } catch (e) { alertaErro(e); }
  };
  const tot = useMemo(() => {
    const s = (t?: string) => (res || []).filter((a) => !t || a.tipo === t).reduce((x, a) => x + a.cobrado, 0);
    return { pay: s('recorrente'), manual: s('boleto_pix'), geral: s() };
  }, [res]);
  const cab = ['Cliente', 'Plano', 'Tipo de cobrança', 'Vencimento', 'Valor', 'Status'];
  const valores = (a: any) => [a.cliente, a.plano, COBRANCA[a.tipo], dataBR(a.vencimento), brl(a.cobrado), SITUACAO[a.status]];

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Grid container spacing={2.5} alignItems="flex-end">
          <Grid size={{ xs: 12, md: 3 }}>
            <Typography color="text.secondary" fontSize={15} mb={0.8}>Planos</Typography>
            <TextField select fullWidth value={f.plano} onChange={(e) => setF({ ...f, plano: e.target.value })} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">Todos</MenuItem>
              {planos.map((p) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <Typography color="text.secondary" fontSize={15} mb={0.8}>Cliente</Typography>
            <Autocomplete options={clientes} value={f.cliente} getOptionLabel={(c: any) => c.nome} onChange={(_, v) => setF({ ...f, cliente: v })}
              renderInput={(p) => <TextField {...p} placeholder="Todos" />} />
          </Grid>
          <Grid size={{ xs: 12, md: 2.5 }}>
            <Typography color="text.secondary" fontSize={15} mb={0.8}>Status</Typography>
            <TextField select fullWidth value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(SITUACAO).map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}>
            <Typography color="text.secondary" fontSize={15} mb={0.8}>Tipo de cobrança</Typography>
            <TextField select fullWidth value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(COBRANCA).map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 1.5 }}><BotaoFiltrar onClick={filtrar} /></Grid>
        </Grid>
      </Secao>

      {res && (
        <Secao titulo="Totalizadores">
          <Grid container spacing={4} justifyContent="flex-end">
            <Grid size={{ xs: 12, md: 3 }}><CardEscuro titulo="Totalizado Navalha Pay" valor={brl(tot.pay)} /></Grid>
            <Grid size={{ xs: 12, md: 3 }} offset={{ md: 1 }}><CardEscuro titulo="Totalizado manual" valor={brl(tot.manual)} /></Grid>
            <Grid size={{ xs: 12, md: 3 }} offset={{ md: 1 }}><CardEscuro titulo="Totalizado geral" valor={brl(tot.geral)} /></Grid>
          </Grid>
        </Secao>
      )}

      <Secao titulo="Resultados">
        {!res?.length ? <Nada /> : (
          <>
            <Stack direction="row" justifyContent="flex-end" mb={3}>
              <Button variant="contained" startIcon={<Description />} sx={{ bgcolor: COR.lilas }}
                onClick={() => baixarCSV('contratos-ativos.csv', cab, res.map((a) => valores(a) as string[]))}>CSV</Button>
            </Stack>
            <Tabela cab={cab} linhas={res.map(valores)} />
            <Typography color="text.secondary" mt={1.5}>{res.length} contrato(s)</Typography>
          </>
        )}
      </Secao>
    </Box>
  );
}

/** Inadimplentes: assinaturas com a última cobrança em atraso. */
export function Inadimplentes() {
  const planos = usePlanos();
  const [plano, setPlano] = useState('');
  const [res, setRes] = useState<any[] | null>(null);
  const hoje = ymd(new Date());

  const filtrar = async () => {
    try {
      const r = await api.get('/assinaturas', { params: { status: 'inadimplente', plano: plano || undefined } });
      setRes(r.data.map((a: any) => {
        let venc = vencimentoNoMes(a.dia_cobranca);
        if (venc > hoje) venc = vencimentoNoMes(a.dia_cobranca, new Date(), -1);
        const dias = Math.round((new Date(`${hoje}T12:00`).getTime() - new Date(`${venc}T12:00`).getTime()) / 86400000);
        return { ...a, venc, dias, cobrado: a.valor_proxima_fatura ?? a.valor };
      }));
    } catch (e) { alertaErro(e); }
  };
  const mudar = async (a: any, status: string, txt: string) => {
    if (!(await confirmar(txt, a.cliente))) return;
    try { await api.patch(`/assinaturas/${a.id}/status`, { status }); toast('Assinatura atualizada'); filtrar(); } catch (e) { alertaErro(e); }
  };
  const cobrar = (a: any) => {
    const msg = `Olá, ${a.cliente.split(' ')[0]}! A mensalidade do plano ${a.plano} (${brl(a.cobrado)}), com vencimento em ${dataBR(a.venc)}, ainda está em aberto. Podemos te ajudar a regularizar?`;
    window.open(`${whatsapp(a.telefone)}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Grid container spacing={3} alignItems="flex-end">
          <Grid size={{ xs: 12, md: 9 }}>
            <TextField select fullWidth label="Plano" value={plano} onChange={(e) => setPlano(e.target.value)}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">Todos</MenuItem>
              {planos.map((p) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}><Box sx={{ '& button': { width: '100%', minHeight: 56 } }}><BotaoFiltrar onClick={filtrar} /></Box></Grid>
        </Grid>
      </Secao>
      <Secao titulo="Resultados">
        {!res?.length ? <Nada /> : (
          <Tabela cab={['Cliente', 'Telefone', 'Plano', 'Valor', 'Vencimento', 'Dias em atraso', 'Opções']} linhas={res.map((a) => [
            a.cliente, a.telefone, a.plano, brl(a.cobrado), dataBR(a.venc), `${a.dias} dia(s)`,
            <Stack direction="row" spacing={1} key="o">
              {a.telefone && <Tooltip title="Cobrar pelo WhatsApp"><IconButton onClick={() => cobrar(a)} sx={botaoQuadrado('#25D366', '#1EBE57')}><WhatsApp /></IconButton></Tooltip>}
              <Tooltip title="Marcar como regularizada"><IconButton onClick={() => mudar(a, 'ativa', 'Marcar como regularizada?')} sx={botaoQuadrado(COR.verde, COR.verdeEsc)}><CheckCircle /></IconButton></Tooltip>
              <Tooltip title="Cancelar assinatura"><IconButton onClick={() => mudar(a, 'cancelada', 'Cancelar esta assinatura?')} sx={botaoQuadrado(COR.rosa, COR.rosaEsc)}><Block /></IconButton></Tooltip>
            </Stack>,
          ])} />
        )}
      </Secao>
    </Box>
  );
}
