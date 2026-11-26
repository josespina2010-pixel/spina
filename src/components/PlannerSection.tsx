import { useMemo, useState } from 'react';
import {
  Calculator,
  Compass,
  ExternalLink,
  LocateFixed,
  Route,
} from 'lucide-react';
import type { Book, Establishment } from '../types/catalog.ts';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsMultiStopUrl,
  haversineDistanceKm,
} from '../utils/geo.ts';

interface PlannerSectionProps {
  books: Book[];
  establishments: Establishment[];
  onFocusOnMap: (estId: string) => void;
}

export function PlannerSection({
  books,
  establishments,
  onFocusOnMap,
}: PlannerSectionProps) {
  const [originMode, setOriginMode] = useState<'est' | 'gps'>('est');
  const [originEstId, setOriginEstId] = useState<string>(
    establishments[0]?.id || ''
  );
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [genreFilter, setGenreFilter] = useState<string>('');
  const [pagesPerDay, setPagesPerDay] = useState<number>(25);
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>(() =>
    books.slice(0, 2).map((b) => b.id)
  );

  const uniqueGenres = useMemo(
    () => Array.from(new Set(books.map((b) => b.genre))).sort(),
    [books]
  );

  const activeOrigin = useMemo(() => {
    if (originMode === 'gps' && gpsCoords) {
      return {
        label: 'Tu ubicación GPS actual',
        lat: gpsCoords.lat,
        lng: gpsCoords.lng,
      };
    }
    const est =
      establishments.find((e) => e.id === originEstId) || establishments[0];
    if (!est) {
      return {
        label: 'Centro de Asunción',
        lat: -25.2842,
        lng: -57.6288,
      };
    }
    return {
      label: est.name,
      lat: est.latitude,
      lng: est.longitude,
    };
  }, [originMode, gpsCoords, establishments, originEstId]);

  const handleRequestGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Tu navegador no admite geolocalización.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setOriginMode('gps');
      },
      () => {
        setGpsError(
          'No se pudo obtener tu ubicación. Verifica los permisos del navegador.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Dynamic proximity calculations
  const proximityList = useMemo(() => {
    return establishments
      .map((est) => {
        const estBooks = books.filter((b) => b.establishmentId === est.id);
        const matchingBooks = genreFilter
          ? estBooks.filter((b) => b.genre === genreFilter)
          : estBooks;
        const distKm = haversineDistanceKm(
          activeOrigin.lat,
          activeOrigin.lng,
          est.latitude,
          est.longitude
        );
        const walkMinutes = Math.round((distKm / 4.8) * 60);
        const driveMinutes = Math.max(2, Math.round((distKm / 22) * 60));
        return {
          est,
          distKm,
          walkMinutes,
          driveMinutes,
          totalBooks: estBooks.length,
          matchingBooks,
        };
      })
      .filter((item) => !genreFilter || item.matchingBooks.length > 0)
      .sort((a, b) => a.distKm - b.distKm);
  }, [establishments, books, activeOrigin, genreFilter]);

  const optimalRouteUrl = useMemo(() => {
    const stops = proximityList.slice(0, 5).map((item) => item.est);
    return buildGoogleMapsMultiStopUrl(stops, {
      lat: activeOrigin.lat,
      lng: activeOrigin.lng,
    });
  }, [proximityList, activeOrigin]);

  // Dynamic reading plan calculations
  const readingSummary = useMemo(() => {
    const chosen = books.filter((b) => selectedBookIds.includes(b.id));
    const totalPages = chosen.reduce((acc, b) => acc + (b.pages || 250), 0);
    const safePace = Math.max(5, pagesPerDay);
    const totalDays = Math.ceil(totalPages / safePace);
    const finishDate = new Date();
    finishDate.setDate(finishDate.getDate() + totalDays);

    const availableCount = books.filter(
      (b) => b.availability === 'Disponible' || b.availability === 'Para intercambio'
    ).length;

    return {
      chosen,
      totalPages,
      totalDays,
      finishDateLabel: finishDate.toLocaleDateString('es-PY', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      availableRate:
        books.length > 0 ? Math.round((availableCount / books.length) * 100) : 0,
    };
  }, [books, selectedBookIds, pagesPerDay]);

  const toggleBookSelection = (id: string) => {
    setSelectedBookIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <section className="space-y-6">
      <div className="border-b border-stone-200 pb-5">
        <p className="text-xs uppercase tracking-widest text-stone-500 font-medium">
          Módulo de Información y Cálculo Dinámico
        </p>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917] mt-1">
          Calculadora de Distancias, Rutas en Asunción y Plan de Lectura
        </h2>
        <p className="text-sm text-stone-600 mt-1 max-w-2xl">
          Calcula en tiempo real distancias geográficas entre los puntos guardados, tiempos estimados de traslado en Asunción y tu calendario de lectura según los libros seleccionados.
        </p>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Puntos en Asunción</p>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] mt-1 tabular-nums">
            {establishments.length}
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Libros catalogados</p>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] mt-1 tabular-nums">
            {books.length}
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Disponibilidad directa</p>
          <p className="font-mono text-2xl font-semibold text-[#1B4332] mt-1 tabular-nums">
            {readingSummary.availableRate}%
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Géneros registrados</p>
          <p className="font-mono text-2xl font-semibold text-[#9A3412] mt-1 tabular-nums">
            {uniqueGenres.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Geospatial Distance & Google Maps Route Calculator */}
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-[#1B4332]" />
              <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                Cálculo Geográfico de Cercanía
              </h3>
            </div>

            <a
              href={optimalRouteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Route className="w-3.5 h-3.5" />
              <span>Abrir ruta sugerida en Google Maps</span>
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAF8F4] border border-stone-200 rounded-lg p-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-600 block">
                Punto de partida
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={originEstId}
                  onChange={(e) => {
                    setOriginEstId(e.target.value);
                    setOriginMode('est');
                  }}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1B4332]"
                >
                  {establishments.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleRequestGps}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-stone-300 bg-white hover:bg-stone-100 whitespace-nowrap shrink-0"
                  title="Usar ubicación actual del navegador"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-[#1B4332]" />
                  <span>GPS</span>
                </button>
              </div>
              {gpsError && (
                <p className="text-[11px] text-red-700">{gpsError}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-600 block">
                Filtrar destinos con libros de:
              </label>
              <select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1B4332]"
              >
                <option value="">Todos los géneros</option>
                {uniqueGenres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2 pr-3 font-medium">Establecimiento</th>
                  <th className="py-2 px-3 font-medium text-right">Distancia</th>
                  <th className="py-2 px-3 font-medium text-right">A pie</th>
                  <th className="py-2 px-3 font-medium text-right">En vehículo</th>
                  <th className="py-2 pl-3 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {proximityList.map(
                  ({ est, distKm, walkMinutes, driveMinutes, matchingBooks }) => (
                    <tr key={est.id} className="hover:bg-[#FAF8F4]">
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onFocusOnMap(est.id)}
                          className="font-medium text-[#1C1917] hover:text-[#1B4332] hover:underline text-left"
                        >
                          {est.name}
                        </button>
                        <p className="text-[11px] text-stone-500">
                          {est.neighborhood} · {matchingBooks.length} libros
                          {genreFilter ? ` de ${genreFilter}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-700">
                        {distKm.toFixed(2)} km
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600">
                        {walkMinutes} min
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600">
                        {driveMinutes} min
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <a
                          href={buildGoogleMapsDirectionsUrl(
                            est.latitude,
                            est.longitude,
                            { lat: activeOrigin.lat, lng: activeOrigin.lng }
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1B4332] hover:underline font-medium"
                        >
                          <span>Ruta</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Dynamic Reading Pace Calculator */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#9A3412]" />
            <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
              Planificador Dinámico de Lectura
            </h3>
          </div>

          <div className="bg-[#FAF8F4] border border-stone-200 rounded-lg p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="pace-range" className="font-medium text-stone-700">
                Ritmo diario de lectura
              </label>
              <span className="font-mono font-semibold text-[#1C1917] tabular-nums">
                {pagesPerDay} páginas / día
              </span>
            </div>
            <input
              id="pace-range"
              type="range"
              min={5}
              max={100}
              step={5}
              value={pagesPerDay}
              onChange={(e) => setPagesPerDay(Number(e.target.value))}
              className="w-full accent-[#1B4332]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="border border-stone-200 rounded-lg p-2.5">
              <p className="text-[11px] text-stone-500">Libros</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-[#1C1917]">
                {readingSummary.chosen.length}
              </p>
            </div>
            <div className="border border-stone-200 rounded-lg p-2.5">
              <p className="text-[11px] text-stone-500">Páginas</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-[#1C1917]">
                {readingSummary.totalPages}
              </p>
            </div>
            <div className="border border-stone-200 rounded-lg p-2.5">
              <p className="text-[11px] text-stone-500">Días est.</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-[#1B4332]">
                {readingSummary.totalDays}
              </p>
            </div>
          </div>

          <p className="text-xs text-stone-600 bg-[#F2EDE4] rounded-lg px-3.5 py-2.5">
            {readingSummary.chosen.length > 0 ? (
              <>
                Finalizarías tu lista el{' '}
                <span className="font-semibold text-[#1C1917]">
                  {readingSummary.finishDateLabel}
                </span>
                .
              </>
            ) : (
              'Selecciona uno o más libros abajo para calcular tus días de lectura.'
            )}
          </p>

          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {books.map((book) => {
              const checked = selectedBookIds.includes(book.id);
              return (
                <label
                  key={book.id}
                  className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#1B4332] bg-[#1B4332]/5'
                      : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBookSelection(book.id)}
                      className="rounded border-stone-300 text-[#1B4332]"
                    />
                    <span className="truncate font-medium text-[#1C1917]">
                      {book.title}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-stone-500 tabular-nums shrink-0">
                    {book.pages || 250} p.
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
