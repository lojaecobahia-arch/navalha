import { useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Card, Chip, Grid, LinearProgress, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Groups from '@mui/icons-material/Groups';
import AutoAwesome from '@mui/icons-material/AutoAwesome';
import CheckCircle from '@mui/icons-material/CheckCircle';
import LinkIcon from '@mui/icons-material/Link';
import { alertaErro, api, toast } from '../api';
import { FAIXA_POSTE, MARCA } from '../theme';

const brl = (v: number) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
const STATUS: Record<string, [string, string, string]> = {
  interessado: ['Interessado', '#FFF4DB', '#8A5A00'],
  assinou: ['Assinou · aguardando', 'var(--nv-primaria-claro)', 'var(--nv-primaria-escura)'],
  liberado: ['Crédito liberado', '#E3F3EA', '#1F7A4D'],
  cancelou: ['Não assinou', '#F4EEE6', '#75685B'],
};

function Etapa({ n, titulo, sub, children, direita }: { n: number; titulo: string; sub: string; children?: React.ReactNode; direita?: React.ReactNode }) {
  return (
    <Card sx={{ p: 3, mb: 2.5, position: 'relative', overflow: 'visible' }}>
      <Stack direction="row" spacing={2} alignItems="flex-start" mb={children ? 2.5 : 0}>
        <Box sx={{ minWidth: 38, height: 38, borderRadius: '50%', bgcolor: MARCA.cafe, color: MARCA.latao, display: 'grid', placeItems: 'center', fontFamily: MARCA.serif, fontWeight: 700, fontSize: 18 }}>{n}</Box>
        <Box flex={1}>
          <Typography variant="h6">{titulo}</Typography>
          <Typography color="text.secondary" fontSize={14}>{sub}</Typography>
        </Box>
        {direita}
      </Stack>
      {children}
    </Card>
  );
}

function copiar(texto: string, aviso: string) {
  navigator.clipboard.writeText(texto).then(() => toast(aviso)).catch(() => toast('Não consegui copiar. Selecione e copie à mão.', 'error'));
}

export default function Indicacoes() {
  const [d, setD] = useState<any>(null);
  const [aba, setAba] = useState(0);
  const [ciclo, setCiclo] = useState<'mensal' | 'anual'>('mensal');
  const [oferta, setOferta] = useState('start-mensal');
  useEffect(() => { api.get('/indicacoes').then((r) => setD(r.data)).catch(alertaErro); }, []);

  const of = useMemo(() => d?.ofertas.find((o: any) => o.chave === oferta), [d, oferta]);
  if (!d) return <LinearProgress />;
  const link = `${window.location.origin}/convite/${d.codigo}?oferta=${oferta}`;
  const nomePlano = `${of.nome} ${of.ciclo === 'mensal' ? 'Mensal' : 'Anual'}`;
  const msgs = [
    { icone: <WhatsApp fontSize="small" />, canal: 'Conversa no WhatsApp', texto: `E aí, tudo certo? Aqui na ${d.barbearia} a gente juntou agenda, assinatura, caixa e comissão num sistema só, o Navalha. Facilitou muito o dia a dia. Dá uma olhada no ${nomePlano}: ${link}` },
    { icone: <Groups fontSize="small" />, canal: 'Grupo de barbeiros', texto: `Pessoal, quem ainda controla a barbearia no caderno ou em várias planilhas: eu uso o Navalha pra agenda, clube de assinatura, comandas e comissões. Quem quiser conhecer, segue o link: ${link}\nQualquer dúvida me chama.` },
    { icone: <AutoAwesome fontSize="small" />, canal: 'Stories e bio', texto: `Agenda, assinatura e caixa da barbearia num lugar só ✂️ Conheça o Navalha: ${link}` },
  ];

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={2} mb={2}>
        <Box>
          <Typography variant="h4">Indique e ganhe</Typography>
          <Typography color="text.secondary">Indique o Navalha para outras barbearias. Cada indicação que vira assinatura gera crédito que paga a sua mensalidade.</Typography>
        </Box>
      </Stack>

      <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 3, borderBottom: `1px solid ${MARCA.borda}`, '& .MuiTabs-indicator': { height: 3, bgcolor: MARCA.latao } }}>
        <Tab label="Indicar" />
        <Tab label={<Stack direction="row" spacing={1} alignItems="center"><span>Indicados</span><Chip size="small" label={d.indicados.length} sx={{ height: 20 }} /></Stack>} />
        <Tab label="Extrato" />
        <Tab label="Regras" />
      </Tabs>

      {aba === 0 && (
        <>
          <Grid container spacing={2} mb={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Box className="nao-inverter" sx={{ position: 'relative', overflow: 'hidden', height: '100%', borderRadius: 2, p: 3, bgcolor: MARCA.cafe, color: '#F7EEDF',
                backgroundImage: 'radial-gradient(80% 90% at 0% 0%, rgba(var(--nv-destaque-rgb),.22), transparent 65%)' }}>
                <Box sx={{ position: 'absolute', right: 24, top: 0, bottom: 0, width: 16, background: FAIXA_POSTE, opacity: 0.85 }} />
                <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 2.4, color: MARCA.latao }}>SEU CRÉDITO DISPONÍVEL</Typography>
                <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 44, lineHeight: 1.1, my: 1 }}>{brl(d.saldo)}</Typography>
                <Typography sx={{ color: '#CDBFAC', fontSize: 14, maxWidth: 380 }}>Usado automaticamente nas próximas faturas do Navalha. O que sobra fica guardado para o mês seguinte.</Typography>
                <Button size="small" onClick={() => setAba(2)} sx={{ mt: 2, color: MARCA.latao, border: '1px solid rgba(var(--nv-destaque-rgb),.5)', px: 2 }}>Ver extrato</Button>
              </Box>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Card sx={{ p: { xs: 1.5, sm: 3 }, height: '100%' }}>
                <Typography color="text.secondary" fontSize={14}>A liberar</Typography>
                <Typography variant="h5" fontSize={{ xs: 18, sm: 24 }} my={0.5}>{brl(d.a_liberar)}</Typography>
                <Typography color="text.secondary" fontSize={13}>Indicados que já assinaram e estão no prazo de {d.regras.carencia_dias} dias.</Typography>
              </Card>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Card sx={{ p: { xs: 1.5, sm: 3 }, height: '100%' }}>
                <Typography color="text.secondary" fontSize={14}>Já ganhou</Typography>
                <Typography variant="h5" fontSize={{ xs: 18, sm: 24 }} my={0.5}>{brl(d.total_ganho)}</Typography>
                <Typography color="text.secondary" fontSize={13}>Soma dos créditos liberados desde o começo.</Typography>
              </Card>
            </Grid>
          </Grid>

          <Etapa n={1} titulo="Escolha o plano que vai indicar" sub="Cada plano tem um link próprio. O link e as mensagens do passo 2 acompanham a sua escolha.">
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, md: 7 }}>
                <ToggleButtonGroup exclusive fullWidth size="small" value={ciclo} sx={{ mb: 1.5 }}
                  onChange={(_, v) => { if (v) { setCiclo(v); setOferta(oferta.replace(/-(mensal|anual)$/, `-${v}`)); } }}>
                  <ToggleButton value="mensal" sx={{ fontWeight: 700 }}>Assinatura mensal</ToggleButton>
                  <ToggleButton value="anual" sx={{ fontWeight: 700 }}>Assinatura anual</ToggleButton>
                </ToggleButtonGroup>
                <Stack spacing={1}>
                  {d.ofertas.filter((o: any) => o.ciclo === ciclo).map((o: any) => {
                    const sel = o.chave === oferta;
                    return (
                      <Stack key={o.chave} direction="row" alignItems="center" spacing={1.5} onClick={() => setOferta(o.chave)}
                        sx={{ p: 1.8, borderRadius: 2, cursor: 'pointer', border: `1.5px solid ${sel ? MARCA.couro : MARCA.borda}`, bgcolor: sel ? 'var(--nv-primaria-claro)' : 'background.paper', transition: 'all .15s' }}>
                        <Box sx={{ width: 18, height: 18, borderRadius: '50%', border: `2px solid ${sel ? MARCA.couro : '#BFB2A2'}`, display: 'grid', placeItems: 'center' }}>
                          {sel && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: MARCA.couro }} />}
                        </Box>
                        <Box flex={1}>
                          <Typography fontWeight={700}>{o.nome}</Typography>
                          <Typography fontSize={13} color="text.secondary">{brl(o.preco)} {o.ciclo === 'mensal' ? 'por mês' : 'por ano'}</Typography>
                        </Box>
                        <Box textAlign="right">
                          <Typography fontSize={12} color="text.secondary">seu crédito</Typography>
                          <Typography fontWeight={800} color="primary.main">{brl(o.ganho)}</Typography>
                        </Box>
                      </Stack>
                    );
                  })}
                </Stack>
              </Grid>
              <Grid size={{ xs: 12, md: 5 }}>
                <Box sx={{ p: 3, borderRadius: 2, height: '100%', border: `1px dashed ${MARCA.latao}`, bgcolor: 'var(--nv-primaria-claro)' }}>
                  <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 2.2, color: MARCA.couro }}>CADA ASSINATURA DESTE PLANO RENDE</Typography>
                  <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 40, my: 1 }}>{brl(of.ganho)}</Typography>
                  {[
                    ['A barbearia indicada paga', `${brl(of.preco)} ${of.ciclo === 'mensal' ? 'por mês' : 'por ano'}`],
                    ['Seu crédito', `${of.pct}% ${of.ciclo === 'mensal' ? 'da primeira mensalidade' : 'do plano anual'}`],
                    ['Quando libera', `${d.regras.carencia_dias} dias depois do primeiro pagamento`],
                  ].map(([a, b]) => (
                    <Stack key={a} direction="row" justifyContent="space-between" spacing={2} sx={{ py: 1, borderTop: `1px solid ${MARCA.borda}` }}>
                      <Typography fontSize={14} color="text.secondary">{a}</Typography>
                      <Typography fontSize={14} fontWeight={700} textAlign="right">{b}</Typography>
                    </Stack>
                  ))}
                </Box>
              </Grid>
            </Grid>
          </Etapa>

          <Etapa n={2} titulo={`Compartilhe o link do ${nomePlano}`} sub="Quem entrar pelo seu link e assinar conta como indicação sua.">
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} mb={3}>
              <TextField fullWidth size="small" value={link} slotProps={{ input: { readOnly: true, startAdornment: <LinkIcon sx={{ mr: 1, color: 'text.secondary' }} /> } }} />
              <Button variant="outlined" startIcon={<ContentCopy />} onClick={() => copiar(link, 'Link copiado')} sx={{ whiteSpace: 'nowrap', px: 3, flexShrink: 0 }}>Copiar link</Button>
              <Button variant="contained" startIcon={<WhatsApp />} sx={{ whiteSpace: 'nowrap', px: 3, flexShrink: 0 }}
                href={`https://wa.me/?text=${encodeURIComponent(msgs[0].texto)}`} target="_blank" rel="noopener">Enviar pelo WhatsApp</Button>
            </Stack>
            <Typography fontWeight={700} mb={1.5}>Textos prontos <Typography component="span" color="text.secondary" fontSize={14} fontWeight={400}>com o seu link já incluído</Typography></Typography>
            <Grid container spacing={2}>
              {msgs.map((m) => (
                <Grid key={m.canal} size={{ xs: 12, md: 4 }}>
                  <Box sx={{ p: 2, height: '100%', borderRadius: 2, bgcolor: '#FAF5EE', border: `1px solid ${MARCA.borda}`, display: 'flex', flexDirection: 'column' }}>
                    <Stack direction="row" alignItems="center" spacing={1} mb={1.5}>
                      <Box sx={{ color: MARCA.couro, display: 'flex' }}>{m.icone}</Box>
                      <Typography fontWeight={700} fontSize={14} flex={1}>{m.canal}</Typography>
                    </Stack>
                    <Typography fontSize={14} sx={{ whiteSpace: 'pre-line', wordBreak: 'break-word', flex: 1, mb: 1.5 }}>{m.texto}</Typography>
                    <Button size="small" variant="outlined" startIcon={<ContentCopy />} onClick={() => copiar(m.texto, 'Texto copiado')}>Copiar texto</Button>
                  </Box>
                </Grid>
              ))}
            </Grid>
          </Etapa>

          <Etapa n={3} titulo="Acompanhe e use o crédito" sub="Você vê cada barbearia indicada e o crédito entra sozinho na sua fatura."
            direita={<Button onClick={() => setAba(1)}>Ver indicados</Button>} />
        </>
      )}

      {aba === 1 && (
        <Card>
          {d.indicados.length === 0 ? <Typography p={3} color="text.secondary">Nenhuma indicação ainda. Compartilhe seu link na aba Indicar.</Typography> : (
            <Box sx={{ overflowX: 'auto' }}>
              <Table>
                <TableHead><TableRow>{['Barbearia', 'Plano', 'Situação', 'Chegou em', 'Primeiro pagamento', 'Crédito libera em', 'Crédito'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {d.indicados.map((i: any) => {
                    const o = d.ofertas.find((x: any) => x.chave === i.oferta);
                    const [rot, bg, cor] = STATUS[i.status] || [i.status, '#eee', '#333'];
                    return (
                      <TableRow key={i.id}>
                        <TableCell><Typography fontWeight={700}>{i.barbearia}</Typography><Typography fontSize={13} color="text.secondary">{[i.responsavel, i.cidade].filter(Boolean).join(' · ')}</Typography></TableCell>
                        <TableCell>{o ? `${o.nome.replace('Navalha ', '')} ${o.ciclo}` : i.oferta}</TableCell>
                        <TableCell><Chip size="small" label={rot} sx={{ bgcolor: bg, color: cor }} /></TableCell>
                        <TableCell>{dataBR(i.criado_em)}</TableCell>
                        <TableCell>{dataBR(i.pago_em)}</TableCell>
                        <TableCell>{dataBR(i.libera_em)}</TableCell>
                        <TableCell sx={{ fontWeight: 700, color: i.status === 'cancelou' ? 'text.disabled' : undefined }}>{brl(i.credito)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          )}
        </Card>
      )}

      {aba === 2 && (
        <Card>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 3, borderBottom: `1px solid ${MARCA.borda}` }}>
            <Typography variant="h6">Movimentação do crédito</Typography>
            <Typography>Saldo: <b>{brl(d.saldo)}</b></Typography>
          </Stack>
          {d.extrato.length === 0 ? <Typography p={3} color="text.secondary">Ainda não há créditos liberados.</Typography> : (
            <Table>
              <TableHead><TableRow>{['Data', 'Descrição', 'Valor'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {d.extrato.map((x: any) => (
                  <TableRow key={x.id}>
                    <TableCell>{dataBR(x.data)}</TableCell>
                    <TableCell>{x.descricao}</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: x.valor >= 0 ? 'success.main' : 'text.primary' }}>{x.valor >= 0 ? '+ ' : '− '}{brl(Math.abs(x.valor))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {aba === 3 && (
        <Card sx={{ p: 3 }}>
          <Typography variant="h6" mb={2}>Como funciona o programa</Typography>
          <Stack spacing={1.5}>
            {[
              'Vale indicar barbearias que ainda não usam o Navalha. Quem já é cliente não conta como indicação.',
              `Assinatura mensal: você ganha ${d.regras.pct_mensal}% da primeira mensalidade do plano indicado.`,
              `Assinatura anual: você ganha ${d.regras.pct_anual}% do valor do plano anual.`,
              `O crédito libera ${d.regras.carencia_dias} dias depois do primeiro pagamento da barbearia indicada, desde que ela continue ativa.`,
              'O crédito liberado é usado sozinho nas suas faturas em aberto do Navalha. O que sobrar fica guardado para as próximas.',
              'O crédito não é convertido em dinheiro nem transferido para outra barbearia.',
              'Se a barbearia indicada cancelar ou não pagar dentro do prazo, o crédito daquela indicação não é liberado.',
            ].map((t) => (
              <Stack key={t} direction="row" spacing={1.5}><CheckCircle sx={{ color: MARCA.couro, fontSize: 20, mt: 0.2 }} /><Typography>{t}</Typography></Stack>
            ))}
          </Stack>
        </Card>
      )}
    </Box>
  );
}
