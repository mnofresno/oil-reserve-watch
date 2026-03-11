export interface ReserveCountry {
  iso3: string
  name: string
  latitude: number
  longitude: number
  coverageDays: number
  industryDays: number
  publicDays: number
  abroadPublicDays: number
  coverageMonth: string
  consumptionMbpd: number
  consumptionYear: number
  estimatedReserveMillionBarrels: number | null
}

export interface DashboardSnapshot {
  generatedAt: string
  latestIeaMonth: string
  meta?: {
    mode: string
    refreshing: boolean
  }
  worldConsumption: {
    mbpd: number
    year: number
  }
  methodology: {
    summary: string
    equivalentBarrels: string
  }
  countries: ReserveCountry[]
}
