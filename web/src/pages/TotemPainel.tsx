import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, FormControlLabel, Grid, LinearProgress, Stack, Switch, TextField, Typography } from '@mui/material';
import TabletAndroid from '@mui/icons-material/TabletAndroid';
import OpenInNew from '@mui/icons-material/OpenInNew';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Autorenew from '@mui/icons-material/Autorenew';
import { alertaErro, api, confirmar, toast } from '../api';
import { FAIXA_POSTE, MARCA } from '../theme';

const brl = (v: number) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const quando = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}`;
const TIPO: Record<string, [string, string]> = {
  checkin: ['Check-in', '#1F7A4D'], agendamento: ['Agendamento', MARCA.couro], pagamento: ['Pagamento', '#8A5A00'], cadastro: ['Cadastro', '#5A4A3B'],
};

export default function TotemPainel() {
  const [d, setD] = useState<any>(null);
  const [f, setF] = useState<any>(null);
  const carregar = () => api.get('/totem/config').then((r) => { setD(r.data); setF(r.data.config); }).catch(alertaErro);
  useEffect(() => { carregar(); const t = setInterval(carregar, 30000); return () => clearInterval(t); }, []);
  if (!d || !f) return <LinearProgress />;
  const link = `${window.location.origin}/totem?k=${d.config.chave}`;

  const salvar = async () => {
    try { await api.put('/totem/config', f); toast('Totem atualizado'); carregar(); } catch (e) { alertaErro(e); }
  };
  const novaChave = async () => {
    if (!(await confirmar('Gerar um novo link?', 'Os tablets que usam o link atual vão parar de funcionar até receberem o novo.'))) return;
    try { await api.post('/totem/config/nova-chave'); toast('Novo link gerado'); carregar(); } catch (e) { alertaErro(e); }
  };
  const receber = async (p: any, forma: string) => {
    try {
      await api.patch(`/comandas/${p.comanda_id}/fechar`, { forma_pagamento: forma, desconto: 0 });
      await api.post(`/totem/pagamentos/${p.id}/conferido`);
      toast('Comanda recebida'); carregar();
    } catch (e) { alertaErro(e); }
  };
  const conferido = async (p: any) => { try { await api.post(`/totem/pagamentos/${p.id}/conferido`); carregar(); } catch (e) { alertaErro(e); } };
  const chk = (k: string, rot: string, disabled = false) => (
    <FormControlLabel disabled={disabled} control={<Switch checked={!!f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />} label={rot} />
  );

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} mb={3}>
        <Box>
          <Typography variant="h4">Navalha Totem</Typography>
          <Typography color="text.secondary">Autoatendimento no tablet da recepção: o cliente faz check-in, marca horário e paga a comanda sozinho.</Typography>
        </Box>
      </Stack>

      {!d.addon_ativo && <Alert severity="warning" sx={{ mb: 3 }}>O add-on Navalha Totem não está ativo nesta barbearia. O criador liga em Painel do criador › Barbearia › Add-ons.</Alert>}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Box className="nao-inverter" sx={{ position: 'relative', overflow: 'hidden', borderRadius: 2, p: 3, mb: 3, bgcolor: MARCA.cafe, color: '#F7EEDF',
            backgroundImage: 'radial-gradient(80% 90% at 0% 0%, rgba(var(--nv-destaque-rgb),.22), transparent 65%)' }}>
            <Box sx={{ position: 'absolute', right: 24, top: 0, bottom: 0, width: 14, background: FAIXA_POSTE, opacity: 0.85 }} />
            <Stack direction="row" spacing={2} alignItems="center" mb={2}>
              <TabletAndroid sx={{ fontSize: 40, color: MARCA.latao }} />
              <Box>
                <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 24 }}>Link do tablet</Typography>
                <Typography sx={{ color: '#CDBFAC', fontSize: 14 }}>Abra no tablet da recepção e deixe em tela cheia. Ele fica preso no totem até digitarem o PIN.</Typography>
              </Box>
            </Stack>
            <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'rgba(255,255,255,.07)', fontFamily: 'monospace', fontSize: 13, wordBreak: 'break-all', mb: 2, mr: 5 }}>{link}</Box>
            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
              <Button variant="contained" startIcon={<OpenInNew />} href={link} target="_blank" rel="noopener">Abrir o totem</Button>
              <Button startIcon={<ContentCopy />} sx={{ color: MARCA.latao, border: '1px solid rgba(var(--nv-destaque-rgb),.5)' }}
                onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copiado'))}>Copiar link</Button>
              <Button startIcon={<Autorenew />} sx={{ color: '#CDBFAC' }} onClick={novaChave}>Gerar novo link</Button>
            </Stack>
          </Box>

          <Grid container spacing={2} mb={3}>
            {[['Check-ins hoje', d.hoje.checkins], ['Agendados no totem', d.hoje.agendamentos], ['Pagamentos hoje', d.hoje.pagamentos], ['Cadastros novos', d.hoje.cadastros]].map(([t, v]) => (
              <Grid key={t} size={{ xs: 6, md: 3 }}>
                <Card sx={{ p: 2.5, height: '100%' }}>
                  <Typography color="text.secondary" fontSize={14}>{t}</Typography>
                  <Typography variant="h4">{v}</Typography>
                </Card>
              </Grid>
            ))}
          </Grid>

          <Card sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6">Pagamentos para conferir</Typography>
            <Typography color="text.secondary" fontSize={14} mb={2}>Clientes que escolheram pagar no totem. Confira o Pix no banco (ou passe o cartão) e receba a comanda aqui mesmo.</Typography>
            {!d.a_confirmar.length && <Typography color="text.secondary">Nada esperando agora.</Typography>}
            {d.a_confirmar.map((p: any) => (
              <Stack key={p.id} direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} sx={{ py: 1.5, borderTop: `1px solid ${MARCA.borda}` }}>
                <Box flex={1}>
                  <Typography fontWeight={700}>{p.cliente} · {brl(p.valor)}</Typography>
                  <Typography fontSize={13} color="text.secondary">{p.descricao} · {quando(p.criado_em)}</Typography>
                </Box>
                {p.forma === 'pix'
                  ? <Button variant="contained" size="small" onClick={() => receber(p, 'pix')}>Pix recebido · fechar comanda</Button>
                  : <>
                    <Button variant="contained" size="small" onClick={() => receber(p, 'credito')}>Crédito</Button>
                    <Button variant="contained" size="small" onClick={() => receber(p, 'debito')}>Débito</Button>
                  </>}
                <Button size="small" color="inherit" onClick={() => conferido(p)}>Já resolvi</Button>
              </Stack>
            ))}
          </Card>

          <Card sx={{ p: 3 }}>
            <Typography variant="h6" mb={1.5}>O que aconteceu no totem</Typography>
            {!d.eventos.length && <Typography color="text.secondary">Nenhum uso ainda.</Typography>}
            {d.eventos.slice(0, 20).map((e: any) => {
              const [rot, cor] = TIPO[e.tipo] || [e.tipo, '#555'];
              return (
                <Stack key={e.id} direction="row" spacing={1.5} alignItems="center" sx={{ py: 1, borderTop: `1px solid ${MARCA.borda}` }}>
                  <Typography fontSize={13} color="text.secondary" width={84}>{quando(e.criado_em)}</Typography>
                  <Chip size="small" label={rot} sx={{ bgcolor: 'transparent', border: `1px solid ${cor}`, color: cor, minWidth: 104 }} />
                  <Typography fontSize={14} flex={1}><b>{e.cliente || '—'}</b> · {e.descricao}{e.valor ? ` · ${brl(e.valor)}` : ''}</Typography>
                  {e.tipo === 'pagamento' && <Chip size="small" label={e.status === 'aguardando' ? 'A conferir' : e.status === 'conferido' ? 'Conferido' : 'Substituído'} />}
                </Stack>
              );
            })}
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" mb={1}>Configuração</Typography>
            <Stack>
              {chk('ligado', 'Totem ligado')}
              {chk('permitir_agendar', 'Cliente pode marcar horário')}
              {chk('permitir_pagar', 'Cliente pode pagar a comanda')}
              <Box pl={4}>
                {chk('pix', 'Pix (copia e cola)', !f.permitir_pagar)}
                {chk('cartao', 'Cartão na maquininha', !f.permitir_pagar)}
              </Box>
            </Stack>
            {f.permitir_pagar && f.pix && !d.tem_pix && <Alert severity="info" sx={{ my: 1 }}>Cadastre a chave Pix em Minha Empresa › Dados para o Pix aparecer no totem.</Alert>}
            <TextField fullWidth label="Mensagem da tela inicial" value={f.boas_vindas} onChange={(e) => setF({ ...f, boas_vindas: e.target.value })} sx={{ mt: 2 }} />
            <TextField label="PIN para sair do totem" value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} sx={{ mt: 2, width: 220 }}
              helperText="Toque 5 vezes no logo do totem para pedir o PIN." />
            <Button variant="contained" size="large" fullWidth onClick={salvar} sx={{ mt: 3 }}>Salvar</Button>
          </Card>

          <Card sx={{ p: 3 }}>
            <Typography variant="h6" mb={1.5}>Como o cliente usa</Typography>
            {[
              'Toca em Começar e digita o celular. Se for a primeira vez, digita o nome e já fica cadastrado.',
              'Vê os horários de hoje e faz o check-in. Na Agenda o horário passa para "Chegou" na hora.',
              'Pode marcar um horário: escolhe serviço, profissional, dia e um horário livre da agenda.',
              'Pode pagar a comanda aberta com Pix copia e cola ou avisar que vai passar o cartão. A recepção confere aqui e fecha a comanda.',
              'Se ninguém tocar na tela por 45 segundos, o totem volta sozinho para o início.',
            ].map((t, i) => (
              <Stack key={i} direction="row" spacing={1.5} mb={1.2}>
                <Box sx={{ minWidth: 26, height: 26, borderRadius: '50%', bgcolor: MARCA.cafe, color: MARCA.latao, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13 }}>{i + 1}</Box>
                <Typography fontSize={14}>{t}</Typography>
              </Stack>
            ))}
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
