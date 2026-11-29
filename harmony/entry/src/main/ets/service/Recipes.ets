import { common } from '@kit.AbilityKit'
import { http } from '@kit.NetworkKit'
import { fileIo as fs } from '@kit.CoreFileKit'
import { formBindingData, formProvider } from '@kit.FormKit'
import { periodFor } from './SolarTerms'

export class CardData {
  day: string = ''
  period: string = '今日食谱'
  title: string = '点此连接云循'
  info: string = '使用香橙派的服务地址'
  recipeId: string = ''
  version: string = ''
}

export interface Ingredient { name: string; amount: string }
interface Step { order: number; action: string; doneWhen?: string }
export interface Recipe {
  id: string
  version: string
  name: string
  minutes: number
  servings: number
  ingredients: Ingredient[]
  steps: Step[]
  allergens: string[]
  exclusions: string[]
  sourceNote: string
  isDemo: boolean
}
interface SeasonalContent { name: string; kind: string }
interface Recommendation { main: Recipe | null; seasonalContent: SeasonalContent | null }
interface Detail { recipe: Recipe }
interface TodayRequest { city: string; date: string }
export interface Settings { api: string; card: CardData }

export function loadSettings(ctx: common.Context): Settings {
  const path = ctx.filesDir + '/today-recipe.json'
  if (fs.accessSync(path)) return JSON.parse(fs.readTextSync(path)) as Settings
  return { api: '', card: new CardData() }
}

export function saveSettings(ctx: common.Context, api: string, card: CardData): void {
  const path = ctx.filesDir + '/today-recipe.json'
  const value: Settings = { api: api, card: card }
  const file = fs.openSync(path + '.tmp', fs.OpenMode.CREATE | fs.OpenMode.TRUNC | fs.OpenMode.WRITE_ONLY)
  try {
    fs.writeSync(file.fd, JSON.stringify(value))
  } finally {
    fs.closeSync(file)
  }
  fs.renameSync(path + '.tmp', path)
}

export function apiAddress(input: string): string {
  const base = input.trim().replace(/\/+$/, '')
  if (!/^https?:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?(\/api)?$/.test(base)) {
    throw new Error('请输入完整的服务地址，例如 http://192.168.1.100:8080/api')
  }
  return base
}

async function request(url: string, body?: TodayRequest): Promise<string> {
  const client = http.createHttp()
  try {
    const response = await client.request(url, {
      method: body ? http.RequestMethod.POST : http.RequestMethod.GET,
      header: { 'Content-Type': 'application/json' },
      extraData: body ? JSON.stringify(body) : undefined,
      expectDataType: http.HttpDataType.STRING,
      connectTimeout: 3000, readTimeout: 5000
    })
    if (response.responseCode === 409) throw new Error('食谱版本已更新，请重新获取今日食谱。')
    if (response.responseCode === 404) throw new Error('食谱或接口不存在，请重新获取推荐并检查服务地址。')
    if (response.responseCode !== 200) throw new Error('服务暂时不可用（' + response.responseCode + '）')
    return response.result as string
  } finally {
    client.destroy()
  }
}

export function chinaDay(): string {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
}

export async function loadToday(api: string): Promise<CardData> {
  const card = new CardData()
  card.day = chinaDay()
  const body: TodayRequest = { city: '南京', date: card.day }
  const result = JSON.parse(await request(api + '/v1/recommendations/today', body)) as Recommendation
  card.period = periodFor(card.day) || '今日食谱'
  if (result.seasonalContent?.kind === 'festival') card.period = result.seasonalContent.name + ' · ' + card.period
  const recipe = result.main
  if (!recipe) {
    card.title = '暂无可用食谱'
    card.info = '点此重新获取'
    return card
  }
  if (!recipe.id || !recipe.version || !recipe.name) throw new Error('食谱缺少版本信息，请检查服务地址。')
  card.recipeId = recipe.id
  card.version = recipe.version
  card.title = recipe.name
  card.info = (recipe.isDemo ? '演示 · ' : '') + recipe.servings + ' 人份 · 约 ' + recipe.minutes + ' 分钟'
  return card
}

export async function loadDetail(api: string, id: string, version: string): Promise<Recipe> {
  if (!id || !version) throw new Error('卡片缺少食谱版本，请重新获取推荐。')
  const data = JSON.parse(await request(api + '/v1/recipes/' + encodeURIComponent(id) +
    '?version=' + encodeURIComponent(version))) as Detail
  if (data.recipe.id !== id || data.recipe.version !== version) throw new Error('卡片与详情版本不一致，请重新获取。')
  return data.recipe
}

export async function publishCards(card: CardData): Promise<void> {
  const forms = await formProvider.getPublishedRunningFormInfos()
  const data = formBindingData.createFormBindingData(card)
  await Promise.all(forms.filter(f => f.formName === 'TodayRecipe').map(f => formProvider.updateForm(f.formId, data)))
}
