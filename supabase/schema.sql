-- Esquema SQL para Supabase (PostgreSQL) — BiblioAsunción
-- Ejecuta este archivo en el SQL Editor de tu proyecto Supabase.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabla de establecimientos (bibliotecas, librerías y puntos de intercambio)
CREATE TABLE IF NOT EXISTS public.establishments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Biblioteca', 'Librería', 'Punto de Intercambio')),
  address TEXT NOT NULL,
  neighborhood TEXT NOT NULL DEFAULT 'Centro',
  contact TEXT NOT NULL,
  hours TEXT NOT NULL DEFAULT 'Lun-Vie 08:00 - 18:00',
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabla de libros del catálogo
CREATE TABLE IF NOT EXISTS public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  genre TEXT NOT NULL,
  availability TEXT NOT NULL CHECK (availability IN ('Disponible', 'En préstamo', 'Solo consulta', 'Para intercambio', 'Agotado')),
  publish_year INTEGER,
  pages INTEGER,
  isbn TEXT,
  cover_url TEXT,
  notes TEXT,
  establishment_id UUID NOT NULL REFERENCES public.establishments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabla auxiliar de configuración segura (clave admin inicial)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para filtros frecuentes
CREATE INDEX IF NOT EXISTS idx_books_author ON public.books (author);
CREATE INDEX IF NOT EXISTS idx_books_genre ON public.books (genre);
CREATE INDEX IF NOT EXISTS idx_books_availability ON public.books (availability);
CREATE INDEX IF NOT EXISTS idx_books_establishment ON public.books (establishment_id);

-- Seguridad: Row Level Security (RLS)
-- Lectura pública para visitantes; las escrituras se realizan exclusivamente desde el servidor
-- con SUPABASE_SERVICE_ROLE_KEY tras validar permisos de administrador.
ALTER TABLE public.establishments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura pública de establecimientos" ON public.establishments;
CREATE POLICY "Lectura pública de establecimientos"
  ON public.establishments FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Lectura pública de libros" ON public.books;
CREATE POLICY "Lectura pública de libros"
  ON public.books FOR SELECT
  USING (true);

-- Datos iniciales de Asunción, Paraguay (mínimo 5 ubicaciones reales)
INSERT INTO public.establishments (id, name, type, address, neighborhood, contact, hours, latitude, longitude)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'Biblioteca Nacional del Paraguay', 'Biblioteca', 'De la Residenta 820 c/ Perú', 'Las Mercedes / San Roque', '+595 21 204 670 · bibliotecanacional.gov.py', 'Lun-Vie 07:00 - 18:00 · Sáb 08:00 - 12:00', -25.2914, -57.6247),
  ('11111111-1111-4111-8111-111111111102', 'Biblioteca Municipal Augusto Roa Bastos', 'Biblioteca', 'Juan E. O''Leary 150 c/ Benjamín Constant (Manzana de la Rivera)', 'Centro Histórico', '+595 21 442 448 · cultura.asuncion.gov.py', 'Lun-Vie 08:00 - 19:00 · Sáb 09:00 - 13:00', -25.2806, -57.6368),
  ('11111111-1111-4111-8111-111111111103', 'Librería El Lector — Casa Central', 'Librería', 'Av. San Martín 1166 c/ Andrade', 'Villa Morra', '+595 21 610 639 · @ellectorpy', 'Lun-Sáb 08:30 - 20:00', -25.2923, -57.5754),
  ('11111111-1111-4111-8111-111111111104', 'Librería Books — Shopping del Sol', 'Librería', 'Av. Aviadores del Chaco y Prof. Delia Frutos de González', 'Ycuá Satí / Carmelitas', '+595 21 611 770 · books.com.py', 'Lun-Dom 10:00 - 21:00', -25.2836, -57.5649),
  ('11111111-1111-4111-8111-111111111105', 'Servilibro', 'Librería', '25 de Mayo Esq. México (Plaza Uruguaya)', 'Centro', '+595 21 444 770 · servilibro.com.py', 'Lun-Vie 08:00 - 18:00 · Sáb 08:30 - 12:30', -25.2849, -57.6295),
  ('11111111-1111-4111-8111-111111111106', 'Biblioteca del Congreso Nacional', 'Biblioteca', 'Río Ypané c/ Río Aquidabán', 'La Encarnación / Centro', '+595 21 414 5000 · bacn.gov.py', 'Lun-Vie 07:30 - 17:30', -25.2788, -57.6383),
  ('11111111-1111-4111-8111-111111111107', 'Punto de Intercambio Plaza Uruguaya', 'Punto de Intercambio', 'Antequera y 25 de Mayo, glorieta central de Plaza Uruguaya', 'Centro', '+595 981 555 210 · @lectura.asu', 'Sáb-Dom 09:30 - 17:30', -25.2842, -57.6288)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.books (id, title, author, genre, availability, publish_year, pages, isbn, notes, establishment_id)
VALUES
  ('22222222-2222-4222-8222-222222222201', 'Yo el Supremo', 'Augusto Roa Bastos', 'Literatura Paraguaya', 'Solo consulta', 1974, 467, '9788437601793', 'Edición crítica de colección patrimonial paraguaya.', '11111111-1111-4111-8111-111111111101'),
  ('22222222-2222-4222-8222-222222222202', 'Hijo de hombre', 'Augusto Roa Bastos', 'Literatura Paraguaya', 'Disponible', 1960, 320, '9789995301125', 'Ejemplar disponible para lectura y venta local.', '11111111-1111-4111-8111-111111111105'),
  ('22222222-2222-4222-8222-222222222203', 'Dune', 'Frank Herbert', 'Ciencia Ficción', 'Disponible', 1965, 688, '9788466353779', 'Edición de bolsillo completa en español.', '11111111-1111-4111-8111-111111111103'),
  ('22222222-2222-4222-8222-222222222204', 'Fundación', 'Isaac Asimov', 'Ciencia Ficción', 'Disponible', 1951, 255, '9788497599245', 'Primer tomo de la Trilogía de la Fundación.', '11111111-1111-4111-8111-111111111104'),
  ('22222222-2222-4222-8222-222222222205', 'Fahrenheit 451', 'Ray Bradbury', 'Ciencia Ficción', 'Para intercambio', 1953, 192, '9788497931120', 'Intercambio directo 1x1 en buen estado.', '11111111-1111-4111-8111-111111111107'),
  ('22222222-2222-4222-8222-222222222206', '1984', 'George Orwell', 'Ciencia Ficción', 'En préstamo', 1949, 328, '9788499890944', 'Préstamo domiciliario con carné municipal.', '11111111-1111-4111-8111-111111111102'),
  ('22222222-2222-4222-8222-222222222207', 'La babosa', 'Gabriel Casaccia', 'Literatura Paraguaya', 'Disponible', 1952, 294, '9789992599181', 'Novela ambientada en Areguá.', '11111111-1111-4111-8111-111111111105'),
  ('22222222-2222-4222-8222-222222222208', 'Los hombres de Celina', 'Mario Halley Mora', 'Literatura Paraguaya', 'Disponible', 1981, 184, '9789995300241', 'Disponible en sección autores nacionales.', '11111111-1111-4111-8111-111111111103'),
  ('22222222-2222-4222-8222-222222222209', 'Veinte mil leguas de viaje submarino', 'Julio Verne', 'Aventura', 'Disponible', 1870, 448, '9788420674322', 'Clásico ilustrado disponible en sala.', '11111111-1111-4111-8111-111111111102'),
  ('22222222-2222-4222-8222-222222222210', 'Cien años de soledad', 'Gabriel García Márquez', 'Realismo Mágico', 'Para intercambio', 1967, 471, '9788439733553', 'Edición anotada disponible para trueque.', '11111111-1111-4111-8111-111111111107'),
  ('22222222-2222-4222-8222-222222222211', 'El dolor paraguayo', 'Rafael Barrett', 'Ensayo', 'Solo consulta', 1911, 210, '9789992544129', 'Consulta en hemeroteca y archivo histórico.', '11111111-1111-4111-8111-111111111106'),
  ('22222222-2222-4222-8222-222222222212', 'Rayuela', 'Julio Cortázar', 'Ficción Contemporánea', 'Disponible', 1963, 600, '9788437601540', 'Disponible en sucursal Carmelitas.', '11111111-1111-4111-8111-111111111104'),
  ('22222222-2222-4222-8222-222222222213', 'Neuromante', 'William Gibson', 'Ciencia Ficción', 'Disponible', 1984, 318, '9788445076385', 'Clásico cyberpunk disponible para préstamo en sala.', '11111111-1111-4111-8111-111111111106'),
  ('22222222-2222-4222-8222-222222222214', 'Ceniza redimida', 'Hérib Campos Cervera', 'Poesía', 'Solo consulta', 1950, 148, '9789995320188', 'Colección de poesía paraguaya del siglo XX.', '11111111-1111-4111-8111-111111111101')
ON CONFLICT (id) DO NOTHING;
