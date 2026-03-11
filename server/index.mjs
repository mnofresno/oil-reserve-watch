import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = 4177
const CACHE_TTL_MS = 1000 * 60 * 60 * 6
const BOOTSTRAP_PATH = path.resolve(__dirname, './snapshot.bootstrap.json')

const COUNTRIES = [
  { iso3: 'JPN', name: 'Japan', ieaName: 'Japan', latitude: 36.2048, longitude: 138.2529 },
  { iso3: 'DEU', name: 'Germany', ieaName: 'Germany', latitude: 51.1657, longitude: 10.4515 },
  { iso3: 'KOR', name: 'South Korea', ieaName: 'Korea', latitude: 35.9078, longitude: 127.7669 },
  { iso3: 'FRA', name: 'France', ieaName: 'France', latitude: 46.2276, longitude: 2.2137 },
  { iso3: 'ITA', name: 'Italy', ieaName: 'Italy', latitude: 41.8719, longitude: 12.5674 },
  { iso3: 'ESP', name: 'Spain', ieaName: 'Spain', latitude: 40.4637, longitude: -3.7492 },
  { iso3: 'GBR', name: 'United Kingdom', ieaName: 'United Kingdom', latitude: 55.3781, longitude: -3.436 },
  { iso3: 'POL', name: 'Poland', ieaName: 'Poland', latitude: 51.9194, longitude: 19.1451 },
  { iso3: 'AUS', name: 'Australia', ieaName: 'Australia', latitude: -25.2744, longitude: 133.7751 },
  { iso3: 'NLD', name: 'Netherlands', ieaName: 'Netherlands', latitude: 52.1326, longitude: 5.2913 },
]

let browserPromise
const bootstrapSnapshot = JSON.parse(fs.readFileSync(BOOTSTRAP_PATH, 'utf8'))
let cacheState = {
  expiresAt: Date.now() + CACHE_TTL_MS,
  promise: null,
  data: bootstrapSnapshot,
}

function cacheSnapshot(snapshot) {
  cacheState.data = snapshot
  cacheState.expiresAt = Date.now() + CACHE_TTL_MS
  return snapshot
}

function parseGridNumber(rawValue) {
  if (!rawValue) {
    return null
  }

  const normalized = rawValue.replace(/\s+/g, ' ').trim()

  if (normalized === '(s)') {
    return 0
  }

  const value = Number(normalized.replace(/,/g, ''))
  return Number.isFinite(value) ? value : null
}

function parseIeaValue(rawValue) {
  if (typeof rawValue !== 'string') {
    return null
  }

  const normalized = rawValue.trim()

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return null
  }

  return Number(normalized)
}

function formatYearMonth(yearMonth) {
  const raw = String(yearMonth)
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}`
}

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      headless: true,
      channel: 'chrome',
      args: ['--disable-dev-shm-usage'],
    })
  }

  return browserPromise
}

async function scrapeConsumptionSeries(pageUrl, regionName) {
  const browser = await getBrowser()
  const page = await browser.newPage()

  try {
    await page.route('**/*', (route) => {
      const resourceType = route.request().resourceType()

      if (resourceType === 'image' || resourceType === 'font' || resourceType === 'media') {
        route.abort()
        return
      }

      route.continue()
    })

    await page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(6000)
    await page.waitForSelector('[role="grid"]', { timeout: 60000 })

    const payload = await page.evaluate((targetRegion) => {
      const clean = (value) => value.replace(/\s+/g, ' ').trim()
      const rowgroups = Array.from(document.querySelectorAll('[role="rowgroup"]'))
      const years = rowgroups[0]
        ? Array.from(rowgroups[0].querySelectorAll('[role="columnheader"]'))
            .map((header) => clean(header.textContent || ''))
            .filter((value) => /^\d{4}$/.test(value))
        : []

      const labelRows = rowgroups[1]
        ? Array.from(rowgroups[1].querySelectorAll('[role="row"]')).map((row) =>
            clean(row.textContent || ''),
          )
        : []

      const valueRows = rowgroups[2]
        ? Array.from(rowgroups[2].querySelectorAll('[role="row"]')).map((row) =>
            Array.from(row.querySelectorAll('[role="gridcell"]')).map((cell) =>
              clean(cell.textContent || ''),
            ),
          )
        : []

      let region = ''
      let selectedValues = []

      labelRows.forEach((label, index) => {
        if (!label) {
          return
        }

        if (!label.includes('(')) {
          region = label
          return
        }

        if (region === targetRegion && label === 'Consumption (Mb/d)') {
          selectedValues = valueRows[index] || []
        }
      })

      return {
        years,
        values: selectedValues,
      }
    }, regionName)

    const latestIndex = payload.values.length - 1
    const latestValue = parseGridNumber(payload.values[latestIndex])
    const latestYear = Number(payload.years[latestIndex])

    if (latestValue === null || !Number.isFinite(latestYear)) {
      throw new Error(`No pude extraer consumo para ${regionName}`)
    }

    return {
      year: latestYear,
      mbpd: latestValue / 1000,
    }
  } finally {
    await page.close()
  }
}

async function fetchIeaCoverage(countryName) {
  const response = await fetch(
    `https://api.iea.org/netimports?country=${encodeURIComponent(countryName)}`,
  )

  if (!response.ok) {
    throw new Error(`IEA devolvio ${response.status} para ${countryName}`)
  }

  const records = await response.json()
  const latestRecord = records.at(-1)

  if (!latestRecord) {
    throw new Error(`IEA no devolvio datos para ${countryName}`)
  }

  const coverageDays = parseIeaValue(latestRecord.total)
  const publicDays = parseIeaValue(latestRecord.publicData) ?? 0
  const industryDays = parseIeaValue(latestRecord.industry) ?? 0
  const abroadPublicDays = parseIeaValue(latestRecord.abroadPublic) ?? 0

  if (coverageDays === null) {
    throw new Error(`IEA no devolvio un valor numerico util para ${countryName}`)
  }

  return {
    coverageDays,
    publicDays,
    industryDays,
    abroadPublicDays,
    coverageMonth: formatYearMonth(latestRecord.yearMonth),
  }
}

async function buildCountryRecord(country) {
  const [ieaCoverage, consumption] = await Promise.all([
    fetchIeaCoverage(country.ieaName),
    scrapeConsumptionSeries(
      `https://www.eia.gov/international/data/country/${country.iso3}/petroleum-and-other-liquids/annual-refined-petroleum-products-consumption`,
      country.name,
    ),
  ])

  return {
    iso3: country.iso3,
    name: country.name,
    latitude: country.latitude,
    longitude: country.longitude,
    coverageDays: ieaCoverage.coverageDays,
    publicDays: ieaCoverage.publicDays,
    industryDays: ieaCoverage.industryDays,
    abroadPublicDays: ieaCoverage.abroadPublicDays,
    coverageMonth: ieaCoverage.coverageMonth,
    consumptionMbpd: consumption.mbpd,
    consumptionYear: consumption.year,
    estimatedReserveMillionBarrels: ieaCoverage.coverageDays * consumption.mbpd,
  }
}

function getBootstrapCountry(iso3) {
  return bootstrapSnapshot.countries.find((country) => country.iso3 === iso3) ?? null
}

async function buildCountryRecordSafe(country) {
  try {
    return await buildCountryRecord(country)
  } catch (error) {
    console.error(`country refresh failed for ${country.iso3}`, error)
    return getBootstrapCountry(country.iso3)
  }
}

async function buildSnapshot() {
  let worldConsumption = bootstrapSnapshot.worldConsumption

  try {
    worldConsumption = await scrapeConsumptionSeries(
      'https://www.eia.gov/international/data/world/petroleum-and-other-liquids/annual-refined-petroleum-products-consumption',
      'World',
    )
  } catch (error) {
    console.error('world refresh failed', error)
  }

  const countryRecords = []

  for (const country of COUNTRIES) {
    const refreshedCountry = await buildCountryRecordSafe(country)

    if (refreshedCountry) {
      countryRecords.push(refreshedCountry)
    }
  }
  const countries = [...countryRecords].sort((left, right) => {
    return (right.estimatedReserveMillionBarrels ?? 0) - (left.estimatedReserveMillionBarrels ?? 0)
  })

  return {
    generatedAt: new Date().toISOString(),
    latestIeaMonth: countries[0]?.coverageMonth ?? '',
    worldConsumption,
    methodology: {
      summary:
        'El dato oficial de IEA esta en dias de cobertura sobre importaciones netas. Ese es el numero duro que mantiene el tablero.',
      equivalentBarrels:
        'Los millones de barriles equivalentes se calculan como dias IEA x consumo nacional EIA en Mb/d. Sirven para comparar magnitudes de manera visual, no reemplazan la definicion legal de stock de emergencia.',
    },
    countries,
  }
}

async function getSnapshot() {
  const now = Date.now()

  if (cacheState.data && cacheState.expiresAt > now) {
    return cacheState.data
  }

  if (!cacheState.promise) {
    cacheState.promise = buildSnapshot()
      .then(cacheSnapshot)
      .finally(() => {
        cacheState.promise = null
      })
  }

  return cacheState.promise
}

function refreshSnapshotInBackground() {
  if (cacheState.promise) {
    return cacheState.promise
  }

  cacheState.promise = buildSnapshot()
    .then((snapshot) => {
      cacheSnapshot(snapshot)
      fs.writeFileSync(BOOTSTRAP_PATH, `${JSON.stringify(snapshot, null, 2)}\n`)
      return snapshot
    })
    .catch((error) => {
      console.error('background refresh failed', error)
      return cacheState.data
    })
    .finally(() => {
      cacheState.promise = null
    })

  return cacheState.promise
}

app.get('/api/health', (_request, response) => {
  response.json({ ok: true })
})

app.get('/api/dashboard', async (_request, response) => {
  try {
    if (cacheState.data) {
      if (cacheState.expiresAt <= Date.now()) {
        void refreshSnapshotInBackground()
      }

      response.json({
        ...cacheState.data,
        meta: {
          mode: 'cached',
          refreshing: Boolean(cacheState.promise),
        },
      })
      return
    }

    const snapshot = await getSnapshot()
    response.json(snapshot)
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : 'No pude construir el tablero.',
    })
  }
})

const distPath = path.resolve(__dirname, '../dist')
app.use(express.static(distPath))

app.listen(PORT, () => {
  console.log(`oil-reserve-watch backend listening on http://localhost:${PORT}`)
  void refreshSnapshotInBackground()
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    if (browserPromise) {
      const browser = await browserPromise
      await browser.close()
    }

    process.exit(0)
  })
}
