import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { useEffect, useState } from 'react'
import { feature } from 'topojson-client'
import type { FeatureCollection } from 'geojson'
import type { ReserveCountry } from '../types'

type WorldTopology = {
  objects: {
    countries: unknown
  }
}

type WorldReserveMapProps = {
  countries: ReserveCountry[]
  selectedIso3: string | null
  onSelect: (iso3: string) => void
}

const WIDTH = 960
const HEIGHT = 500

function markerRadius(value: number | null, maxValue: number) {
  if (!value || maxValue <= 0) {
    return 7
  }

  return 8 + (value / maxValue) * 16
}

export function WorldReserveMap({
  countries,
  selectedIso3,
  onSelect,
}: WorldReserveMapProps) {
  const [mapData, setMapData] = useState<FeatureCollection | null>(null)

  useEffect(() => {
    let cancelled = false

    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then((response) => response.json() as Promise<WorldTopology>)
      .then((topology) => {
        if (cancelled) {
          return
        }

        const collection = feature(
          topology as never,
          topology.objects.countries as never,
        ) as unknown as FeatureCollection
        setMapData(collection)
      })
      .catch(() => {
        if (!cancelled) {
          setMapData(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  if (!mapData) {
    return <div className="mapFallback">Cargando mapa...</div>
  }

  const projection = geoNaturalEarth1().fitSize([WIDTH, HEIGHT], mapData)
  const pathBuilder = geoPath(projection)
  const maxEquivalent = countries.reduce((max, country) => {
    return Math.max(max, country.estimatedReserveMillionBarrels ?? 0)
  }, 0)

  return (
    <svg className="worldMap" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img">
      <title>Mapa de reservas estrat&eacute;gicas de petr&oacute;leo</title>
      <rect width={WIDTH} height={HEIGHT} fill="var(--map-sea)" rx="16" />

      {mapData.features.map((countryFeature, index) => (
        <path
          key={`land-${index}`}
          d={pathBuilder(countryFeature) ?? ''}
          fill="var(--map-land)"
          stroke="var(--map-stroke)"
          strokeWidth={0.6}
        />
      ))}

      {countries.map((country) => {
        const point = projection([country.longitude, country.latitude])

        if (!point) {
          return null
        }

        const isSelected = selectedIso3 === country.iso3
        const radius = markerRadius(country.estimatedReserveMillionBarrels, maxEquivalent)

        return (
          <g
            className={`marker ${isSelected ? 'isSelected' : ''}`}
            key={country.iso3}
            onClick={() => onSelect(country.iso3)}
          >
            <circle cx={point[0]} cy={point[1]} r={radius + 4} className="markerHalo" />
            <circle cx={point[0]} cy={point[1]} r={radius} className="markerCore" />
            <text x={point[0]} y={point[1] - radius - 8} textAnchor="middle">
              {country.iso3}
            </text>
            <text x={point[0]} y={point[1] + 4} textAnchor="middle" className="markerDays">
              {country.coverageDays}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
