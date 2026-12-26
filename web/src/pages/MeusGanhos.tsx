import { useEffect, useState } from 'react';
import { Box, Button, Card, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import MeuAcesso from '../components/MeuAcesso';
import Secao from '../components/Secao';
import { CardTotal } from '../components/Fin';
import { api, alertaErro, brl, dataBR } from '../api';
import { sair, useAppDispatch } from '../store';

function Tabela({ cab, linhas, vazio }: { cab: string[]; linhas: (string | number)[][]; vazio: string }) {
  if (!linhas.length) return <Typography color="text.secondary">{vazio}</Typography>;
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead><TableRow>{cab.map((c) => <TableCell key={c}>{c}</TableCell>)}</TableRow></TableHead>
        <TableBody>{linhas.map((l, i) => <TableRow key={i}>{l.map((v, j) => <TableCell key={j}>{v}</TableCell>)}</TableRow>)}</TableBody>
      </Table>
    </Box>
  );
}

/** Única tela do login de profissional: as próprias comissões e gorjetas. */
export default function MeusGanhos() {
  const dispatch = useAppDispatch();
  const [mes, setMes] = useState('');
  const [d, setD] = useState<any>(null);
  const [acesso, setAcesso] = useState(false);
  useEffect(() => { api.get('/comissoes/minhas', { params: { mes } }).then((r) => setD(r.data)).catch(alertaErro); }, [mes]);
  return (
    <Box sx={{ maxWidth: 1100, mx: 'auto', p: { xs: 2, md: 4 } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2} mb={3}>
        <Box><Typography variant="h5">{d?.profissional || 'Meus ganhos'}</Typography><Typography color="text.secondary">Suas comissões e gorjetas</Typography></Box>
        <Stack direction="row" gap={1}><Button onClick={() => setAcesso(true)}>Meu login e senha</Button><Button variant="outlined" onClick={() => dispatch(sair())}>Sair</Button></Stack>
      </Stack>
      {acesso && <MeuAcesso onClose={() => setAcesso(false)} />}
      {d && <>
        <Card sx={{ p: 3, mb: 3 }}>
          <TextField type="month" size="small" label="Mês" value={d.mes} onChange={(e) => e.target.value && setMes(e.target.value)} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true } }} />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 3 }}>
            <CardTotal titulo="Comissão de hoje" valor={brl(d.comissao.hoje)} />
            <CardTotal titulo="Comissão no mês" valor={brl(d.comissao.mes)} />
            <CardTotal titulo="Gorjetas de hoje" valor={brl(d.gorjetas.hoje)} />
            <CardTotal titulo="Gorjetas no mês" valor={brl(d.gorjetas.mes)} />
          </Box>
          <Typography color="text.secondary" fontSize={13} mt={2}>Comissão das comandas fechadas. A parte das assinaturas (pote), vales, descontos e bônus aparecem no fechamento enviado.</Typography>
        </Card>
        <Secao titulo="Atendimentos do mês">
          <Tabela vazio="Nenhuma comanda fechada neste mês." cab={['Data', 'Cliente', 'Item', 'Valor', 'Comissão']}
            linhas={d.itens.map((i: any) => [`${dataBR(i.quando)} ${i.quando.slice(11, 16)}`, i.cliente || '—', `${i.qtd > 1 ? `${i.qtd}× ` : ''}${i.descricao}`, brl(i.valor), `${brl(i.comissao)} (${i.pct}%)`])} />
        </Secao>
        <Secao titulo="Fechamentos enviados">
          <Tabela vazio="Nenhum fechamento enviado ainda." cab={['Período', 'Serviços', 'Pote', 'Produtos', 'Vales, descontos e bônus', 'Total']}
            linhas={d.fechamentos.map((f: any) => [`${dataBR(f.de)} a ${dataBR(f.ate)}`, brl(f.servicos), brl(f.pote), brl(f.produtos), brl(f.ajustes), brl(f.total)])} />
        </Secao>
      </>}
    </Box>
  );
}
