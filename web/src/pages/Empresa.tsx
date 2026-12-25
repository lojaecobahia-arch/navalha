import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Checkbox, Dialog, DialogContent, Chip, Divider, FormControlLabel, Grid, InputAdornment, LinearProgress, MenuItem, Radio, Stack, Switch, Tab, Table,
  TableBody, TableCell, TableHead, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import PaletteOutlined from '@mui/icons-material/PaletteOutlined';
import CheckCircle from '@mui/icons-material/CheckCircle';
import TrackChangesOutlined from '@mui/icons-material/TrackChangesOutlined';
import CreditCardOutlined from '@mui/icons-material/CreditCardOutlined';
import { api, alertaErro, brl, confirmar, dataBR, toast } from '../api';
import Secao from '../components/Secao';
import { BotaoNovo, COR, Opcoes, RodapeForm, TabelaRegistros, dataHoraBR } from '../components/Fin';
import { recarregarPlano, usePlano } from '../plano';
import { PagamentoPix, pedirPlano } from '../components/Assinar';

const pct = (n: number) => `${n.toFixed(2).replace('.', ',')}%`;
const Rotulo = ({ children }: { children: ReactNode }) => (
  <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase', color: 'text.secondary', mb: 0.8 }}>{children}</Typography>
);

function Bloco({ icone, titulo, sub, children }: { icone?: ReactNode; titulo: string; sub?: string; children: ReactNode }) {
  return (
    <Card sx={{ p: 3, mb: 3 }}>
      <Stack direction="row" spacing={2} alignItems="flex-start" mb={2.5}>
        {icone && <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: 'var(--nv-primaria-claro)', color: 'primary.main', display: 'grid', placeItems: 'center' }}>{icone}</Box>}
        <Box><Typography fontWeight={700} fontSize={18}>{titulo}</Typography>{sub && <Typography color="text.secondary" fontSize={14}>{sub}</Typography>}</Box>
      </Stack>
      {children}
    </Card>
  );
}

async function enviarImagem(f: File): Promise<string> {
  const r = await api.post('/marketing/arquivos', f, { params: { nome: f.name }, headers: { 'Content-Type': 'application/octet-stream' }, timeout: 0 });
  return r.data.url;
}

function Imagem({ valor, onChange, dica, uso }: { valor: string; onChange: (u: string) => void; dica: string; uso: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [env, setEnv] = useState(false);
  const pegar = async (f?: File) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { toast('A imagem passa de 2 MB.', 'error'); return; }
    try { setEnv(true); onChange(await enviarImagem(f)); } catch (e) { alertaErro(e); } finally { setEnv(false); }
  };
  return (
    <Box onClick={() => ref.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pegar(e.dataTransfer.files?.[0]); }}
      sx={{ border: '2px dashed #E2DCD6', borderRadius: 2, p: 2, cursor: 'pointer', display: 'flex', gap: 2, alignItems: 'center', '&:hover': { borderColor: 'primary.main' } }}>
      <Box sx={{ width: 72, height: 72, borderRadius: 1.5, bgcolor: '#F9F6F3', backgroundImage: valor ? `url(${valor})` : undefined, backgroundSize: 'cover', backgroundPosition: 'center', flexShrink: 0 }} />
      <Box flex={1}>
        <Typography fontSize={13} color="text.secondary">{dica}</Typography>
        <Typography fontSize={13} color="text.secondary">{uso}</Typography>
        {env ? <LinearProgress sx={{ mt: 1 }} /> : <Typography fontSize={14} fontWeight={600} color="primary" mt={0.5}>{valor ? 'Imagem enviada · Trocar imagem' : 'Enviar imagem'}</Typography>}
      </Box>
      <input ref={ref} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { pegar(e.target.files?.[0]); e.target.value = ''; }} />
    </Box>
  );
}

// ───────────── Dados da empresa ─────────────

const ABAS = ['Empresa', 'App do cliente', 'Pote', 'Agendamento', 'Pagamentos', 'Financeiro'];
const BASES = [
  { k: 'bruto', t: 'Bruto', d: 'Tudo o que foi cobrado de assinatura no mês, menos o cashback do cliente, a taxa do cashback e os chargebacks das vendas do mês.', desc: [] as string[] },
  { k: 'bruto_estornos', t: 'Bruto − estornos', d: 'Desconta também estornos e tarifas de chargeback.', desc: ['estornos', 'tarifas'] },
  { k: 'bruto_estornos_taxas', t: 'Bruto − estornos e taxas', d: 'Desconta também as taxas da cobrança.', desc: ['estornos', 'tarifas', 'taxas'] },
  { k: 'liquido', t: 'Líquido', d: 'Desconta também a antecipação.', desc: ['estornos', 'tarifas', 'taxas', 'antecipacao'] },
];
const EX = { receita: 100000, cashback: 1500, chargebacks: 400, estornos: 700, tarifas: 90, taxas: 2100, antecipacao: 850, fichas: 50000 };
const baseExemplo = (k: string) => {
  const b = BASES.find((x) => x.k === k)!;
  return EX.receita - EX.cashback - EX.chargebacks - b.desc.reduce((s, d) => s + (EX as any)[d], 0);
};

export function EmpresaDados() {
  const [aba, setAba] = useState(0);
  const [d, setD] = useState<any>(null);
  const [orig, setOrig] = useState('');
  const carregar = () => api.get('/empresa/dados').then((r) => { setD(r.data); setOrig(JSON.stringify(r.data)); }).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  if (!d) return <LinearProgress />;
  const mudou = JSON.stringify(d) !== orig;
  const set = (sec: string, k: string, v: any) => setD({ ...d, [sec]: { ...d[sec], [k]: v } });
  const salvar = async () => {
    try { await api.put('/empresa/dados', d); toast('Dados salvos'); carregar(); } catch (e) { alertaErro(e); }
  };
  const tela = (i: number, k: string, v: string) => set('app', 'telas', d.app.telas.map((t: any, j: number) => (j === i ? { ...t, [k]: v } : t)));
  const conta = (v: string, max: number) => `${v.length} de ${max}${v.length > max ? ' · acima do recomendado, mas dá para salvar' : ''}`;

  return (
    <Box pb={10}>
      <Typography variant="h4" fontWeight={700}>Dados da empresa</Typography>
      <Typography color="text.secondary" mb={2}>Cadastro, app do cliente e regras da barbearia. Cada aba cuida de um assunto.</Typography>
      <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 3, borderBottom: '1px solid #F0ECE7' }}>
        {ABAS.map((a) => <Tab key={a} label={a} sx={{ textTransform: 'none', fontWeight: 600, fontSize: 15 }} />)}
      </Tabs>

      {aba === 0 && (
        <Bloco icone={<ApartmentOutlined />} titulo="Dados cadastrais" sub="Aparecem em recibos, cobranças e no rodapé do app.">
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, md: 6 }}><Rotulo>Razão social *</Rotulo><TextField fullWidth value={d.empresa.razao} onChange={(e) => set('empresa', 'razao', e.target.value)} /></Grid>
            <Grid size={{ xs: 12, md: 6 }}><Rotulo>Nome fantasia *</Rotulo><TextField fullWidth value={d.empresa.fantasia} onChange={(e) => set('empresa', 'fantasia', e.target.value)} /></Grid>
            <Grid size={{ xs: 12, md: 3 }}><Rotulo>CNPJ</Rotulo><TextField fullWidth disabled={!!JSON.parse(orig).empresa.cnpj} onChange={(e) => set('empresa', 'cnpj', e.target.value.replace(/\D/g, '').slice(0, 14))} value={d.empresa.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')} /></Grid>
            <Grid size={{ xs: 12, md: 3 }}><Rotulo>Telefone *</Rotulo><TextField fullWidth value={d.empresa.telefone} onChange={(e) => set('empresa', 'telefone', e.target.value)} /></Grid>
            <Grid size={{ xs: 12, md: 3 }}><Rotulo>E-mail *</Rotulo><TextField fullWidth value={d.empresa.email} onChange={(e) => set('empresa', 'email', e.target.value)} /></Grid>
            <Grid size={{ xs: 12, md: 3 }}><Rotulo>Fuso horário *</Rotulo>
              <TextField select fullWidth value={d.empresa.fuso} onChange={(e) => set('empresa', 'fuso', e.target.value)}>
                {[['GMT-2', 'Fernando de Noronha'], ['GMT-3', 'Brasília'], ['GMT-4', 'Manaus'], ['GMT-5', 'Rio Branco']].map(([k, n]) => <MenuItem key={k} value={k}>{k} · {n}</MenuItem>)}
              </TextField></Grid>
          </Grid>
        </Bloco>
      )}

      {aba === 1 && (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Bloco icone={<PaletteOutlined />} titulo="Endereço e cor" sub="O endereço é o link que o seu cliente abre. A cor vai para os botões e destaques do app.">
              <Rotulo>Endereço do app *</Rotulo>
              <TextField fullWidth value={d.app.slug} onChange={(e) => set('app', 'slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                slotProps={{ input: { startAdornment: <InputAdornment position="start">navalha.app/</InputAdornment> } }}
                helperText="Só letras minúsculas, números e hífen. Trocar o endereço quebra os links que você já divulgou. * Alterações de endereço levam até 24h para serem processadas" />
              <Box mt={2.5}><Rotulo>Cor principal *</Rotulo>
                <Stack direction="row" spacing={2} alignItems="center">
                  <input type="color" value={d.app.cor} onChange={(e) => set('app', 'cor', e.target.value)} style={{ width: 56, height: 44, border: 0, background: 'none' }} />
                  <TextField size="small" value={d.app.cor} onChange={(e) => set('app', 'cor', e.target.value)} sx={{ width: 130 }} />
                  <Button variant="contained" sx={{ bgcolor: d.app.cor, '&:hover': { bgcolor: d.app.cor } }}>Novo agendamento</Button>
                </Stack>
                <Typography fontSize={13} color="text.secondary" mt={1}>Vai para os botões, os links e os destaques do app.</Typography>
              </Box>
            </Bloco>
            <Bloco titulo="Logo e ícone" sub="Arraste a imagem para o quadro ou clique nele. A imagem só vale depois de Salvar; Descartar alterações volta para a anterior.">
              <Stack spacing={2}>
                <Box><Rotulo>Logo</Rotulo><Imagem valor={d.app.logo} onChange={(u) => set('app', 'logo', u)} dica="1024 × 1024 px · PNG com fundo transparente · Até 2 MB" uso="Aparece na tela de login e no menu do app" /></Box>
                <Box><Rotulo>Ícone</Rotulo><Imagem valor={d.app.icone} onChange={(u) => set('app', 'icone', u)} dica="512 × 512 px · PNG quadrado, sem texto pequeno · Até 2 MB" uso="Aparece como atalho na tela inicial do celular" /></Box>
              </Stack>
            </Bloco>
            <Bloco titulo="Telas de abertura" sub="O cliente novo passa por três telas antes do login. Cada tela tem uma foto, um título e uma frase. A foto e o texto só valem depois de Salvar.">
              {d.app.telas.map((t: any, i: number) => (
                <Box key={i} mb={3}>
                  <Typography fontWeight={700} mb={1}>Tela {i + 1}</Typography>
                  <Imagem valor={t.imagem} onChange={(u) => tela(i, 'imagem', u)} dica="512 × 590 px · JPG ou PNG, na vertical · Até 2 MB" uso={`Aparece na tela de abertura ${i + 1}`} />
                  <Box mt={1.5}><Rotulo>Título *</Rotulo><TextField fullWidth value={t.titulo} onChange={(e) => tela(i, 'titulo', e.target.value)} helperText={conta(t.titulo, 44)} /></Box>
                  <Box mt={1}><Rotulo>Frase de apoio *</Rotulo><TextField fullWidth multiline value={t.frase} onChange={(e) => tela(i, 'frase', e.target.value)} helperText={conta(t.frase, 100)} /></Box>
                </Box>
              ))}
            </Bloco>
            <Bloco titulo="Clube de vantagens" sub="O nome aparece no menu e no destaque da tela inicial do app.">
              <Rotulo>Nome do clube</Rotulo>
              <TextField fullWidth value={d.app.nome_clube} onChange={(e) => set('app', 'nome_clube', e.target.value.slice(0, 28))} helperText={`${d.app.nome_clube.length} de 28`} />
            </Bloco>
          </Grid>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Box sx={{ position: 'sticky', top: 110 }}>
              <SimuladorApp app={d.app} empresa={d.empresa.fantasia} />
            </Box>
          </Grid>
        </Grid>
      )}

      {aba === 2 && <AbaPote d={d} set={set} />}

      {aba === 3 && (
        <Bloco titulo="Tolerância e penalidade" sub="O que acontece quando o cliente cancela em cima da hora.">
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, md: 6 }}><Rotulo>Tolerância de cancelamento</Rotulo>
              <TextField select fullWidth value={d.agendamento.tolerancia} onChange={(e) => set('agendamento', 'tolerancia', Number(e.target.value))}
                helperText="Até quanto tempo antes do horário o cliente cancela sem penalidade.">
                {[[20, '20 minutos'], [40, '40 minutos'], [60, '1 hora'], [120, '2 horas'], [180, '3 horas'], [240, '4 horas'], [300, '5 horas']].map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
              </TextField></Grid>
            <Grid size={{ xs: 12, md: 6 }}><Rotulo>Duração da penalidade</Rotulo>
              <TextField select fullWidth value={d.agendamento.penalidade} onChange={(e) => set('agendamento', 'penalidade', Number(e.target.value))}
                helperText="Por quanto tempo o cliente fica sem poder agendar depois de cancelar fora da tolerância.">
                {[[0, 'Sem penalidade'], [5, '5 minutos'], [60, '1 hora'], [120, '2 horas'], [180, '3 horas'], [360, '6 horas'], [720, '12 horas'], [1440, '1 dia'], [2880, '2 dias'], [4320, '3 dias']]
                  .map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
              </TextField></Grid>
          </Grid>
        </Bloco>
      )}

      {aba === 4 && (
        <Bloco icone={<CreditCardOutlined />} titulo="Gateway de pagamento" sub="Por onde a barbearia recebe as assinaturas e os pagamentos online.">
          <Typography fontWeight={600} fontSize={14} mb={1.5}>• Dados de pagamento <Typography component="span" color="text.secondary" fontSize={13}>informações da plataforma de pagamentos, só para consulta</Typography></Typography>
          <Grid container spacing={2} mb={3}>
            {[['Pix de saque', d.pagamentos.pix || '—'], ['Taxa fixa por transação', brl(d.pagamentos.taxa_fixa)], ['Taxa variável por transação', pct(d.pagamentos.taxa_pct)], ['Taxa de cashback', brl(d.pagamentos.cashback)]]
              .map(([k, v]) => <Grid key={k} size={{ xs: 12, md: 3 }}><Rotulo>{k}</Rotulo><TextField fullWidth disabled value={v} /></Grid>)}
          </Grid>
          <Typography fontWeight={600} fontSize={14} mb={1.5}>• Antecipação <Typography component="span" color="text.secondary" fontSize={13}>receber as vendas no crédito antes do prazo normal</Typography></Typography>
          <Alert severity="info" action={<Button href="/assinaturas/saque/antecipacao">Solicitar antecipação ›</Button>}>
            <b>Antecipação não habilitada</b><br />Com a antecipação, você recebe as vendas no crédito antes do prazo normal. A liberação passa por análise.
          </Alert>
        </Bloco>
      )}

      {aba === 5 && (
        <Bloco titulo="Vales" sub="De onde sai o desconto quando o profissional pega um vale.">
          <Rotulo>Descontar vale de</Rotulo>
          <TextField select fullWidth value={d.financeiro.vale} onChange={(e) => set('financeiro', 'vale', e.target.value)} sx={{ maxWidth: 420 }}>
            {[['todos', 'Todos'], ['avulsos', 'Serviços avulsos'], ['assinatura', 'Serviços assinatura'], ['produtos', 'Produtos']].map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
          </TextField>
        </Bloco>
      )}

      {aba !== 4 && (
        <Box sx={{ position: 'fixed', bottom: 0, right: 0, left: { xs: 0, md: 340 }, bgcolor: '#fff', borderTop: '1px solid #F0ECE7', px: 4, py: 1.5, zIndex: 20,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: 4, bgcolor: mudou ? COR.laranja || '#F5A623' : COR.verde }} />
            <Typography color="text.secondary">{mudou ? 'Alterações não salvas' : 'Tudo salvo'}</Typography>
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <Button disabled={!mudou} onClick={() => setD(JSON.parse(orig))}>Descartar alterações</Button>
            <Button variant="contained" disabled={!mudou} onClick={salvar}>Salvar</Button>
          </Stack>
        </Box>
      )}
    </Box>
  );
}

function SimuladorApp({ app, empresa }: { app: any; empresa: string }) {
  const [tela, setTela] = useState(0);
  const [modo, setModo] = useState<'cel' | 'pc'>('cel');
  const nomes = ['Tela 1', 'Tela 2', 'Tela 3', 'Login', 'Início'];
  const t = app.telas[tela];
  return (
    <Card sx={{ p: 2.5 }}>
      <Stack direction="row" justifyContent="space-between" mb={1.5}>
        <ToggleButtonGroup size="small" exclusive value={modo} onChange={(_, v) => v && setModo(v)}>
          <ToggleButton value="cel">Celular</ToggleButton><ToggleButton value="pc">Computador</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Stack direction="row" spacing={0.5} mb={2} flexWrap="wrap">
        {nomes.map((n, i) => <Chip key={n} label={n} onClick={() => setTela(i)} color={tela === i ? 'primary' : 'default'} size="small" />)}
      </Stack>
      <Box sx={{ mx: 'auto', width: modo === 'cel' ? 270 : '100%', height: modo === 'cel' ? 520 : 340, borderRadius: modo === 'cel' ? 5 : 2, border: '8px solid #231C15', overflow: 'hidden', bgcolor: '#fff', display: 'flex', flexDirection: 'column' }}>
        {tela < 3 ? (
          <>
            <Box sx={{ flex: 1, bgcolor: '#EBE8E5', backgroundImage: t.imagem ? `url(${t.imagem})` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }} />
            <Box p={2}>
              <Typography fontWeight={800} fontSize={18} lineHeight={1.2}>{t.titulo}</Typography>
              <Typography fontSize={13} color="text.secondary" mt={0.8}>{t.frase}</Typography>
              <Button fullWidth variant="contained" sx={{ mt: 2, bgcolor: app.cor, '&:hover': { bgcolor: app.cor } }} onClick={() => setTela(tela + 1)}>Próximo</Button>
            </Box>
          </>
        ) : tela === 3 ? (
          <Stack p={3} spacing={2} justifyContent="center" flex={1}>
            {app.logo ? <Box component="img" src={app.logo} sx={{ width: 80, height: 80, objectFit: 'contain', mx: 'auto' }} /> : <Typography textAlign="center" fontWeight={800} fontSize={22}>{empresa}</Typography>}
            <TextField size="small" label="Celular" /><TextField size="small" label="Senha" type="password" />
            <Button variant="contained" sx={{ bgcolor: app.cor, '&:hover': { bgcolor: app.cor } }}>Entrar</Button>
          </Stack>
        ) : (
          <Box p={2}>
            <Typography fontWeight={800} fontSize={18}>Olá, Cliente</Typography>
            <Card sx={{ p: 2, my: 2, bgcolor: app.cor, color: '#fff' }}><Typography fontWeight={700}>{app.nome_clube}</Typography><Typography fontSize={13}>Seus benefícios de assinante</Typography></Card>
            <Button fullWidth variant="contained" sx={{ bgcolor: app.cor, '&:hover': { bgcolor: app.cor } }}>Novo agendamento</Button>
          </Box>
        )}
      </Box>
      <Typography fontSize={13} color="text.secondary" mt={1.5} textAlign="center">Simulação do app que o cliente abre, no celular e no computador. Muda enquanto você edita.</Typography>
    </Card>
  );
}

function AbaPote({ d, set }: { d: any; set: (s: string, k: string, v: any) => void }) {
  const base = baseExemplo(d.pote.base);
  const pote = base * d.pote.pct / 100;
  const sel = BASES.find((b) => b.k === d.pote.base)!;
  const linhas: [string, number, string, boolean][] = [
    ['Cashback e taxa do cashback (sempre descontados)', EX.cashback, 'Sai da base em todas as opções, inclusive no Bruto.', true],
    ['Chargebacks das vendas do mês (sempre descontados)', EX.chargebacks, 'Sai da base em todas as opções, inclusive no Bruto.', true],
    ['Estornos das vendas do mês', EX.estornos, '', sel.desc.includes('estornos')],
    ['Tarifas de chargeback das vendas do mês', EX.tarifas, '', sel.desc.includes('tarifas')],
    ['Taxas de transação', EX.taxas, '', sel.desc.includes('taxas')],
    ['Antecipação', EX.antecipacao, '', sel.desc.includes('antecipacao')],
  ];
  return (
    <>
      <Alert severity="warning" sx={{ mb: 3 }}><b>Mudar aqui não altera fechamento já gerado</b><br />A configuração em vigor fica gravada em cada fechamento no momento em que ele é criado. O que você salvar agora vale do próximo fechamento em diante.</Alert>
      <Bloco titulo="Base de cálculo do pote" sub="Sobre qual valor o pote é calculado. Relatório de faturamento, distribuição e extrato do profissional seguem a opção escolhida aqui. Imposto não entra em nenhuma.">
        <Grid container spacing={2}>
          {BASES.map((b) => (
            <Grid key={b.k} size={{ xs: 12, md: 6, lg: 3 }}>
              <Card variant="outlined" onClick={() => set('pote', 'base', b.k)} sx={{ p: 2, height: '100%', cursor: 'pointer', borderColor: d.pote.base === b.k ? 'primary.main' : undefined, borderWidth: d.pote.base === b.k ? 2 : 1 }}>
                <Stack direction="row" alignItems="center"><Radio checked={d.pote.base === b.k} size="small" /><Typography fontWeight={700}>{b.t}</Typography></Stack>
                <Typography fontSize={13} color="text.secondary" mb={1.5}>{b.d}</Typography>
                <Rotulo>A cada 100 fichas, no exemplo</Rotulo>
                <Typography fontWeight={700}>{brl(baseExemplo(b.k) * d.pote.pct / 100 / EX.fichas * 100)}</Typography>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Bloco>
      <Bloco titulo="Percentual do pote" sub="Quanto da base vira pote para os profissionais.">
        <Rotulo>Percentual do pote *</Rotulo>
        <TextField value={d.pote.pct} onChange={(e) => set('pote', 'pct', Number(e.target.value.replace(/\D/g, '').slice(0, 3)) || 0)} sx={{ maxWidth: 200 }}
          slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
          helperText="Parte da base que é dividida entre os profissionais, pelas fichas de cada um. Vale para todas as filiais." />
      </Bloco>
      <Bloco titulo="Como fica a conta" sub="Exemplo · valores simulados">
        <Typography color="text.secondary" mb={2}>Uma filial que recebeu {brl(EX.receita)} de assinatura no mês e fez {EX.fichas.toLocaleString('pt-BR')} fichas. Não são os números da sua barbearia: dá para configurar antes de vender a primeira assinatura.</Typography>
        <Table size="small">
          <TableBody>
            <TableRow><TableCell><b>Assinatura da filial no mês</b><br /><small>Mensalidades pagas pelos assinantes da filial.</small></TableCell><TableCell align="right"><b>{brl(EX.receita)}</b></TableCell><TableCell /></TableRow>
            {linhas.map(([t, v, s, des]) => (
              <TableRow key={t} sx={{ opacity: des ? 1 : 0.55 }}>
                <TableCell>− Menos: {t}{s && <><br /><small>{s}</small></>}</TableCell>
                <TableCell align="right">− {brl(v)}</TableCell><TableCell><Chip size="small" label={des ? 'descontado' : 'não desconta'} color={des ? 'primary' : 'default'} variant="outlined" /></TableCell>
              </TableRow>
            ))}
            <TableRow><TableCell>= Resultado: <b>Base do pote · {sel.t}</b></TableCell><TableCell align="right"><b>{brl(base)}</b></TableCell><TableCell /></TableRow>
            <TableRow><TableCell>× Vezes: Percentual do pote</TableCell><TableCell align="right">{d.pote.pct}%</TableCell><TableCell /></TableRow>
            <TableRow><TableCell>= Resultado: <b>Pote base</b><br /><small>{brl(pote / EX.fichas * 100)} a cada 100 fichas</small></TableCell><TableCell align="right"><b>{brl(pote)}</b></TableCell><TableCell /></TableRow>
            <TableRow><TableCell>Profissional que fez 10% das fichas<br /><small>Recebe 10% do pote base.</small></TableCell><TableCell align="right">{brl(pote * 0.1)}</TableCell><TableCell /></TableRow>
            <TableRow><TableCell>O mesmo profissional com comissão diferenciada ({d.pote.pct}% + 12%)<br /><small>a diferença sai da parte da barbearia</small></TableCell>
              <TableCell align="right">{brl(base * (d.pote.pct + 12) / 100 * 0.1)}</TableCell><TableCell /></TableRow>
          </TableBody>
        </Table>
        <Typography fontSize={13} color="text.secondary" mt={2}>Estorno, chargeback e tarifa de chargeback são descontados no mês em que a venda foi paga, na filial do assinante. O estorno de uma venda de mês já fechado não é descontado em mês nenhum.</Typography>
      </Bloco>
      <Bloco titulo="O que o profissional vê" sub="O que aparece para o profissional no relatório dele.">
        <FormControlLabel control={<Switch checked={!!d.pote.ocultar_fichas} onChange={(e) => set('pote', 'ocultar_fichas', e.target.checked)} />} label="Ocultar fichas no relatório do barbeiro" />
        <Typography fontSize={13} color="text.secondary">O profissional continua vendo o valor em reais do mês fechado. Some só a contagem de fichas.</Typography>
      </Bloco>
      <Bloco titulo="Regras que valem para toda a rede" sub="Não são configuráveis. Ficam aqui para quem configura saber em cima do que está mexendo.">
        <Grid container spacing={2}>
          {[['Um pote por filial', 'O dinheiro do assinante fica na filial dele e é dividido só entre as fichas feitas ali. A visão da rede é a soma das filiais.'],
            ['Assinante muda de filial com 3 comandas', 'Três comandas fechadas seguidas em outra filial, contando comanda zerada. A mudança vale a partir da próxima cobrança.'],
            ['Profissional em duas filiais', 'Recebe pelas fichas feitas em cada filial, no pote de cada uma.'],
            ['Comissão só de mês fechado', 'O pote só fecha no último dia. Com o mês em andamento, o profissional vê fichas, não reais.']].map(([t, x]) => (
            <Grid key={t} size={{ xs: 12, md: 6 }}><Card variant="outlined" sx={{ p: 2, height: '100%' }}><Typography fontWeight={700}>{t}</Typography><Typography fontSize={14} color="text.secondary">{x}</Typography></Card></Grid>
          ))}
        </Grid>
      </Bloco>
    </>
  );
}

// ───────────── Grupos de acesso ─────────────

export const AREAS: [string, string][] = [
  ['agenda', 'Agenda'], ['assinaturas', 'Assinaturas'], ['bar', 'Bar / Cozinha'], ['caixa', 'Caixa'], ['campanhas', 'Campanhas'], ['financeiro', 'Financeiro'],
  ['gestao', 'Gestão'], ['marketing', 'Marketing'], ['inteligencia', 'Inteligência'], ['clube', 'Clube'], ['performance', 'Performance'], ['addons', 'Add-ons'],
  ['academia', 'Academia'], ['empresa', 'Minha Empresa'],
];

export function GruposAcesso() {
  const nav = useNavigate();
  const [linhas, setLinhas] = useState<any[]>([]);
  const carregar = () => api.get('/grupos').then((r) => setLinhas(r.data)).catch(alertaErro);
  useEffect(() => { carregar(); }, []);
  const excluir = async (g: any) => {
    if (!(await confirmar(`Excluir o grupo ${g.nome}?`, 'Esta ação não pode ser desfeita.'))) return;
    try { await api.delete(`/grupos/${g.id}`); toast('Grupo excluído'); carregar(); } catch (e) { alertaErro(e); }
  };
  return (
    <Secao titulo="Registros Ativos" sub="Grupos de permissão para usuários.">
      <Box mb={3}><BotaoNovo onClick={() => nav('/empresa/grupos/novo')} /></Box>
      <Divider sx={{ mb: 3 }} />
      <TabelaRegistros nomeCsv="grupos-de-acesso.csv" carregar={carregar} linhas={linhas}
        colunas={[{ titulo: 'ID', valor: (g) => g.id, largura: 110 }, { titulo: 'Nome', valor: (g) => g.nome },
          { titulo: 'Criado em', valor: (g) => dataHoraBR(g.criado_em) }, { titulo: 'Atualizado em', valor: (g) => dataHoraBR(g.atualizado_em) }]}
        opcoes={(g) => <Opcoes editar={() => nav(`/empresa/grupos/${g.id}`)} excluir={() => excluir(g)} />} />
    </Secao>
  );
}

export function GrupoForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const [g, setG] = useState<{ nome: string; permissoes: string[] }>({ nome: '', permissoes: [] });
  useEffect(() => { if (id) api.get(`/grupos/${id}`).then((r) => setG(r.data)).catch(alertaErro); }, [id]);
  const tudo = g.permissoes.includes('*');
  const marcar = (k: string, v: boolean) => setG({ ...g, permissoes: v ? [...g.permissoes.filter((x) => x !== '*'), k] : g.permissoes.filter((x) => x !== k) });
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try { if (id) await api.put(`/grupos/${id}`, g); else await api.post('/grupos', g); toast('Grupo salvo'); nav('/empresa/grupos'); } catch (er) { alertaErro(er); }
  };
  return (
    <form onSubmit={salvar}>
      <Secao titulo="Dados" sub="Preencha todos os campos obrigatórios.">
        <TextField fullWidth required label="Nome" value={g.nome} onChange={(e) => setG({ ...g, nome: e.target.value })} />
      </Secao>
      <Secao titulo="Permissões" sub="Áreas do menu que os usuários deste grupo enxergam.">
        <FormControlLabel control={<Checkbox checked={tudo} onChange={(e) => setG({ ...g, permissoes: e.target.checked ? ['*'] : [] })} />} label={<b>Acesso total (administrador)</b>} />
        <Grid container mt={1}>
          {AREAS.map(([k, n]) => (
            <Grid key={k} size={{ xs: 12, sm: 6, md: 4 }}>
              <FormControlLabel disabled={tudo} control={<Checkbox checked={tudo || g.permissoes.includes(k)} onChange={(e) => marcar(k, e.target.checked)} />} label={n} />
            </Grid>
          ))}
        </Grid>
      </Secao>
      <RodapeForm voltar={() => nav('/empresa/grupos')} />
    </form>
  );
}

// ───────────── Meu Plano ─────────────

export function MeuPlano() {
  const p = usePlano();
  const [ciclo, setCiclo] = useState<'mensal' | 'anual'>('anual');
  const [verTodos, setVerTodos] = useState(false);
  const [pagar, setPagar] = useState(false);
  const { hash, key } = useLocation();
  useEffect(() => { if (hash === '#planos' && p) document.getElementById('planos')?.scrollIntoView({ behavior: 'smooth' }); }, [hash, key, !p]);
  const modulosRef = useRef<HTMLDivElement>(null);
  const planoAtual = p?.planos.find((x) => x.chave === p.empresa.plano);
  const desligados = useMemo(() => p?.modulos.filter((m) => !m.ativo) || [], [p]);
  if (!p || !planoAtual) return <LinearProgress />;
  const faixa = p.faixas[p.faixa_atual], prox = p.faixas[p.faixa_atual + 1];
  const limite = planoAtual.assinantes;
  const pedir = async (body: any, txt: string) => {
    if (!(await confirmar(txt, 'O pedido vai para a equipe Navalha. A mudança entra assim que for aprovada e a cobrança aparece em Fatura.'))) return;
    try { await api.post('/plataforma/minha/solicitacoes', body); toast('Pedido enviado'); recarregarPlano(); } catch (e) { alertaErro(e); }
  };
  const ordem = ['start', 'essential', 'full'];
  const iAtual = ordem.indexOf(planoAtual.chave);
  const ativos = p.modulos.filter((m) => m.ativo).length;
  const pendente = (pl: string) => p.solicitacoes.some((s) => s.tipo === 'plano' && s.plano === pl);
  const teste = p.empresa.status === 'teste';
  const pix = p.solicitacoes.find((s) => s.copia_e_cola);
  const assinar = async (plano: string, txt: string) => {
    if (!p.pix) return pedir({ tipo: 'plano', plano, ciclo }, txt);
    if (pix?.plano === plano && pix.ciclo === ciclo) return setPagar(true);
    if (await pedirPlano(plano, ciclo)) setPagar(true);
  };
  const modsDoPlano = (pl: string) => {
    const i = ordem.indexOf(pl);
    return p.modulos.filter((m) => ordem.indexOf(m.plano) === i);
  };
  const lista = verTodos ? p.modulos : p.modulos.filter((m) => m.ativo || !desligados.length).concat(verTodos ? [] : desligados);

  return (
    <Box>
      {p.criador && <Alert severity="info" sx={{ mb: 3 }}>Você está logado como criador: todos os módulos estão liberados para você. Abaixo está o que a barbearia desta instalação contratou. Para mudar, use o Painel do criador.</Alert>}
      <Grid container spacing={3} alignItems="center" mb={6}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Typography variant="h3" fontWeight={800}>Seu plano, sua próxima virada</Typography>
          <Typography fontSize={20} color="text.secondary" mt={1}>Veja o que seu plano já entrega e o que você destrava crescendo. Sem parede de checklist — só o que muda de um nível pro outro.</Typography>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Card sx={{ p: 3 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
              <Stack direction="row" spacing={1} alignItems="center"><Chip label={planoAtual.nome.toUpperCase()} color="primary" variant="outlined" sx={{ fontWeight: 700 }} /><Typography color="text.secondary">{teste ? 'liberado no teste' : 'seu plano hoje'}</Typography></Stack>
              <Box textAlign="right">
                <Typography fontSize={24} fontWeight={800}>{p.assinantes}<Typography component="span" color="text.secondary"> / {limite ?? '∞'}</Typography></Typography>
                <Typography fontSize={13} color="text.secondary">assinantes no seu plano</Typography>
                <Typography fontSize={13} color="text.secondary">Conta: Navalha Pay e pagamento manual.</Typography>
              </Box>
            </Stack>
            <LinearProgress variant="determinate" value={limite ? Math.min(100, p.assinantes / limite * 100) : 100} sx={{ mt: 2, height: 6, borderRadius: 3 }} />
          </Card>
        </Grid>
      </Grid>

      <Chip label="NAVALHA PAY · TAXAS POR PORTE" color="primary" variant="outlined" sx={{ fontWeight: 700, mb: 1 }} />
      <Typography variant="h4" fontWeight={800}>Quanto mais <Box component="span" color="primary.main">assinantes</Box>, menor sua taxa</Typography>
      <Typography color="text.secondary" fontSize={18} mb={3}>A taxa de crédito cai conforme sua base de assinantes Navalha Pay cresce.</Typography>
      <Card sx={{ p: 3, mb: 6 }}>
        <Card variant="outlined" sx={{ p: 3, mb: 2, bgcolor: '#FCFAF8' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box><Chip label={faixa.ate ? `ATÉ ${faixa.ate} ASSINATURAS` : 'ACIMA DE 1000'} color="primary" sx={{ fontWeight: 700 }} />
              <Typography fontSize={18} mt={1}><b>{p.assinantes}</b> assinantes Navalha Pay</Typography>
              <Typography fontSize={14} color="text.secondary">Só assinaturas cobradas pelo Navalha Pay entram na faixa de taxa.</Typography></Box>
            <Box textAlign="right"><Typography fontSize={13} fontWeight={700} color="text.secondary">CRÉDITO HOJE</Typography>
              <Typography fontSize={24} fontWeight={700}>{pct(faixa.pct)} + {brl(faixa.fixo)}</Typography></Box>
          </Stack>
        </Card>
        {prox && (
          <Card variant="outlined" sx={{ p: 3, mb: 2, bgcolor: '#EAF8EF', borderColor: '#BFE8CD' }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <TrackChangesOutlined sx={{ color: COR.verde, fontSize: 36 }} />
              <Box flex={1}><Typography fontWeight={700} fontSize={18}>Faltam {(faixa.ate || 0) + 1 - p.assinantes} assinantes para entrar na próxima faixa</Typography>
                <Typography fontWeight={600} fontSize={14}>Próxima faixa: {prox.ate ? `Até ${prox.ate} assinaturas` : 'Acima de 1000 assinaturas'}</Typography>
                <LinearProgress variant="determinate" color="success" value={Math.min(100, p.assinantes / (faixa.ate || 1) * 100)} sx={{ mt: 1, height: 8, borderRadius: 4 }} /></Box>
            </Stack>
          </Card>
        )}
        <Table>
          <TableHead><TableRow sx={{ bgcolor: '#4F4030', '& th': { color: '#fff', fontWeight: 700 } }}><TableCell>ASSINANTES</TableCell><TableCell>CRÉDITO (TAXA + FIXO)</TableCell></TableRow></TableHead>
          <TableBody>
            {p.faixas.map((f, i) => (
              <TableRow key={i} sx={{ bgcolor: i === p.faixa_atual ? '#F9F7F4' : i === p.faixa_atual + 1 ? '#EAF8EF' : undefined }}>
                <TableCell><b>{f.ate ? `Até ${f.ate} assinaturas` : 'Acima de 1000 assinaturas'}</b>
                  {i === p.faixa_atual && <Chip size="small" label="VOCÊ ESTÁ AQUI" color="primary" variant="outlined" sx={{ ml: 1 }} />}
                  {i === p.faixa_atual + 1 && <Chip size="small" label="PRÓXIMA FAIXA" color="success" variant="outlined" sx={{ ml: 1 }} />}</TableCell>
                <TableCell>{pct(f.pct)} + {brl(f.fixo)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {pagar && pix && <Dialog open onClose={() => setPagar(false)} maxWidth="sm" fullWidth><DialogContent sx={{ p: 4 }}><PagamentoPix pedido={pix} /></DialogContent></Dialog>}
      <Stack id="planos" alignItems="center" mb={4} sx={{ scrollMarginTop: 150 }}>
        <ToggleButtonGroup exclusive value={ciclo} onChange={(_, v) => v && setCiclo(v)} sx={{ bgcolor: '#fff', borderRadius: 5 }}>
          <ToggleButton value="mensal" sx={{ px: 4, borderRadius: 5 }}>Mensal</ToggleButton>
          <ToggleButton value="anual" sx={{ px: 4, borderRadius: 5 }}>Anual <Chip size="small" label="-16%" sx={{ ml: 1 }} /></ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Grid container spacing={3} mb={6}>
        {p.planos.map((pl, i) => {
          const atual = !teste && pl.chave === planoAtual.chave;
          const valorMes = ciclo === 'anual' ? pl.anual / 12 : pl.mensal;
          const mods = modsDoPlano(pl.chave);
          let botao = 'Fazer upgrade';
          if (teste) botao = 'Assinar este plano';
          else if (atual) botao = p.empresa.ciclo === 'mensal' && ciclo === 'anual' ? 'Mudar para anual' : p.empresa.pago_ate ? 'Renovar' : 'Seu plano atual';
          else if (i < iAtual) botao = 'Mudar para este plano';
          const desab = (atual && botao === 'Seu plano atual') || (!p.pix && pendente(pl.chave));
          return (
            <Grid key={pl.chave} size={{ xs: 12, md: 4 }}>
              <Card sx={{ p: 3.5, height: '100%', position: 'relative', overflow: 'visible', border: pl.popular ? '2px solid' : undefined, borderColor: 'primary.main' }}>
                {pl.popular && <Chip label="MAIS POPULAR" color="primary" sx={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', fontWeight: 700 }} />}
                <Stack direction="row" spacing={1} alignItems="center"><Typography color="primary" fontWeight={800} fontSize={20}>{pl.nome.toUpperCase()}</Typography>{atual && <Chip size="small" label="SEU PLANO" color="primary" variant="outlined" />}</Stack>
                <Typography color="text.secondary" mt={1.5} minHeight={50}>{pl.texto}</Typography>
                <Typography mt={2}><Typography component="span" fontSize={20}>R$ </Typography><Typography component="span" fontSize={44} fontWeight={800}>{valorMes.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</Typography><Typography component="span" color="text.secondary"> /mês</Typography></Typography>
                <Typography color="text.secondary" mb={2}>{ciclo === 'anual' ? `${brl(pl.anual)}/ano` : 'cobrado todo mês'}</Typography>
                <Box sx={{ bgcolor: '#F9F7F4', borderRadius: 2, mb: 2 }}>
                  {[['Assinantes', pl.assinantes ?? 'Ilimitado'], ['Unidades', pl.unidades ?? 'Ilimitado'], ['Profissionais', '—']].map(([k, v]) => (
                    <Stack key={k} direction="row" justifyContent="space-between" sx={{ p: 1.5, borderBottom: '1px solid #F0ECE7' }}><Typography>{k}</Typography><Typography fontWeight={700}>{v}</Typography></Stack>
                  ))}
                </Box>
                <Button fullWidth size="large" variant="contained" disabled={desab} sx={{ borderRadius: 6, py: 1.5, fontSize: 18 }}
                  onClick={() => assinar(pl.chave, `${botao}: ${pl.nome} (${ciclo})?`)}>{!p.pix && pendente(pl.chave) ? 'Pedido em análise' : botao}</Button>
                {i === 0 ? (
                  <><Typography fontWeight={600} mt={3} mb={1}>Módulos inclusos</Typography>
                    <Stack direction="row" flexWrap="wrap" gap={1}>{mods.map((m) => <Chip key={m.chave} label={m.nome} color="primary" variant="outlined" />)}</Stack></>
                ) : (
                  <><Box sx={{ borderLeft: '3px solid', borderColor: 'primary.main', bgcolor: '#F9F7F4', p: 1.5, mt: 3, mb: 1 }}>
                    Tudo do <b>{p.planos[i - 1].nome}</b>, e mais <b>{mods.length} módulos</b></Box>
                    <Stack direction="row" flexWrap="wrap" gap={1}>{mods.map((m) => <Chip key={m.chave} label={m.em_breve ? `${m.nome} · em breve` : m.nome} color={m.em_breve ? 'warning' : 'primary'} variant="outlined" />)}</Stack></>
                )}
                <Button size="small" sx={{ mt: 1.5 }} onClick={() => modulosRef.current?.scrollIntoView({ behavior: 'smooth' })}>Ver o que cada módulo faz ↓</Button>
                <Divider sx={{ my: 2 }} />
                {pl.extras.map((x: string) => <Stack key={x} direction="row" spacing={1} mb={1}><CheckCircle color="primary" fontSize="small" /><Typography>{x}</Typography></Stack>)}
              </Card>
            </Grid>
          );
        })}
      </Grid>

      <Chip label="ADD-ONS" color="primary" variant="outlined" sx={{ fontWeight: 700, mb: 1 }} />
      <Typography variant="h4" fontWeight={800}>Turbine seu plano com <Box component="span" color="primary.main">extras</Box></Typography>
      <Typography color="text.secondary" fontSize={18} mb={3}>Módulos avulsos que você liga quando quiser, sem trocar de plano.</Typography>
      <Grid container spacing={3} mb={6}>
        {p.addons.map((a) => {
          const pend = p.solicitacoes.some((s) => s.tipo === 'addon' && s.addon === a.chave);
          return (
            <Grid key={a.chave} size={{ xs: 12, md: 4 }}>
              <Card sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Typography fontSize={22} fontWeight={700}>{a.nome}</Typography>
                <Typography fontSize={12} fontWeight={700} color="text.secondary" letterSpacing={1}>{a.area.toUpperCase()}</Typography>
                <Typography color="text.secondary" mt={1.5} flex={1}>{a.descricao}</Typography>
                <Typography fontWeight={600} mt={1}>{brl(a.preco)}/mês</Typography>
                <Box mt={2}>
                  {a.em_breve ? <Chip label="Em breve" color="warning" variant="outlined" />
                    : a.ativo ? <Chip label="ATIVO" color="success" />
                      : <Button variant="contained" size="large" disabled={pend} sx={{ borderRadius: 6 }} onClick={() => pedir({ tipo: 'addon', addon: a.chave }, `Adicionar ${a.nome} por ${brl(a.preco)}/mês?`)}>{pend ? 'Pedido em análise' : 'Adicionar'}</Button>}
                </Box>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      <Box ref={modulosRef}>
        <Chip label="SEUS MÓDULOS" color="primary" variant="outlined" sx={{ fontWeight: 700, mb: 1 }} />
        <Typography variant="h4" fontWeight={800}>O que já está ligado no seu <Box component="span" color="primary.main">{planoAtual.nome}</Box></Typography>
        <Typography color="text.secondary" fontSize={18} mb={3}>Tudo isso está ativo agora. Os módulos apagados entram quando você sobe de plano.</Typography>
        <Card sx={{ p: 3, mb: 3 }}>
          <Stack direction="row" spacing={3} alignItems="center">
            <Typography fontSize={18}><b style={{ fontSize: 26 }}>{ativos}</b> de {p.modulos.length} módulos ativos</Typography>
            <LinearProgress variant="determinate" value={ativos / p.modulos.length * 100} sx={{ flex: 1, height: 8, borderRadius: 4 }} />
            {desligados.length > 0 && <Button variant="outlined" onClick={() => setVerTodos(!verTodos)}>{verTodos ? 'Mostrar ativos primeiro' : `Ver os ${desligados.length} que faltam →`}</Button>}
          </Stack>
        </Card>
        <Grid container spacing={2.5}>
          {lista.map((m) => (
            <Grid key={m.chave} size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card sx={{ p: 2.5, height: '100%', opacity: m.ativo ? 1 : 0.75 }}>
                <Typography fontWeight={700} fontSize={18}>{m.nome}</Typography>
                <Typography color="text.secondary" fontSize={14} minHeight={60}>{m.descricao}</Typography>
                <Chip size="small" sx={{ mt: 1.5, fontWeight: 700 }} label={m.ativo ? 'ATIVO' : m.em_breve ? `EM BREVE · ${p.planos.find((x) => x.chave === m.plano)?.nome.toUpperCase()}` : `NO ${p.planos.find((x) => x.chave === m.plano)?.nome.toUpperCase()}`}
                  color={m.ativo ? 'success' : m.em_breve ? 'warning' : 'primary'} variant={m.ativo ? 'filled' : 'outlined'} />
              </Card>
            </Grid>
          ))}
        </Grid>
      </Box>
    </Box>
  );
}

// ───────────── Fatura ─────────────

const CORES_ST: Record<string, 'success' | 'warning' | 'error' | 'default'> = { paga: 'success', pendente: 'warning', atrasada: 'error', cancelada: 'default' };

export function Fatura() {
  const p = usePlano();
  if (!p) return <LinearProgress />;
  const aberta = p.faturas.filter((f) => f.status === 'pendente' || f.status === 'atrasada');
  const ultimaPaga = p.faturas.find((f) => f.status === 'paga');
  const totalAberto = aberta.reduce((s, f) => s + f.valor, 0);
  return (
    <Box>
      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 8 }}>
          <Card sx={{ p: 3.5, borderLeft: `5px solid ${aberta.length ? '#E5484D' : COR.verde}` }}>
            <Stack direction="row" justifyContent="space-between">
              <Typography fontSize={13} fontWeight={700} letterSpacing={2} color="text.secondary">
                {aberta.length ? `${aberta.length} FATURA${aberta.length > 1 ? 'S' : ''} EM ABERTO` : `FATURA PAGA EM ${ultimaPaga ? dataBR(ultimaPaga.pago_em || ultimaPaga.vencimento) : '—'}`}</Typography>
              <Chip size="small" label={aberta.length ? 'em aberto' : 'paga'} color={aberta.length ? 'error' : 'success'} variant="outlined" />
            </Stack>
            <Typography fontSize={44} fontWeight={800} mt={1}>{brl(aberta.length ? totalAberto : ultimaPaga?.valor || 0)} <Typography component="span" color="text.secondary">{aberta.length ? 'a pagar' : 'total pago'}</Typography></Typography>
            <Typography color="text.secondary">{aberta.length ? 'Pague pelo link enviado no seu e-mail ou fale com a equipe Navalha.' : 'Nada pendente por aqui.'}</Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ p: 3.5, height: '100%' }}>
            <Stack direction="row" justifyContent="space-between"><Typography fontWeight={700} fontSize={18}>Forma de pagamento</Typography><Chip size="small" label="padrão" color="success" variant="outlined" /></Stack>
            <Stack direction="row" spacing={1.5} alignItems="center" mt={2}>
              <CreditCardOutlined color="primary" />
              <Box><Typography fontWeight={600}>{p.empresa.cartao || 'Nenhum cartão cadastrado'}</Typography><Typography fontSize={13} color="text.secondary">Usado nas próximas cobranças</Typography></Box>
            </Stack>
          </Card>
        </Grid>
      </Grid>
      <Card sx={{ p: 3 }}>
        <Typography fontWeight={700} fontSize={18} mb={2}>Histórico de faturas</Typography>
        <Table>
          <TableHead><TableRow>{['FATURA', 'DATA', 'ORIGEM', 'VALOR', 'STATUS'].map((c, i) => <TableCell key={c} align={i >= 3 ? 'right' : 'left'} sx={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: 'text.secondary' }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {p.faturas.map((f) => (
              <TableRow key={f.id}>
                <TableCell sx={{ fontWeight: 600 }}>{f.descricao}</TableCell><TableCell>{dataBR(f.vencimento)}</TableCell><TableCell>{f.origem}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>{brl(f.valor)}</TableCell>
                <TableCell align="right"><Chip size="small" label={f.status.charAt(0).toUpperCase() + f.status.slice(1)} color={CORES_ST[f.status]} variant="outlined" /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Typography color="text.secondary" mt={2}>Mostrando <b>1–{p.faturas.length}</b> de <b>{p.faturas.length}</b> faturas</Typography>
      </Card>
    </Box>
  );
}
