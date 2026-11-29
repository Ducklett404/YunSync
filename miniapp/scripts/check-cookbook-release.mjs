import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'jsonc-parser'
import { loadEnv } from 'vite'
import { checkProductionData } from './release-checks.mjs'

const json = name => JSON.parse(readFileSync(new URL('../src/data/' + name, import.meta.url), 'utf8'))
const content = json('official-content.json')
const env = { ...loadEnv('production', process.cwd(), ''), ...process.env }
const manifest = parse(readFileSync(new URL('../src/manifest.json', import.meta.url), 'utf8'))
const wx = manifest['mp-weixin']
assert.match(wx.appid, /^wx[0-9a-f]{16}$/)
assert.equal(wx.setting.urlCheck, true)
assert.equal(env.VITE_DATA_MODE || 'real', 'real')
if (env.YUNSYNC_MINIAPP_APPID) assert.equal(env.YUNSYNC_MINIAPP_APPID, wx.appid)
if (env.VITE_YUNSYNC_API_BASE_URL || env.VITE_YUNSYNC_SURVEY_ENABLED === 'true' || content.recipes.length || content.bundles.length) {
  const report = checkProductionData({ env, manifest, content, survey: json('official-survey.json') })
  assert.ok(report.passed, report.errors.join('\n'))
} else {
  const recipes = json('cookbook.json')
  assert.ok(recipes.length && new Set(recipes.map(item => item.id)).size === recipes.length)
  for (const dish of recipes) {
    assert.equal(dish.reviewStatus, 'published')
    assert.equal(dish.isDemo, false)
    assert.ok(dish.id && dish.version && dish.source && dish.name && dish.servings > 0 && dish.minutes > 0)
    assert.doesNotMatch([dish.name, dish.reason, dish.sourceNote, dish.source, dish.version].join(' '), /demo|演示|样例/i)
    assert.ok(dish.tools.length && dish.ingredients.length && dish.ingredients.every(i => i.name && i.amount))
    assert.ok(dish.steps.length && dish.steps.every((step, index) => step.order === index + 1 && step.action))
    assert.ok(Array.isArray(dish.allergens) && Array.isArray(dish.exclusions))
  }
  const year = new Date(Date.now() + 8 * 3600000).getUTCFullYear()
  assert.ok(content.calendarYears[year]?.lunarMonthStarts.length >= 12)
  assert.equal(content.calendarYears[year].solarTerms.length, 24)
  console.log('Cookbook release verified:', recipes.map(item => item.name).join('、'))
}
