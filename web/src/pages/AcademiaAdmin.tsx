import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, LinearProgress, Stack,
  Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import AddOutlined from '@mui/icons-material/AddOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import OndemandVideoOutlined from '@mui/icons-material/OndemandVideoOutlined';
import { api, alertaErro, confirmar, toast } from '../api';
import { useAppSelector } from '../store';

const relogio = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`;
};
/** "1:05:30", "12:40" ou "90" (minutos) → segundos. */
const lerDuracao = (v: string) => {
  const p = v.trim().split(':').map((x) => Number(x) || 0);
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return p[0] * 60 + p[1];
  return p[0] * 60;
};
const mb = (b: number) => `${(b / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

/** Quem gerencia cursos: o criador (para todas as barbearias) e o dono (só os da barbearia dele). */
export function useAdmin() {
  return ['admin', 'dono'].includes(useAppSelector((s) => s.auth.user?.papel) || '');
}
const useDono = () => useAppSelector((s) => s.auth.user?.papel) === 'dono';

/** Envia o arquivo como corpo bruto, com progresso. */
async function enviarArquivo(f: File, progresso: (p: number) => void): Promise<string> {
  const r = await api.post('/academia/admin/arquivos', f, {
    params: { nome: f.name }, headers: { 'Content-Type': 'application/octet-stream' }, timeout: 0,
    onUploadProgress: (e) => progresso(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
  });
  return r.data.url;
}

/** Duração de um vídeo local, lida no navegador antes do envio. */
const duracaoVideo = (f: File) => new Promise<number>((ok) => {
  const v = document.createElement('video');
  v.preload = 'metadata';
  v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); ok(Math.round(v.duration) || 0); };
  v.onerror = () => ok(0);
  v.src = URL.createObjectURL(f);
});

function BotaoArquivo({ aceita, rotulo, onArquivo, disabled }: { aceita: string; rotulo: string; onArquivo: (f: File) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="outlined" startIcon={<CloudUploadOutlined />} disabled={disabled} onClick={() => ref.current?.click()}>{rotulo}</Button>
      <input ref={ref} hidden type="file" accept={aceita} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onArquivo(f); }} />
    </>
  );
}

// ───────────── Lista de cursos ─────────────

export function AcademiaGerenciar() {
  const nav = useNavigate();
  const admin = useAdmin();
  const dono = useDono();
  const [lista, setLista] = useState<any[] | null>(null);
  const carregar = () => api.get('/academia/admin/trilhas').then((r) => setLista(r.data)).catch(alertaErro);
  useEffect(() => { if (admin) carregar(); }, [admin]);
  if (!admin) return <Alert severity="warning">Só o administrador gerencia os cursos da Academia.</Alert>;
  const publicar = async (t: any, v: boolean) => {
    try { await api.put(`/academia/admin/trilhas/${t.id}/publicar`, { publicada: v }); toast(v ? 'Trilha publicada: já aparece na Academia' : 'Trilha virou rascunho'); carregar(); } catch (e) { alertaErro(e); }
  };
  const mover = async (t: any, d: number) => { try { await api.put(`/academia/admin/trilhas/${t.id}/mover`, { direcao: d }); carregar(); } catch (e) { alertaErro(e); } };
  const excluir = async (t: any) => {
    if (!(await confirmar(`Excluir "${t.titulo}"?`, 'As aulas, os vídeos enviados, o progresso e as avaliações desta trilha são apagados. Não dá para desfazer.'))) return;
    try { await api.delete(`/academia/admin/trilhas/${t.id}`); toast('Trilha excluída'); carregar(); } catch (e) { alertaErro(e); }
  };
  return (
    <Box>
      <Button startIcon={<ChevronLeft />} onClick={() => nav('/academia')} sx={{ mb: 1 }}>Academia</Button>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} mb={3}>
        <Box>
          <Typography variant="h4" fontWeight={700}>Gerenciar cursos</Typography>
          <Typography color="text.secondary">{dono
            ? 'Crie os cursos da sua barbearia, envie os vídeos das aulas e publique. Só a sua barbearia vê estes cursos.'
            : 'Crie trilhas, envie os vídeos das aulas e publique. O que estiver publicado aparece na Academia de todas as barbearias.'}</Typography>
        </Box>
        <Box><Button variant="contained" size="large" startIcon={<AddOutlined />} onClick={() => nav('/academia/gerenciar/nova')}>Nova trilha</Button></Box>
      </Stack>
      <Card>
        <Box sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>{['Ordem', 'Trilha', 'Aulas', 'Vídeos', 'Duração', 'Publicada', ''].map((c) => (
                <TableCell key={c} sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>{c}</TableCell>))}</TableRow>
            </TableHead>
            <TableBody>
              {lista && !lista.length && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>Nenhuma trilha ainda. Clique em Nova trilha.</TableCell></TableRow>}
              {(lista || []).map((t, i) => (
                <TableRow key={t.id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <IconButton size="small" disabled={i === 0} onClick={() => mover(t, -1)}><ArrowUpward fontSize="small" /></IconButton>
                    <IconButton size="small" disabled={i === lista!.length - 1} onClick={() => mover(t, 1)}><ArrowDownward fontSize="small" /></IconButton>
                  </TableCell>
                  <TableCell sx={{ cursor: 'pointer' }} onClick={() => nav(`/academia/gerenciar/${t.id}`)}>
                    <Stack direction="row" spacing={2} alignItems="center">
                      <Box sx={{ width: 48, height: 62, borderRadius: 1, flexShrink: 0, bgcolor: t.cor, backgroundImage: t.capa_url ? `url(${t.capa_url})` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }} />
                      <Box>
                        <Typography fontWeight={700}>{t.titulo}</Typography>
                        <Typography fontSize={13} color="text.secondary">{t.categoria} · {t.autor}</Typography>
                        <Stack direction="row" spacing={0.5} mt={0.5}>
                          {!t.publicada && <Chip size="small" label="Rascunho" sx={{ bgcolor: '#FEF3C7', color: '#92400E' }} />}
                          {t.ao_vivo && <Chip size="small" label="Ao vivo" />}{t.avulso && <Chip size="small" label="Avulso" />}{t.bloqueada && <Chip size="small" label="Fora do plano" />}
                        </Stack>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>{t.aulas}</TableCell>
                  <TableCell>{t.com_video} de {t.aulas}</TableCell>
                  <TableCell>{relogio(t.duracao)}</TableCell>
                  <TableCell><Switch checked={t.publicada} onChange={(e) => publicar(t, e.target.checked)} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Ver como aluno"><IconButton onClick={() => nav(`/academia/trilha/${t.id}`)}><VisibilityOutlined /></IconButton></Tooltip>
                    <Tooltip title="Editar"><IconButton onClick={() => nav(`/academia/gerenciar/${t.id}`)}><EditOutlined /></IconButton></Tooltip>
                    <Tooltip title="Excluir"><IconButton onClick={() => excluir(t)}><DeleteOutline /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Card>
    </Box>
  );
}

// ───────────── Editor da trilha ─────────────

const VAZIA = { titulo: '', categoria: '', autor: '', autor_bio: '', descricao: '', cor: '#8B5A2B', capa_url: '', publicada: false, ao_vivo: false, avulso: false, bloqueada: false };

export function AcademiaEditarTrilha() {
  const { id } = useParams();
  const nova = id === 'nova';
  const nav = useNavigate();
  const admin = useAdmin();
  const dono = useDono();
  const [t, setT] = useState<any>(nova ? { ...VAZIA, aulas: [], categorias: [] } : null);
  const [capaEnvio, setCapaEnvio] = useState<number | null>(null);
  const [aula, setAula] = useState<any>(null);
  const carregar = () => api.get(`/academia/admin/trilhas/${id}`).then((r) => setT(r.data)).catch(alertaErro);
  useEffect(() => {
    if (!admin) return;
    if (nova) api.get('/academia/admin/trilhas').then((r) => setT((x: any) => ({ ...x, categorias: [...new Set(r.data.map((y: any) => y.categoria))] }))).catch(() => {});
    else carregar();
  }, [id, admin]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!admin) return <Alert severity="warning">Só o administrador gerencia os cursos da Academia.</Alert>;
  if (!t) return null;

  const salvar = async () => {
    try {
      if (nova) {
        const r = await api.post('/academia/admin/trilhas', t);
        toast('Trilha criada como rascunho. Agora cadastre as aulas.');
        nav(`/academia/gerenciar/${r.data.id}`, { replace: true });
      } else { await api.put(`/academia/admin/trilhas/${id}`, t); toast('Trilha salva'); carregar(); }
    } catch (e) { alertaErro(e); }
  };
  const capa = async (f: File) => {
    try { setCapaEnvio(0); const url = await enviarArquivo(f, setCapaEnvio); setT({ ...t, capa_url: url }); toast('Capa enviada. Clique em Salvar.'); } catch (e) { alertaErro(e); } finally { setCapaEnvio(null); }
  };
  const mover = async (a: any, d: number) => { try { await api.put(`/academia/admin/aulas/${a.id}/mover`, { direcao: d }); carregar(); } catch (e) { alertaErro(e); } };
  const excluir = async (a: any) => {
    if (!(await confirmar(`Excluir a aula "${a.titulo}"?`, 'O vídeo enviado e o progresso dos alunos nesta aula são apagados.'))) return;
    try { await api.delete(`/academia/admin/aulas/${a.id}`); toast('Aula excluída'); carregar(); } catch (e) { alertaErro(e); }
  };
  const campo = (k: string, label: string, extra: any = {}) => <TextField fullWidth label={label} value={t[k] || ''} onChange={(e) => setT({ ...t, [k]: e.target.value })} {...extra} />;

  return (
    <Box>
      <Button startIcon={<ChevronLeft />} onClick={() => nav('/academia/gerenciar')} sx={{ mb: 1 }}>Gerenciar cursos</Button>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} justifyContent="space-between" alignItems="center" mb={3}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Typography variant="h4" fontWeight={700} fontSize={{ xs: 24, sm: 34 }}>{nova ? 'Nova trilha' : t.titulo}</Typography>
          {!nova && <Chip label={t.publicada ? 'Publicada' : 'Rascunho'} sx={{ bgcolor: t.publicada ? '#DCFCE7' : '#FEF3C7', color: t.publicada ? '#166534' : '#92400E', fontWeight: 600 }} />}
        </Stack>
        <Stack direction="row" spacing={1}>
          {!nova && <Button variant="outlined" startIcon={<VisibilityOutlined />} onClick={() => nav(`/academia/trilha/${id}`)}>Ver como aluno</Button>}
          <Button variant="contained" onClick={salvar}>{nova ? 'Criar trilha' : 'Salvar'}</Button>
        </Stack>
      </Stack>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card sx={{ p: 2.5 }}>
            <Box sx={{ height: 300, borderRadius: 2, mb: 2, bgcolor: t.cor, backgroundImage: t.capa_url ? `url(${t.capa_url})` : undefined, backgroundSize: 'cover', backgroundPosition: 'center',
              color: '#fff', display: 'grid', placeItems: 'center', textAlign: 'center', p: 2 }}>
              {!t.capa_url && <Typography sx={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontWeight: 700, fontSize: 24 }}>{t.titulo || 'Capa da trilha'}</Typography>}
            </Box>
            {capaEnvio !== null && <LinearProgress variant="determinate" value={capaEnvio} sx={{ mb: 1 }} />}
            <Stack spacing={1}>
              <BotaoArquivo aceita="image/jpeg,image/png,image/webp" rotulo={t.capa_url ? 'Trocar capa' : 'Enviar capa'} onArquivo={capa} disabled={capaEnvio !== null} />
              {t.capa_url && <Button color="error" onClick={() => setT({ ...t, capa_url: '' })}>Tirar capa</Button>}
              <Typography fontSize={13} color="text.secondary">Imagem em pé (3:4), JPG, PNG ou WEBP. Sem capa, usamos a cor abaixo com o título.</Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <input type="color" value={t.cor} onChange={(e) => setT({ ...t, cor: e.target.value })} style={{ width: 44, height: 36, border: 0, background: 'none' }} />
                <Typography fontSize={14}>Cor da trilha</Typography>
              </Stack>
            </Stack>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 9 }}>
          <Card sx={{ p: 3, mb: 3 }}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 8 }}>{campo('titulo', 'Título da trilha')}</Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Autocomplete freeSolo options={t.categorias || []} value={t.categoria || ''} onInputChange={(_, v) => setT((x: any) => ({ ...x, categoria: v }))}
                  renderInput={(p) => <TextField {...p} label="Categoria" placeholder="Escolha ou digite uma nova" />} />
              </Grid>
              <Grid size={12}>{campo('descricao', 'Descrição', { multiline: true, minRows: 3 })}</Grid>
              <Grid size={{ xs: 12, md: 4 }}>{campo('autor', 'Autor / professor')}</Grid>
              <Grid size={{ xs: 12, md: 8 }}>{campo('autor_bio', 'Sobre o autor', { placeholder: 'Ex.: Barbeiro há 15 anos, dono de 3 unidades' })}</Grid>
            </Grid>
            <Stack direction="row" spacing={3} mt={2} flexWrap="wrap" useFlexGap>
              <FormControlLabel control={<Switch checked={!!t.ao_vivo} onChange={(e) => setT({ ...t, ao_vivo: e.target.checked })} />} label="Gravação de ao vivo" />
              <FormControlLabel control={<Switch checked={!!t.avulso} onChange={(e) => setT({ ...t, avulso: e.target.checked })} />} label="Conteúdo avulso (fora das trilhas)" />
              {!dono && <FormControlLabel control={<Switch checked={!!t.bloqueada} onChange={(e) => setT({ ...t, bloqueada: e.target.checked })} />} label="Fora do plano (aparece com cadeado)" />}
            </Stack>
          </Card>

          {!nova && (
            <Card sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
                <Box><Typography fontWeight={700} fontSize={19}>Aulas</Typography>
                  <Typography color="text.secondary" fontSize={14}>{t.aulas.length} aulas · {relogio(t.aulas.reduce((s: number, a: any) => s + a.duracao_seg, 0))}</Typography></Box>
                <Button variant="contained" startIcon={<AddOutlined />} onClick={() => setAula({ titulo: '', modulo: t.aulas.at(-1)?.modulo || 'Módulo 1', duracao: '', video_url: '', material_url: '', resumo: '' })}>Nova aula</Button>
              </Stack>
              {!t.aulas.length && <Typography color="text.secondary" py={3} textAlign="center">Nenhuma aula. Clique em Nova aula e envie o vídeo.</Typography>}
              {t.aulas.map((a: any, i: number) => (
                <Stack key={a.id} direction="row" flexWrap={{ xs: 'wrap', sm: 'nowrap' }} useFlexGap spacing={{ xs: 1, sm: 2 }} alignItems="center" sx={{ py: 1.5, borderTop: '1px solid #F4F1EE' }}>
                  <Stack><IconButton size="small" disabled={i === 0} onClick={() => mover(a, -1)}><ArrowUpward fontSize="small" /></IconButton>
                    <IconButton size="small" disabled={i === t.aulas.length - 1} onClick={() => mover(a, 1)}><ArrowDownward fontSize="small" /></IconButton></Stack>
                  <Box sx={{ width: 34, height: 34, borderRadius: 17, border: '1px solid #E0D6CC', display: 'grid', placeItems: 'center', color: 'text.secondary', flexShrink: 0 }}>{i + 1}</Box>
                  <Box flex="1 1 140px">
                    <Typography fontWeight={600}>{a.titulo}</Typography>
                    <Typography fontSize={13} color="text.secondary">{a.modulo} · {relogio(a.duracao_seg)}{a.material_url ? ' · com material' : ''}</Typography>
                  </Box>
                  {a.video_url ? <Chip size="small" icon={<OndemandVideoOutlined />} label={a.video_url.startsWith('/api/') ? 'Vídeo enviado' : 'Link de vídeo'} color="success" variant="outlined" />
                    : <Chip size="small" label="Sem vídeo" sx={{ bgcolor: '#FEE2E2', color: '#B91C1C' }} />}
                  <IconButton onClick={() => setAula({ ...a, duracao: relogio(a.duracao_seg) })}><EditOutlined /></IconButton>
                  <IconButton onClick={() => excluir(a)}><DeleteOutline /></IconButton>
                </Stack>
              ))}
            </Card>
          )}
        </Grid>
      </Grid>
      {aula && <EditarAula trilha={Number(id)} aula={aula} modulos={[...new Set<string>(t.aulas.map((a: any) => a.modulo))]} onClose={() => setAula(null)} onSalvo={() => { setAula(null); carregar(); }} />}
    </Box>
  );
}

function EditarAula({ trilha, aula, modulos, onClose, onSalvo }: { trilha: number; aula: any; modulos: string[]; onClose: () => void; onSalvo: () => void }) {
  const [a, setA] = useState(aula);
  const [envio, setEnvio] = useState<{ nome: string; pct: number } | null>(null);
  const video = async (f: File) => {
    try {
      const dur = await duracaoVideo(f);
      setEnvio({ nome: `${f.name} (${mb(f.size)})`, pct: 0 });
      const url = await enviarArquivo(f, (pct) => setEnvio({ nome: `${f.name} (${mb(f.size)})`, pct }));
      setA((x: any) => ({ ...x, video_url: url, duracao: dur ? relogio(dur) : x.duracao, titulo: x.titulo || f.name.replace(/\.[^.]+$/, '') }));
      toast('Vídeo enviado');
    } catch (e) { alertaErro(e); } finally { setEnvio(null); }
  };
  const material = async (f: File) => {
    try { setEnvio({ nome: f.name, pct: 0 }); const url = await enviarArquivo(f, (pct) => setEnvio({ nome: f.name, pct })); setA((x: any) => ({ ...x, material_url: url })); toast('Material enviado'); }
    catch (e) { alertaErro(e); } finally { setEnvio(null); }
  };
  const salvar = async () => {
    const dados = { ...a, duracao_seg: lerDuracao(String(a.duracao || '')) };
    try {
      if (a.id) await api.put(`/academia/admin/aulas/${a.id}`, dados); else await api.post(`/academia/admin/trilhas/${trilha}/aulas`, dados);
      toast('Aula salva');
      onSalvo();
    } catch (e) { alertaErro(e); }
  };
  const enviado = (u: string) => u?.startsWith('/api/');
  return (
    <Dialog open onClose={envio ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle fontWeight={700}>{a.id ? 'Editar aula' : 'Nova aula'}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} mt={0}>
          <Grid size={12}>
            <Box sx={{ border: '2px dashed #E0D6CC', borderRadius: 2, p: 2.5, bgcolor: '#FCFAF8' }}>
              <Typography fontWeight={700} mb={1}>Vídeo da aula</Typography>
              {a.video_url && enviado(a.video_url) && <Box component="video" src={a.video_url} controls sx={{ width: '100%', maxHeight: 260, bgcolor: '#000', borderRadius: 1, mb: 1.5 }} />}
              {envio ? (
                <Box><Typography fontSize={14} mb={0.5}>Enviando {envio.nome}: {envio.pct}%</Typography><LinearProgress variant="determinate" value={envio.pct} /></Box>
              ) : (
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
                  <BotaoArquivo aceita="video/mp4,video/webm,video/quicktime,.m4v" rotulo={enviado(a.video_url) ? 'Trocar vídeo' : 'Enviar vídeo do computador'} onArquivo={video} />
                  <Typography color="text.secondary">ou</Typography>
                  <TextField size="small" fullWidth placeholder="Cole um link do YouTube, Vimeo ou .mp4 (https://...)" value={enviado(a.video_url) ? '' : a.video_url || ''}
                    onChange={(e) => setA({ ...a, video_url: e.target.value })} />
                </Stack>
              )}
              <Typography fontSize={13} color="text.secondary" mt={1}>MP4, WEBM ou MOV de até 2 GB. Ao enviar, a duração é preenchida sozinha.</Typography>
            </Box>
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}><TextField fullWidth label="Título da aula" value={a.titulo} onChange={(e) => setA({ ...a, titulo: e.target.value })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth label="Duração" placeholder="12:40 ou 1:05:30" value={a.duracao} onChange={(e) => setA({ ...a, duracao: e.target.value })} /></Grid>
          <Grid size={12}>
            <Autocomplete freeSolo options={modulos} value={a.modulo} onInputChange={(_, v) => setA((x: any) => ({ ...x, modulo: v }))}
              renderInput={(p) => <TextField {...p} label="Módulo" placeholder="Ex.: Primeira Temporada" />} />
          </Grid>
          <Grid size={12}><TextField fullWidth multiline minRows={2} label="Resumo da aula" value={a.resumo || ''} onChange={(e) => setA({ ...a, resumo: e.target.value })} /></Grid>
          <Grid size={12}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <BotaoArquivo aceita="application/pdf" rotulo={a.material_url ? 'Trocar material (PDF)' : 'Material de apoio (PDF)'} onArquivo={material} disabled={!!envio} />
              {a.material_url && <><Button href={a.material_url} target="_blank">Abrir</Button><Button color="error" onClick={() => setA({ ...a, material_url: '' })}>Tirar</Button></>}
            </Stack>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={!!envio}>Cancelar</Button><Button variant="contained" onClick={salvar} disabled={!!envio}>Salvar aula</Button></DialogActions>
    </Dialog>
  );
}
