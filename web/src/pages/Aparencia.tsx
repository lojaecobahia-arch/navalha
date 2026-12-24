import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, Grid, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import Check from '@mui/icons-material/Check';
import ContentCut from '@mui/icons-material/ContentCut';
import { alertaErro, api, toast } from '../api';
import { CHAVE_APARENCIA, CORES_BOTAO, TEMAS, coresDe, faixaPoste, lerAparencia, type Aparencia as Ap, type ChaveTema } from '../theme';

const SERIF = 'Fraunces, Georgia, serif';

/** Miniatura do sistema com as cores de uma aparência. */
function Previa({ ap, grande }: { ap: Ap; grande?: boolean }) {
  const c = coresDe(ap);
  const h = grande ? 300 : 130;
  return (
    <Box sx={{ display: 'flex', height: h, borderRadius: 1.5, overflow: 'hidden', border: `1px solid ${c.borda}`, bgcolor: c.creme, fontSize: grande ? 13 : 9 }}>
      <Box sx={{ width: grande ? 150 : 52, bgcolor: c.cafe, p: grande ? 1.5 : 0.8, display: 'flex', flexDirection: 'column', gap: grande ? 1 : 0.5 }}>
        <Stack direction="row" spacing={0.8} alignItems="center" mb={grande ? 1 : 0.3}>
          <Box sx={{ width: grande ? 9 : 5, height: grande ? 24 : 14, borderRadius: 1, background: faixaPoste(c.poste), border: `1px solid ${c.latao}` }} />
          {grande && <Typography sx={{ fontFamily: SERIF, fontWeight: 700, color: '#F7EEDF', fontSize: 16 }}>Navalha</Typography>}
        </Stack>
        {grande && <Typography sx={{ fontSize: 9, fontWeight: 800, letterSpacing: 2, color: c.latao }}>OPERAÇÃO</Typography>}
        {['Agenda', 'Caixa', 'Financeiro', 'Gestão'].map((t, i) => (
          <Box key={t} sx={{ height: grande ? 'auto' : 6, px: grande ? 1 : 0, py: grande ? 0.5 : 0, borderRadius: 0.8, color: i === 0 ? c.latao : '#D8CCBC',
            bgcolor: i === 0 ? `${c.latao}30` : grande ? 'transparent' : 'rgba(255,255,255,.12)', boxShadow: i === 0 ? `inset 2px 0 0 ${c.latao}` : 'none', fontWeight: 600 }}>{grande && t}</Box>
        ))}
      </Box>
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ height: grande ? 5 : 3, background: faixaPoste(c.poste, c.creme) }} />
        <Box sx={{ p: grande ? 2 : 1, flex: 1 }}>
          <Typography sx={{ fontFamily: SERIF, fontWeight: 700, color: c.texto, fontSize: grande ? 22 : 11, mb: grande ? 1.5 : 0.6 }}>Agenda do dia</Typography>
          <Box sx={{ bgcolor: c.papel, border: `1px solid ${c.borda}`, borderRadius: 1, p: grande ? 1.5 : 0.7 }}>
            {grande && <Typography sx={{ color: c.texto2, mb: 1 }}>26 agendamentos · 9 com plano</Typography>}
            <Stack direction="row" spacing={grande ? 1 : 0.5} flexWrap="wrap" useFlexGap>
              <Box sx={{ px: grande ? 2 : 0.8, py: grande ? 0.8 : 0.3, borderRadius: 0.8, bgcolor: c.couro, color: c.textoBotao, fontWeight: 700 }}>{grande ? 'Novo agendamento' : 'Novo'}</Box>
              <Box sx={{ px: grande ? 2 : 0.8, py: grande ? 0.8 : 0.3, borderRadius: 0.8, border: `1px solid ${c.couro}`, color: c.couro, fontWeight: 700 }}>{grande ? 'Exportar' : 'CSV'}</Box>
              {grande && <Box sx={{ px: 1.2, py: 0.8, borderRadius: 0.8, bgcolor: c.primariaClaro, color: c.primariaEscura, fontWeight: 700 }}>Selecionado</Box>}
            </Stack>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

export default function Aparencia() {
  const [ap, setAp] = useState<Ap | null>(null);
  const [hexTxt, setHexTxt] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { api.get('/empresa/aparencia').then((r) => { setAp(r.data); setHexTxt(r.data.botao || ''); }).catch(alertaErro); }, []);
  if (!ap) return <LinearProgress />;
  const c = coresDe(ap);
  const atual = lerAparencia();
  const mudou = atual.tema !== ap.tema || atual.botao !== ap.botao;

  const salvar = async (v: Ap) => {
    setSalvando(true);
    try {
      const r = await api.put('/empresa/aparencia', v);
      localStorage.setItem(CHAVE_APARENCIA, JSON.stringify(r.data));
      toast('Aparência aplicada');
      setTimeout(() => window.location.reload(), 500);
    } catch (e) { alertaErro(e); setSalvando(false); }
  };
  const escolherCor = (cor: string | null) => { setAp({ ...ap, botao: cor }); setHexTxt(cor || ''); };

  return (
    <Box>
      <Typography variant="h4">Aparência</Typography>
      <Typography color="text.secondary" mb={3}>Escolha o tema do sistema e a cor dos botões. Vale para todos os usuários da barbearia.</Typography>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6">Tema</Typography>
            <Typography color="text.secondary" fontSize={14} mb={2}>Muda o menu lateral, o fundo, os destaques e a faixa do poste no topo.</Typography>
            <Grid container spacing={2}>
              {(Object.keys(TEMAS) as ChaveTema[]).map((k) => {
                const sel = ap.tema === k;
                return (
                  <Grid key={k} size={{ xs: 12, sm: 6 }}>
                    <Box onClick={() => setAp({ ...ap, tema: k })} sx={{ cursor: 'pointer', p: 1.2, borderRadius: 2, border: '2px solid', borderColor: sel ? 'primary.main' : 'transparent', bgcolor: sel ? 'var(--nv-primaria-claro)' : 'transparent', '&:hover': { borderColor: sel ? 'primary.main' : 'divider' } }}>
                      <Previa ap={{ tema: k, botao: null }} />
                      <Stack direction="row" alignItems="center" spacing={1} mt={1}>
                        <Typography fontWeight={800} flex={1}>{TEMAS[k].nome}</Typography>
                        {atual.tema === k && <Chip size="small" label="Em uso" />}
                        {sel && <Check color="primary" />}
                      </Stack>
                      <Typography fontSize={13} color="text.secondary">{TEMAS[k].descricao}</Typography>
                    </Box>
                  </Grid>
                );
              })}
            </Grid>
          </Card>

          <Card sx={{ p: 3 }}>
            <Typography variant="h6">Cor dos botões</Typography>
            <Typography color="text.secondary" fontSize={14} mb={2}>Botões, abas, seleções e links do sistema. Use a cor do tema ou escolha outra.</Typography>
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} mb={2.5}>
              <Box onClick={() => escolherCor(null)} sx={{ cursor: 'pointer', px: 1.5, height: 44, borderRadius: 1.5, display: 'flex', alignItems: 'center', gap: 1, border: '2px solid', borderColor: ap.botao === null ? 'primary.main' : 'divider', fontWeight: 700, fontSize: 14 }}>
                <Box sx={{ width: 22, height: 22, borderRadius: '50%', bgcolor: TEMAS[ap.tema].couro }} />Cor do tema
              </Box>
              {CORES_BOTAO.map((cor) => (
                <Box key={cor} title={cor} onClick={() => escolherCor(cor)} sx={{ cursor: 'pointer', width: 44, height: 44, borderRadius: '50%', bgcolor: cor, display: 'grid', placeItems: 'center',
                  boxShadow: ap.botao === cor ? `0 0 0 3px #fff, 0 0 0 5px ${cor}` : 'none', color: '#fff' }}>{ap.botao === cor && <Check fontSize="small" />}</Box>
              ))}
            </Stack>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box component="input" type="color" value={ap.botao || TEMAS[ap.tema].couro} onChange={(e: any) => escolherCor(e.target.value.toUpperCase())}
                sx={{ width: 52, height: 44, p: 0.3, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, bgcolor: 'background.paper', cursor: 'pointer' }} />
              <TextField size="small" label="Outra cor (#RRGGBB)" value={hexTxt} sx={{ width: 200 }}
                onChange={(e) => { const v = e.target.value.trim(); setHexTxt(v); if (/^#[0-9a-f]{6}$/i.test(v)) setAp({ ...ap, botao: v.toUpperCase() }); }} />
            </Stack>
            {ap.botao && c.textoBotao !== '#FFFFFF' && (
              <Alert severity="info" sx={{ mt: 2 }}>Essa cor é clara: o texto dos botões fica escuro para continuar legível.</Alert>
            )}
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ p: 3, position: { lg: 'sticky' }, top: { lg: 100 } }}>
            <Stack direction="row" alignItems="center" spacing={1} mb={2}>
              <ContentCut fontSize="small" color="primary" />
              <Typography variant="h6">Prévia</Typography>
            </Stack>
            <Previa ap={ap} grande />
            <Typography fontSize={14} color="text.secondary" mt={2}>
              {TEMAS[ap.tema].nome} · botões {ap.botao ? ap.botao : 'na cor do tema'}
            </Typography>
            <Stack direction="row" spacing={1.5} mt={2.5}>
              <Button variant="contained" size="large" disabled={!mudou || salvando} onClick={() => salvar(ap)} sx={{ flex: 1 }}>Salvar e aplicar</Button>
              <Button variant="outlined" size="large" disabled={salvando || (atual.tema === 'classico' && !atual.botao)} onClick={() => salvar({ tema: 'classico', botao: null })}>Voltar ao padrão</Button>
            </Stack>
            <Typography fontSize={13} color="text.secondary" mt={1.5}>Ao aplicar, a página recarrega com as novas cores.</Typography>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
