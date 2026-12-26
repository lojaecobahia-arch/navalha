import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { usuarioDoToken } from './auth';
import { Db } from './db';

// Eventos em tempo real: o painel recarrega agenda/dashboard quando algo muda.
@WebSocketGateway({ cors: { origin: true } })
export class EventsGateway {
  @WebSocketServer() server: Server;
  constructor(private db: Db) {}

  /** Cada painel só recebe os avisos da própria barbearia. */
  handleConnection(s: Socket) {
    const u = usuarioDoToken(this.db, String(s.handshake.auth?.token || ''));
    if (u && u.papel !== 'profissional') s.join(`empresa:${u.empresa_id}`);
  }

  emit(evento: string, dados: any) {
    this.server?.to(`empresa:${this.db.empresaId}`).emit(evento, dados);
  }
}
