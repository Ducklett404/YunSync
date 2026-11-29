function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

const environment = import.meta.env || {}
const dataMode = environment.VITE_DATA_MODE === 'demo' && import.meta.env?.VITE_YUNSYNC_PLATFORM !== 'mp-weixin' ? 'demo' as const : 'real' as const
const cloudApiTimeoutMs = positiveNumber(environment.VITE_YUNSYNC_API_TIMEOUT_MS, 5000)

export const runtimeConfig = {
  dataMode,
  cloudApiBaseUrl: (environment.VITE_YUNSYNC_API_BASE_URL || '').trim().replace(/\/$/, ''),
  recipeSearchApiBaseUrl: (environment.VITE_YUNSYNC_SEARCH_API_BASE_URL || '').trim().replace(/\/$/, ''),
  cloudApiTimeoutMs,
  cookbookTimeoutMs: positiveNumber(environment.VITE_YUNSYNC_COOKBOOK_TIMEOUT_MS, 60000),
  cloudNaturalTimeoutMs: positiveNumber(environment.VITE_YUNSYNC_NATURAL_TIMEOUT_MS, cloudApiTimeoutMs),
  weatherEndpoint: (environment.VITE_YUNSYNC_WEATHER_ENDPOINT || '').trim(),
  weatherProvider: (environment.VITE_YUNSYNC_WEATHER_PROVIDER || '').trim(),
  weatherTimeoutMs: positiveNumber(environment.VITE_YUNSYNC_WEATHER_TIMEOUT_MS, 4000),
  weatherCacheTtlMs: positiveNumber(environment.VITE_YUNSYNC_WEATHER_CACHE_MINUTES, 30) * 60 * 1000,
  weatherStaleTtlMs: positiveNumber(environment.VITE_YUNSYNC_WEATHER_STALE_HOURS, 6) * 60 * 60 * 1000,
  legalEntity: (environment.VITE_YUNSYNC_LEGAL_ENTITY || '').trim(),
  privacyContact: (environment.VITE_YUNSYNC_PRIVACY_CONTACT || '').trim(),
  privacyNoticeVersion: (environment.VITE_YUNSYNC_PRIVACY_NOTICE_VERSION || '').trim(),
  surveyEnabled: environment.VITE_YUNSYNC_SURVEY_ENABLED === 'true',
}
