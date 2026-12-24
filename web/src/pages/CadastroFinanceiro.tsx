import { useCallback, useEffect, useMemo, useState } from 'react';
import { Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Stack, TextField } from '@mui/material';
import Secao from '../components/Secao';
import { BotaoNovo, Opcoes, TabelaRegistros, type Coluna } from '../components/Fin';
import { api, alertaErro, confirmar, toast } from '../api';

export type TipoCadastro = 'categorias' | 'contas' | 'formas-comanda' | 'formas-despesa';

const TIPO_CAT: Record<string, string> = { pagar: 'Contas a pagar', receber: 'Contas a receber' };
const PRAZO: Record<string, string> = { avista: 'À vista', aprazo: 'A prazo' };
const status = (l: any) => (l.ativo ? 'Ativo' : 'Inativo');
export const BANCOS = [
  '000 - Outros', '001 - BANCO DO BRASIL', '033 - SANTANDER', '077 - BANCO INTER', '104 - CAIXA ECONÔMICA FEDERAL', '197 - STONE',
  '208 - BTG PACTUAL', '212 - BANCO ORIGINAL', '237 - BRADESCO', '260 - NUBANK', '290 - PAGSEGURO', '323 - MERCADO PAGO', '336 - C6 BANK',
  '341 - ITAÚ', '380 - PICPAY', '403 - CORA', '756 - SICOOB', '748 - SICREDI',
];

const CFG: Record<TipoCadastro, { sub: string; csv: string; nomeUm: string; colunas: Coluna<any>[] }> = {
  categorias: {
    sub: 'Categorias financeiras do sistema.', csv: 'categorias-financeiras.csv', nomeUm: 'categoria financeira',
    colunas: [
      { titulo: 'ID', valor: (l) => l.id },
      { titulo: 'Nome', valor: (l) => l.nome },
      { titulo: 'Categoria Primária', valor: (l) => l.categoria_primaria || '--' },
      { titulo: 'Tipo', valor: (l) => TIPO_CAT[l.tipo] },
      { titulo: 'Status', valor: status },
    ],
  },
  contas: {
    sub: 'Contas bancárias do sistema.', csv: 'contas-bancarias.csv', nomeUm: 'conta bancária',
    colunas: [
      { titulo: 'ID', valor: (l) => l.id },
      { titulo: 'Nome', valor: (l) => l.nome },
      { titulo: 'Banco', valor: (l) => l.banco },
      { titulo: 'Tipo da conta', valor: (l) => l.tipo_conta },
      { titulo: 'Status', valor: status },
    ],
  },
  'formas-comanda': {
    sub: 'Formas de pagamento do sistema.', csv: 'formas-pagamento-comanda.csv', nomeUm: 'forma de pagamento',
    colunas: [
      { titulo: 'ID', valor: (l) => l.id },
      { titulo: 'Nome', valor: (l) => l.nome },
      { titulo: 'Tipo', valor: (l) => PRAZO[l.prazo] },
      { titulo: 'Status', valor: status },
    ],
  },
  'formas-despesa': {
    sub: 'Formas de pagamento do sistema.', csv: 'formas-pagamento-despesa.csv', nomeUm: 'forma de pagamento',
    colunas: [
      { titulo: 'ID', valor: (l) => l.id },
      { titulo: 'Nome', valor: (l) => l.nome },
      { titulo: 'Status', valor: status },
    ],
  },
};

/** Formulário de um registro; também usado no botão "+" de categoria do Criar despesa/receita. */
export function DialogoCadastro({ tipo, registro, somenteVer, fechar, salvo, tipoCategoria }: {
  tipo: TipoCadastro; registro: any | null; somenteVer?: boolean; fechar: () => void; salvo: (id?: number) => void; tipoCategoria?: string;
}) {
  const [v, setV] = useState<any>({});
  const [primarias, setPrimarias] = useState<any[]>([]);
  const cfg = CFG[tipo];
  useEffect(() => {
    if (!registro) return;
    setV({ ativo: 1, tipo: tipoCategoria || 'pagar', prazo: 'avista', taxa_pct: 0, tipo_conta: 'Conta corrente', ...registro });
    if (tipo === 'categorias') api.get('/financeiro/cadastros/categorias').then((r) => setPrimarias(r.data.filter((c: any) => !c.pai_id))).catch(alertaErro);
  }, [registro, tipo, tipoCategoria]);
  const campo = (k: string) => ({ value: v[k] ?? '', onChange: (e: any) => setV({ ...v, [k]: e.target.value }), disabled: somenteVer, fullWidth: true });

  const salvar = async () => {
    try {
      const corpo = { ...v, pai_id: v.pai_id || null, ativo: Number(v.ativo) };
      if (v.id) { await api.put(`/financeiro/cadastros/${tipo}/${v.id}`, corpo); toast('Registro atualizado'); salvo(v.id); }
      else { const { data } = await api.post(`/financeiro/cadastros/${tipo}`, corpo); toast('Registro cadastrado'); salvo(data.id); }
    } catch (e) { alertaErro(e); }
  };

  return (
    <Dialog open={!!registro} onClose={fechar} fullWidth maxWidth="sm">
      <DialogTitle>{somenteVer ? 'Visualizar' : v.id ? 'Editar' : 'Cadastrar'} {cfg.nomeUm}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} mt={1}>
          <TextField label="Nome *" {...campo('nome')} autoFocus />
          {tipo === 'categorias' && (
            <>
              <TextField select label="Tipo *" {...campo('tipo')} onChange={(e) => setV({ ...v, tipo: e.target.value, pai_id: '' })} disabled={somenteVer || !!tipoCategoria}>
                <MenuItem value="pagar">Contas a pagar</MenuItem>
                <MenuItem value="receber">Contas a receber</MenuItem>
              </TextField>
              <TextField select label="Categoria primária" {...campo('pai_id')} helperText="Deixe em branco para criar uma categoria primária.">
                <MenuItem value="">-- Nenhuma (é uma categoria primária)</MenuItem>
                {primarias.filter((p) => p.tipo === v.tipo && p.id !== v.id).map((p) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
              </TextField>
            </>
          )}
          {tipo === 'contas' && (
            <>
              <Autocomplete freeSolo options={BANCOS} value={v.banco || ''} disabled={somenteVer}
                onInputChange={(_, val) => setV((x: any) => ({ ...x, banco: val }))} renderInput={(p) => <TextField {...p} label="Banco *" />} />
              <Stack direction="row" spacing={2}>
                <TextField label="Agência" {...campo('agencia')} />
                <TextField label="Conta" {...campo('conta')} />
              </Stack>
              <TextField select label="Tipo da conta *" {...campo('tipo_conta')}>
                {['Conta corrente', 'Conta poupança', 'Conta pagamento'].map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
            </>
          )}
          {tipo === 'formas-comanda' && (
            <Stack direction="row" spacing={2}>
              <TextField select label="Tipo *" {...campo('prazo')}>
                <MenuItem value="avista">À vista</MenuItem>
                <MenuItem value="aprazo">A prazo</MenuItem>
              </TextField>
              <TextField type="number" label="Taxa (%)" {...campo('taxa_pct')} helperText="Taxa cobrada pela operadora" />
            </Stack>
          )}
          {v.id && (
            <TextField select label="Status" {...campo('ativo')}>
              <MenuItem value={1}>Ativo</MenuItem>
              <MenuItem value={0}>Inativo</MenuItem>
            </TextField>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={fechar}>{somenteVer ? 'Fechar' : 'Cancelar'}</Button>
        {!somenteVer && <Button variant="contained" onClick={salvar}>Salvar</Button>}
      </DialogActions>
    </Dialog>
  );
}

export default function CadastroFinanceiro({ tipo }: { tipo: TipoCadastro }) {
  const [lista, setLista] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [ver, setVer] = useState(false);
  const cfg = CFG[tipo];

  const carregar = useCallback(() => { api.get(`/financeiro/cadastros/${tipo}`).then((r) => setLista(r.data)).catch(alertaErro); }, [tipo]);
  useEffect(() => { setLista([]); carregar(); }, [carregar]);
  const colunas = useMemo(() => cfg.colunas, [cfg]);

  const excluir = async (l: any) => {
    if (!(await confirmar(`Excluir "${l.nome}"?`, 'O registro sai da lista de ativos. Lançamentos antigos continuam com o nome.'))) return;
    try { await api.delete(`/financeiro/cadastros/${tipo}/${l.id}`); toast('Excluído'); carregar(); } catch (e) { alertaErro(e); }
  };

  return (
    <Secao titulo="Registros Ativos" sub={cfg.sub}>
      <BotaoNovo onClick={() => { setVer(false); setEdit({}); }} />
      <Divider sx={{ my: 3, borderStyle: 'dashed' }} />
      <TabelaRegistros colunas={colunas} linhas={lista} nomeCsv={cfg.csv} carregar={carregar}
        opcoes={(l) => <Opcoes editar={() => { setVer(false); setEdit(l); }} ver={() => { setVer(true); setEdit(l); }} excluir={() => excluir(l)} />} />
      <DialogoCadastro tipo={tipo} registro={edit} somenteVer={ver} fechar={() => setEdit(null)} salvo={() => { setEdit(null); carregar(); }} />
    </Secao>
  );
}
