import { useCallback, useEffect, useState } from 'react';
import { Lock, LockOpen, Menu, X } from 'lucide-react';
import { AssistantSection } from './components/AssistantSection.tsx';
import { CatalogSection } from './components/CatalogSection.tsx';
import { ExternalSearchSection } from './components/ExternalSearchSection.tsx';
import { MapWorkspace } from './components/MapWorkspace.tsx';
import {
  AdminAuthModal,
  BookModal,
  EstablishmentModal,
} from './components/Modals.tsx';
import { PlannerSection } from './components/PlannerSection.tsx';
import type {
  AuthStatus,
  Book,
  Establishment,
  ExternalBookResult,
} from './types/catalog.ts';

type SectionKey = 'catalog' | 'map' | 'external' | 'assistant' | 'planner';

const NAV_ITEMS: Array<{ key: SectionKey; label: string }> = [
  { key: 'catalog', label: 'Catálogo' },
  { key: 'map', label: 'Mapa OSM' },
  { key: 'external', label: 'Open Library' },
  { key: 'assistant', label: 'Asistente' },
  { key: 'planner', label: 'Planificador' },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionKey>('catalog');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [books, setBooks] = useState<Book[]>([]);
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    authenticated: false,
    requiresFirstRunSetup: false,
    hasEnvPasscode: false,
    storageMode: 'local',
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [selectedEstId, setSelectedEstId] = useState<string | null>(null);

  // Book modal state
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [prefillExternal, setPrefillExternal] =
    useState<ExternalBookResult | null>(null);
  const [pendingExternalSave, setPendingExternalSave] =
    useState<ExternalBookResult | null>(null);

  // Establishment modal state & map coordinate picker
  const [estModalOpen, setEstModalOpen] = useState(false);
  const [editingEst, setEditingEst] = useState<Establishment | null>(null);
  const [isPickingCoords, setIsPickingCoords] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const fetchAllData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const [estRes, booksRes, authRes] = await Promise.all([
        fetch('/api/establishments'),
        fetch('/api/books'),
        fetch('/api/auth/status'),
      ]);

      const estData = await estRes.json();
      const booksData = await booksRes.json();
      const authData = await authRes.json();

      if (!estRes.ok) {
        throw new Error(estData.error || 'Error al cargar establecimientos.');
      }
      if (!booksRes.ok) {
        throw new Error(booksData.error || 'Error al cargar libros.');
      }

      const loadedEsts: Establishment[] = Array.isArray(estData.establishments)
        ? estData.establishments
        : [];
      const loadedBooks: Book[] = Array.isArray(booksData.books)
        ? booksData.books
        : [];

      setEstablishments(loadedEsts);
      setBooks(loadedBooks);
      if (loadedEsts.length > 0) {
        setSelectedEstId((prev) => prev || loadedEsts[0].id);
      }
      if (authRes.ok) {
        setAuthStatus(authData);
      }
    } catch (err: unknown) {
      setDataError((err as Error).message || 'Error al cargar datos.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const isAdmin = Boolean(adminToken);

  const handleAuthenticated = (token: string) => {
    setAdminToken(token);
    setAuthStatus((prev) => ({
      ...prev,
      authenticated: true,
      requiresFirstRunSetup: false,
    }));
    showToast('Modo administrador desbloqueado.');
    if (pendingExternalSave) {
      setPrefillExternal(pendingExternalSave);
      setEditingBook(null);
      setBookModalOpen(true);
      setPendingExternalSave(null);
    }
  };

  const handleLockAdmin = () => {
    setAdminToken(null);
    setAuthStatus((prev) => ({ ...prev, authenticated: false }));
    showToast('Sesión de administrador cerrada.');
  };

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminToken || ''}`,
  });

  // Book CRUD handlers
  const handleSaveBook = async (payload: Omit<Book, 'id' | 'createdAt'>) => {
    if (editingBook) {
      const res = await fetch(`/api/books/${editingBook.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar.');
      setBooks((prev) =>
        prev.map((b) => (b.id === editingBook.id ? data.book : b))
      );
      showToast('Libro actualizado en el catálogo.');
    } else {
      const res = await fetch('/api/books', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo registrar.');
      setBooks((prev) => [data.book, ...prev]);
      showToast('Libro agregado al catálogo.');
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    const res = await fetch(`/api/books/${bookId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'No se pudo eliminar el libro.');
      return;
    }
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    showToast('Libro eliminado del catálogo.');
  };

  // Establishment CRUD handlers
  const handleSaveEstablishment = async (
    payload: Omit<Establishment, 'id' | 'createdAt'>
  ) => {
    if (editingEst) {
      const res = await fetch(`/api/establishments/${editingEst.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar.');
      setEstablishments((prev) =>
        prev.map((e) => (e.id === editingEst.id ? data.establishment : e))
      );
      setSelectedEstId(data.establishment.id);
      showToast('Establecimiento actualizado.');
    } else {
      const res = await fetch('/api/establishments', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear.');
      setEstablishments((prev) => [...prev, data.establishment]);
      setSelectedEstId(data.establishment.id);
      showToast('Nuevo punto registrado en Asunción.');
    }
  };

  const handleDeleteEstablishment = async (estId: string) => {
    const res = await fetch(`/api/establishments/${estId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'No se pudo eliminar el establecimiento.');
      return;
    }
    setEstablishments((prev) => prev.filter((e) => e.id !== estId));
    setBooks((prev) => prev.filter((b) => b.establishmentId !== estId));
    showToast('Establecimiento eliminado.');
  };

  const handleFocusOnMap = (estId: string) => {
    setSelectedEstId(estId);
    setActiveSection('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveFromExternal = (externalBook: ExternalBookResult) => {
    if (!isAdmin) {
      setPendingExternalSave(externalBook);
      setAuthModalOpen(true);
      return;
    }
    setEditingBook(null);
    setPrefillExternal(externalBook);
    setBookModalOpen(true);
  };

  const handleStartPickCoords = () => {
    setEstModalOpen(false);
    setIsPickingCoords(true);
    setActiveSection('map');
  };

  const handlePickedCoords = (lat: number, lng: number) => {
    setPickedCoords({ lat, lng });
    setIsPickingCoords(false);
    setEstModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1C1917]">
      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('catalog')}
            className="font-serif text-xl font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 text-left"
          >
            BiblioAsunción
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveSection(item.key)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeSection === item.key
                    ? 'text-[#1C1917] border-[#1B4332]'
                    : 'border-transparent hover:text-[#1C1917]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={handleLockAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1B4332] text-white hover:bg-[#143325] transition-colors whitespace-nowrap shrink-0"
              >
                <LockOpen className="w-3.5 h-3.5" />
                <span>Admin Activo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-300 bg-white text-[#1C1917] hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Modo Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-stone-200 bg-white text-[#1C1917]"
              aria-label="Abrir menú"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-stone-200 bg-white px-4 py-3 flex flex-wrap gap-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveSection(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                  activeSection === item.key
                    ? 'bg-[#1B4332] text-white'
                    : 'bg-[#FAF8F4] text-stone-700 border border-stone-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Editorial Hero Strip */}
      <div className="border-b border-stone-200 bg-[#F2EDE4]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs text-stone-500">
              Asunción, Paraguay · Librerías, Bibliotecas y Puntos de Intercambio
            </p>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-[#1C1917] mt-0.5 text-balance">
              Red dinámica de lectura y geolocalización bibliográfica
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <span className="tabular-nums font-medium text-[#1C1917]">
              {establishments.length} puntos en Asunción
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium text-[#1C1917]">
              {books.length} ejemplares registrados
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7">
        {dataError && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-3 text-sm text-red-900">
            <span>{dataError}</span>
            <button
              type="button"
              onClick={fetchAllData}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-700 text-white shrink-0"
            >
              Reintentar
            </button>
          </div>
        )}

        {loadingData ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
            Cargando catálogo y puntos de Asunción...
          </div>
        ) : (
          <>
            {activeSection === 'catalog' && (
              <CatalogSection
                books={books}
                establishments={establishments}
                isAdmin={isAdmin}
                onRequireAdmin={() => setAuthModalOpen(true)}
                onAddBook={() => {
                  setEditingBook(null);
                  setPrefillExternal(null);
                  setBookModalOpen(true);
                }}
                onEditBook={(book) => {
                  setEditingBook(book);
                  setPrefillExternal(null);
                  setBookModalOpen(true);
                }}
                onDeleteBook={handleDeleteBook}
                onAddEstablishment={() => {
                  setEditingEst(null);
                  setPickedCoords(null);
                  setEstModalOpen(true);
                }}
                onEditEstablishment={(est) => {
                  setEditingEst(est);
                  setPickedCoords(null);
                  setEstModalOpen(true);
                }}
                onDeleteEstablishment={handleDeleteEstablishment}
                onFocusOnMap={handleFocusOnMap}
              />
            )}

            {activeSection === 'map' && (
              <MapWorkspace
                establishments={establishments}
                books={books}
                selectedEstablishmentId={selectedEstId}
                onSelectEstablishment={setSelectedEstId}
                isPickingCoords={isPickingCoords}
                onPickedCoords={handlePickedCoords}
              />
            )}

            {activeSection === 'external' && (
              <ExternalSearchSection onSaveToCatalog={handleSaveFromExternal} />
            )}

            {activeSection === 'assistant' && <AssistantSection />}

            {activeSection === 'planner' && (
              <PlannerSection
                books={books}
                establishments={establishments}
                onFocusOnMap={handleFocusOnMap}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-stone-200 bg-white py-5 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
          <p>
            BiblioAsunción · Catálogo literario de librerías, bibliotecas y puntos de intercambio en Asunción, Paraguay.
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveSection('map')}
              className="hover:text-[#1C1917] transition-colors"
            >
              OpenStreetMap ↔ Google Maps
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('external')}
              className="hover:text-[#1C1917] transition-colors"
            >
              Open Library
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('assistant')}
              className="hover:text-[#1C1917] transition-colors"
            >
              Asistente Gemini
            </button>
          </div>
        </div>
      </footer>

      {/* Toast feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#1C1917] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      {/* Modals */}
      <AdminAuthModal
        open={authModalOpen}
        authStatus={authStatus}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingExternalSave(null);
        }}
        onAuthenticated={handleAuthenticated}
      />

      <BookModal
        open={bookModalOpen}
        editingBook={editingBook}
        prefillExternal={prefillExternal}
        establishments={establishments}
        onClose={() => setBookModalOpen(false)}
        onSubmit={handleSaveBook}
      />

      <EstablishmentModal
        open={estModalOpen}
        editingEstablishment={editingEst}
        pickedCoords={pickedCoords}
        onClose={() => setEstModalOpen(false)}
        onStartPickOnMap={handleStartPickCoords}
        onSubmit={handleSaveEstablishment}
      />
    </div>
  );
}
