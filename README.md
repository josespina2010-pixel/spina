# BiblioAsunción

Sistema web dinámico sobre librerías, bibliotecas y puntos de intercambio de libros en **Asunción, Paraguay**, con catálogo administrable, mapa interactivo con OpenStreetMap conectado a Google Maps, buscador bibliográfico externo en Open Library, módulo de cálculo dinámico de rutas y lectura, y asistente inteligente con la API de Gemini.

## Stack Tecnológico

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Leaflet (OpenStreetMap).
- **Backend:** Node.js + Express (`server.ts`) protegiendo claves y permisos de escritura.
- **Base de datos:** Supabase (PostgreSQL) mediante `@supabase/supabase-js` en el servidor (con respaldo automático local cuando no se configuran credenciales de Supabase).
- **IA:** Google Gemini API (`@google/genai`) con Function Calling en tiempo real sobre el catálogo y Open Library.
- **API Externa:** Open Library Search & Covers API.

## Configuración de Supabase

1. Crea un proyecto gratuito en [Supabase](https://supabase.com).
2. Abre **SQL Editor** en tu proyecto y ejecuta el contenido completo de `supabase/schema.sql`.
3. En **Project Settings → API**, copia:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY`

## Variables de Entorno

Configura las variables en tu entorno local (`.env`) o en el panel de Render / AI Studio Secrets:

```env
GEMINI_API_KEY=tu_clave_de_gemini
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=tu_service_role_key
ADMIN_PASSCODE=tu_clave_admin_segura
```

> Todas las claves privadas permanecen únicamente en el servidor (`process.env`). Nunca se exponen al navegador.

## Despliegue en GitHub y Render

1. Sube este repositorio a GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: BiblioAsunción"
   git branch -M main
   git remote add origin https://github.com/tu-usuario/biblio-asuncion.git
   git push -u origin main
   ```
2. En [Render](https://render.com), selecciona **New + → Blueprint** (usando `render.yaml`) o **Web Service**:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - Agrega las variables de entorno `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `ADMIN_PASSCODE`.
3. Render compilará el cliente Vite en `dist/` y servirá tanto la API Express como la aplicación web desde Node.js.
