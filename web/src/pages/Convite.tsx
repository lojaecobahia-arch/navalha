import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CheckCircle from '@mui/icons-material/CheckCircle';
import { api, erroMsg } from '../api';
import { FAIXA_POSTE, MARCA } from '../theme';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Página pública aberta pelo link do Indique e ganhe. */
export default function Convite() {
  const { codigo } = useParams();
  const [q] = useSearchParams();
  const [d, setD] = useState<any>(null);
  const [erro, setErro] = useState('');
  const [oferta, setOferta] = useState(q.get('oferta') || 'start-mensal');
  const [f, setF] = useState({ barbearia: '', responsavel: '', telefone: '', cidade: '' });
  const [enviado, setEnviado] = useState(false);
  useEffect(() => { api.get(`/indicacoes/convite/${codigo}`).then((r) => setD(r.data)).catch((e) => setErro(erroMsg(e))); }, [codigo]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setErro('');
    try { await api.post(`/indicacoes/convite/${codigo}`, { ...f, oferta }); setEnviado(true); } catch (x) { setErro(erroMsg(x)); }
  };
  const ciclo = oferta.endsWith('anual') ? 'anual' : 'mensal';

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: MARCA.creme }}>
      <Box sx={{ height: 6, background: FAIXA_POSTE }} />
      <Box sx={{ maxWidth: 980, mx: 'auto', px: 3, py: 5 }}>
        <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 30 }}>Navalha</Typography>
        <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 3, color: MARCA.couro, mb: 4 }}>GESTÃO DE BARBEARIA</Typography>
        {!d && erro && <Alert severity="error">{erro}</Alert>}
        {d && (
          <>
            <Typography variant="h3" sx={{ fontSize: { xs: 32, md: 44 }, mb: 1 }}>{d.quem_indicou} indicou o Navalha para você</Typography>
            <Typography color="text.secondary" fontSize={18} mb={4}>Agenda, clube de assinatura, comandas, caixa e comissões da sua barbearia num sistema só.</Typography>
            {enviado ? (
              <Card sx={{ p: 4, textAlign: 'center' }}>
                <CheckCircle sx={{ fontSize: 56, color: 'success.main' }} />
                <Typography variant="h5" mt={1}>Recebemos seus dados!</Typography>
                <Typography color="text.secondary">Nossa equipe vai chamar você no WhatsApp para apresentar o Navalha.</Typography>
              </Card>
            ) : (
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} alignItems="flex-start">
                <Box flex={1} width="100%">
                  <ToggleButtonGroup exclusive fullWidth size="small" value={ciclo} sx={{ mb: 1.5 }}
                    onChange={(_, v) => v && setOferta(oferta.replace(/-(mensal|anual)$/, `-${v}`))}>
                    <ToggleButton value="mensal" sx={{ fontWeight: 700 }}>Mensal</ToggleButton>
                    <ToggleButton value="anual" sx={{ fontWeight: 700 }}>Anual</ToggleButton>
                  </ToggleButtonGroup>
                  <Stack spacing={1.2}>
                    {d.planos.map((p: any) => {
                      const ch = `${p.chave}-${ciclo}`, sel = ch === oferta;
                      return (
                        <Box key={ch} onClick={() => setOferta(ch)} sx={{ p: 2.2, borderRadius: 2, cursor: 'pointer', bgcolor: 'background.paper', border: `1.5px solid ${sel ? MARCA.couro : MARCA.borda}` }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                            <Typography variant="h6">{p.nome}</Typography>
                            <Typography fontWeight={800}>{brl(ciclo === 'mensal' ? p.mensal : p.anual)}<Typography component="span" color="text.secondary" fontSize={13}>{ciclo === 'mensal' ? '/mês' : '/ano'}</Typography></Typography>
                          </Stack>
                          <Typography color="text.secondary" fontSize={14}>{p.texto}</Typography>
                        </Box>
                      );
                    })}
                  </Stack>
                </Box>
                <Card component="form" onSubmit={enviar} sx={{ p: 3, width: { xs: '100%', md: 360 } }}>
                  <Typography variant="h6" mb={2}>Quero conhecer</Typography>
                  <Stack spacing={1.5}>
                    {erro && <Alert severity="error">{erro}</Alert>}
                    <TextField size="small" label="Nome da barbearia" required value={f.barbearia} onChange={(e) => setF({ ...f, barbearia: e.target.value })} />
                    <TextField size="small" label="Seu nome" value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} />
                    <TextField size="small" label="WhatsApp com DDD" required value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} />
                    <TextField size="small" label="Cidade" value={f.cidade} onChange={(e) => setF({ ...f, cidade: e.target.value })} />
                    <Button type="submit" variant="contained" size="large">Quero ser chamado</Button>
                  </Stack>
                </Card>
              </Stack>
            )}
          </>
        )}
      </Box>
    </Box>
  );
}
