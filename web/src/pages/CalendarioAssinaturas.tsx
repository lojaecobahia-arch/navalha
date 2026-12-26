import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Popover, Stack, TextField, Typography,
} from '@mui/material';
import Secao from '../components/Secao';
import { api, alertaErro, brl, dataBR, whatsapp } from '../api';
import { ymd } from '../datas';

export const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const TIPOS: Record<string, string> = { recorrente: 'Recorrente (cartão)', boleto_pix: 'Boleto / Pix' };
const STATUS: Record<string, [string, string]> = { ativa: ['Ativa', 'var(--nv-primaria)'], inadimplente: ['Inadimplente', '#E5484D'], cancelada: ['Cancelada', '#8A7A69'] };

/** Semanas (domingo a sábado) que cobrem o mês, com os dias de fora em cinza. */
export function semanasDoMes(ano: number, mes: number) {
  const fim = new Date(ano, mes, 0);
  const d = new Date(ano, mes - 1, 1);
  d.setDate(1 - d.getDay());
  const semanas: Date[][] = [];
  while (d <= fim) {
    const sem: Date[] = [];
    for (let i = 0; i < 7; i++) { sem.push(new Date(d)); d.setDate(d.getDate() + 1); }
    semanas.push(sem);
  }
  return semanas;
}

const MAX = 3;

export default function CalendarioAssinaturas() {
  const nav = useNavigate();
  const hoje = new Date();
  const [ref, setRef] = useState({ ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 });
  const [tipo, setTipo] = useState('');
  const [dados, setDados] = useState<any>({ eventos: [] });
  const [mais, setMais] = useState<{ el: HTMLElement; dia: string } | null>(null);
  const [sel, setSel] = useState<any | null>(null);
  const [botao, setBotao] = useState('');

  useEffect(() => {
    api.get('/assinaturas/calendario', { params: { ...ref, tipo: tipo || undefined } }).then((r) => setDados(r.data)).catch(alertaErro);
  }, [ref, tipo]);

  const porDia = useMemo(() => {
    const m: Record<string, any[]> = {};
    for (const e of dados.eventos) (m[e.data] ||= []).push(e);
    return m;
  }, [dados]);
  const mover = (n: number, nome: string) => {
    setBotao(nome);
    const d = new Date(ref.ano, ref.mes - 1 + n, 1);
    setRef({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
  };
  const hojeStr = ymd(hoje);
  const btn = (nome: string, rotulo: string, onClick: () => void) => (
    <Button variant={botao === nome ? 'contained' : 'outlined'} onClick={onClick}
      sx={{ fontSize: 17, px: 2, py: 0.8, borderColor: 'var(--nv-primaria)', ...(botao !== nome && { color: 'var(--nv-primaria)' }) }}>{rotulo}</Button>
  );
  const evento = (e: any) => (
    <Box key={e.id} onClick={(ev) => { ev.stopPropagation(); setSel(e); setMais(null); }} title={`${e.cliente} · ${e.plano} · ${brl(e.valor)}`}
      sx={{ bgcolor: STATUS[e.status]?.[1] || 'var(--nv-primaria)', color: '#fff', borderRadius: 1, px: 0.8, py: 0.2, mb: 0.4, fontSize: 13, cursor: 'pointer',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', '&:hover': { filter: 'brightness(.92)' } }}>
      {e.cliente}
    </Box>
  );

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Typography color="text.secondary" fontSize={15} mb={0.8}>Tipo de Assinatura</Typography>
        <TextField select value={tipo} onChange={(e) => setTipo(e.target.value)} sx={{ width: { xs: '100%', md: 448 } }} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">Todos</MenuItem>
          {Object.entries(TIPOS).map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
        </TextField>
      </Secao>

      <Card sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={1} mb={1.5}>
          <Stack direction="row" spacing={1}>
            {btn('hoje', 'Hoje', () => { setBotao('hoje'); setRef({ ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 }); })}
            {btn('ant', 'Anterior', () => mover(-1, 'ant'))}
            {btn('prox', 'Próximo', () => mover(1, 'prox'))}
          </Stack>
          <Typography flex={1} align="center" sx={{ color: 'var(--nv-primaria)', fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 19, pr: { md: 30 } }}>
            {MESES[ref.mes - 1]} {ref.ano}
          </Typography>
        </Stack>
        <Box sx={{ overflowX: 'auto' }}><Box sx={{ border: '1px solid #DDD', borderRadius: 0.5, minWidth: 720 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {SEMANA.map((s, i) => <Box key={s} sx={{ textAlign: 'center', fontWeight: 700, fontSize: 14, py: 0.2, borderLeft: i ? '1px solid #DDD' : 0, borderBottom: '1px solid #DDD' }}>{s}</Box>)}
          </Box>
          {semanasDoMes(ref.ano, ref.mes).map((sem, i) => (
            <Box key={i} sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderTop: i ? '1px solid #DDD' : 0, minHeight: 106 }}>
              {sem.map((d, j) => {
                const k = ymd(d);
                const fora = d.getMonth() !== ref.mes - 1;
                const evs = fora ? [] : porDia[k] || [];
                return (
                  <Box key={k} sx={{ borderLeft: j ? '1px solid #DDD' : 0, p: 0.5, minWidth: 0, bgcolor: k === hojeStr ? '#F8F5F1' : undefined }}>
                    <Typography align="right" sx={{ fontSize: 14, pr: 0.5, color: fora ? '#B0B0B0' : 'text.primary' }}>{String(d.getDate()).padStart(2, '0')}</Typography>
                    {evs.slice(0, MAX).map(evento)}
                    {evs.length > MAX && (
                      <Typography onClick={(ev) => setMais({ el: ev.currentTarget, dia: k })} sx={{ fontSize: 13, color: 'var(--nv-primaria)', cursor: 'pointer', fontWeight: 600, pl: 0.5 }}>
                        +{evs.length - MAX} mais
                      </Typography>
                    )}
                  </Box>
                );
              })}
            </Box>
          ))}
        </Box></Box>
        <Stack direction="row" spacing={3} mt={2} flexWrap="wrap" useFlexGap alignItems="center">
          {Object.entries(STATUS).filter(([k]) => k !== 'cancelada').map(([k, [t, c]]) => (
            <Stack key={k} direction="row" spacing={1} alignItems="center"><Box sx={{ width: 14, height: 14, borderRadius: 0.5, bgcolor: c }} /><Typography fontSize={14}>{t}</Typography></Stack>
          ))}
          <Box flex={1} />
          <Typography color="text.secondary" fontSize={15}>{dados.eventos.length} cobrança(s) no mês · total {brl(dados.total || 0)}</Typography>
        </Stack>
      </Card>

      <Popover open={!!mais} anchorEl={mais?.el} onClose={() => setMais(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        <Box sx={{ p: 1.5, width: 280 }}>
          <Typography fontWeight={600} mb={1}>{mais && dataBR(mais.dia)}</Typography>
          {mais && (porDia[mais.dia] || []).map(evento)}
        </Box>
      </Popover>

      <Dialog open={!!sel} onClose={() => setSel(null)} fullWidth maxWidth="xs">
        <DialogTitle>{sel?.cliente}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.2} divider={<Divider />}>
            {sel && [
              ['Plano', sel.plano], ['Valor da cobrança', brl(sel.valor)], ['Cobrança em', dataBR(sel.data)], ['Dia de cobrança', `Todo dia ${sel.dia_cobranca}`],
              ['Tipo', TIPOS[sel.tipo]], ['Início', dataBR(sel.data_inicio)],
            ].map(([k, v]) => <Stack key={k} direction="row" justifyContent="space-between"><Typography color="text.secondary">{k}</Typography><Typography fontWeight={600}>{v}</Typography></Stack>)}
            {sel && <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography color="text.secondary">Status</Typography><Chip size="small" label={STATUS[sel.status]?.[0]} sx={{ bgcolor: STATUS[sel.status]?.[1], color: '#fff' }} /></Stack>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          {sel?.telefone && <Button href={whatsapp(sel.telefone)} target="_blank">WhatsApp</Button>}
          <Box flex={1} />
          <Button onClick={() => setSel(null)}>Fechar</Button>
          <Button variant="contained" onClick={() => nav('/assinaturas/alterar')}>Alterar assinatura</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
