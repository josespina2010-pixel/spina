import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  MapPin,
  Plus,
  Repeat,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  Book,
  BookAvailability,
  Establishment,
} from '../types/catalog.ts';
import { buildGoogleMapsPlaceUrl } from '../utils/geo.ts';
import { BookCover } from './BookCover.tsx';

interface CatalogSectionProps {
  books: Book[];
  establishments: Establishment[];
  isAdmin: boolean;
  onRequireAdmin: () => void;
  onAddBook: () => void;
  onEditBook: (book: Book) => void;
  onDeleteBook: (bookId: string) => Promise<void>;
  onAddEstablishment: () => void;
  onEditEstablishment: (est: Establishment) => void;
  onDeleteEstablishment: (estId: string) => Promise<void>;
  onFocusOnMap: (estId: string) => void;
}

const AVAILABILITY_OPTIONS: BookAvailability[] = [
  'Disponible',
  'Para intercambio',
  'En préstamo',
  'Solo consulta',
  'Agotado',
];

function AvailabilityLabel({ status }: { status: BookAvailability }) {
  if (status === 'Disponible') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Disponible</span>
      </span>
    );
  }
  if (status === 'Para intercambio') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A]">
        <Repeat className="w-3.5 h-3.5 shrink-0" />
        <span>Para intercambio</span>
      </span>
    );
  }
  if (status === 'En préstamo') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A3412]">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>En préstamo</span>
      </span>
    );
  }
  if (status === 'Solo consulta') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700">
        <Eye className="w-3.5 h-3.5 shrink-0" />
        <span>Solo consulta</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
      <XCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Agotado</span>
    </span>
  );
}

export function CatalogSection({
  books,
  establishments,
  isAdmin,
  onRequireAdmin,
  onAddBook,
  onEditBook,
  onDeleteBook,
  onAddEstablishment,
  onEditEstablishment,
  onDeleteEstablishment,
  onFocusOnMap,
}: CatalogSectionProps) {
  const [viewTab, setViewTab] = useState<'books' | 'establishments'>('books');
  const [query, setQuery] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('');
  const [establishmentFilter, setEstablishmentFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const estMap = useMemo(
    () => new Map(establishments.map((e) => [e.id, e])),
    [establishments]
  );

  const uniqueAuthors = useMemo(
    () => Array.from(new Set(books.map((b) => b.author))).sort((a, b) => a.localeCompare(b)),
    [books]
  );

  const uniqueGenres = useMemo(
    () => Array.from(new Set(books.map((b) => b.genre))).sort((a, b) => a.localeCompare(b)),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((book) => {
      const est = estMap.get(book.establishmentId);
      if (q) {
        const hay = `${book.title} ${book.author} ${book.genre} ${est?.name ?? ''} ${book.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (authorFilter && book.author !== authorFilter) return false;
      if (genreFilter && book.genre !== genreFilter) return false;
      if (availabilityFilter && book.availability !== availabilityFilter) return false;
      if (establishmentFilter && book.establishmentId !== establishmentFilter) return false;
      return true;
    });
  }, [books, estMap, query, authorFilter, genreFilter, availabilityFilter, establishmentFilter]);

  const filteredEstablishments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return establishments;
    return establishments.filter((est) =>
      `${est.name} ${est.type} ${est.address} ${est.neighborhood} ${est.contact}`
        .toLowerCase()
        .includes(q)
    );
  }, [establishments, query]);

  const resetFilters = () => {
    setQuery('');
    setAuthorFilter('');
    setGenreFilter('');
    setAvailabilityFilter('');
    setEstablishmentFilter('');
  };

  const handleConfirmDeleteBook = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteBook(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmDeleteEst = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteEstablishment(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500 font-medium">
            Catálogo Bibliográfico de Asunción
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917] mt-1">
            Títulos, Autores y Puntos de Lectura
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Consulta existencias por autor, género y disponibilidad o administra establecimientos y ejemplares registrados en la red.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-lg border border-stone-200">
            <button
              type="button"
              onClick={() => setViewTab('books')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewTab === 'books'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              Libros ({books.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('establishments')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewTab === 'establishments'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              Establecimientos ({establishments.length})
            </button>
          </div>

          {viewTab === 'books' ? (
            <button
              type="button"
              onClick={() => (isAdmin ? onAddBook() : onRequireAdmin())}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{isAdmin ? 'Agregar libro' : 'Desbloquear para agregar'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (isAdmin ? onAddEstablishment() : onRequireAdmin())}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{isAdmin ? 'Agregar punto' : 'Desbloquear para agregar'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                viewTab === 'books'
                  ? 'Buscar por título, autor, género o establecimiento...'
                  : 'Buscar librería, biblioteca, barrio o dirección...'
              }
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
            />
          </div>

          {viewTab === 'books' && (
            <>
              <select
                value={authorFilter}
                onChange={(e) => setAuthorFilter(e.target.value)}
                aria-label="Filtrar por autor"
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
              >
                <option value="">Todos los autores</option>
                {uniqueAuthors.map((author) => (
                  <option key={author} value={author}>
                    {author}
                  </option>
                ))}
              </select>

              <select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                aria-label="Filtrar por género"
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
              >
                <option value="">Todos los géneros</option>
                {uniqueGenres.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>

              <select
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value)}
                aria-label="Filtrar por disponibilidad"
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
              >
                <option value="">Cualquier disponibilidad</option>
                {AVAILABILITY_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {viewTab === 'books' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-stone-500">Establecimiento:</label>
              <select
                value={establishmentFilter}
                onChange={(e) => setEstablishmentFilter(e.target.value)}
                aria-label="Filtrar por establecimiento"
                className="px-2.5 py-1 text-xs bg-[#FAF8F4] border border-stone-200 rounded-md focus:outline-none focus:border-[#1B4332]"
              >
                <option value="">Todos los puntos de Asunción</option>
                {establishments.map((est) => (
                  <option key={est.id} value={est.id}>
                    {est.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-4 text-xs text-stone-500">
              <span className="tabular-nums">
                Mostrando {filteredBooks.length} de {books.length} libros
              </span>
              {(query || authorFilter || genreFilter || availabilityFilter || establishmentFilter) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[#9A3412] hover:underline font-medium whitespace-nowrap shrink-0"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Books Table / Cards */}
      {viewTab === 'books' ? (
        filteredBooks.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-3">
            <p className="font-serif text-lg font-medium text-[#1C1917]">
              No se encontraron libros con esos filtros
            </p>
            <p className="text-sm text-stone-600">
              Ajusta tu búsqueda o agrega un nuevo ejemplar desde el catálogo o desde Open Library.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-300 text-[#1C1917] hover:bg-stone-100 transition-colors"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#FAF8F4] text-xs text-stone-500 font-medium">
                    <th className="py-3 px-4">Título y Autor</th>
                    <th className="py-3 px-4">Género</th>
                    <th className="py-3 px-4">Establecimiento en Asunción</th>
                    <th className="py-3 px-4">Disponibilidad</th>
                    <th className="py-3 px-4 text-right">Año</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {filteredBooks.map((book) => {
                    const est = estMap.get(book.establishmentId);
                    const isConfirming = confirmDeleteId === book.id;
                    return (
                      <tr
                        key={book.id}
                        className="hover:bg-[#FAF8F4]/70 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <BookCover
                              title={book.title}
                              author={book.author}
                              coverUrl={book.coverUrl}
                              className="w-10 h-14"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-[#1C1917] leading-snug">
                                {book.title}
                              </p>
                              <p className="text-xs text-stone-600 mt-0.5">
                                {book.author}
                                {book.pages ? ` · ${book.pages} págs.` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-stone-700">
                          {book.genre}
                        </td>
                        <td className="py-3.5 px-4">
                          {est ? (
                            <div className="space-y-0.5">
                              <button
                                type="button"
                                onClick={() => onFocusOnMap(est.id)}
                                className="text-xs font-medium text-[#1B4332] hover:underline text-left inline-flex items-center gap-1"
                              >
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span>{est.name}</span>
                              </button>
                              <p className="text-xs text-stone-500">
                                {est.type} · {est.neighborhood}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-stone-400">Sin asignar</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <AvailabilityLabel status={book.availability} />
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-stone-600 tabular-nums">
                          {book.publishYear ?? '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingId === book.id}
                                onClick={() => handleConfirmDeleteBook(book.id)}
                                className="px-2.5 py-1 text-xs font-medium rounded bg-red-700 text-white hover:bg-red-800"
                              >
                                {deletingId === book.id ? 'Borrando...' : 'Confirmar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 text-xs font-medium rounded border border-stone-200 text-stone-600 hover:bg-stone-100"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {est && (
                                <a
                                  href={buildGoogleMapsPlaceUrl(est.latitude, est.longitude)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 text-xs font-medium rounded border border-stone-200 text-stone-700 hover:bg-stone-100 transition-colors"
                                  title="Abrir ubicación en Google Maps"
                                >
                                  Google Maps
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  isAdmin ? onEditBook(book) : onRequireAdmin()
                                }
                                className="p-1.5 rounded border border-stone-200 text-stone-600 hover:text-[#1C1917] hover:bg-stone-100 transition-colors"
                                aria-label={`Editar ${book.title}`}
                                title={isAdmin ? 'Editar libro' : 'Requiere acceso admin'}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  isAdmin
                                    ? setConfirmDeleteId(book.id)
                                    : onRequireAdmin()
                                }
                                className="p-1.5 rounded border border-stone-200 text-stone-600 hover:text-red-700 hover:bg-red-50 transition-colors"
                                aria-label={`Eliminar ${book.title}`}
                                title={isAdmin ? 'Eliminar libro' : 'Requiere acceso admin'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-stone-200">
              {filteredBooks.map((book) => {
                const est = estMap.get(book.establishmentId);
                const isConfirming = confirmDeleteId === book.id;
                return (
                  <div key={book.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <BookCover
                        title={book.title}
                        author={book.author}
                        coverUrl={book.coverUrl}
                        className="w-12 h-16"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium text-sm text-[#1C1917]">
                          {book.title}
                        </h3>
                        <p className="text-xs text-stone-600 mt-0.5">
                          {book.author} · {book.genre}
                          {book.publishYear ? ` · ${book.publishYear}` : ''}
                        </p>
                        <div className="mt-1.5">
                          <AvailabilityLabel status={book.availability} />
                        </div>
                      </div>
                    </div>
                    {est && (
                      <div className="text-xs text-stone-600 flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onFocusOnMap(est.id)}
                          className="text-[#1B4332] font-medium hover:underline inline-flex items-center gap-1 truncate"
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{est.name}</span>
                        </button>
                        <a
                          href={buildGoogleMapsPlaceUrl(est.latitude, est.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-stone-700 underline shrink-0"
                        >
                          Google Maps
                        </a>
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingId === book.id}
                            onClick={() => handleConfirmDeleteBook(book.id)}
                            className="px-3 py-1.5 text-xs font-medium rounded bg-red-700 text-white"
                          >
                            Confirmar baja
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 text-xs font-medium rounded border border-stone-200"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              isAdmin ? onEditBook(book) : onRequireAdmin()
                            }
                            className="px-3 py-1.5 text-xs font-medium rounded border border-stone-200 text-stone-700"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isAdmin
                                ? setConfirmDeleteId(book.id)
                                : onRequireAdmin()
                            }
                            className="px-3 py-1.5 text-xs font-medium rounded border border-stone-200 text-red-700"
                          >
                            Eliminar
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : (
        /* Establishments Directory */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEstablishments.map((est) => {
            const count = books.filter((b) => b.establishmentId === est.id).length;
            const isConfirming = confirmDeleteId === est.id;
            return (
              <div
                key={est.id}
                className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <p className="text-xs text-stone-500">
                    {est.type} · {est.neighborhood} · {count} libros
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-[#1C1917] leading-snug">
                    {est.name}
                  </h3>
                  <p className="text-sm text-stone-600">{est.address}</p>
                  <p className="text-xs text-stone-500">{est.hours}</p>
                  <p className="text-xs text-stone-700">{est.contact}</p>
                  <p className="font-mono text-xs text-stone-500 tabular-nums">
                    Lat {est.latitude.toFixed(4)} · Lng {est.longitude.toFixed(4)}
                  </p>
                </div>

                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onFocusOnMap(est.id)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F2EDE4] text-[#1C1917] hover:bg-[#E7DFD1] transition-colors whitespace-nowrap shrink-0"
                    >
                      Ver en OSM
                    </button>
                    <a
                      href={buildGoogleMapsPlaceUrl(est.latitude, est.longitude)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Google Maps
                    </a>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === est.id}
                        onClick={() => handleConfirmDeleteEst(est.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-red-700 text-white"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 text-xs rounded border border-stone-200"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          isAdmin
                            ? onEditEstablishment(est)
                            : onRequireAdmin()
                        }
                        className="p-1.5 rounded border border-stone-200 text-stone-600 hover:text-[#1C1917]"
                        aria-label={`Editar ${est.name}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isAdmin
                            ? setConfirmDeleteId(est.id)
                            : onRequireAdmin()
                        }
                        className="p-1.5 rounded border border-stone-200 text-stone-600 hover:text-red-700"
                        aria-label={`Eliminar ${est.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
