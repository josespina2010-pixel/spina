import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  ExternalLink,
  Loader2,
  Search,
} from 'lucide-react';
import type { ExternalBookResult } from '../types/catalog.ts';
import { BookCover } from './BookCover.tsx';

interface ExternalSearchSectionProps {
  onSaveToCatalog: (book: ExternalBookResult) => void;
}

const SUGGESTIONS = [
  { label: 'Julio Verne', by: 'author' as const },
  { label: 'Augusto Roa Bastos', by: 'author' as const },
  { label: 'Ciencia Ficción', by: 'all' as const },
  { label: 'Fundación', by: 'title' as const },
];

export function ExternalSearchSection({
  onSaveToCatalog,
}: ExternalSearchSectionProps) {
  const [query, setQuery] = useState('');
  const [searchBy, setSearchBy] = useState<'all' | 'title' | 'author'>('all');
  const [results, setResults] = useState<ExternalBookResult[]>([]);
  const [totalFound, setTotalFound] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const runSearch = async (
    q: string,
    by: 'all' | 'title' | 'author'
  ) => {
    const trimmed = q.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const params = new URLSearchParams({ q: trimmed, by });
      const res = await fetch(`/api/external-books?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al consultar Open Library.');
      }
      setResults(Array.isArray(data.results) ? data.results : []);
      setTotalFound(typeof data.totalFound === 'number' ? data.totalFound : 0);
    } catch (err: unknown) {
      setError(
        (err as Error).message ||
          'No se pudo obtener respuesta de Open Library.'
      );
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(query, searchBy);
  };

  return (
    <section className="space-y-6">
      <div className="border-b border-stone-200 pb-5">
        <p className="text-xs uppercase tracking-widest text-stone-500 font-medium">
          API Externa · Open Library
        </p>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917] mt-1">
          Buscador Bibliográfico Externo
        </h2>
        <p className="text-sm text-stone-600 mt-1 max-w-2xl">
          Consulta en tiempo real el acervo mundial de Open Library por título o autor, revisa su portada y año de publicación, y guarda cualquier resultado en el catálogo local de Asunción.
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-stone-200 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej. Julio Verne, Veinte mil leguas, Augusto Roa Bastos..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={searchBy}
              onChange={(e) =>
                setSearchBy(e.target.value as 'all' | 'title' | 'author')
              }
              aria-label="Tipo de búsqueda en Open Library"
              className="px-3 py-2.5 text-sm bg-[#FAF8F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#1B4332]"
            >
              <option value="all">Título o Autor</option>
              <option value="title">Solo Título</option>
              <option value="author">Solo Autor</option>
            </select>

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{loading ? 'Buscando...' : 'Buscar en Open Library'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-stone-500">Consultas rápidas:</span>
          {SUGGESTIONS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setQuery(item.label);
                setSearchBy(item.by);
                runSearch(item.label, item.by);
              }}
              className="px-2.5 py-1 rounded-md bg-[#F2EDE4] text-[#1C1917] hover:bg-[#E7DFD1] transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </button>
          ))}
        </div>
      </form>

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-red-900">
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
            <div>
              <p className="font-medium">No se pudo completar la búsqueda</p>
              <p className="text-xs text-red-800 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => runSearch(query, searchBy)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-red-700 text-white hover:bg-red-800 self-start sm:self-center whitespace-nowrap shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-stone-200 rounded-xl p-4 flex gap-4 animate-pulse"
            >
              <div className="w-16 h-24 rounded bg-stone-200 shrink-0" />
              <div className="flex-1 space-y-2.5 py-1">
                <div className="h-4 bg-stone-200 rounded w-4/5" />
                <div className="h-3 bg-stone-200 rounded w-1/2" />
                <div className="h-3 bg-stone-100 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {!loading && hasSearched && !error && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span className="tabular-nums">
              {totalFound !== null
                ? `${totalFound.toLocaleString('es-PY')} coincidencias en Open Library · Mostrando ${results.length}`
                : `${results.length} resultados`}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
              <p className="font-serif text-lg font-medium text-[#1C1917]">
                Sin resultados en Open Library
              </p>
              <p className="text-sm text-stone-600 mt-1">
                Prueba con otro título, apellido de autor o cambia el filtro a &ldquo;Título o Autor&rdquo;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {results.map((book) => (
                <article
                  key={book.key}
                  className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <BookCover
                      title={book.title}
                      author={book.author}
                      coverUrl={book.coverUrl}
                      className="w-16 h-24"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-serif text-base font-semibold text-[#1C1917] leading-snug line-clamp-2">
                        {book.title}
                      </h3>
                      <p className="text-xs text-stone-700 font-medium truncate">
                        {book.author}
                      </p>
                      <p className="text-xs text-stone-500 tabular-nums">
                        {book.firstPublishYear
                          ? `Año ${book.firstPublishYear}`
                          : 'Año no registrado'}
                        {book.pages ? ` · ${book.pages} págs.` : ''}
                      </p>
                      {book.subjects.length > 0 && (
                        <p className="text-[11px] text-stone-500 line-clamp-1 pt-0.5">
                          {book.subjects.slice(0, 2).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                    <a
                      href={book.openLibraryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-stone-600 hover:text-[#1C1917] hover:underline"
                    >
                      <span>Ficha</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    <button
                      type="button"
                      onClick={() => onSaveToCatalog(book)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] transition-colors whitespace-nowrap shrink-0"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Guardar en catálogo</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
