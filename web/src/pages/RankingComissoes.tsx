import { useEffect, useState } from 'react';
import { Box, Button, Card, Chip, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import { api, alertaErro, brl, dataBR, toast } from '../api';
import { MARCA } from '../theme';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const FORA = 'Gorjetas, vales, descontos e bônus não entram no ranking.';
const ABAS = {
  total: { rotulo: 'Total', campo: 'total', titulo: 'Maiores comissões no total', sub: `Pote assinatura, comanda e produtos. ${FORA}`, de: '', em: '' },
  assinatura: { rotulo: 'Assinatura', campo: 'assinatura', titulo: 'Maiores comissões de assinatura', sub: `Só a comissão dos serviços do plano. ${FORA}`, de: ' de assinatura', em: 'em assinatura, ' },
  comanda: { rotulo: 'Comanda', campo: 'comanda', titulo: 'Maiores comissões de comanda', sub: `Avulso e comanda clube. ${FORA}`, de: ' de comanda', em: 'em comanda, ' },
  produtos: { rotulo: 'Produtos', campo: 'produtos', titulo: 'Maiores comissões de produtos', sub: `Comissão da venda de produtos. ${FORA}`, de: ' de produtos', em: 'em produtos, ' },
  cadeira: { rotulo: 'Cadeira', campo: 'cadeira', titulo: 'Maiores receitas da cadeira', de: '', em: 'em cadeira, ',
    sub: 'Receita bruta da cadeira: serviços da comanda, produtos e assinatura bruta, antes da comissão. Gorjetas, vales, descontos do fechamento e bônus não entram.' },
} as const;
type Aba = keyof typeof ABAS;

/** "novembro de 2026" quando o período é um mês cheio; senão, as datas. */
function nomePeriodo(f: { de: string; ate: string }) {
  const [a, m, d] = f.de.split('-').map(Number);
  const cheio = d === 1 && f.ate === `${f.de.slice(0, 8)}${new Date(a, m, 0).getDate()}`;
  const datas = `${dataBR(f.de)} a ${dataBR(f.ate)}`, mes = MESES[m - 1];
  return cheio ? { curto: `${mes[0].toUpperCase()}${mes.slice(1)} ${a}`, longo: `${mes} de ${a}`, frase: `Em ${mes} de ${a}` } : { curto: datas, longo: datas, frase: `De ${datas}` };
}

function Nome({ nome, oculto }: { nome: string; oculto: boolean }) {
  if (!oculto) return <>{nome}</>;
  return <><span aria-hidden>{nome[0]}<Box component="span" sx={{ filter: 'blur(4px)', userSelect: 'none' }}>xxxxxxx</Box></span>
    <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>nome oculto</Box></>;
}

/** Imagem 1080×1350 (formato do feed) desenhada no navegador. */
async function postar(titulo: string, periodo: string, linhas: any[], oculto: boolean) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d')!;
  const cor = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--nv-destaque-rgb').trim()})`;
  const texto = (t: string, x: number, y: number, fonte: string, tinta: string, larg?: number) => { g.font = fonte; g.fillStyle = tinta; g.fillText(t, x, y, larg); };
  g.fillStyle = MARCA.cafe; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = cor; g.fillRect(80, 100, 120, 8);
  texto(titulo, 80, 200, '700 58px Fraunces, Georgia, serif', '#fff', 920);
  texto(periodo, 80, 262, '400 34px Arial, sans-serif', 'rgba(255,255,255,.75)', 920);
  const maior = linhas[0]?.valor || 1;
  linhas.slice(0, 6).forEach((l, i) => {
    const y = 380 + i * 150;
    texto(`${i + 1}. ${oculto ? `${l.profissional[0]}•••••••` : l.profissional}`, 80, y, '700 40px Arial, sans-serif', '#fff', 600);
    g.textAlign = 'right'; texto(brl(l.valor), 1000, y, '700 40px Arial, sans-serif', '#fff'); g.textAlign = 'left';
    g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(80, y + 28, 920, 16);
    g.fillStyle = cor; g.fillRect(80, y + 28, (920 * l.valor) / maior, 16);
  });
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('Não foi possível gerar a imagem.');
  const arq = new File([blob], 'ranking-comissoes.png', { type: 'image/png' });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq] }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = arq.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Imagem baixada. É só postar no Instagram');
}

export default function RankingComissoes() {
  const [r, setR] = useState<any>(null);
  const [aba, setAba] = useState<Aba>('total');
  const [filial, setFilial] = useState<number | ''>('');
  const [oculto, setOculto] = useState(true);
  const carregar = (fid?: number) => { api.get('/comissoes/ranking', { params: { fechamento: fid } }).then((x) => setR(x.data)).catch(alertaErro); };
  useEffect(() => { carregar(); }, []);
  if (!r) return null;
  if (!r.atual) return <Card sx={{ p: 3, borderRadius: 3 }}><Typography fontWeight={700}>Ranking de comissões</Typography><Typography fontSize={13} color="text.secondary">O ranking aparece depois que o primeiro fechamento for gerado.</Typography></Card>;

  const A = ABAS[aba], cadeira = aba === 'cadeira', per = nomePeriodo(r.atual);
  const filiais = [...new Map<number, string>(r.linhas.map((l: any) => [l.filial_id, l.filial])).entries()];
  const linhas: any[] = r.linhas.filter((l: any) => filial === '' || l.filial_id === filial)
    .map((l: any) => ({ ...l, cadeira: l.servicos_bruto + l.produtos_bruto + l.assinatura_bruta }))
    .map((l: any) => ({ ...l, valor: l[A.campo] })).sort((a: any, b: any) => b.valor - a.valor);
  const n = linhas.length, soma = (k: string) => linhas.reduce((s, l) => s + l[k], 0);
  const total = soma('valor'), media = n ? total / n : 0, maior = linhas[0];
  // Tolerância de meio centavo: com todos iguais, a divisão não pode jogar ninguém para baixo da média
  const acima = linhas.filter((l) => l.valor >= media - 0.005).length;
  const maiorAss = [...linhas].sort((a, b) => b.assinatura - a.assinatura)[0];
  const profs = `${n} ${n === 1 ? 'profissional' : 'profissionais'}`, pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);
  const quem = (l: any) => (l ? <Nome nome={l.profissional} oculto={oculto} /> : '—');
  const cartoes: [string, number, any][] = [
    [cadeira ? 'RECEITA BRUTA DA CADEIRA' : 'TOTAL EM COMISSÃO', total, `${A.em}para ${profs}`],
    [cadeira ? 'MAIOR RECEITA' : 'MAIOR COMISSÃO', maior?.valor || 0, quem(maior)],
    ['MÉDIA POR PROFISSIONAL', media, `${acima} de ${n} na média ou acima`],
    ...(cadeira ? [] : [['MAIOR DE ASSINATURA', maiorAss?.assinatura || 0, quem(maiorAss)] as [string, number, any]]),
  ];
  const detalhe = (l: any) => aba === 'total' ? `Assinatura ${brl(l.assinatura)} · comanda ${brl(l.comanda)} · produtos ${brl(l.produtos)}`
    : cadeira ? `Serviços ${brl(l.servicos_bruto)} · produtos ${brl(l.produtos_bruto)} · assinatura ${brl(l.assinatura_bruta)}`
      : `${pct(l.valor, l.total)}% da comissão dele · total ${brl(l.total)}`;

  return (
    <>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} alignItems="center" mb={2.5}>
        {r.fechamentos.slice(0, 12).map((f: any) => (
          <Chip key={f.id} label={nomePeriodo(f).curto} onClick={() => carregar(f.id)} variant="outlined" aria-pressed={f.id === r.atual.id}
            sx={{ fontWeight: 600, ...(f.id === r.atual.id && { bgcolor: 'rgba(var(--nv-destaque-rgb),.18)', borderColor: 'var(--nv-primaria)', color: 'var(--nv-primaria)' }) }} />
        ))}
        <Box flex={1} />
        <TextField select size="small" value={filial} onChange={(e) => setFilial(e.target.value === '' ? '' : Number(e.target.value))} sx={{ minWidth: 190 }}
          slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Filial' } }}>
          <MenuItem value="">Todas as filiais</MenuItem>
          {filiais.map(([id, nome]) => <MenuItem key={id} value={id}>{nome}</MenuItem>)}
        </TextField>
        <Button variant="outlined" color="inherit" aria-pressed={oculto} onClick={() => setOculto(!oculto)} startIcon={oculto ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
          sx={{ bgcolor: oculto ? 'rgba(var(--nv-destaque-rgb),.18)' : '#fff', textTransform: 'none' }}>Ocultar nomes</Button>
      </Stack>

      <Card className="nao-inverter" sx={{ bgcolor: MARCA.cafe, color: '#fff', p: 3, borderRadius: 3, mb: 2.5 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap spacing={1}>
          <Typography fontSize={11} fontWeight={700} letterSpacing={1} color="rgb(var(--nv-destaque-rgb))">RANKING DE COMISSÕES · {per.longo.toUpperCase()}</Typography>
          <Chip size="small" variant="outlined" label={`${r.atual.status === 'rascunho' ? 'Em conferência' : 'Enviado'} · ${profs}`} sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} />
        </Stack>
        <Typography fontSize={18} my={1.5}>
          {per.frase}, {cadeira ? 'a cadeira dos profissionais produziu' : 'a barbearia gerou'} <b>{brl(total)}</b>{cadeira ? '' : ` em comissão${A.de}`} para <b>{profs}</b>. A maior foi de <b>{brl(maior?.valor || 0)}</b> e a média ficou em <b>{brl(media)}</b>.
          {!cadeira && <> A assinatura responde por <b>{pct(soma('assinatura'), soma('total'))}%</b> de tudo.</>}
        </Typography>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: `repeat(${cartoes.length}, 1fr)` } }}>
          {cartoes.map(([t, v, s]) => (
            <Box key={t} sx={{ bgcolor: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 2, p: 2 }}>
              <Typography fontSize={11} fontWeight={700} letterSpacing={0.8} sx={{ opacity: 0.75 }}>{t}</Typography>
              <Typography fontSize={24} fontWeight={700}>{brl(v)}</Typography>
              <Typography fontSize={12.5} component="div" sx={{ opacity: 0.8, position: 'relative' }}>{s}</Typography>
            </Box>
          ))}
        </Box>
        <Stack direction="row" justifyContent="flex-end" mt={2}>
          <Button variant="contained" startIcon={<SendOutlined />} disabled={!total} onClick={() => postar(A.titulo, per.curto, linhas, oculto).catch(alertaErro)}
            sx={{ textTransform: 'none', bgcolor: 'var(--nv-primaria)', '&.Mui-disabled': { color: 'rgba(255,255,255,.4)', bgcolor: 'rgba(255,255,255,.1)' } }}>Postar no Instagram</Button>
        </Stack>
      </Card>

      {r.atual.status === 'rascunho' && (
        <Card sx={{ border: '1px solid #B9783A', px: 2, py: 1.5, borderRadius: 2, mb: 1.5 }}>
          <Typography fontSize={13}><b>Fechamento ainda em conferência.</b> Os valores podem mudar até o envio ao app. O ideal é postar só depois de enviado.</Typography>
        </Card>
      )}

      <Stack direction="row" justifyContent={{ md: 'flex-end' }} mb={1.5}>
        <Tabs value={aba} onChange={(_, v) => setAba(v)} variant="scrollable" sx={{ minHeight: 38, '& .MuiTab-root': { textTransform: 'none', minHeight: 38, fontSize: 13, minWidth: 0 } }}>
          {Object.entries(ABAS).map(([k, x]) => <Tab key={k} value={k} label={x.rotulo} />)}
        </Tabs>
      </Stack>

      <Card sx={{ p: 2.5, borderRadius: 3 }}>
        <Typography fontWeight={700} fontSize={15}>{A.titulo}</Typography>
        <Typography fontSize={12.5} color="text.secondary" mb={2}>{A.sub}</Typography>
        {linhas.map((l, i) => (
          <Box key={l.profissional_id}>
            {i === acima && i > 0 && (
              <Stack direction="row" alignItems="center" spacing={1.5} my={1.5}>
                <Box flex={1} borderTop="1px dashed #A48D76" />
                <Typography fontSize={11.5} fontWeight={700} color="text.secondary">MÉDIA {brl(media)}</Typography>
                <Box flex={1} borderTop="1px dashed #A48D76" />
              </Stack>
            )}
            <Stack direction="row" spacing={1.5} py={1}>
              <Box sx={{ width: 26, height: 26, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 12,
                ...(i < 3 ? { bgcolor: 'var(--nv-primaria)', color: '#fff' } : { color: 'text.secondary' }) }}>{i + 1}</Box>
              <Box flex={1} minWidth={0}>
                <Stack direction="row" justifyContent="space-between" spacing={1}>
                  <Typography fontWeight={600} fontSize={14} component="div" sx={{ position: 'relative' }}>{quem(l)}</Typography>
                  <Typography fontWeight={700} fontSize={14} noWrap>{brl(l.valor)}</Typography>
                </Stack>
                <Box sx={{ height: 6, borderRadius: 3, bgcolor: '#F0EDEA', my: 0.6 }}>
                  <Box sx={{ height: 1, borderRadius: 3, bgcolor: 'var(--nv-primaria)', width: `${maior.valor ? (l.valor / maior.valor) * 100 : 0}%` }} />
                </Box>
                <Typography fontSize={12} color="text.secondary">{l.filial ? `${l.filial} · ` : ''}{detalhe(l)}</Typography>
              </Box>
            </Stack>
          </Box>
        ))}
      </Card>
      <Typography fontSize={12} color="text.secondary" mt={1.5}>
        Nomes ocultos por padrão. Com os nomes ocultos dá para tirar print ou postar no Instagram sem expor quanto cada um ganhou. Para postar com nome, combine antes com o profissional.
      </Typography>
    </>
  );
}
