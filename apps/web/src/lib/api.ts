import { getToken } from './auth-storage';

export const apiBaseUrl: string = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

type CurrentOffer = { productId: string; stock: number; price: number };
export class ApiError extends Error {
  readonly offer?: CurrentOffer;
  readonly status: number;

  constructor(status: number, message: string, offer?: CurrentOffer) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.offer = offer;
  }
}

interface ErrorBody {
  offer?: CurrentOffer;
  error?: string;
  details?: Array<{ message?: string; path?: Array<string | number> }>;
}

/**
 * Único cliente HTTP de la app: añade la URL base, el token Bearer y
 * normaliza los errores del backend ({ error, details? }) en ApiError.
 */
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body != null && { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };
  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${apiBaseUrl}${path}`, { ...options, headers });

  if (!response.ok) {
    let offer: CurrentOffer | undefined;
    let message = `Error ${response.status}`;
    try {
      const body = (await response.json()) as ErrorBody;
      offer = body.offer;
      if (body.error) {
        message = body.error;
        const first = body.details?.find((detail) => detail.message);
        if (first?.message) {
          const where = first.path && first.path.length > 0 ? ` (${first.path.join('.')})` : '';
          message = `${message}: ${first.message}${where}`;
        }
      }
    } catch {
      // Respuesta sin JSON: se conserva el mensaje por defecto.
    }
    throw new ApiError(response.status, message, offer);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
