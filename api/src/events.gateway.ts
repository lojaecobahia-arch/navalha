import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server } from 'socket.io';

// Eventos em tempo real: o painel recarrega agenda/dashboard quando algo muda.
@WebSocketGateway({ cors: { origin: true } })
export class EventsGateway {
  @WebSocketServer() server: Server;

  emit(evento: string, dados: any) {
    this.server?.emit(evento, dados);
  }
}
