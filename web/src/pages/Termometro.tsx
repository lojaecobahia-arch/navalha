import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Card, Chip, Dialog, DialogContent, Grid, Stack, Tab, Tabs, Typography } from '@mui/material';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import DonutLargeOutlined from '@mui/icons-material/DonutLargeOutlined';
import TrendingUp from '@mui/icons-material/TrendingUp';
import StarBorder from '@mui/icons-material/StarBorder';
import CenterFocusStrongOutlined from '@mui/icons-material/CenterFocusStrongOutlined';
import ShareOutlined from '@mui/icons-material/ShareOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Check from '@mui/icons-material/Check';
import { api, alertaErro, brl, toast } from '../api';
import { AvisoPlano } from '../components/Layout';
import type { Aviso } from '../menu';

const pctF = (n: number) => `${(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const valor = (i: any) => (i.f === 'brl' ? brl(i.valor) : i.f === 'pct' ? pctF(i.valor) : Math.round(i.valor).toLocaleString('pt-BR'));
const CORES = { assinatura: 'var(--nv-primaria)', avulsos: '#BC864D', extras: '#C89C6E', produtos: '#E8DED4' };
const NOMES = { assinatura: 'Assinatura', avulsos: 'Serviços avulsos', extras: 'Serviços extras', produtos: 'Produtos' };
const ESTAGIOS = ['Em estruturação', 'Em evolução', 'Consolidada', 'Referência'];

const ABAS: [string, string | null, Aviso | null][] = [
  ['Visão geral', null, null],
  ['Ranking', 'Essential', { descricao: 'A sua posição em cada um dos indicadores, contra cada barbearia do seu grupo de pares.', plano: 'Plano Essential', comercial: true, itens: ['Ranking por indicador', 'Evolução mês a mês', 'Filtro por grupo de pares'] }],
  ['Por que estou aqui', 'Full', { descricao: 'O que puxou a sua posição para cima e para baixo neste fechamento.', plano: 'Plano Full', comercial: true, itens: ['Indicadores que mais pesaram', 'Comparação com o mês anterior', 'Explicação em linguagem simples'] }],
  ['Dinheiro na mesa', 'Essential', { descricao: 'Quanto a mais entraria por mês se você chegasse na média dos seus pares em cada indicador.', plano: 'Plano Essential', comercial: true, itens: ['Valor por indicador', 'Onde agir primeiro', 'Meta sugerida'] }],
  ['O que os melhores fazem', 'Full', { descricao: 'Os hábitos das barbearias no topo do seu grupo de pares.', plano: 'Plano Full', comercial: true, itens: ['Práticas do top 25%', 'Mix de faturamento dos melhores', 'Rotina de vendas'] }],
  ['Referências', 'Full', { descricao: 'Os números de referência de cada indicador, por porte, estado e Brasil.', plano: 'Plano Full', comercial: true, itens: ['Referência por porte', 'Referência por estado', 'Referência nacional'] }],
];

function Painel({ icone, titulo, sub, acoes, children }: { icone: ReactNode; titulo: ReactNode; sub: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3.5 }, height: '100%' }}>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={2} alignItems="flex-start" mb={2.5}>
        <Box sx={{ width: 48, height: 48, borderRadius: 2.5, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0 }}>{icone}</Box>
        <Box flex="1 1 200px"><Typography fontWeight={700} fontSize={18}>{titulo}</Typography><Typography color="text.secondary" fontSize={14}>{sub}</Typography></Box>
        {acoes}
      </Stack>
      {children}
    </Card>
  );
}
function Variacao({ v, inverter }: { v: number; inverter?: boolean }) {
  const bom = inverter ? v < 0 : v > 0;
  if (!v) return <Chip size="small" label="=" sx={{ bgcolor: '#F5F3F1', minWidth: 52 }} />;
  return <Chip size="small" icon={v > 0 ? <ArrowUpward sx={{ fontSize: '14px !important' }} /> : <ArrowDownward sx={{ fontSize: '14px !important' }} />} label={Math.abs(v)}
    sx={{ minWidth: 52, fontWeight: 700, bgcolor: bom ? '#DCFCE7' : '#FEE2E2', color: bom ? '#166534' : '#B91C1C', '& .MuiChip-icon': { color: 'inherit' } }} />;
}

export default function Termometro() {
  const [d, setD] = useState<any>(null);
  const [modo, setModo] = useState<'total' | 'comandas'>('total');
  const [aviso, setAviso] = useState<[string, Aviso] | null>(null);
  const [como, setComo] = useState(false);
  useEffect(() => { api.get('/inteligencia/termometro').then((r) => setD(r.data)).catch(alertaErro); }, []);
  if (!d) return null;

  const pares = d.pares;
  const ordenados = [...d.indicadores].sort((a, b) => a.posicao - b.posicao);
  const frente = ordenados.slice(0, 3), ganhar = ordenados.slice(-3).reverse();
  const mixVoce = modo === 'total' ? d.mix : { assinatura: 0, ...d.mix_comandas };
  const semAss = (m: any) => { const t = m.avulsos + m.extras + m.produtos || 1; return { assinatura: 0, avulsos: m.avulsos / t * 100, extras: m.extras / t * 100, produtos: m.produtos / t * 100 }; };
  const linhas: [string, any][] = [['Você', mixVoce], ['Seus pares', modo === 'total' ? d.referencias.pares : semAss(d.referencias.pares)],
    [d.estado, modo === 'total' ? d.referencias.estado : semAss(d.referencias.estado)], ['Brasil', modo === 'total' ? d.referencias.brasil : semAss(d.referencias.brasil)]];
  const extras = d.indicadores.find((i: any) => i.k === 'extras_fat');
  const estagio = ESTAGIOS.indexOf(d.estagio);
  const top = Math.ceil(pares * 0.25);
  const selos = [
    ...(d.variacao > 0 ? [{ t: `Subiu ${d.variacao} ${d.variacao === 1 ? 'posição' : 'posições'} em 2 meses`, ok: true }] : []),
    ...ordenados.filter((i) => i.posicao <= top).map((i) => ({ t: `Top 25% em ${i.nome.toLowerCase()}`, ok: true })),
    ...ordenados.filter((i) => i.posicao > top && i.posicao <= top + 3).slice(0, 1).map((i) => ({ t: `Top 25% em ${i.nome.toLowerCase()}`, ok: false, faltam: i.posicao - top, pos: i.posicao })),
  ].slice(0, 4);
  const compartilhar = async (t: string) => {
    try { await navigator.clipboard.writeText(`🏆 ${t} — ${d.rotulo}, entre barbearias parecidas. #Navalha`); toast('Texto copiado para compartilhar'); } catch { toast('Não foi possível copiar', 'error'); }
  };
  // Posição mês a mês (gráfico simples)
  const H = 120, W = 520;
  const pts = d.historico.map((h: any, i: number) => [40 + (i * (W - 80)) / Math.max(1, d.historico.length - 1), 15 + ((h.posicao - 1) / (pares - 1)) * (H - 30)]);

  return (
    <Box>
      <Typography variant="h4" fontWeight={700}>Termômetro · Comparação com os pares</Typography>
      <Typography color="text.secondary" mb={2}>Onde a sua barbearia está, entre os pares e no Brasil. Atualiza uma vez por mês, no fechamento.</Typography>
      {d.demonstracao && <Alert severity="info" sx={{ mb: 2 }}>Os seus números são reais. Os pares, o estado e o Brasil ainda são referências de demonstração: a comparação de verdade liga quando a base de barbearias do Navalha fechar o primeiro mês.</Alert>}
      <Tabs value={0} variant="scrollable" sx={{ mb: 3, borderBottom: '1px solid #F0ECE7' }}>
        {ABAS.map(([n, plano, av], i) => (
          <Tab key={n} value={i} onClick={() => av && setAviso([n, av])}
            label={<Stack direction="row" spacing={1} alignItems="center"><span>{n}</span>{plano && <Chip size="small" label={plano} sx={{ bgcolor: '#F5F3F1', height: 22 }} />}</Stack>}
            sx={{ textTransform: 'none', fontWeight: 600 }} />
        ))}
      </Tabs>

      <Card className="nao-inverter" sx={{ p: { xs: 2, sm: 4 }, mb: 3, bgcolor: '#251E16', color: '#fff' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap spacing={1} mb={2}>
          <Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: 'var(--nv-primaria-media)', textTransform: 'uppercase' }}>Fechamento de {d.rotulo}</Typography>
          <Chip label={`mês fechado · ${pares} pares`} variant="outlined" sx={{ color: '#fff', borderColor: '#553F29' }} />
        </Stack>
        <Typography fontSize={22} mb={3}>
          Você fechou {d.rotulo.split(' de ')[0]} em <b>{d.posicao}º de {pares}</b> entre seus pares, com Nota Termômetro <b>{d.nota}</b> ({d.estagio}) e <b>{brl(d.na_mesa)}</b> por mês na mesa.
        </Typography>
        <Grid container spacing={2}>
          {[['Entre seus pares', `${d.posicao}º`, `de ${pares}`, d.variacao], ['No estado', `${Math.max(1, Math.round((d.posicao / pares) * d.estado_total))}º`, `de ${d.estado_total} · ${d.estado}`, null],
            ['No Brasil', `${Math.max(1, Math.round((d.posicao / pares) * d.brasil_total)).toLocaleString('pt-BR')}º`, `de ${d.brasil_total.toLocaleString('pt-BR')}`, null]].map(([a, b, c, v]) => (
            <Grid key={a as string} size={{ xs: 12, md: 4 }}>
              <Box sx={{ bgcolor: '#352B20', borderRadius: 3, p: 2.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: '#EBE3DA' }}>{a}</Typography>
                <Stack direction="row" spacing={1.5} alignItems="center"><Typography fontSize={34} fontWeight={800}>{b}</Typography>{v !== null && <Variacao v={v as number} />}</Stack>
                <Typography color="#C19466" fontSize={14}>{c}</Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
        <Typography color="var(--nv-primaria-media)" fontSize={14} mt={1.5}>Sua cidade ficou sem comparação neste fechamento: tem menos de 20 barbearias.</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={2} sx={{ borderTop: '1px solid #4E3E2F', mt: 3, pt: 3 }}>
          <Typography><Box component="span" sx={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: 'var(--nv-primaria-media)', mr: 2 }}>SEUS PARES</Box>3 a 6 profissionais · lojas únicas · <b>{d.estado}</b> · {pares} barbearias</Typography>
          <Button variant="outlined" startIcon={<InfoOutlined />} onClick={() => setComo(true)} sx={{ color: '#fff', borderColor: '#553F29' }}>Como a comparação é feita</Button>
        </Stack>
      </Card>

      <Box mb={3}>
        <Painel icone={<DonutLargeOutlined />} titulo="De onde vem o faturamento" sub="A sua receita ao lado da referência dos pares, do estado e do Brasil."
          acoes={<Stack direction="row" sx={{ border: '1px solid #F0ECE7', borderRadius: 2, p: 0.5 }}>
            {[['total', 'Faturamento total'], ['comandas', 'Só comandas']].map(([k, n]) => (
              <Button key={k} size="small" onClick={() => setModo(k as any)} sx={{ textTransform: 'none', bgcolor: modo === k ? 'var(--nv-primaria-claro)' : undefined }}>{n}</Button>))}
          </Stack>}>
          <Stack spacing={2}>
            {linhas.map(([n, m]) => (
              <Stack key={n} direction="row" spacing={2} alignItems="flex-start">
                <Typography fontWeight={600} sx={{ width: 140, pt: 0.2 }}>{n}</Typography>
                <Box flex={1}>
                  <Stack direction="row" sx={{ height: 22, borderRadius: 1.5, overflow: 'hidden', bgcolor: '#F4F1EE' }}>
                    {(Object.keys(CORES) as (keyof typeof CORES)[]).map((k) => m[k] > 0 && (
                      <Box key={k} sx={{ width: `${m[k]}%`, bgcolor: CORES[k], color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', borderRight: '2px solid #fff' }}>
                        {m[k] >= 12 ? pctF(m[k]) : ''}
                      </Box>))}
                  </Stack>
                  <Typography fontSize={13} color="text.secondary" mt={0.5}>Serviços extras <b>{pctF(m.extras)}</b> · Produtos <b>{pctF(m.produtos)}</b></Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
          <Stack direction="row" spacing={2.5} mt={2} flexWrap="wrap" useFlexGap>
            {(Object.keys(CORES) as (keyof typeof CORES)[]).map((k) => (
              <Stack key={k} direction="row" spacing={0.8} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: 5, bgcolor: CORES[k] }} /><Typography fontSize={14}>{NOMES[k]}</Typography></Stack>))}
          </Stack>
          <Typography mt={2}>
            No Brasil, <b>{pctF(d.referencias.brasil.extras)}</b> do faturamento vem de serviços extras. No seu estado, <b>{pctF(d.referencias.estado.extras)}</b>. Entre seus pares, <b>{pctF(d.referencias.pares.extras)}</b>.
            Na sua barbearia, <b>{pctF(d.mix.extras)}</b>. Você está em <b>{extras?.posicao}º de {pares}</b> entre seus pares nesse número.
          </Typography>
          <Typography fontSize={13} color="text.secondary" mt={2}>Serviço extra é o serviço da categoria "Serviços extras" (pezinho, sobrancelha, penteado). "Só comandas" tira a mensalidade da conta, para comparar barbearias com mais e com menos assinatura.</Typography>
        </Painel>
      </Box>

      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Painel icone={<TrendingUp />} titulo="Sua posição entre os pares" sub="Posição geral, mês a mês. Quanto mais alto, melhor.">
            <Box component="svg" viewBox={`0 0 ${W} ${H + 30}`} sx={{ width: '100%' }}>
              {[1, Math.ceil(pares / 2), pares].map((p) => {
                const y = 15 + ((p - 1) / (pares - 1)) * (H - 30);
                return <g key={p}><line x1="34" x2={W - 20} y1={y} y2={y} stroke="#F4F1EE" /><text x="0" y={y + 4} fontSize="12" fill="#8A7A69">{p}º</text></g>;
              })}
              <polyline points={pts.map((p: number[]) => p.join(',')).join(' ')} fill="none" stroke="var(--nv-primaria)" strokeWidth="3" />
              {pts.map((p: number[], i: number) => (
                <g key={i}>
                  <circle cx={p[0]} cy={p[1]} r="6" fill="var(--nv-primaria)" />
                  <text x={p[0]} y={p[1] - 12} fontSize="13" fontWeight="700" textAnchor="middle" fill="#241D18">{d.historico[i].posicao}º</text>
                  <text x={p[0]} y={H + 22} fontSize="12" textAnchor="middle" fill="#8A7A69">{d.historico[i].mes.slice(5, 7)}/{d.historico[i].mes.slice(0, 4)}</text>
                </g>
              ))}
            </Box>
          </Painel>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Painel icone={<StarBorder />} titulo="Nota Termômetro" sub={`Uma nota só, de 0 a 100, que resume os ${d.indicadores.length} indicadores entre seus pares`}>
            <Stack direction="row" spacing={3} alignItems="center" mb={3}>
              <Typography fontSize={64} fontWeight={800} lineHeight={1}>{d.nota}</Typography>
              <Box>
                <Chip label={d.estagio} sx={{ bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', fontWeight: 700 }} />
                {estagio < 3 && <Typography fontSize={14} color="text.secondary" mt={0.5}>Próximo estágio: {ESTAGIOS[estagio + 1]}.</Typography>}
              </Box>
            </Stack>
            <Grid container spacing={1} alignItems="flex-end">
              {ESTAGIOS.map((e, i) => (
                <Grid key={e} size={{ xs: 6, sm: 3 }}>
                  <Box sx={{ height: 40 + i * 12, borderRadius: 1.5, display: 'grid', placeItems: 'center', bgcolor: i < estagio ? '#F3EEE8' : i === estagio ? 'var(--nv-primaria)' : '#F7F4F0', color: i === estagio ? '#fff' : 'primary.main', fontWeight: 700 }}>
                    {i < estagio ? <Check fontSize="small" /> : i === estagio ? d.nota : ''}
                  </Box>
                  <Typography fontSize={14} fontWeight={i === estagio ? 700 : 500} color={i === estagio ? 'primary.main' : 'text.primary'} mt={0.8}>{e}</Typography>
                </Grid>
              ))}
            </Grid>
            <Box sx={{ position: 'relative', height: 8, bgcolor: '#F4F1EE', borderRadius: 4, mt: 3 }}>
              <Box sx={{ width: `${d.nota}%`, height: 8, bgcolor: 'var(--nv-primaria)', borderRadius: 4 }} />
              <Box sx={{ position: 'absolute', left: `calc(${d.nota}% - 10px)`, top: -6, width: 20, height: 20, borderRadius: 10, bgcolor: '#fff', border: '4px solid var(--nv-primaria)' }} />
            </Box>
            <Typography fontSize={14} color="text.secondary" mt={2}>Sempre contra seus pares. Até 24 é Em estruturação, até 49 Em evolução, até 74 Consolidada e daí para cima Referência.</Typography>
          </Painel>
        </Grid>
      </Grid>

      <Grid container spacing={3} mb={3}>
        {[[<ArrowUpward key="a" />, 'Onde você está mais à frente', 'Suas três melhores posições entre os pares', frente, '#16A34A'],
          [<CenterFocusStrongOutlined key="b" />, 'Onde tem mais posição para ganhar', 'Suas três posições mais baixas entre os pares', ganhar, '#DC2626']].map(([ic, t, s, lista, cor]) => (
          <Grid key={t as string} size={{ xs: 12, md: 6 }}>
            <Painel icone={ic} titulo={t} sub={s as string}>
              {(lista as any[]).map((i) => (
                <Stack key={i.k} direction="row" alignItems="center" sx={{ py: 1.6, borderTop: '1px solid #F4F1EE' }}>
                  <Box flex={1}><Typography>{i.nome}</Typography><Typography fontSize={13} color="text.secondary">Você: {valor(i)}</Typography></Box>
                  <Typography fontWeight={700} sx={{ color: cor as string, width: 90, textAlign: 'right', mr: 2 }}>{i.posicao}º de {pares}</Typography>
                  <Variacao v={i.variacao} />
                </Stack>
              ))}
            </Painel>
          </Grid>
        ))}
      </Grid>

      <Painel icone={<StarBorder />} titulo="Selos" sub="Reconhecimento pelos seus números. Dá para postar e mostrar para os seus clientes.">
        {!selos.length && <Typography color="text.secondary">Nenhum selo neste fechamento. Os selos aparecem quando você entra no top 25% de um indicador ou sobe de posição.</Typography>}
        <Grid container spacing={2}>
          {selos.map((s: any) => (
            <Grid key={s.t} size={{ xs: 12, sm: 6, md: 3 }}>
              <Box sx={{ p: 2.5, borderRadius: 3, height: '100%', bgcolor: s.ok ? 'var(--nv-primaria-claro)' : '#FAF9F7', display: 'flex', flexDirection: 'column' }}>
                <Stack direction="row" spacing={1.5} alignItems="flex-start" flex={1}>
                  <Box sx={{ width: 36, height: 36, borderRadius: 18, bgcolor: s.ok ? 'var(--nv-primaria)' : '#fff', color: s.ok ? '#fff' : 'text.secondary', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    {s.ok ? <StarBorder fontSize="small" /> : <LockOutlined fontSize="small" />}
                  </Box>
                  <Box>
                    <Typography fontWeight={700}>{s.t}</Typography>
                    <Typography fontSize={14} color="text.secondary">{s.ok ? `Entre seus pares · ${d.rotulo}` : `Faltam ${s.faltam} posições · você está em ${s.pos}º`}</Typography>
                  </Box>
                </Stack>
                {s.ok ? <Button variant="outlined" startIcon={<ShareOutlined />} onClick={() => compartilhar(s.t)} sx={{ mt: 2, alignSelf: 'center', bgcolor: '#fff' }}>Compartilhar</Button>
                  : <Box sx={{ mt: 2, height: 6, borderRadius: 3, bgcolor: '#EBE8E5' }}><Box sx={{ width: `${Math.max(10, 100 - s.faltam * 25)}%`, height: 6, borderRadius: 3, bgcolor: 'var(--nv-primaria)' }} /></Box>}
              </Box>
            </Grid>
          ))}
        </Grid>
      </Painel>
      <Typography fontSize={13} color="text.secondary" mt={3}>O Termômetro usa o mês do calendário. Os números são do último mês fechado e não mudam até o próximo fechamento.</Typography>

      <AvisoPlano titulo={aviso?.[0] || ''} aviso={aviso?.[1] || null} onClose={() => setAviso(null)} />
      <Dialog open={como} onClose={() => setComo(false)} maxWidth="sm" fullWidth>
        <DialogContent sx={{ p: 4 }}>
          <Typography variant="h6" fontWeight={700} mb={1}>Como a comparação é feita</Typography>
          <Typography color="text.secondary" mb={1.5}>Os seus pares são barbearias parecidas com a sua: mesmo porte (número de profissionais), loja única ou rede, e mesmo estado.</Typography>
          <Typography color="text.secondary" mb={1.5}>Em cada indicador você ganha uma posição entre os pares. A Nota junta todas as posições numa escala de 0 a 100. "Na mesa" é quanto entraria a mais por mês se os indicadores abaixo da média chegassem na média dos pares.</Typography>
          <Typography color="text.secondary" mb={2}>Indicadores: {d.indicadores.map((i: any) => i.nome.toLowerCase()).join(', ')}.</Typography>
          <Button variant="contained" onClick={() => setComo(false)}>Entendi</Button>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
