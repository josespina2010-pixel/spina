import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Layers,
  MapPin,
  Navigation,
  Route,
} from 'lucide-react';
import type { Book, Establishment, EstablishmentType } from '../types/catalog.ts';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsMultiStopUrl,
  buildGoogleMapsPlaceUrl,
  buildKmlDocument,
} from '../utils/geo.ts';

interface MapWorkspaceProps {
  establishments: Establishment[];
  books: Book[];
  selectedEstablishmentId: string | null;
  onSelectEstablishment: (id: string) => void;
  isPickingCoords: boolean;
  onPickedCoords?: (lat: number, lng: number) => void;
}

const TYPE_COLOR: Record<EstablishmentType, string> = {
  Biblioteca: '#1B4332',
  Librería: '#9A3412',
  'Punto de Intercambio': '#1E3A8A',
};

function createPinIcon(type: EstablishmentType, isSelected: boolean): L.DivIcon {
  const fill = TYPE_COLOR[type] || '#1B4332';
  const size = isSelected ? 34 : 28;
  const stroke = isSelected ? '#F59E0B' : '#FFFFFF';
  const strokeWidth = isSelected ? 3 : 2;
  return L.divIcon({
    className: 'custom-osm-pin',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.28));">
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <circle cx="12" cy="9" r="2.7" fill="#FFFFFF"/>
    </svg>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
  });
}

export function MapWorkspace({
  establishments,
  books,
  selectedEstablishmentId,
  onSelectEstablishment,
  isPickingCoords,
  onPickedCoords,
}: MapWorkspaceProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [typeFilter, setTypeFilter] = useState<'Todos' | EstablishmentType>('Todos');
  const [mapMode, setMapMode] = useState<'osm' | 'split' | 'google'>('osm');
  const [routeSelectedIds, setRouteSelectedIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredEstablishments = useMemo(() => {
    if (typeFilter === 'Todos') return establishments;
    return establishments.filter((e) => e.type === typeFilter);
  }, [establishments, typeFilter]);

  const selectedEst = useMemo(() => {
    return (
      establishments.find((e) => e.id === selectedEstablishmentId) ||
      filteredEstablishments[0] ||
      establishments[0] ||
      null
    );
  }, [establishments, filteredEstablishments, selectedEstablishmentId]);

  const selectedEstBooks = useMemo(() => {
    if (!selectedEst) return [];
    return books.filter((b) => b.establishmentId === selectedEst.id);
  }, [books, selectedEst]);

  // Initialize Leaflet Map (OpenStreetMap)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-25.2845, -57.606],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Recompute Leaflet size when view mode changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [mapMode]);

  // Handle coordinate picker click
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const handleClick = (e: L.LeafletMouseEvent) => {
      if (isPickingCoords && onPickedCoords) {
        onPickedCoords(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    };
    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [isPickingCoords, onPickedCoords]);

  // Sync markers with establishments and selection
  useEffect(() => {
    const layerGroup = markersLayerRef.current;
    const map = mapInstanceRef.current;
    if (!layerGroup || !map) return;

    layerGroup.clearLayers();

    filteredEstablishments.forEach((est) => {
      const isSelected = selectedEst?.id === est.id;
      const count = books.filter((b) => b.establishmentId === est.id).length;
      const marker = L.marker([est.latitude, est.longitude], {
        icon: createPinIcon(est.type, isSelected),
      });

      const googleUrl = buildGoogleMapsPlaceUrl(est.latitude, est.longitude);
      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '210px';
      popupEl.style.fontFamily = "'Plus Jakarta Sans', sans-serif";

      const metaP = document.createElement('p');
      metaP.style.cssText = 'font-size: 11px; color: #78716c; margin: 0 0 2px 0;';
      metaP.textContent = `${est.type} · ${est.neighborhood}`;

      const nameP = document.createElement('p');
      nameP.style.cssText = 'font-size: 14px; font-weight: 600; color: #1c1917; margin: 0 0 4px 0;';
      nameP.textContent = est.name;

      const addrP = document.createElement('p');
      addrP.style.cssText = 'font-size: 12px; color: #44403c; margin: 0 0 4px 0;';
      addrP.textContent = est.address;

      const infoP = document.createElement('p');
      infoP.style.cssText = 'font-size: 11px; color: #57534e; margin: 0 0 6px 0;';
      infoP.textContent = `${count} libros registrados · ${est.contact}`;

      const coordP = document.createElement('p');
      coordP.style.cssText = 'font-family: monospace; font-size: 11px; color: #57534e; margin: 0 0 8px 0;';
      coordP.textContent = `${est.latitude.toFixed(5)}, ${est.longitude.toFixed(5)}`;

      const linkA = document.createElement('a');
      linkA.href = googleUrl;
      linkA.target = '_blank';
      linkA.rel = 'noopener noreferrer';
      linkA.style.cssText = 'display: inline-block; font-size: 11px; font-weight: 600; color: #1B4332; text-decoration: underline;';
      linkA.textContent = 'Abrir coordenadas en Google Maps \u2192';

      popupEl.append(metaP, nameP, addrP, infoP, coordP, linkA);
      marker.bindPopup(popupEl);
      marker.on('click', () => {
        onSelectEstablishment(est.id);
      });

      marker.addTo(layerGroup);
      if (isSelected) {
        marker.openPopup();
      }
    });
  }, [filteredEstablishments, selectedEst, books, onSelectEstablishment]);

  // Pan OSM map smoothly when selectedEst changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedEst) return;
    map.panTo([selectedEst.latitude, selectedEst.longitude], {
      animate: true,
      duration: 0.4,
    });
  }, [selectedEst?.id]);

  const toggleRouteSelection = (id: string) => {
    setRouteSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const routeEstablishments = useMemo(() => {
    if (routeSelectedIds.length > 0) {
      return establishments.filter((e) => routeSelectedIds.includes(e.id));
    }
    return filteredEstablishments;
  }, [establishments, filteredEstablishments, routeSelectedIds]);

  const multiStopGoogleMapsUrl = useMemo(
    () => buildGoogleMapsMultiStopUrl(routeEstablishments),
    [routeEstablishments]
  );

  const handleCopyCoords = async (est: Establishment) => {
    const coords = `${est.latitude}, ${est.longitude}`;
    try {
      await navigator.clipboard.writeText(coords);
      setCopiedId(est.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard might be blocked in non-HTTPS contexts
    }
  };

  const handleDownloadKml = () => {
    const kml = buildKmlDocument(routeEstablishments, books);
    const blob = new Blob([kml], {
      type: 'application/vnd.google-earth.kml+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'biblio-asuncion-google-maps.kml';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-5">
      {/* Header & Bridge Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500 font-medium">
            Cartografía Literaria · Asunción, Paraguay
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917] mt-1">
            Mapa OpenStreetMap Conectado a Google Maps
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Explora bibliotecas, librerías y puntos de intercambio en Asunción. Cada coordenada guardada se sincroniza directamente con Google Maps para navegación o rutas multipunto.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-lg border border-stone-200">
            <button
              type="button"
              onClick={() => setMapMode('osm')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mapMode === 'osm'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              OpenStreetMap
            </button>
            <button
              type="button"
              onClick={() => setMapMode('split')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mapMode === 'split'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              OSM + Google Maps
            </button>
            <button
              type="button"
              onClick={() => setMapMode('google')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mapMode === 'google'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              Google Maps
            </button>
          </div>
        </div>
      </div>

      {/* Type Filter Bar & Multi-Point Google Maps Transfer */}
      <div className="bg-white border border-stone-200 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['Todos', 'Biblioteca', 'Librería', 'Punto de Intercambio'] as const).map(
            (item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTypeFilter(item)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === item
                    ? 'bg-[#1C1917] text-white border-[#1C1917]'
                    : 'bg-[#FAF8F4] text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {item}
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={multiStopGoogleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] transition-colors whitespace-nowrap shrink-0"
          >
            <Route className="w-3.5 h-3.5" />
            <span>
              Pasar{' '}
              {routeSelectedIds.length > 0
                ? `${routeSelectedIds.length} marcadas`
                : `${filteredEstablishments.length} ubicaciones`}{' '}
              a Google Maps
            </span>
          </a>

          <button
            type="button"
            onClick={handleDownloadKml}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 bg-[#FAF8F4] text-[#1C1917] hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0"
            title="Descargar archivo KML compatible con Google My Maps"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar KML</span>
          </button>
        </div>
      </div>

      {/* Main Map Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Map Canvas */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {isPickingCoords && (
            <div className="bg-[#FEF3C7] border border-amber-300 text-amber-950 rounded-lg px-4 py-2.5 text-xs font-medium flex items-center gap-2">
              <MapPin className="w-4 h-4 shrink-0" />
              <span>
                Modo selección activo: haz clic en cualquier calle de Asunción en el mapa OpenStreetMap para capturar sus coordenadas exactas.
              </span>
            </div>
          )}

          <div
            className={`grid gap-3 ${
              mapMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {/* OpenStreetMap Container */}
            <div
              className={`bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col ${
                mapMode === 'google' ? 'hidden' : ''
              }`}
            >
              <div className="px-3.5 py-2 border-b border-stone-200 bg-[#FAF8F4] flex items-center justify-between text-xs text-stone-600">
                <span className="font-medium text-[#1C1917] inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#1B4332]" />
                  OpenStreetMap · Asunción
                </span>
                <span className="font-mono tabular-nums text-[11px]">
                  {selectedEst
                    ? `${selectedEst.latitude.toFixed(5)}, ${selectedEst.longitude.toFixed(5)}`
                    : '-25.2845, -57.6060'}
                </span>
              </div>
              <div
                ref={mapContainerRef}
                className="w-full h-[380px] sm:h-[460px]"
              />
            </div>

            {/* Synchronized Google Maps Viewport */}
            {mapMode !== 'osm' && selectedEst && (
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 border-b border-stone-200 bg-[#FAF8F4] flex items-center justify-between text-xs text-stone-600">
                  <span className="font-medium text-[#1C1917] inline-flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-[#9A3412]" />
                    Google Maps Sincronizado
                  </span>
                  <a
                    href={buildGoogleMapsPlaceUrl(
                      selectedEst.latitude,
                      selectedEst.longitude
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1B4332] hover:underline inline-flex items-center gap-1 font-medium"
                  >
                    <span>Ampliar</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <iframe
                  title={`Google Maps - ${selectedEst.name}`}
                  src={buildGoogleMapsEmbedUrl(
                    selectedEst.latitude,
                    selectedEst.longitude
                  )}
                  className="w-full h-[380px] sm:h-[460px] border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            )}
          </div>

          {/* Interactive Legend & Saved Locations Strip */}
          <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1B4332] inline-block" />
                  Biblioteca
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#9A3412] inline-block" />
                  Librería
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1E3A8A] inline-block" />
                  Punto de Intercambio
                </span>
              </div>
              <span className="text-[11px] text-stone-500">
                Marca casillas para armar una ruta personalizada en Google Maps
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
              {filteredEstablishments.map((est) => {
                const isSelected = selectedEst?.id === est.id;
                const inRoute = routeSelectedIds.includes(est.id);
                return (
                  <div
                    key={est.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs transition-colors ${
                      isSelected
                        ? 'border-[#1B4332] bg-[#1B4332]/5'
                        : 'border-stone-200 bg-[#FAF8F4] hover:bg-stone-100'
                    }`}
                  >
                    <label className="flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={inRoute}
                        onChange={() => toggleRouteSelection(est.id)}
                        className="rounded border-stone-300 text-[#1B4332] focus:ring-[#1B4332]"
                        aria-label={`Incluir ${est.name} en ruta Google Maps`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => onSelectEstablishment(est.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <p className="font-medium text-[#1C1917] truncate">
                        {est.name}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {est.neighborhood} · {est.latitude.toFixed(4)},{' '}
                        {est.longitude.toFixed(4)}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected Establishment Details & Google Maps Bridge */}
        <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-5">
          {selectedEst ? (
            <>
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-stone-500">
                    {selectedEst.type} · {selectedEst.neighborhood}
                  </p>
                  <h3 className="font-serif text-xl font-semibold text-[#1C1917] mt-1">
                    {selectedEst.name}
                  </h3>
                  <p className="text-sm text-stone-600 mt-1">
                    {selectedEst.address}
                  </p>
                </div>

                <div className="border-t border-b border-stone-100 py-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-stone-500">Horario</span>
                    <span className="text-stone-800 text-right">
                      {selectedEst.hours}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-stone-500">Contacto</span>
                    <span className="text-stone-800 text-right">
                      {selectedEst.contact}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-3">
                    <span className="text-stone-500">Coordenadas guardadas</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCoords(selectedEst)}
                      className="inline-flex items-center gap-1.5 font-mono text-stone-800 hover:text-[#1B4332] tabular-nums"
                      title="Copiar latitud y longitud"
                    >
                      <span>
                        {selectedEst.latitude.toFixed(5)},{' '}
                        {selectedEst.longitude.toFixed(5)}
                      </span>
                      {copiedId === selectedEst.id ? (
                        <Check className="w-3.5 h-3.5 text-[#1B4332]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-stone-400" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Direct Google Maps Actions for Selected Coordinates */}
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={buildGoogleMapsPlaceUrl(
                      selectedEst.latitude,
                      selectedEst.longitude
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#9A3412] text-white hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ver en Google Maps</span>
                  </a>
                  <a
                    href={buildGoogleMapsDirectionsUrl(
                      selectedEst.latitude,
                      selectedEst.longitude
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-stone-300 text-[#1C1917] hover:bg-stone-50 transition-colors whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Cómo llegar</span>
                  </a>
                </div>

                {/* Books at this establishment */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                      Libros en este punto ({selectedEstBooks.length})
                    </h4>
                  </div>

                  {selectedEstBooks.length === 0 ? (
                    <p className="text-xs text-stone-500 py-2">
                      Aún no hay libros registrados en este establecimiento.
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 max-h-60 overflow-y-auto pr-1">
                      {selectedEstBooks.map((book) => (
                        <li key={book.id} className="py-2.5 space-y-0.5">
                          <p className="text-sm font-medium text-[#1C1917] leading-snug">
                            {book.title}
                          </p>
                          <p className="text-xs text-stone-500">
                            {book.author} · {book.genre} ·{' '}
                            <span className="font-medium text-stone-700">
                              {book.availability}
                            </span>
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-stone-500">
              Selecciona un marcador en el mapa para ver su información y transferirlo a Google Maps.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
