export type UserRole = 'CLIENT' | 'PHARMACY' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  pharmacyId: string | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RegisterPayload {
  email: string;
  password: string;
  name: string;
  phone?: string;
  // Este registro solo crea clientes: las farmacias se registran con
  // PharmacyRegisterPayload y esperan a que el administrador las apruebe.
  role: 'CLIENT';
}

export interface PharmacyRegisterPayload {
  user: {
    email: string;
    password: string;
    name: string;
    phone?: string;
  };
  pharmacy: {
    name: string;
    address: string;
    cp: string;
    phone?: string;
    lat?: number;
    lng?: number;
  };
}

export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  ean: string | null;
  requiresPrescription: boolean;
  categoryId: string | null;
  category: Category | null;
}

export interface SearchResultRow {
  bestPrice: boolean;
  savings?: number;
  productId: string;
  productName: string;
  productEan: string | null;
  requiresPrescription: boolean;
  pharmacyId: string;
  pharmacyName: string;
  cp: string;
  stock: number;
  updatedAt: string;
  price: number;
  lat: number | null;
  lng: number | null;
}

export interface CartItem {
  pharmacyId: string;
  pharmacyName: string;
  productId: string;
  productName: string;
  price: number;
  stock: number;
  quantity: number;
  cp?: string;
}

export interface InventoryItem {
  id: string;
  pharmacyId: string;
  productId: string;
  stock: number;
  price: number;
  version: number;
  updatedAt: string;
}

export interface PharmacyEvent {
  type: 'reservation.created' | 'reservation.updated' | 'inventory.updated';
  pharmacyId: string;
  timestamp: string;
  data: {
    groupId?: string;
    status?: string;
    productId?: string;
    stock?: number;
    price?: number;
  };
}

export type PharmacyStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Pharmacy {
  id: string;
  name: string;
  address: string;
  cp: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  description: string | null;
  imageUrl: string | null;
  status: PharmacyStatus;
  createdAt: string;
  updatedAt: string;
}

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'PICKED_UP'
  | 'NOT_PICKED_UP';

export type ReservationGroupStatus =
  | 'CONFIRMED'
  | 'PARTIALLY_PICKED_UP'
  | 'PICKED_UP'
  | 'CANCELLED'
  | 'EXPIRED';

export interface ReservationItem {
  id: string;
  groupId: string;
  userId: string;
  pharmacyId: string;
  productId: string;
  productName: string | null;
  pharmacyName: string | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  quantity: number;
  status: ReservationStatus;
  expiresAt: string;
  createdAt: string;
}

export interface ReservationGroup {
  id: string;
  userId: string;
  pharmacyId: string;
  pharmacyName: string | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  status: ReservationGroupStatus;
  expiresAt: string;
  createdAt: string;
  itemCount: number;
  items: ReservationItem[];
}
