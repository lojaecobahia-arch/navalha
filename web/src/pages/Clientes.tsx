import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Autocomplete, Avatar, Box, Button, Card, Checkbox, Divider, FormControlLabel, Grid, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import Description from '@mui/icons-material/Description';
import PhotoCamera from '@mui/icons-material/PhotoCamera';
import Info from '@mui/icons-material/Info';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Secao, { baixarCSV } from '../components/Secao';
import { BotaoNovo, botaoQuadrado, COR, dataHoraBR, Dica, Opcoes, RodapeForm, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, confirmar, dataBR, toast, whatsapp } from '../api';

const so = (s: string) => s.replace(/\D/g, '');
export const mascaraTelefone = (s: string) => {
  const d = so(s).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};
export const mascaraCpf = (s: string) => so(s).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})-?(\d{1,2})$/, '$1-$2');
export const mascaraCep = (s: string) => so(s).slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2');

function BotaoExportar({ onClick }: { onClick: () => void }) {
  return <Button variant="contained" size="small" startIcon={<Description />} onClick={onClick} sx={{ bgcolor: COR.azul, px: 2, py: 1 }}>Exportar todos</Button>;
}

// ───────────────────────────── Lista de clientes ─────────────────────────────
export default function ListaClientes() {
  const nav = useNavigate();
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get('/clientes').then((r) => setLinhas(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const excluir = async (c: any) => {
    if (!(await confirmar('Excluir este cliente?', c.nome))) return;
    try { await api.delete(`/clientes/${c.id}`); toast('Cliente excluído'); carregar(); } catch (e) { alertaErro(e); }
  };
  const exportar = () => baixarCSV('clientes.csv',
    ['ID', 'Nome', 'E-mail', 'Telefone', 'Como conheceu', 'Data nascimento', 'CPF', 'CEP', 'Logradouro', 'Número', 'Complemento', 'Bairro', 'Cidade', 'UF', 'Notas', 'Criado em', 'Atualizado em'],
    linhas.map((c) => [c.id, c.nome, c.email, c.telefone, c.como_conheceu, c.data_nascimento ? dataBR(c.data_nascimento) : '', c.cpf, c.cep, c.logradouro, c.numero,
      c.complemento, c.bairro, c.cidade, c.uf, c.notas, dataHoraBR(c.criado_em), dataHoraBR(c.atualizado_em)]));
  return (
    <Secao titulo="Registros Ativos" sub="Clientes do sistema.">
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={3}>
        <BotaoNovo onClick={() => nav('/gestao/clientes/novo')} />
        <BotaoExportar onClick={exportar} />
      </Stack>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros
        nomeCsv="clientes.csv" carregar={carregar} linhas={linhas}
        colunas={[
          { titulo: 'ID', valor: (c) => c.id, largura: 110 },
          { titulo: 'Nome', valor: (c) => c.nome },
          { titulo: 'Criado em', valor: (c) => dataHoraBR(c.criado_em) },
          { titulo: 'Atualizado em', valor: (c) => dataHoraBR(c.atualizado_em) },
        ]}
        opcoes={(c) => <Opcoes editar={() => nav(`/gestao/clientes/editar/${c.id}`)} excluir={() => excluir(c)} />}
      />
    </Secao>
  );
}

// ───────────────────────────── Cadastrar / editar cliente ─────────────────────────────
const VAZIO = { nome: '', email: '', como_conheceu: '', senha: '', telefone: '', data_nascimento: '', cpf: '', cep: '', logradouro: '', bairro: '', cidade: '',
  uf: 'AC', numero: '', complemento: '', notas: '', lembrar_notas: false, foto: '' };

export function ClienteForm() {
  const nav = useNavigate();
  const { id } = useParams();
  const [f, setF] = useState<any>(VAZIO);
  const [op, setOp] = useState<{ comoConheceu: string[]; ufs: string[] }>({ comoConheceu: [], ufs: [] });
  const [erros, setErros] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  useEffect(() => { api.get('/clientes/opcoes').then((r) => setOp(r.data)).catch(alertaErro); }, []);
  useEffect(() => {
    if (!id) return;
    api.get(`/clientes/${id}`).then((r) => {
      const c = r.data;
      setF({ ...VAZIO, ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v ?? ''])), uf: c.uf || 'AC', lembrar_notas: !!c.lembrar_notas, senha: '' });
    }).catch(alertaErro);
  }, [id]);

  const set = (k: string, v: any) => { setF((x: any) => ({ ...x, [k]: v })); if (erros[k]) setErros((e) => ({ ...e, [k]: false })); };
  const campo = (k: string, label: string, extra: any = {}) => ({
    fullWidth: true, label, value: f[k], onChange: (e: any) => set(k, e.target.value),
    ...(erros[k] ? { error: true, helperText: 'Campo obrigatório' } : {}), ...extra,
  });

  const escolherFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const a = e.target.files?.[0];
    e.target.value = '';
    if (!a) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(a.type)) return alertaErro(new Error('Escolha uma imagem PNG, JPG ou WEBP.'));
    if (a.size > 2 * 1024 * 1024) return alertaErro(new Error('A foto deve ter até 2 MB.'));
    const r = new FileReader();
    r.onload = () => set('foto', String(r.result));
    r.readAsDataURL(a);
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const obrig = ['nome', 'email', 'como_conheceu', 'telefone', 'data_nascimento', ...(id ? [] : ['senha'])];
    const faltam = Object.fromEntries(obrig.filter((k) => !String(f[k] ?? '').trim()).map((k) => [k, true]));
    setErros(faltam);
    if (Object.keys(faltam).length) return;
    setEnviando(true);
    try {
      if (id) await api.put(`/clientes/${id}`, f); else await api.post('/clientes', f);
      toast(id ? 'Cliente atualizado' : 'Cliente cadastrado');
      nav('/gestao/clientes');
    } catch (err) { alertaErro(err); } finally { setEnviando(false); }
  };

  return (
    <Box component="form" onSubmit={enviar} noValidate>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3.5}>
          <Grid size={{ xs: 12, md: 6 }}><TextField {...campo('nome', 'Nome *')} /></Grid>
          <Grid size={{ xs: 12, md: 6 }}><TextField {...campo('email', 'Email *', { type: 'email' })} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField select {...campo('como_conheceu', 'Como conheceu *')}>
              {op.comoConheceu.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField {...campo('senha', id ? 'Nova senha' : 'Senha *', { type: 'password', autoComplete: 'new-password' })} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField {...campo('telefone', 'Telefone *', { onChange: (e: any) => set('telefone', mascaraTelefone(e.target.value)) })} /></Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}><TextField {...campo('data_nascimento', 'Data nascimento *', { type: 'date', slotProps: { inputLabel: { shrink: true } } })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField {...campo('cpf', 'CPF', { onChange: (e: any) => set('cpf', mascaraCpf(e.target.value)),
              slotProps: { input: { endAdornment: <Dica texto="Opcional. Usado para identificar o cliente na cobrança das assinaturas e em notas fiscais." /> } } })} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField {...campo('cep', 'CEP', { onChange: (e: any) => set('cep', mascaraCep(e.target.value)) })} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField {...campo('logradouro', 'Logradouro')} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField {...campo('bairro', 'Bairro')} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField {...campo('cidade', 'Cidade')} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select {...campo('uf', 'UF')}>{op.ufs.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}</TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField {...campo('numero', 'Número')} /></Grid>
          <Grid size={{ xs: 12, md: 4 }}><TextField {...campo('complemento', 'Complemento')} /></Grid>
        </Grid>
      </Secao>

      <Secao titulo="Notas do cliente">
        <TextField {...campo('notas', 'Notas do cliente', { multiline: true, minRows: 4 })} />
        <FormControlLabel sx={{ mt: 3, '& .MuiTypography-root': { color: COR.texto } }}
          control={<Checkbox checked={!!f.lembrar_notas} onChange={(e) => set('lembrar_notas', e.target.checked)} />} label="Lembrar ao agendar" />
      </Secao>

      <Secao titulo="Foto" sub="Adicione uma foto do usuário.">
        <Stack direction="row" spacing={3} alignItems="center">
          {f.foto && <Avatar src={f.foto} variant="rounded" sx={{ width: 96, height: 96 }} />}
          <Button variant="contained" startIcon={<PhotoCamera />} onClick={() => arquivo.current?.click()} sx={{ bgcolor: 'var(--nv-primaria)', px: 2.5, py: 1.2 }}>
            {f.foto ? 'Trocar foto' : 'Adicionar foto'}
          </Button>
          {f.foto && <Button color="error" onClick={() => set('foto', '')}>Remover</Button>}
          <input ref={arquivo} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={escolherFoto} />
        </Stack>
      </Secao>

      <RodapeForm voltar={() => nav('/gestao/clientes')} enviando={enviando} />
    </Box>
  );
}

// ───────────────────────────── Clientes bloqueados ─────────────────────────────
export function ClientesBloqueados() {
  const nav = useNavigate();
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get('/clientes-bloqueados').then((r) => setLinhas(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const excluir = async (b: any) => {
    if (!(await confirmar('Excluir este bloqueio?', `${b.cliente} poderá agendar novamente.`))) return;
    try { await api.delete(`/clientes-bloqueados/${b.id}`); toast('Bloqueio excluído'); carregar(); } catch (e) { alertaErro(e); }
  };
  return (
    <Secao titulo="Registros Ativos" sub="Clientes bloqueados.">
      <Box mb={3}><BotaoNovo onClick={() => nav('/gestao/clientes/bloqueados/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros
        nomeCsv="clientes-bloqueados.csv" carregar={carregar} linhas={linhas}
        vazio={<VazioTabela colunas={['ID', 'Cliente', 'Fim do bloqueio', 'Motivo', 'Opções']} />}
        colunas={[
          { titulo: 'ID', valor: (b) => b.id, largura: 110 },
          { titulo: 'Cliente', valor: (b) => b.cliente },
          { titulo: 'Fim do bloqueio', valor: (b) => dataHoraBR(b.fim) },
          { titulo: 'Motivo', valor: (b) => b.motivo || '—' },
        ]}
        opcoes={(b) => <Opcoes excluir={() => excluir(b)} />}
      />
    </Secao>
  );
}

/** Tabela vazia com "Nenhum registro encontrado!" como no painel de referência. */
function VazioTabela({ colunas }: { colunas: string[] }) {
  return (
    <Box sx={{ border: '1px solid #F3EFEB', borderRadius: 1.5, overflowX: 'auto' }}>
      <Stack direction="row" sx={{ bgcolor: '#fff', minWidth: 110 * colunas.length, borderBottom: '1px solid #F3EFEB' }}>
        {colunas.map((c) => <Typography key={c} sx={{ flex: 1, fontWeight: 600, px: 2, py: 3 }}>{c}</Typography>)}
      </Stack>
      <Typography sx={{ fontSize: 22, fontWeight: 500, px: 2, py: 3 }}>Nenhum registro encontrado!</Typography>
    </Box>
  );
}

const agoraInput = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function NovoBloqueioCliente() {
  const nav = useNavigate();
  const [clientes, setClientes] = useState<any[]>([]);
  const [f, setF] = useState<any>({ cliente: null, fim: agoraInput(), motivo: '' });
  const [erro, setErro] = useState(false);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { api.get('/cadastros/clientes').then((r) => setClientes(r.data)).catch(alertaErro); }, []);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.cliente) { setErro(true); return; }
    setEnviando(true);
    try {
      await api.post('/clientes-bloqueados', { cliente_id: f.cliente.id, fim: f.fim, motivo: f.motivo });
      toast('Cliente bloqueado');
      nav('/gestao/clientes/bloqueados');
    } catch (err) { alertaErro(err); } finally { setEnviando(false); }
  };
  return (
    <Box component="form" onSubmit={enviar} noValidate>
      <Card sx={{ mb: 3 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 4, py: 3 }}>
          <Typography variant="h6" fontWeight={500}>Dados</Typography>
          <Typography color="text.secondary">Preencha todos os campos obrigatórios.</Typography>
          <Tooltip arrow title="O cliente bloqueado não consegue agendar até a data fim do bloqueio. Depois dessa data o bloqueio deixa de valer sozinho.">
            <Info sx={{ fontSize: 20, color: '#241D18', cursor: 'help' }} />
          </Tooltip>
        </Stack>
        <Divider />
        <Grid container spacing={3.5} sx={{ p: 4 }}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Autocomplete options={clientes} value={f.cliente} getOptionLabel={(c) => c.nome} isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, v) => { setF({ ...f, cliente: v }); setErro(false); }}
              renderInput={(p) => <TextField {...p} label="Cliente *" error={erro} helperText={erro ? 'Campo obrigatório' : undefined} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth type="datetime-local" label="Data fim do bloqueio" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }} />
          </Grid>
          <Grid size={12}><TextField fullWidth label="Motivo" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} /></Grid>
        </Grid>
      </Card>
      <RodapeForm voltar={() => nav('/gestao/clientes/bloqueados')} enviando={enviando} />
    </Box>
  );
}

// ───────────────────────────── Clientes recompras ─────────────────────────────
export function ClientesRecompras() {
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => { api.get('/clientes-recompras').then((r) => setLinhas(r.data)).catch(alertaErro); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const hoje = new Date().toISOString().slice(0, 10);
  const colunas = [
    { titulo: 'ID', valor: (l: any) => l.id, largura: 110 },
    { titulo: 'Nome', valor: (l: any) => l.nome },
    { titulo: 'Serviço/Produto', valor: (l: any) => l.item },
    { titulo: 'Data da compra', valor: (l: any) => dataBR(l.data_compra) },
    { titulo: 'Data de recompra', valor: (l: any) => dataBR(l.data_recompra),
      render: (l: any) => <Typography fontSize={14} color={l.data_recompra < hoje ? COR.rosa : undefined}>{dataBR(l.data_recompra)}</Typography> },
  ];
  const lembrar = (l: any) => {
    const msg = `Olá, ${l.nome.split(' ')[0]}! Já faz um tempinho desde ${l.tipo === 'produto' ? `que você levou ${l.item}` : `o seu ${l.item}`}. Que tal garantir o próximo? 💈`;
    window.open(`${whatsapp(l.telefone)}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  };
  return (
    <Secao titulo="Registros Ativos" sub="Clientes com histórico de recompra.">
      <Divider sx={{ mb: 3 }} />
      <Stack direction="row" justifyContent="flex-end" mb={2}>
        <BotaoExportar onClick={() => baixarCSV('clientes-recompras.csv', [...colunas.map((c) => c.titulo), 'Telefone'], linhas.map((l) => [...colunas.map((c) => c.valor(l)), l.telefone]))} />
      </Stack>
      <TabelaRegistros
        nomeCsv="clientes-recompras.csv" carregar={carregar} linhas={linhas} colunas={colunas}
        vazio={<VazioTabela colunas={['ID', 'Nome', 'Serviço/Produto', 'Data da compra', 'Data de recompra', 'Opções']} />}
        opcoes={(l) => (
          <Tooltip title="Lembrar pelo WhatsApp">
            <span><IconButton disabled={!l.telefone} onClick={() => lembrar(l)} sx={botaoQuadrado('#25D366', '#1DA851')}><WhatsApp /></IconButton></span>
          </Tooltip>
        )}
      />
    </Secao>
  );
}
