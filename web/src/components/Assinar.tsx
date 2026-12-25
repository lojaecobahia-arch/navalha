import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, Grid, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CheckCircle from '@mui/icons-material/CheckCircle';
import QRCode from 'qrcode';
import { api, alertaErro, brl, toast } from '../api';
import { NOME_PLANO, recarregarPlano } from '../plano';
import { MARCA } from '../theme';

export type Ciclo = 'mensal' | 'anual';

/** Os três planos com preço e módulos. `acao` recebe o plano escolhido. */
export function CartoesPlano({ planos, modulos, botao, acao }: { planos: any[]; modulos: any[]; botao: string; acao: (plano: string, ciclo: Ciclo) => void }) {
  const [ciclo, setCiclo] = useState<Ciclo>('mensal');
  return (
    <>
      <Stack alignItems="center" mb={4}>
        <ToggleButtonGroup exclusive value={ciclo} onChange={(_, v) => v && setCiclo(v)} sx={{ bgcolor: 'background.paper' }}>
          <ToggleButton value="mensal" sx={{ px: 4, fontWeight: 700 }}>Mensal</ToggleButton>
          <ToggleButton value="anual" sx={{ px: 4, fontWeight: 700 }}>Anual</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Grid container spacing={3}>
        {planos.map((p, i) => (
          <Grid key={p.chave} size={{ xs: 12, md: 4 }}>
            <Card sx={{ p: 3.5, height: '100%', display: 'flex', flexDirection: 'column', border: p.popular ? '2px solid' : undefined, borderColor: 'primary.main' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="h5" fontWeight={700}>{p.nome}</Typography>
                {p.popular && <Chip size="small" label="Recomendado" color="primary" />}
              </Stack>
              <Typography color="text.secondary" mt={1} minHeight={48}>{p.texto}</Typography>
              <Typography mt={2} fontSize={36} fontWeight={800}>{brl(ciclo === 'anual' ? p.anual : p.mensal)}
                <Typography component="span" color="text.secondary" fontSize={16}>{ciclo === 'anual' ? ' /ano' : ' /mês'}</Typography></Typography>
              <Button fullWidth size="large" variant={p.popular ? 'contained' : 'outlined'} sx={{ my: 2.5 }} onClick={() => acao(p.chave, ciclo)}>{botao}</Button>
              <Stack spacing={1}>
                {[i ? `Tudo do ${planos[i - 1].nome}` : null, p.assinantes ? `Até ${p.assinantes} assinantes` : 'Assinantes sem limite',
                  ...modulos.filter((m) => m.plano === p.chave && !m.em_breve).map((m) => m.nome)].filter(Boolean).map((t) => (
                  <Stack key={t} direction="row" spacing={1}><CheckCircle sx={{ fontSize: 20, color: 'success.main', mt: 0.2 }} /><Typography>{t}</Typography></Stack>
                ))}
              </Stack>
            </Card>
          </Grid>
        ))}
      </Grid>
    </>
  );
}

/** QR Code e código do Pix de um pedido de plano, e o aviso de que o pagamento foi feito. */
export function PagamentoPix({ pedido }: { pedido: any }) {
  const [qr, setQr] = useState('');
  useEffect(() => { QRCode.toDataURL(pedido.copia_e_cola, { width: 420, margin: 2 }).then(setQr).catch(() => setQr('')); }, [pedido.copia_e_cola]);
  if (pedido.avisou_em) return <Alert severity="info">Recebemos o aviso do seu Pix de {brl(pedido.valor)} ({NOME_PLANO[pedido.plano]}). Assim que conferirmos o pagamento, seu plano é liberado.</Alert>;
  const copiar = () => navigator.clipboard.writeText(pedido.copia_e_cola).then(() => toast('Código copiado')).catch(() => toast('Selecione e copie o código', 'info'));
  const paguei = async () => { try { await api.post('/plataforma/minha/paguei'); toast('Aviso enviado'); recarregarPlano(); } catch (e) { alertaErro(e); } };
  return (
    <Stack spacing={2} alignItems="center" textAlign="center">
      <Typography variant="h5" fontWeight={700}>{NOME_PLANO[pedido.plano]} {pedido.ciclo} · {brl(pedido.valor)}</Typography>
      <Typography color="text.secondary">Abra o app do seu banco, escolha pagar com Pix e leia o código.</Typography>
      {qr && <Box component="img" src={qr} alt="QR Code do Pix" sx={{ width: 240, borderRadius: 2, border: `1px solid ${MARCA.borda}` }} />}
      <Box sx={{ p: 1.5, borderRadius: 2, border: `1px solid ${MARCA.borda}`, fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all' }}>{pedido.copia_e_cola}</Box>
      <Stack direction="row" spacing={1.5}>
        <Button variant="outlined" onClick={copiar}>Copiar código</Button>
        <Button variant="contained" onClick={paguei}>Já paguei</Button>
      </Stack>
    </Stack>
  );
}

/** Pede o plano. Com Pix configurado, o pedido volta com o código para pagar. */
export async function pedirPlano(plano: string, ciclo: Ciclo) {
  try { await api.post('/plataforma/minha/solicitacoes', { tipo: 'plano', plano, ciclo }); return await recarregarPlano(); } catch (e) { alertaErro(e); return null; }
}
