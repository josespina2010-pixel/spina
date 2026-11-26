import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  claimInitialAdminPasscode,
  getAuthStatus,
  requireAdmin,
  signAdminToken,
  verifyAdminPasscode,
} from './src/server/auth.ts';
import {
  geocodeAsuncionAddress,
  searchOpenLibrary,
} from './src/server/externalBooks.ts';
import { runAssistantChat } from './src/server/gemini.ts';
import {
  createBook,
  createEstablishment,
  deleteBook,
  deleteEstablishment,
  isSupabaseConfigured,
  listBooks,
  listEstablishments,
  updateBook,
  updateEstablishment,
} from './src/server/store.ts';
import type { BookAvailability, EstablishmentType } from './src/types/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_EST_TYPES: EstablishmentType[] = [
  'Biblioteca',
  'Librería',
  'Punto de Intercambio',
];

const VALID_AVAILABILITY: BookAvailability[] = [
  'Disponible',
  'En préstamo',
  'Solo consulta',
  'Para intercambio',
  'Agotado',
];

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanString(value: unknown, maxLen = 240): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    res.json({
      ok: true,
      storage: isSupabaseConfigured() ? 'supabase' : 'local',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // --- Auth & Write Access Control ---
  app.get('/api/auth/status', async (req, res) => {
    try {
      const status = await getAuthStatus(req);
      res.json(status);
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/setup', async (req, res) => {
    try {
      const passcode = cleanString(req.body?.passcode, 128);
      if (passcode.length < 4) {
        res.status(400).json({
          error: 'La clave de administrador debe tener al menos 4 caracteres.',
        });
        return;
      }
      const claimed = await claimInitialAdminPasscode(passcode);
      if (!claimed) {
        res.status(409).json({
          error: 'La clave de administrador ya fue configurada previamente.',
        });
        return;
      }
      const token = signAdminToken();
      res.json({ token, authenticated: true });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const passcode = cleanString(req.body?.passcode, 128);
      if (!passcode) {
        res.status(400).json({ error: 'Ingresa la clave de administrador.' });
        return;
      }
      const ok = await verifyAdminPasscode(passcode);
      if (!ok) {
        res.status(401).json({ error: 'Clave de administrador incorrecta.' });
        return;
      }
      const token = signAdminToken();
      res.json({ token, authenticated: true });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Establishments ---
  app.get('/api/establishments', async (_req, res) => {
    try {
      const items = await listEstablishments();
      res.json({ establishments: items });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/establishments', requireAdmin, async (req, res) => {
    try {
      const name = cleanString(req.body?.name, 140);
      const type = req.body?.type as EstablishmentType;
      const address = cleanString(req.body?.address, 220);
      const neighborhood = cleanString(req.body?.neighborhood, 100) || 'Asunción';
      const contact = cleanString(req.body?.contact, 140);
      const hours = cleanString(req.body?.hours, 120) || 'Lun-Vie 08:00 - 18:00';
      const latitude = Number(req.body?.latitude);
      const longitude = Number(req.body?.longitude);

      if (!name || !address || !contact || !VALID_EST_TYPES.includes(type)) {
        res.status(400).json({
          error: 'Completa nombre, tipo válido, dirección y contacto del establecimiento.',
        });
        return;
      }
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        res.status(400).json({
          error: 'Las coordenadas de latitud y longitud no son válidas.',
        });
        return;
      }

      const created = await createEstablishment({
        name,
        type,
        address,
        neighborhood,
        contact,
        hours,
        latitude: Number(latitude.toFixed(6)),
        longitude: Number(longitude.toFixed(6)),
      });
      res.status(201).json({ establishment: created });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.put('/api/establishments/:id', requireAdmin, async (req, res) => {
    try {
      const id = cleanString(req.params.id, 80);
      const name = cleanString(req.body?.name, 140);
      const type = req.body?.type as EstablishmentType;
      const address = cleanString(req.body?.address, 220);
      const neighborhood = cleanString(req.body?.neighborhood, 100) || 'Asunción';
      const contact = cleanString(req.body?.contact, 140);
      const hours = cleanString(req.body?.hours, 120) || 'Lun-Vie 08:00 - 18:00';
      const latitude = Number(req.body?.latitude);
      const longitude = Number(req.body?.longitude);

      if (!name || !address || !contact || !VALID_EST_TYPES.includes(type)) {
        res.status(400).json({
          error: 'Completa nombre, tipo válido, dirección y contacto del establecimiento.',
        });
        return;
      }
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        res.status(400).json({
          error: 'Las coordenadas de latitud y longitud no son válidas.',
        });
        return;
      }

      const updated = await updateEstablishment(id, {
        name,
        type,
        address,
        neighborhood,
        contact,
        hours,
        latitude: Number(latitude.toFixed(6)),
        longitude: Number(longitude.toFixed(6)),
      });
      if (!updated) {
        res.status(404).json({ error: 'Establecimiento no encontrado.' });
        return;
      }
      res.json({ establishment: updated });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/establishments/:id', requireAdmin, async (req, res) => {
    try {
      const id = cleanString(req.params.id, 80);
      const deleted = await deleteEstablishment(id);
      if (!deleted) {
        res.status(404).json({ error: 'Establecimiento no encontrado.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Books ---
  app.get('/api/books', async (_req, res) => {
    try {
      const items = await listBooks();
      res.json({ books: items });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/books', requireAdmin, async (req, res) => {
    try {
      const title = cleanString(req.body?.title, 200);
      const author = cleanString(req.body?.author, 160);
      const genre = cleanString(req.body?.genre, 80);
      const availability = req.body?.availability as BookAvailability;
      const establishmentId = cleanString(req.body?.establishmentId, 80);
      const rawYear = req.body?.publishYear;
      const publishYear =
        rawYear === null || rawYear === undefined || rawYear === ''
          ? null
          : Number(rawYear);
      const rawPages = req.body?.pages;
      const pages =
        rawPages === null || rawPages === undefined || rawPages === ''
          ? null
          : Number(rawPages);
      const isbn = cleanString(req.body?.isbn, 40) || null;
      const notes = cleanString(req.body?.notes, 320) || null;
      const rawCover = cleanString(req.body?.coverUrl, 400);
      const coverUrl = rawCover && isValidHttpUrl(rawCover) ? rawCover : null;

      if (
        !title ||
        !author ||
        !genre ||
        !establishmentId ||
        !VALID_AVAILABILITY.includes(availability)
      ) {
        res.status(400).json({
          error: 'Completa título, autor, género, disponibilidad y establecimiento.',
        });
        return;
      }

      const created = await createBook({
        title,
        author,
        genre,
        availability,
        establishmentId,
        publishYear:
          publishYear !== null && Number.isFinite(publishYear)
            ? Math.trunc(publishYear)
            : null,
        pages:
          pages !== null && Number.isFinite(pages) && pages > 0
            ? Math.trunc(pages)
            : null,
        isbn,
        coverUrl,
        notes,
      });
      res.status(201).json({ book: created });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.put('/api/books/:id', requireAdmin, async (req, res) => {
    try {
      const id = cleanString(req.params.id, 80);
      const title = cleanString(req.body?.title, 200);
      const author = cleanString(req.body?.author, 160);
      const genre = cleanString(req.body?.genre, 80);
      const availability = req.body?.availability as BookAvailability;
      const establishmentId = cleanString(req.body?.establishmentId, 80);
      const rawYear = req.body?.publishYear;
      const publishYear =
        rawYear === null || rawYear === undefined || rawYear === ''
          ? null
          : Number(rawYear);
      const rawPages = req.body?.pages;
      const pages =
        rawPages === null || rawPages === undefined || rawPages === ''
          ? null
          : Number(rawPages);
      const isbn = cleanString(req.body?.isbn, 40) || null;
      const notes = cleanString(req.body?.notes, 320) || null;
      const rawCover = cleanString(req.body?.coverUrl, 400);
      const coverUrl = rawCover && isValidHttpUrl(rawCover) ? rawCover : null;

      if (
        !title ||
        !author ||
        !genre ||
        !establishmentId ||
        !VALID_AVAILABILITY.includes(availability)
      ) {
        res.status(400).json({
          error: 'Completa título, autor, género, disponibilidad y establecimiento.',
        });
        return;
      }

      const updated = await updateBook(id, {
        title,
        author,
        genre,
        availability,
        establishmentId,
        publishYear:
          publishYear !== null && Number.isFinite(publishYear)
            ? Math.trunc(publishYear)
            : null,
        pages:
          pages !== null && Number.isFinite(pages) && pages > 0
            ? Math.trunc(pages)
            : null,
        isbn,
        coverUrl,
        notes,
      });
      if (!updated) {
        res.status(404).json({ error: 'Libro no encontrado.' });
        return;
      }
      res.json({ book: updated });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/books/:id', requireAdmin, async (req, res) => {
    try {
      const id = cleanString(req.params.id, 80);
      const deleted = await deleteBook(id);
      if (!deleted) {
        res.status(404).json({ error: 'Libro no encontrado.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Open Library External Bibliographic Search ---
  app.get('/api/external-books', async (req, res) => {
    try {
      const q = cleanString(req.query.q, 160);
      const byRaw = cleanString(req.query.by, 20);
      const searchBy =
        byRaw === 'title' || byRaw === 'author' ? byRaw : 'all';
      if (!q) {
        res.status(400).json({ error: 'Ingresa un título o autor para buscar.' });
        return;
      }
      const data = await searchOpenLibrary(q, searchBy, 12);
      res.json(data);
    } catch (err: unknown) {
      res.status(502).json({
        error:
          (err as Error).message ||
          'No se pudo conectar con la API de Open Library.',
      });
    }
  });

  // --- OpenStreetMap Nominatim Geocoding (Asunción) ---
  app.get('/api/geocode', async (req, res) => {
    try {
      const q = cleanString(req.query.q, 180);
      if (!q) {
        res.status(400).json({ error: 'Ingresa una dirección en Asunción.' });
        return;
      }
      const results = await geocodeAsuncionAddress(q);
      res.json({ results });
    } catch (err: unknown) {
      res.status(502).json({
        error:
          (err as Error).message ||
          'No se pudo consultar el geocodificador de OpenStreetMap.',
      });
    }
  });

  // --- Gemini Intelligent Assistant ---
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const message = cleanString(req.body?.message, 1200);
      if (!message) {
        res.status(400).json({ error: 'Escribe una pregunta para el asistente.' });
        return;
      }
      const rawHistory = Array.isArray(req.body?.history)
        ? req.body.history
        : [];
      const history = rawHistory
        .filter(
          (item: unknown): item is { role: 'user' | 'assistant'; content: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: string }).role === 'user' ||
              (item as { role?: string }).role === 'assistant') &&
            typeof (item as { content?: unknown }).content === 'string'
        )
        .map((item: { role: 'user' | 'assistant'; content: string }) => ({
          role: item.role,
          content: item.content.slice(0, 2000),
        }));

      const result = await runAssistantChat(history, message);
      res.json(result);
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Error al consultar el asistente.';
      const status =
        msg.includes('GEMINI_API_KEY') || msg.includes('503')
          ? 503
          : msg.includes('429')
          ? 429
          : 500;
      res.status(status).json({ error: msg });
    }
  });

  // --- Vite dev middleware or static dist ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BiblioAsunción server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
