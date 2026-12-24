import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Divider, Grid, IconButton, InputBase, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, Typography,
} from '@mui/material';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import Autorenew from '@mui/icons-material/Autorenew';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import RadioButtonUnchecked from '@mui/icons-material/RadioButtonUnchecked';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import NorthEast from '@mui/icons-material/NorthEast';
import LockOutlined from '@mui/icons-material/LockOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import { api, alertaErro, brl, confirmar, toast } from '../api';
import { dataHoraBR } from '../components/Fin';
import { lerDinheiro } from '../financeiro';

const AZUL = 'var(--nv-primaria)';
const STATUS: Record<string, [string, string, string]> = {
  pago: ['Pago', '#E7F8EF', '#12804A'], estornado: ['Estornado', '#FFF6DF', '#A86B00'], em_analise: ['Em análise', '#F8F5F1', AZUL],
};
const cartao = { borderRadius: 4, p: 3.5, boxShadow: '0 2px 10px rgba(16,24,40,.05)' };

export default function Saque() {
  const loc = useLocation();
  const nav = useNavigate();
  const aba = loc.pathname.endsWith('/antecipacao') ? 1 : 0;
  const [ant, setAnt] = useState<any>(null);
  const carregarAnt = useCallback(() => { api.get('/navalha-pay/antecipacao').then((r) => setAnt(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregarAnt(); }, [carregarAnt]);

  return (
    <Box>
      <Tabs value={aba} onChange={(_, v) => nav(v ? '/assinaturas/saque/antecipacao' : '/assinaturas/saque')} sx={{ mb: 3, borderBottom: '1px solid #F0ECE7' }}>
        <Tab label="Saque" sx={{ textTransform: 'none', fontSize: 15 }} />
        <Tab sx={{ textTransform: 'none', fontSize: 15 }} label={
          <Stack direction="row" spacing={1} alignItems="center"><span>Antecipação</span>
            {ant?.status === 'em_analise' && <Typography sx={{ color: AZUL, fontSize: 11, fontWeight: 600 }}>Em análise</Typography>}</Stack>} />
      </Tabs>
      {aba === 0 ? <AbaSaque ant={ant} verAntecipacao={() => nav('/assinaturas/saque/antecipacao')} /> : <AbaAntecipacao ant={ant} recarregar={carregarAnt} />}
    </Box>
  );
}

function Validacao({ ok, texto }: { ok: boolean | null; texto: string }) {
  const icone = ok === null ? <RadioButtonUnchecked sx={{ fontSize: 18, color: '#D3CCC5' }} />
    : ok ? <CheckCircleOutline sx={{ fontSize: 18, color: '#12A150' }} /> : <CancelOutlined sx={{ fontSize: 18, color: '#E5484D' }} />;
  return <Stack direction="row" spacing={1.2} alignItems="center">{icone}<Typography sx={{ color: ok === null ? '#A0A7B4' : 'text.primary', fontSize: 15 }}>{texto}</Typography></Stack>;
}

function AbaSaque({ ant, verAntecipacao }: { ant: any; verAntecipacao: () => void }) {
  const [d, setD] = useState<any>(null);
  const [txt, setTxt] = useState('');
  const [enviando, setEnviando] = useState(false);
  const carregar = useCallback(() => { api.get('/navalha-pay/saque').then((r) => setD(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  if (!d) return null;

  const valor = lerDinheiro(txt);
  const recebe = Math.max(0, valor - d.taxa);
  const vInformado = valor > 0 ? true : null;
  const vSaldo = valor > 0 ? valor <= d.saldos.disponivel && valor > d.taxa : null;
  const pode = !!vInformado && !!vSaldo && d.horario && !!d.chave;
  const motivo = !valor ? 'Informe um valor.' : !vSaldo ? (valor <= d.taxa ? 'O valor precisa ser maior que a taxa PIX.' : 'Valor acima do saldo disponível.')
    : !d.horario ? 'Fora do horário de saque.' : '';

  const solicitar = async () => {
    if (!(await confirmar(`Solicitar saque de ${brl(valor)}?`, `Você recebe ${brl(recebe)} na chave PIX ${d.chave}.`))) return;
    setEnviando(true);
    try { await api.post('/navalha-pay/saque', { valor }); toast('Saque solicitado'); setTxt(''); carregar(); } catch (e) { alertaErro(e); } finally { setEnviando(false); }
  };

  return (
    <Stack spacing={2.5}>
      {ant?.status === 'em_analise' && (
        <Card sx={{ ...cartao, p: 2.5, bgcolor: '#FBF9F6', boxShadow: 'none' }}>
          <Stack direction="row" spacing={2} alignItems="center">
            <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: AZUL, color: '#fff', display: 'grid', placeItems: 'center' }}><BoltOutlined /></Box>
            <Box flex={1}>
              <Typography fontWeight={600} fontSize={16}>Sua solicitação de antecipação está em análise</Typography>
              <Typography color="text.secondary" fontSize={14}>Você será avisado assim que houver uma decisão.</Typography>
            </Box>
            <Button variant="outlined" onClick={verAntecipacao} sx={{ textTransform: 'none', bgcolor: '#fff' }}>Ver detalhes</Button>
          </Stack>
        </Card>
      )}

      <Box sx={{ borderRadius: 4, px: 4, py: 3.5, color: '#fff', background: 'linear-gradient(100deg, #33291E 0%, #3B2F23 70%, #514131 100%)' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ color: '#E4D7CA' }}>
              <PaymentsOutlined fontSize="small" />
              <Typography fontSize={14} fontWeight={600}>DISPONÍVEL PARA SAQUE</Typography>
              <IconButton size="small" onClick={carregar} sx={{ color: '#E4D7CA', border: '1px solid #5A4B3B', width: 26, height: 26 }} aria-label="Atualizar saldo"><Autorenew sx={{ fontSize: 15 }} /></IconButton>
            </Stack>
            <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 42, lineHeight: 1.3 }}>{brl(d.saldos.disponivel)}</Typography>
          </Box>
          <Box textAlign={{ md: 'right' }}>
            <Typography sx={{ color: '#A79078', fontSize: 13, fontWeight: 600 }}>CHAVE PIX DE DESTINO</Typography>
            <Stack direction="row" spacing={1} alignItems="center" justifyContent={{ md: 'flex-end' }} my={0.8}>
              <ApartmentOutlined sx={{ fontSize: 18, color: '#A79078' }} /><Typography fontWeight={700}>{d.chave || 'Nenhuma chave vinculada'}</Typography>
            </Stack>
            {d.chave && <Chip size="small" icon={<CheckCircleOutline sx={{ fontSize: 14, color: '#4ADE80 !important' }} />} label="CNPJ verificado"
              sx={{ bgcolor: '#173A2C', color: '#4ADE80', fontSize: 12 }} />}
          </Box>
        </Stack>
      </Box>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 8.4 }}>
          <Card sx={cartao}>
            <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 600, fontSize: 19 }}>Quanto você quer transferir?</Typography>
            <Typography color="text.secondary" fontSize={14} mb={2.5}>Informe o valor desejado para realizar o saque na sua chave PIX vinculada.</Typography>
            <Stack direction="row" alignItems="center" sx={{ border: '1px solid #DCD7D1', borderRadius: 2, px: 2, py: 1.3 }}>
              <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 26, color: '#A0A7B4', mr: 1 }}>R$</Typography>
              <InputBase value={valor ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''} placeholder="0,00" inputMode="numeric"
                onChange={(e) => setTxt(e.target.value)} sx={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 30, fontWeight: 600, flex: 1 }} inputProps={{ 'aria-label': 'Valor do saque' }} />
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center" mt={3} mb={1.5}><FormatListBulleted sx={{ fontSize: 18, color: AZUL }} /><Typography fontWeight={600}>Validações</Typography></Stack>
            <Stack spacing={1.2}>
              <Validacao ok={vInformado} texto="Valor informado" />
              <Validacao ok={vSaldo} texto="Dentro do saldo disponível" />
              <Validacao ok={!!d.chave} texto="Chave PIX vinculada · CNPJ verificado" />
              <Validacao ok={d.horario} texto="Horário de saque · dias úteis, 8h às 16h30" />
            </Stack>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3.6 }}>
          <Card sx={{ ...cartao, p: 3 }}>
            <Typography fontWeight={600} fontSize={16} mb={1.5}>Resumo do saque</Typography>
            <Stack direction="row" justifyContent="space-between" mb={1}><Typography color="text.secondary" fontSize={14}>Valor solicitado</Typography><Typography fontSize={14}>{brl(valor)}</Typography></Stack>
            <Stack direction="row" justifyContent="space-between"><Typography color="text.secondary" fontSize={14}>Taxa PIX</Typography><Typography fontSize={14} color="#E5484D">– {brl(d.taxa)}</Typography></Stack>
            <Divider sx={{ my: 2 }} />
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2.5}>
              <Typography fontWeight={600}>Você recebe</Typography>
              <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 26, color: '#12804A' }}>{brl(recebe)}</Typography>
            </Stack>
            <Button fullWidth size="large" variant="contained" disabled={!pode || enviando} onClick={solicitar} startIcon={<NorthEast />}
              sx={{ py: 1.5, borderRadius: 2, textTransform: 'none', fontSize: 16, bgcolor: AZUL }}>Solicitar saque</Button>
            {!pode && <Stack direction="row" spacing={0.6} alignItems="center" mt={1.2}><LockOutlined sx={{ fontSize: 15, color: '#A0A7B4' }} /><Typography fontSize={13} color="#A0A7B4">{motivo}</Typography></Stack>}
          </Card>
        </Grid>
      </Grid>

      <Card sx={{ borderRadius: 4, boxShadow: '0 2px 10px rgba(16,24,40,.05)' }}>
        <Typography sx={{ px: 3, py: 2.5, fontWeight: 600, fontSize: 17 }}>Últimas solicitações</Typography>
        <Box sx={{ overflowX: 'auto' }}>
          <Table sx={{ '& th': { color: '#8A7A69', fontSize: 12, fontWeight: 600, bgcolor: '#FBFAF9' } }}>
            <TableHead>
              <TableRow><TableCell>DATA DA SOLICITAÇÃO</TableCell><TableCell>CHAVE PIX</TableCell><TableCell>STATUS</TableCell><TableCell align="right">VALOR SOLICITADO</TableCell><TableCell align="right">VALOR LÍQUIDO</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {d.historico.map((s: any) => {
                const [t, bg, cor] = STATUS[s.status] || [s.status, '#eee', '#333'];
                return (
                  <TableRow key={s.id}>
                    <TableCell sx={{ color: 'text.secondary' }}>{dataHoraBR(s.criado_em)}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{s.chave_pix}</TableCell>
                    <TableCell><Chip size="small" label={t} sx={{ bgcolor: bg, color: cor, fontWeight: 600, border: `1px solid ${cor}33` }} /></TableCell>
                    <TableCell align="right">{brl(s.valor)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{brl(s.valor - s.taxa)}</TableCell>
                  </TableRow>
                );
              })}
              {!d.historico.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>Nenhuma solicitação ainda.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
      </Card>
    </Stack>
  );
}

function Info({ rotulo, valor, sub, cor }: { rotulo: string; valor: string; sub: string; cor?: string }) {
  return (
    <Grid size={{ xs: 12, md: 4 }}>
      <Typography color="text.secondary" fontSize={13}>{rotulo}</Typography>
      <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 22, color: cor }}>{valor}</Typography>
      <Typography color="text.secondary" fontSize={12}>{sub}</Typography>
    </Grid>
  );
}

function ComoFunciona() {
  const itens: [string, string][] = [
    ['D+31 vira D+2', 'O valor vendido no crédito à vista, liberado em 31 dias, passa a cair na conta em 2 dias.'],
    ['Crédito à vista', 'Vale para as vendas no crédito à vista. Parcelado, PIX e débito seguem como hoje.'],
    ['Aviso prévio de 30 dias', 'Taxa e prazo só mudam depois de você ser avisado com 30 dias de antecedência.'],
  ];
  return (
    <Card sx={cartao}>
      <Typography fontWeight={600} fontSize={17} mb={2}>Como funciona</Typography>
      <Grid container spacing={3}>
        {itens.map(([t, d]) => (
          <Grid key={t} size={{ xs: 12, md: 4 }}>
            <Typography fontWeight={600} mb={0.5}>{t}</Typography>
            <Typography color="text.secondary" fontSize={14}>{d}</Typography>
          </Grid>
        ))}
      </Grid>
    </Card>
  );
}

function AbaAntecipacao({ ant, recarregar }: { ant: any; recarregar: () => void }) {
  if (!ant) return null;
  const solicitar = async () => {
    if (!(await confirmar('Solicitar antecipação?', `O crédito à vista passa a cair em D+2, com custo adicional de ${ant.taxa.toLocaleString('pt-BR')}%. A solicitação passa por análise.`))) return;
    try { await api.post('/navalha-pay/antecipacao'); toast('Antecipação solicitada'); recarregar(); } catch (e) { alertaErro(e); }
  };
  const condicoes = (
    <Grid container spacing={2} sx={{ borderTop: '1px solid #F0ECE7', mt: 3, pt: 3 }}>
      <Info rotulo="Prazo de recebimento" valor="D+31" sub="Crédito à vista" />
      <Info rotulo="Custo adicional" valor={`${ant.taxa.toLocaleString('pt-BR')}%`} sub="Sobre o valor transacionado no crédito à vista" />
      <Info rotulo="Saldo em processamento" valor={brl(ant.saldos.processamento)} sub="Liberado em 31 dias (D+31)" cor={AZUL} />
    </Grid>
  );

  if (ant.status === 'nao_solicitada') {
    return (
      <Stack spacing={2.5}>
        <Card sx={cartao}>
          <Stack direction="row" spacing={2} alignItems="flex-start">
            <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: '#F8F6F3', color: AZUL, display: 'grid', placeItems: 'center' }}><BoltOutlined /></Box>
            <Box flex={1}>
              <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 600, fontSize: 21 }}>Antecipe seus recebimentos</Typography>
              <Typography color="text.secondary" fontSize={14}>Receba o crédito à vista em 2 dias em vez de 31.</Typography>
            </Box>
            <Button variant="contained" onClick={solicitar} sx={{ textTransform: 'none', bgcolor: AZUL }}>Solicitar antecipação</Button>
          </Stack>
          {condicoes}
        </Card>
        <ComoFunciona />
      </Stack>
    );
  }

  const etapas: [string, string][] = [['Condições aceitas', 'Concluído'], ['Envio de dados', 'Concluído'], ['Análise', 'Em andamento'], ['Decisão', 'Pendente']];
  return (
    <Stack spacing={2.5}>
      <Card sx={cartao}>
        <Stack direction="row" spacing={2} alignItems="flex-start">
          <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: '#F8F6F3', color: AZUL, display: 'grid', placeItems: 'center' }}><DescriptionOutlined /></Box>
          <Box flex={1}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 600, fontSize: 21 }}>Solicitação em análise</Typography>
              <Chip size="small" label="Em análise" sx={{ bgcolor: '#F8F5F1', color: AZUL, fontWeight: 600 }} />
            </Stack>
            <Typography color="text.secondary" fontSize={14}>Recebemos seus dados. A análise costuma levar até 5 dias úteis.</Typography>
          </Box>
        </Stack>
        {condicoes}
      </Card>
      <Card sx={cartao}>
        <Typography fontWeight={600} fontSize={17} mb={2.5}>Acompanhamento</Typography>
        <Grid container spacing={2}>
          {etapas.map(([t, s], i) => {
            const cor = s === 'Concluído' ? '#12A150' : s === 'Em andamento' ? AZUL : '#DCD7D1';
            return (
              <Grid key={t} size={{ xs: 6, md: 3 }}>
                <Box sx={{ height: 4, borderRadius: 2, bgcolor: cor, mb: 1.2 }} />
                <Typography fontWeight={600} fontSize={14} color={i < 2 ? '#12804A' : undefined}>{i < 2 ? '✓ ' : ''}{t}</Typography>
                <Typography color="text.secondary" fontSize={13}>{s}</Typography>
              </Grid>
            );
          })}
        </Grid>
        <Divider sx={{ my: 3 }} />
        <Typography fontWeight={600} mb={1.5}>Registro do processo</Typography>
        {(ant.registro || []).map((r: any, i: number) => (
          <Box key={i} sx={{ borderLeft: `3px solid ${AZUL}`, pl: 2, mb: 1.5 }}>
            <Typography fontSize={14}>{r.texto}</Typography>
            <Typography color="text.secondary" fontSize={12}>{dataHoraBR(r.em)}</Typography>
          </Box>
        ))}
      </Card>
      <ComoFunciona />
    </Stack>
  );
}
