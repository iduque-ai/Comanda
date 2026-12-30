import React, { useEffect, useMemo, useState } from 'react';
import { CITY_CENTERS, SEED_RESTAURANTS } from './data/seedRestaurants.js';
import { expandQueryTerms, rankRestaurants } from './lib/algorithm.js';
import MapCanvas from './components/MapCanvas.jsx';
import AnnotationSheet from './components/AnnotationSheet.jsx';

const STORAGE_KEYS = {
  visits: 'comanda_visits_v1',
  lists: 'comanda_lists_v1',
  apiKey: 'comanda_gmaps_key_v1'
};

const INITIAL_VISITS = {
  ChIJ_casa_mortero_mad: {
    score: 9.2,
    comment: 'Brasa impecable, pedir las mollejas y el arroz seco.',
    updatedAt: '2026-11-18',
    snapshot: { category: 'Brasa y guiso', priceTier: 2 }
  }
};

const INITIAL_LISTS = {
  Pendientes: ['ChIJ_tripea_mad', 'ChIJ_la_catapa_mad'],
  'Barras tranquilas': ['ChIJ_casa_mortero_mad']
};

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [city, setCity] = useState('Madrid');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [budgetFilter, setBudgetFilter] = useState('todos');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [activeListFilter, setActiveListFilter] = useState('todas');
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);

  const [userCoords, setUserCoords] = useState(CITY_CENTERS.Madrid);
  const [gpsStatus, setGpsStatus] = useState('Usar mi ubicacion');

  // Datos en vivo desde la Serverless Function /api/places en Vercel
  const [livePlaces, setLivePlaces] = useState(null);
  const [liveSourceActive, setLiveSourceActive] = useState(false);
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveError, setLiveError] = useState('');

  const [visitsByPlace, setVisitsByPlace] = useState(() =>
    readStorage(STORAGE_KEYS.visits, INITIAL_VISITS)
  );
  const [lists, setLists] = useState(() =>
    readStorage(STORAGE_KEYS.lists, INITIAL_LISTS)
  );

  const envApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [customApiKey, setCustomApiKey] = useState(() =>
    readStorage(STORAGE_KEYS.apiKey, '')
  );
  const [showKeyInput, setShowKeyInput] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 320);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.visits, JSON.stringify(visitsByPlace));
  }, [visitsByPlace]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.lists, JSON.stringify(lists));
  }, [lists]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.apiKey, JSON.stringify(customApiKey));
  }, [customApiKey]);

  // Consulta automatica al endpoint /api/places desplegado en Vercel
  useEffect(() => {
    let cancelled = false;

    async function fetchFromVercelPlaces() {
      setLoadingLive(true);
      setLiveError('');
      try {
        const expanded = expandQueryTerms(debouncedQuery).slice(0, 4).join(' ');
        const qs = new URLSearchParams({
          lat: String(userCoords.lat),
          lng: String(userCoords.lng),
          city,
          query: debouncedQuery,
          expandedQuery: expanded,
          onlyOpen: String(onlyOpen),
          radius: '12000'
        });

        const res = await fetch(`/api/places?${qs.toString()}`);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          // En vite dev puro (sin vercel dev) /api/places devuelve HTML; caemos al catalogo semilla sin molestar
          if (!cancelled) {
            setLiveSourceActive(false);
            setLivePlaces(null);
          }
          return;
        }

        const data = await res.json();
        if (cancelled) return;

        if (!res.ok) {
          setLiveError(data.error || 'Revisa la clave GOOGLE_PLACES_API_KEY en Vercel.');
          setLiveSourceActive(false);
          setLivePlaces(null);
          return;
        }

        if (data.configured && Array.isArray(data.places)) {
          setLiveSourceActive(true);
          setLivePlaces(data.places);
        } else {
          setLiveSourceActive(false);
          setLivePlaces(null);
        }
      } catch {
        if (!cancelled) {
          setLiveSourceActive(false);
          setLivePlaces(null);
        }
      } finally {
        if (!cancelled) setLoadingLive(false);
      }
    }

    fetchFromVercelPlaces();
    return () => {
      cancelled = true;
    };
  }, [city, debouncedQuery, onlyOpen, userCoords.lat, userCoords.lng]);

  const handleCityChange = (nextCity) => {
    setCity(nextCity);
    setSelectedId(null);
    setUserCoords(CITY_CENTERS[nextCity]);
    setGpsStatus('Usar mi ubicacion');
  };

  const handleUseRealGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Ubicacion no disponible en este navegador');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('Ubicacion actual activa');
      },
      () => {
        setGpsStatus('Permite el acceso a ubicacion en el navegador');
      }
    );
  };

  const activeCatalog = liveSourceActive && livePlaces ? livePlaces : SEED_RESTAURANTS;

  const ranked = useMemo(() => {
    const allRanked = rankRestaurants({
      restaurants: activeCatalog,
      city: liveSourceActive ? '' : city,
      query,
      budgetFilter,
      onlyOpen,
      userCoords,
      visitsByPlace,
      lists,
      skipLocalQueryFilter: liveSourceActive
    });

    if (activeListFilter === 'visitados') {
      return allRanked.filter((r) => Boolean(visitsByPlace[r.place_id]));
    }
    if (activeListFilter !== 'todas' && lists[activeListFilter]) {
      const allowed = new Set(lists[activeListFilter]);
      return allRanked.filter((r) => allowed.has(r.place_id));
    }
    return allRanked;
  }, [
    activeCatalog,
    liveSourceActive,
    city,
    query,
    budgetFilter,
    onlyOpen,
    userCoords,
    visitsByPlace,
    lists,
    activeListFilter
  ]);

  const selectedRestaurant = useMemo(
    () => ranked.find((r) => r.place_id === selectedId) || null,
    [ranked, selectedId]
  );

  const handleSaveVisit = (placeId, visitPayload) => {
    setVisitsByPlace((prev) => ({
      ...prev,
      [placeId]: visitPayload
    }));
  };

  const handleToggleList = (listName, placeId) => {
    setLists((prev) => {
      const current = prev[listName] || [];
      const exists = current.includes(placeId);
      return {
        ...prev,
        [listName]: exists ? current.filter((id) => id !== placeId) : [...current, placeId]
      };
    });
  };

  const handleCreateList = (listName, initialPlaceId) => {
    setLists((prev) => ({
      ...prev,
      [listName]: prev[listName]
        ? Array.from(new Set([...prev[listName], initialPlaceId]))
        : [initialPlaceId]
    }));
  };

  const activeApiKey = customApiKey || envApiKey;

  return (
    <div className="workspace">
      <aside className={`editorial-column ${mobileSheetExpanded ? 'is-expanded' : ''}`}>
        <button
          type="button"
          className="mobile-sheet-handle"
          onClick={() => setMobileSheetExpanded((v) => !v)}
        >
          {mobileSheetExpanded ? 'Ver mas mapa' : `Ver las ${ranked.length} casas seleccionadas`}
        </button>

        <header className="notebook-header">
          <div className="brand-line">
            <h1 className="brand-wordmark">Comanda</h1>
            <div className="city-switcher" role="navigation" aria-label="Seleccionar ciudad">
              {Object.keys(CITY_CENTERS).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`plain-tab ${city === c ? 'is-current' : ''}`}
                  onClick={() => handleCityChange(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="search-line">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar plato, cocina o casa (arroz, brasa, sin gluten...)"
              aria-label="Buscar plato, cocina o restaurante"
            />
          </div>

          <div className="criteria-row">
            {[
              { id: 'todos', label: 'Cualquier ticket' },
              { id: 'economico', label: 'Economico' },
              { id: 'medio', label: 'Medio' },
              { id: 'gourmet', label: 'Gourmet' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`plain-tab ${budgetFilter === item.id ? 'is-current' : ''}`}
                onClick={() => setBudgetFilter(item.id)}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              className={`plain-tab ${onlyOpen ? 'is-current' : ''}`}
              onClick={() => setOnlyOpen((v) => !v)}
            >
              Abiertos ahora
            </button>
          </div>

          <div className="lists-bar">
            <button
              type="button"
              className={`plain-tab ${activeListFilter === 'todas' ? 'is-current' : ''}`}
              onClick={() => setActiveListFilter('todas')}
            >
              Indice completo
            </button>
            <button
              type="button"
              className={`plain-tab ${activeListFilter === 'visitados' ? 'is-current' : ''}`}
              onClick={() => setActiveListFilter('visitados')}
            >
              Con mi nota ({Object.keys(visitsByPlace).length})
            </button>
            {Object.keys(lists).map((listName) => (
              <button
                key={listName}
                type="button"
                className={`plain-tab ${activeListFilter === listName ? 'is-current' : ''}`}
                onClick={() => setActiveListFilter(listName)}
              >
                {listName} ({lists[listName].length})
              </button>
            ))}
          </div>
        </header>

        {selectedRestaurant ? (
          <AnnotationSheet
            restaurant={selectedRestaurant}
            allRestaurants={activeCatalog}
            visitsByPlace={visitsByPlace}
            lists={lists}
            onClose={() => setSelectedId(null)}
            onSaveVisit={handleSaveVisit}
            onToggleList={handleToggleList}
            onCreateList={handleCreateList}
          />
        ) : (
          <main className="index-stream">
            <div className="stream-meta">
              <span>
                {loadingLive
                  ? `Actualizando casas en ${city}...`
                  : `${ranked.length} casas ordenadas segun tu criterio`}
              </span>
              <button type="button" className="text-action" onClick={handleUseRealGps}>
                {gpsStatus}
              </button>
            </div>

            {liveError && <p className="inline-error">{liveError}</p>}

            {ranked.length === 0 ? (
              <div className="empty-direction">
                <p>
                  Ninguna casa cumple estos filtros a la vez en {city}. Quita el filtro de horario o amplia el presupuesto para recuperar opciones cercanas.
                </p>
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    setQuery('');
                    setBudgetFilter('todos');
                    setOnlyOpen(false);
                    setActiveListFilter('todas');
                  }}
                >
                  Restablecer filtros de busqueda
                </button>
              </div>
            ) : (
              <ol className="restaurant-entries">
                {ranked.map((place) => (
                  <li
                    key={place.place_id}
                    className="entry-item"
                    onMouseEnter={() => setHoveredId(place.place_id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <button
                      type="button"
                      className="entry-trigger"
                      onClick={() => {
                        setSelectedId(place.place_id);
                        setMobileSheetExpanded(true);
                      }}
                    >
                      <span className="entry-score">{place.displayIndex}</span>
                      <div className="entry-body">
                        <div className="entry-heading-line">
                          <h2 className="entry-title">{place.name}</h2>
                          {place.visit && (
                            <span className="personal-mark">
                              Tu nota: {place.visit.score.toFixed(1).replace('.', ',')}
                            </span>
                          )}
                        </div>
                        <p className="entry-facts">
                          {place.category}, {place.avgTicket}
                          {place.walkingMinutes !== null && place.distanceKm <= 2.4
                            ? `, a ${place.walkingMinutes} min andando`
                            : `, en ${place.neighborhood}`}
                          {place.openNow ? ', abierto' : ', cerrado ahora'}
                        </p>
                        <p className="entry-reason">{place.reason}</p>
                        {place.visit && place.visit.comment && (
                          <p className="entry-personal-note">"{place.visit.comment}"</p>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ol>
            )}

            <footer className="notebook-footer">
              <div className="footer-status-row">
                <span className="source-caption">
                  {liveSourceActive ? 'Datos en vivo de Google Places' : 'Catalogo local activo'}
                </span>
                <button
                  type="button"
                  className="text-action"
                  onClick={() => setShowKeyInput((v) => !v)}
                >
                  {activeApiKey
                    ? 'Cartografia Google Maps activa'
                    : 'Conectar clave de mapa visual'}
                </button>
              </div>

              {showKeyInput && (
                <div className="api-key-box">
                  <input
                    type="password"
                    value={customApiKey}
                    onChange={(e) => setCustomApiKey(e.target.value.trim())}
                    placeholder="Pegar API Key de Maps JavaScript API..."
                    aria-label="Clave de Google Maps API"
                  />
                  {customApiKey && (
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setCustomApiKey('')}
                    >
                      Usar plano local
                    </button>
                  )}
                </div>
              )}
            </footer>
          </main>
        )}
      </aside>

      <section className="cartography-pane">
        <MapCanvas
          restaurants={ranked}
          selectedId={selectedId}
          hoveredId={hoveredId}
          onSelect={(id) => {
            setSelectedId(id);
            setMobileSheetExpanded(true);
          }}
          center={userCoords || CITY_CENTERS[city]}
          userCoords={userCoords}
          apiKey={activeApiKey}
        />
      </section>
    </div>
  );
}
