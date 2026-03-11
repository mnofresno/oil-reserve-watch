# Oil Reserve Watch

Dashboard de reservas estrat&eacute;gicas de petr&oacute;leo con datos reales.

## Qu&eacute; muestra

- Cobertura de reservas por pa&iacute;s usando IEA en d&iacute;as de importaciones netas.
- Consumo mundial y nacional usando EIA.
- Conversi&oacute;n visual a millones de barriles equivalentes para comparar escala.
- Mapa mundial y tarjetas con barrilitos verticales.

## Stack

- React + Vite
- Node + Express
- Playwright para refrescar datos de EIA en segundo plano
- TopoJSON + d3-geo para el mapa

## Desarrollo

```bash
npm install
npm run dev
```

Frontend: `http://localhost:5173`

Backend: `http://localhost:4177`

## Notas de datos

- El dato oficial fuerte de reservas viene de IEA y se expresa en d&iacute;as.
- Los millones de barriles equivalentes son una estimaci&oacute;n visual:
  `dias IEA x consumo EIA en Mb/d`.
- El backend responde r&aacute;pido con un snapshot cacheado y refresca las fuentes en segundo plano.
