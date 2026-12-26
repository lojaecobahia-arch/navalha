import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box, Button, Checkbox, FormControlLabel, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import PhotoCamera from '@mui/icons-material/PhotoCamera';
import DeleteOutline from '@mui/icons-material/Delete';
import PictureAsPdf from '@mui/icons-material/PictureAsPdf';
import Info from '@mui/icons-material/Info';
import Secao from '../components/Secao';
import { COR, Dica, RodapeForm } from '../components/Fin';
import { api, alertaErro, brl, toast } from '../api';
import { lerDinheiro } from '../financeiro';

const DIAS = [['Segunda-feira', 1], ['Terça-feira', 2], ['Quarta-feira', 3], ['Quinta-feira', 4], ['Sexta-feira', 5], ['Sábado', 6], ['Domingo', 0]] as const;
const VAZIO = { catServicos: [], servicos: [], profissionais: [], dias: [], catProdutos: [], produtos: [] };

/** Título de seção com o ícone de informação ("Serviços  Serviços adicionados. ⓘ"). */
const DicaTitulo = ({ texto }: { texto: string }) => (
  <Tooltip title={texto} arrow><Info sx={{ fontSize: 20, color: '#241D18', cursor: 'help', verticalAlign: 'text-bottom' }} /></Tooltip>
);

/** Linha "campos + botão verde +" e a lista do que já foi adicionado. */
function Adicionaveis({ campos, adicionar, cab, linhas, remover, vazio }: {
  campos: ReactNode; adicionar: () => void; cab: string[]; linhas: ReactNode[][]; remover: (i: number) => void; vazio: string;
}) {
  return (
    <Box>
      <Stack direction="row" spacing={2.5} alignItems="flex-start">
        <Grid container spacing={2.5} flex={1}>{campos}</Grid>
        <IconButton onClick={adicionar} aria-label="Adicionar" sx={{ bgcolor: COR.verde, color: '#fff', borderRadius: 1, width: 52, height: 52, '&:hover': { bgcolor: COR.verdeEsc } }}><Add /></IconButton>
      </Stack>
      {linhas.length ? (
        <Table size="small" sx={{ mt: 3, border: '1px solid #F3EFEB' }}>
          <TableHead><TableRow>{[...cab, ''].map((h, i) => <TableCell key={i} sx={{ fontWeight: 600 }}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {linhas.map((l, i) => (
              <TableRow key={i}>
                {l.map((c, j) => <TableCell key={j}>{c}</TableCell>)}
                <TableCell align="right" sx={{ width: 60 }}><IconButton onClick={() => remover(i)} sx={{ color: COR.rosa }} aria-label="Remover"><DeleteOutline /></IconButton></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <Typography align="center" sx={{ color: COR.texto, fontFamily: 'Fraunces, Georgia, serif', fontSize: 22, fontWeight: 500, pt: 5, pb: 1 }}>{vazio}</Typography>}
    </Box>
  );
}

export default function PlanoForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const arquivo = useRef<HTMLInputElement>(null);
  const [op, setOp] = useState<any>({ servicos: [], produtos: [], categoriasServico: [], categoriasProduto: [], profissionais: [] });
  const [f, setF] = useState<any>({ nome: '', valor: '', cor: '#946C12', taxa_cashback: '', qtde_disponivel: '', bloqueio_dias: '', max_simultaneos: 1, periodicidade_dias: '', oculto: false });
  const [contrato, setContrato] = useState<{ nome: string; dados: string } | null>(null);
  const [regras, setRegras] = useState<any>(VAZIO);
  const [novo, setNovo] = useState<any>({ catS: '', catSD: '', serv: '', servD: '', servG: '0', catP: '', catPD: '', prod: '', prodV: brl(0) });
  const [erros, setErros] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api.get('/planos/opcoes').then((r) => {
      setOp(r.data);
      if (!id) setRegras({ ...VAZIO, profissionais: r.data.profissionais.map((p: any) => p.id) });
    }).catch(alertaErro);
    if (id) api.get(`/planos/${id}`).then(({ data: p }) => {
      setF({ nome: p.nome, valor: brl(p.valor), cor: p.cor || '#1E88E5', taxa_cashback: p.taxa_cashback ?? '', qtde_disponivel: p.qtde_disponivel ?? '',
        bloqueio_dias: p.bloqueio_dias ?? '', max_simultaneos: p.max_simultaneos || 1, periodicidade_dias: p.periodicidade_dias ?? '', oculto: !!p.oculto });
      setRegras(p.regras);
      if (p.contrato) setContrato({ nome: p.contrato_nome || 'contrato.pdf', dados: p.contrato });
    }).catch(alertaErro);
  }, [id]);

  const nome = (lista: any[], i: number) => lista.find((x) => x.id === i)?.nome ?? '—';
  const valorTotal = useMemo(() => regras.servicos.reduce((s: number, r: any) => s + (op.servicos.find((x: any) => x.id === r.servico_id)?.preco || 0), 0), [regras, op]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const setN = (k: string) => (e: any) => setNovo({ ...novo, [k]: e.target.value });
  const pct = (v: string) => { const n = Number(v); return v !== '' && n >= 0 && n <= 100; };
  const add = (lista: string, item: any, ok: boolean, msg: string, limpar: Record<string, string>) => {
    if (!ok) { toast(msg, 'error'); return; }
    setRegras({ ...regras, [lista]: [...regras[lista], item] });
    setNovo({ ...novo, ...limpar });
  };
  const rem = (lista: string) => (i: number) => setRegras({ ...regras, [lista]: regras[lista].filter((_: any, j: number) => j !== i) });
  const alternar = (lista: string, v: number) => setRegras({ ...regras, [lista]: regras[lista].includes(v) ? regras[lista].filter((x: number) => x !== v) : [...regras[lista], v] });

  const lerContrato = (file?: File) => {
    if (!file) return;
    if (file.type !== 'application/pdf') { toast('Envie o contrato em PDF', 'error'); return; }
    if (file.size > 5 * 1024 * 1024) { toast('O PDF pode ter no máximo 5 MB', 'error'); return; }
    const r = new FileReader();
    r.onload = () => setContrato({ nome: file.name, dados: String(r.result) });
    r.readAsDataURL(file);
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = { nome: !f.nome.trim(), valor: !(lerDinheiro(f.valor) > 0) };
    setErros(er);
    if (Object.values(er).some(Boolean)) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setEnviando(true);
    try {
      const corpo = { ...f, valor: lerDinheiro(f.valor), regras, contrato: contrato?.dados ?? null, contrato_nome: contrato?.nome };
      if (id) await api.put(`/planos/${id}`, corpo); else await api.post('/planos', corpo);
      toast(id ? 'Plano atualizado' : 'Plano criado');
      nav('/assinaturas/planos');
    } catch (e) { alertaErro(e); } finally { setEnviando(false); }
  };
  const obrig = (k: string) => (erros[k] ? { error: true, helperText: 'Campo obrigatório' } : {});
  const md4 = { xs: 12, md: 4 };

  return (
    <Box component="form" onSubmit={enviar} noValidate>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3}>
          <Grid size={md4}><TextField fullWidth label="Nome *" value={f.nome} onChange={set('nome')} {...obrig('nome')} /></Grid>
          <Grid size={md4}>
            <TextField fullWidth label="Valor do plano *" value={f.valor} onChange={(e) => setF({ ...f, valor: brl(lerDinheiro(e.target.value)) })} {...obrig('valor')}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          </Grid>
          <Grid size={md4}>
            <TextField fullWidth label="Cor personalizada" type="color" value={f.cor} onChange={set('cor')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { style: { height: 24, padding: '16px 14px' } } }} />
          </Grid>
          <Grid size={md4}>
            <TextField fullWidth label="Taxa Cashback" type="number" value={f.taxa_cashback} onChange={set('taxa_cashback')}
              slotProps={{ htmlInput: { min: 0, max: 100, step: '0.5' }, input: { endAdornment: <Dica texto="Percentual do valor pago que volta como crédito para o assinante usar na barbearia." /> } }} />
          </Grid>
          <Grid size={md4}>
            <TextField fullWidth label="Qtde. disponível" type="number" value={f.qtde_disponivel} onChange={set('qtde_disponivel')}
              slotProps={{ htmlInput: { min: 0 }, input: { endAdornment: <Dica texto="Quantas assinaturas deste plano podem ser vendidas. Vazio = sem limite." /> } }} />
          </Grid>
          <Grid size={md4}>
            <TextField select fullWidth label="Bloqueio de assinatura (Dias)" value={f.bloqueio_dias} onChange={set('bloqueio_dias')}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">Sem bloqueio</MenuItem>
              {[30, 60, 90].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={md4}>
            <TextField select fullWidth label="Quantidade máxima de serviços simultâneos *" value={f.max_simultaneos} onChange={set('max_simultaneos')}>
              {[1, 2, 4].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={md4}>
            <TextField select fullWidth label="Periodicidade de atendimento (dias)" value={f.periodicidade_dias} onChange={set('periodicidade_dias')}>
              <MenuItem value=""><em>Sem periodicidade</em></MenuItem>
              {[7, 15, 21, 30].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={md4} sx={{ display: 'flex', alignItems: 'center' }}>
            <FormControlLabel control={<Checkbox checked={f.oculto} onChange={(e) => setF({ ...f, oculto: e.target.checked })} />} label="Oculto" sx={{ color: COR.texto }} />
          </Grid>
        </Grid>
      </Secao>

      <Secao titulo="Valores" sub="Valores do plano">
        <TextField label="Valor total do plano" value={brl(valorTotal)} disabled sx={{ width: { xs: '100%', md: '50%' } }}
          slotProps={{ inputLabel: { shrink: true }, input: { endAdornment: <Dica texto="Soma do preço de tabela dos serviços incluídos no plano (uma vez cada)." /> } }} />
      </Secao>

      <Secao titulo="Contrato" sub="Adicione o contrato do plano.">
        <input ref={arquivo} type="file" accept="application/pdf" hidden onChange={(e) => { lerContrato(e.target.files?.[0]); e.target.value = ''; }} />
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <Button variant="contained" startIcon={<PhotoCamera />} onClick={() => arquivo.current?.click()} sx={{ bgcolor: 'var(--nv-primaria)', px: 2.5, py: 1.2 }}>
            {contrato ? 'Trocar contrato' : 'Adicionar contrato'}
          </Button>
          <DicaTitulo texto="Arquivo PDF de até 5 MB. O cliente vê este contrato ao assinar o plano." />
          {contrato && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ border: '1px solid #F3EFEB', borderRadius: 1, px: 1.5, py: 0.5 }}>
              <PictureAsPdf sx={{ color: '#E5484D' }} />
              <Typography component="a" href={contrato.dados} download={contrato.nome} sx={{ color: 'text.primary' }}>{contrato.nome}</Typography>
              <IconButton size="small" onClick={() => setContrato(null)} aria-label="Remover contrato"><DeleteOutline fontSize="small" /></IconButton>
            </Stack>
          )}
        </Stack>
      </Secao>

      <Secao titulo="Categorias de serviço" sub={<>Categorias de serviço adicionadas. <DicaTitulo texto="Desconto aplicado a todos os serviços da categoria." /></>}>
        <Adicionaveis vazio="Nenhuma categoria adicionada!" cab={['Categoria', 'Desconto (%)']} remover={rem('catServicos')}
          linhas={regras.catServicos.map((c: any) => [c.categoria, `${c.desconto}%`])}
          adicionar={() => add('catServicos', { categoria: novo.catS, desconto: Number(novo.catSD) },
            !!novo.catS && pct(novo.catSD) && !regras.catServicos.some((c: any) => c.categoria === novo.catS), 'Escolha a categoria e um desconto de 0 a 100%', { catS: '', catSD: '' })}
          campos={<>
            <Grid size={{ xs: 12, md: 6.3 }}>
              <TextField select fullWidth label="Categoria *" value={novo.catS} onChange={setN('catS')}>
                {op.categoriasServico.map((c: string) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 5.7 }}><TextField fullWidth type="number" label="Desconto (%) *" value={novo.catSD} onChange={setN('catSD')} /></Grid>
          </>} />
      </Secao>

      <Secao titulo="Serviços" sub={<>Serviços adicionados. <DicaTitulo texto="Desconto de cada serviço no plano. 100% = serviço incluso." /></>}>
        <Adicionaveis vazio="Nenhum serviço adicionado!" cab={['Serviço', 'Desconto (%)', 'Qtde. gratuitos']} remover={rem('servicos')}
          linhas={regras.servicos.map((s: any) => [nome(op.servicos, s.servico_id), `${s.desconto}%`, s.gratuitos || 'Sem limite'])}
          adicionar={() => add('servicos', { servico_id: Number(novo.serv), desconto: Number(novo.servD), gratuitos: Number(novo.servG) || 0 },
            !!novo.serv && pct(novo.servD) && !regras.servicos.some((s: any) => s.servico_id === Number(novo.serv)), 'Escolha o serviço e um desconto de 0 a 100%', { serv: '', servD: '', servG: '0' })}
          campos={<>
            <Grid size={{ xs: 12, md: 5 }}>
              <TextField select fullWidth label="Serviço *" value={novo.serv} onChange={setN('serv')}>
                {op.servicos.map((s: any) => <MenuItem key={s.id} value={s.id}>{s.nome}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 3.5 }}><TextField fullWidth type="number" label="Desconto (%) *" value={novo.servD} onChange={setN('servD')} /></Grid>
            <Grid size={{ xs: 12, md: 3.5 }}>
              <TextField fullWidth type="number" label="Qtde. gratuitos *" value={novo.servG} onChange={setN('servG')}
                slotProps={{ htmlInput: { min: 0 }, input: { endAdornment: <Dica texto="Quantas vezes por mês o serviço sai de graça. 0 = sem limite (respeitando a periodicidade)." /> } }} />
            </Grid>
          </>} />
      </Secao>

      <Secao titulo="Profissionais que atendem ao plano">
        <Stack>
          {op.profissionais.map((p: any) => (
            <FormControlLabel key={p.id} label={p.nome} sx={{ color: COR.texto }}
              control={<Checkbox checked={regras.profissionais.includes(p.id)} onChange={() => alternar('profissionais', p.id)} />} />
          ))}
        </Stack>
      </Secao>

      <Secao titulo="Dias de gratuidade" sub={<>Dias adicionados. <DicaTitulo texto="Dias da semana em que o assinante usa os serviços gratuitos do plano." /></>}>
        <Stack>
          {DIAS.map(([n, d]) => (
            <FormControlLabel key={d} label={n} sx={{ color: COR.texto }} control={<Checkbox checked={regras.dias.includes(d)} onChange={() => alternar('dias', d)} />} />
          ))}
        </Stack>
      </Secao>

      <Secao titulo="Categorias de produto" sub={<>Categorias de produto adicionadas. <DicaTitulo texto="Desconto do assinante em todos os produtos da categoria." /></>}>
        <Adicionaveis vazio="Nenhuma categoria adicionada!" cab={['Categoria', 'Desconto (%)']} remover={rem('catProdutos')}
          linhas={regras.catProdutos.map((c: any) => [c.categoria, `${c.desconto}%`])}
          adicionar={() => add('catProdutos', { categoria: novo.catP, desconto: Number(novo.catPD) },
            !!novo.catP && pct(novo.catPD) && !regras.catProdutos.some((c: any) => c.categoria === novo.catP), 'Escolha a categoria e um desconto de 0 a 100%', { catP: '', catPD: '' })}
          campos={<>
            <Grid size={{ xs: 12, md: 6.3 }}>
              <TextField select fullWidth label="Categoria *" value={novo.catP} onChange={setN('catP')}>
                {op.categoriasProduto.map((c: string) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 5.7 }}><TextField fullWidth type="number" label="Desconto (%) *" value={novo.catPD} onChange={setN('catPD')} /></Grid>
          </>} />
      </Secao>

      <Secao titulo="Produtos" sub={<>Produtos adicionados. <DicaTitulo texto="Preço especial do produto para o assinante." /></>}>
        <Adicionaveis vazio="Nenhum produto adicionado!" cab={['Produto', 'Valor']} remover={rem('produtos')}
          linhas={regras.produtos.map((p: any) => [nome(op.produtos, p.produto_id), brl(p.valor)])}
          adicionar={() => add('produtos', { produto_id: Number(novo.prod), valor: lerDinheiro(novo.prodV) },
            !!novo.prod && !regras.produtos.some((p: any) => p.produto_id === Number(novo.prod)), 'Escolha o produto e informe o valor', { prod: '', prodV: brl(0) })}
          campos={<>
            <Grid size={{ xs: 12, md: 6.3 }}>
              <TextField select fullWidth label="Produto *" value={novo.prod} onChange={setN('prod')}>
                {op.produtos.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 5.7 }}><TextField fullWidth label="Valor *" value={novo.prodV} onChange={(e) => setNovo({ ...novo, prodV: brl(lerDinheiro(e.target.value)) })} slotProps={{ htmlInput: { inputMode: 'numeric' } }} /></Grid>
          </>} />
      </Secao>

      <RodapeForm voltar={() => nav('/assinaturas/planos')} enviando={enviando} />
    </Box>
  );
}
