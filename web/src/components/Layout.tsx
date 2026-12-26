import { useEffect, useState, type ReactNode } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Avatar, Box, Breadcrumbs, Button, Chip, Dialog, DialogContent, Divider, Drawer, Collapse, IconButton, Link, List, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem,
  Stack, Switch, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import KeyboardDoubleArrowLeft from '@mui/icons-material/KeyboardDoubleArrowLeft';
import KeyboardDoubleArrowRight from '@mui/icons-material/KeyboardDoubleArrowRight';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ExpandLess from '@mui/icons-material/ExpandLess';
import LockOutlined from '@mui/icons-material/LockOutlined';
import CardGiftcardOutlined from '@mui/icons-material/CardGiftcardOutlined';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import ContentCut from '@mui/icons-material/ContentCut';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import { NOME_PLANO, alternarVerComoCliente, liberado, nomePlano, usePlano, verComoCliente } from '../plano';
import { MENU, contem, localizar, type Aviso, type ItemMenu } from '../menu';
import { alternarSidebar, useAppDispatch, useAppSelector } from '../store';
import { api, dataBR, iniciais, sairDaConta, socket, toast } from '../api';
import AccountCircleOutlined from '@mui/icons-material/AccountCircleOutlined';
import ChevronRight from '@mui/icons-material/ChevronRight';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import Logout from '@mui/icons-material/Logout';
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { CHAVE_APARENCIA, FAIXA_POSTE, MARCA, lerAparencia } from '../theme';

const TXT = '#EDE3D3', TXT2 = '#A89A89', ATIVO = 'rgba(var(--nv-destaque-rgb),.16)';

const LARG = 300;

/** Aviso de item que ainda não faz parte do plano (ou que está chegando). */
export function AvisoPlano({ titulo, aviso, onClose }: { titulo: string; aviso: Aviso | null; onClose: () => void }) {
  const nav = useNavigate();
  return (
    <Dialog open={!!aviso} onClose={onClose} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: 4 } } }}>
      {aviso && (
        <DialogContent sx={{ p: 4 }}>
          <Box sx={{ width: 52, height: 52, borderRadius: '50%', bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center', mb: 2 }}>
            <LockOutlined />
          </Box>
          <Typography variant="h5" fontWeight={700}>{titulo}</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>{aviso.descricao}</Typography>
          <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.5, color: 'primary.main', textTransform: 'uppercase', mb: 1 }}>{aviso.plano}</Typography>
          <Stack spacing={1} sx={{ mb: 3 }}>
            {aviso.itens.map((i) => (
              <Stack key={i} direction="row" spacing={1} alignItems="center">
                <CheckCircleOutline sx={{ fontSize: 20, color: '#16A34A' }} /><Typography>{i}</Typography>
              </Stack>
            ))}
          </Stack>
          <Stack spacing={1}>
            {aviso.comercial && <Button variant="contained" size="large" onClick={() => { onClose(); nav('/empresa/meu-plano'); }}>Ver planos</Button>}
            <Button variant={aviso.comercial ? 'text' : 'contained'} size="large" onClick={onClose}>Fechar</Button>
          </Stack>
        </DialogContent>
      )}
    </Dialog>
  );
}

function Logo({ curto }: { curto?: boolean }) {
  return (
    <Stack direction="row" alignItems="center" spacing={1.5}>
      <Box sx={{ position: 'relative', width: 16, height: 40, borderRadius: '8px', background: FAIXA_POSTE, border: `2px solid ${MARCA.latao}`, boxShadow: '0 0 0 2px #1E1915' }}>
        <Box sx={{ position: 'absolute', left: -4, right: -4, top: -6, height: 6, borderRadius: '6px 6px 2px 2px', bgcolor: MARCA.latao }} />
        <Box sx={{ position: 'absolute', left: -4, right: -4, bottom: -6, height: 6, borderRadius: '2px 2px 6px 6px', bgcolor: MARCA.latao }} />
      </Box>
      {!curto && (
        <Box>
          <Typography sx={{ fontFamily: MARCA.serif, fontWeight: 700, fontSize: 25, lineHeight: 1, color: '#F7EEDF' }}>Navalha</Typography>
          <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: 3.2, color: MARCA.latao, mt: 0.5 }}>BARBEARIA · GESTÃO</Typography>
        </Box>
      )}
    </Stack>
  );
}

/** Itens de segundo nível em diante (sem ícone), com recuo e linha à esquerda. */
function SubItens({ itens }: { itens: ItemMenu[] }) {
  return (
    <List disablePadding sx={{ ml: 5, borderLeft: '1px dashed rgba(var(--nv-destaque-rgb),.35)', pl: 1, mr: 1.5 }}>
      {itens.map((f) => <SubItem key={f.titulo} item={f} />)}
    </List>
  );
}

function SubItem({ item }: { item: ItemMenu }) {
  const { pathname } = useLocation();
  const dentro = contem(item, pathname);
  const [aberto, setAberto] = useState(dentro);
  useEffect(() => { if (dentro) setAberto(true); }, [dentro]);
  if (!item.filhos) {
    return (
      <ListItemButton component={RouterLink} to={item.path!}
        sx={{ borderRadius: 1.5, py: 0.7, color: TXT2, '&:hover': { bgcolor: 'rgba(255,255,255,.05)', color: TXT }, ...(dentro && { bgcolor: ATIVO, color: '#F1D79C' }) }}>
        <ListItemText primary={item.titulo} slotProps={{ primary: { fontSize: 15, fontWeight: dentro ? 700 : 500 } }} />
      </ListItemButton>
    );
  }
  return (
    <>
      <ListItemButton onClick={() => setAberto(!aberto)} sx={{ borderRadius: 1.5, py: 0.7, color: dentro ? TXT : TXT2, '&:hover': { bgcolor: 'rgba(255,255,255,.05)' } }}>
        <ListItemText primary={item.titulo} slotProps={{ primary: { fontSize: 16, fontWeight: dentro ? 600 : 400 } }} />
        {aberto ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
      </ListItemButton>
      <Collapse in={aberto}><Box sx={{ ml: -4 }}><SubItens itens={item.filhos} /></Box></Collapse>
    </>
  );
}

function Item({ item, curto, avisar }: { item: ItemMenu; curto: boolean; avisar: (i: ItemMenu) => void }) {
  const { pathname } = useLocation();
  const plano = usePlano();
  const travado = !!item.modulo && !liberado(plano, item.modulo);
  const mod = plano?.modulos.find((m) => m.chave === item.modulo);
  const avisoEf: Aviso | undefined = travado
    ? (item.aviso || { descricao: mod?.descricao || 'Este recurso não está no seu plano.', plano: NOME_PLANO[mod?.plano || ''] || 'Add-on', itens: [], comercial: true })
    : item.modulo ? undefined : item.aviso;
  const ativoFilho = !!item.filhos && contem(item, pathname);
  const [aberto, setAberto] = useState(ativoFilho);
  useEffect(() => { if (ativoFilho) setAberto(true); }, [ativoFilho]);
  const ativo = item.path === pathname || ativoFilho;

  const corpo = (
    <ListItemButton
      component={item.filhos || item.bloqueado || avisoEf ? 'div' : RouterLink}
      {...(!item.filhos && !item.bloqueado && !avisoEf ? { to: item.path } : {})}
      onClick={() => (avisoEf ? avisar({ ...item, aviso: avisoEf }) : item.filhos && setAberto(!aberto))}
      sx={{ borderRadius: 1.5, mx: 1.5, mb: 0.25, py: 0.9, color: TXT, '&:hover': { bgcolor: 'rgba(255,255,255,.06)' }, ...(ativo && !item.filhos && { bgcolor: ATIVO, color: '#F1D79C', boxShadow: `inset 3px 0 0 ${MARCA.latao}`, '& svg': { color: MARCA.latao } }), ...(ativo && item.filhos && { '& .MuiListItemIcon-root svg': { color: MARCA.latao } }) }}
    >
      <ListItemIcon sx={{ minWidth: 40, color: '#BFB2A2' }}>{item.icone}</ListItemIcon>
      {!curto && (
        <>
          <ListItemText primary={item.titulo} slotProps={{ primary: { fontSize: 16, fontWeight: ativo ? 700 : 500 } }} />
          {(item.bloqueado || travado) && <LockOutlined sx={{ fontSize: 17, color: '#8C7F70' }} />}
          {item.selo && <Chip size="small" label={item.selo} sx={{ bgcolor: 'rgba(var(--nv-destaque-rgb),.18)', color: '#E9CF95', height: 22, fontSize: 11 }} />}
          {item.filhos && (aberto ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />)}
        </>
      )}
    </ListItemButton>
  );

  return (
    <>
      {curto ? <Tooltip title={item.titulo} placement="right">{corpo}</Tooltip> : corpo}
      {item.filhos && !curto && !avisoEf && <Collapse in={aberto}><SubItens itens={item.filhos} /></Collapse>}
    </>
  );
}

/** Quanto falta do teste grátis ou, perto do fim, do plano pago. */
function AvisoPrazo({ empresa }: { empresa: any }) {
  let texto = '';
  if (empresa.status === 'teste') {
    const h = Math.ceil((Date.parse(empresa.teste_ate) - Date.now()) / 3_600_000);
    texto = h > 1 ? `Teste grátis: faltam ${h} horas.` : 'Teste grátis: falta menos de 1 hora.';
  } else if (empresa.pago_ate && Date.parse(empresa.pago_ate) - Date.now() < 5 * 86_400_000) texto = `Seu plano vai até ${dataBR(empresa.pago_ate)}. Renove para não parar.`;
  if (!texto) return null;
  return (
    <Stack direction="row" alignItems="center" className="nao-inverter" justifyContent="center" flexWrap="wrap" gap={2} sx={{ px: 4, py: 1, bgcolor: MARCA.cafe, color: '#F7EEDF' }}>
      <Typography fontWeight={700}>{texto}</Typography>
      <Button size="small" variant="contained" component={RouterLink} to="/empresa/meu-plano#planos">{empresa.status === 'teste' ? 'Escolher plano' : 'Renovar'}</Button>
    </Stack>
  );
}

/** Linha do menu do usuário: ícone, título e explicação. */
function ItemUsuario({ icone, titulo, sub, fim, onClick }: { icone: ReactNode; titulo: string; sub: string; fim?: ReactNode; onClick: () => void }) {
  return (
    <MenuItem onClick={onClick} sx={{ py: 1.2, px: 2 }}>
      <Box sx={{ width: 40, height: 40, borderRadius: 1.5, mr: 1.5, display: 'grid', placeItems: 'center', bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main' }}>{icone}</Box>
      <Box flex={1}><Typography fontWeight={700} fontSize={15}>{titulo}</Typography><Typography fontSize={13} color="text.secondary">{sub}</Typography></Box>
      {fim ?? <ChevronRight fontSize="small" color="disabled" />}
    </MenuItem>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  // No celular e no tablet o menu fica escondido e abre por cima da tela
  const cel = useMediaQuery('(max-width:899.95px)');
  const [menuCel, setMenuCel] = useState(false);
  // Notebook pequeno: só os ícones; ao tocar, o menu inteiro abre por cima
  const medio = useMediaQuery('(max-width:1199.95px)') && !cel;
  const recolhido = useAppSelector((s) => s.ui.sidebarRecolhida) || medio;
  const user = useAppSelector((s) => s.auth.user);
  const dispatch = useAppDispatch();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [secoes, setSecoes] = useState<Record<string, boolean>>({});
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [aviso, setAviso] = useState<ItemMenu | null>(null);
  const [escuro, setEscuro] = useState(() => localStorage.getItem('navalha_escuro') === '1');
  useEffect(() => {
    localStorage.setItem('navalha_escuro', escuro ? '1' : '0');
    document.documentElement.classList.toggle('escuro', escuro);
    return () => document.documentElement.classList.remove('escuro'); // login e totem ficam claros
  }, [escuro]);
  useEffect(() => {
    if (!user?.notificacoes) return;
    const avisar = (d: any) => {
      if (!d?.novo || d.por === user.id) return;
      toast(`Novo agendamento: ${d.novo}`, 'info');
      // No Android o navegador só aceita notificação por service worker: lá fica o aviso na tela.
      try { if (document.hidden && Notification.permission === 'granted') new Notification('Novo agendamento', { body: d.novo }); } catch { /* sem suporte */ }
    };
    socket.on('agenda:alterada', avisar);
    return () => { socket.off('agenda:alterada', avisar); };
  }, [user?.notificacoes, user?.id]);
  const irPara = (p: string) => { setAnchor(null); nav(p); };
  const plano = usePlano();
  const trilha = pathname === '/' ? ['Visão do Dono'] : localizar(pathname);
  const larg = recolhido ? 88 : LARG;
  // Aplica o tema salvo pela barbearia (por exemplo, escolhido em outro computador).
  useEffect(() => {
    api.get('/empresa/aparencia').then((r) => {
      const a = lerAparencia();
      if (r.data && (r.data.tema !== a.tema || (r.data.botao || null) !== a.botao)) {
        localStorage.setItem(CHAVE_APARENCIA, JSON.stringify(r.data));
        window.location.reload();
      }
    }).catch(() => {});
  }, []);

  const menu = (gaveta: boolean) => { const curto = recolhido && !gaveta; return (
    <Box component="nav" onClick={(e) => { if ((e.target as Element).closest('a')) setMenuCel(false); else if (medio && !gaveta) setMenuCel(true); }} className="nao-inverter" sx={{ width: curto ? 88 : LARG, flexShrink: 0, bgcolor: MARCA.cafe, color: TXT, backgroundImage: 'radial-gradient(120% 60% at 0% 0%, rgba(var(--nv-destaque-rgb),.10), transparent 60%)', borderRight: '1px solid #000', ...(gaveta ? { height: '100%', maxWidth: '86vw' } : { position: 'fixed', top: 0, bottom: 0 }), display: 'flex', flexDirection: 'column', transition: 'width .2s' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 3, height: 90, borderBottom: '1px solid rgba(255,255,255,.07)' }}>
        <Link component={RouterLink} to="/" underline="none" color="inherit"><Logo curto={curto} /></Link>
        <IconButton onClick={(e) => { if (gaveta) { e.stopPropagation(); setMenuCel(false); } else if (!medio) dispatch(alternarSidebar()); }} aria-label={gaveta ? 'Fechar menu' : curto ? 'Abrir menu' : 'Recolher menu'} size="small" sx={{ color: TXT2 }}>
          {curto ? <KeyboardDoubleArrowRight /> : <KeyboardDoubleArrowLeft />}
        </IconButton>
      </Stack>
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1.5, scrollbarWidth: 'thin', scrollbarColor: '#5A4A3A transparent' }}>
        {!curto && (
          <ListItemButton component={RouterLink} to="/marketing/indicacoes" sx={{ mx: 1.5, borderRadius: 1.5, mb: 1, border: '1px solid rgba(var(--nv-destaque-rgb),.25)', '&:hover': { bgcolor: 'rgba(var(--nv-destaque-rgb),.08)' } }}>
            <Box sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: MARCA.latao, color: MARCA.cafe, display: 'grid', placeItems: 'center', mr: 1.5 }}>
              <CardGiftcardOutlined fontSize="small" />
            </Box>
            <ListItemText primary="Indique e ganhe" secondary="Indique e ganhe créditos" slotProps={{ primary: { fontWeight: 700, color: '#F7EEDF' }, secondary: { color: TXT2 } }} />
          </ListItemButton>
        )}
        {MENU.map((s) => {
          const fechada = secoes[s.titulo];
          return (
            <Box key={s.titulo} sx={{ mb: 1 }}>
              {!s.titulo && <Divider sx={{ mx: 2, mb: 1.5, borderColor: 'rgba(255,255,255,.08)' }} />}
              {!curto && s.titulo && (
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 3.5, py: 1.5, cursor: 'pointer' }}
                  onClick={() => setSecoes({ ...secoes, [s.titulo]: !fechada })}>
                  <Stack direction="row" alignItems="center" spacing={1}><Box sx={{ width: 14, height: 2, bgcolor: MARCA.latao }} /><Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 2.4, color: MARCA.latao, textTransform: 'uppercase' }}>{s.titulo}</Typography></Stack>
                  {fechada ? <ExpandMore fontSize="small" sx={{ color: '#8C7F70' }} /> : <ExpandLess fontSize="small" sx={{ color: '#8C7F70' }} />}
                </Stack>
              )}
              <Collapse in={!fechada || curto}>
                <List disablePadding>{s.itens.filter((i) => !i.soCriador || plano?.criador).map((i) => <Item key={i.titulo} item={i} curto={curto} avisar={setAviso} />)}</List>
              </Collapse>
            </Box>
          );
        })}
      </Box>
      {!curto && (
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ m: 2, p: 1.5, borderRadius: 1.5, bgcolor: MARCA.cafe2, border: '1px solid rgba(var(--nv-destaque-rgb),.35)' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <WorkspacePremiumOutlined fontSize="small" sx={{ color: MARCA.latao }} />
            <Typography fontWeight={700} sx={{ color: '#F7EEDF' }}>{plano?.criador && !verComoCliente() ? 'Criador' : nomePlano(plano)}</Typography>
          </Stack>
          <Link component={RouterLink} to={plano?.criador && !verComoCliente() ? '/plataforma' : '/empresa/meu-plano'} underline="none" fontWeight={700} sx={{ color: MARCA.latao }}>
            {plano?.criador && !verComoCliente() ? 'Plataforma' : 'Ver planos'}</Link>
        </Stack>
      )}
    </Box>
  ); };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {!cel && menu(false)}
      {(cel || medio) && <Drawer open={menuCel} onClose={() => setMenuCel(false)}>{menu(true)}</Drawer>}

      <Box sx={{ flex: 1, ml: cel ? 0 : `${larg}px`, minWidth: 0, transition: 'margin .2s' }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between"
          sx={{ height: { xs: 64, md: 78 }, px: { xs: 1.5, md: 4 }, bgcolor: 'rgba(255,253,249,.92)', backdropFilter: 'blur(6px)', borderBottom: `1px solid ${MARCA.borda}`, position: 'sticky', top: 0, zIndex: 10, '&::before': { content: '""', position: 'absolute', left: 0, right: 0, top: 0, height: 4, background: FAIXA_POSTE } }}>
          {cel && <IconButton onClick={() => setMenuCel(true)} aria-label="Abrir menu" sx={{ color: 'text.primary', mr: 0.5 }}><MenuIcon /></IconButton>}
          <Breadcrumbs sx={{ flex: 1, minWidth: 0 }}>
            {(cel ? trilha.slice(-1) : trilha).map((t, i, l) => { const ultimo = i === l.length - 1; return (
              <Typography key={t} sx={{ fontSize: ultimo ? { xs: 18, md: 21 } : 16, fontFamily: ultimo ? MARCA.serif : undefined, fontWeight: ultimo ? 700 : 500, color: ultimo ? 'text.primary' : 'text.secondary' }}>{t}</Typography>
            ); })}
          </Breadcrumbs>
          <Stack direction="row" alignItems="center" spacing={1.5} sx={{ cursor: 'pointer' }} onClick={(e) => setAnchor(e.currentTarget)}>
            <Avatar className="nao-inverter" src={user?.foto || undefined} sx={{ bgcolor: MARCA.cafe, color: MARCA.latao, fontWeight: 800, border: `2px solid ${MARCA.latao}` }}>{iniciais(user?.nome || '?')}</Avatar>
            <Typography fontWeight={600} fontSize={17} display={{ xs: 'none', sm: 'block' }}>{user?.nome}</Typography>
            <ExpandMore />
          </Stack>
          <AvisoPlano titulo={aviso?.titulo || ''} aviso={aviso?.aviso || null} onClose={() => setAviso(null)} />
          <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { width: 320, borderRadius: 3, mt: 1 } } }}>
            <Stack component="li" direction="row" spacing={1.5} alignItems="center" sx={{ px: 2, py: 1.5 }}>
              <Avatar className="nao-inverter" src={user?.foto || undefined} sx={{ width: 48, height: 48, bgcolor: MARCA.cafe, color: MARCA.latao, fontWeight: 800 }}>{iniciais(user?.nome || '?')}</Avatar>
              <Box minWidth={0}><Typography fontWeight={700} noWrap>{user?.nome}</Typography><Typography fontSize={13} color="text.secondary" noWrap>{user?.email}</Typography></Box>
            </Stack>
            <Divider component="li" />
            <ItemUsuario icone={<AccountCircleOutlined />} titulo="Meu Perfil" sub="Atualize suas informações" onClick={() => irPara('/usuario/editar')} />
            <ItemUsuario icone={<VerifiedUserOutlined />} titulo="Segurança" sub="Senha e acesso à conta" onClick={() => irPara('/seguranca')} />
            <ItemUsuario icone={<DarkModeOutlined />} titulo="Modo escuro" sub="Aparência do painel" onClick={() => setEscuro(!escuro)}
              fim={<Switch checked={escuro} tabIndex={-1} slotProps={{ input: { 'aria-label': 'Modo escuro' } }} />} />
            {plano?.criador && <ItemUsuario icone={<VisibilityOutlined />} titulo={verComoCliente() ? 'Ver tudo' : 'Ver como a barbearia'} sub={verComoCliente() ? 'Voltar à visão de criador' : 'Painel com as travas do plano'}
              onClick={() => { setAnchor(null); alternarVerComoCliente(); }} />}
            <Divider component="li" />
            <MenuItem onClick={() => { setAnchor(null); nav('/login'); sairDaConta(); }} sx={{ color: 'error.main', fontWeight: 700, py: 1.2 }}><Logout fontSize="small" sx={{ mr: 1.5 }} />Sair da conta</MenuItem>
          </Menu>
        </Stack>
        {plano && !plano.criador && <AvisoPrazo empresa={plano.empresa} />}
        <Box sx={{ p: { xs: 2, md: 4 }, minHeight: { xs: 'calc(100vh - 64px)', md: 'calc(100vh - 78px)' }, display: 'flex', flexDirection: 'column' }}>
          <Box flex={1}>{children}</Box>
          <Typography sx={{ mt: 6, pt: 2, borderTop: `1px dashed ${MARCA.borda}`, color: 'text.secondary', fontSize: 14 }}>© {new Date().getFullYear()} Navalha | Versão {__VERSAO__}</Typography>
        </Box>
      </Box>
    </Box>
  );
}
