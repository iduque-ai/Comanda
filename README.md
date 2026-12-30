# Comanda (edicion Vercel + Google Places API New)

Aplicacion web progresiva (PWA) lista para desplegar en **Vercel** con Serverless Function en `/api/places` para consultar **Google Places API (New)** sin exponer tu clave de servidor en el navegador.

## Despliegue rapido en Vercel

1. Importa este repositorio en [vercel.com/new](https://vercel.com/new). Vercel detecta **Vite** automaticamente.
2. En **Environment Variables** del proyecto de Vercel, anade:
   - `GOOGLE_PLACES_API_KEY`: clave privada con **Places API (New)** habilitada en Google Cloud Console (usada solo por `/api/places.js`).
   - `VITE_GOOGLE_MAPS_API_KEY` *(opcional)*: clave publica restringida por HTTP Referrer (`https://*.vercel.app/*`) con **Maps JavaScript API** habilitada para pintar el callejero oficial de Google Maps.
3. Pulsa **Deploy**.

## Desarrollo local con Serverless Functions

```bash
npm install
npx vercel dev
```