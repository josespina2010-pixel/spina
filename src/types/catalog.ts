export type EstablishmentType = 'Biblioteca' | 'Librería' | 'Punto de Intercambio';

export type BookAvailability =
  | 'Disponible'
  | 'En préstamo'
  | 'Solo consulta'
  | 'Para intercambio'
  | 'Agotado';

export interface Establishment {
  id: string;
  name: string;
  type: EstablishmentType;
  address: string;
  neighborhood: string;
  contact: string;
  hours: string;
  latitude: number;
  longitude: number;
  createdAt?: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  genre: string;
  availability: BookAvailability;
  publishYear: number | null;
  pages: number | null;
  isbn: string | null;
  coverUrl: string | null;
  notes: string | null;
  establishmentId: string;
  createdAt?: string;
}

export interface BookWithEstablishment extends Book {
  establishment?: Establishment;
}

export interface ExternalBookResult {
  key: string;
  title: string;
  author: string;
  firstPublishYear: number | null;
  coverUrl: string | null;
  isbn: string | null;
  subjects: string[];
  pages: number | null;
  openLibraryUrl: string;
}

export interface AuthStatus {
  authenticated: boolean;
  requiresFirstRunSetup: boolean;
  hasEnvPasscode: boolean;
  storageMode: 'supabase' | 'local';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  toolsUsed?: string[];
}
