import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Autocomplete, Box, Divider, Grid, IconButton, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import WhatsApp from '@mui/icons-material/WhatsApp';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Secao from '../components/Secao';
import { BotaoNovo, botaoQuadrado, COR, Dica, Opcoes, RodapeForm, TabelaRegistros } from '../components/Fin';
import { api, alertaErro, confirmar, dataBR, toast, whatsapp } from '../api';
import { ymd } from '../datas';

export const STATUS_PRE: Record<string, string> = {
  sucesso: 'Sucesso', erro: 'Erro', sem_cartao: 'Cartão não cadastrado', aguardando_cartao: 'Aguardando cartão de crédito',
};

/** Filtro "Status" usado nas duas telas de pré-aprovação/pré-cancelamento. */
export function FiltroStatus({ valor, mudar, opcoes }: { valor: string; mudar: (v: string) => void; opcoes: Record<string, string> }) {
  return (
    <Secao titulo="Filtros" sub="Preencha os filtros abaixo.">
      <Typography color="text.secondary" fontSize={15} mb={0.8}>Status</Typography>
      <TextField select value={valor} onChange={(e) => mudar(e.target.value)} sx={{ width: { xs: '100%', md: 448 } }} slotProps={{ select: { displayEmpty: true } }}>
        <MenuItem value="">Todos</MenuItem>
        {Object.entries(opcoes).map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
      </TextField>
    </Secao>
  );
}

export default function PreAprovados() {
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = useCallback(() => {
    api.get('/assinaturas/pre-aprovados', { params: { status: status || undefined } }).then((r) => setLinhas(r.data)).catch(alertaErro);
  }, [status]);
  useEffect(() => { carregar(); }, [carregar]);

  const enviarLink = async (l: any) => {
    try {
      const r = await api.post(`/assinaturas/pre-aprovados/${l.id}/link`);
      window.open(`${whatsapp(r.data.telefone)}?text=${encodeURIComponent(r.data.mensagem)}`, '_blank');
      carregar();
    } catch (e) { alertaErro(e); }
  };
  const ativar = async (l: any) => {
    if (!(await confirmar('Ativar como assinatura manual?', `${l.cliente} passa a pagar o plano ${l.plano} por boleto/pix até cadastrar o cartão.`))) return;
    try { await api.post(`/assinaturas/pre-aprovados/${l.id}/ativar`); toast('Assinatura ativada'); carregar(); } catch (e) { alertaErro(e); }
  };
  const excluir = async (l: any) => {
    if (!(await confirmar('Excluir esta pré-aprovação?', l.cliente))) return;
    try { await api.delete(`/assinaturas/pre-aprovados/${l.id}`); toast('Pré-aprovação excluída'); carregar(); } catch (e) { alertaErro(e); }
  };

  return (
    <Box>
      <FiltroStatus valor={status} mudar={setStatus} opcoes={STATUS_PRE} />
      <Secao titulo="Registros Ativos" sub="Clientes com planos pré-aprovados do sistema.">
        <Box mb={3}><BotaoNovo onClick={() => nav('/assinaturas/pre-aprovado/novo')} /></Box>
        <Divider sx={{ mb: 3 }} />
        <TabelaRegistros
          nomeCsv="pre-aprovados.csv" carregar={carregar} linhas={linhas}
          colunas={[
            { titulo: 'ID', valor: (l) => l.id, largura: 90 },
            { titulo: 'Cliente', valor: (l) => l.cliente },
            { titulo: 'Cartão de crédito', valor: (l) => (l.status === 'sucesso' ? 'Manual (boleto/pix)' : '') },
            { titulo: 'Data inicio', valor: (l) => dataBR(l.data_inicio) },
            { titulo: 'Status', valor: (l) => STATUS_PRE[l.status] || l.status,
              render: (l) => (l.motivo ? <Tooltip title={l.motivo} arrow><span style={{ cursor: 'help' }}>{STATUS_PRE[l.status]}</span></Tooltip> : STATUS_PRE[l.status]) },
            { titulo: 'Enviar link', valor: (l) => (l.link_enviado_em ? `Enviado ${dataBR(l.link_enviado_em)}` : ''),
              render: (l) => l.status !== 'sucesso' && (
                <Tooltip title={l.link_enviado_em ? `Reenviar (enviado em ${dataBR(l.link_enviado_em)})` : 'Enviar pelo WhatsApp'}>
                  <IconButton onClick={() => enviarLink(l)} sx={{ color: '#25D366' }}><WhatsApp /></IconButton>
                </Tooltip>
              ) },
          ]}
          opcoes={(l) => (
            <Opcoes excluir={() => excluir(l)} extra={l.status !== 'sucesso' && (
              <Tooltip title="Ativar como assinatura manual"><IconButton onClick={() => ativar(l)} sx={botaoQuadrado(COR.verde, COR.verdeEsc)}><CheckCircle /></IconButton></Tooltip>
            )} />
          )}
        />
      </Secao>
    </Box>
  );
}

/** "Criar novo cliente com plano pré aprovado". */
export function NovoPreAprovado() {
  const nav = useNavigate();
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  const [f, setF] = useState<any>({ cliente: null, plano_id: '', data_inicio: ymd(amanha), vendedor_id: '' });
  const [op, setOp] = useState<any>({ clientes: [], planos: [], profissionais: [] });
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Record<string, boolean>>({});

  useEffect(() => {
    Promise.all([api.get('/cadastros/clientes'), api.get('/assinaturas/planos'), api.get('/planos/opcoes')])
      .then(([c, p, o]) => setOp({ clientes: c.data, planos: p.data, profissionais: o.data.profissionais })).catch(alertaErro);
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const er = { cliente: !f.cliente, plano_id: !f.plano_id, vendedor_id: !f.vendedor_id, data_inicio: !f.data_inicio };
    setErros(er);
    if (Object.values(er).some(Boolean)) return;
    setEnviando(true);
    try {
      await api.post('/assinaturas/pre-aprovados', { cliente_id: f.cliente.id, plano_id: f.plano_id, data_inicio: f.data_inicio, vendedor_id: f.vendedor_id });
      toast('Pré-aprovação criada');
      nav('/assinaturas/pre-aprovado');
    } catch (e) { alertaErro(e); } finally { setEnviando(false); }
  };
  const obrig = (k: string) => (erros[k] ? { error: true, helperText: 'Campo obrigatório' } : {});

  return (
    <Box component="form" onSubmit={enviar} noValidate>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Autocomplete options={op.clientes} value={f.cliente} getOptionLabel={(c: any) => c.nome} onChange={(_, v) => setF({ ...f, cliente: v })}
              renderInput={(p) => <TextField {...p} label="Cliente *" {...obrig('cliente')} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth label="Plano *" value={f.plano_id} onChange={(e) => setF({ ...f, plano_id: e.target.value })} {...obrig('plano_id')}>
              {op.planos.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField fullWidth type="date" label="Data inicio" value={f.data_inicio} onChange={(e) => setF({ ...f, data_inicio: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }} {...obrig('data_inicio')} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField fullWidth label="Cartão" disabled
              slotProps={{ input: { endAdornment: <Dica texto="O cliente cadastra o cartão pelo link enviado. Enquanto isso, a pré-aprovação fica aguardando cartão." /> } }} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth label="Quem vendeu? *" value={f.vendedor_id} onChange={(e) => setF({ ...f, vendedor_id: e.target.value })} {...obrig('vendedor_id')}>
              {op.profissionais.map((p: any) => <MenuItem key={p.id} value={p.id}>{p.nome}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
      </Secao>
      <RodapeForm voltar={() => nav('/assinaturas/pre-aprovado')} enviando={enviando} />
    </Box>
  );
}
