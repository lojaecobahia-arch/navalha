import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Autocomplete, Box, Divider, Grid, MenuItem, TextField, Tooltip } from '@mui/material';
import Secao from '../components/Secao';
import { BotaoNovo, Opcoes, RodapeForm, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, confirmar, dataBR, toast } from '../api';
import { ymd } from '../datas';
import { FiltroStatus } from './PreAprovados';

const STATUS: Record<string, string> = { aguardando: 'Aguardando', sucesso: 'Sucesso', erro: 'Erro' };

export default function PreCancelados() {
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => {
    api.get('/assinaturas/pre-cancelados', { params: { status: status || undefined } }).then((r) => setLinhas(r.data)).catch(alertaErro);
  }, [status]);
  useEffect(() => { carregar(); }, [carregar]);

  const excluir = async (l: any) => {
    if (!(await confirmar('Desfazer este cancelamento agendado?', `${l.cliente} continua com a assinatura ativa.`))) return;
    try { await api.delete(`/assinaturas/pre-cancelados/${l.id}`); toast('Cancelamento desfeito'); carregar(); } catch (e) { alertaErro(e); }
  };

  return (
    <Box>
      <FiltroStatus valor={status} mudar={setStatus} opcoes={STATUS} />
      <Secao titulo="Registros Ativos" sub="Clientes com planos pré-cancelados do sistema.">
        <Box mb={3}><BotaoNovo onClick={() => nav('/assinaturas/pre-cancelado/novo')} /></Box>
        <Divider sx={{ mb: 3 }} />
        <TabelaRegistros
          nomeCsv="pre-cancelados.csv" carregar={carregar} linhas={linhas}
          colunas={[
            { titulo: 'ID', valor: (l) => l.id, largura: 90 },
            { titulo: 'Cliente', valor: (l) => l.cliente },
            { titulo: 'Status', valor: (l) => STATUS[l.status] || l.status,
              render: (l) => (l.obs ? <Tooltip title={l.obs} arrow><span style={{ cursor: 'help' }}>{STATUS[l.status]}</span></Tooltip> : STATUS[l.status]) },
            { titulo: 'Data cancelamento', valor: (l) => dataBR(l.data_final) },
          ]}
          opcoes={(l) => (l.status === 'sucesso' ? null : <Opcoes excluir={() => excluir(l)} />)}
        />
      </Secao>
    </Box>
  );
}

/** "Criar novo cliente com plano pré cancelado": agenda o cancelamento para a data final. */
export function NovoPreCancelado() {
  const nav = useNavigate();
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  const [f, setF] = useState<any>({ assinatura: null, data_final: ymd(amanha), motivo: '' });
  const [op, setOp] = useState<any>({ assinaturas: [], motivos: [] });
  const [erros, setErros] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { api.get('/assinaturas/pre-cancelados/opcoes').then((r) => setOp(r.data)).catch(alertaErro); }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = { assinatura: !f.assinatura, motivo: !f.motivo, data_final: !f.data_final };
    setErros(er);
    if (Object.values(er).some(Boolean)) return;
    setEnviando(true);
    try {
      await api.post('/assinaturas/pre-cancelados', { assinatura_id: f.assinatura.id, data_final: f.data_final, motivo: f.motivo });
      toast('Cancelamento agendado');
      nav('/assinaturas/pre-cancelado');
    } catch (e) { alertaErro(e); } finally { setEnviando(false); }
  };
  const obrig = (k: string) => (erros[k] ? { error: true, helperText: 'Campo obrigatório' } : {});

  return (
    <Box component="form" onSubmit={enviar} noValidate>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Autocomplete options={op.assinaturas} value={f.assinatura} onChange={(_, v) => setF({ ...f, assinatura: v })}
              getOptionLabel={(a: any) => a.cliente} renderOption={(p, a: any) => <li {...p} key={a.id}>{a.cliente} · {a.plano}</li>}
              renderInput={(p) => <TextField {...p} label="Cliente *" {...obrig('assinatura')} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth type="date" label="Data final" value={f.data_final} onChange={(e) => setF({ ...f, data_final: e.target.value })}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: ymd(new Date()) } }} {...obrig('data_final')} />
          </Grid>
          <Grid size={12}>
            <TextField select fullWidth label="Motivo do cancelamento *" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} {...obrig('motivo')}>
              {op.motivos.map((m: string) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
      </Secao>
      <RodapeForm voltar={() => nav('/assinaturas/pre-cancelado')} enviando={enviando} />
    </Box>
  );
}
