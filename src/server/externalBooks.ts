import type { ExternalBookResult } from '../types/catalog.ts';

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  isbn?: string[];
  subject?: string[];
  number_of_pages_median?: number;
}

interface OpenLibraryResponse {
  docs?: OpenLibraryDoc[];
  numFound?: number;
}

export async function searchOpenLibrary(
  query: string,
  searchBy: 'all' | 'title' | 'author' = 'all',
  limit = 12
): Promise<{ results: ExternalBookResult[]; totalFound: number }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { results: [], totalFound: 0 };
  }

  const params = new URLSearchParams();
  if (searchBy === 'title') {
    params.set('title', trimmed);
  } else if (searchBy === 'author') {
    params.set('author', trimmed);
  } else {
    params.set('q', trimmed);
  }
  params.set(
    'fields',
    'key,title,author_name,first_publish_year,cover_i,isbn,subject,number_of_pages_median'
  );
  params.set('limit', String(Math.min(Math.max(limit, 1), 24)));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(
      `https://openlibrary.org/search.json?${params.toString()}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': 'BiblioAsuncion/1.0 (https://github.com/biblio-asuncion)',
          Accept: 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Open Library respondió con estado HTTP ${response.status}.`);
    }

    const data = (await response.json()) as OpenLibraryResponse;
    const docs = Array.isArray(data.docs) ? data.docs : [];

    const results: ExternalBookResult[] = docs
      .filter((doc) => Boolean(doc.title))
      .map((doc, index) => {
        const key = doc.key || `ol-${index}-${Date.now()}`;
        const author =
          Array.isArray(doc.author_name) && doc.author_name.length > 0
            ? doc.author_name.slice(0, 2).join(', ')
            : 'Autor desconocido';
        const coverUrl =
          typeof doc.cover_i === 'number'
            ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
            : null;
        const isbn =
          Array.isArray(doc.isbn) && doc.isbn.length > 0 ? doc.isbn[0] : null;
        const subjects = Array.isArray(doc.subject)
          ? doc.subject.slice(0, 4)
          : [];

        return {
          key,
          title: doc.title || 'Sin título',
          author,
          firstPublishYear:
            typeof doc.first_publish_year === 'number'
              ? doc.first_publish_year
              : null,
          coverUrl,
          isbn,
          subjects,
          pages:
            typeof doc.number_of_pages_median === 'number'
              ? doc.number_of_pages_median
              : null,
          openLibraryUrl: doc.key
            ? `https://openlibrary.org${doc.key}`
            : 'https://openlibrary.org',
        };
      });

    return {
      results,
      totalFound: typeof data.numFound === 'number' ? data.numFound : results.length,
    };
  } catch (err: unknown) {
    if ((err as Error).name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al consultar Open Library.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function geocodeAsuncionAddress(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const params = new URLSearchParams({
    q: `${trimmed}, Asunción, Paraguay`,
    format: 'json',
    limit: '5',
    addressdetails: '1',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': 'BiblioAsuncion/1.0 (Academic Book Catalog App)',
          Accept: 'application/json',
        },
      }
    );
    if (!response.ok) {
      throw new Error(`Nominatim respondió con estado ${response.status}`);
    }
    const items = (await response.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
    }>;
    return items.map((item) => ({
      displayName: item.display_name,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
    }));
  } finally {
    clearTimeout(timeout);
  }
}
