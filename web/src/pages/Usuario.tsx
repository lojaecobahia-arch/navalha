import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import moment from 'moment';
import {
  Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid, IconButton, LinearProgress, MenuItem, Stack, TextField,
  Tooltip, Typography,
} from '@mui/material';
import AddBox from '@mui/icons-material/AddBox';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import CheckCircle from '@mui/icons-material/CheckCircle';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import DesktopWindows from '@mui/icons-material/DesktopWindows';
import Fingerprint from '@mui/icons-material/Fingerprint';
import Info from '@mui/icons-material/Info';
import Logout from '@mui/icons-material/Logout';
import PhotoCamera from '@mui/icons-material/PhotoCamera';
import PhoneIphone from '@mui/icons-material/PhoneIphone';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import VpnKey from '@mui/icons-material/VpnKey';
import WarningAmber from '@mui/icons-material/WarningAmberRounded';
import MeuAcesso from '../components/MeuAcesso';
import Secao from '../components/Secao';
import { COR, Dica, RodapeForm } from '../components/Fin';
import { mascaraCep, mascaraCpf, mascaraTelefone } from './Clientes';
import { alertaErro, api, confirmar, dataBR, erroMsg, toast } from '../api';
import { atualizarUsuario, useAppDispatch, useAppSelector } from '../store';
import { criarPasskey, temPasskey } from '../passkey';

const mascaraCnpj = (s: string) => s.replace(/\D/g, '').slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
const lerArquivo = (a: File) => new Promise<string>((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = falha; r.readAsDataURL(a); });

/** Reduz a foto para no máximo 512 px: ela aparece no topo de todas as telas. */
async function reduzir(a: File) {
  const img = new Image();
  img.src = await lerArquivo(a);
  await img.decode();
  const k = Math.min(1, 512 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88);
}

const Ajuda = ({ texto }: { texto: string }) => <Tooltip title={texto} arrow><Info sx={{ fontSize: 20, cursor: 'help', verticalAlign: 'text-bottom', color: 'text.primary' }} /></Tooltip>;
const Vazio = ({ children }: { children: ReactNode }) => <Typography align="center" sx={{ color: COR.texto, fontFamily: 'Fraunces, Georgia, serif', fontSize: 24, fontWeight: 500, pt: 5 }}>{children}</Typography>;

const OBRIGATORIOS = ['nome', 'nome_app', 'email', 'grupo_id', 'telefone', 'chave_pix', 'cep', 'logradouro', 'bairro', 'cidade', 'uf', 'numero'];

/** Menu do usuário › Meu Perfil. */
export function EditarUsuario() {
  const nav = useNavigate();
  const dispatch = useAppDispatch();
  const emailAtual = useAppSelector((s) => s.auth.user?.email);
  const [f, setF] = useState<any>(null);
  const [erros, setErros] = useState<Record<string, boolean>>({});
  const [contato, setContato] = useState({ nome: '', telefone: '', parentesco: '' });
  const [enviando, setEnviando] = useState(false);
  const [senha, setSenha] = useState(false);
  const [novo, setNovo] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  useEffect(() => { api.get('/usuario/perfil').then((r) => setF({ ...r.data, grupo_id: r.data.grupo_id ?? '', senha_atual: '' })).catch(alertaErro); }, []);
  if (!f) return <LinearProgress />;

  const trocouEmail = f.email.trim().toLowerCase() !== emailAtual;
  const set = (k: string, v: any) => { setF((x: any) => ({ ...x, [k]: v })); if (erros[k]) setErros((e) => ({ ...e, [k]: false })); };
  const campo = (k: string, label: string, mascara?: (s: string) => string, dica?: string) => ({
    fullWidth: true, label, value: f[k], onChange: (e: any) => set(k, mascara ? mascara(e.target.value) : e.target.value),
    ...(erros[k] && { error: true, helperText: 'Campo obrigatório' }), ...(dica && { slotProps: { input: { endAdornment: <Dica texto={dica} /> } } }),
  });

  const escolherFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const a = e.target.files?.[0];
    e.target.value = '';
    if (!a) return;
    try { set('foto', await reduzir(a)); } catch { alertaErro(new Error('Não consegui abrir essa imagem. Escolha uma PNG, JPG ou WEBP.')); }
  };
  const addContato = () => {
    if (!contato.nome.trim() || contato.telefone.replace(/\D/g, '').length < 10 || !contato.parentesco) return alertaErro(new Error('Preencha nome, telefone com DDD e grau de parentesco.'));
    set('contatos', [...f.contatos, contato]);
    setContato({ nome: '', telefone: '', parentesco: '' });
  };
  const notificar = async (v: boolean) => {
    set('notificacoes', v);
    if (v && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  };
  const abrirAnexo = async (c: any) => {
    try {
      const { arquivo: dados, arquivo_nome } = (await api.get(`/usuario/contratos/${c.id}`)).data;
      const a = document.createElement('a');
      a.href = dados; a.download = arquivo_nome; a.click();
    } catch (e) { alertaErro(e); }
  };
  const excluirContrato = async (c: any) => {
    if (!(await confirmar('Excluir este contrato?', c.nome))) return;
    try { set('contratos', (await api.delete(`/usuario/contratos/${c.id}`)).data); } catch (e) { alertaErro(e); }
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const faltam = Object.fromEntries([...OBRIGATORIOS, ...(trocouEmail ? ['senha_atual'] : [])].filter((k) => !String(f[k] ?? '').trim()).map((k) => [k, true]));
    setErros(faltam);
    if (Object.keys(faltam).length) return void toast('Preencha os campos obrigatórios', 'error');
    if (contato.nome || contato.telefone) return void toast('Clique em + para adicionar o contato de emergência', 'info');
    setEnviando(true);
    try {
      const { contratos: _c, grupos: _g, ufs: _u, ...dados } = f;
      dispatch(atualizarUsuario((await api.put('/usuario/perfil', dados)).data.user));
      set('senha_atual', '');
      toast('Usuário atualizado');
    } catch (err) { alertaErro(err); } finally { setEnviando(false); }
  };

  const M = (md: number, el: ReactNode) => <Grid size={{ xs: 12, sm: 6, md }}>{el}</Grid>;
  return (
    <Box>
      <Box component="form" id="usuario" onSubmit={enviar} noValidate>
        <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
          <Grid container spacing={3.5}>
            {M(4, <TextField {...campo('nome', 'Nome Completo *')} />)}
            {M(4, <TextField {...campo('nome_app', 'Nome no APP *')} />)}
            {M(4, <TextField {...campo('cpf', 'CPF', mascaraCpf, 'Opcional. Fica só no seu cadastro.')} />)}
            {M(4, <TextField {...campo('cnpj', 'CNPJ', mascaraCnpj)} />)}
            {M(4, <TextField {...campo('data_nascimento', 'Data de nascimento')} type="date" slotProps={{ inputLabel: { shrink: true } }} />)}
            {M(4, <TextField {...campo('email', 'Email *', undefined, 'É o e-mail que você usa para entrar no sistema.')} type="email" />)}
            {trocouEmail && <Grid size={12}><TextField {...campo('senha_atual', 'Senha atual *')} type="password" autoComplete="current-password"
              helperText="Para trocar o e-mail de login, confirme sua senha." /></Grid>}
            {M(3, <TextField fullWidth disabled label="Status *" value="Ativo" slotProps={{ input: { endAdornment: <Dica texto="Você não pode desativar o próprio usuário." /> } }} />)}
            {M(3, <TextField fullWidth disabled label="Tipo *" value={f.tipo} slotProps={{ input: { endAdornment: <Dica texto="O tipo de usuário não pode ser alterado por aqui." /> } }} />)}
            {M(3, <TextField select {...campo('grupo_id', 'Grupo *')}>{f.grupos.map((g: any) => <MenuItem key={g.id} value={g.id}>{g.nome}</MenuItem>)}</TextField>)}
            {M(3, <TextField fullWidth disabled label="Filial *" value={f.filial} slotProps={{ input: { endAdornment: <Dica texto="Seu usuário acessa todas as unidades da barbearia." /> } }} />)}
            {M(3, <TextField {...campo('telefone', 'Telefone *', mascaraTelefone)} />)}
            {M(3, <TextField {...campo('chave_pix', 'Chave Pix *')} />)}
            {M(6, <Tooltip title="Administrador e dono sempre veem os dados de todas as unidades."><FormControlLabel disabled control={<Checkbox checked />} label="Possui acesso à dados de filiais?" /></Tooltip>)}
            {M(4, <TextField {...campo('cep', 'CEP *', mascaraCep)} />)}
            {M(4, <TextField {...campo('logradouro', 'Logradouro *')} />)}
            {M(4, <TextField {...campo('bairro', 'Bairro *')} />)}
            {M(3, <TextField {...campo('cidade', 'Cidade *')} />)}
            {M(3, <TextField select {...campo('uf', 'UF *')}>{f.ufs.map((u: string) => <MenuItem key={u} value={u}>{u}</MenuItem>)}</TextField>)}
            {M(3, <TextField {...campo('numero', 'Número *')} />)}
            {M(3, <TextField {...campo('complemento', 'Complemento')} />)}
            <Grid size={12}><FormControlLabel control={<Checkbox checked={f.notificacoes} onChange={(e) => notificar(e.target.checked)} />} label="Habilitar notificações?" />
              <Typography fontSize={13} color="text.secondary">Avisa quando entra um agendamento novo, com o painel aberto.</Typography></Grid>
          </Grid>
        </Secao>

        <Secao titulo="Foto" sub="Foto de perfil">
          <Button variant="contained" startIcon={<PhotoCamera />} onClick={() => arquivo.current?.click()} sx={{ px: 2.5, py: 1.2 }}>Adicionar logo</Button>
          <input ref={arquivo} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={escolherFoto} />
          {f.foto && (
            <Box sx={{ width: 340, maxWidth: '100%', mx: 'auto', mt: 2, borderRadius: 2, overflow: 'hidden', bgcolor: 'background.default' }}>
              <Box component="img" src={f.foto} alt="Foto de perfil" sx={{ display: 'block', width: '100%', height: 260, objectFit: 'contain' }} />
              <Button fullWidth variant="contained" startIcon={<Close />} onClick={() => set('foto', '')} sx={{ bgcolor: COR.rosa, '&:hover': { bgcolor: COR.rosaEsc }, borderRadius: 0, py: 1.2 }}>Remover</Button>
            </Box>
          )}
        </Secao>
      </Box>

      <Secao titulo="Segurança" sub="Gerenciar senha de acesso.">
        <Typography color="text.secondary" mb={2}>Utilize esta opção para redefinir a sua senha de acesso. Após a redefinição, todas as outras sessões ativas serão encerradas.</Typography>
        <Button variant="outlined" startIcon={<VpnKey />} onClick={() => setSenha(true)} sx={{ px: 2.5, py: 1.2 }}>Redefinir Senha</Button>
      </Secao>

      <Secao titulo="Contatos de emergência" sub={<>Contatos de emergência adicionados. <Ajuda texto="Quem avisar se algo acontecer com você no trabalho. Clique em + e depois em Enviar para salvar." /></>}>
        <Grid container spacing={3} alignItems="center">
          {M(4, <TextField fullWidth label="Nome *" value={contato.nome} onChange={(e) => setContato({ ...contato, nome: e.target.value })} />)}
          {M(4, <TextField fullWidth label="Telefone *" value={contato.telefone} onChange={(e) => setContato({ ...contato, telefone: mascaraTelefone(e.target.value) })} />)}
          {M(3, <TextField select fullWidth label="Grau de parentesco *" value={contato.parentesco} onChange={(e) => setContato({ ...contato, parentesco: e.target.value })}>
            {f.parentescos.map((p: string) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</TextField>)}
          {M(1, <Button aria-label="Adicionar contato" variant="contained" onClick={addContato} sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, minWidth: 56, height: 56 }}><Add /></Button>)}
        </Grid>
        {!f.contatos.length && <Vazio>Nenhum contato adicionado!</Vazio>}
        {f.contatos.map((c: any, i: number) => (
          <Stack key={i} direction="row" alignItems="center" spacing={2} sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography flex={1} fontWeight={700}>{c.nome}</Typography><Typography flex={1}>{c.telefone}</Typography><Typography flex={1} color="text.secondary">{c.parentesco}</Typography>
            <IconButton aria-label={`Excluir contato ${c.nome}`} color="error" onClick={() => set('contatos', f.contatos.filter((_: any, j: number) => j !== i))}><DeleteOutline /></IconButton>
          </Stack>
        ))}
      </Secao>

      <Secao titulo="Contratos" sub={<>Contratos adicionados. <Ajuda texto="Guarde aqui os seus contratos, com a data de vencimento e o arquivo." /></>}>
        <Button variant="contained" startIcon={<AddBox />} onClick={() => setNovo(true)} sx={{ px: 2.5, py: 1.2 }}>Adicionar Contrato</Button>
        {!f.contratos.length && <Vazio>Nenhum contrato adicionado!</Vazio>}
        {f.contratos.map((c: any) => (
          <Stack key={c.id} direction="row" alignItems="center" spacing={2} sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography flex={1} fontWeight={700}>{c.nome}</Typography>
            <Typography flex={1}>Vence em {dataBR(c.vencimento)}{c.vencimento < moment().format('YYYY-MM-DD') && <Chip size="small" color="error" label="Vencido" sx={{ ml: 1 }} />}</Typography>
            <Box flex={1}>{c.arquivo_nome ? <Button startIcon={<VisibilityOutlined />} onClick={() => abrirAnexo(c)}>{c.arquivo_nome}</Button> : <Typography color="text.secondary">Sem anexo</Typography>}</Box>
            <IconButton aria-label={`Excluir contrato ${c.nome}`} color="error" onClick={() => excluirContrato(c)}><DeleteOutline /></IconButton>
          </Stack>
        ))}
      </Secao>

      <RodapeForm voltar={() => nav(-1)} enviando={enviando} onEnviar={() => (document.getElementById('usuario') as HTMLFormElement).requestSubmit()} />
      {senha && <MeuAcesso onClose={() => setSenha(false)} />}
      {novo && <NovoContrato onClose={() => setNovo(false)} salvo={(l) => { set('contratos', l); setNovo(false); }} />}
    </Box>
  );
}

function NovoContrato({ onClose, salvo }: { onClose: () => void; salvo: (l: any[]) => void }) {
  const [c, setC] = useState({ nome: '', vencimento: '', arquivo: '', arquivo_nome: '' });
  const [enviando, setEnviando] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const escolher = async (e: ChangeEvent<HTMLInputElement>) => {
    const a = e.target.files?.[0];
    e.target.value = '';
    if (!a) return;
    if (a.size > 5 * 1024 * 1024) return alertaErro(new Error('O anexo deve ter até 5 MB.'));
    const arquivo = await lerArquivo(a);
    setC((x) => ({ ...x, arquivo, arquivo_nome: a.name }));
  };
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try { salvo((await api.post('/usuario/contratos', c)).data); toast('Contrato adicionado'); } catch (err) { alertaErro(err); setEnviando(false); }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={salvar}>
        <DialogTitle>Cadastrar contrato</DialogTitle>
        <Divider />
        <DialogContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} mb={3}>
            <TextField autoFocus required fullWidth label="Nome" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} />
            <TextField required fullWidth type="date" label="Data de vencimento" value={c.vencimento} onChange={(e) => setC({ ...c, vencimento: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
          <Button variant="contained" onClick={() => ref.current?.click()}>{c.arquivo ? 'Trocar anexo' : 'Adicionar anexo'}</Button>
          <Typography component="span" ml={2} color="text.secondary" fontSize={14}>{c.arquivo_nome || 'PDF ou imagem, até 5 MB'}</Typography>
          <input ref={ref} type="file" hidden accept="application/pdf,image/png,image/jpeg,image/webp" onChange={escolher} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}><Button onClick={onClose}>Voltar</Button><Button type="submit" variant="contained" disabled={enviando}>Salvar</Button></DialogActions>
      </form>
    </Dialog>
  );
}

const Quadro = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <Card sx={{ mb: 3 }}><Typography variant="h6" sx={{ px: 4, py: 3 }}>{titulo}</Typography><Divider /><Box sx={{ p: 4 }}>{children}</Box></Card>
);

type Passo = 'ativar' | 'desativar' | 'passkey';

/** Menu do usuário › Segurança (também no login do profissional). */
export function Seguranca() {
  const [d, setD] = useState<any>(null);
  const [passo, setPasso] = useState<Passo | null>(null);
  const [senha, setSenha] = useState(false);
  const carregar = () => api.get('/usuario/seguranca').then((r) => setD(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  if (!d) return <LinearProgress />;
  const encerrar = async (id: string, pergunta: string) => {
    if (!(await confirmar(pergunta))) return;
    try { setD((await api.delete(`/usuario/sessoes/${id}`)).data); toast('Sessão encerrada'); } catch (e) { alertaErro(e); }
  };
  const excluirPasskey = async (p: any) => {
    if (!(await confirmar('Excluir esta passkey?', p.nome))) return;
    try { await api.delete(`/usuario/passkeys/${p.id}`); carregar(); } catch (e) { alertaErro(e); }
  };
  const outras = d.sessoes.filter((s: any) => !s.atual);
  return (
    <Grid container spacing={4}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Quadro titulo="Autenticação de dois fatores">
          <Typography color="text.secondary">Adicione uma camada extra de segurança à sua conta usando um aplicativo autenticador como Google Authenticator ou Authy.</Typography>
          <Stack direction="row" spacing={2} alignItems="center" my={3}>
            <Box sx={{ width: 60, height: 60, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: d.dois_fatores ? '#DCFCE7' : '#FDF0DC', color: d.dois_fatores ? 'success.main' : 'warning.main' }}>
              {d.dois_fatores ? <CheckCircle fontSize="large" /> : <WarningAmber fontSize="large" />}</Box>
            <Box><Typography fontWeight={700}>{d.dois_fatores ? 'Ativado' : 'Desativado'}</Typography>
              <Typography fontSize={14} color="text.secondary">{d.dois_fatores ? `Pedimos um código a cada login. Restam ${d.recuperacao} códigos de recuperação.` : 'Recomendamos ativar para maior segurança.'}</Typography></Box>
          </Stack>
          <Button fullWidth size="large" variant={d.dois_fatores ? 'outlined' : 'contained'} color={d.dois_fatores ? 'error' : 'primary'} onClick={() => setPasso(d.dois_fatores ? 'desativar' : 'ativar')}>
            {d.dois_fatores ? 'Desativar' : 'Ativar'}</Button>
        </Quadro>
        <Quadro titulo="Passkeys">
          <Typography color="text.secondary">A passkey é uma alternativa ao código do autenticador no login: você confirma com a digital, o rosto ou o PIN do aparelho. A verificação em duas etapas continua ativa.</Typography>
          {!d.dois_fatores && <Typography color="text.secondary" mt={3}>Ative a verificação em duas etapas para usar passkey.</Typography>}
          {d.passkeys.map((p: any) => (
            <Stack key={p.id} direction="row" alignItems="center" spacing={2} mt={2}><Fingerprint color="primary" /><Box flex={1}><Typography fontWeight={700}>{p.nome}</Typography>
              <Typography fontSize={13} color="text.secondary">Criada em {dataBR(p.criado_em)}</Typography></Box>
              <IconButton aria-label={`Excluir passkey ${p.nome}`} color="error" onClick={() => excluirPasskey(p)}><DeleteOutline /></IconButton></Stack>
          ))}
          {d.dois_fatores && (temPasskey() ? <Button fullWidth size="large" variant="outlined" startIcon={<Fingerprint />} sx={{ mt: 3 }} onClick={() => setPasso('passkey')}>Adicionar passkey</Button>
            : <Alert severity="info" sx={{ mt: 3 }}>Este navegador ou endereço não aceita passkey. Ela funciona no site com cadeado (https).</Alert>)}
        </Quadro>
        <Quadro titulo="Alterar Senha">
          <Typography color="text.secondary" mb={3}>Altere sua senha para proteger sua conta. Ao alterar, todos os outros dispositivos serão desconectados automaticamente.</Typography>
          <Button fullWidth size="large" variant="outlined" startIcon={<VpnKey />} onClick={() => setSenha(true)}>Alterar Senha</Button>
        </Quadro>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Quadro titulo="Sessões Ativas">
          <Typography color="text.secondary" mb={3}>Gerencie os dispositivos conectados à sua conta. Você pode encerrar sessões de dispositivos que não reconhece.</Typography>
          {d.sessoes.map((s: any) => (
            <Stack key={s.id} direction="row" alignItems="center" spacing={2} sx={{ p: 2, mb: 1.2, borderRadius: 2, border: '1px solid', borderColor: s.atual ? 'success.main' : 'divider', bgcolor: s.atual ? 'rgba(31,157,99,.1)' : 'background.default' }}>
              {/iOS|Android/.test(s.so) ? <PhoneIphone fontSize="large" color="action" /> : <DesktopWindows fontSize="large" color={s.atual ? 'success' : 'action'} />}
              <Box flex={1} minWidth={0}>
                <Typography fontWeight={700}>{s.so}{s.atual && <Chip size="small" color="success" label="Este dispositivo" sx={{ ml: 1 }} />}</Typography>
                <Typography fontSize={14} color="text.secondary">{s.navegador}</Typography>
                <Typography fontSize={14} color="text.secondary">IP: {s.ip.replace(/^::ffff:/, '')} • {moment(s.visto_em).fromNow()}</Typography>
              </Box>
              {!s.atual && <Button size="small" variant="outlined" color="error" onClick={() => encerrar(s.id, `Encerrar a sessão ${s.navegador}?`)}>Encerrar</Button>}
            </Stack>
          ))}
          {!!outras.length && <>
            <Button fullWidth size="large" variant="outlined" color="error" startIcon={<Logout />} sx={{ mt: 2 }} onClick={() => encerrar('outras', 'Sair de todos os outros dispositivos?')}>Sair de todos os outros dispositivos</Button>
            <Typography align="center" fontSize={14} color="text.secondary" mt={1}>Ao sair de todos os outros dispositivos, essa sessão continuará ativa</Typography>
          </>}
        </Quadro>
      </Grid>
      {senha && <MeuAcesso onClose={() => { setSenha(false); carregar(); }} />}
      {passo && <Confirmacao passo={passo} onClose={() => { setPasso(null); carregar(); }} />}
    </Grid>
  );
}

/** Ativar ou desativar as duas etapas e criar passkey: sempre começa pela senha. */
function Confirmacao({ passo, onClose }: { passo: Passo; onClose: () => void }) {
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [nome, setNome] = useState('');
  const [qr, setQr] = useState<{ img: string; segredo: string } | null>(null);
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(''); setEnviando(true);
    try {
      if (passo === 'desativar') { await api.post('/usuario/2fa/desativar', { senha, codigo }); toast('Verificação em duas etapas desativada'); onClose(); }
      else if (passo === 'passkey') { await criarPasskey(senha, nome); toast('Passkey adicionada'); onClose(); }
      else if (!qr) { const r = (await api.post('/usuario/2fa', { senha })).data; setQr({ segredo: r.segredo, img: await QRCode.toDataURL(r.uri, { margin: 1, width: 220 }) }); }
      else setCodigos((await api.put('/usuario/2fa', { codigo })).data.codigos);
    } catch (err: any) { setErro(err?.name === 'NotAllowedError' ? 'A criação da passkey foi cancelada.' : err?.name === 'InvalidStateError' ? 'Este aparelho já tem uma passkey da sua conta.' : erroMsg(err)); } finally { setEnviando(false); }
  };
  const campoCodigo = <TextField required autoFocus={!!qr} label="Código" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="one-time-code" helperText={passo === 'desativar' ? 'Do aplicativo, ou um código de recuperação.' : 'Os 6 números que aparecem no aplicativo.'} />;

  if (codigos) return (
    <Dialog open maxWidth="xs" fullWidth>
      <DialogTitle>Guarde os códigos de recuperação</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" mb={2}>Se perder o celular, use um destes códigos no lugar do código do aplicativo. Cada um vale uma vez, e eles não aparecem de novo.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, fontFamily: 'monospace', fontSize: 17, p: 2, bgcolor: 'background.default', borderRadius: 1 }}>{codigos.map((c) => <span key={c}>{c}</span>)}</Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={() => navigator.clipboard?.writeText(codigos.join('\n')).then(() => toast('Códigos copiados'))}>Copiar</Button>
        <Button variant="contained" onClick={onClose}>Já guardei</Button>
      </DialogActions>
    </Dialog>
  );
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <form onSubmit={enviar}>
        <DialogTitle>{{ ativar: 'Ativar verificação em duas etapas', desativar: 'Desativar verificação em duas etapas', passkey: 'Adicionar passkey' }[passo]}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} pt={1}>
            {passo === 'desativar' && <Alert severity="warning">Sua conta volta a depender só da senha, e as passkeys são excluídas.</Alert>}
            {!qr && <TextField required autoFocus type="password" label="Senha atual" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />}
            {passo === 'passkey' && <TextField label="Nome da passkey" placeholder="Ex.: Celular" value={nome} onChange={(e) => setNome(e.target.value)} />}
            {qr && <>
              <Typography color="text.secondary">1. No aplicativo autenticador, leia o QR Code. 2. Digite o código que aparecer.</Typography>
              <Box component="img" src={qr.img} alt="QR Code para o aplicativo autenticador" sx={{ alignSelf: 'center', width: 220 }} />
              <Typography fontSize={13} color="text.secondary" sx={{ wordBreak: 'break-all' }}>Sem câmera? Digite esta chave no aplicativo: <b>{qr.segredo}</b></Typography>
            </>}
            {(qr || passo === 'desativar') && campoCodigo}
            {erro && <Alert severity="error">{erro}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}><Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" color={passo === 'desativar' ? 'error' : 'primary'} disabled={enviando}>{passo === 'desativar' ? 'Desativar' : qr ? 'Ativar' : 'Continuar'}</Button></DialogActions>
      </form>
    </Dialog>
  );
}
