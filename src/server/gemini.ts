import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  type Part,
  Type,
} from '@google/genai';
import { searchOpenLibrary } from './externalBooks.ts';
import { listBooks, listEstablishments } from './store.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el servidor. Configúrala en Settings > Secrets o en tus variables de entorno de Render.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const consultarCatalogoTool: FunctionDeclaration = {
  name: 'consultar_catalogo',
  description:
    'Consulta libros registrados en el catálogo del sistema (bibliotecas, librerías y puntos de intercambio de Asunción) filtrando por género, autor, título o disponibilidad.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Texto libre para buscar en título, autor o notas del libro.',
      },
      genre: {
        type: Type.STRING,
        description: 'Género literario (ej. Ciencia Ficción, Literatura Paraguaya, Ensayo).',
      },
      author: {
        type: Type.STRING,
        description: 'Nombre del autor o parte del nombre.',
      },
      availability: {
        type: Type.STRING,
        description:
          'Disponibilidad: Disponible, En préstamo, Solo consulta, Para intercambio, o Agotado.',
      },
    },
  },
};

const listarEstablecimientosTool: FunctionDeclaration = {
  name: 'listar_establecimientos',
  description:
    'Obtiene las librerías, bibliotecas y puntos de intercambio registrados en Asunción, Paraguay con su dirección, barrio, horario, contacto y coordenadas (latitud, longitud).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      type: {
        type: Type.STRING,
        description: 'Tipo opcional: Biblioteca, Librería o Punto de Intercambio.',
      },
    },
  },
};

const buscarOpenLibraryTool: FunctionDeclaration = {
  name: 'buscar_open_library',
  description:
    'Consulta en tiempo real la API bibliográfica externa Open Library por título o autor para descubrir libros externos con año de publicación e ISBN.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Título o autor a buscar en Open Library (ej. Julio Verne).',
      },
      searchBy: {
        type: Type.STRING,
        description: 'Campo de búsqueda: all, title o author.',
      },
    },
    required: ['query'],
  },
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

async function executeToolCall(
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  if (name === 'consultar_catalogo') {
    const [books, establishments] = await Promise.all([
      listBooks(),
      listEstablishments(),
    ]);
    const estMap = new Map(establishments.map((e) => [e.id, e]));
    const q = typeof args.query === 'string' ? normalizeText(args.query) : '';
    const g = typeof args.genre === 'string' ? normalizeText(args.genre) : '';
    const a = typeof args.author === 'string' ? normalizeText(args.author) : '';
    const av =
      typeof args.availability === 'string'
        ? normalizeText(args.availability)
        : '';

    const matched = books.filter((book) => {
      if (q) {
        const hay = normalizeText(
          `${book.title} ${book.author} ${book.genre} ${book.notes ?? ''}`
        );
        if (!hay.includes(q)) return false;
      }
      if (g && !normalizeText(book.genre).includes(g)) return false;
      if (a && !normalizeText(book.author).includes(a)) return false;
      if (av && !normalizeText(book.availability).includes(av)) return false;
      return true;
    });

    return {
      totalMatched: matched.length,
      books: matched.map((b) => {
        const est = estMap.get(b.establishmentId);
        return {
          title: b.title,
          author: b.author,
          genre: b.genre,
          availability: b.availability,
          publishYear: b.publishYear,
          establishment: est
            ? {
                name: est.name,
                type: est.type,
                address: est.address,
                neighborhood: est.neighborhood,
                contact: est.contact,
                hours: est.hours,
                latitude: est.latitude,
                longitude: est.longitude,
              }
            : null,
        };
      }),
    };
  }

  if (name === 'listar_establecimientos') {
    const establishments = await listEstablishments();
    const typeFilter =
      typeof args.type === 'string' ? normalizeText(args.type) : '';
    const filtered = typeFilter
      ? establishments.filter((e) => normalizeText(e.type).includes(typeFilter))
      : establishments;
    return {
      total: filtered.length,
      establishments: filtered,
    };
  }

  if (name === 'buscar_open_library') {
    const query = typeof args.query === 'string' ? args.query : '';
    const searchBy =
      args.searchBy === 'title' || args.searchBy === 'author'
        ? args.searchBy
        : 'all';
    const data = await searchOpenLibrary(query, searchBy, 8);
    return {
      totalFound: data.totalFound,
      results: data.results.map((r) => ({
        title: r.title,
        author: r.author,
        firstPublishYear: r.firstPublishYear,
        isbn: r.isbn,
        openLibraryUrl: r.openLibraryUrl,
      })),
    };
  }

  return { error: `Herramienta desconocida: ${name}` };
}

const GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

function isTransientGeminiError(err: unknown): boolean {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const status = anyErr?.status ?? anyErr?.code;
  const msg = String(anyErr?.message || err || '').toLowerCase();
  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout')
  );
}

function formatGeminiError(err: unknown): Error {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const msg = String(anyErr?.message || err || '');
  const lower = msg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || anyErr?.status === 403) {
    return new Error(
      'La clave GEMINI_API_KEY es inválida o no tiene permisos. Verifica tu clave en Settings > Secrets o en las variables de entorno de Render.'
    );
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return new Error(
      'Los servidores de Gemini están experimentando un pico temporal de demanda (503). Se reintentó automáticamente pero siguen saturados; por favor intenta de nuevo en unos segundos.'
    );
  }
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    return new Error(
      'Se alcanzó el límite temporal de consultas de la API de Gemini (429). Espera unos segundos e intenta nuevamente.'
    );
  }
  return new Error(msg || 'Error al consultar el asistente de Gemini.');
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithResilience(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  tools: Array<{ functionDeclarations: FunctionDeclaration[] }>
) {
  let lastError: unknown;

  for (const model of GEMINI_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            tools,
          },
        });
      } catch (err: unknown) {
        lastError = err;
        if (!isTransientGeminiError(err)) {
          throw formatGeminiError(err);
        }
        if (attempt === 0) {
          const jitter = Math.floor(Math.random() * 250);
          await sleep(650 + jitter);
        }
      }
    }
  }

  throw formatGeminiError(lastError);
}

export async function runAssistantChat(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string
): Promise<{ reply: string; toolsUsed: string[] }> {
  const ai = getGeminiClient();

  const systemInstruction = `Eres el asistente bibliográfico e informativo de BiblioAsunción, un sistema sobre librerías, bibliotecas y puntos de intercambio de libros en Asunción, Paraguay.
Reglas obligatorias:
1. Responde siempre en español, de forma clara, amable, precisa y bien organizada.
2. Cuando te pregunten por libros disponibles, géneros, autores o ubicaciones en nuestro sistema (por ejemplo "¿Dónde encuentro libros de ciencia ficción registrados?"), SIEMPRE llama a 'consultar_catalogo' o 'listar_establecimientos' para responder con los datos reales registrados (incluyendo nombre del establecimiento, dirección, disponibilidad y coordenadas).
3. Cuando te pregunten por libros externos o de Open Library (por ejemplo "¿Qué libros externos hay de Julio Verne?"), SIEMPRE llama a 'buscar_open_library' para obtener resultados reales de Open Library con título, autor y año de publicación, e indica al usuario que puede guardarlos en el catálogo desde la pestaña Buscador Externo.
4. Nunca inventes libros ni direcciones que no provengan de las herramientas o del conocimiento general claramente identificado. Si el catálogo no tiene coincidencias, dilo con honestidad y sugiere alternativas o buscar en Open Library.`;

  const contents: Content[] = history.slice(-10).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));
  contents.push({
    role: 'user',
    parts: [{ text: userMessage }],
  });

  const toolsUsed = new Set<string>();
  const tools = [
    {
      functionDeclarations: [
        consultarCatalogoTool,
        listarEstablecimientosTool,
        buscarOpenLibraryTool,
      ],
    },
  ];

  for (let step = 0; step < 5; step++) {
    const response = await generateWithResilience(
      ai,
      contents,
      systemInstruction,
      tools
    );

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls || functionCalls.length === 0) {
      return {
        reply:
          response.text?.trim() ||
          'No pude generar una respuesta en este momento. Intenta reformular tu consulta.',
        toolsUsed: Array.from(toolsUsed),
      };
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const responseParts: Part[] = [];
    for (const call of functionCalls) {
      const fnName = call.name || '';
      toolsUsed.add(fnName);
      let result: unknown;
      try {
        result = await executeToolCall(
          fnName,
          (call.args as Record<string, unknown>) || {}
        );
      } catch (err: unknown) {
        result = { error: (err as Error).message || 'Error al ejecutar consulta' };
      }

      responseParts.push({
        functionResponse: {
          id: call.id,
          name: fnName,
          response: { result },
        },
      });
    }

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  return {
    reply: 'La consulta requirió demasiados pasos. Por favor, intenta ser más específico.',
    toolsUsed: Array.from(toolsUsed),
  };
}
