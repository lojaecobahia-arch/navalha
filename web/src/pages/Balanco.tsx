import { useEffect, useState } from 'react';
import { Box, Card, Chip, Divider, Stack, TextField, Tooltip, Typography } from '@mui/material';
import Info from '@mui/icons-material/Info';
import Secao from '../components/Secao';
import { BotaoFiltrar, COR, Nada, TabelaRegistros, type Coluna } from '../components/Fin';
import { api, alertaErro, brl, dataBR } from '../api';
import { CampoFilial, useFiltrosFin } from './ContasFin';

const STATUS: Record<string, Record<string, [string, any]>> = {
  receber: { pago: ['Recebido', 'success'], vencido: ['Não recebido', 'error'], aberto: ['A receber', 'warning'] },
  pagar: { pago: ['Pago', 'success'], vencido: ['Vencido', 'error'], aberto: ['A pagar', 'warning'] },
};

export default function Balanco() {
  const [f, setF] = useFiltrosFin();
  const [res, setRes] = useState<any>(null);
  const carregar = (filtros = f) => {
    api.get('/financeiro/balanco', { params: { filial: filtros.filial, de: filtros.de, ate: filtros.ate } }).then((r) => setRes(r.data)).catch(alertaErro);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, []);

  const colunas: Coluna<any>[] = [
    { titulo: 'Vencimento', valor: (l) => dataBR(l.vencimento) },
    { titulo: 'Descrição', valor: (l) => l.descricao },
    { titulo: 'Categoria', valor: (l) => [l.categoria, l.subcategoria].filter(Boolean).join(' / ') || '--' },
    { titulo: 'Tipo', valor: (l) => (l.tipo === 'receber' ? 'Receita' : 'Despesa') },
    { titulo: 'Forma de pagamento', valor: (l) => l.forma || '--' },
    { titulo: 'Valor', valor: (l) => (l.tipo === 'pagar' ? '-' : '') + brl(l.valor_final),
      render: (l) => <Typography fontWeight={600} color={l.tipo === 'pagar' ? 'error.main' : 'success.main'}>{l.tipo === 'pagar' ? '- ' : '+ '}{brl(l.valor_final)}</Typography> },
    { titulo: 'Status', valor: (l) => STATUS[l.tipo][l.status][0], render: (l) => <Chip size="small" variant="outlined" label={STATUS[l.tipo][l.status][0]} color={STATUS[l.tipo][l.status][1]} /> },
  ];
  const t = res?.totais;
  const resumo = (r: string, v: number, cor?: string) => (
    <Box><Typography color="text.secondary">{r}</Typography><Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 700, fontSize: 24, color: cor || COR.texto }}>{brl(v)}</Typography></Box>
  );

  return (
    <Box>
      <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
        <Stack component="form" direction={{ xs: 'column', md: 'row' }} spacing={3} onSubmit={(e) => { e.preventDefault(); carregar(f); }}>
          <Box sx={{ flex: 1.4 }}><CampoFilial value={f.filial} onChange={(v) => setF({ ...f, filial: v })} /></Box>
          {(['de', 'ate'] as const).map((k) => (
            <Box key={k} sx={{ flex: 1 }}>
              <TextFieldData label={k === 'de' ? 'Data inicial de vencimento' : 'Data final de vencimento'} value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} />
            </Box>
          ))}
          <Box sx={{ display: 'flex' }}><BotaoFiltrar type="submit" /></Box>
          <Box sx={{ flex: 0.4, display: { xs: 'none', lg: 'block' } }} />
        </Stack>
      </Secao>
      <Card>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 4, py: 3 }}>
          <Typography variant="h6" fontWeight={500}>Movimentações</Typography>
          <Tooltip arrow title="Receitas e despesas com vencimento no período. Entradas e saídas somam só o que já foi recebido ou pago.">
            <Info sx={{ fontSize: 22, color: '#241D18', cursor: 'help' }} />
          </Tooltip>
        </Stack>
        <Divider />
        <Box sx={{ p: 4, pt: res?.itens.length ? 4 : 1 }}>
          {res && !res.itens.length && <Nada />}
          {res && !!res.itens.length && (
            <>
              <Stack direction="row" spacing={6} flexWrap="wrap" useFlexGap mb={4}>
                {resumo('Entradas', t.entradas, '#2E7D5B')}
                {resumo('Saídas', t.saidas, '#B23A3A')}
                {resumo('Saldo', t.saldo, t.saldo < 0 ? '#B23A3A' : undefined)}
                {resumo('A receber', t.aReceber)}
                {resumo('A pagar', t.aPagar)}
              </Stack>
              <TabelaRegistros colunas={colunas} linhas={res.itens.map((l: any) => ({ ...l, id: l.uid }))} nomeCsv="balanco.csv" carregar={() => carregar(f)} />
            </>
          )}
        </Box>
      </Card>
    </Box>
  );
}

function TextFieldData({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <TextField type="date" fullWidth label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={{ '& input': { py: 2.3 } }} />;
}
