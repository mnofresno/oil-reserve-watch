import type { ReserveCountry } from '../types'

const numberFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const barrelFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

type BarrelCardProps = {
  country: ReserveCountry
  fillRatio: number
  selected?: boolean
  highlighted?: boolean
  onSelect?: () => void
}

export function BarrelCard({
  country,
  fillRatio,
  selected = false,
  highlighted = false,
  onSelect,
}: BarrelCardProps) {
  const className = [
    'barrelCard',
    selected ? 'isSelected' : '',
    highlighted ? 'isHighlighted' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button className={className} onClick={onSelect} type="button">
      <div className="barrelVisual">
        <div className="barrelBody">
          <div className="barrelFluid" style={{ height: `${Math.max(fillRatio, 0.08) * 100}%` }} />
          <span className="barrelBand bandTop" />
          <span className="barrelBand bandMid" />
          <span className="barrelBand bandBottom" />
        </div>
      </div>

      <div className="barrelInfo">
        <div className="barrelHeading">
          <strong>{country.name}</strong>
          <span>{country.iso3}</span>
        </div>

        <div className="barrelPrimary">
          {country.estimatedReserveMillionBarrels
            ? `${barrelFormatter.format(country.estimatedReserveMillionBarrels)} M bbl eq.`
            : 'Sin equivalencia'}
        </div>

        <div className="barrelMeta">
          <span>{country.coverageDays} d&iacute;as IEA</span>
          <span>{numberFormatter.format(country.consumptionMbpd)} Mb/d</span>
        </div>
      </div>
    </button>
  )
}
