<template>
  <view class="page">
    <view v-if="!cardOnly" class="top-row">
      <view>
        <text class="date">{{ calendar.gregorianDate }} · {{ calendar.weekday }}</text>
        <text class="calendar-context">{{ [calendar.lunarDate ? '农历' + calendar.lunarDate : '', seasonLabel].filter(Boolean).join(' · ') }}</text>
        <text v-if="weatherLine" class="weather">{{ weatherLine }}</text>
      </view>
      <button class="city" size="mini" @tap="chooseCity">{{ profile.city }}⌄</button>
    </view>
    <view class="card-entry">
      <button class="card-switch" size="mini" @tap="cardOnly = !cardOnly">{{ cardOnly ? '返回今日页' : '今日食谱卡片' }}</button>
    </view>
    <template v-if="!cardOnly">
    <form class="natural-card" @submit="submitNatural">
      <text class="natural-title">一句话告诉云循</text>
      <text class="natural-hint">输入菜名查做法，也可以描述手边的食材。</text>
      <text v-if="runtimeConfig.recipeSearchApiBaseUrl" class="natural-hint">可以加上时间和口味，例如“想吃豆腐，少油、不辣，20 分钟内做好”。AI 会结合候选菜谱给出依据。</text>
      <textarea v-model="naturalInput" name="ingredients" class="natural-input" maxlength="200" placeholder="例如：宫保鸡丁，或家里有莲藕和雪梨" />
      <view class="natural-actions">
        <!-- #ifdef MP-WEIXIN -->
        <button class="natural-button" :disabled="!naturalInput.trim()" @tap="submitNatural">查找食谱</button>
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <button class="natural-button" :disabled="!naturalInput.trim()" form-type="submit">查找食谱</button>
        <!-- #endif -->
        <button v-if="submittedNaturalText || searchMessage || searchResults.length || searching" class="natural-clear" @click="clearNatural">清除</button>
      </view>
      <text v-if="submittedNaturalText" class="natural-hint">本次描述仅用于当前推荐，不保存在本机或推荐审计中。</text>
    </form>

    <view v-if="personalized" class="checkin">
      <text class="section-label">今天感觉怎么样？（可多选）</text>
      <scroll-view scroll-x class="chips">
        <view class="chip-row">
          <button v-for="item in feelings" :key="item" class="chip" :class="{ active: checkIn.feelings.includes(item) }" size="mini" @tap="toggleFeeling(item)">{{ item }}</button>
        </view>
      </scroll-view>
      <textarea v-model="checkIn.note" class="note-input" maxlength="100" placeholder="可补充轻微不适；高热、胸痛、呼吸困难等会停止推荐" @blur="saveCheckInAndReload" />
      <text class="checkin-hint">体感只用于当天排序；不会据此诊断疾病。</text>
    </view>

    </template>

    <view v-if="!cardOnly && searchResults.length" class="search-results">
      <text class="section-title">{{ searchMessage ? '按要求选菜' : '菜名搜索结果' }}</text>
      <text v-if="searchMessage" class="natural-hint">{{ searchMessage }}</text>
      <RecipeCard v-for="recipe in searchResults" :key="recipe.id" class="search-result"
        :label="recipe.source" :name="recipe.name" :tags="recipe.tags" :description="recipe.description"
        :explanation="recipe.evidence?.length ? '菜谱依据：' + recipe.evidence.join('　') : undefined"
        title-class="search-name" @open="showRecipeDetail(recipe)" />
    </view>

    <view v-else-if="searchMessage && !cardOnly" class="state-card">
      <text class="state-title">本次查找结果</text>
      <text class="state-copy">{{ searchMessage }}</text>
    </view>

    <view v-else-if="loading || searching" class="state-card">
      <view class="skeleton wide" /><view class="skeleton medium" /><view class="skeleton card" />
    </view>

    <view v-else-if="safety?.blocked" class="state-card safety-block">
      <text class="state-kicker">安全筛查已拦截</text>
      <text class="state-title">{{ safety.title }}</text>
      <text v-if="safety.matchedTriggers.length" class="matched">命中：{{ safety.matchedTriggers.join('、') }}</text>
      <text class="state-copy">{{ safety.message }}</text>
      <button class="secondary-button" @tap="openProfile">查看或修改档案</button>
    </view>

    <view v-else-if="error" class="state-card error-state">
      <text class="state-title">今日内容暂时没有加载出来</text>
      <text class="state-copy">请下拉刷新，或到“食材”按材料查找。</text>
      <button class="secondary-button" @tap="loadToday">重新加载</button>
    </view>

    <view v-else-if="!model" class="state-card">
      <text class="state-title">暂时没有匹配的食谱</text>
      <text class="state-copy">{{ emptyMessage || '可以核对“我的”中填写的食材忌口，或到“食材”重新选择材料。' }}</text>
    </view>

    <button v-else-if="cardOnly" class="daily-card" @tap="showRecipeDetail(model.main)">
      <text class="daily-date">{{ model.calendar.dateKey }}　{{ model.calendar.weekday }}　{{ model.calendar.lunarDate }}</text>
      <text class="daily-season">{{ seasonLabel || '今日食谱' }}</text>
      <text class="daily-name">{{ model.main.name }}</text>
      <text class="daily-meta">{{ model.main.servings }} 人份 · 约 {{ model.main.minutes }} 分钟</text>
      <text class="daily-open">查看食材与做法　›</text>
    </button>
    <template v-else>
      <view v-if="model.contentBundle" class="context-card">
        <text class="context-kicker">{{ model.contentBundle.kind === 'festival' ? '节日食俗' : '节气食俗' }}</text>
        <text class="context-name">{{ model.contentBundle.name }}</text>
        <text class="context-copy">{{ model.contentBundle.cultureNote }}</text>
      </view>

      <template v-for="(recipe, index) in [model.main, ...model.alternatives]" :key="recipe.id">
        <text v-if="index === 1" class="section-title">{{ submittedNaturalText ? '其他匹配食谱' : '更多推荐' }}</text>
        <RecipeCard :class="{ 'alternative-card': index > 0 }"
          :label="index === 0 ? mainCardLabel : '备选食谱'"
          :name="recipe.name" :title-class="index === 0 ? 'recipe-name' : 'alternative-name'" :tags="recipe.tags"
          :description="index === 0 ? shortReasons : recipe.reason"
          :description-label="index === 0 && recipe.reviewStatus !== 'published' ? '为什么推荐？' : undefined"
          :explanation="index === 0 ? mainCardExplanation : undefined"
          @open="showRecipeDetail(recipe)" />
      </template>

      <view v-if="model.main.reviewStatus !== 'published'" class="reason-card" @tap="showReasons = !showReasons">
        <text class="reason-card-title">完整排序依据 {{ showReasons ? '收起' : '展开' }}</text>
        <template v-if="showReasons">
        <text v-for="item in model.recommendationReasons" :key="item" class="reason-item">· {{ item }}</text>
        </template>
      </view>
      <view v-if="model.usedFactors" class="reason-card">
        <text class="reason-card-title">本次使用的条件</text>
        <text class="reason-item">天气：{{ model.usedFactors.weather }}</text>
        <text class="reason-item">地域：{{ model.usedFactors.region }}</text>
        <text v-if="model.usedFactors.seasonal" class="reason-item">节庆节气：{{ model.usedFactors.seasonal }}</text>
        <text class="reason-item">体感：{{ model.usedFactors.feelings.join('、') }}</text>
        <text v-if="model.usedFactors.ingredients.length" class="reason-item">现有食材：{{ model.usedFactors.ingredients.join('、') }}</text>
        <text class="reason-item">食谱来源：{{ model.main.source }} · {{ model.main.version }}</text>
      </view>
      <view v-if="model.fallbackUsed && model.main.reviewStatus !== 'published'" class="fallback-note">部分外部服务暂不可用，已按当前可用条件和审核食谱执行规则推荐。</view>

    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import RecipeCard from '../../components/RecipeCard.vue'
import { onHide, onLoad, onPullDownRefresh, onShow, onUnload } from '@dcloudio/uni-app'
import { chinaDateKey, personalized, resolveCalendar, solarTermPeriod } from '../../data/m2'
import { askCookbook } from '../../adapters/cloud'
import { runtimeConfig } from '../../config/runtime'
import { loadDailyCheckIn, saveDailyCheckIn } from '../../services/checkin'
import { loadRecentMainRecipeIds, saveMainRecommendation } from '../../services/history'
import { loadProfile, saveProfile } from '../../services/profile'
import { searchRecipes } from '../../services/recipe-search'
import { screenSafety } from '../../services/safety'
import type { RecipeSearchResult } from '../../services/recipe-search'
import { getTodayExperience } from '../../services/today'
import type { DailyCheckIn, FeelingOption, RecipeTemplate, SafetyDecision, TodayViewModel } from '../../types/domain'

const cities = ['杭州', '北京', '广州', '成都', '哈尔滨']
const feelings: FeelingOption[] = ['正常', '有点着凉', '胃口较差', '睡眠不足', '口干', '排便不规律', '其他轻微不适']
const profile = ref(loadProfile())
const selectedDateKey = ref(chinaDateKey())
const checkIn = ref<DailyCheckIn>(loadDailyCheckIn(selectedDateKey.value))
const loading = ref(true)
const error = ref(false)
const emptyMessage = ref('')
const safety = ref<SafetyDecision>()
const model = ref<TodayViewModel>()
const showReasons = ref(false)
const naturalInput = ref('')
const submittedNaturalText = ref('')
const searchResults = ref<RecipeSearchResult[]>([])
const searchMessage = ref('')
const searching = ref(false)
let searchVersion = 0
let loadVersion = 0

const calendar = computed(() => model.value?.calendar || resolveCalendar(selectedDateKey.value))
const seasonLabel = computed(() => {
  const day = calendar.value
  const period = solarTermPeriod(day.dateKey)
  const term = day.solarTerm
    ? [day.solarTerm, day.solarTermTime ? day.solarTermTime + ' 交节' : ''].filter(Boolean).join(' ')
    : period ? period + '时节' : ''
  return [day.festival, term].filter(Boolean).join(' · ')
})
const weatherLine = computed(() => {
  const weather = model.value?.weather
  if (!weather?.available) return ''
  return `${weather.temperature}℃ ${weather.text}`
})
const cardOnly = ref(false)
const mainCardLabel = computed(() => model.value?.main.reviewStatus === 'published' ? '今日家常菜' : '今日主推荐')
const mainCardExplanation = computed(() => {
  const current = model.value
  if (!current?.aiExplanation) return
  const label = current.aiStatus === 'assisted' ? 'AI 辅助说明' : '规则说明'
  return `${label}：${current.aiExplanation}`
})
const shortReasons = computed(() => model.value?.recommendationReasons.slice(0, 4).join(' · ') || '')
let rolloverTimer: ReturnType<typeof setTimeout> | undefined

function syncDate() {
  const next = chinaDateKey()
  if (next === selectedDateKey.value) return false
  selectedDateKey.value = next
  checkIn.value = loadDailyCheckIn(next)
  naturalInput.value = ''
  submittedNaturalText.value = ''
  resetSearch()
  return true
}

function stopDayTimer() {
  clearTimeout(rolloverTimer)
}

function scheduleDayChange() {
  stopDayTimer()
  const now = Date.now()
  const dayMs = 86400000
  const delay = dayMs - ((now + 8 * 3600000) % dayMs)
  rolloverTimer = setTimeout(() => {
    if (syncDate()) loadToday()
    scheduleDayChange()
  }, delay)
}

async function loadToday() {
  const version = ++loadVersion
  loading.value = true
  error.value = false
  emptyMessage.value = ''
  safety.value = undefined
  model.value = undefined
  showReasons.value = false
  try {
    const result = await getTodayExperience({
      profile: profile.value,
      checkIn: checkIn.value,
      date: selectedDateKey.value,
      recentMainRecipeIds: loadRecentMainRecipeIds(selectedDateKey.value),
      naturalText: submittedNaturalText.value,
    })
    if (version !== loadVersion) return
    safety.value = result.safety
    model.value = result.model
    emptyMessage.value = result.message || ''
    if (result.model) {
      try { saveMainRecommendation(result.model.calendar.dateKey, result.model.main.id) }
      catch { uni.showToast({ title: '推荐可用，历史记录未保存', icon: 'none' }) }
    }
  } catch {
    if (version === loadVersion) error.value = true
  } finally {
    if (version === loadVersion) {
      loading.value = false
      uni.stopPullDownRefresh()
    }
  }
}

function resetSearch() {
  searchVersion += 1
  searchResults.value = []
  searchMessage.value = ''
  searching.value = false
}

async function submitNatural(event: Event) {
  const submitted = event as CustomEvent<{ value?: { ingredients?: string } }>
  const text = (submitted.detail?.value?.ingredients ?? naturalInput.value).trim()
  if (!text) return
  resetSearch()
  const version = searchVersion
  const hasIngredientList = text.split(/[、，,；;\r\n]+/).filter(part => part.trim()).length > 1
  submittedNaturalText.value = ''
  const hasRestrictions = profile.value.allergens.length || profile.value.doctorDietRestrictions.length
  const safetyCheck = screenSafety(profile.value, { ...checkIn.value, note: `${checkIn.value.note} ${text}` })
  const canSearch = !hasRestrictions && !safetyCheck.blocked
  if (canSearch && !hasIngredientList) {
    searchResults.value = searchRecipes({ dishNames: [text] })
    if (searchResults.value.length) return
  }
  if (runtimeConfig.recipeSearchApiBaseUrl && canSearch) {
    searching.value = true
    try {
      const answer = await askCookbook(text)
      if (version !== searchVersion) return
      if (answer.status !== 'unrecognized') {
        searchResults.value = answer.results
        searchMessage.value = answer.message
        return
      }
    } catch {
      if (version === searchVersion) searchMessage.value = '菜谱服务暂时无法连接。请重试，或直接输入菜名查本地菜谱。'
      return
    } finally {
      if (version === searchVersion) searching.value = false
    }
  }
  if (version !== searchVersion) return
  if (canSearch && !runtimeConfig.recipeSearchApiBaseUrl && /少油|不辣|分钟|不放|别放|预算/.test(text)) {
    searchMessage.value = '按条件选菜需要连接菜谱服务。当前可以直接输入菜名查本地菜谱。'
    return
  }
  submittedNaturalText.value = text
  loadToday()
}

function clearNatural() {
  naturalInput.value = ''
  submittedNaturalText.value = ''
  resetSearch()
  loadToday()
}

function toggleFeeling(item: FeelingOption) {
  if (item === '正常') checkIn.value.feelings = ['正常']
  else {
    const selected = checkIn.value.feelings.filter((value) => value !== '正常')
    const index = selected.indexOf(item)
    index >= 0 ? selected.splice(index, 1) : selected.push(item)
    checkIn.value.feelings = selected.length ? selected : ['正常']
  }
  saveDailyCheckIn(checkIn.value)
  loadToday()
}

function saveCheckInAndReload() {
  saveDailyCheckIn(checkIn.value)
  loadToday()
}

function chooseCity() {
  uni.showActionSheet({ itemList: cities, success: ({ tapIndex }) => {
    profile.value.city = cities[tapIndex]
    try { saveProfile(profile.value) }
    catch { uni.showToast({ title: '已切换城市，本机设置未保存', icon: 'none' }) }
    loadToday()
  } })
}

function openProfile() { uni.switchTab({ url: '/pages/profile/index' }) }
function showRecipeDetail(recipe: Pick<RecipeTemplate, 'id' | 'version'>) {
  uni.navigateTo({ url: `/pages/recipe/detail?id=${encodeURIComponent(recipe.id)}&version=${encodeURIComponent(recipe.version)}` })
}

onLoad((options) => {
  cardOnly.value = options?.view === 'card'
  syncDate()
  loadToday()
})
onShow(() => {
  const next = loadProfile()
  const changed = JSON.stringify(next) !== JSON.stringify(profile.value)
  profile.value = next
  if (changed) resetSearch()
  if (syncDate() || changed) loadToday()
  scheduleDayChange()
})
onHide(stopDayTimer)
onUnload(() => { stopDayTimer(); searchVersion += 1 })
onPullDownRefresh(() => { syncDate(); loadToday() })
</script>

<style scoped>
.card-entry { display: flex; justify-content: flex-start; margin-bottom: 22rpx; }
.card-switch { margin: 0; color: #123d35; background: #e7eee9; border-radius: 999rpx; }
.daily-card { display: flex; flex-direction: column; align-items: flex-start; width: 100%; box-sizing: border-box; margin: 0; padding: 36rpx; border-radius: 36rpx; text-align: left; line-height: 1.45; background: #123d35; color: #fffef9; }
.daily-date, .daily-meta { font-size: 25rpx; color: #e0e9df; }
.daily-season { margin-top: 25rpx; color: #f3d594; font-size: 29rpx; }
.daily-name { margin: 6rpx 0 14rpx; font-size: 48rpx; font-family: serif; font-weight: 700; }
.daily-open { margin-top: 30rpx; padding-top: 20rpx; width: 100%; border-top: 1rpx solid #608379; font-size: 26rpx; }

.page { min-height: 100vh; padding: 28rpx 28rpx 56rpx; box-sizing: border-box; }
.top-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 28rpx; }.date, .weather { display: block; }.date { font-size: 34rpx; font-weight: 800; }
.calendar-context { display: block; margin-top: 6rpx; color: #8f5f18; font-size: 24rpx; font-weight: 700; }.weather { margin-top: 8rpx; color: #66766f; font-size: 25rpx; }
.city { margin: 0; padding: 0 24rpx; color: #123d35; background: #e7eee9; border-radius: 999rpx; font-size: 26rpx; }
.checkin { margin-bottom: 24rpx; }.section-label { color: #66766f; font-size: 26rpx; }.chips { width: 100%; margin-top: 12rpx; white-space: nowrap; }.chip-row { display: inline-flex; gap: 12rpx; }
.natural-card { margin-bottom: 24rpx; padding: 24rpx; background: #edf3ef; border-radius: 24rpx; }.natural-title { display: block; font-size: 30rpx; font-weight: 700; color: #123d35; }.natural-hint { display: block; margin-top: 10rpx; color: #60736a; font-size: 22rpx; line-height: 1.5; }.natural-input { box-sizing: border-box; width: 100%; height: 120rpx; margin-top: 16rpx; padding: 18rpx; background: #fffef9; border: 1rpx solid #d6dfd9; border-radius: 18rpx; font-size: 24rpx; }.natural-actions { display: flex; align-items: center; gap: 14rpx; margin-top: 14rpx; }.natural-button { flex: 1; margin: 0; color: #fff; background: #123d35; border-radius: 18rpx; font-size: 25rpx; }.natural-clear { margin: 0; color: #123d35; background: #fffef9; border-radius: 18rpx; font-size: 24rpx; }
.chip { margin: 0; padding: 0 24rpx; color: #42534c; background: #fffef9; border: 1rpx solid #d6dfd9; border-radius: 999rpx; font-size: 25rpx; }.chip.active { color: #fff; background: #123d35; border-color: #123d35; }
.note-input { box-sizing: border-box; width: 100%; height: 120rpx; margin-top: 16rpx; padding: 18rpx 20rpx; background: #fffef9; border: 1rpx solid #d6dfd9; border-radius: 18rpx; font-size: 24rpx; }
.checkin-hint { display: block; margin-top: 8rpx; color: #809088; font-size: 20rpx; }
.context-card { margin-bottom: 24rpx; padding: 24rpx; color: #3d4e46; background: #fff3d8; border-radius: 24rpx; }.context-kicker, .context-name, .context-copy { display: block; }
.context-kicker { color: #8f5f18; font-size: 21rpx; font-weight: 700; }.context-name { margin-top: 8rpx; color: #342512; font-family: serif; font-size: 38rpx; font-weight: 800; }.context-copy { margin-top: 10rpx; font-size: 23rpx; line-height: 1.7; }
.section-title { display: block; margin: 34rpx 0 18rpx; font-family: serif; font-size: 36rpx; font-weight: 700; }
.alternative-card + .alternative-card, .search-result + .search-result { margin-top: 24rpx; }
.reason-card { margin-top: 24rpx; padding: 22rpx; background: #f7f4eb; border-radius: 20rpx; }.reason-card-title, .reason-item { display: block; }.reason-card-title { margin-bottom: 8rpx; color: #263c35; font-size: 24rpx; font-weight: 700; }.reason-item { color: #66766f; font-size: 21rpx; line-height: 1.7; }
.safety-note, .fallback-note { margin-top: 24rpx; padding: 22rpx; border-radius: 20rpx; font-size: 22rpx; line-height: 1.6; }.safety-note { color: #5d6d66; background: #edf1ee; }.fallback-note { color: #79511f; background: #fff1d5; }
.state-card { padding: 28rpx; background: #fffef9; border-radius: 30rpx; }.safety-block { border: 2rpx solid #d9a07c; background: #fff5ed; }.state-kicker { display: block; margin-bottom: 10rpx; color: #a44a2f; font-size: 21rpx; font-weight: 800; }
.matched { display: block; margin-top: 14rpx; color: #8b422e; font-size: 23rpx; font-weight: 700; }.skeleton { height: 28rpx; margin-bottom: 20rpx; background: #e5e9e5; border-radius: 12rpx; }.skeleton.wide { width: 72%; }.skeleton.medium { width: 48%; }.skeleton.card { width: 100%; height: 320rpx; margin-top: 28rpx; }
.state-title, .state-copy { display: block; }.state-title { font-size: 32rpx; font-weight: 700; }.state-copy { margin-top: 14rpx; color: #66766f; line-height: 1.7; }.secondary-button { margin-top: 24rpx; color: #123d35; background: #edf3ef; border-radius: 20rpx; font-size: 27rpx; }
</style>
