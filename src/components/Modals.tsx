import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, MapPin, Search, ShieldCheck, X } from 'lucide-react';
import type {
  AuthStatus,
  Book,
  BookAvailability,
  Establishment,
  EstablishmentType,
  ExternalBookResult,
} from '../types/catalog.ts';

interface AdminAuthModalProps {
  open: boolean;
  authStatus: AuthStatus;
  onClose: () => void;
  onAuthenticated: (token: string) => void;
}

export function AdminAuthModal({
  open,
  authStatus,
  onClose,
  onAuthenticated,
}: AdminAuthModalProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isSetup = authStatus.requiresFirstRunSetup;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetup && passcode !== confirmPasscode) {
      setError('Las claves ingresadas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo validar la clave.');
      }
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(data.token);
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#1B4332]" />
            <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
              {isSetup
                ? 'Configurar Clave de Administrador'
                : 'Acceso de Administrador'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-stone-400 hover:text-stone-700"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">
          {isSetup
            ? 'Para proteger las operaciones de escritura (altas, bajas y modificaciones), define una clave de administrador inicial. Luego podrás configurarla también mediante ADMIN_PASSCODE en tus variables de entorno.'
            : 'Ingresa la clave de administrador para habilitar altas, bajas y modificaciones en el catálogo y en los puntos del mapa.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-stone-700 block">
              {isSetup ? 'Nueva clave (mín. 4 caracteres)' : 'Clave de administrador'}
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
            />
          </div>

          {isSetup && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Confirmar clave
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
              />
            </div>
          )}

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSetup ? 'Guardar y desbloquear' : 'Ingresar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BookModalProps {
  open: boolean;
  editingBook: Book | null;
  prefillExternal: ExternalBookResult | null;
  establishments: Establishment[];
  onClose: () => void;
  onSubmit: (payload: Omit<Book, 'id' | 'createdAt'>) => Promise<void>;
}

const AVAILABILITY_LIST: BookAvailability[] = [
  'Disponible',
  'Para intercambio',
  'En préstamo',
  'Solo consulta',
  'Agotado',
];

export function BookModal({
  open,
  editingBook,
  prefillExternal,
  establishments,
  onClose,
  onSubmit,
}: BookModalProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Ciencia Ficción');
  const [availability, setAvailability] = useState<BookAvailability>('Disponible');
  const [establishmentId, setEstablishmentId] = useState('');
  const [publishYear, setPublishYear] = useState('');
  const [pages, setPages] = useState('');
  const [isbn, setIsbn] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingBook) {
      setTitle(editingBook.title);
      setAuthor(editingBook.author);
      setGenre(editingBook.genre);
      setAvailability(editingBook.availability);
      setEstablishmentId(editingBook.establishmentId);
      setPublishYear(editingBook.publishYear ? String(editingBook.publishYear) : '');
      setPages(editingBook.pages ? String(editingBook.pages) : '');
      setIsbn(editingBook.isbn || '');
      setCoverUrl(editingBook.coverUrl || '');
      setNotes(editingBook.notes || '');
    } else if (prefillExternal) {
      setTitle(prefillExternal.title);
      setAuthor(prefillExternal.author);
      const inferredGenre =
        prefillExternal.subjects[0] || 'Ficción Contemporánea';
      setGenre(inferredGenre);
      setAvailability('Disponible');
      setEstablishmentId(establishments[0]?.id || '');
      setPublishYear(
        prefillExternal.firstPublishYear
          ? String(prefillExternal.firstPublishYear)
          : ''
      );
      setPages(prefillExternal.pages ? String(prefillExternal.pages) : '');
      setIsbn(prefillExternal.isbn || '');
      setCoverUrl(prefillExternal.coverUrl || '');
      setNotes('Importado desde Open Library');
    } else {
      setTitle('');
      setAuthor('');
      setGenre('Ciencia Ficción');
      setAvailability('Disponible');
      setEstablishmentId(establishments[0]?.id || '');
      setPublishYear('');
      setPages('');
      setIsbn('');
      setCoverUrl('');
      setNotes('');
    }
  }, [open, editingBook, prefillExternal, establishments]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        author: author.trim(),
        genre: genre.trim(),
        availability,
        establishmentId,
        publishYear: publishYear ? Number(publishYear) : null,
        pages: pages ? Number(pages) : null,
        isbn: isbn.trim() || null,
        coverUrl: coverUrl.trim() || null,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-lg p-6 space-y-4 shadow-xl my-8">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-serif text-xl font-semibold text-[#1C1917]">
            {editingBook
              ? 'Editar libro del catálogo'
              : prefillExternal
              ? 'Guardar resultado de Open Library'
              : 'Registrar nuevo libro'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-stone-400 hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Título *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Autor *
              </label>
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Género *
              </label>
              <input
                type="text"
                required
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Ej. Ciencia Ficción"
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Establecimiento en Asunción *
              </label>
              <select
                required
                value={establishmentId}
                onChange={(e) => setEstablishmentId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              >
                {establishments.map((est) => (
                  <option key={est.id} value={est.id}>
                    {est.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Disponibilidad *
              </label>
              <select
                value={availability}
                onChange={(e) =>
                  setAvailability(e.target.value as BookAvailability)
                }
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              >
                {AVAILABILITY_LIST.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Año publicación
              </label>
              <input
                type="number"
                value={publishYear}
                onChange={(e) => setPublishYear(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Páginas
              </label>
              <input
                type="number"
                min={1}
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Notas o referencia de edición
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingBook ? 'Guardar cambios' : 'Registrar libro'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EstablishmentModalProps {
  open: boolean;
  editingEstablishment: Establishment | null;
  pickedCoords: { lat: number; lng: number } | null;
  onClose: () => void;
  onStartPickOnMap: () => void;
  onSubmit: (payload: Omit<Establishment, 'id' | 'createdAt'>) => Promise<void>;
}

const EST_TYPES: EstablishmentType[] = [
  'Biblioteca',
  'Librería',
  'Punto de Intercambio',
];

export function EstablishmentModal({
  open,
  editingEstablishment,
  pickedCoords,
  onClose,
  onStartPickOnMap,
  onSubmit,
}: EstablishmentModalProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<EstablishmentType>('Librería');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('Centro');
  const [contact, setContact] = useState('');
  const [hours, setHours] = useState('Lun-Vie 08:00 - 18:00');
  const [latitude, setLatitude] = useState('-25.2845');
  const [longitude, setLongitude] = useState('-57.6285');
  const [geocoding, setGeocoding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingEstablishment) {
      setName(editingEstablishment.name);
      setType(editingEstablishment.type);
      setAddress(editingEstablishment.address);
      setNeighborhood(editingEstablishment.neighborhood);
      setContact(editingEstablishment.contact);
      setHours(editingEstablishment.hours);
      setLatitude(String(editingEstablishment.latitude));
      setLongitude(String(editingEstablishment.longitude));
    } else {
      setName('');
      setType('Librería');
      setAddress('');
      setNeighborhood('Centro');
      setContact('');
      setHours('Lun-Vie 08:00 - 18:00');
      setLatitude('-25.2845');
      setLongitude('-57.6285');
    }
  }, [open, editingEstablishment]);

  useEffect(() => {
    if (pickedCoords) {
      setLatitude(String(pickedCoords.lat));
      setLongitude(String(pickedCoords.lng));
    }
  }, [pickedCoords]);

  if (!open) return null;

  const handleGeocode = async () => {
    if (!address.trim()) return;
    setGeocoding(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(address.trim())}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error de geocodificación');
      if (Array.isArray(data.results) && data.results.length > 0) {
        setLatitude(String(Number(data.results[0].latitude).toFixed(6)));
        setLongitude(String(Number(data.results[0].longitude).toFixed(6)));
      } else {
        setError(
          'No se encontraron coordenadas exactas para esa dirección en Asunción. Puedes elegirlas directo en el mapa OSM.'
        );
      }
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setGeocoding(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        type,
        address: address.trim(),
        neighborhood: neighborhood.trim() || 'Asunción',
        contact: contact.trim(),
        hours: hours.trim() || 'Lun-Vie 08:00 - 18:00',
        latitude: Number(latitude),
        longitude: Number(longitude),
      });
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-lg p-6 space-y-4 shadow-xl my-8">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-serif text-xl font-semibold text-[#1C1917]">
            {editingEstablishment
              ? 'Editar establecimiento'
              : 'Registrar punto en Asunción'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-stone-400 hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Nombre *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Librería Cultural Villa Morra"
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Tipo *
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as EstablishmentType)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              >
                {EST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Barrio en Asunción
              </label>
              <input
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Dirección *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ej. Palma 450 c/ Alberdi"
                  className="flex-1 px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
                />
                <button
                  type="button"
                  disabled={geocoding || !address.trim()}
                  onClick={handleGeocode}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 bg-[#F2EDE4] text-[#1C1917] hover:bg-[#E7DFD1] disabled:opacity-50 whitespace-nowrap shrink-0"
                  title="Buscar coordenadas en OpenStreetMap Nominatim"
                >
                  {geocoding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>Ubicar</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Contacto *
              </label>
              <input
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Teléfono, web o @usuario"
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Horario
              </label>
              <input
                type="text"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Latitud *
              </label>
              <input
                type="number"
                step="any"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3 py-2 font-mono text-xs bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700 block">
                Longitud *
              </label>
              <input
                type="number"
                step="any"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3 py-2 font-mono text-xs bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={onStartPickOnMap}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332] hover:underline"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Seleccionar punto exacto haciendo clic en el mapa OpenStreetMap</span>
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {editingEstablishment ? 'Guardar cambios' : 'Guardar punto'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
