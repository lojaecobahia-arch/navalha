import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Button, Card, Chip, Grid, InputAdornment, Slider, Stack, TextField, Typography } from '@mui/material';
import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { api, alertaErro, brl, toast } from '../api';

const ROUND = (v: number) => Math.max(0, Math.ceil(v) - 0.1); // 79,90 em vez de 80

type Cfg = {
  versao: 'completa' | 'simplificada'; corte: number; barba: number; visitas: number; desconto: number;
  profissionais?: number; horas_dia?: number; dias_mes?: number; atendimentos?: number; faturamento?: number; clientes?: number; assinantes?: number; conversao?: number;
  salva_em?: string; precos?: { corte: number; barba: number; combo: number };
};

/** Preço sugerido de cada plano. Na versão completa o desconto acompanha a ocupação: agenda vazia pede mais desconto. */
export function calcular(c: Cfg) {
  const cap = (c.profissionais || 0) * (c.horas_dia || 0) * (c.dias_mes || 0) * 2; // atendimentos de 30 min
  const ocupacao = cap ? Math.min(100, ((c.atendimentos || 0) / cap) * 100) : 0;
  const desconto = c.versao === 'completa' ? Math.min(35, Math.max(10, c.desconto + (60 - ocupacao) / 4)) : c.desconto;
  const f = 1 - desconto / 100;
  const precos = { corte: ROUND(c.corte * c.visitas * f), barba: ROUND(c.barba * c.visitas * f), combo: ROUND((c.corte + c.barba) * c.visitas * (f - 0.05)) };
  const ticket = c.atendimentos ? (c.faturamento || 0) / c.atendimentos : 0;
  const frequencia = c.clientes ? (c.atendimentos || 0) / c.clientes : 0;
  const novos = Math.round(((c.clientes || 0) - (c.assinantes || 0)) * ((c.conversao || 0) / 100));
  const media = (precos.corte + precos.combo) / 2;
  const ganho = novos * (media - ticket * frequencia);
  return { precos, desconto, ocupacao, capacidade: cap, ticket, frequencia, novos, recorrente: novos * media, ganho };
}

export default function PrecoPlanos() {
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get('/inteligencia/precos').then((r) => setD(r.data)).catch(alertaErro); }, []);
  if (!d) return null;
  const c: Cfg | null = d.config;
  return (
    <Box>
      <Typography variant="h4" fontWeight={700} mb={0.5}>Quanto cobrar nas <Box component="span" color="primary.main">assinaturas</Box>?</Typography>
      {c ? (
        <>
          <Typography color="text.secondary" mb={3}>Continue editando sua configuração salva.</Typography>
          <Card sx={{ p: 3.5, mb: 4 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={2}>
              <Box>
                <Stack direction="row" spacing={1} alignItems="center"><Typography fontWeight={700} fontSize={18}>Precificação base</Typography>
                  <Chip size="small" label={c.versao === 'completa' ? 'VERSÃO COMPLETA' : 'VERSÃO SIMPLIFICADA'} sx={{ bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', fontWeight: 700 }} /></Stack>
                <Typography fontSize={14} color="text.secondary" mt={0.5}>Salva em {c.salva_em?.slice(0, 10).split('-').reverse().join('/')} às {c.salva_em?.slice(11, 16)}</Typography>
                <Stack direction="row" spacing={1} mt={1.5}>
                  {c.precos && [['Corte', c.precos.corte], ['Barba', c.precos.barba], ['Combo', c.precos.combo]].map(([n, v]) => <Chip key={n as string} label={`${n} ${brl(v as number)}`} variant="outlined" />)}
                </Stack>
              </Box>
              <Button variant="contained" endIcon={<ArrowForward />} onClick={() => nav(`/clube/preco/${c.versao}?continuar=1`)}>Abrir configuração</Button>
            </Stack>
          </Card>
          <Typography fontWeight={700} fontSize={18} mb={2}>Ou comece uma nova configuração</Typography>
        </>
      ) : <Typography color="text.secondary" mb={3}>Escolha como quer começar.</Typography>}
      <Grid container spacing={3}>
        {[['completa', <CalculateOutlined key="a" />, 'Tenho meus números em mãos', 'Capacidade da equipe, faturamento e clientes do mês. Calculamos ocupação, conversão e o ganho real com assinatura.', 'VERSÃO COMPLETA · MAIS PRECISA'],
          ['simplificada', <BoltOutlined key="b" />, 'Não tenho tudo agora', 'Só o preço dos seus serviços. Sugerimos o preço de cada plano em segundos.', 'VERSÃO SIMPLIFICADA · RÁPIDA']].map(([k, ic, t, s, r]) => (
          <Grid key={k as string} size={{ xs: 12, md: 6 }}>
            <Card onClick={() => nav(`/clube/preco/${k}`)} sx={{ p: 3.5, height: '100%', cursor: 'pointer', border: '2px solid transparent', '&:hover': { borderColor: 'primary.main' } }}>
              <Box sx={{ width: 52, height: 52, borderRadius: 3, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center', mb: 2 }}>{ic}</Box>
              <Typography fontWeight={700} fontSize={20}>{t}</Typography>
              <Typography color="text.secondary" mt={1} mb={2}>{s}</Typography>
              <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.2, color: 'primary.main' }}>{r}</Typography>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

export function PrecoConfig() {
  const { versao = 'simplificada' } = useParams();
  const nav = useNavigate();
  const [c, setC] = useState<Cfg | null>(null);
  useEffect(() => {
    api.get('/inteligencia/precos').then(({ data }) => {
      const sv = (re: RegExp, pad: number) => data.servicos.find((s: any) => re.test(s.nome))?.preco ?? pad;
      const novo: Cfg = { versao: versao as Cfg['versao'], corte: sv(/^corte/i, 45), barba: sv(/barba/i, 35), visitas: 2, desconto: 20,
        profissionais: data.base.profissionais, horas_dia: 10, dias_mes: 26, atendimentos: data.base.atendimentos, faturamento: data.base.faturamento,
        clientes: data.base.clientes, assinantes: data.base.assinantes, conversao: 15 };
      const continuar = new URLSearchParams(window.location.search).get('continuar') && data.config?.versao === versao;
      setC(continuar ? { ...novo, ...data.config } : novo);
    }).catch(alertaErro);
  }, [versao]);
  const r = useMemo(() => (c ? calcular(c) : null), [c]);
  if (!c || !r) return null;
  const completa = versao === 'completa';
  const num = (k: keyof Cfg, label: string, fim?: string, ini?: string) => (
    <TextField fullWidth label={label} value={c[k] ?? ''} onChange={(e) => setC({ ...c, [k]: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })}
      slotProps={{ input: { endAdornment: fim ? <InputAdornment position="end">{fim}</InputAdornment> : undefined, startAdornment: ini ? <InputAdornment position="start">{ini}</InputAdornment> : undefined } }} />
  );
  const salvar = async () => {
    try { await api.put('/inteligencia/precos', { ...c, precos: r.precos }); toast('Configuração salva'); nav('/clube/preco'); } catch (e) { alertaErro(e); }
  };
  const Card2 = ({ t, v, s }: { t: string; v: string; s?: string }) => (
    <Box sx={{ border: '1px solid #F0ECE7', borderRadius: 3, p: 2 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1, color: 'text.secondary', textTransform: 'uppercase' }}>{t}</Typography>
      <Typography variant="h6" fontWeight={700}>{v}</Typography>{s && <Typography fontSize={13} color="text.secondary">{s}</Typography>}
    </Box>
  );
  return (
    <Box>
      <Typography variant="h5" fontWeight={700}>{completa ? 'Precificação completa' : 'Precificação simplificada'}</Typography>
      <Typography color="text.secondary" mb={3}>{completa ? 'Já trouxemos os números dos últimos 30 dias. Confira e ajuste se precisar.' : 'Informe o preço dos seus serviços e quantas vezes o assinante vem por mês.'}</Typography>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Card sx={{ p: 3.5, mb: 3 }}>
            <Typography fontWeight={700} mb={2}>Seus serviços</Typography>
            <Grid container spacing={2}>
              <Grid size={6}>{num('corte', 'Preço do corte', undefined, 'R$')}</Grid>
              <Grid size={6}>{num('barba', 'Preço da barba', undefined, 'R$')}</Grid>
              <Grid size={6}>{num('visitas', 'Visitas do assinante por mês')}</Grid>
            </Grid>
            <Typography mt={3} mb={1} fontWeight={600}>Desconto {completa ? 'base' : ''} do plano: {c.desconto}%</Typography>
            <Slider value={c.desconto} min={5} max={40} onChange={(_, v) => setC({ ...c, desconto: v as number })} />
          </Card>
          {completa && (
            <Card sx={{ p: 3.5 }}>
              <Typography fontWeight={700} mb={2}>Equipe e mês</Typography>
              <Grid container spacing={2}>
                <Grid size={4}>{num('profissionais', 'Profissionais')}</Grid>
                <Grid size={4}>{num('horas_dia', 'Horas por dia', 'h')}</Grid>
                <Grid size={4}>{num('dias_mes', 'Dias por mês')}</Grid>
                <Grid size={4}>{num('atendimentos', 'Atendimentos no mês')}</Grid>
                <Grid size={4}>{num('faturamento', 'Faturamento do mês', undefined, 'R$')}</Grid>
                <Grid size={4}>{num('clientes', 'Clientes no mês')}</Grid>
                <Grid size={4}>{num('assinantes', 'Assinantes hoje')}</Grid>
                <Grid size={4}>{num('conversao', 'Conversão esperada', '%')}</Grid>
              </Grid>
            </Card>
          )}
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Card sx={{ p: 3.5, position: 'sticky', top: 110 }}>
            <Typography fontWeight={700} mb={2}>Preço sugerido</Typography>
            <Stack spacing={1.5} mb={3}>
              {[['Plano Corte', r.precos.corte, `${c.visitas} cortes por mês`], ['Plano Barba', r.precos.barba, `${c.visitas} barbas por mês`], ['Plano Combo', r.precos.combo, `${c.visitas} cortes + ${c.visitas} barbas`]].map(([n, v, s]) => (
                <Stack key={n as string} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 2, borderRadius: 2, bgcolor: '#FAF8F6' }}>
                  <Box><Typography fontWeight={600}>{n}</Typography><Typography fontSize={13} color="text.secondary">{s}</Typography></Box>
                  <Typography variant="h6" fontWeight={800} color="primary.main">{brl(v as number)}</Typography>
                </Stack>
              ))}
            </Stack>
            <Typography fontSize={14} color="text.secondary" mb={2}>Desconto aplicado: <b>{r.desconto.toFixed(0)}%</b>{completa ? ` (ajustado pela ocupação de ${r.ocupacao.toFixed(0)}%)` : ''}.</Typography>
            {completa && (
              <Grid container spacing={1.5} mb={2}>
                <Grid size={6}><Card2 t="Ocupação" v={`${r.ocupacao.toFixed(0)}%`} s={`de ${r.capacidade} atendimentos possíveis`} /></Grid>
                <Grid size={6}><Card2 t="Ticket médio" v={brl(r.ticket)} s={`${r.frequencia.toFixed(1).replace('.', ',')} visitas por cliente`} /></Grid>
                <Grid size={6}><Card2 t="Novos assinantes" v={String(r.novos)} s={`${c.conversao}% dos clientes avulsos`} /></Grid>
                <Grid size={6}><Card2 t="Receita recorrente" v={brl(r.recorrente)} s="por mês, garantida" /></Grid>
                <Grid size={12}><Card2 t="Ganho real com assinatura" v={`${r.ganho >= 0 ? '+' : '−'} ${brl(Math.abs(r.ganho))}`} s="por mês, comparado ao que esses clientes gastam hoje" /></Grid>
              </Grid>
            )}
            <Stack direction="row" spacing={1}><Button onClick={() => nav('/clube/preco')}>Voltar</Button><Button fullWidth variant="contained" onClick={salvar}>Salvar configuração</Button></Stack>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
