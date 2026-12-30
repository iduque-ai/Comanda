// Serverless Function de Vercel: consulta Google Places API (New) sin exponer la clave en el cliente

const PRICE_LEVEL_MAP = {
  PRICE_LEVEL_FREE: { tier: 1, label: '15 €' },
  PRICE_LEVEL_INEXPENSIVE: { tier: 1, label: '20 €' },
  PRICE_LEVEL_MODERATE: { tier: 2, label: '38 €' },
  PRICE_LEVEL_EXPENSIVE: { tier: 3, label: '65 €' },
  PRICE_LEVEL_VERY_EXPENSIVE: { tier: 4, label: '95 €' }
};

const NON_RESTAURANT_TYPES = new Set([
  'gas_station',
  'convenience_store',
  'supermarket',
  'grocery_store',
  'hotel',
  'lodging',
  'movie_theater',
  'gym'
]);

// FieldMask estricto para solicitar unicamente los campos necesarios al algoritmo
const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.shortFormattedAddress',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.primaryType',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.currentOpeningHours.openNow',
  'places.regularOpeningHours.openNow',
  'places.editorialSummary'
].join(',');

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Metodo no permitido' });
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      configured: false,
      places: [],
      message: 'GOOGLE_PLACES_API_KEY no configurada aun en Vercel; usando catalogo base.'
    });
  }

  try {
    const params = req.method === 'POST' ? req.body || {} : req.query || {};
    const lat = Number(params.lat);
    const lng = Number(params.lng);
    const city = String(params.city || 'Madrid');
    const query = String(params.query || '').trim();
    const expandedQuery = String(params.expandedQuery || query).trim();
    const radiusMeters = Math.min(18000, Math.max(2000, Number(params.radius) || 12000));
    const onlyOpen = params.onlyOpen === true || params.onlyOpen === 'true';

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ error: 'Coordenadas lat y lng requeridas' });
    }

    let endpoint = 'https://places.googleapis.com/v1/places:searchNearby';
    let payload;

    if (query.length > 0) {
      endpoint = 'https://places.googleapis.com/v1/places:searchText';
      payload = {
        textQuery: `${expandedQuery} restaurante`,
        languageCode: 'es',
        includedType: 'restaurant',
        openNow: onlyOpen || undefined,
        maxResultCount: 20,
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusMeters
          }
        }
      };
    } else {
      payload = {
        languageCode: 'es',
        includedPrimaryTypes: ['restaurant'],
        maxResultCount: 20,
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: Math.min(radiusMeters, 9500)
          }
        }
      };
    }

    const googleRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK
      },
      body: JSON.stringify(payload)
    });

    if (!googleRes.ok) {
      const errText = await googleRes.text();
      return res.status(googleRes.status).json({
        configured: true,
        error: 'Google Places rechazo la consulta. Verifica que Places API (New) este habilitada.',
        details: errText.slice(0, 300)
      });
    }

    const data = await googleRes.json();
    const rawPlaces = Array.isArray(data.places) ? data.places : [];

    const normalized = rawPlaces
      .filter((p) => {
        if (!p.id || !p.location) return false;
        if (p.primaryType && NON_RESTAURANT_TYPES.has(p.primaryType)) return false;
        return true;
      })
      .map((p) => {
        const priceInfo = PRICE_LEVEL_MAP[p.priceLevel] || { tier: 2, label: '35 €' };
        const openFlag =
          p.currentOpeningHours?.openNow ??
          p.regularOpeningHours?.openNow ??
          true;

        const addressText = p.shortFormattedAddress || p.formattedAddress || city;
        const neighborhood = addressText.split(',')[0]?.trim() || city;

        return {
          place_id: p.id,
          name: p.displayName?.text || 'Restaurante',
          city,
          neighborhood,
          category: p.primaryTypeDisplayName?.text || 'Restaurante',
          priceTier: priceInfo.tier,
          avgTicket: priceInfo.label,
          rating: typeof p.rating === 'number' ? p.rating : 0,
          reviewsCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
          isRestaurant: true,
          lat: p.location.latitude,
          lng: p.location.longitude,
          openNowLive: Boolean(openFlag),
          tags: Array.isArray(p.types) ? p.types : [],
          description:
            p.editorialSummary?.text ||
            `${p.primaryTypeDisplayName?.text || 'Cocina'} en ${addressText}.`
        };
      });

    // Cache corta en CDN de Vercel (5 min) para ahorrar llamadas repetidas en la misma zona
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      configured: true,
      places: normalized
    });
  } catch (err) {
    return res.status(500).json({
      configured: true,
      error: 'No se pudo completar la busqueda en Google Places.',
      details: err?.message || 'Unknown error'
    });
  }
}
