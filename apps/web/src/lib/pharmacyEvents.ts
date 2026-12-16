import type { PharmacyEvent } from '../types';

export type FeedState = 'connecting' | 'open' | 'retrying' | 'denied';

export function parseEvent(block: string): PharmacyEvent | null {
  const data = block.split('\n').filter(line => line.startsWith('data:'))
    .map(line => line.slice(5)).join('\n');
  if (!data) return null;
  try {
    const event = JSON.parse(data);
    if (!event?.data || typeof event.data !== 'object' ||
        typeof event.timestamp !== 'string' || !Number.isFinite(Date.parse(event.timestamp)) ||
        !['reservation.created', 'reservation.updated', 'inventory.updated'].includes(event.type)) return null;
    return event;
  } catch {
    return null;
  }
}

export function eventTitle(event: PharmacyEvent) {
  if (event.type === 'inventory.updated') return 'Inventario actualizado';
  if (event.type === 'reservation.created') return 'Nueva reserva';
  switch (event.data.status) {
    case 'PICKED_UP': return 'Reserva recogida';
    case 'PARTIALLY_PICKED_UP': return 'Recogida parcial';
    case 'CANCELLED': return 'Reserva cancelada';
    case 'EXPIRED': return 'Reserva caducada';
    default: return 'Reserva actualizada';
  }
}

type FeedOptions = {
  url: string;
  getToken: () => string | null;
  onState: (state: FeedState) => void;
  onEvent: (event: PharmacyEvent) => void;
};

// fetch permite autenticar el flujo de eventos con la misma cabecera que la API.
export function subscribePharmacy({ url, getToken, onState, onEvent }: FeedOptions) {
  const controller = new AbortController();
  const signal = controller.signal;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = 1000;

  async function connect() {
    const token = getToken();
    if (!token) return onState('denied');
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await fetch(url, {
        headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + token },
        signal
      });
      if (signal.aborted) return;
      if (response.status === 401 || response.status === 403) return onState('denied');
      if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        throw new Error('Canal de eventos no disponible');
      }
      reader = response.body.getReader();
      onState('open');
      const decoder = new TextDecoder();
      let pending = '';
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done || signal.aborted) break;
        delay = 1000;
        pending = (pending + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
        const blocks = pending.split('\n\n');
        pending = blocks.pop() ?? '';
        for (const block of blocks) {
          const event = parseEvent(block);
          if (event) onEvent(event);
        }
      }
    } catch {
      // Un corte de red y el cierre del servidor siguen la misma política de reintento.
    } finally {
      reader?.cancel().catch(() => {});
    }
    if (signal.aborted) return;
    onState('retrying');
    timer = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 30000);
  }

  void connect();
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}
