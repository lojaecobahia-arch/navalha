import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box, Button, Card, Checkbox, Divider, FormControlLabel, Grid, IconButton, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material';
import PhotoCamera from '@mui/icons-material/PhotoCamera';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import AddBox from '@mui/icons-material/AddBox';
import HowToReg from '@mui/icons-material/HowToReg';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import Secao, { baixarCSV } from '../components/Secao';
import { BotaoFiltrar, BotaoNovo, COR, Opcoes, RodapeForm, TabelaRegistros, dataHoraBR } from '../components/Fin';
import { lerDinheiro } from '../financeiro';

// ───────────── utilidades ─────────────

async function enviarImagem(f: File, progresso?: (p: number) => void): Promise<string> {
  const r = await api.post('/marketing/arquivos', f, {
    params: { nome: f.name }, headers: { 'Content-Type': 'application/octet-stream' }, timeout: 0,
    onUploadProgress: (e) => progresso?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
  });
  return r.data.url;
}

/** Botão azul "Adicionar …" que envia a imagem e mostra a prévia. */
function CampoImagem({ rotulo, dica, valor, onChange, altura = 120 }: { rotulo: string; dica?: string; valor?: string | null; onChange: (u: string) => void; altura?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const escolher = async (f?: File) => {
    if (!f) return;
    try { setPct(0); onChange(await enviarImagem(f, setPct)); } catch (e) { alertaErro(e); } finally { setPct(null); }
  };
  return (
    <Stack alignItems="center" spacing={0.8}>
      {valor && <Box component="img" src={valor} sx={{ maxWidth: '100%', height: altura, objectFit: 'contain', borderRadius: 1, border: '1px solid #F3EFEB' }} />}
      <Button variant="contained" startIcon={<PhotoCamera />} onClick={() => ref.current?.click()} disabled={pct !== null}
        sx={{ bgcolor: COR.azul, textTransform: 'none', fontWeight: 600 }}>{valor ? rotulo.replace('Adicionar', 'Trocar') : rotulo}</Button>
      {pct !== null && <LinearProgress variant="determinate" value={pct} sx={{ width: 160 }} />}
      {dica && <Typography fontSize={13} color="text.secondary">{dica}</Typography>}
      {valor && <Button size="small" color="error" onClick={() => onChange('')}>Remover</Button>}
      <input ref={ref} hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
    </Stack>
  );
}

function useLista(url: string) {
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get(url).then((r) => setLinhas(r.data)).catch(alertaErro); }, [url]);
  useEffect(() => { carregar(); }, [carregar]);
  return [linhas, carregar] as const;
}

function useRegistro<T>(url: string | null, inicial: T) {
  const [d, setD] = useState<T>(inicial);
  useEffect(() => { if (url) api.get(url).then((r) => setD(r.data)).catch(alertaErro); }, [url]);
  return [d, setD] as const;
}

async function excluir(url: string, titulo: string, depois: () => void) {
  if (!(await confirmar(titulo, 'Esta ação não pode ser desfeita.'))) return;
  try { await api.delete(url); toast('Registro excluído'); depois(); } catch (e) { alertaErro(e); }
}

const miniatura = (u?: string | null) => (u ? <Box component="img" src={u} sx={{ height: 44, maxWidth: 120, objectFit: 'cover', borderRadius: 1 }} /> : '—');

// ───────────── Banners Painel Cliente ─────────────

export function BannersCliente() {
  const nav = useNavigate();
  const [linhas, carregar] = useLista('/marketing/banners');
  return (
    <Secao titulo="Registros Ativos" sub="Banners">
      <Box mb={3}><BotaoNovo onClick={() => nav('/marketing/banners/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros nomeCsv="banners.csv" carregar={carregar} linhas={linhas}
        colunas={[{ titulo: 'ID', valor: (b) => b.id, largura: 110 }, { titulo: 'Nome', valor: (b) => b.nome }, { titulo: 'Criado em', valor: (b) => dataHoraBR(b.criado_em) }]}
        opcoes={(b) => <Opcoes editar={() => nav(`/marketing/banners/editar/${b.id}`)} excluir={() => excluir(`/marketing/banners/${b.id}`, 'Excluir este banner?', carregar)} />} />
    </Secao>
  );
}

export function BannerClienteForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const [b, setB] = useRegistro<any>(id ? `/marketing/banners/${id}` : null, { nome: '', mobile_url: '', tablet_url: '', web_url: '', link: '' });
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (id) await api.put(`/marketing/banners/${id}`, b); else await api.post('/marketing/banners', b);
      toast('Banner salvo'); nav('/marketing/banners');
    } catch (er) { alertaErro(er); }
  };
  return (
    <form onSubmit={salvar}>
      <Secao titulo="Banner" sub="Aparece no app e no site de agendamento dos seus clientes.">
        <TextField fullWidth required label="Nome" value={b.nome} onChange={(e) => setB({ ...b, nome: e.target.value })} sx={{ mb: 3 }} />
        <Grid container spacing={3} mb={3}>
          {[['mobile_url', 'Adicionar banner mobile', 'Recomendado 350 x 220 pixels'], ['tablet_url', 'Adicionar banner tablet', 'Recomendado 640 x 220 pixels'],
            ['web_url', 'Adicionar banner web', 'Recomendado 780 x 220 pixels']].map(([k, r, d]) => (
            <Grid key={k} size={{ xs: 12, md: 4 }}><CampoImagem rotulo={r} dica={d} valor={b[k]} onChange={(u) => setB((x: any) => ({ ...x, [k]: u }))} /></Grid>
          ))}
        </Grid>
        <TextField fullWidth label="Link" value={b.link || ''} onChange={(e) => setB({ ...b, link: e.target.value })} helperText="https://www.site.com" />
      </Secao>
      <RodapeForm voltar={() => nav('/marketing/banners')} />
    </form>
  );
}

// ───────────── Clube do assinante › Banners ─────────────

export function ClubeBanners() {
  const nav = useNavigate();
  const [linhas, carregar] = useLista('/marketing/clube/banners');
  return (
    <Secao titulo="Registros Ativos" sub="Banners">
      <Box mb={3}><BotaoNovo onClick={() => nav('/marketing/clube/banners/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros nomeCsv="banners-clube.csv" carregar={carregar} linhas={linhas}
        colunas={[{ titulo: 'ID', valor: (b) => b.id, largura: 110 }, { titulo: 'Arquivo', valor: (b) => b.arquivo }, { titulo: 'Criado em', valor: (b) => dataHoraBR(b.criado_em) },
          { titulo: 'Imagem', valor: () => '', render: (b) => miniatura(b.imagem_url) }]}
        opcoes={(b) => <Opcoes editar={() => nav(`/marketing/clube/banners/editar/${b.id}`)} excluir={() => excluir(`/marketing/clube/banners/${b.id}`, 'Excluir este banner?', carregar)} />} />
    </Secao>
  );
}

export function ClubeBannerForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const [b, setB] = useRegistro<any>(id ? `/marketing/clube/banners/${id}` : null, { arquivo: '', imagem_url: '', link: '' });
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (id) await api.put(`/marketing/clube/banners/${id}`, b); else await api.post('/marketing/clube/banners', b);
      toast('Banner salvo'); nav('/marketing/clube/banners');
    } catch (er) { alertaErro(er); }
  };
  return (
    <form onSubmit={salvar}>
      <Secao titulo="Banner" sub="O banner deve ter 1340x640 de dimensão">
        <Box mb={3} sx={{ display: 'inline-block' }}>
          <CampoImagem rotulo="Adicionar banner" valor={b.imagem_url} altura={160}
            onChange={(u) => setB((x: any) => ({ ...x, imagem_url: u, arquivo: x.arquivo || (u ? `banner-${new Date().toISOString().slice(0, 10)}` : '') }))} />
        </Box>
        <TextField fullWidth label="Link" value={b.link || ''} onChange={(e) => setB({ ...b, link: e.target.value })} helperText="https://www.site.com" />
      </Secao>
      <RodapeForm voltar={() => nav('/marketing/clube/banners')} />
    </form>
  );
}

// ───────────── Clube do assinante › Empresas parceiras ─────────────

const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ');
const CATEGORIAS = ['Conveniência', 'Esportes', 'Gastronomia', 'Lazer', 'Limpeza', 'Saúde / Estética', 'Serviços', 'Vestuário'];
const cnpjF = (v: string) => v.replace(/\D/g, '').slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
const cepF = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const telF = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length > 10 ? d.replace(/^(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') : d.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, ''); };

export function EmpresasParceiras() {
  const nav = useNavigate();
  const [linhas, carregar] = useLista('/marketing/clube/parceiros');
  return (
    <Secao titulo="Registros Ativos" sub="Empresas parceiras">
      <Box mb={3}><BotaoNovo onClick={() => nav('/marketing/clube/parceiros/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros nomeCsv="empresas-parceiras.csv" carregar={carregar} linhas={linhas}
        colunas={[{ titulo: 'ID', valor: (p) => p.id, largura: 110 }, { titulo: 'Nome', valor: (p) => p.empresa }, { titulo: 'Criado em', valor: (p) => dataHoraBR(p.criado_em) },
          { titulo: 'Status', valor: (p) => (p.ativo ? 'Ativo' : 'Inativo'), render: (p) => <Typography sx={{ color: p.ativo ? COR.verde : COR.rosa, fontWeight: 600 }}>{p.ativo ? 'Ativo' : 'Inativo'}</Typography> }]}
        opcoes={(p) => <Opcoes editar={() => nav(`/marketing/clube/parceiros/editar/${p.id}`)} excluir={() => excluir(`/marketing/clube/parceiros/${p.id}`, `Excluir ${p.empresa}?`, carregar)} />} />
    </Secao>
  );
}

const PARCEIRO_VAZIO = { empresa: '', cnpj: '', email: '', telefone: '', cep: '', endereco: '', bairro: '', numero: '', complemento: '', estado: 'BA', categoria: '', cidade: '',
  destaque: true, ativo: true, site: '', facebook_usuario: '', facebook_link: '', instagram_usuario: '', instagram_link: '', logo_url: '', cupons: [] as any[] };
const CUPOM_VAZIO = { nome: '', codigo: '', expira_em: '', descricao: '', pct: '', imagem_url: '' };

export function EmpresaParceiraForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const [p, setP] = useRegistro<any>(id ? `/marketing/clube/parceiros/${id}` : null, PARCEIRO_VAZIO);
  const [cupom, setCupom] = useState<any>(CUPOM_VAZIO);
  const [usar, setUsar] = useState<any>(null);
  const campo = (k: string, label: string, req = true, fmt?: (v: string) => string, extra: any = {}) => (
    <TextField fullWidth required={req} label={label} value={fmt ? fmt(String(p[k] ?? '')) : (p[k] ?? '')} onChange={(e) => setP({ ...p, [k]: fmt ? fmt(e.target.value) : e.target.value })} {...extra} />
  );
  // Preenche endereço pelo CEP (ViaCEP) quando o CEP fica completo
  const buscarCep = async (v: string) => {
    const d = v.replace(/\D/g, '');
    if (d.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then((x) => x.json());
      if (!r.erro) setP((x: any) => ({ ...x, endereco: x.endereco || r.logradouro, bairro: x.bairro || r.bairro, cidade: x.cidade || r.localidade, estado: r.uf || x.estado }));
    } catch { /* sem internet: preenche à mão */ }
  };
  const addCupom = () => {
    for (const [k, n] of [['nome', 'o nome da promoção'], ['codigo', 'o código'], ['expira_em', 'a data de expiração'], ['descricao', 'a descrição'], ['pct', 'a porcentagem de desconto']])
      if (!String(cupom[k] || '').trim()) { toast(`Preencha ${n} do cupom.`, 'error'); return; }
    setP({ ...p, cupons: [...p.cupons, { ...cupom, codigo: cupom.codigo.toUpperCase() }] });
    setCupom(CUPOM_VAZIO);
  };
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (id) await api.put(`/marketing/clube/parceiros/${id}`, p); else await api.post('/marketing/clube/parceiros', p);
      toast('Empresa parceira salva'); nav('/marketing/clube/parceiros');
    } catch (er) { alertaErro(er); }
  };
  return (
    <form onSubmit={salvar}>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>{campo('empresa', 'Empresa')}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('cnpj', 'CNPJ', true, cnpjF)}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('email', 'Email', true, undefined, { type: 'email' })}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('telefone', 'Telefone', true, telF)}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('cep', 'CEP', true, cepF, { onBlur: (e: any) => buscarCep(e.target.value) })}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('endereco', 'Endereço')}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('bairro', 'Bairro')}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('numero', 'Número')}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('complemento', 'Complemento', false)}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth required label="Estado" value={p.estado} onChange={(e) => setP({ ...p, estado: e.target.value })}>{UFS.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}</TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth required label="Categoria" value={p.categoria} onChange={(e) => setP({ ...p, categoria: e.target.value })}>{CATEGORIAS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('cidade', 'Cidade')}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth label="Destaque" value={p.destaque ? 's' : 'n'} onChange={(e) => setP({ ...p, destaque: e.target.value === 's' })}><MenuItem value="s">Sim</MenuItem><MenuItem value="n">Não</MenuItem></TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth label="Status" value={p.ativo ? 'a' : 'i'} onChange={(e) => setP({ ...p, ativo: e.target.value === 'a' })}><MenuItem value="a">Ativo</MenuItem><MenuItem value="i">Inativo</MenuItem></TextField>
          </Grid>
        </Grid>
      </Secao>
      <Secao titulo="Redes Sociais" sub="Preencha com as redes sociais da sua empresa">
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>{campo('site', 'Site', false)}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('facebook_usuario', 'Usuário Facebook', false)}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('facebook_link', 'Link Facebook', false, undefined, { helperText: 'https://www.facebook.com/usuario' })}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('instagram_usuario', 'Usuário Instagram', false)}</Grid>
          <Grid size={{ xs: 12, md: 4 }}>{campo('instagram_link', 'Link Instagram', false, undefined, { helperText: 'https://www.instagram.com/usuario' })}</Grid>
        </Grid>
      </Secao>
      <Secao titulo="Logo" sub="A logo deve ter 1024x1024 de dimensão">
        <Box sx={{ display: 'inline-block' }}><CampoImagem rotulo="Adicionar logo" valor={p.logo_url} onChange={(u) => setP((x: any) => ({ ...x, logo_url: u }))} /></Box>
      </Secao>
      <Secao titulo="Cadastrar cupons" sub="Gerencie seus cupons">
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth label="Nome da promoção *" value={cupom.nome} onChange={(e) => setCupom({ ...cupom, nome: e.target.value })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth label="Código *" value={cupom.codigo} onChange={(e) => setCupom({ ...cupom, codigo: e.target.value.toUpperCase().replace(/\s/g, '') })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth type="date" label="Data de expiração *" value={cupom.expira_em} onChange={(e) => setCupom({ ...cupom, expira_em: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, md: 8 }}><TextField fullWidth label="Descrição *" value={cupom.descricao} onChange={(e) => setCupom({ ...cupom, descricao: e.target.value })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField fullWidth label="Porcentagem de desconto *" value={cupom.pct} onChange={(e) => setCupom({ ...cupom, pct: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} /></Grid>
        </Grid>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems="center" mt={3} spacing={2}>
          <CampoImagem rotulo="Adicionar promoção" dica="Recomendamos imagem com dimensões 1340x640" valor={cupom.imagem_url} onChange={(u) => setCupom((x: any) => ({ ...x, imagem_url: u }))} />
          <Button variant="contained" startIcon={<AddBox />} onClick={addCupom} sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, px: 3, py: 1.3 }}>Adicionar cupom</Button>
        </Stack>
      </Secao>
      <Secao titulo="Cupons cadastrados" sub="Gerencie seus cupons">
        {!p.cupons.length ? <Typography fontSize={20} color="text.secondary">Nenhum cupom adicionado!</Typography> : (
          <Table>
            <TableHead><TableRow>{['Promoção', 'Código', 'Expira em', 'Desconto', 'Descrição', ''].map((c) => <TableCell key={c} sx={{ fontWeight: 600 }}>{c}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {p.cupons.map((c: any, i: number) => (
                <TableRow key={c.id ?? `n${i}`}>
                  <TableCell><Stack direction="row" spacing={1.5} alignItems="center">{c.imagem_url && miniatura(c.imagem_url)}<span>{c.nome}</span></Stack></TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{c.codigo}</TableCell>
                  <TableCell>{dataBR(c.expira_em)}</TableCell>
                  <TableCell>{c.pct}%</TableCell>
                  <TableCell>{c.descricao}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {c.id && <Tooltip title="Registrar uso por um assinante"><IconButton onClick={() => setUsar(c)}><HowToReg /></IconButton></Tooltip>}
                    <Tooltip title="Remover cupom"><IconButton onClick={() => setP({ ...p, cupons: p.cupons.filter((_: any, j: number) => j !== i) })}><DeleteOutline /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {p.cupons.some((c: any) => !c.id) && <Typography fontSize={14} color="text.secondary" mt={2}>Os cupons novos só ficam gravados quando você clicar em Enviar.</Typography>}
      </Secao>
      <RodapeForm voltar={() => nav('/marketing/clube/parceiros')} />
      {usar && <RegistrarUso cupom={usar} onClose={() => setUsar(null)} />}
    </form>
  );
}

function RegistrarUso({ cupom, onClose }: { cupom: any; onClose: () => void }) {
  const [clientes, setClientes] = useState<any[]>([]);
  const [cli, setCli] = useState('');
  useEffect(() => { api.get('/relatorios/opcoes').then((r) => setClientes(r.data.clientes)).catch(alertaErro); }, []);
  const salvar = async () => {
    try { await api.post(`/marketing/clube/cupons/${cupom.id}/usos`, { cliente_id: Number(cli) }); toast('Uso do cupom registrado'); onClose(); } catch (e) { alertaErro(e); }
  };
  return (
    <Box sx={{ position: 'fixed', inset: 0, bgcolor: 'rgba(0,0,0,.4)', zIndex: 1300, display: 'grid', placeItems: 'center' }} onClick={onClose}>
      <Card sx={{ p: 3.5, width: 460, maxWidth: 'calc(100vw - 24px)' }} onClick={(e) => e.stopPropagation()}>
        <Typography variant="h6" fontWeight={600}>Registrar uso do cupom {cupom.codigo}</Typography>
        <Typography color="text.secondary" mb={2}>{cupom.nome} · {cupom.pct}% de desconto. Só assinantes com assinatura ativa podem usar.</Typography>
        <TextField select fullWidth label="Cliente" value={cli} onChange={(e) => setCli(e.target.value)}>
          {clientes.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.nome}</MenuItem>)}
        </TextField>
        <Stack direction="row" justifyContent="flex-end" spacing={1} mt={3}><Button onClick={onClose}>Cancelar</Button><Button variant="contained" disabled={!cli} onClick={salvar}>Registrar</Button></Stack>
      </Card>
    </Box>
  );
}

// ───────────── Clube do assinante › Utilização dos cupons ─────────────

export function UtilizacaoCupons() {
  const [parceiros] = useLista('/marketing/clube/parceiros');
  const [filtro, setFiltro] = useState('');
  const [res, setRes] = useState<any[] | null>(null);
  const filtrar = () => api.get('/marketing/clube/utilizacao', { params: { parceiro: filtro || undefined } }).then((r) => setRes(r.data)).catch(alertaErro);
  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Stack direction="row" spacing={2} alignItems="center">
          <TextField select fullWidth label="Empresa Parceira" value={filtro} onChange={(e) => setFiltro(e.target.value)} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            <MenuItem value="">Todos</MenuItem>{parceiros.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.empresa}</MenuItem>)}
          </TextField>
          <BotaoFiltrar onClick={filtrar} />
        </Stack>
      </Secao>
      <Secao titulo="Resultados" acoes={res?.length ? <Button onClick={() => baixarCSV('utilizacao-cupons.csv', ['Data', 'Cliente', 'Empresa parceira', 'Promoção', 'Código', 'Desconto', 'Registrado por'],
        res.map((u) => [dataHoraBR(u.usado_em), u.cliente, u.parceiro, u.promocao, u.codigo, `${u.pct}%`, u.usuario || '']))}>CSV</Button> : undefined}>
        {!res?.length ? <Typography textAlign="center" fontSize={22} color="text.secondary">Nenhum resultado!</Typography> : (
          <>
            <Typography color="text.secondary" mb={2}>{res.length} {res.length === 1 ? 'cupom usado' : 'cupons usados'} por {new Set(res.map((u) => u.cliente)).size} assinantes.</Typography>
            <Table>
              <TableHead><TableRow>{['Data', 'Cliente', 'Empresa parceira', 'Promoção', 'Código', 'Desconto', 'Registrado por'].map((c) => <TableCell key={c} sx={{ fontWeight: 600 }}>{c}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {res.map((u) => (
                  <TableRow key={u.id} hover>
                    <TableCell>{dataHoraBR(u.usado_em)}</TableCell><TableCell>{u.cliente}</TableCell><TableCell>{u.parceiro}</TableCell><TableCell>{u.promocao}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{u.codigo}</TableCell><TableCell>{u.pct}%</TableCell><TableCell>{u.usuario || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </Secao>
    </Box>
  );
}

// ───────────── Configurações de WhatsApp ─────────────

const TAGS: [string, [string, string][]][] = [
  ['Tags universais', [['#nome_cliente', 'Nome do cliente que efetuou o agendamento'], ['#cliente_primeiro_nome', 'Primeiro nome do cliente que efetuou o agendamento'],
    ['#email', 'Email do cliente'], ['#telefone_empresa', 'Telefone da empresa'], ['#nome_empresa', 'Nome fantasia da empresa']]],
  ['Tags para mensagem de confirmação de agendamento', [['#nome_profissional', 'Nome do profissional'], ['#profissional_primeiro_nome', 'Primeiro nome do profissional'],
    ['#data', 'Data do agendamento'], ['#hora', 'Hora do agendamento']]],
  ['Tags para mensagem de plano pré-aprovado', [['#plano_nome', 'Nome do plano']]],
];

function previa(t: string, empresa: string) {
  const agora = new Date();
  const d: Record<string, string> = { nome_cliente: 'Cliente Nome Sobrenome', cliente_primeiro_nome: 'Cliente', email: 'cliente@email.com', telefone_empresa: '(71) 99999-0000',
    nome_empresa: empresa, nome_profissional: 'Profissional Nome Sobrenome', profissional_primeiro_nome: 'Profissional',
    data: agora.toLocaleDateString('pt-BR'), hora: agora.toTimeString().slice(0, 5), plano_nome: 'Plano' };
  return t.replace(/#([a-z_]+)/g, (m, k) => d[k] ?? m);
}

function Previa({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ bgcolor: '#EEEAE5', borderRadius: 1, p: 3, mt: 3, textAlign: 'center' }}>
      <Typography fontWeight={600} mb={2}>Sua mensagem aparecerá assim:</Typography>
      {children}
    </Box>
  );
}

export function ConfigWhatsApp() {
  const nav = useNavigate();
  const [m, setM] = useState<any>(null);
  useEffect(() => { api.get('/marketing/whatsapp').then((r) => setM(r.data)).catch(alertaErro); }, []);
  if (!m) return null;
  const salvar = async () => { try { await api.put('/marketing/whatsapp', m); toast('Mensagens salvas'); } catch (e) { alertaErro(e); } };
  const info = <Tooltip title="Use as tags de Dados Dinâmicos no fim da página: elas viram os dados reais na hora do envio."><InfoOutlined fontSize="small" sx={{ verticalAlign: 'middle' }} /></Tooltip>;
  const caixa = (k: string) => <TextField fullWidth required multiline minRows={2} label="Mensagem" value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} />;
  return (
    <Box>
      <Secao titulo="Confirmação de agendamento" sub="Preencha todos os campos obrigatórios." acoes={info}>
        {caixa('confirmacao')}
        <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={!!m.confirmacao_link} onChange={(e) => setM({ ...m, confirmacao_link: e.target.checked })} />} label="Enviar link de confirmação?" />
        <Previa>
          <Typography>{previa(m.confirmacao, m.empresa)}</Typography>
          {m.confirmacao_link && <Typography fontWeight={700} mt={2}>https://link-confirmacao-navalha</Typography>}
        </Previa>
      </Secao>
      <Secao titulo="Link de plano pré aprovado" acoes={info}>
        {caixa('pre_aprovado')}
        <Previa><Typography>{previa(m.pre_aprovado, m.empresa)}</Typography><Typography fontWeight={700} mt={2}>https://link-adicionar-cartao-navalha</Typography></Previa>
      </Secao>
      <Secao titulo="Mensagem de aniversário" sub="Preencha todos os campos obrigatórios.">
        {caixa('aniversario')}
        <Previa><Typography>{previa(m.aniversario, m.empresa)}</Typography></Previa>
      </Secao>
      <Secao titulo="Dados Dinâmicos">
        {TAGS.map(([t, lista]) => (
          <Box key={t} mb={2.5}>
            <Typography fontWeight={600} mb={1}>{t}</Typography>
            {lista.map(([tag, d]) => <Typography key={tag} color="text.secondary" mb={0.5}><b>{tag}</b> - {d}</Typography>)}
          </Box>
        ))}
      </Secao>
      <RodapeForm voltar={() => nav(-1)} textoEnviar="Salvar" onEnviar={salvar} />
    </Box>
  );
}

// ───────────── Promoções › Serviços ─────────────

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];

export function PromocoesServico() {
  const nav = useNavigate();
  const [linhas, carregar] = useLista('/marketing/promocoes');
  return (
    <Secao titulo="Registros Ativos" sub="Promoções de serviços do sistema.">
      <Box mb={3}><BotaoNovo onClick={() => nav('/marketing/promocoes/servicos/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros nomeCsv="promocoes-servicos.csv" carregar={carregar} linhas={linhas}
        colunas={[{ titulo: 'ID', valor: (p) => p.id, largura: 90 }, { titulo: 'Serviço', valor: (p) => p.servico },
          { titulo: 'Valor do desconto', valor: (p) => brl(p.valor_desconto) }, { titulo: 'Início', valor: (p) => dataBR(p.inicio) },
          { titulo: 'Fim', valor: (p) => (p.fim ? dataBR(p.fim) : 'Indeterminado') },
          { titulo: 'Dias', valor: (p) => ORDEM_DIAS.filter((d) => p.dias.includes(d)).map((d) => DIAS[d].slice(0, 3)).join(', ') }]}
        opcoes={(p) => <Opcoes editar={() => nav(`/marketing/promocoes/servicos/editar/${p.id}`)} excluir={() => excluir(`/marketing/promocoes/${p.id}`, 'Excluir esta promoção?', carregar)} />} />
    </Secao>
  );
}

export function PromocaoServicoForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const hoje = new Date().toISOString().slice(0, 10);
  const [p, setP] = useState<any>({ servico_id: '', valor: '', inicio: hoje, fim: '', indeterminado: false, dias: [] as number[] });
  const [servicos, setServicos] = useState<any[]>([]);
  useEffect(() => { api.get('/relatorios/opcoes').then((r) => setServicos(r.data.servicos)).catch(alertaErro); }, []);
  useEffect(() => {
    if (id) api.get(`/marketing/promocoes/${id}`).then(({ data }) => setP({ servico_id: String(data.servico_id), valor: brl(data.valor_desconto), inicio: data.inicio, fim: data.fim || '',
      indeterminado: !data.fim, dias: data.dias })).catch(alertaErro);
  }, [id]);
  const sv = servicos.find((s) => String(s.id) === p.servico_id);
  const desconto = lerDinheiro(p.valor);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const dados = { servico_id: Number(p.servico_id), valor_desconto: desconto, inicio: p.inicio, fim: p.fim, indeterminado: p.indeterminado, dias: p.dias };
    try {
      if (id) await api.put(`/marketing/promocoes/${id}`, dados); else await api.post('/marketing/promocoes', dados);
      toast('Promoção salva'); nav('/marketing/promocoes/servicos');
    } catch (er) { alertaErro(er); }
  };
  return (
    <form onSubmit={salvar}>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3} alignItems="center">
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField select fullWidth required label="Serviço" value={p.servico_id} onChange={(e) => setP({ ...p, servico_id: e.target.value })}>
              {servicos.map((s) => <MenuItem key={s.id} value={String(s.id)}>{s.nome}{s.preco ? ` · ${brl(s.preco)}` : ''}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth required label="Valor do desconto" value={p.valor} onChange={(e) => setP({ ...p, valor: brl(lerDinheiro(e.target.value)) })}
              helperText={sv?.preco && desconto ? `O serviço sai por ${brl(Math.max(0, sv.preco - desconto))} nos dias da promoção.` : ' '} />
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}><TextField fullWidth required type="date" label="Início" value={p.inicio} onChange={(e) => setP({ ...p, inicio: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, md: 5 }}><TextField fullWidth type="date" label="Fim" disabled={p.indeterminado} value={p.fim} onChange={(e) => setP({ ...p, fim: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, md: 2 }}><FormControlLabel control={<Checkbox checked={p.indeterminado} onChange={(e) => setP({ ...p, indeterminado: e.target.checked, fim: '' })} />} label="Indeterminado" /></Grid>
        </Grid>
      </Secao>
      <Secao titulo="Dias de vigência" sub="Dias adicionados.">
        <Stack>
          {ORDEM_DIAS.map((d) => (
            <FormControlLabel key={d} label={DIAS[d]} control={<Checkbox checked={p.dias.includes(d)}
              onChange={(e) => setP({ ...p, dias: e.target.checked ? [...p.dias, d] : p.dias.filter((x: number) => x !== d) })} />} />
          ))}
        </Stack>
        <Typography fontSize={14} color="text.secondary" mt={1}>Nos dias marcados, o desconto entra sozinho quando o serviço é lançado na comanda.</Typography>
      </Secao>
      <RodapeForm voltar={() => nav('/marketing/promocoes/servicos')} />
    </form>
  );
}
