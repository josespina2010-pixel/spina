import type { Book, Establishment } from '../types/catalog.ts';

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function buildGoogleMapsPlaceUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lat},${lng}`
  )}`;
}

export function buildGoogleMapsDirectionsUrl(
  lat: number,
  lng: number,
  origin?: { lat: number; lng: number } | null
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${lat},${lng}`,
  });
  if (origin) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsMultiStopUrl(
  establishments: Establishment[],
  origin?: { lat: number; lng: number } | null
): string {
  if (establishments.length === 0) {
    return 'https://www.google.com/maps/@-25.2867,-57.6050,13z';
  }
  if (establishments.length === 1 && !origin) {
    return buildGoogleMapsPlaceUrl(
      establishments[0].latitude,
      establishments[0].longitude
    );
  }
  const points: string[] = [];
  if (origin) {
    points.push(`${origin.lat},${origin.lng}`);
  }
  for (const est of establishments) {
    points.push(`${est.latitude},${est.longitude}`);
  }
  return `https://www.google.com/maps/dir/${points.join('/')}`;
}

export function buildGoogleMapsEmbedUrl(lat: number, lng: number, zoom = 16): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(
    `${lat},${lng}`
  )}&z=${zoom}&output=embed`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildKmlDocument(
  establishments: Establishment[],
  books: Book[]
): string {
  const placemarks = establishments
    .map((est) => {
      const estBooks = books.filter((b) => b.establishmentId === est.id);
      const bookSummary =
        estBooks.length > 0
          ? estBooks.map((b) => `• ${b.title} (${b.availability})`).join('\n')
          : 'Sin libros registrados aún.';
      const description = `${est.type} — ${est.address} (${est.neighborhood})\nHorario: ${est.hours}\nContacto: ${est.contact}\n\nLibros:\n${bookSummary}`;
      return `  <Placemark>
    <name>${escapeXml(est.name)}</name>
    <description>${escapeXml(description)}</description>
    <Point>
      <coordinates>${est.longitude},${est.latitude},0</coordinates>
    </Point>
  </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>BiblioAsunción — Librerías y Bibliotecas</name>
  <description>Coordenadas exportadas desde OpenStreetMap para Google My Maps</description>
${placemarks}
</Document>
</kml>`;
}
