import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import LockOpen from '@mui/icons-material/LockOpen';
import Lock from '@mui/icons-material/Lock';
import RemoveCircleOutline from '@mui/icons-material/RemoveCircleOutline';
import AddCircleOutline from '@mui/icons-material/AddCircleOutline';
import Secao from '../components/Secao';
import { CardTotal, COR, Nada, TabelaRegistros, type Coluna } from '../components/Fin';
import { api, alertaErro, brl, confirmar, dataBR, socket, toast } from '../api';
import { lerDinheiro, nomeForma } from '../financeiro';
import { useAppSelector } from '../store';

const quando = (s?: string) => (s ? `${dataBR(s.slice(0, 10))} ${s.slice(11, 16)}` : '');

function CampoDinheiro({ label, valor, set, autoFocus }: { label: string; valor: number; set: (n: number) => void; autoFocus?: boolean }) {
  return <TextField fullWidth autoFocus={autoFocus} label={label} value={brl(valor)} onChange={(e) => set(lerDinheiro(e.target.value))} />;
}

export default function FechamentoCaixa() {
  const filial = useAppSelector((s) => s.ui.filial);
  const [caixa, setCaixa] = useState<any>(undefined);
  const [hist, setHist] = useState<any[]>([]);
  const [gorjetas, setGorjetas] = useState<any[]>([]);
  const [inicial, setInicial] = useState(200);
  const [mov, setMov] = useState<any | null>(null);
  const [fechar, setFechar] = useState<any | null>(null);

  const carregar = useCallback(() => {
    api.get('/caixa/atual', { params: { filial } }).then((r) => setCaixa(r.data.caixa)).catch(alertaErro);
    api.get('/caixa/historico', { params: { filial } }).then((r) => setHist(r.data)).catch(alertaErro);
    api.get('/caixa/gorjetas', { params: { filial } }).then((r) => setGorjetas(r.data)).catch(alertaErro);
  }, [filial]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { socket.on('agenda:alterada', carregar); return () => { socket.off('agenda:alterada', carregar); }; }, [carregar]);

  const abrir = async () => {
    try { await api.post('/caixa/abrir', { filial_id: filial, saldo_inicial: inicial }); toast('Caixa aberto'); carregar(); } catch (e) { alertaErro(e); }
  };
  const movimentar = async () => {
    try { await api.post('/caixa/movimentos', { filial_id: filial, ...mov }); toast(mov.tipo === 'sangria' ? 'Sangria registrada' : 'Suprimento registrado'); setMov(null); carregar(); } catch (e) { alertaErro(e); }
  };
  const encerrar = async (ignorarComandas = false) => {
    try {
      const { data } = await api.post('/caixa/fechar', { filial_id: filial, saldo_informado: fechar.informado, observacao: fechar.obs, ignorarComandas });
      setFechar(null);
      toast(data.diferenca === 0 ? 'Caixa fechado sem diferença' : `Caixa fechado · diferença ${brl(data.diferenca)}`);
      carregar();
    } catch (e: any) {
      const msg = e?.response?.data?.message || '';
      if (!ignorarComandas && msg.includes('comanda')) {
        if (await confirmar('Há comandas abertas', `${msg} Deseja fechar o caixa mesmo assim?`)) encerrar(true);
      } else alertaErro(e);
    }
  };

  const colHist: Coluna<any>[] = [
    { titulo: 'ID', valor: (l) => l.id },
    { titulo: 'Abertura', valor: (l) => `${quando(l.aberto_em)} · ${l.aberto_por || ''}` },
    { titulo: 'Fechamento', valor: (l) => `${quando(l.fechado_em)} · ${l.fechado_por || ''}` },
    { titulo: 'Entradas', valor: (l) => brl(l.entradas) },
    { titulo: 'Esperado em dinheiro', valor: (l) => brl(l.saldo_esperado) },
    { titulo: 'Contado', valor: (l) => brl(l.saldo_informado) },
    { titulo: 'Diferença', valor: (l) => brl(l.diferenca),
      render: (l) => <Chip size="small" variant="outlined" label={brl(l.diferenca)} color={l.diferenca === 0 ? 'success' : l.diferenca > 0 ? 'info' : 'error'} /> },
  ];

  const somaG = (l: any[], k: 'hoje' | 'mes') => brl(l.reduce((s, g) => s + g[k], 0));
  const formasG = (l: any[]) => [...new Set(l.map((g) => g.forma))].map((f) => `${nomeForma(f)} ${somaG(l.filter((g) => g.forma === f), 'mes')}`).join(' · ');
  const porProf = [...new Set(gorjetas.map((g) => g.id))].map((id) => gorjetas.filter((g) => g.id === id));

  if (caixa === undefined) return null;
  const dif = fechar ? Math.round((fechar.informado - caixa.esperadoDinheiro) * 100) / 100 : 0;

  return (
    <Box>
      {!caixa ? (
        <Secao titulo="Abrir caixa" sub="Informe o dinheiro que está na gaveta para começar o dia.">
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} alignItems="stretch" maxWidth={720}>
            <CampoDinheiro label="Saldo inicial (troco) *" valor={inicial} set={setInicial} />
            <Button variant="contained" size="large" startIcon={<LockOpen />} onClick={abrir}
              sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, minWidth: 220, fontSize: 17 }}>Abrir caixa</Button>
          </Stack>
        </Secao>
      ) : (
        <>
          <Secao titulo="Caixa aberto" sub={`Aberto em ${quando(caixa.aberto_em)} por ${caixa.aberto_por || '—'} · saldo inicial ${brl(caixa.saldo_inicial)}`}
            acoes={
              <Stack direction="row" spacing={1.5}>
                <Button variant="outlined" startIcon={<AddCircleOutline />} onClick={() => setMov({ tipo: 'suprimento', valor: 0, motivo: '' })}>Suprimento</Button>
                <Button variant="outlined" color="warning" startIcon={<RemoveCircleOutline />} onClick={() => setMov({ tipo: 'sangria', valor: 0, motivo: '' })}>Sangria</Button>
                <Button variant="contained" startIcon={<Lock />} onClick={() => setFechar({ informado: caixa.esperadoDinheiro, obs: '' })}
                  sx={{ bgcolor: COR.rosa, '&:hover': { bgcolor: COR.rosaEsc } }}>Fechar caixa</Button>
              </Stack>
            }>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 4 }}>
              <CardTotal titulo="Total recebido" valor={brl(caixa.totalEntradas)} />
              <CardTotal titulo="Dinheiro esperado na gaveta" valor={brl(caixa.esperadoDinheiro)} />
              <CardTotal titulo="Sangrias" valor={brl(caixa.sangrias)} />
              <CardTotal titulo="Suprimentos" valor={brl(caixa.suprimentos)} />
            </Box>
            <Typography sx={{ mt: 4, mb: 1.5, fontWeight: 600 }}>Recebido por forma de pagamento</Typography>
            {caixa.porForma.length ? (
              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                {caixa.porForma.map((p: any) => <Chip key={p.forma} label={`${nomeForma(p.forma)} · ${brl(p.total)} (${p.n})`} sx={{ fontSize: 15, py: 2.2, px: 0.5 }} />)}
              </Stack>
            ) : <Typography color="text.secondary">Nenhum recebimento ainda.</Typography>}
            {!!caixa.despesasDinheiro && <Typography color="text.secondary" mt={2}>Contas pagas com dinheiro do caixa: {brl(caixa.despesasDinheiro)}</Typography>}
          </Secao>

          <Secao titulo="Movimentações do caixa">
            {!caixa.recebimentos.length && !caixa.movimentos.length ? <Nada /> : (
              <Box sx={{ border: '1px solid #F3EFEB', borderRadius: 1.5, overflowX: 'auto' }}>
                <Table>
                  <TableHead><TableRow>{['Hora', 'Descrição', 'Tipo', 'Forma', 'Valor'].map((h) => <TableCell key={h} sx={{ fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
                  <TableBody>
                    {caixa.movimentos.map((m: any) => (
                      <TableRow key={`m${m.id}`}>
                        <TableCell>{m.criado_em.slice(11, 16)}</TableCell><TableCell>{m.motivo || '—'}</TableCell>
                        <TableCell><Chip size="small" label={m.tipo === 'sangria' ? 'Sangria' : 'Suprimento'} color={m.tipo === 'sangria' ? 'warning' : 'info'} variant="outlined" /></TableCell>
                        <TableCell>Dinheiro</TableCell>
                        <TableCell sx={{ fontWeight: 600, color: m.tipo === 'sangria' ? 'error.main' : 'success.main' }}>{m.tipo === 'sangria' ? '- ' : '+ '}{brl(m.valor)}</TableCell>
                      </TableRow>
                    ))}
                    {caixa.recebimentos.map((r: any) => (
                      <TableRow key={`r${r.id}`}>
                        <TableCell>{r.hora?.slice(11, 16) || '—'}</TableCell><TableCell>{r.descricao}{r.cliente && ` · ${r.cliente}`} ({r.categoria})</TableCell>
                        <TableCell><Chip size="small" label="Recebimento" color="success" variant="outlined" /></TableCell>
                        <TableCell>{nomeForma(r.forma_pagamento)}</TableCell>
                        <TableCell sx={{ fontWeight: 600, color: 'success.main' }}>+ {brl(r.valor)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Secao>
        </>
      )}

      <Secao titulo="Gorjetas" sub="Total de cada profissional. Não entra no faturamento, na comissão nem no dinheiro esperado da gaveta.">
        {!gorjetas.length ? <Typography color="text.secondary">Nenhuma gorjeta neste mês.</Typography> : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table>
              <TableHead><TableRow>{['Profissional', 'Hoje', 'No mês', 'Formas no mês'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {[...porProf, gorjetas].map((l, i) => (
                  <TableRow key={i} sx={i === porProf.length ? { '& td': { fontWeight: 700 } } : undefined}>
                    <TableCell>{i === porProf.length ? 'Total' : l[0].nome}</TableCell><TableCell>{somaG(l, 'hoje')}</TableCell><TableCell>{somaG(l, 'mes')}</TableCell><TableCell>{formasG(l)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Secao>

      <Secao titulo="Caixas fechados" sub="Histórico dos últimos fechamentos.">
        <TabelaRegistros colunas={colHist} linhas={hist} nomeCsv="fechamentos-de-caixa.csv" carregar={carregar} vazio={<Nada />} />
      </Secao>

      <Dialog open={!!mov} onClose={() => setMov(null)} fullWidth maxWidth="xs">
        <DialogTitle>{mov?.tipo === 'sangria' ? 'Sangria (retirada de dinheiro)' : 'Suprimento (entrada de troco)'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <CampoDinheiro autoFocus label="Valor *" valor={mov?.valor || 0} set={(n) => setMov({ ...mov, valor: n })} />
            <TextField label="Motivo" value={mov?.motivo || ''} onChange={(e) => setMov({ ...mov, motivo: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}><Button onClick={() => setMov(null)}>Cancelar</Button><Button variant="contained" onClick={movimentar} disabled={!mov?.valor}>Registrar</Button></DialogActions>
      </Dialog>

      <Dialog open={!!fechar} onClose={() => setFechar(null)} fullWidth maxWidth="xs">
        <DialogTitle>Fechar caixa</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Typography>Dinheiro esperado na gaveta: <b>{brl(caixa?.esperadoDinheiro || 0)}</b></Typography>
            <CampoDinheiro autoFocus label="Dinheiro contado *" valor={fechar?.informado || 0} set={(n) => setFechar({ ...fechar, informado: n })} />
            <Alert severity={dif === 0 ? 'success' : dif > 0 ? 'info' : 'error'}>
              {dif === 0 ? 'Sem diferença.' : dif > 0 ? `Sobra de ${brl(dif)}.` : `Falta de ${brl(-dif)}.`}
            </Alert>
            <TextField label="Observação" multiline minRows={2} value={fechar?.obs || ''} onChange={(e) => setFechar({ ...fechar, obs: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}><Button onClick={() => setFechar(null)}>Cancelar</Button><Button variant="contained" color="error" onClick={() => encerrar()}>Fechar caixa</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
