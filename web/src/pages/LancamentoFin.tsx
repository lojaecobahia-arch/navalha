import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { Autocomplete, Box, Button, Card, Checkbox, FormControlLabel, IconButton, MenuItem, Stack, TextField, Tooltip } from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import CheckBox from '@mui/icons-material/CheckBox';
import Info from '@mui/icons-material/Info';
import Secao from '../components/Secao';
import { COR, Dica } from '../components/Fin';
import { api, alertaErro, brl, toast } from '../api';
import { lerDinheiro } from '../financeiro';
import { ymd } from '../datas';
import { CampoFilial } from './ContasFin';
import { DialogoCadastro } from './CadastroFinanceiro';

const CONDICOES = [{ id: 'avista', nome: 'À Vista' }, { id: 'parcelado', nome: 'Parcelado' }];
const linha = { display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 } as const;

export default function LancamentoFin({ tipo }: { tipo: 'pagar' | 'receber' }) {
  const despesa = tipo === 'pagar';
  const { id } = useParams();
  const nav = useNavigate();
  const [cats, setCats] = useState<any[]>([]);
  const [formas, setFormas] = useState<any[]>([]);
  const [contas, setContas] = useState<any[]>([]);
  const [novaCat, setNovaCat] = useState<any | null>(null);
  const [registro, setRegistro] = useState<any>(null);

  const carregarCats = () => api.get('/financeiro/cadastros/categorias', { params: { tipo } }).then((r) => { setCats(r.data); return r.data as any[]; }).catch((e) => { alertaErro(e); return [] as any[]; });
  useEffect(() => {
    carregarCats();
    api.get(`/financeiro/cadastros/${despesa ? 'formas-despesa' : 'formas-comanda'}`).then((r) => setFormas(r.data)).catch(alertaErro);
    api.get('/financeiro/cadastros/contas').then((r) => setContas(r.data)).catch(alertaErro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo]);
  useEffect(() => {
    if (!id) { setRegistro(null); return; }
    api.get(`/financeiro/movimentacoes/${id}`).then((r) => setRegistro(r.data)).catch(alertaErro);
  }, [id]);

  const f = useFormik({
    enableReinitialize: true,
    initialValues: {
      filial_id: registro?.filial_id ?? '', descricao: registro?.descricao ?? '', valor: registro?.valor ?? 0,
      categoria_id: registro?.categoria_id ?? null, subcategoria_id: registro?.subcategoria_id ?? null,
      desconto_pct: registro?.desconto_pct || '', juros_pct: registro?.juros_pct || '', observacoes: registro?.observacoes ?? '',
      repetir: false, repeticoes: 12, condicao: registro?.condicao ?? (despesa ? 'avista' : ''), parcelas: 2,
      forma_id: registro?.forma_id ?? null, conta_id: registro?.conta_id ?? null, vencimento: registro?.vencimento ?? ymd(new Date()),
    },
    validationSchema: Yup.object({
      filial_id: Yup.mixed().required('Campo obrigatório'),
      descricao: Yup.string().trim().required('Campo obrigatório'),
      valor: Yup.number().moreThan(0, 'Informe o valor'),
      categoria_id: Yup.number().nullable().required('Campo obrigatório'),
      desconto_pct: Yup.number().min(0, 'Mínimo 0').max(100, 'Máximo 100'),
      juros_pct: Yup.number().min(0, 'Mínimo 0').max(100, 'Máximo 100'),
      condicao: Yup.string().required('Campo obrigatório'),
      parcelas: Yup.number().when('condicao', { is: 'parcelado', then: (s) => s.min(2, 'De 2 a 24').max(24, 'De 2 a 24') }),
      repeticoes: Yup.number().when('repetir', { is: true, then: (s) => s.min(2, 'De 2 a 36').max(36, 'De 2 a 36') }),
      forma_id: Yup.number().nullable().required('Campo obrigatório'),
      conta_id: despesa ? Yup.number().nullable() : Yup.number().nullable().required('Campo obrigatório'),
      vencimento: Yup.string().required('Campo obrigatório'),
    }),
    onSubmit: async (v) => {
      try {
        const corpo = { ...v, tipo, desconto_pct: Number(v.desconto_pct) || 0, juros_pct: Number(v.juros_pct) || 0, repetir: despesa && v.repetir };
        if (id) {
          await api.put(`/financeiro/movimentacoes/${id}`, corpo);
          toast(despesa ? 'Despesa atualizada' : 'Receita atualizada');
        } else {
          const { data } = await api.post('/financeiro/movimentacoes', corpo);
          toast(data.ids.length > 1 ? `${data.ids.length} lançamentos criados` : despesa ? 'Despesa criada' : 'Receita criada');
        }
        nav(`/financeiro/contas-${tipo}`);
      } catch (e) { alertaErro(e); }
    },
  });
  const v = f.values;
  const erro = (k: keyof typeof v) => ({ error: !!(f.touched[k] && f.errors[k]), helperText: f.touched[k] && (f.errors[k] as string) });
  const final = (Number(v.valor) || 0) * (1 - (Number(v.desconto_pct) || 0) / 100) * (1 + (Number(v.juros_pct) || 0) / 100);

  const primarias = cats.filter((c) => !c.pai_id);
  const subs = cats.filter((c) => c.pai_id && c.pai_id === v.categoria_id);
  const porId = (lista: any[], x: any) => lista.find((i) => i.id === x) || null;

  /** Despesa usa campos com busca e ícone de ajuda; receita usa listas simples nas categorias. */
  const busca = (k: 'categoria_id' | 'subcategoria_id' | 'forma_id' | 'conta_id', rotulo: string, lista: any[], dica: string, extra?: (x: any) => void) => (
    <Autocomplete options={lista} value={porId(lista, v[k])} getOptionLabel={(o: any) => o.nome} isOptionEqualToValue={(a: any, b: any) => a.id === b.id}
      onChange={(_, o: any) => { f.setFieldValue(k, o?.id ?? null); extra?.(o); }} onBlur={() => f.setFieldTouched(k)}
      popupIcon={<Tooltip title={dica} arrow><Info sx={{ fontSize: 20, color: '#241D18' }} /></Tooltip>} sx={{ '& .MuiAutocomplete-popupIndicator': { transform: 'none' } }}
      noOptionsText="Nenhuma opção" renderInput={(p) => <TextField {...p} label={rotulo} {...erro(k)} />} />
  );
  const lista = (k: 'categoria_id' | 'subcategoria_id', rotulo: string, itens: any[], extra?: () => void) => (
    <TextField select fullWidth label={rotulo} value={v[k] ?? ''} onChange={(e) => { f.setFieldValue(k, e.target.value === '' ? null : Number(e.target.value)); extra?.(); }}
      onBlur={() => f.setFieldTouched(k)} {...erro(k)} disabled={k === 'subcategoria_id' && !subs.length}>
      {k === 'subcategoria_id' && <MenuItem value="">Nenhuma</MenuItem>}
      {itens.map((c) => <MenuItem key={c.id} value={c.id}>{c.nome}</MenuItem>)}
    </TextField>
  );
  const dicaCat = 'Cadastre categorias em Financeiro → Cadastros → Categorias Financeiras ou no botão +.';

  return (
    <Box component="form" onSubmit={f.handleSubmit}>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Stack spacing={3.5}>
          <Box sx={linha}>
            <CampoFilial obrigatorio value={v.filial_id} onChange={(x) => f.setFieldValue('filial_id', x)} erro={!!(f.touched.filial_id && f.errors.filial_id)} />
            <TextField label="Descrição *" name="descricao" value={v.descricao} onChange={f.handleChange} onBlur={f.handleBlur} {...erro('descricao')} />
          </Box>
          <Box sx={linha}>
            <TextField label="Valor *" value={v.valor ? brl(v.valor) : ''} placeholder="R$ 0,00" onChange={(e) => f.setFieldValue('valor', lerDinheiro(e.target.value))}
              onBlur={() => f.setFieldTouched('valor')} error={!!(f.touched.valor && f.errors.valor)}
              helperText={(f.touched.valor && (f.errors.valor as string)) || (final !== v.valor && v.valor ? `Valor final com descontos e juros: ${brl(final)}` : '')} />
            <Stack direction="row" spacing={6} alignItems="flex-start">
              <Box flex={1}>
                {despesa ? busca('categoria_id', 'Categoria *', primarias, dicaCat, () => f.setFieldValue('subcategoria_id', null))
                  : lista('categoria_id', 'Categoria *', primarias, () => f.setFieldValue('subcategoria_id', null))}
              </Box>
              <Tooltip title="Nova categoria">
                <IconButton onClick={() => setNovaCat({})} sx={{ bgcolor: COR.verde, color: '#fff', borderRadius: 1, width: 64, height: 64, '&:hover': { bgcolor: COR.verdeEsc } }}><Add /></IconButton>
              </Tooltip>
            </Stack>
          </Box>
          <Box sx={linha}>
            {despesa ? busca('subcategoria_id', 'Subcategoria', subs, 'Escolha primeiro a categoria. As subcategorias são as que têm essa categoria como primária.')
              : lista('subcategoria_id', 'Subcategoria', subs)}
            <TextField type="number" label="Descontos (%)" name="desconto_pct" value={v.desconto_pct} onChange={f.handleChange} onBlur={f.handleBlur} {...erro('desconto_pct')} />
          </Box>
          <Box sx={linha}>
            <TextField type="number" label="Juros (%)" name="juros_pct" value={v.juros_pct} onChange={f.handleChange} onBlur={f.handleBlur} {...erro('juros_pct')} />
            <TextField label="Observações" name="observacoes" value={v.observacoes} onChange={f.handleChange} />
          </Box>
        </Stack>
      </Secao>

      <Secao titulo="Condição de pagamento">
        <Stack spacing={3.5}>
          {despesa ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 2fr' }, gap: 3, alignItems: 'start' }}>
              <Stack direction="row" alignItems="flex-start" sx={{ pt: 1 }}>
                <FormControlLabel disabled={!!id || v.condicao === 'parcelado'} label="Repetir lançamento?" sx={{ '& .MuiFormControlLabel-label': { color: COR.lilas, fontSize: 17 } }}
                  control={<Checkbox checked={v.repetir} onChange={(e) => f.setFieldValue('repetir', e.target.checked)} />} />
                <Tooltip arrow title="Cria o mesmo lançamento todo mês, com o valor cheio, pelo número de meses escolhido. Use para contas fixas como aluguel e internet.">
                  <Info sx={{ fontSize: 20, color: COR.lilas, mt: -0.5 }} />
                </Tooltip>
              </Stack>
              <TextField select label="Condição de pagamento *" name="condicao" value={v.condicao} onChange={f.handleChange} disabled={!!id || v.repetir} slotProps={{ inputLabel: { shrink: true } }}>
                {CONDICOES.map((c) => <MenuItem key={c.id} value={c.id}>{c.nome}</MenuItem>)}
              </TextField>
              {busca('forma_id', 'Forma de pagamento *', formas, 'Cadastre em Financeiro → Cadastros → Formas de pagamento → De despesa.')}
            </Box>
          ) : (
            <Box sx={linha}>
              <Autocomplete options={CONDICOES} value={CONDICOES.find((c) => c.id === v.condicao) || null} getOptionLabel={(o) => o.nome} disabled={!!id}
                onChange={(_, o) => f.setFieldValue('condicao', o?.id ?? '')} onBlur={() => f.setFieldTouched('condicao')}
                popupIcon={<Tooltip title="À vista: um lançamento. Parcelado: o valor é dividido em parcelas mensais." arrow><Info sx={{ fontSize: 20, color: '#241D18' }} /></Tooltip>}
                sx={{ '& .MuiAutocomplete-popupIndicator': { transform: 'none' } }} renderInput={(p) => <TextField {...p} label="Condição de pagamento *" {...erro('condicao')} />} />
              {busca('forma_id', 'Forma de pagamento *', formas, 'Cadastre em Financeiro → Cadastros → Formas de pagamento → De comanda.')}
            </Box>
          )}
          {(v.repetir || v.condicao === 'parcelado') && !id && (
            <Box sx={linha}>
              {v.repetir
                ? <TextField type="number" label="Repetir por quantos meses? *" name="repeticoes" value={v.repeticoes} onChange={f.handleChange} {...erro('repeticoes')} />
                : <TextField type="number" label="Número de parcelas *" name="parcelas" value={v.parcelas} onChange={f.handleChange} {...erro('parcelas')}
                    slotProps={{ input: { endAdornment: <Dica texto="O valor é dividido igualmente; cada parcela vence um mês depois da anterior." /> } }} />}
            </Box>
          )}
          <Box sx={linha}>
            {busca('conta_id', despesa ? 'Conta bancária' : 'Conta bancária *', contas, 'Cadastre em Financeiro → Cadastros → Contas bancárias.')}
            <TextField type="date" label="Data de vencimento *" name="vencimento" value={v.vencimento} onChange={f.handleChange} slotProps={{ inputLabel: { shrink: true } }} {...erro('vencimento')} />
          </Box>
        </Stack>
      </Secao>

      <Card sx={{ px: 4, py: 4 }}>
        <Stack direction="row" justifyContent="space-between">
          <Button variant="contained" size="large" startIcon={<ArrowBack />} onClick={() => nav(-1)}
            sx={{ bgcolor: COR.rosa, '&:hover': { bgcolor: COR.rosaEsc }, px: 3, py: 1.3, fontSize: 17 }}>Voltar</Button>
          <Button variant="contained" size="large" type="submit" startIcon={<CheckBox />} disabled={f.isSubmitting}
            sx={{ bgcolor: COR.verde, '&:hover': { bgcolor: COR.verdeEsc }, px: 3, py: 1.3, fontSize: 17 }}>Enviar</Button>
        </Stack>
      </Card>

      <DialogoCadastro tipo="categorias" registro={novaCat} tipoCategoria={tipo} fechar={() => setNovaCat(null)}
        salvo={async (novo) => {
          setNovaCat(null);
          const c = (await carregarCats()).find((x) => x.id === novo);
          if (!c) return;
          // Subcategoria nova: já escolhe a categoria primária dela também
          f.setFieldValue('categoria_id', c.pai_id || c.id);
          f.setFieldValue('subcategoria_id', c.pai_id ? c.id : null);
        }} />
    </Box>
  );
}
