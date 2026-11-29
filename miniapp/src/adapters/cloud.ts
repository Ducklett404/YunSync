import { runtimeConfig } from '../config/runtime'
import type { RecipeSearchQuery } from '../services/recipe-search'
import type {
  FestivalContentBundle,
  PantryRecipeMatch,
  RecipeTemplate,
  WeatherSnapshot,
  WellnessProfile,
  DailyCheckIn,
  PantrySession,
  SafetyDecision,
} from '../types/domain'

interface CloudCacheStatus {
  status: 'hit' | 'miss' | 'bypass'
  backend: 'redis' | 'memory'
  ttlSeconds?: number
}

interface CloudTodayResponse {
  requestId: string
  ruleVersion: string
  main: RecipeTemplate | null
  alternatives: RecipeTemplate[]
  seasonalContent?: FestivalContentBundle
  weather: WeatherSnapshot
  reasons: string[]
  degraded: string[]
  cache: CloudCacheStatus
}

interface CloudPantryResponse {
  requestId: string
  ruleVersion: string
  matches: PantryRecipeMatch[]
  filteredCount: number
  message: string
  degraded: string[]
  cache: CloudCacheStatus
}

export interface CloudNaturalResponse extends CloudTodayResponse {
  mode: 'today' | 'pantry'
  safety: Pick<SafetyDecision, 'blocked' | 'level' | 'message'>
  ai: { status: 'assisted' | 'rules_fallback' | 'not_called'; promptVersion: string }
  explanation?: string
  factors?: { weather: string; region: string; seasonal?: string | null; feelings: string[]; ingredients: string[] }
  message?: string
}

const reasonLabels: Record<string, string> = {
  seasonal_content: '命中今日节庆或节气内容包',
  safety_filtered: '已排除过敏和明确饮食限制冲突',
  weather_ranked: '实时天气参与排序',
  region_ranked: '地域标签参与排序',
  feeling_ranked: '当天受控体感标签参与排序',
  general_safe_content: '从当前可用审核库中选择通用候选',
  pantry_match: '现有食材和常用厨具参与匹配',
}

export class CloudHttpError extends Error {
  constructor(readonly status: number) {
    super(`云 API HTTP ${status}`)
  }
}

function requestCloud<T>(path: string, data?: Record<string, unknown>, timeout = runtimeConfig.cloudApiTimeoutMs, baseUrl = runtimeConfig.cloudApiBaseUrl): Promise<T> {
  if (!baseUrl) return Promise.reject(new Error('云 API 未配置'))
  return new Promise((resolve, reject) => {
    uni.request({
      url: `${baseUrl}${path}`,
      method: data ? 'POST' : 'GET',
      data,
      timeout,
      header: data ? { 'Content-Type': 'application/json' } : undefined,
      success: (response) => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new CloudHttpError(response.statusCode))
          return
        }
        resolve(response.data as T)
      },
      fail: reject,
    })
  })
}

export async function requestRecipeSearchTerms(text: string): Promise<RecipeSearchQuery | undefined> {
  const baseUrl = runtimeConfig.recipeSearchApiBaseUrl
  if (!baseUrl) return
  const result = await requestCloud<{ status: string; query: RecipeSearchQuery | null }>(
    '/v1/recipes/search-terms', { text }, runtimeConfig.cloudNaturalTimeoutMs, baseUrl,
  )
  if (result.status === 'assisted' && result.query) return result.query
}

function cityRegion(city: string): string {
  const regions: Record<string, string> = {
    北京: '华北', 杭州: '江南', 广州: '华南', 成都: '西南', 哈尔滨: '东北',
  }
  return regions[city] || '全国'
}

function assertTraceableRecipe(recipe: RecipeTemplate | null): void {
  if (!recipe) return
  if (runtimeConfig.dataMode === 'real' && (recipe.isDemo !== false || recipe.reviewStatus !== 'approved')) {
    throw new Error('这道在线食谱暂未开放')
  }
  if (!recipe.id || !recipe.source || !recipe.version || !recipe.reviewStatus) {
    throw new Error('云 API 返回了不可追溯的食谱')
  }
}

export function cloudApiEnabled(): boolean {
  return Boolean(runtimeConfig.cloudApiBaseUrl)
}

export async function requestCloudRecipe(recipeId: string, version?: string): Promise<RecipeTemplate> {
  const query = version ? `?version=${encodeURIComponent(version)}` : ''
  const response = await requestCloud<{ recipe: RecipeTemplate }>(`/v1/recipes/${encodeURIComponent(recipeId)}${query}`)
  const recipe = response?.recipe
  if (!recipe || recipe.id !== recipeId || !recipe.source || !recipe.version || !recipe.reviewStatus
    || !Array.isArray(recipe.ingredients) || !Array.isArray(recipe.steps) || !Array.isArray(recipe.tools)
    || !Array.isArray(recipe.substitutions) || !Array.isArray(recipe.allergens) || !Array.isArray(recipe.exclusions)) {
    throw new CloudHttpError(422)
  }
  assertTraceableRecipe(recipe)
  if (version && recipe.version !== version) throw new CloudHttpError(409)
  return recipe
}

export async function requestCloudToday(
  profile: WellnessProfile,
  checkIn: DailyCheckIn,
  date: string,
  recentRecipeIds: string[],
): Promise<CloudTodayResponse> {
  const response = await requestCloud<CloudTodayResponse>('/v1/recommendations/today', {
    city: profile.city,
    region: cityRegion(profile.city),
    date,
    feelings: checkIn.feelings,
    allergies: profile.allergens,
    dietaryRestrictions: profile.doctorDietRestrictions,
    preferences: profile.preferences,
    constitutionTags: profile.constitutionReference?.recommendationTags || [],
    recentRecipeIds,
  })
  if (runtimeConfig.dataMode === 'real' && (response.weather?.isDemo || response.seasonalContent?.isDemo)) {
    throw new Error('在线内容暂不可用')
  }
  assertTraceableRecipe(response.main)
  response.alternatives.forEach(assertTraceableRecipe)
  return {
    ...response,
    reasons: response.reasons.map(reason => reasonLabels[reason] || reason),
  }
}

export async function requestCloudNatural(
  text: string,
  profile: WellnessProfile,
  date: string,
  recentRecipeIds: string[],
): Promise<CloudNaturalResponse> {
  const response = await requestCloud<CloudNaturalResponse>('/v1/recommendations/natural', {
    text,
    city: profile.city,
    region: cityRegion(profile.city),
    date,
    allergies: profile.allergens,
    dietaryRestrictions: profile.doctorDietRestrictions,
    preferences: profile.preferences,
    constitutionTags: profile.constitutionReference?.recommendationTags || [],
    recentRecipeIds,
    serviceScope: profile.serviceScope,
    hasMedicalConditions: profile.medicalConditions.length > 0,
    hasMedications: profile.medications.length > 0,
  }, runtimeConfig.cloudNaturalTimeoutMs)
  if (response.safety?.blocked) return response
  if (runtimeConfig.dataMode === 'real' && (response.weather?.isDemo || response.seasonalContent?.isDemo)) {
    throw new Error('在线内容暂不可用')
  }
  assertTraceableRecipe(response.main)
  response.alternatives.forEach(assertTraceableRecipe)
  return { ...response, reasons: (response.reasons || []).map(reason => reasonLabels[reason] || reason) }
}

export async function requestCloudPantry(
  session: PantrySession,
  profile: WellnessProfile,
): Promise<CloudPantryResponse> {
  const response = await requestCloud<CloudPantryResponse>('/v1/recommendations/pantry', {
    ingredients: session.ingredients,
    tools: session.tools,
    maxMinutes: session.maxMinutes,
    targetServings: session.targetServings,
    maxAdditionalIngredients: session.maxAdditionalIngredients,
    allergies: profile.allergens,
    dietaryRestrictions: profile.doctorDietRestrictions,
  })
  response.matches.forEach(item => assertTraceableRecipe(item.recipe))
  return response
}
