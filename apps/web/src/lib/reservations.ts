import { ApiError, apiFetch } from './api';
import type { ReservationGroup } from '../types';

export type ReservationSelection = {
  all?: boolean;
  itemIds?: string[];
};

export function listReservationGroups(): Promise<ReservationGroup[]> {
  return apiFetch<ReservationGroup[]>('/api/reservations/groups');
}

export function createReservationGroup(input: {
  pharmacyId: string;
  items: Array<{ productId: string; quantity: number; expectedPrice: number }>;
}): Promise<ReservationGroup> {
  return apiFetch<ReservationGroup>('/api/reservations/groups', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}

export function cancelReservationGroup(
  groupId: string,
  selection: ReservationSelection
): Promise<ReservationGroup> {
  return apiFetch<ReservationGroup>(`/api/reservations/groups/${groupId}/cancel`, {
    method: 'POST',
    body: JSON.stringify(selection)
  });
}

export function pickupReservationGroup(
  groupId: string,
  selection: ReservationSelection
): Promise<ReservationGroup> {
  return apiFetch<ReservationGroup>(`/api/reservations/groups/${groupId}/pickup`, {
    method: 'POST',
    body: JSON.stringify(selection)
  });
}

// El backend responde con mensajes en inglés para los 409/404 de negocio.
// Traducimos los casos conocidos y dejamos el resto tal cual.
export function reservationErrorMessage(
  cause: unknown,
  fallback = 'No se pudo completar la operación.'
): string {
  if (!(cause instanceof ApiError)) {
    return fallback;
  }

  const message = cause.message;

  if (message.includes('Insufficient stock')) {
    return 'No hay stock suficiente en esa farmacia. Actualiza el carrito desde el comparador.';
  }
  if (message.includes('not accepting reservations')) {
    return 'La farmacia ya no acepta reservas.';
  }
  if (message.includes('Prescription-only')) {
    return 'Hay productos con receta que no se pueden reservar.';
  }
  if (message.includes('Inventory not found')) {
    return 'Algún producto ya no está disponible en esa farmacia.';
  }
  if (message.includes('No active items')) {
    return 'La reserva ya no tiene líneas activas.';
  }
  if (message.includes('Invalid item')) {
    return 'Alguna línea ya no está activa. Recarga la página para ver el estado actual.';
  }

  return message || fallback;
}
