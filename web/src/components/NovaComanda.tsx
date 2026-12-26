import { ReactNode, useEffect, useState } from 'react';
import moment from 'moment';
import {
  Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import { api, alertaErro, brl, dataBR, toast } from '../api';
import { lerDinheiro } from '../financeiro';
import { useAppSelector } from '../store';

const VAZIO = { produto: null as any, qtd: '0', valor: '' };
const catDe = (p: any) => p.categoria || 'Produtos';

function Campo({ id, t, obrig, sx, children }: { id: string; t: string; obrig?: boolean; sx: object; children: ReactNode }) {
  return (
    <Box sx={{ minWidth: 0, ...sx }}>
      <Typography component="label" htmlFor={id} display="block" fontSize={13} fontWeight={600} mb={0.7}>{t}{obrig && <Box component="span" color="error.main"> *</Box>}</Typography>
      {children}
    </Box>
  );
}

/** Nova comanda de consumo: cliente, filial, profissional e produtos, salvos de uma vez. */
export default function NovaComanda({ fechar, criada }: { fechar: () => void; criada: (id: number, filial: number) => void }) {
  const atual = useAppSelector((s) => s.ui.filial);
  const [filial, setFilial] = useState(atual);
  const [filiais, setFiliais] = useState<any[]>([]);
  const [op, setOp] = useState<any>({ clientes: [], profissionais: [] });
  const [produtos, setProdutos] = useState<any[]>([]);
  const [cliente, setCliente] = useState<any>(null);
  const [prof, setProf] = useState<number | ''>('');
  const [ags, setAgs] = useState<any[]>([]);
  const [ag, setAg] = useState(0); // 0 = sem agendamento
  const [cat, setCat] = useState('');
  const [escolher, setEscolher] = useState(false);
  const [linha, setLinha] = useState(VAZIO);
  const [itens, setItens] = useState<any[]>([]);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api.get('/cadastros/filiais').then((r) => setFiliais(r.data)).catch(alertaErro);
    api.get('/cadastros/produtos').then((r) => setProdutos(r.data)).catch(alertaErro);
  }, []);
  useEffect(() => {
    let vale = true;
    setProf(''); setCat(''); setLinha(VAZIO); setItens([]); // profissional e produtos são de cada filial
    api.get('/agenda/opcoes', { params: { filial } }).then((r) => { if (vale) setOp(r.data); }).catch(alertaErro);
    return () => { vale = false; };
  }, [filial]);
  useEffect(() => {
    let vale = true;
    setAgs([]); setAg(0);
    if (cliente) api.get(`/comandas/agendamentos/${cliente.id}`, { params: { filial } }).then((r) => { if (vale) { setAgs(r.data); setAg(r.data.find((a: any) => a.inicio.startsWith(moment().format('YYYY-MM-DD')))?.id || 0); } }).catch(alertaErro);
    return () => { vale = false; };
  }, [cliente, filial]);

  const daFilial = produtos.filter((p) => p.filial_id === filial);
  const categorias = [...new Set<string>(daFilial.map(catDe))].sort((a, b) => a.localeCompare(b));
  const pronta = () => {
    const qtd = Number(linha.qtd);
    if (!linha.produto) throw new Error('Escolha o produto.');
    if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Informe a quantidade do produto.');
    return { ref_id: linha.produto.id, nome: linha.produto.nome, qtd, valor_unit: lerDinheiro(linha.valor) };
  };
  const adicionar = () => {
    try { setItens([...itens, pronta()]); setLinha(VAZIO); } catch (e) { alertaErro(e); }
  };
  const salvar = async () => {
    setSalvando(true);
    try {
      if (!cliente) throw new Error('Selecione o cliente.');
      // Produto escolhido e esquecido sem apertar o + também entra
      const lista = linha.produto ? [...itens, pronta()] : itens;
      const body = { cliente_id: cliente.id, filial_id: filial, profissional_id: prof || null, itens: lista.map(({ nome, ...i }) => i) };
      const { data } = await api.post(ag ? `/agendamentos/${ag}/comanda` : '/comandas', body);
      if (data.fora?.length) toast(`Fora do cadastro, lance à mão: ${data.fora.join(', ')}`, 'info'); else toast('Comanda salva');
      fechar(); criada(data.id, filial);
    } catch (e) { alertaErro(e); setSalvando(false); }
  };

  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="md">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        Nova comanda de consumo<IconButton aria-label="Fechar" onClick={fechar}><Close fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack direction="row" flexWrap="wrap" gap={1.5}>
          <Campo id="nc-cliente" t="Cliente" obrig sx={{ flex: '1 1 220px' }}>
            <Autocomplete id="nc-cliente" size="small" options={op.clientes} value={cliente} onChange={(_, v) => setCliente(v)} noOptionsText="Nenhum cliente"
              getOptionLabel={(o: any) => `${o.nome}${o.telefone ? ' · ' + o.telefone : ''}`} getOptionKey={(o: any) => o.id}
              isOptionEqualToValue={(a: any, b: any) => a.id === b.id} renderInput={(p) => <TextField {...p} placeholder="Selecionar cliente" />} />
          </Campo>
          <Campo id="nc-filial" t="Filial" obrig sx={{ flex: '1 1 180px' }}>
            <TextField id="nc-filial" select fullWidth size="small" value={filiais.length ? filial : ''} onChange={(e) => setFilial(Number(e.target.value))}>
              {filiais.map((f) => <MenuItem key={f.id} value={f.id}>{f.nome}</MenuItem>)}
            </TextField>
          </Campo>
          <Campo id="nc-prof" t="Profissional" sx={{ flex: '1 1 180px' }}>
            <TextField id="nc-prof" select fullWidth size="small" value={prof} onChange={(e) => setProf(e.target.value === '' ? '' : Number(e.target.value))} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">Selecionar</MenuItem>
              {op.profissionais.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
            </TextField>
          </Campo>
        </Stack>
        {!!ags.length && (
          <TextField select fullWidth size="small" sx={{ mt: 2.5 }} label="Agendamento" value={ag} onChange={(e) => setAg(Number(e.target.value))}
            helperText={ag ? 'A comanda já abre com os serviços e o profissional deste horário.' : 'A comanda abre só com os produtos.'}>
            {ags.map((a) => <MenuItem key={a.id} value={a.id}>{dataBR(a.inicio.slice(0, 10))} {a.inicio.slice(11, 16)} · {a.servicos} · {a.profissional}</MenuItem>)}
            <MenuItem value={0}>Sem agendamento</MenuItem>
          </TextField>
        )}
        <Divider sx={{ my: 2.5 }} />
        <Typography fontWeight={700} mb={1.5}>Produtos</Typography>
        <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="flex-end">
          <Campo id="nc-cat" t="Categoria" sx={{ flex: '1 1 180px' }}>
            <TextField id="nc-cat" fullWidth size="small" placeholder="Selecionar" value={cat} onClick={() => setEscolher(true)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEscolher(true); } }}
              slotProps={{ htmlInput: { readOnly: true, 'aria-haspopup': 'dialog', style: { cursor: 'pointer' } }, input: { endAdornment: cat && (
                <InputAdornment position="end"><IconButton size="small" aria-label="Todas as categorias" onKeyDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); setCat(''); }}><Close fontSize="small" /></IconButton></InputAdornment>) } }} />
          </Campo>
          <Campo id="nc-prod" t="Produtos" obrig sx={{ flex: '2 1 220px' }}>
            <Autocomplete id="nc-prod" size="small" options={daFilial.filter((p) => !cat || catDe(p) === cat)} value={linha.produto} noOptionsText="Nenhum produto"
              onChange={(_, v) => setLinha(v ? { produto: v, qtd: Number(linha.qtd) > 0 ? linha.qtd : '1', valor: brl(v.preco) } : VAZIO)}
              getOptionLabel={(o: any) => o.nome} getOptionKey={(o: any) => o.id} isOptionEqualToValue={(a: any, b: any) => a.id === b.id}
              renderInput={(p) => <TextField {...p} placeholder="Selecionar" />} />
          </Campo>
          <Campo id="nc-qtd" t="Quantidade" obrig sx={{ flex: '0 1 100px' }}>
            <TextField id="nc-qtd" type="number" size="small" value={linha.qtd} onChange={(e) => setLinha({ ...linha, qtd: e.target.value })} slotProps={{ htmlInput: { min: 0, step: 1 } }} />
          </Campo>
          <Campo id="nc-valor" t="Valor" sx={{ flex: '0 1 120px' }}>
            <TextField id="nc-valor" size="small" value={linha.valor} onChange={(e) => setLinha({ ...linha, valor: brl(lerDinheiro(e.target.value)) })} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          </Campo>
          <Button variant="outlined" aria-label="Adicionar produto" onClick={adicionar} sx={{ minWidth: 48, height: 40 }}><Add /></Button>
        </Stack>
        {itens.map((i, n) => (
          <Stack key={n} direction="row" alignItems="center" gap={1.5} sx={{ mt: n ? 0 : 2, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography flex={1} minWidth={0} noWrap fontWeight={600}>{i.qtd}× {i.nome}</Typography>
            <Typography fontSize={13} color="text.secondary">{brl(i.valor_unit)} un.</Typography>
            <Typography fontWeight={600}>{brl(i.qtd * i.valor_unit)}</Typography>
            <IconButton size="small" aria-label={`Remover ${i.nome}`} onClick={() => setItens(itens.filter((_, k) => k !== n))}><DeleteOutline fontSize="small" /></IconButton>
          </Stack>
        ))}
        {itens.length ? <Typography align="right" fontWeight={700} mt={1.5}>Total {brl(itens.reduce((s, i) => s + i.qtd * i.valor_unit, 0))}</Typography>
          : <Typography align="center" color="text.secondary" fontSize={14} sx={{ py: 4 }}>Não há produtos na comanda.</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button variant="outlined" color="inherit" onClick={fechar}>Cancelar</Button>
        <Button variant="contained" onClick={salvar} disabled={salvando}>Salvar comanda</Button>
      </DialogActions>

      <Dialog open={escolher} onClose={() => setEscolher(false)} fullWidth maxWidth="xs">
        <DialogTitle>Selecione uma categoria</DialogTitle>
        <DialogContent>
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
            {['', ...categorias].map((c) => (
              <Button key={c} variant="outlined" color={c && c === cat ? 'primary' : 'inherit'} sx={{ height: 88, textTransform: 'none', overflowWrap: 'anywhere' }}
                onClick={() => { if (c && c !== cat) { setCat(c); setLinha(VAZIO); } setEscolher(false); }}>{c || 'Cancelar'}</Button>
            ))}
          </Box>
          {!categorias.length && <Typography color="text.secondary" fontSize={14} mt={2}>Esta filial ainda não tem produtos. Cadastre em Cadastros › Produtos.</Typography>}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
