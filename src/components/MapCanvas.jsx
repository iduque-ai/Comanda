import React, { useEffect, useRef, useState } from 'react';

export default function MapCanvas({
  restaurants,
  selectedId,
  hoveredId,
  onSelect,
  center,
  userCoords,
  apiKey
}) {
  const googleContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const [googleReady, setGoogleReady] = useState(false);
  const [googleError, setGoogleError] = useState('');

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const dragRef = useRef(null);

  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, [center.lat, center.lng]);

  useEffect(() => {
    if (!apiKey) {
      setGoogleReady(false);
      setGoogleError('');
      return;
    }

    if (window.google && window.google.maps) {
      setGoogleReady(true);
      return;
    }

    const existing = document.getElementById('comanda-gmaps-script');
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.id = 'comanda-gmaps-script';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.onload = () => {
      setGoogleError('');
      setGoogleReady(true);
    };
    script.onerror = () => {
      setGoogleReady(false);
      setGoogleError('Revisa la clave de Maps JavaScript API o autoriza tu dominio .vercel.app.');
    };
    document.head.appendChild(script);
  }, [apiKey]);

  useEffect(() => {
    if (!googleReady || !apiKey || !googleContainerRef.current) return;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new window.google.maps.Map(googleContainerRef.current, {
        center,
        zoom: 14,
        disableDefaultUI: true,
        zoomControl: true,
        styles: [
          { elementType: 'geometry', stylers: [{ color: '#eceee8' }] },
          { elementType: 'labels.text.fill', stylers: [{ color: '#5c6660' }] },
          { elementType: 'labels.text.stroke', stylers: [{ color: '#f4f5f0' }] },
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
          { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d7e0dc' }] }
        ]
      });
    } else {
      mapInstanceRef.current.panTo(center);
    }

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = restaurants.map((place) => {
      const isActive = place.place_id === selectedId || place.place_id === hoveredId;
      const marker = new window.google.maps.Marker({
        position: { lat: place.lat, lng: place.lng },
        map: mapInstanceRef.current,
        title: place.name,
        label: {
          text: String(place.displayIndex),
          color: isActive || place.visit ? '#FFFFFF' : '#19221E',
          fontFamily: 'Instrument Serif, Georgia, serif',
          fontSize: '15px'
        },
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: isActive ? 20 : 17,
          fillColor: isActive ? '#C83E2B' : place.visit ? '#19221E' : '#FFFFFF',
          fillOpacity: 1,
          strokeColor: isActive ? '#C83E2B' : '#19221E',
          strokeWeight: 1.5
        }
      });
      marker.addListener('click', () => onSelect(place.place_id));
      return marker;
    });
  }, [googleReady, apiKey, restaurants, selectedId, hoveredId, center, onSelect]);

  if (apiKey && googleReady && !googleError) {
    return <div ref={googleContainerRef} className="map-surface" aria-label="Mapa de restaurantes" />;
  }

  const projectPoint = (lat, lng) => {
    const scale = 1150 * zoom;
    const dx = (lng - center.lng) * Math.cos((center.lat * Math.PI) / 180) * scale;
    const dy = (center.lat - lat) * scale;
    return {
      left: `calc(50% + ${dx + pan.x}px)`,
      top: `calc(50% + ${dy + pan.y}px)`
    };
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    dragRef.current = { startX: e.clientX - pan.x, startY: e.clientY - pan.y };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    setPan({
      x: e.clientX - dragRef.current.startX,
      y: e.clientY - dragRef.current.startY
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const userProjected = userCoords ? projectPoint(userCoords.lat, userCoords.lng) : null;
  const walkRadiusPx = 1.5 * 14.5 * zoom;

  return (
    <div
      className="map-surface map-vector"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      role="region"
      aria-label="Plano interactivo de restaurantes"
    >
      <svg className="map-streets" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g
          transform={`translate(${pan.x * 0.45} ${pan.y * 0.45}) scale(${zoom})`}
          style={{ transformOrigin: '400px 400px' }}
        >
          <path d="M-100 220 L900 180 M-100 410 L900 435 M-100 610 L900 575" stroke="#FFFFFF" strokeWidth="14" fill="none" />
          <path d="M180 -100 L230 900 M430 -100 L395 900 M650 -100 L690 900" stroke="#FFFFFF" strokeWidth="12" fill="none" />
          <path d="M40 -60 Q410 380 820 790" stroke="#FFFFFF" strokeWidth="18" fill="none" />
          <path d="M-40 520 Q340 470 860 280" stroke="#E5EAE6" strokeWidth="26" fill="none" />
        </g>
      </svg>

      {userProjected && (
        <div
          className="walk-halo"
          style={{
            left: userProjected.left,
            top: userProjected.top,
            width: `${walkRadiusPx * 2}px`,
            height: `${walkRadiusPx * 2}px`
          }}
          title="Radio de 1,5 km a pie"
        >
          <span className="user-dot" />
        </div>
      )}

      {restaurants.map((place) => {
        const pos = projectPoint(place.lat, place.lng);
        const isActive = place.place_id === selectedId || place.place_id === hoveredId;
        const isVisited = Boolean(place.visit);

        return (
          <button
            key={place.place_id}
            type="button"
            className={`map-stamp ${isActive ? 'is-active' : ''} ${isVisited ? 'is-visited' : ''}`}
            style={pos}
            onClick={() => onSelect(place.place_id)}
            aria-label={`${place.name}, indice ${place.displayIndex}`}
          >
            <span className="stamp-index">{place.displayIndex}</span>
            <span className="stamp-name">{place.name}</span>
          </button>
        );
      })}

      {googleError && <p className="map-notice">{googleError}</p>}

      <div className="map-zoom-controls">
        <button type="button" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.25).toFixed(2)))} aria-label="Acercar plano">
          +
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.25).toFixed(2)))} aria-label="Alejar plano">
          -
        </button>
      </div>
    </div>
  );
}
