import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Avatar, Box, Button, Card, Chip, Grid, IconButton, InputAdornment, LinearProgress, MenuItem, Paper, Popper, Rating, Stack, Switch, Tab, Table, TableBody,
  TableCell, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import Search from '@mui/icons-material/Search';
import Favorite from '@mui/icons-material/Favorite';
import FavoriteBorder from '@mui/icons-material/FavoriteBorder';
import PlayArrow from '@mui/icons-material/PlayArrow';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import AccessTime from '@mui/icons-material/AccessTime';
import GridViewOutlined from '@mui/icons-material/GridViewOutlined';
import WorkOutline from '@mui/icons-material/WorkOutline';
import Check from '@mui/icons-material/Check';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Groups2Outlined from '@mui/icons-material/Groups2Outlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import EmojiEventsOutlined from '@mui/icons-material/EmojiEventsOutlined';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import PersonOutline from '@mui/icons-material/PersonOutline';
import VideocamOffOutlined from '@mui/icons-material/VideocamOffOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import { api, alertaErro, iniciais, toast } from '../api';
import { useAdmin } from './AcademiaAdmin';

// ───────────── utilidades ─────────────

const duracao = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h}h e ${m}min` : `${m}min`;
};
const relogio = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`;
};
const claro = (cor: string) => ['#F7F4F0'].includes(cor);
const dh = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)} às ${s.slice(11, 16)}`;

function useCarregar<T>(url: string | null, dep: any[] = []) {
  const [d, setD] = useState<T | null>(null);
  const recarregar = () => { if (url) api.get(url).then((r) => setD(r.data)).catch(alertaErro); };
  useEffect(recarregar, [url, ...dep]); // eslint-disable-line react-hooks/exhaustive-deps
  return [d, recarregar, setD] as const;
}

/** Capa gerada (sem imagem): cor da trilha + título em destaque. */
function Capa({ t, altura = 280, mini, onFav }: { t: any; altura?: number; mini?: boolean; onFav?: () => void }) {
  const c = claro(t.cor);
  return (
    <Box sx={{ position: 'relative', height: altura, borderRadius: mini ? 2 : 0, overflow: 'hidden', color: c ? '#5E3B1A' : '#fff',
      background: t.capa_url ? `center / cover no-repeat url(${t.capa_url})` : c ? `linear-gradient(160deg, #fff 0%, ${t.cor} 100%)` : `radial-gradient(circle at 70% 30%, ${t.cor}CC 0%, ${t.cor} 45%, #110E0A 100%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', p: mini ? 1 : 3 }}>
      {!mini && <Chip label={t.categoria} size="small" sx={{ position: 'absolute', top: 14, left: 14, bgcolor: '#fff', color: '#111', fontWeight: 600 }} />}
      {!mini && onFav && (
        <IconButton onClick={(e) => { e.stopPropagation(); onFav(); }} sx={{ position: 'absolute', top: 10, right: 10, bgcolor: '#fff', '&:hover': { bgcolor: '#fff' } }}>
          {t.favorito ? <Favorite sx={{ color: '#E11D48' }} /> : <FavoriteBorder />}
        </IconButton>
      )}
      <Box sx={{ visibility: t.capa_url ? 'hidden' : undefined }}>
        <Typography sx={{ fontSize: 10, letterSpacing: 2, opacity: 0.7, textTransform: 'uppercase', mb: mini ? 0.3 : 1 }}>{mini ? 'Navalha' : `Navalha · ${t.ao_vivo ? 'ao vivo' : 'academia'}`}</Typography>
        <Typography sx={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontWeight: 700, fontSize: mini ? 14 : altura > 200 ? 34 : 26, lineHeight: 1.1 }}>{t.titulo}</Typography>
      </Box>
      {t.bloqueada && <LockOutlined sx={{ position: 'absolute', fontSize: mini ? 22 : 40, opacity: 0.9 }} />}
      {!mini && (
        <Chip icon={<FormatListBulleted sx={{ color: '#fff !important', fontSize: 18 }} />} label={`${t.aulas} ${t.aulas === 1 ? 'aula' : 'aulas'} · ${duracao(t.duracao)}`}
          sx={{ position: 'absolute', bottom: 14, left: 14, bgcolor: 'rgba(0,0,0,.55)', color: '#fff', fontWeight: 700 }} />
      )}
    </Box>
  );
}

function Progresso({ t, to }: { t: any; to: string }) {
  const nav = useNavigate();
  const txt = t.status === 'concluida' ? 'Concluída' : t.status === 'em_andamento' ? `${t.pct}% concluído` : 'Não iniciada';
  const acao = t.status === 'concluida' ? 'Rever' : t.status === 'em_andamento' ? 'Continuar' : 'Começar';
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography fontSize={14} fontWeight={t.status !== 'nao_iniciada' ? 600 : 400} color={t.status === 'nao_iniciada' ? 'text.secondary' : '#16803C'}>{txt}</Typography>
        <Button size="small" onClick={() => nav(to)} sx={{ textTransform: 'none', fontWeight: 600 }}>{acao}</Button>
      </Stack>
      <LinearProgress variant="determinate" value={t.pct} sx={{ height: 5, borderRadius: 3, bgcolor: '#F4F1EE' }} />
    </Box>
  );
}

function CardTrilha({ t, onFav, largura = 245 }: { t: any; onFav: () => void; largura?: number }) {
  const nav = useNavigate();
  return (
    <Card sx={{ width: largura, flexShrink: 0, cursor: 'pointer' }} onClick={() => nav(`/academia/trilha/${t.id}`)}>
      <Capa t={t} altura={largura * 1.3} onFav={onFav} />
      <Box sx={{ p: 2 }} onClick={(e) => e.stopPropagation()}>
        <Typography fontWeight={700} fontSize={19} noWrap>{t.titulo}</Typography>
        <Stack direction="row" spacing={1} alignItems="center" my={1.5}>
          <Avatar sx={{ width: 24, height: 24, fontSize: 12, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main' }}>{t.autor[0]}</Avatar>
          <Typography color="text.secondary" fontSize={14} noWrap>{t.autor}</Typography>
        </Stack>
        <Progresso t={t} to={`/academia/trilha/${t.id}`} />
      </Box>
    </Card>
  );
}

/** Fileira com rolagem e setas. */
function Fileira({ children, acoes }: { children: ReactNode; acoes?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const rolar = (d: number) => ref.current?.scrollBy({ left: d * 520, behavior: 'smooth' });
  return (
    <Box>
      {acoes !== false && (
        <Stack direction="row" spacing={1} mb={2}>
          <IconButton onClick={() => rolar(-1)} sx={{ bgcolor: '#fff', boxShadow: 1 }}><ChevronLeft /></IconButton>
          <IconButton onClick={() => rolar(1)} sx={{ bgcolor: '#fff', boxShadow: 1 }}><ChevronRight /></IconButton>
        </Stack>
      )}
      <Stack ref={ref} direction="row" spacing={2.5} sx={{ overflowX: 'auto', pb: 1.5, scrollbarWidth: 'thin' }}>{children}</Stack>
    </Box>
  );
}

const ABAS: [string, string][] = [['Início', '/academia'], ['Categorias', '/academia/categorias'], ['Ao vivo', '/academia/aovivo'], ['Favoritos', '/academia/favoritos'],
  ['Equipe', '/academia/equipe'], ['Curadoria', '/academia/curadoria']];

/** Cabeçalho da Academia: título, busca e abas. */
function Casca({ children, favoritos }: { children: ReactNode; favoritos?: number }) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<any>(null);
  const [nFav, setNFav] = useState<number | undefined>(favoritos);
  const ancora = useRef<HTMLDivElement>(null);
  useEffect(() => { if (favoritos === undefined) api.get('/academia/favoritos').then((r) => setNFav(r.data.length)).catch(() => {}); else setNFav(favoritos); }, [favoritos, pathname]);
  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return; }
    const t = setTimeout(() => api.get('/academia/busca', { params: { q } }).then((r) => setRes(r.data)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const ativo = ABAS.findIndex(([, p]) => p === pathname);
  const admin = useAdmin();
  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} mb={2}>
        <Box>
          <Typography variant="h4" fontWeight={700}>Academia</Typography>
          <Typography color="text.secondary">Trilhas e conteúdos para você e sua equipe evoluírem.</Typography>
        </Box>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} alignItems="flex-start">
        {admin && <Button variant="outlined" startIcon={<SettingsOutlined />} onClick={() => nav('/academia/gerenciar')} sx={{ height: 56, bgcolor: '#fff', whiteSpace: 'nowrap' }}>Gerenciar cursos</Button>}
        <Box ref={ancora} sx={{ width: { xs: '100%', md: 420 } }}>
          <TextField fullWidth placeholder="Buscar trilhas, aulas e conteúdos" value={q} onChange={(e) => setQ(e.target.value)} sx={{ bgcolor: '#fff' }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search /></InputAdornment> } }} />
          <Popper open={!!res} anchorEl={ancora.current} placement="bottom-start" sx={{ zIndex: 20, width: ancora.current?.offsetWidth }}>
            <Paper sx={{ mt: 1, p: 1, maxHeight: 420, overflowY: 'auto' }}>
              {res && !res.trilhas.length && !res.aulas.length && <Typography p={1.5} color="text.secondary">Nada encontrado para "{q}".</Typography>}
              {res?.trilhas.map((t: any) => (
                <MenuItem key={`t${t.id}`} onClick={() => { setQ(''); nav(`/academia/trilha/${t.id}`); }}>
                  <Box><Typography fontWeight={600}>{t.titulo}</Typography><Typography fontSize={13} color="text.secondary">Trilha · {t.categoria} · {t.aulas} aulas</Typography></Box>
                </MenuItem>
              ))}
              {res?.aulas.map((a: any) => (
                <MenuItem key={`a${a.id}`} onClick={() => { setQ(''); nav(`/academia/aula/${a.id}`); }}>
                  <Box><Typography fontWeight={600}>{a.titulo}</Typography><Typography fontSize={13} color="text.secondary">Aula {a.ordem} · {a.trilha}</Typography></Box>
                </MenuItem>
              ))}
            </Paper>
          </Popper>
        </Box>
        </Stack>
      </Stack>
      <Tabs value={ativo < 0 ? false : ativo} sx={{ mb: 4, borderBottom: '1px solid #F0ECE7' }} variant="scrollable">
        {ABAS.map(([n, p], i) => (
          <Tab key={p} value={i} component={RouterLink} to={p} sx={{ textTransform: 'none', fontWeight: 600, fontSize: 16 }}
            label={<Stack direction="row" spacing={1} alignItems="center">
              {n === 'Ao vivo' && <Box sx={{ width: 8, height: 8, borderRadius: 4, bgcolor: '#22C55E' }} />}
              <span>{n}</span>
              {n === 'Favoritos' && !!nFav && <Chip size="small" label={nFav} sx={{ height: 20, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', fontWeight: 700 }} />}
            </Stack>} />
        ))}
      </Tabs>
      {children}
    </Box>
  );
}

const favoritar = async (id: number, depois: () => void) => {
  try { const r = await api.post(`/academia/trilhas/${id}/favorito`); toast(r.data.favorito ? 'Adicionada aos favoritos' : 'Removida dos favoritos'); depois(); } catch (e) { alertaErro(e); }
};

function CardEquipe({ e }: { e: any }) {
  const nav = useNavigate();
  return (
    <Card sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" justifyContent="space-between"><Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.2, color: 'text.secondary' }}>SUA EQUIPE · {e.dias} DIAS</Typography><Groups2Outlined color="primary" /></Stack>
      <Typography mt={2}><Box component="span" fontSize={34} fontWeight={800} mr={1}>{e.estudando}</Box>de {e.total} profissionais estudando</Typography>
      <LinearProgress variant="determinate" value={e.total ? (e.estudando / e.total) * 100 : 0} sx={{ my: 2, height: 6, borderRadius: 3, bgcolor: '#F4F1EE' }} />
      <Typography color="text.secondary">{e.minutos}min assistidas · {e.aulas} aulas concluídas</Typography>
      <Box flex={1} />
      <Button endIcon={<ChevronRight />} onClick={() => nav('/academia/equipe')} sx={{ alignSelf: 'flex-end', mt: 2, textTransform: 'none', fontWeight: 600 }}>Ver painel da equipe</Button>
    </Card>
  );
}

// ───────────── Início ─────────────

export default function AcademiaInicio() {
  const [d, recarregar] = useCarregar<any>('/academia/inicio');
  const [cat, setCat] = useState('');
  const nav = useNavigate();
  if (!d) return <Casca>{null}</Casca>;
  const c = d.continuar;
  const trilhas = d.trilhas.filter((t: any) => !cat || t.categoria === cat);
  return (
    <Casca favoritos={d.favoritos}>
      <Grid container spacing={3} mb={5}>
        <Grid size={{ xs: 12, lg: 8.5 }}>
          {c ? (
            <Card className="nao-inverter" sx={{ bgcolor: '#241D18', color: '#fff', p: 4, height: '100%' }}>
              <Grid container spacing={3} alignItems="center">
                <Grid size={{ xs: 12, md: 5.5 }}>
                  <Stack direction="row" spacing={1} alignItems="center" mb={1.5}><AccessTime sx={{ fontSize: 18, color: '#DCC29E' }} />
                    <Typography sx={{ fontSize: 14, fontWeight: 700, letterSpacing: 1, color: '#DCC29E' }}>CONTINUAR ASSISTINDO</Typography></Stack>
                  <Typography fontSize={30} fontWeight={800} lineHeight={1.15} textTransform="uppercase">Aula {c.aula.ordem} - {c.aula.titulo}</Typography>
                  <Typography color="#DFD4C8" mt={1.5}>{c.trilha.titulo} · {c.trilha.categoria} · {c.trilha.aulas} aulas</Typography>
                  <LinearProgress variant="determinate" value={c.trilha.pct || 3} sx={{ my: 2, height: 6, borderRadius: 3, bgcolor: '#4A3C2D' }} />
                  <Stack direction="row" justifyContent="space-between"><Typography fontWeight={700}>{c.trilha.pct}% concluído</Typography>
                    <Typography fontWeight={700}>restam {relogio(Math.max(0, c.aula.duracao_seg - c.segundos))}</Typography></Stack>
                  <Stack direction="row" spacing={1.5} mt={3}>
                    <Button variant="contained" size="large" startIcon={<PlayArrow />} onClick={() => nav(`/academia/aula/${c.aula.id}`)}>Continuar aula</Button>
                    <Button variant="outlined" size="large" onClick={() => nav(`/academia/trilha/${c.trilha.id}`)} sx={{ color: '#fff', borderColor: '#5A4B3C' }}>Ver trilha</Button>
                  </Stack>
                </Grid>
                <Grid size={{ xs: 12, md: 6.5 }}>
                  <Box sx={{ position: 'relative', borderRadius: 2, overflow: 'hidden', cursor: 'pointer' }} onClick={() => nav(`/academia/aula/${c.aula.id}`)}>
                    <Capa t={c.trilha} altura={260} />
                    <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                      <Box sx={{ width: 76, height: 76, borderRadius: 38, bgcolor: 'var(--nv-primaria)', display: 'grid', placeItems: 'center' }}><PlayArrow sx={{ fontSize: 44, color: '#fff' }} /></Box>
                    </Box>
                    <Chip label={`${relogio(c.segundos)} / ${relogio(c.aula.duracao_seg)}`} sx={{ position: 'absolute', right: 12, bottom: 16, bgcolor: 'rgba(0,0,0,.7)', color: '#fff', fontWeight: 700 }} />
                    <LinearProgress variant="determinate" value={(c.segundos / c.aula.duracao_seg) * 100} sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 }} />
                  </Box>
                </Grid>
              </Grid>
            </Card>
          ) : (
            <Card className="nao-inverter" sx={{ bgcolor: '#241D18', color: '#fff', p: 4, height: '100%' }}>
              <Typography fontSize={28} fontWeight={800}>Comece pela primeira trilha</Typography>
              <Typography color="#DFD4C8" mt={1} mb={3}>Escolha uma trilha abaixo. O seu progresso aparece aqui.</Typography>
              {d.trilhas[0] && <Button variant="contained" onClick={() => nav(`/academia/trilha/${d.trilhas[0].id}`)}>Ver {d.trilhas[0].titulo}</Button>}
            </Card>
          )}
        </Grid>
        <Grid size={{ xs: 12, lg: 3.5 }}><CardEquipe e={d.equipe} /></Grid>
      </Grid>

      <Typography variant="h5" fontWeight={700} mb={2}>Trilhas</Typography>
      <Stack direction="row" spacing={1.5} mb={2} sx={{ overflowX: 'auto', pb: 1 }}>
        {[['', `Todas · ${d.trilhas.length}`], ...d.categorias.map((c: any) => [c.nome, `${c.nome} · ${c.trilhas}`])].map(([k, n]) => (
          <Chip key={k} label={n} clickable onClick={() => setCat(k)} variant={cat === k ? 'filled' : 'outlined'}
            sx={{ height: 42, px: 1, fontSize: 15, fontWeight: 600, bgcolor: cat === k ? 'var(--nv-primaria-claro)' : '#fff', color: cat === k ? 'primary.main' : 'text.primary', borderColor: cat === k ? 'var(--nv-primaria)' : '#F0ECE7', flexShrink: 0 }} />
        ))}
      </Stack>
      <Fileira>{trilhas.map((t: any) => <CardTrilha key={t.id} t={t} onFav={() => favoritar(t.id, recarregar)} />)}</Fileira>

      <Typography variant="h5" fontWeight={700} mt={5} mb={2}>Categorias</Typography>
      <Fileira>
        {d.categorias.map((c: any) => (
          <Card key={c.nome} sx={{ width: 520, maxWidth: '80vw', flexShrink: 0, cursor: 'pointer' }} onClick={() => nav(`/academia/categorias#${encodeURIComponent(c.nome)}`)}>
            <Box sx={{ p: 3, pb: 0 }}><Capa t={{ ...c.lista[0], titulo: c.nome }} altura={190} mini /></Box>
            <Box sx={{ p: 3 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Stack direction="row" spacing={1} alignItems="center"><WorkOutline color="primary" /><Typography fontWeight={700} fontSize={20}>{c.nome}</Typography></Stack>
                {c.tudo_liberado ? <Chip size="small" icon={<Check />} label="Tudo liberado" sx={{ bgcolor: '#DCFCE7', color: '#166534', fontWeight: 600 }} />
                  : <Chip size="small" icon={<LockOutlined />} label="Parte bloqueada" />}
              </Stack>
              <Typography color="text.secondary" mt={1}>{c.trilhas} {c.trilhas === 1 ? 'trilha' : 'trilhas'} · {c.aulas} aulas · {c.lista.map((t: any) => t.titulo).join(', ')}</Typography>
            </Box>
          </Card>
        ))}
      </Fileira>

      {d.avulsos.length > 0 && (
        <>
          <Typography variant="h5" fontWeight={700} mt={5} mb={2}>Conteúdos avulsos</Typography>
          <Stack direction="row" spacing={2.5}>
            {d.avulsos.map((t: any) => (
              <Box key={t.id} sx={{ width: 310, cursor: 'pointer' }} onClick={() => nav(`/academia/trilha/${t.id}`)}>
                <Box sx={{ position: 'relative', borderRadius: 2, overflow: 'hidden' }}>
                  <Capa t={t} altura={175} mini />
                  <Chip size="small" icon={<PlayArrow />} label="Vídeo" sx={{ position: 'absolute', left: 10, bottom: 10, bgcolor: '#fff', fontWeight: 700 }} />
                </Box>
                <Typography fontWeight={700} mt={1.5}>{t.titulo}</Typography>
              </Box>
            ))}
          </Stack>
        </>
      )}
    </Casca>
  );
}

// ───────────── Catálogo ─────────────

export function AcademiaCatalogo() {
  const [d, recarregar] = useCarregar<any>('/academia/catalogo');
  const [cat, setCat] = useState('');
  const { hash } = useLocation();
  useEffect(() => { if (hash) setCat(decodeURIComponent(hash.slice(1))); }, [hash]);
  if (!d) return <Casca>{null}</Casca>;
  const lista = d.categorias.filter((c: any) => !cat || c.nome === cat);
  return (
    <Casca>
      <Typography color="text.secondary" fontSize={17} mb={2}>{d.categorias.length} categorias · {d.trilhas} trilhas · {d.aulas} aulas</Typography>
      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap mb={4}>
        <Button variant={cat ? 'outlined' : 'contained'} startIcon={<GridViewOutlined />} onClick={() => setCat('')} sx={{ borderRadius: 6, bgcolor: cat ? '#fff' : undefined }}>Todas</Button>
        {d.categorias.map((c: any) => (
          <Button key={c.nome} variant={cat === c.nome ? 'contained' : 'outlined'} startIcon={<WorkOutline />} onClick={() => setCat(c.nome)}
            sx={{ borderRadius: 6, textTransform: 'none', bgcolor: cat === c.nome ? undefined : '#fff', color: cat === c.nome ? undefined : 'text.primary', borderColor: '#F0ECE7' }}>
            {c.nome} · {c.trilhas}
          </Button>
        ))}
      </Stack>
      <Stack spacing={4}>
        {lista.map((c: any) => (
          <Card key={c.nome} sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' } }}>
            <Box sx={{ width: { md: 380 }, borderRight: { md: '1px solid #F0ECE7' } }}>
              <Capa t={{ ...c.lista[0], titulo: c.nome }} altura={170} mini />
              <Box sx={{ p: 3 }}>
                <Stack direction="row" spacing={1.5} alignItems="center"><Box sx={{ p: 1, bgcolor: 'var(--nv-primaria-claro)', borderRadius: 2, display: 'grid' }}><WorkOutline color="primary" /></Box>
                  <Typography fontWeight={700} fontSize={24}>{c.nome}</Typography></Stack>
                <Typography color="text.secondary" my={1.5}>{c.trilhas} {c.trilhas === 1 ? 'trilha' : 'trilhas'} · {c.aulas} aulas</Typography>
                {c.tudo_liberado ? <Chip icon={<Check />} label="Tudo liberado" sx={{ bgcolor: '#DCFCE7', color: '#166534', fontWeight: 600 }} /> : <Chip icon={<LockOutlined />} label="Parte bloqueada no seu plano" />}
                <Stack direction="row" justifyContent="space-between" mt={3}><Typography fontWeight={600}>Seu progresso</Typography><Typography color="text.secondary">{c.iniciadas} de {c.trilhas} iniciadas</Typography></Stack>
                <LinearProgress variant="determinate" value={(c.iniciadas / c.trilhas) * 100} sx={{ mt: 1, height: 6, borderRadius: 3, bgcolor: '#F4F1EE' }} />
              </Box>
            </Box>
            <Box flex={1}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 4, py: 2.5, borderBottom: '1px solid #F0ECE7' }}>
                <Typography fontWeight={700}>{c.trilhas} {c.trilhas === 1 ? 'trilha' : 'trilhas'}</Typography>
                {cat !== c.nome && <Button endIcon={<ChevronRight />} onClick={() => setCat(c.nome)} sx={{ textTransform: 'none', fontWeight: 600 }}>Ver categoria</Button>}
              </Stack>
              {c.lista.map((t: any) => <LinhaTrilha key={t.id} t={t} onFav={() => favoritar(t.id, recarregar)} />)}
            </Box>
          </Card>
        ))}
      </Stack>
    </Casca>
  );
}

function LinhaTrilha({ t, onFav }: { t: any; onFav: () => void }) {
  const nav = useNavigate();
  return (
    <Stack direction="row" spacing={3} alignItems="center" sx={{ px: 4, py: 2.5, '&:hover': { bgcolor: '#FBF9F7' }, cursor: 'pointer' }} onClick={() => nav(`/academia/trilha/${t.id}`)}>
      <Box sx={{ width: 90, flexShrink: 0 }}><Capa t={t} altura={120} mini /></Box>
      <Box flex={1} minWidth={0}>
        <Typography fontWeight={700} fontSize={20}>{t.titulo}</Typography>
        <Stack direction="row" spacing={2.5} color="text.secondary" mt={0.5}>
          <Stack direction="row" spacing={0.5} alignItems="center"><FormatListBulleted fontSize="small" /><Typography>{t.aulas} aulas · {duracao(t.duracao)}</Typography></Stack>
          <Stack direction="row" spacing={0.5} alignItems="center"><PersonOutline fontSize="small" /><Typography>{t.autor}</Typography></Stack>
        </Stack>
      </Box>
      <Box sx={{ width: { xs: '100%', sm: 230 } }} onClick={(e) => e.stopPropagation()}><Progresso t={t} to={`/academia/trilha/${t.id}`} /></Box>
      <IconButton onClick={(e) => { e.stopPropagation(); onFav(); }} sx={{ border: '1px solid #F0ECE7' }}>{t.favorito ? <Favorite sx={{ color: '#E11D48' }} /> : <FavoriteBorder />}</IconButton>
    </Stack>
  );
}

// ───────────── Ao vivo ─────────────

export function AcademiaAoVivo() {
  const [d, recarregar] = useCarregar<any>('/academia/eventos');
  const [aba, setAba] = useState<'proximos' | 'anteriores'>('proximos');
  const inscrever = async (id: number) => {
    try { const r = await api.post(`/academia/eventos/${id}/inscrever`); toast(r.data.inscrito ? 'Inscrição feita. O evento entrou na sua agenda.' : 'Inscrição cancelada'); recarregar(); } catch (e) { alertaErro(e); }
  };
  const Vazio = ({ t, s }: { t: string; s: string }) => (
    <Card sx={{ p: 3 }}><Stack direction="row" spacing={2} alignItems="center">
      <Box sx={{ width: 48, height: 48, borderRadius: 2.5, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center' }}><CalendarMonthOutlined /></Box>
      <Box><Typography fontWeight={700} fontSize={18}>{t}</Typography><Typography color="text.secondary">{s}</Typography></Box>
    </Stack></Card>
  );
  const Evento = ({ e }: { e: any }) => (
    <Card sx={{ p: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
        <Box sx={{ width: 64, textAlign: 'center', bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', borderRadius: 2, py: 1 }}>
          <Typography fontWeight={800} fontSize={24} lineHeight={1}>{e.inicio.slice(8, 10)}</Typography>
          <Typography fontSize={12} fontWeight={700}>{new Date(e.inicio.slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase()}</Typography>
        </Box>
        <Box flex={1}><Typography fontWeight={700} fontSize={18}>{e.titulo}</Typography>
          <Typography color="text.secondary">{dh(e.inicio)} · {e.duracao_min} min{e.descricao ? ` · ${e.descricao}` : ''}</Typography></Box>
        {aba === 'proximos' || !d.anteriores.includes(e) ? (
          <Button variant={e.inscrito ? 'outlined' : 'contained'} onClick={() => inscrever(e.id)}>{e.inscrito ? 'Inscrito · cancelar' : 'Quero participar'}</Button>
        ) : <Chip label="Gravação na trilha" />}
      </Stack>
    </Card>
  );
  if (!d) return <Casca>{null}</Casca>;
  return (
    <Casca>
      <Box mb={4}>
        {d.destaque ? (
          <Card className="nao-inverter" sx={{ p: 4, bgcolor: '#241D18', color: '#fff' }}>
            <Stack direction="row" spacing={1} alignItems="center" mb={1}><Box sx={{ width: 10, height: 10, borderRadius: 5, bgcolor: '#22C55E' }} />
              <Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.2, color: '#DCC29E' }}>PRÓXIMO AO VIVO</Typography></Stack>
            <Typography fontSize={26} fontWeight={800}>{d.destaque.titulo}</Typography>
            <Typography color="#DFD4C8" mt={1} mb={3}>{dh(d.destaque.inicio)} · {d.destaque.duracao_min} min · {d.destaque.descricao}</Typography>
            <Button variant="contained" onClick={() => inscrever(d.destaque.id)}>{d.destaque.inscrito ? 'Você está inscrito · cancelar' : 'Quero participar'}</Button>
          </Card>
        ) : <Vazio t="Nenhum evento agendado" s="Assim que uma nova live for marcada, ela aparece aqui." />}
      </Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Box><Typography fontWeight={700} fontSize={19}>Meus eventos</Typography><Typography color="text.secondary">Gerencie sua agenda e reveja edições passadas.</Typography></Box>
        <Stack direction="row" spacing={1}>
          <Button variant={aba === 'proximos' ? 'contained' : 'outlined'} onClick={() => setAba('proximos')} sx={{ borderRadius: 6 }}>Próximos · {d.proximos.length}</Button>
          <Button variant={aba === 'anteriores' ? 'contained' : 'outlined'} onClick={() => setAba('anteriores')} sx={{ borderRadius: 6 }}>Anteriores</Button>
        </Stack>
      </Stack>
      <Stack spacing={2}>
        {aba === 'proximos' && (d.agenda.length ? d.agenda.map((e: any) => <Evento key={e.id} e={e} />) : <Vazio t="Nada por aqui" s="Sem eventos futuros no momento." />)}
        {aba === 'anteriores' && (d.anteriores.length ? d.anteriores.map((e: any) => <Evento key={e.id} e={e} />) : <Vazio t="Nada por aqui" s="Nenhuma edição passada ainda." />)}
      </Stack>
    </Casca>
  );
}

// ───────────── Favoritos ─────────────

export function AcademiaFavoritos() {
  const [d, recarregar] = useCarregar<any[]>('/academia/favoritos');
  return (
    <Casca favoritos={d?.length}>
      <Typography fontWeight={700} fontSize={19} mb={2}>Trilhas</Typography>
      {d && !d.length && <Typography color="text.secondary">Você ainda não favoritou nenhuma trilha. Toque no coração de uma trilha para guardar aqui.</Typography>}
      <Stack direction="row" spacing={2.5} flexWrap="wrap" useFlexGap>
        {(d || []).map((t) => <CardTrilha key={t.id} t={t} largura={230} onFav={() => favoritar(t.id, recarregar)} />)}
      </Stack>
    </Casca>
  );
}

// ───────────── Equipe ─────────────

export function AcademiaEquipe() {
  const [dias, setDias] = useState(30);
  const [d] = useCarregar<any>(`/academia/equipe?dias=${dias}`, [dias]);
  const nav = useNavigate();
  if (!d) return <Casca>{null}</Casca>;
  const cards: [ReactNode, string, ReactNode, string][] = [
    [<Groups2Outlined key="a" />, 'Profissionais ativos', <>{d.estudando} <Typography component="span" color="text.secondary" fontSize={18}>de {d.total}</Typography></>, 'Assistiram ao menos 1 aula'],
    [<AccessTime key="b" />, 'Tempo assistido', <>{d.minutos} <Typography component="span" color="text.secondary" fontSize={18}>min</Typography></>, 'Soma de toda a equipe'],
    [<CheckCircleOutline key="c" />, 'Aulas concluídas', d.aulas, 'Marcadas como concluídas'],
    [<EmojiEventsOutlined key="d" />, 'Trilhas concluídas', d.trilhas, 'Todas as aulas da trilha'],
  ];
  return (
    <Casca>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={3}>
        <Box><Typography fontWeight={700} fontSize={21}>Desempenho da equipe</Typography><Typography color="text.secondary" fontSize={14}>{d.total} profissionais · últimos {d.dias} dias</Typography></Box>
        <Stack direction="row" sx={{ bgcolor: '#fff', borderRadius: 2, p: 0.5 }}>
          {[7, 30, 90].map((n) => <Button key={n} size="small" onClick={() => setDias(n)} sx={{ bgcolor: dias === n ? 'var(--nv-primaria-claro)' : undefined, fontWeight: 700, textTransform: 'none' }}>{n} dias</Button>)}
        </Stack>
      </Stack>
      <Grid container spacing={2.5} mb={3}>
        {cards.map(([ic, t, v, s]) => (
          <Grid key={t} size={{ xs: 12, sm: 6, md: 3 }}>
            <Card sx={{ p: 3 }}>
              <Stack direction="row" spacing={1.5} alignItems="center"><Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center' }}>{ic}</Box>
                <Typography color="text.secondary">{t}</Typography></Stack>
              <Typography fontSize={38} fontWeight={800} mt={2}>{v}</Typography>
              <Typography fontSize={14} color="text.secondary">{s}</Typography>
            </Card>
          </Grid>
        ))}
      </Grid>
      {!d.ligado ? (
        <Card sx={{ p: 3 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
            <Box sx={{ width: 48, height: 48, borderRadius: 2.5, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center' }}><Groups2Outlined /></Box>
            <Box flex={1}><Typography fontWeight={700} fontSize={18}>Ninguém da equipe tem acesso à Academia ainda</Typography>
              <Typography color="text.secondary">Libere a Academia para a equipe na aba Curadoria para acompanhar o desenvolvimento de cada profissional.</Typography></Box>
            <Button variant="outlined" onClick={() => nav('/academia/curadoria')}>Ir para a Curadoria</Button>
          </Stack>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHead><TableRow>{['Profissional', 'Tempo assistido', 'Aulas concluídas', 'Trilhas concluídas', 'Último estudo'].map((c, i) => (
              <TableCell key={c} align={i ? 'right' : 'left'} sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>{c}</TableCell>))}</TableRow></TableHead>
            <TableBody>
              {d.profissionais.map((p: any) => (
                <TableRow key={p.id} hover>
                  <TableCell><Stack direction="row" spacing={1.5} alignItems="center"><Avatar sx={{ width: 32, height: 32, fontSize: 13, bgcolor: p.ativo ? 'var(--nv-primaria)' : '#E0D6CC' }}>{iniciais(p.nome)}</Avatar><span>{p.nome}</span></Stack></TableCell>
                  <TableCell align="right">{p.minutos} min</TableCell><TableCell align="right">{p.aulas}</TableCell><TableCell align="right">{p.trilhas}</TableCell>
                  <TableCell align="right">{p.ultima ? `${p.ultima.slice(8, 10)}/${p.ultima.slice(5, 7)}` : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <Typography fontSize={14} color="text.secondary" mt={3}>O tempo de estudo conta a partir do lançamento desta tela. O que foi assistido antes não entra na soma.</Typography>
    </Casca>
  );
}

// ───────────── Curadoria ─────────────

export function AcademiaCuradoria() {
  const [d, recarregar, setD] = useCarregar<any>('/academia/curadoria');
  const [aba, setAba] = useState<'categorias' | 'trilhas' | 'aulas'>('categorias');
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('');
  const itens = useMemo(() => (d ? d[aba] : []).filter((i: any) => i.nome.toLowerCase().includes(q.toLowerCase())
    && (!filtro || (filtro === 'sim' ? i.liberado : !i.liberado))), [d, aba, q, filtro]);
  if (!d) return <Casca>{null}</Casca>;
  const ligar = async (v: boolean) => { try { await api.put('/academia/curadoria/ligado', { ligado: v }); setD({ ...d, ligado: v }); } catch (e) { alertaErro(e); } };
  const liberar = async (i: any, v: boolean) => {
    const tipo = aba === 'categorias' ? 'categoria' : aba === 'trilhas' ? 'trilha' : 'aula';
    try { await api.put('/academia/curadoria', { tipo, ref: tipo === 'categoria' ? i.nome : i.id, liberado: v }); recarregar(); } catch (e) { alertaErro(e); }
  };
  const explica = { categorias: 'Ao ligar uma categoria, todas as trilhas e aulas dela ficam liberadas, inclusive as que entrarem depois. Para tirar só uma trilha ou uma aula, desligue na aba Trilhas ou Aulas.',
    trilhas: 'Ao ligar uma trilha, todas as aulas dela ficam liberadas. Trilhas liberadas pela categoria aparecem ligadas.', aulas: 'Libere aulas soltas, sem abrir a trilha inteira.' }[aba];
  return (
    <Casca>
      <Typography variant="h4" fontWeight={700}>Equipe</Typography>
      <Typography color="text.secondary" mb={3}>Você libera o conteúdo da Academia para o app do profissional. Ele não precisa do seu acesso.</Typography>
      <Card sx={{ p: 3, mb: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Box><Typography fontWeight={700} fontSize={18}>Academia para a equipe</Typography>
            <Typography color="text.secondary">Quando ligado, os profissionais com acesso veem no app apenas o que você liberar abaixo.</Typography>
            {!d.ligado && <Typography color="text.secondary" fontSize={14}>A Academia está desligada para toda a equipe. A curadoria e o acesso de cada profissional ficam guardados.</Typography>}</Box>
          <Switch checked={d.ligado} onChange={(e) => ligar(e.target.checked)} />
        </Stack>
      </Card>
      <Card sx={{ p: 3 }}>
        <Typography fontWeight={700} fontSize={18}>O que a equipe vê</Typography>
        <Typography color="text.secondary" mb={3}>Só aparece no app dos profissionais o que estiver ligado aqui. Conteúdo fora do plano da barbearia não pode ser liberado.</Typography>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap spacing={1} mb={2}>
          <Typography fontSize={14} color="text.secondary"><b>{d.itens}</b> itens ligados por você</Typography>
          <Stack direction="row" sx={{ bgcolor: '#FAF8F6', borderRadius: 2, p: 0.5 }}>
            {(['categorias', 'trilhas', 'aulas'] as const).map((k) => <Button key={k} onClick={() => setAba(k)} sx={{ textTransform: 'capitalize', fontWeight: 700, minWidth: { xs: 0, sm: 100 }, bgcolor: aba === k ? 'var(--nv-primaria-claro)' : undefined }}>{k}</Button>)}
          </Stack>
        </Stack>
        <Typography fontSize={14} color="text.secondary" mb={2}>{explica}</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} mb={2}>
          <TextField fullWidth placeholder={`Buscar ${aba === 'categorias' ? 'categoria' : aba === 'trilhas' ? 'trilha' : 'aula'} pelo nome`} value={q} onChange={(e) => setQ(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search /></InputAdornment> } }} />
          <TextField select sx={{ width: { xs: '100%', sm: 240 } }} value={filtro} onChange={(e) => setFiltro(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
            <MenuItem value="">Todos</MenuItem><MenuItem value="sim">Liberados</MenuItem><MenuItem value="nao">Não liberados</MenuItem>
          </TextField>
        </Stack>
        <Table>
          <TableHead><TableRow><TableCell sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>NOME</TableCell><TableCell align="right" sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>LIBERADO</TableCell></TableRow></TableHead>
          <TableBody>
            {!itens.length && <TableRow><TableCell colSpan={2} align="center" sx={{ color: 'text.secondary', py: 4 }}>Nada encontrado.</TableCell></TableRow>}
            {itens.map((i: any) => (
              <TableRow key={i.id ?? i.nome} hover>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center"><Typography fontWeight={600}>{i.nome}</Typography>{i.bloqueada && <Chip size="small" icon={<LockOutlined />} label="Fora do plano" />}</Stack>
                  <Typography fontSize={13} color="text.secondary">
                    {aba === 'categorias' ? `${i.trilhas} trilhas · ${i.aulas} aulas` : aba === 'trilhas' ? `${i.categoria} · ${i.aulas} aulas${i.pela_categoria ? ' · liberada pela categoria' : ''}` : `${i.trilha}${i.pela_trilha ? ' · liberada pela trilha' : ''}`}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Switch checked={i.liberado} disabled={i.bloqueada || i.pela_categoria || i.pela_trilha} onChange={(e) => liberar(i, e.target.checked)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </Casca>
  );
}

// ───────────── Trilha ─────────────

export function AcademiaTrilha() {
  const { id } = useParams();
  const nav = useNavigate();
  const [t, recarregar] = useCarregar<any>(`/academia/trilhas/${id}`, [id]);
  const [nota, setNota] = useState<number | null>(null);
  const [comentario, setComentario] = useState('');
  if (!t) return null;
  const total = t.distribuicao.reduce((s: number, x: any) => s + x.total, 0);
  const media = total ? t.distribuicao.reduce((s: number, x: any) => s + x.nota * x.total, 0) / total : 0;
  const prox = t.proxima || t.modulos[0]?.aulas[0];
  const avaliar = async () => {
    try { await api.post(`/academia/trilhas/${t.id}/avaliar`, { nota, comentario }); toast('Obrigado pela avaliação!'); recarregar(); } catch (e) { alertaErro(e); }
  };
  return (
    <Box>
      <Card sx={{ p: 4, mb: 4 }}>
        <Grid container spacing={4}>
          <Grid size={{ xs: 12, md: 3 }}><Box sx={{ borderRadius: 2, overflow: 'hidden' }}><Capa t={t} altura={330} /></Box></Grid>
          <Grid size={{ xs: 12, md: 9 }}>
            <Chip label={t.categoria} sx={{ bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', fontWeight: 600 }} />
            <Typography variant="h3" fontWeight={800} mt={2}>{t.titulo}</Typography>
            <Typography color="text.secondary" fontSize={19} mt={1.5}>{t.descricao}</Typography>
            <Stack direction="row" spacing={3} mt={3} alignItems="center" flexWrap="wrap" useFlexGap>
              <Stack direction="row" spacing={0.8} alignItems="center"><FormatListBulleted fontSize="small" /><Typography fontSize={17}>{t.aulas} aulas</Typography></Stack>
              <Stack direction="row" spacing={0.8} alignItems="center"><AccessTime fontSize="small" /><Typography fontSize={17}>{duracao(t.duracao)}</Typography></Stack>
              <Stack direction="row" spacing={0.8} alignItems="center"><GridViewOutlined fontSize="small" /><Typography fontSize={17}>{t.modulos.length} {t.modulos.length === 1 ? 'módulo' : 'módulos'}</Typography></Stack>
              <Stack direction="row" spacing={0.8} alignItems="center"><Rating value={media} precision={0.1} readOnly size="small" sx={{ color: '#C2410C' }} />
                <Typography color="primary.main">{media.toFixed(1).replace('.', ',')} ({total})</Typography></Stack>
            </Stack>
            <Box sx={{ bgcolor: '#FAF8F6', borderRadius: 2, p: 2.5, mt: 3, maxWidth: 560 }}>
              <Stack direction="row" justifyContent="space-between"><Typography fontWeight={700} color="#16803C">{t.pct}% concluído</Typography><Typography color="text.secondary">{t.concluidas} de {t.aulas} aulas</Typography></Stack>
              <LinearProgress variant="determinate" value={t.pct} sx={{ mt: 1, height: 6, borderRadius: 3, bgcolor: '#EBE8E5' }} />
            </Box>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} mt={3} spacing={2}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar sx={{ bgcolor: '#5E3B1A' }}>{iniciais(t.autor)}</Avatar>
                <Box><Typography fontWeight={700}>{t.autor}</Typography><Typography color="text.secondary" fontSize={15}>{t.autor_bio}</Typography></Box>
              </Stack>
              <Stack direction="row" spacing={1.5}>
                <Button variant="outlined" size="large" startIcon={t.favorito ? <Favorite sx={{ color: '#E11D48' }} /> : <FavoriteBorder />} onClick={() => favoritar(t.id, recarregar)}>{t.favorito ? 'Favoritada' : 'Favoritar'}</Button>
                {prox && !t.bloqueada && <Button variant="contained" size="large" startIcon={<PlayArrow />} onClick={() => nav(`/academia/aula/${prox.id}`)}>
                  {t.status === 'nao_iniciada' ? 'Começar' : t.status === 'concluida' ? 'Rever' : 'Continuar'} · Aula {prox.ordem}</Button>}
                {t.bloqueada && <Chip icon={<LockOutlined />} label="Fora do seu plano" sx={{ height: 42 }} />}
              </Stack>
            </Stack>
          </Grid>
        </Grid>
      </Card>

      <Typography fontWeight={700} fontSize={18} mb={2}>Conteúdo da trilha</Typography>
      {prox && !t.bloqueada && (
        <Card sx={{ p: 2.5, mb: 3, bgcolor: 'var(--nv-primaria-claro)' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ xs: 'stretch', sm: 'center' }}>
            <Box sx={{ width: { xs: '100%', sm: 220 }, position: 'relative', borderRadius: 2, overflow: 'hidden' }}><Capa t={t} altura={125} mini />
              <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><Box sx={{ width: 48, height: 48, borderRadius: 24, bgcolor: 'var(--nv-primaria)', display: 'grid', placeItems: 'center' }}><PlayArrow sx={{ color: '#fff' }} /></Box></Box></Box>
            <Box flex={1}><Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, color: 'primary.main' }}>PRÓXIMA AULA</Typography>
              <Typography fontWeight={700} fontSize={22}>{prox.titulo}</Typography><Typography color="text.secondary">Aula {prox.ordem} de {t.aulas} · Vídeo</Typography></Box>
            <Button variant="contained" startIcon={<PlayArrow />} onClick={() => nav(`/academia/aula/${prox.id}`)}>{t.status === 'nao_iniciada' ? 'Começar a assistir' : 'Continuar'}</Button>
          </Stack>
        </Card>
      )}
      {t.modulos.map((m: any) => (
        <Card key={m.nome} sx={{ p: 3, mb: 3 }}>
          <Stack direction="row" justifyContent="space-between" mb={1.5} px={1}><Typography fontWeight={700} fontSize={19}>{m.nome}</Typography><Typography color="text.secondary">{m.aulas.length} aulas</Typography></Stack>
          {m.aulas.map((a: any) => {
            const eProx = prox && a.id === prox.id;
            return (
              <Stack key={a.id} direction="row" spacing={2.5} alignItems="center" onClick={() => !t.bloqueada && nav(`/academia/aula/${a.id}`)}
                sx={{ p: 1.5, borderRadius: 2, cursor: t.bloqueada ? 'default' : 'pointer', bgcolor: eProx ? 'var(--nv-primaria-claro)' : undefined, '&:hover': { bgcolor: '#FBF9F7' } }}>
                <Box sx={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, display: 'grid', placeItems: 'center', fontWeight: 600,
                  bgcolor: a.concluida ? '#16A34A' : eProx ? 'var(--nv-primaria)' : '#fff', color: a.concluida || eProx ? '#fff' : 'text.secondary', border: a.concluida || eProx ? 0 : '1px solid #E0D6CC' }}>
                  {a.concluida ? <Check /> : eProx ? <PlayArrow /> : a.ordem}
                </Box>
                <Box sx={{ width: 140, flexShrink: 0, display: { xs: 'none', sm: 'block' } }}><Capa t={t} altura={78} mini /></Box>
                <Box flex={1} minWidth={0}><Typography fontWeight={700} fontSize={{ xs: 15, sm: 18 }} sx={{ overflowWrap: 'anywhere' }}>{a.titulo}</Typography><Typography color="text.secondary">Aula {a.ordem} · Vídeo · {relogio(a.duracao_seg)}</Typography></Box>
                <Typography color={eProx ? 'primary.main' : 'text.secondary'} fontWeight={eProx ? 700 : 400} fontSize={{ xs: 12, sm: 16 }}>{a.concluida ? 'Concluída' : eProx ? 'Próxima aula' : a.segundos ? 'Em andamento' : 'Não iniciada'}</Typography>
              </Stack>
            );
          })}
        </Card>
      ))}

      <Card sx={{ p: 3.5 }}>
        <Typography fontWeight={700} fontSize={18} mb={2}>Avaliações</Typography>
        <Grid container spacing={4}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack direction="row" spacing={1.5} alignItems="center" mb={2}>
              <Typography fontSize={38} fontWeight={800}>{media.toFixed(1).replace('.', ',')}</Typography>
              <Rating value={media} precision={0.1} readOnly sx={{ color: '#C2410C' }} /><Typography color="text.secondary">{total} avaliações</Typography>
            </Stack>
            {t.distribuicao.map((x: any) => (
              <Stack key={x.nota} direction="row" spacing={2} alignItems="center" mb={1}>
                <Typography sx={{ width: 80 }} color="text.secondary">{x.nota} {x.nota === 1 ? 'estrela' : 'estrelas'}</Typography>
                <LinearProgress variant="determinate" value={total ? (x.total / total) * 100 : 0} sx={{ flex: 1, height: 8, borderRadius: 4, bgcolor: '#F4F1EE' }} />
                <Typography sx={{ width: 30, textAlign: 'right' }}>{x.total}</Typography>
              </Stack>
            ))}
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            {t.status !== 'concluida' ? <Typography color="text.secondary">Conclua a trilha para avaliar.</Typography> : t.minha_avaliacao && nota === null ? (
              <Box><Typography fontWeight={600}>Sua avaliação</Typography><Rating value={t.minha_avaliacao.nota} readOnly sx={{ color: '#C2410C' }} />
                {t.minha_avaliacao.comentario && <Typography color="text.secondary">{t.minha_avaliacao.comentario}</Typography>}
                <Button size="small" onClick={() => { setNota(t.minha_avaliacao.nota); setComentario(t.minha_avaliacao.comentario || ''); }}>Editar</Button></Box>
            ) : (
              <Box><Typography fontWeight={600} mb={1}>O que você achou da trilha?</Typography>
                <Rating value={nota} onChange={(_, v) => setNota(v)} size="large" sx={{ color: '#C2410C' }} />
                <TextField fullWidth multiline minRows={2} placeholder="Comentário (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} sx={{ my: 1.5 }} />
                <Button variant="contained" disabled={!nota} onClick={avaliar}>Enviar avaliação</Button></Box>
            )}
          </Grid>
        </Grid>
      </Card>
    </Box>
  );
}

// ───────────── Player ─────────────

/** Converte link do YouTube/Vimeo em endereço de incorporação; .mp4 toca no <video>. */
const embed = (url: string) => {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
};

export function AcademiaPlayer() {
  const { id } = useParams();
  const nav = useNavigate();
  const [d, recarregar] = useCarregar<any>(`/academia/aulas/${id}`, [id]);
  const [link, setLink] = useState('');
  const [editar, setEditar] = useState(false);
  const ultimo = useRef(0);
  const gestor = useAdmin();
  useEffect(() => { setEditar(false); setLink(''); }, [id]);
  if (!d) return null;
  const { aula, trilha } = d;
  const admin = gestor && trilha.propria;
  const lista = trilha.modulos.flatMap((m: any) => m.aulas.map((a: any) => ({ ...a, modulo: m.nome })));
  const progresso = (segundos: number, concluida = false) => api.post(`/academia/aulas/${aula.id}/progresso`, { segundos, concluida });
  const concluir = async () => {
    try { await progresso(aula.duracao_seg, true); toast('Aula concluída'); if (d.proxima) nav(`/academia/aula/${d.proxima}`); else recarregar(); } catch (e) { alertaErro(e); }
  };
  const salvarLink = async () => {
    try { await api.put(`/academia/aulas/${aula.id}`, { video_url: link }); toast('Vídeo salvo'); setEditar(false); recarregar(); } catch (e) { alertaErro(e); }
  };
  const ifr = aula.video_url && embed(aula.video_url);
  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, lg: 8.5 }}>
        <Card>
          <Box sx={{ aspectRatio: '16 / 9', bgcolor: '#13100C', position: 'relative' }}>
            {aula.video_url ? (ifr ? <Box component="iframe" src={ifr} allow="autoplay; fullscreen" allowFullScreen sx={{ width: '100%', height: '100%', border: 0 }} />
              : <Box component="video" src={aula.video_url} controls sx={{ width: '100%', height: '100%' }}
                onTimeUpdate={(e: any) => { const s = Math.floor(e.target.currentTime); if (s - ultimo.current >= 15) { ultimo.current = s; progresso(s).catch(() => {}); } }}
                onEnded={concluir} />)
              : (
                <Stack sx={{ height: '100%', color: '#fff' }} alignItems="center" justifyContent="center" spacing={1.5} textAlign="center" px={3}>
                  <VideocamOffOutlined sx={{ fontSize: 56, opacity: 0.7 }} />
                  <Typography fontSize={20} fontWeight={700}>O vídeo desta aula ainda não foi enviado</Typography>
                  {admin ? <>
                    <Typography sx={{ opacity: 0.75 }}>Envie o arquivo em Gerenciar cursos ou cole um link do YouTube, Vimeo ou .mp4.</Typography>
                    <Stack direction="row" spacing={1}><Button variant="contained" onClick={() => nav(`/academia/gerenciar/${trilha.id}`)}>Enviar vídeo</Button>
                      <Button variant="outlined" sx={{ color: '#fff', borderColor: '#555' }} onClick={() => setEditar(true)}>Colar link</Button></Stack>
                  </> : <Typography sx={{ opacity: 0.75 }}>Em breve.</Typography>}
                </Stack>
              )}
          </Box>
          <Box sx={{ p: 3.5 }}>
            <Stack direction="row" spacing={1.5} alignItems="center"><Chip label={`Aula ${aula.ordem}`} sx={{ bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', fontWeight: 700 }} />
              <Typography color="text.secondary">Vídeo · {relogio(aula.duracao_seg)}</Typography>
              {aula.concluida && <Chip size="small" icon={<Check />} label="Concluída" color="success" variant="outlined" />}</Stack>
            <Typography variant="h4" fontWeight={800} mt={1.5}>{aula.titulo}</Typography>
            <Stack direction="row" spacing={1.5} alignItems="center" mt={2}>
              <Avatar sx={{ bgcolor: '#5E3B1A' }}>{iniciais(trilha.autor)}</Avatar>
              <Box><Typography fontWeight={700}>{trilha.autor}</Typography><Typography color="text.secondary">{trilha.autor_bio}</Typography></Box>
            </Stack>
            {aula.resumo && <Typography color="text.secondary" mt={2}>{aula.resumo}</Typography>}
            {aula.material_url && <Button variant="outlined" startIcon={<PictureAsPdfOutlined />} href={aula.material_url} target="_blank" sx={{ mt: 2 }}>Material de apoio</Button>}
            {editar && (
              <Stack direction="row" spacing={1} mt={3}>
                <TextField fullWidth size="small" placeholder="https://www.youtube.com/watch?v=..." value={link} onChange={(e) => setLink(e.target.value)} />
                <Button variant="contained" onClick={salvarLink}>Salvar</Button><Button onClick={() => setEditar(false)}>Cancelar</Button>
              </Stack>
            )}
            <Stack direction="row" spacing={1.5} mt={3} justifyContent="space-between" flexWrap="wrap" useFlexGap>
              <Button variant="outlined" startIcon={<ChevronLeft />} disabled={!d.anterior} onClick={() => nav(`/academia/aula/${d.anterior}`)}>Aula anterior</Button>
              <Stack direction="row" spacing={1.5}>
                {admin && aula.video_url && !editar && <Button onClick={() => nav(`/academia/gerenciar/${trilha.id}`)}>Editar aula</Button>}
                <Button variant="outlined" onClick={() => nav(`/academia/trilha/${trilha.id}`)}>Ver trilha</Button>
                <Button variant="contained" endIcon={d.proxima ? <ChevronRight /> : <Check />} onClick={concluir}>{aula.concluida ? (d.proxima ? 'Próxima aula' : 'Concluída') : d.proxima ? 'Concluir e ir para a próxima' : 'Concluir aula'}</Button>
              </Stack>
            </Stack>
          </Box>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, lg: 3.5 }}>
        <Card sx={{ position: 'sticky', top: 110 }}>
          <Box sx={{ p: 3, borderBottom: '1px solid #F0ECE7' }}>
            <Stack direction="row" justifyContent="space-between"><Typography fontWeight={700} fontSize={19}>Aulas da trilha</Typography><Typography color="text.secondary">{trilha.concluidas} de {trilha.aulas} concluídas</Typography></Stack>
            <LinearProgress variant="determinate" value={trilha.pct} sx={{ mt: 1.5, height: 5, borderRadius: 3, bgcolor: '#F4F1EE' }} />
          </Box>
          <Box sx={{ maxHeight: 620, overflowY: 'auto', p: 1.5 }}>
            {trilha.modulos.map((m: any) => (
              <Box key={m.nome}>
                <Typography fontWeight={700} fontSize={18} px={1.5} py={1.5}>{m.nome}</Typography>
                {m.aulas.map((a: any) => {
                  const atual = a.id === aula.id;
                  return (
                    <Stack key={a.id} direction="row" spacing={1.5} alignItems="center" onClick={() => nav(`/academia/aula/${a.id}`)}
                      sx={{ p: 1.5, borderRadius: 2, cursor: 'pointer', bgcolor: atual ? 'var(--nv-primaria-claro)' : undefined, '&:hover': { bgcolor: atual ? 'var(--nv-primaria-claro)' : '#FAF8F6' } }}>
                      <Box sx={{ width: 30, height: 30, borderRadius: 15, flexShrink: 0, display: 'grid', placeItems: 'center', fontSize: 14,
                        bgcolor: a.concluida ? '#16A34A' : atual ? 'var(--nv-primaria)' : '#fff', color: a.concluida || atual ? '#fff' : 'text.secondary', border: a.concluida || atual ? 0 : '1px solid #E0D6CC' }}>
                        {a.concluida ? <Check sx={{ fontSize: 18 }} /> : atual ? <PlayArrow sx={{ fontSize: 18 }} /> : a.ordem}
                      </Box>
                      <Box sx={{ width: 96, flexShrink: 0 }}><Capa t={trilha} altura={56} mini /></Box>
                      <Box minWidth={0}>
                        <Typography fontSize={14} color={atual ? 'primary.main' : 'text.secondary'} fontWeight={atual ? 600 : 400}>Aula {a.ordem} · {atual ? 'Tocando agora' : 'Vídeo'}</Typography>
                        <Typography fontWeight={600} lineHeight={1.3}>{a.titulo}</Typography>
                      </Box>
                    </Stack>
                  );
                })}
              </Box>
            ))}
          </Box>
        </Card>
      </Grid>
      {lista.length === 0 && <Typography>Sem aulas.</Typography>}
    </Grid>
  );
}
