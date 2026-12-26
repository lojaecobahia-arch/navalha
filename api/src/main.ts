import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as fs from 'fs';
import * as path from 'path';
import { Db } from './db';
import { AuthController, AuthGuard, EmpresaInterceptor } from './auth';
import { UsuarioController } from './usuario.controller';
import { EventsGateway } from './events.gateway';
import { DashboardController } from './dashboard.controller';
import { AgendaController } from './agenda.controller';
import { AssinaturasController, CadastrosController, FeriadosController, ProdutosController } from './gestao.controller';
import { BarController, CaixaController, ComandasController } from './caixa.controller';
import { ClientesBloqueadosController, ClientesController, ClientesRecomprasController } from './clientes.controller';
import { EstoqueController } from './estoque.controller';
import { AuditoriasController } from './auditoria';
import { ComissoesController } from './comissoes.controller';
import { RelatoriosController } from './relatorios.controller';
import { ExportacoesController, InteligenciaController, PoteController } from './inteligencia.controller';
import { AcademiaController } from './academia.controller';
import { MarketingController } from './marketing.controller';
import { EmpresaController, GruposController, PlataformaController } from './plataforma.controller';
import { WhatsappController } from './whatsapp.controller';
import { VisaoController } from './visao.controller';
import { IndicacoesController } from './indicacoes.controller';
import { TotemController } from './totem.controller';
import { ModulosController } from './modulos.controller';
import { FinanceiroCadastrosController, FinanceiroController } from './financeiro.controller';
import { CalendariosController } from './calendarios.controller';
import { NavalhaPayController, PlanosController, PreAprovadosController, PreCanceladosController } from './navalhapay.controller';

@Module({
  controllers: [AuthController, UsuarioController, DashboardController, AgendaController, FeriadosController, AssinaturasController,
    CadastrosController, ProdutosController, ComandasController, BarController, CaixaController, FinanceiroCadastrosController, FinanceiroController,
    PreAprovadosController, PreCanceladosController, CalendariosController, PlanosController, NavalhaPayController,
    ClientesController, ClientesBloqueadosController, ClientesRecomprasController, EstoqueController, AuditoriasController, ComissoesController,
    RelatoriosController, InteligenciaController, ExportacoesController, PoteController, AcademiaController, MarketingController,
    PlataformaController, EmpresaController, GruposController, ModulosController, WhatsappController, VisaoController, IndicacoesController, TotemController],
  providers: [Db, EventsGateway, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_INTERCEPTOR, useClass: EmpresaInterceptor }],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, rawBody: true });
  app.useBodyParser('json', { limit: '10mb' }); // contrato do plano (PDF) vai junto no JSON
  app.setGlobalPrefix('api');
  app.set('trust proxy', 1);
  app.enableCors({ origin: true });

  // Em produção a própria API serve o build do painel (web/dist).
  const web = path.join(__dirname, '..', '..', 'web', 'dist');
  if (fs.existsSync(web)) {
    app.useStaticAssets(web);
    const index = path.join(web, 'index.html');
    app.use((req: any, res: any, next: any) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/socket.io')) return res.sendFile(index);
      next();
    });
  }

  const port = Number(process.env.PORT) || 3333;
  await app.listen(port, '0.0.0.0');
  console.log(`API pronta em http://localhost:${port}/api`);
}
bootstrap();
