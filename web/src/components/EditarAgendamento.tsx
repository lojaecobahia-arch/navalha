import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, MenuItem, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import ExpandMore from '@mui/icons-material/ExpandMore';
import History from '@mui/icons-material/History';
import PersonAdd from '@mui/icons-material/PersonAdd';
import { api, alertaErro, brl, dataBR, toast } from '../api';
import { mascaraTelefone } from '../pages/Clientes';

const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Soma minutos sem passar do fim do dia. */
const mais = (h: string, m: number) => hhmm(Math.min(min(h) + m, 23 * 60 + 59));
const quando = (s: string) => `${dataBR(s)} ${s.slice(11, 16)}`;
const SITUACAO: Record<string, string> = { agendado: 'Agendado', chegou: 'Chegou', faltou: 'Faltou', finalizado: 'Finalizado' };
const curto = { inputLabel: { shrink: true } };

function Titulo({ texto, fechar }: { texto: string; fechar: () => void }) {
  return (
    <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      {texto}<IconButton onClick={fechar} aria-label="Fechar" size="small"><Close fontSize="small" /></IconButton>
    </DialogTitle>
  );
}

/** Cadastro rápido: só os campos que o cadastro de clientes exige. */
function ClienteRapido({ fechar, criado }: { fechar: () => void; criado: (c: any) => void }) {
  const [f, setF] = useState({ nome: '', email: '', telefone: '', senha: '', data_nascimento: '', como_conheceu: '' });
  const [origens, setOrigens] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { api.get('/clientes/opcoes').then((r) => setOrigens(r.data.comoConheceu)).catch(alertaErro); }, []);
  const campo = (k: keyof typeof f, label: string) => ({ label, value: f[k], required: true, fullWidth: true, onChange: (e: any) => setF({ ...f, [k]: k === 'telefone' ? mascaraTelefone(e.target.value) : e.target.value }) });
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation(); // eventos do React sobem pelo portal até o formulário do agendamento
    setEnviando(true);
    try {
      const { data } = await api.post('/clientes', f);
      toast('Cliente cadastrado');
      criado({ id: data.id, nome: f.nome.trim(), telefone: f.telefone });
    } catch (err) { alertaErro(err); setEnviando(false); }
  };
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="sm">
      <form onSubmit={salvar} autoComplete="off">
        <Titulo texto="Novo cliente" fechar={fechar} />
        <DialogContent>
          <Grid container spacing={2} mt={0.5}>
            <Grid size={12}><TextField {...campo('nome', 'Nome completo')} autoFocus /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField {...campo('email', 'E-mail')} type="email" /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField {...campo('telefone', 'Telefone')} placeholder="(00) 00000-0000" /></Grid>
            <Grid size={12}><TextField {...campo('senha', 'Senha provisória')} type="password" helperText="Pelo menos 6 caracteres." slotProps={{ htmlInput: { minLength: 6, autoComplete: 'new-password' } }} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField {...campo('data_nascimento', 'Data de nascimento')} type="date" slotProps={curto} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField {...campo('como_conheceu', 'Como conheceu a barbearia')} select>{origens.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}</TextField></Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={fechar}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={enviando}>Cadastrar cliente</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function Historico({ id, fechar }: { id: number; fechar: () => void }) {
  const [linhas, setLinhas] = useState<any[] | null>(null);
  useEffect(() => { api.get(`/agendamentos/${id}/historico`).then((r) => setLinhas(r.data)).catch(alertaErro); }, [id]);
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="sm">
      <Titulo texto="Histórico do agendamento" fechar={fechar} />
      <DialogContent dividers>
        {linhas?.map((h) => (
          <Box key={h.id} sx={{ py: 1.2, borderBottom: '1px solid #F0ECE7' }}>
            <Typography fontSize={14} fontWeight={600}>{h.campo || h.operacao}{h.campo && <Box component="span" fontWeight={400}>: {h.antigo || 'vazio'} → {h.novo || 'vazio'}</Box>}</Typography>
            <Typography fontSize={13} color="text.secondary">{quando(h.data)} · {h.usuario}</Typography>
          </Box>
        ))}
        {linhas && !linhas.length && <Typography color="text.secondary">Nenhuma alteração registrada.</Typography>}
      </DialogContent>
    </Dialog>
  );
}

/** Edição completa do agendamento `a` (linha de GET /agenda). As ações rápidas ficam no menu da Agenda, aberto por `opcoes`. */
export default function EditarAgendamento({ a, filiais, fechar, salvo, opcoes }: { a: any; filiais: any[]; fechar: () => void; salvo: () => void; opcoes: (el: HTMLElement) => void }) {
  const [f, setF] = useState({
    cliente: { id: a.cliente_id, nome: a.cliente, telefone: a.telefone } as any, data: a.inicio.slice(0, 10), inicio: a.inicio.slice(11, 16), fim: a.fim.slice(11, 16),
    filial: a.filial_id as number, profissional_id: a.profissional_id as number | '', sem_preferencia: !!a.sem_preferencia, servicos: a.servicos.split(', ') as string[], observacao: a.observacao || '',
  });
  const original = useRef(JSON.stringify(f));
  const [op, setOp] = useState<any>({ profissionais: [], clientes: [], servicos: [] });
  const [extra, setExtra] = useState<any>(null);
  const [aba, setAba] = useState<'recompras' | 'ultimos'>('recompras');
  const [janela, setJanela] = useState<'cliente' | 'historico' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));

  useEffect(() => { api.get('/agenda/opcoes', { params: { filial: f.filial } }).then((r) => setOp(r.data)).catch(alertaErro); }, [f.filial]);
  const cliente = f.cliente?.id;
  useEffect(() => {
    let vale = true;
    setExtra(null);
    if (cliente) api.get(`/agenda/cliente/${cliente}`, { params: { menos: a.id } }).then((r) => { if (vale) setExtra(r.data); }).catch(alertaErro);
    return () => { vale = false; };
  }, [cliente, a.id]);

  const servico = (nome: string) => op.servicos.find((s: any) => s.nome === nome);
  const trocarServicos = (servicos: string[]) => {
    const dur = servicos.reduce((t, n) => t + (servico(n)?.duracao_min || 0), 0);
    set({ servicos, ...(dur && { fim: mais(f.inicio, dur) }) });
  };
  const total = f.servicos.reduce((t, n) => t + (servico(n)?.preco || 0), 0);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.servicos.length) { toast('Escolha ao menos um serviço', 'error'); return; }
    setEnviando(true);
    try {
      const { cliente: c, filial: _, ...resto } = f;
      await api.put(`/agendamentos/${a.id}`, { ...resto, cliente_id: c.id });
      toast('Agendamento salvo');
      salvo();
      fechar();
    } catch (err) { alertaErro(err); setEnviando(false); }
  };
  const abrirOpcoes = (el: HTMLElement) => {
    if (JSON.stringify(f) !== original.current) toast('Salve as alterações antes de usar as opções', 'info');
    else opcoes(el);
  };

  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="md">
      <Box component="form" onSubmit={salvar} sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <Titulo texto="Editar agendamento" fechar={fechar} />
        <DialogContent dividers>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 8 }}>
              <Autocomplete options={op.clientes} value={f.cliente} onChange={(_, cliente) => set({ cliente })} isOptionEqualToValue={(x: any, y: any) => x.id === y.id}
                getOptionLabel={(o: any) => `${o.nome}${o.telefone ? ' · ' + o.telefone : ''}`} getOptionKey={(o: any) => o.id} renderInput={(p) => <TextField {...p} label="Cliente" required />} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}><Button fullWidth variant="outlined" startIcon={<PersonAdd />} sx={{ height: '100%', minHeight: 40 }} onClick={() => setJanela('cliente')}>Novo cliente</Button></Grid>
            <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth required type="date" label="Data" value={f.data} onChange={(e) => set({ data: e.target.value })} slotProps={curto} /></Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField fullWidth required type="time" label="Início" value={f.inicio} slotProps={curto}
                onChange={(e) => { const v = e.target.value; set({ inicio: v, ...(v && f.inicio && f.fim && min(f.fim) > min(f.inicio) && { fim: mais(v, min(f.fim) - min(f.inicio)) }) }); }} />
            </Grid>
            <Grid size={{ xs: 6, sm: 3 }}><TextField fullWidth required type="time" label="Término" value={f.fim} onChange={(e) => set({ fim: e.target.value })} slotProps={curto} /></Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField fullWidth select label="Filial" value={filiais.length ? f.filial : ''} onChange={(e) => set({ filial: Number(e.target.value), profissional_id: '' })}>
                {filiais.map((x) => <MenuItem key={x.id} value={x.id}>{x.nome}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={12}>
              <TextField fullWidth required select label="Profissional" value={op.profissionais.some((p: any) => p.id === f.profissional_id) ? f.profissional_id : ''} onChange={(e) => set({ profissional_id: Number(e.target.value) })}>
                {op.profissionais.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
              </TextField>
              <FormControlLabel sx={{ mt: 0.5 }} control={<Checkbox checked={f.sem_preferencia} onChange={(e) => set({ sem_preferencia: e.target.checked })} />} label="Cliente sem preferência de profissional" />
            </Grid>
            <Grid size={12}>
              <Autocomplete options={op.servicos.filter((s: any) => !f.servicos.includes(s.nome))} value={null} blurOnSelect clearOnBlur
                getOptionLabel={(s: any) => `${s.nome} · ${brl(s.preco)} · ${s.duracao_min} min`} getOptionKey={(s: any) => s.id}
                onChange={(_, s: any) => s && trocarServicos([...f.servicos, s.nome])} renderInput={(p) => <TextField {...p} label="Adicionar serviço" />} />
            </Grid>
          </Grid>
          <Table size="small" sx={{ mt: 2 }}>
            <TableHead><TableRow><TableCell>Serviço</TableCell><TableCell>Valor</TableCell><TableCell>Duração</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {f.servicos.map((n, i) => {
                const s = servico(n);
                return (
                  <TableRow key={n + i}>
                    <TableCell>{n}</TableCell><TableCell>{s ? brl(s.preco) : '–'}</TableCell><TableCell>{s ? `${s.duracao_min} min` : '–'}</TableCell>
                    <TableCell align="right"><IconButton size="small" aria-label={`Remover ${n}`} onClick={() => trocarServicos(f.servicos.filter((_, j) => j !== i))}><DeleteOutline fontSize="small" /></IconButton></TableCell>
                  </TableRow>
                );
              })}
              {!f.servicos.length && <TableRow><TableCell colSpan={4} align="center">Nenhum serviço escolhido.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <Stack direction="row" justifyContent="space-between" sx={{ bgcolor: '#F6F2EE', borderRadius: 2, px: 2, py: 1.5, my: 2 }}>
            <Typography fontWeight={600}>Total dos serviços</Typography><Typography fontWeight={700} fontSize={18}>{brl(total)}</Typography>
          </Stack>
          <TextField fullWidth multiline minRows={2} label="Observação" value={f.observacao} onChange={(e) => set({ observacao: e.target.value })} sx={{ mb: 2 }} />

          <ToggleButtonGroup size="small" exclusive color="primary" value={aba} onChange={(_, v) => v && setAba(v)}>
            <ToggleButton value="recompras" sx={{ px: 2 }}>Itens para recompra</ToggleButton>
            <ToggleButton value="ultimos" sx={{ px: 2 }}>Últimos 3 agendamentos</ToggleButton>
          </ToggleButtonGroup>
          <Box sx={{ mt: 1.5, minHeight: 60 }}>
            {extra?.[aba].map((x: any) => (
              <Stack key={x.id} direction="row" justifyContent="space-between" gap={2} sx={{ py: 1, borderBottom: '1px solid #F0ECE7' }}>
                {aba === 'recompras'
                  ? <><Typography fontSize={14}>{x.item}</Typography><Typography fontSize={13} color="text.secondary">comprou em {dataBR(x.data_compra)} · repor em {dataBR(x.data_recompra)}</Typography></>
                  : <><Typography fontSize={14}>{x.servicos}</Typography><Typography fontSize={13} color="text.secondary">{quando(x.inicio)} · {x.profissional} · {SITUACAO[x.status]}</Typography></>}
              </Stack>
            ))}
            {extra && !extra[aba].length && <Typography fontSize={14} color="text.secondary" align="center" py={2}>{aba === 'recompras' ? 'Este cliente não tem itens para repor.' : 'Este é o primeiro agendamento do cliente.'}</Typography>}
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2, flexWrap: 'wrap', gap: 1 }}>
          <Button color="inherit" startIcon={<History />} onClick={() => setJanela('historico')}>Histórico</Button>
          <Button color="inherit" variant="outlined" endIcon={<ExpandMore />} onClick={(e) => abrirOpcoes(e.currentTarget)}>Opções</Button>
          <Box flex={1} />
          <Button onClick={fechar}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={enviando}>Salvar</Button>
        </DialogActions>
      </Box>
      {janela === 'historico' && <Historico id={a.id} fechar={() => setJanela(null)} />}
      {janela === 'cliente' && <ClienteRapido fechar={() => setJanela(null)} criado={(c) => { setOp((o: any) => ({ ...o, clientes: [...o.clientes, c] })); set({ cliente: c }); setJanela(null); }} />}
    </Dialog>
  );
}
