// Diccionario bilingue y local de sinonimos culinarios
export const CULINARY_SYNONYMS = {
  arroz: ['arroz', 'arroceria', 'paella', 'socarrat', 'meloso', 'rice', 'caldero'],
  brasa: ['brasa', 'parrilla', 'lena', 'asador', 'grill', 'carbon', 'chuleta', 'mollejas'],
  marisco: ['marisco', 'marisqueria', 'seafood', 'ostras', 'gamba', 'pescado', 'lonja'],
  vegano: ['vegano', 'vegan', 'vegetariano', 'plant based', 'verdura', 'huerta'],
  sin_gluten: ['sin gluten', 'gluten free', 'celiaco', 'celiacos', 'maiz'],
  cafe: ['cafe', 'especialidad', 'specialty coffee', 'tostador', 'espresso'],
  vino: ['vino', 'vinoteca', 'wine bar', 'naturales', 'sumiller', 'copa', 'jerez'],
  guiso: ['guiso', 'cuchara', 'tradicional', 'casa de comidas', 'callos', 'fabada', 'cocido'],
  callejero: ['callejero', 'street food', 'tacos', 'bocadillo', 'barra', 'tapas']
};

const STOPWORDS = new Set([
  'para', 'como', 'pero', 'muy', 'mas', 'este', 'esta', 'todo', 'bien',
  'sitio', 'local', 'comer', 'cena', 'comida', 'con', 'sin', 'por', 'las', 'los', 'una', 'uno'
]);

export function normalizeText(value = '') {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function expandQueryTerms(rawQuery) {
  const clean = normalizeText(rawQuery);
  if (!clean) return [];
  const tokens = clean.split(/\s+/).filter(Boolean);
  const expanded = new Set(tokens);

  Object.values(CULINARY_SYNONYMS).forEach((group) => {
    const normalizedGroup = group.map(normalizeText);
    const matchesGroup = tokens.some((token) =>
      normalizedGroup.some((term) => term.includes(token) || token.includes(term))
    );
    if (matchesGroup) {
      normalizedGroup.forEach((term) => expanded.add(term));
    }
  });

  return Array.from(expanded);
}

export function distanceKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number')) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isOpenAtHour(hoursRange, date = new Date()) {
  if (!Array.isArray(hoursRange) || hoursRange.length === 0) return false;
  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  return hoursRange.some(([open, close]) => {
    const [oh, om] = open.split(':').map(Number);
    const [ch, cm] = close.split(':').map(Number);
    const start = oh * 60 + om;
    const end = ch * 60 + cm;
    if (end < start) {
      return currentMinutes >= start || currentMinutes <= end;
    }
    return currentMinutes >= start && currentMinutes <= end;
  });
}

function resolvePlaceOpen(place) {
  if (typeof place.openNowLive === 'boolean') return place.openNowLive;
  return isOpenAtHour(place.hours);
}

export function buildLearnedProfile(restaurants, visitsByPlace, lists) {
  const byId = Object.fromEntries(restaurants.map((r) => [r.place_id, r]));
  const visitEntries = Object.entries(visitsByPlace || {});

  const profile = {
    hasSignals: false,
    avgScore: 7.2,
    tierAffinity: { 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0 },
    categoryAffinity: {},
    positiveKeywords: {},
    negativeKeywords: {}
  };

  if (visitEntries.length > 0) {
    profile.hasSignals = true;
    const total = visitEntries.reduce((acc, [, v]) => acc + Number(v.score || 7), 0);
    profile.avgScore = total / visitEntries.length;

    visitEntries.forEach(([placeId, visit]) => {
      const place = byId[placeId] || visit.snapshot;
      if (!place) return;
      const delta = Number(visit.score) - 7.0;

      const tierShift = delta * 0.032;
      profile.tierAffinity[place.priceTier] = Math.min(
        1.25,
        Math.max(0.8, (profile.tierAffinity[place.priceTier] || 1.0) + tierShift)
      );

      const cat = normalizeText(place.category);
      const currentCat = profile.categoryAffinity[cat] || 1.0;
      profile.categoryAffinity[cat] = Math.min(
        1.28,
        Math.max(0.78, currentCat + delta * 0.045)
      );

      const words = normalizeText(visit.comment || '')
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

      words.forEach((word) => {
        if (visit.score >= 8) {
          profile.positiveKeywords[word] = (profile.positiveKeywords[word] || 0) + 1;
        } else if (visit.score <= 5.5) {
          profile.negativeKeywords[word] = (profile.negativeKeywords[word] || 0) + 1;
        }
      });
    });
  }

  Object.values(lists || {}).forEach((placeIds) => {
    placeIds.forEach((placeId) => {
      const place = byId[placeId];
      if (!place) return;
      profile.hasSignals = true;
      const cat = normalizeText(place.category);
      profile.categoryAffinity[cat] = Math.min(
        1.28,
        (profile.categoryAffinity[cat] || 1.0) + 0.03
      );
      profile.tierAffinity[place.priceTier] = Math.min(
        1.25,
        (profile.tierAffinity[place.priceTier] || 1.0) + 0.015
      );
    });
  });

  return profile;
}

function getBudgetMultiplier(budgetFilter, priceTier) {
  if (budgetFilter === 'economico') {
    return { 1: 1.3, 2: 1.05, 3: 0.82, 4: 0.68 }[priceTier] || 1.0;
  }
  if (budgetFilter === 'medio') {
    return { 1: 1.12, 2: 1.3, 3: 0.92, 4: 0.76 }[priceTier] || 1.0;
  }
  if (budgetFilter === 'gourmet') {
    return { 1: 0.84, 2: 0.96, 3: 1.35, 4: 1.35 }[priceTier] || 1.0;
  }
  return 1.0;
}

export function rankRestaurants({
  restaurants,
  city,
  query = '',
  budgetFilter = 'todos',
  onlyOpen = false,
  userCoords = null,
  visitsByPlace = {},
  lists = {},
  skipLocalQueryFilter = false
}) {
  const expandedTerms = expandQueryTerms(query);
  const hasSpecificQuery = expandedTerms.length > 0;
  const profile = buildLearnedProfile(restaurants, visitsByPlace, lists);

  const candidates = restaurants
    .filter((place) => {
      if (!place.isRestaurant) return false;
      if (city && place.city && place.city !== city) return false;

      if (place.rating < 4.2) return false;
      const minReviews = hasSpecificQuery ? 1 : 10;
      if (place.reviewsCount < minReviews) return false;

      const openNow = resolvePlaceOpen(place);
      if (onlyOpen && !openNow) return false;

      if (!hasSpecificQuery || skipLocalQueryFilter) return true;

      const haystackNameCat = normalizeText(`${place.name} ${place.category} ${(place.tags || []).join(' ')}`);
      const haystackDesc = normalizeText(place.description);
      return expandedTerms.some(
        (term) => haystackNameCat.includes(term) || haystackDesc.includes(term)
      );
    })
    .map((place) => {
      const openNow = resolvePlaceOpen(place);
      const dist = userCoords
        ? distanceKm(userCoords.lat, userCoords.lng, place.lat, place.lng)
        : null;

      // 1. Nota media bayesiana (C = 4.65, m = 25)
      const C = 4.65;
      const m = 25;
      const v = place.reviewsCount;
      const R = place.rating;
      const bayesianRating = (v * R + m * C) / (v + m);

      // 2. Bonus logaritmico por volumen
      const clampedReviews = Math.max(10, v);
      const volumeMultiplier = 1 + Math.min(0.14, 0.05 * Math.log10(clampedReviews / 10));

      // 3. Afinidad con presupuesto
      const budgetMultiplier = getBudgetMultiplier(budgetFilter, place.priceTier);

      // 4. Proximidad a pie (<= 1.5 km -> +3%)
      const walkBonus = dist !== null && dist <= 1.5 ? 1.03 : 1.0;

      // Prioridad de coincidencia en nombre o categoria frente a descripcion
      let queryMatchTier = 0;
      if (hasSpecificQuery) {
        const haystackNameCat = normalizeText(`${place.name} ${place.category} ${(place.tags || []).join(' ')}`);
        const matchesPrimary = expandedTerms.some((term) => haystackNameCat.includes(term));
        queryMatchTier = matchesPrimary ? 2 : 1;
      }

      // 5. Factor aprendido del usuario
      const catKey = normalizeText(place.category);
      const learnedCat = profile.categoryAffinity[catKey] || 1.0;
      const learnedTier = budgetFilter === 'todos' ? profile.tierAffinity[place.priceTier] || 1.0 : 1.0;

      const textBlob = normalizeText(`${place.category} ${place.description} ${(place.tags || []).join(' ')}`);
      let semanticBoost = 1.0;
      let matchedNoteWord = null;

      Object.entries(profile.positiveKeywords).forEach(([word, count]) => {
        if (textBlob.includes(word)) {
          semanticBoost += Math.min(0.06, count * 0.025);
          if (!matchedNoteWord) matchedNoteWord = word;
        }
      });
      Object.entries(profile.negativeKeywords).forEach(([word, count]) => {
        if (textBlob.includes(word)) {
          semanticBoost -= Math.min(0.07, count * 0.03);
        }
      });

      const visit = visitsByPlace[place.place_id];
      const personalVisitFactor = visit
        ? 1 + (Number(visit.score) - 7.0) * 0.035
        : 1.0;

      const userMultiplier = Math.min(
        1.42,
        Math.max(0.72, learnedCat * learnedTier * semanticBoost * personalVisitFactor)
      );

      const rawScore =
        bayesianRating * volumeMultiplier * budgetMultiplier * walkBonus * userMultiplier;

      const displayIndex = Math.max(
        60,
        Math.min(99, Math.round(((rawScore - 4.1) / (6.8 - 4.1)) * 39 + 60))
      );

      const valueRatio = bayesianRating / (1 + (place.priceTier - 1) * 0.22);

      const reason = buildPlainReason({
        place,
        dist,
        visit,
        learnedCat,
        matchedNoteWord,
        budgetFilter,
        valueRatio
      });

      return {
        ...place,
        openNow,
        distanceKm: dist,
        walkingMinutes: dist !== null ? Math.max(2, Math.round((dist / 4.8) * 60)) : null,
        rawScore,
        displayIndex,
        queryMatchTier,
        valueRatio,
        reason,
        visit
      };
    });

  candidates.sort((a, b) => {
    if (b.queryMatchTier !== a.queryMatchTier) {
      return b.queryMatchTier - a.queryMatchTier;
    }
    return b.rawScore - a.rawScore;
  });

  return candidates;
}

function buildPlainReason({ place, dist, visit, learnedCat, matchedNoteWord, budgetFilter, valueRatio }) {
  if (visit && visit.score >= 8.5) {
    return `La puntuaste con un ${visit.score.toFixed(1).replace('.', ',')} y encaja con lo que sueles repetir.`;
  }
  if (matchedNoteWord) {
    return `Sube en tu orden porque en tus notas destacas sitios con ${matchedNoteWord}.`;
  }
  if (learnedCat >= 1.07) {
    return `Arriba en tu lista por tu afinidad reciente con ${place.category.toLowerCase()}.`;
  }
  if (dist !== null && dist <= 1.5) {
    return `Muy constante en sala y a un paseo corto desde donde estas.`;
  }
  if (budgetFilter !== 'todos') {
    return `Encaja de lleno en el presupuesto elegido con ${place.reviewsCount.toLocaleString('es-ES')} opiniones solidas.`;
  }
  if (valueRatio >= 4.15) {
    return `Destaca por su relacion entre cocina y ticket medio frente a otros de la zona.`;
  }
  return `Trayectoria muy regular respaldada por ${place.reviewsCount.toLocaleString('es-ES')} comensales.`;
}
