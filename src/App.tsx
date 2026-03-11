import {
  startTransition,
  useEffect,
  useEffectEvent,
  useState,
} from 'react'
import './App.css'
import { BarrelCard } from './components/BarrelCard'
import { WorldReserveMap } from './components/WorldReserveMap'
import type { DashboardSnapshot, ReserveCountry } from './types'

const numberFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const barrelFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function formatMonth(value: string) {
  const [year, month] = value.split('-')
  return new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(Number(year), Number(month) - 1, 1))
}

function computeFillMax(countries: ReserveCountry[]) {
  return countries.reduce((max, country) => {
    return Math.max(max, country.estimatedReserveMillionBarrels ?? 0)
  }, 0)
}

function App() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedIso3, setSelectedIso3] = useState<string | null>(null)

  const loadSnapshot = useEffectEvent(async (manualRefresh = false) => {
    if (manualRefresh) {
      setRefreshing(true)
    }

    try {
      const response = await fetch('/api/dashboard')

      if (!response.ok) {
        throw new Error(`backend responded ${response.status}`)
      }

      const payload = (await response.json()) as DashboardSnapshot

      startTransition(() => {
        setSnapshot(payload)
        setError(null)
        setSelectedIso3((current) => current ?? payload.countries[0]?.iso3 ?? null)
      })
    } catch (fetchError) {
      const message =
        fetchError instanceof Error
          ? fetchError.message
          : 'No pude traer los datos del backend.'

      setError(message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  })

  useEffect(() => {
    void loadSnapshot(false)

    const timer = window.setInterval(() => {
      void loadSnapshot(false)
    }, 1000 * 60 * 15)

    return () => {
      window.clearInterval(timer)
    }
  }, [loadSnapshot])

  const countries = snapshot?.countries ?? []
  const selectedCountry =
    countries.find((country) => country.iso3 === selectedIso3) ?? countries[0] ?? null
  const fillMax = computeFillMax(countries)
  const combinedEquivalent = countries.reduce((sum, country) => {
    return sum + (country.estimatedReserveMillionBarrels ?? 0)
  }, 0)

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>Strategic Oil Reserve Watch</h1>
          <p>
            IEA publica la cobertura de reservas en d&iacute;as de importaciones netas.
            EIA aporta el consumo m&aacute;s reciente para convertirlo en barriles
            equivalentes a un ritmo de uso real.
          </p>
        </div>

        <button
          className="refreshButton"
          onClick={() => {
            void loadSnapshot(true)
          }}
          disabled={refreshing}
        >
          {refreshing ? 'Actualizando...' : 'Actualizar'}
        </button>
      </header>

      {snapshot?.meta?.mode === 'cached' ? (
        <section className="statePanel">
          <strong>Mostrando snapshot cacheado.</strong>
          <p>
            La pantalla ya carga con datos guardados y el backend refresca las
            fuentes oficiales en segundo plano.
          </p>
        </section>
      ) : null}

      {loading && !snapshot ? (
        <section className="statePanel">
          <strong>Cargando fuentes oficiales...</strong>
          <p>Esto tarda un poco porque el backend consulta IEA y EIA.</p>
        </section>
      ) : null}

      {error ? (
        <section className="statePanel errorPanel">
          <strong>No pude cargar el tablero.</strong>
          <p>{error}</p>
        </section>
      ) : null}

      {snapshot ? (
        <>
          <section className="summaryGrid">
            <article className="summaryCard">
              <span className="summaryLabel">Consumo mundial</span>
              <strong className="summaryValue">
                {numberFormatter.format(snapshot.worldConsumption.mbpd)} Mb/d
              </strong>
              <p>
                &Uacute;ltimo anual oficial de EIA: {snapshot.worldConsumption.year}
              </p>
            </article>

            <article className="summaryCard">
              <span className="summaryLabel">Cobertura agregada</span>
              <strong className="summaryValue">
                {barrelFormatter.format(combinedEquivalent)} M bbl eq.
              </strong>
              <p>
                Suma de barriles equivalentes al ritmo de consumo actual de los
                pa&iacute;ses relevados.
              </p>
            </article>

            <article className="summaryCard">
              <span className="summaryLabel">IEA m&aacute;s reciente</span>
              <strong className="summaryValue">
                {formatMonth(snapshot.latestIeaMonth)}
              </strong>
              <p>Actualizado: {formatShortDate(snapshot.generatedAt)}</p>
            </article>

            <article className="summaryCard">
              <span className="summaryLabel">Pa&iacute;ses en el mapa</span>
              <strong className="summaryValue">{snapshot.countries.length}</strong>
              <p>
                Econom&iacute;as grandes con cobertura mensual publicada por IEA.
              </p>
            </article>
          </section>

          <section className="mainGrid">
            <article className="panel mapPanel">
              <div className="panelHeader">
                <div>
                  <h2>Mapa</h2>
                  <p>
                    Cada marcador refleja barriles equivalentes cubiertos. El texto
                    visible dentro del marcador sigue siendo el dato oficial de IEA
                    en d&iacute;as.
                  </p>
                </div>
              </div>

              <WorldReserveMap
                countries={countries}
                selectedIso3={selectedCountry?.iso3 ?? null}
                onSelect={setSelectedIso3}
              />
            </article>

            <aside className="panel detailPanel">
              {selectedCountry ? (
                <>
                  <div className="panelHeader">
                    <div>
                      <h2>{selectedCountry.name}</h2>
                      <p>{selectedCountry.iso3}</p>
                    </div>
                  </div>

                  <div className="detailBarrel">
                    <BarrelCard
                      country={selectedCountry}
                      fillRatio={
                        fillMax > 0 && selectedCountry.estimatedReserveMillionBarrels
                          ? selectedCountry.estimatedReserveMillionBarrels / fillMax
                          : 0
                      }
                      highlighted
                    />
                  </div>

                  <dl className="detailStats">
                    <div>
                      <dt>Reserva equivalente</dt>
                      <dd>
                        {selectedCountry.estimatedReserveMillionBarrels
                          ? `${barrelFormatter.format(
                              selectedCountry.estimatedReserveMillionBarrels,
                            )} M bbl eq.`
                          : 'Sin estimaci&oacute;n'}
                      </dd>
                    </div>
                    <div>
                      <dt>D&iacute;as IEA</dt>
                      <dd>{selectedCountry.coverageDays} d&iacute;as</dd>
                    </div>
                    <div>
                      <dt>Consumo EIA</dt>
                      <dd>
                        {numberFormatter.format(selectedCountry.consumptionMbpd)} Mb/d
                      </dd>
                    </div>
                    <div>
                      <dt>Stock p&uacute;blico</dt>
                      <dd>{selectedCountry.publicDays} d&iacute;as</dd>
                    </div>
                    <div>
                      <dt>Stock industrial</dt>
                      <dd>{selectedCountry.industryDays} d&iacute;as</dd>
                    </div>
                    <div>
                      <dt>Base EIA</dt>
                      <dd>{selectedCountry.consumptionYear}</dd>
                    </div>
                  </dl>

                  <div className="methodCard">
                    <h3>Metodolog&iacute;a</h3>
                    <p>{snapshot.methodology.summary}</p>
                    <p>{snapshot.methodology.equivalentBarrels}</p>
                  </div>
                </>
              ) : null}
            </aside>
          </section>

          <section className="panel">
            <div className="panelHeader">
              <div>
                <h2>Barriles</h2>
                <p>
                  Cada barrilito muestra el peso relativo dentro del conjunto
                  relevado. Los n&uacute;meros grandes son millones de barriles
                  equivalentes.
                </p>
              </div>
            </div>

            <div className="barrelGrid">
              {countries.map((country) => (
                <BarrelCard
                  key={country.iso3}
                  country={country}
                  fillRatio={
                    fillMax > 0 && country.estimatedReserveMillionBarrels
                      ? country.estimatedReserveMillionBarrels / fillMax
                      : 0
                  }
                  selected={country.iso3 === selectedCountry?.iso3}
                  onSelect={() => setSelectedIso3(country.iso3)}
                />
              ))}
            </div>
          </section>

          <section className="sourceRow">
            <div className="sourceCard">
              <h3>Fuente IEA</h3>
              <p>
                Oil Stocks of IEA Countries, cobertura mensual en d&iacute;as de
                importaciones netas.
              </p>
            </div>
            <div className="sourceCard">
              <h3>Fuente EIA</h3>
              <p>
                International Energy Statistics, consumo anual de petroleum and
                other liquids.
              </p>
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}

export default App
