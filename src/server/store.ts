import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Book,
  BookAvailability,
  Establishment,
  EstablishmentType,
} from '../types/catalog.ts';
import { SEED_BOOKS, SEED_ESTABLISHMENTS } from './seedData.ts';

interface LocalStoreData {
  establishments: Establishment[];
  books: Book[];
  adminPasscodeHash: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'catalog.json');

let supabaseClient: SupabaseClient | null = null;
let supabaseSeedAttempted = false;

function normalizeSupabaseUrl(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

function getSupabase(): SupabaseClient {
  if (!supabaseClient) {
    const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
    const key = (
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim()
    )!;
    if (!url || !key) {
      throw new Error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no son válidas.');
    }
    supabaseClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

async function readLocalStore(): Promise<LocalStoreData> {
  if (!DATA_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid local store path');
  }
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      establishments: Array.isArray(parsed.establishments)
        ? parsed.establishments
        : [...SEED_ESTABLISHMENTS],
      books: Array.isArray(parsed.books) ? parsed.books : [...SEED_BOOKS],
      adminPasscodeHash:
        typeof parsed.adminPasscodeHash === 'string'
          ? parsed.adminPasscodeHash
          : null,
    };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      const initial: LocalStoreData = {
        establishments: [...SEED_ESTABLISHMENTS],
        books: [...SEED_BOOKS],
        adminPasscodeHash: null,
      };
      await writeLocalStore(initial);
      return initial;
    }
    throw err;
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  if (!DATA_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid local store path');
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFile = path.resolve(DATA_DIR, `catalog.${crypto.randomUUID()}.tmp`);
  if (!tempFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp store path');
  }
  await fs.writeFile(tempFile, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tempFile, DATA_FILE);
}

interface EstablishmentRow {
  id: string;
  name: string;
  type: EstablishmentType;
  address: string;
  neighborhood: string;
  contact: string;
  hours: string;
  latitude: number;
  longitude: number;
  created_at?: string;
}

interface BookRow {
  id: string;
  title: string;
  author: string;
  genre: string;
  availability: BookAvailability;
  publish_year: number | null;
  pages: number | null;
  isbn: string | null;
  cover_url: string | null;
  notes: string | null;
  establishment_id: string;
  created_at?: string;
}

function mapEstablishmentRow(row: EstablishmentRow): Establishment {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    address: row.address,
    neighborhood: row.neighborhood,
    contact: row.contact,
    hours: row.hours,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    createdAt: row.created_at,
  };
}

function mapBookRow(row: BookRow): Book {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    genre: row.genre,
    availability: row.availability,
    publishYear: row.publish_year,
    pages: row.pages,
    isbn: row.isbn,
    coverUrl: row.cover_url,
    notes: row.notes,
    establishmentId: row.establishment_id,
    createdAt: row.created_at,
  };
}

async function ensureSupabaseSeeded(): Promise<void> {
  if (supabaseSeedAttempted || !isSupabaseConfigured()) return;
  supabaseSeedAttempted = true;
  const sb = getSupabase();
  const { count, error } = await sb
    .from('establishments')
    .select('id', { count: 'exact', head: true });
  if (error) {
    throw new Error(
      `Error al consultar Supabase (${error.message}). Verifica haber ejecutado supabase/schema.sql en tu proyecto.`
    );
  }
  if ((count ?? 0) === 0) {
    const estPayload = SEED_ESTABLISHMENTS.map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      address: e.address,
      neighborhood: e.neighborhood,
      contact: e.contact,
      hours: e.hours,
      latitude: e.latitude,
      longitude: e.longitude,
    }));
    const { error: estError } = await sb.from('establishments').insert(estPayload);
    if (estError) {
      throw new Error(`No se pudieron sembrar establecimientos en Supabase: ${estError.message}`);
    }
    const bookPayload = SEED_BOOKS.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      genre: b.genre,
      availability: b.availability,
      publish_year: b.publishYear,
      pages: b.pages,
      isbn: b.isbn,
      cover_url: b.coverUrl,
      notes: b.notes,
      establishment_id: b.establishmentId,
    }));
    const { error: bookError } = await sb.from('books').insert(bookPayload);
    if (bookError) {
      throw new Error(`No se pudieron sembrar libros en Supabase: ${bookError.message}`);
    }
  }
}

export async function listEstablishments(): Promise<Establishment[]> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const { data, error } = await getSupabase()
      .from('establishments')
      .select('*')
      .order('name', { ascending: true });
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return (data as EstablishmentRow[]).map(mapEstablishmentRow);
  }
  const store = await readLocalStore();
  return [...store.establishments].sort((a, b) => a.name.localeCompare(b.name));
}

export async function createEstablishment(
  input: Omit<Establishment, 'id' | 'createdAt'>
): Promise<Establishment> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const { data, error } = await getSupabase()
      .from('establishments')
      .insert({
        name: input.name,
        type: input.type,
        address: input.address,
        neighborhood: input.neighborhood,
        contact: input.contact,
        hours: input.hours,
        latitude: input.latitude,
        longitude: input.longitude,
      })
      .select()
      .single();
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return mapEstablishmentRow(data as EstablishmentRow);
  }
  const store = await readLocalStore();
  const created: Establishment = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  store.establishments.push(created);
  await writeLocalStore(store);
  return created;
}

export async function updateEstablishment(
  id: string,
  input: Partial<Omit<Establishment, 'id' | 'createdAt'>>
): Promise<Establishment | null> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const payload: Record<string, unknown> = {};
    if (input.name !== undefined) payload.name = input.name;
    if (input.type !== undefined) payload.type = input.type;
    if (input.address !== undefined) payload.address = input.address;
    if (input.neighborhood !== undefined) payload.neighborhood = input.neighborhood;
    if (input.contact !== undefined) payload.contact = input.contact;
    if (input.hours !== undefined) payload.hours = input.hours;
    if (input.latitude !== undefined) payload.latitude = input.latitude;
    if (input.longitude !== undefined) payload.longitude = input.longitude;

    const { data, error } = await getSupabase()
      .from('establishments')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return data ? mapEstablishmentRow(data as EstablishmentRow) : null;
  }
  const store = await readLocalStore();
  const idx = store.establishments.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  store.establishments[idx] = { ...store.establishments[idx], ...input };
  await writeLocalStore(store);
  return store.establishments[idx];
}

export async function deleteEstablishment(id: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const { data, error } = await getSupabase()
      .from('establishments')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return Array.isArray(data) && data.length > 0;
  }
  const store = await readLocalStore();
  const prevLen = store.establishments.length;
  store.establishments = store.establishments.filter((e) => e.id !== id);
  if (store.establishments.length === prevLen) return false;
  store.books = store.books.filter((b) => b.establishmentId !== id);
  await writeLocalStore(store);
  return true;
}

export async function listBooks(): Promise<Book[]> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const { data, error } = await getSupabase()
      .from('books')
      .select('*')
      .order('title', { ascending: true });
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return (data as BookRow[]).map(mapBookRow);
  }
  const store = await readLocalStore();
  return [...store.books].sort((a, b) => a.title.localeCompare(b.title));
}

export async function createBook(
  input: Omit<Book, 'id' | 'createdAt'>
): Promise<Book> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const { data, error } = await getSupabase()
      .from('books')
      .insert({
        title: input.title,
        author: input.author,
        genre: input.genre,
        availability: input.availability,
        publish_year: input.publishYear,
        pages: input.pages,
        isbn: input.isbn,
        cover_url: input.coverUrl,
        notes: input.notes,
        establishment_id: input.establishmentId,
      })
      .select()
      .single();
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return mapBookRow(data as BookRow);
  }
  const store = await readLocalStore();
  const estExists = store.establishments.some((e) => e.id === input.establishmentId);
  if (!estExists) {
    throw new Error('El establecimiento seleccionado no existe.');
  }
  const created: Book = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  store.books.push(created);
  await writeLocalStore(store);
  return created;
}

export async function updateBook(
  id: string,
  input: Partial<Omit<Book, 'id' | 'createdAt'>>
): Promise<Book | null> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const payload: Record<string, unknown> = {};
    if (input.title !== undefined) payload.title = input.title;
    if (input.author !== undefined) payload.author = input.author;
    if (input.genre !== undefined) payload.genre = input.genre;
    if (input.availability !== undefined) payload.availability = input.availability;
    if (input.publishYear !== undefined) payload.publish_year = input.publishYear;
    if (input.pages !== undefined) payload.pages = input.pages;
    if (input.isbn !== undefined) payload.isbn = input.isbn;
    if (input.coverUrl !== undefined) payload.cover_url = input.coverUrl;
    if (input.notes !== undefined) payload.notes = input.notes;
    if (input.establishmentId !== undefined) payload.establishment_id = input.establishmentId;

    const { data, error } = await getSupabase()
      .from('books')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return data ? mapBookRow(data as BookRow) : null;
  }
  const store = await readLocalStore();
  const idx = store.books.findIndex((b) => b.id === id);
  if (idx === -1) return null;
  if (
    input.establishmentId !== undefined &&
    !store.establishments.some((e) => e.id === input.establishmentId)
  ) {
    throw new Error('El establecimiento seleccionado no existe.');
  }
  store.books[idx] = { ...store.books[idx], ...input };
  await writeLocalStore(store);
  return store.books[idx];
}

export async function deleteBook(id: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await ensureSupabaseSeeded();
    const { data, error } = await getSupabase()
      .from('books')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) throw new Error(`Supabase error: ${error.message}`);
    return Array.isArray(data) && data.length > 0;
  }
  const store = await readLocalStore();
  const prevLen = store.books.length;
  store.books = store.books.filter((b) => b.id !== id);
  if (store.books.length === prevLen) return false;
  await writeLocalStore(store);
  return true;
}

export async function getStoredAdminHash(): Promise<string | null> {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await getSupabase()
        .from('app_settings')
        .select('value')
        .eq('key', 'admin_passcode_hash')
        .maybeSingle();
      if (!error && data && typeof data.value === 'string') {
        return data.value;
      }
    } catch {
      // Fallback to local if app_settings table is not yet created
    }
  }
  const store = await readLocalStore();
  return store.adminPasscodeHash;
}

export async function setStoredAdminHashIfEmpty(hash: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    try {
      const existing = await getStoredAdminHash();
      if (existing) return false;
      const { error } = await getSupabase()
        .from('app_settings')
        .insert({ key: 'admin_passcode_hash', value: hash });
      if (!error) return true;
    } catch {
      // Fallback to local
    }
  }
  const store = await readLocalStore();
  if (store.adminPasscodeHash) return false;
  store.adminPasscodeHash = hash;
  await writeLocalStore(store);
  return true;
}
