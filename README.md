# Navalha — gestão de barbearia

Nome provisório. Painel de gestão de barbearia com o mesmo stack do painel analisado.

## Stack
- **Painel (`web/`)**: React 19 + Vite 8 + TypeScript, Material UI 7 (Emotion), Redux Toolkit + redux-persist,
  React Router 7, Formik + Yup, Axios, Moment, Socket.IO client, SweetAlert2.
- **API (`api/`)**: NestJS 11 + Socket.IO (tempo real), JWT, bcrypt.
- **Banco**: SQLite nativo do Node (`node:sqlite`, sem instalar nada), em `api/data/barbearia.db` (central). Cada barbearia que se cadastra pelo site tem o próprio arquivo em `api/data/barbearias/<id>.db`. **O backup precisa levar os dois.**
- **Venda pelo site**: `/planos` (público), `/cadastro` (teste de 48h) e compra por Pix, liberada no Painel do criador.
  Para ir a Postgres depois, só a camada `api/src/db.ts` muda.

## Rodar nesta máquina (servidor interno)
Precisa do Node 22.5 ou mais novo (aqui: Node 26).

```powershell
cd barbearia
.\iniciar.cmd
```

O script compila o painel e a API e sobe tudo em **http://localhost:3333**.
Outros computadores da rede acessam por `http://IP-DESTA-MAQUINA:3333`; para isso, libere a porta 3333 no Firewall do Windows.

Login de teste (dados fictícios do seed): `admin@barbearia.test` / `admin123`.
Para recomeçar com o banco de exemplo, apague `api/data/barbearia.db` e a pasta `api/data/barbearias`, e inicie de novo.

## Subir num servidor (pelo GitHub)

Precisa de Node.js 22.5 ou mais novo (usa `node:sqlite`) e git.

```sh
git clone https://github.com/lojaecobahia-arch/navalha.git
cd navalha
PORT=3333 sh iniciar.sh
```

Para atualizar depois: `git pull` e rode `sh iniciar.sh` de novo.

- O banco não vai para o GitHub. No primeiro start o servidor cria `api/data/barbearia.db` com dados de demonstração e os logins de teste (`admin@barbearia.test` / `admin123`). **Troque essas senhas antes de abrir para clientes** (clique no seu nome, no topo › Meu login e senha), em cada um dos logins.
- Faça backup da pasta `api/data/`: lá ficam o banco, a chave de login (`.jwt-secret`) e as credenciais da Meta.
- Outro caminho para o banco: variável `DB_FILE`. Chave de login fixa: variável `JWT_SECRET`.
- Para manter rodando após fechar o terminal, use um gerenciador como `pm2 start iniciar.sh --name navalha` ou um serviço systemd.

## Desenvolvimento
- API: `npm --prefix api run dev` (porta 3333)
- Painel com recarga automática: `npm --prefix web run dev` (porta 5180, encaminha /api para a 3333)

## O que já funciona
| Tela | Rota |
|---|---|
| Login | `/` |
| Dashboard: Hoje (saúde do negócio + "precisa de ação hoje") e Crescimento (12 meses) | `/dashboard` |
| Agenda do dia: grade por profissional, contadores, filtros, modo resumo, novo agendamento com validação de conflito/expediente/feriado, status (chegou, faltou, finalizado), WhatsApp, modo TV, atualização em tempo real | `/agenda` |
| Horários de feriados: lista, busca, CSV, novo/editar/excluir | `/agenda/feriados` |
| Alterar assinaturas: filtros, seleção em lote, alterar valor (todas ou só a próxima fatura), alterar dia de cobrança | `/assinaturas/alterar` |
| Cliente pré aprovado: lista por status, novo pré-aprovado, enviar link pelo WhatsApp, ativar assinatura | `/assinaturas/pre-aprovado` |
| Cliente pré cancelado: agenda o cancelamento numa data com motivo; a assinatura é cancelada sozinha nessa data | `/assinaturas/pre-cancelado` |
| Contratos ativos (filtros, totalizadores, CSV) e Inadimplentes (cobrar pelo WhatsApp) | `/assinaturas/ativas`, `/assinaturas/inadimplentes` |
| Dashboard Navalha Pay: clientes em dia/atrasados, inadimplência, ticket médio, saldo em processamento | `/assinaturas/dashboard-pay` |
| Planos: listagem, criar/editar (valores, contrato PDF, serviços e produtos inclusos, profissionais, regras), exibição (ordem e "mais vendido") | `/assinaturas/planos` |
| Solicitar saque e Antecipação (registram a solicitação) | `/assinaturas/saque` |
| Transações financeiras: saldos, totalizadores e créditos/débitos do período | `/assinaturas/transacoes` |
| Calendário de assinaturas: cobranças do mês por dia, filtro por tipo, detalhes da assinatura | `/assinaturas/calendario` |
| Calendário de recebíveis (Liquidações): valor líquido por dia (cartão D+30, boleto/pix D+1, menos a taxa) e listagem do dia | `/assinaturas/recebiveis` |
| Cadastros: clientes, profissionais, serviços, produtos, planos, filiais | `/cadastros/:tabela` |
| Comandas: nova comanda, itens (serviço/produto + profissional), desconto, receber com as formas cadastradas, cancelar | `/caixa/comandas` |
| Histórico de caixas: caixas do período por operador, comandas recebidas em cada um, reabrir comanda de caixa ainda aberto | `/caixa/historico` |
| Auditorias: quem criou/alterou agendamentos, bloqueios de agenda e assinaturas, com valor antigo e novo | `/gestao/auditorias` |
| Clientes: cadastro completo (como conheceu, senha, endereço, notas, foto), bloqueio de cliente (impede agendar até a data), recompras pelo prazo de cada serviço/produto com lembrete no WhatsApp | `/gestao/clientes…` |
| Estoque: entrada e saída de vários produtos de uma vez (com custo), estoque atual com valor de estoque e potencial de venda, ajuste manual | `/gestao/estoque…` |
| Gerar comissões: fechamento por mês ou período, % de serviços e produtos por profissional, pote das assinaturas dividido por fichas, vales/descontos/bônus, envio para Contas a pagar, ranking e parametrização | `/gestao/comissoes` |
| Fechamento de caixa: abrir com troco, recebido por forma, sangria/suprimento, fechar com dinheiro contado e diferença, histórico | `/caixa/fechamento` |
| Financeiro · Balanço: movimentações do período, entradas, saídas e saldo | `/financeiro/balanco` |
| Financeiro · Cadastros: categorias financeiras (primária/sub), contas bancárias, formas de pagamento de comanda e de despesa | `/financeiro/categorias`, `/financeiro/contas-bancarias`, `/financeiro/formas-pagamento/...` |
| Financeiro · Contas a pagar / a receber: filtros, filtros avançados, totalizadores, taxas de cartão, pagar/receber, estornar | `/financeiro/contas-pagar`, `/financeiro/contas-receber` |
| Financeiro · Criar despesa / Criar receita: descontos, juros, repetir lançamento, parcelado | `/financeiro/criar-despesa`, `/financeiro/criar-receita` |
| Relatórios: 26 relatórios com filtros e CSV, Faturamento (cards, tickets, pote, transações, estornos), exportação para Arquivos exportados | `/relatorios/...` |
| Horários de pico: ocupação por dia e hora dos últimos 30 dias | `/inteligencia/horarios-pico` |
| Termômetro: posição, nota e mix de faturamento contra os pares (pares de demonstração até existir a base) | `/inteligencia/termometro` |
| Clube: Preço dos planos (completa e simplificada), Pote (históricos com versões, distribuição por filial e profissional, ajustes de receita) | `/clube/...` |
| Academia: trilhas, aulas, progresso, favoritos, avaliações, ao vivo, desempenho da equipe e curadoria | `/academia...` |
| Academia · Gerenciar cursos (só administrador): criar trilha, capa, aulas, enviar vídeo (até 2 GB) ou link, PDF de apoio, ordem, rascunho e publicar | `/academia/gerenciar` |
| Marketing: banners do app, clube (banners, empresas parceiras e cupons), mensagens de WhatsApp com tags, promoções por dia da semana | `/marketing/...` |
| Minha Empresa: Dados (6 abas), Grupos de acesso, Meu Plano (faixas Navalha Pay, planos, add-ons, módulos), Fatura | `/empresa/...` |
| Margens, Uso do clube, Reajuste, Metas, Carreira, Indicadores, Ao vivo | `/inteligencia/margens`, `/clube/...`, `/performance/...` |
| Visão do Dono (tela de abertura): indicadores do mês contra o mês passado, hoje, o que precisa de atenção, 12 meses, mix, unidades e equipe | `/` |
| Indique e ganhe: crédito disponível, a liberar e já ganho; link por plano (mensal/anual), textos prontos, indicados, extrato e regras. O link abre a página pública `/convite/:codigo`; o criador marca quem assinou em `/plataforma` | `/marketing/indicacoes` |
| Navalha Totem (add-on): painel com link do tablet, configuração, PIN de saída, pagamentos para conferir e histórico. O tablet abre `/totem` em tela cheia: o cliente digita o celular (ou se cadastra), faz check-in (a Agenda passa para "Chegou"), marca horário livre e paga a comanda com Pix copia e cola ou avisa que vai passar o cartão | `/addons/totem`, `/totem` |
| Campanhas de WhatsApp, Conexão com a Meta | `/campanhas`, `/addons/meta` |
| Navalha IA: atende o WhatsApp, confere a agenda (expediente, choque, bloqueio, feriado), oferece os horários mais próximos, marca, remarca e cancela; simulador na tela | `/addons/ia`, webhook `/api/whatsapp/webhook` |
| Painel do criador: barbearias clientes, planos, módulos ligados/desligados, faturas, pedidos | `/plataforma` |

## Planos e travas
- O login criador (`admin@barbearia.test`) vê tudo liberado. No menu do nome dele, "Ver como a barbearia vê" mostra o painel com as travas do plano.
- Uma barbearia comum (exemplo: `dono@barbearia.test` / `dono123`) só abre o que o plano dela inclui. O menu mostra cadeado e a API responde 403 no resto.
- O criador muda o plano, liga ou desliga módulos e add-ons e lança faturas em `/plataforma`. Os pedidos feitos em Meu Plano caem lá para aprovar.
- Limites de hoje:
  - Esta instalação atende uma barbearia. As outras barbearias do painel são só cadastros de cobrança; ainda não existe um banco por cliente.
  - Os grupos de acesso são gravados, mas ainda não escondem menus.
  - A Navalha IA não usa modelo pago: as regras entendem dia, hora, profissional e serviço, e quem confere a agenda e grava é o sistema. Um modelo local (Ollama) é opcional e só ajuda com frases fora do comum.
  - Para o WhatsApp real, a Meta precisa alcançar `/api/whatsapp/webhook` pela internet com https (túnel ou servidor com domínio).

Os vídeos e arquivos enviados à Academia ficam em `api/data/academia/` (entram no backup junto com o banco).

Recebimentos de comandas e assinaturas entram sozinhos em Contas a receber (vêm do caixa).

Menus ainda marcados "Esta tela ainda será construída":
indicações, fidelidade.
Cobrança real de cartão (gateway) ainda não está integrada: os status de assinatura são gravados no banco, e saque/antecipação só registram o pedido (nenhum dinheiro é movido).

## Identidade visual

Tema próprio de barbearia: menu lateral café escuro com detalhes em latão, fundo creme, cor principal couro (`#8B5A2B`), a faixa do poste de barbeiro no topo e títulos em Fraunces (texto em Manrope). As cores e a faixa ficam em `web/src/theme.ts` (`MARCA`, `FAIXA_POSTE`); mude ali para ajustar o sistema inteiro.

A barbearia escolhe entre 4 temas (Clássico, Verde Inglês, Bordô Vintage, Grafite e Cobre) e a cor dos botões em Minha Empresa › Aparência (`/empresa/aparencia`). A escolha fica salva na API (`GET/PUT /api/empresa/aparencia`) e vale para todos os usuários. As telas usam as variáveis CSS `--nv-primaria`, `--nv-primaria-escura`, `--nv-primaria-media`, `--nv-primaria-claro` e `--nv-destaque-rgb`: use-as no lugar de cores fixas.
