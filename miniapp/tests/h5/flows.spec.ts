import { test, expect } from '@playwright/test'

const recipe = '/#/pages/recipe/detail?id=demo-yam-millet'
const profile = '/#/pages/profile/index'
const today = '/#/pages/today/index'
const pantry = '/#/pages/pantry/index'

test('离线日历在跨年后仍展示正确农历、节庆和节气', async ({ page }) => {
  const dates = [
    { date: '2026-12-31', lunar: '十一月廿三' },
    { date: '2027-01-01', lunar: '十一月廿四' },
    { date: '2027-02-04', lunar: '十二月廿八', event: '立春', time: '09:46' },
    { date: '2027-02-06', lunar: '正月初一', event: '春节' },
    { date: '2027-06-10', lunar: '五月初六' },
  ]
  for (const { date, lunar, event, time } of dates) {
    await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`))
    await page.goto(today)
    await page.reload()
    await expect(page.locator('.calendar-context')).toContainText(lunar)
    if (event) {
      await expect(page.locator('.calendar-context')).toContainText(event)
      if (time) await expect(page.locator('.calendar-context')).toContainText(time)
    } else {
      await expect(page.locator('.calendar-context')).toContainText('时节')
    }
  }
})

test('一句话输入在离线规则下阻断高风险并排除过敏食谱', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-26T04:00:00Z') })
  await page.goto(today)
  await page.locator('.natural-input textarea').fill('我高烧39度，给我治病的粥')
  await page.locator('.natural-button').click()
  await expect(page.locator('.safety-block')).toBeVisible()
  await expect(page.locator('.recipe-name')).toHaveCount(0)

  await page.locator('.natural-clear').click()
  await page.locator('.natural-input textarea').fill('我对蒜过敏，今天想喝粥')
  await page.locator('.natural-button').click()
  await expect(page.locator('.recipe-name')).toBeVisible()
  await expect(page.locator('.recipe-name, .alternative-name').filter({ hasText: '腊八蒜' })).toHaveCount(0)

  await page.locator('.natural-clear').click()
  await page.locator('.natural-input textarea').fill('手上有西红柿、豆腐和食用油，做什么饭？')
  await page.locator('.natural-button').click()
  await expect(page.locator('.recipe-name')).toHaveText('番茄豆腐汤')
  await page.screenshot({ path: 'test-results/m14-local-preview.png', fullPage: true })
})

test('收藏、反馈、浏览记录持久化及清除确认', async ({ page }) => {
  await page.goto(recipe)
  await expect(page.locator('.title')).toHaveText('山药小米粥')
  await page.locator('.favorite-button').click()
  await expect(page.locator('.favorite-button')).toHaveText('已收藏 · 取消收藏')
  await page.locator('.feedback-button').filter({ hasText: '步骤不清楚' }).click()
  await expect(page.locator('.feedback-button.selected')).toHaveText('步骤不清楚')
  await page.reload()
  await expect(page.locator('.favorite-button')).toHaveText('已收藏 · 取消收藏')
  await expect(page.locator('.feedback-button.selected')).toHaveText('步骤不清楚')
  await page.goto(profile)
  await expect(page.locator('.section-title').filter({ hasText: '我的收藏' })).toHaveText('我的收藏（1）')
  await expect(page.locator('.section-title').filter({ hasText: '最近浏览' })).toHaveText('最近浏览（1）')
  await page.locator('.clear-button').click()
  await expect(page.getByText('清除本机记录？', { exact: true })).toBeVisible()
  await page.getByText('取消', { exact: true }).click()
  await expect(page.locator('.section-title').filter({ hasText: '我的收藏' })).toHaveText('我的收藏（1）')
  await page.locator('.clear-button').click()
  await page.getByText('清除', { exact: true }).click()
  await expect(page.locator('.section-title').filter({ hasText: '我的收藏' })).toHaveText('我的收藏（0）')
  await expect(page.locator('.section-title').filter({ hasText: '最近浏览' })).toHaveText('最近浏览（0）')
  await page.goto(recipe)
  await expect(page.locator('.favorite-button')).toHaveText('收藏这道食谱')
  await expect(page.locator('.feedback-button.selected')).toHaveCount(0)
  await expect(page.getByText('记录已清除', { exact: true })).toBeHidden()
  await page.screenshot({ path: 'test-results/m5-detail.png', fullPage: true })
})

test('取消收藏与无效链接', async ({ page }) => {
  await page.goto(recipe)
  await page.locator('.favorite-button').click()
  await page.locator('.favorite-button').click()
  await expect(page.locator('.favorite-button')).toHaveText('收藏这道食谱')
  await page.goto('/#/pages/recipe/detail?id=removed-recipe')
  await page.reload()
  await expect(page.getByText('这条食谱暂不可用')).toBeVisible()
  await expect(page.locator('.favorite-button')).toHaveCount(0)
  await page.goto('/#/pages/recipe/detail?id=%E0%A4%A')
  await page.reload()
  await expect(page.getByText('这条食谱暂不可用')).toBeVisible()
})

test('快速再次提交后只展示最新查询结果', async ({ page }) => {
  await page.goto(today)
  await expect(page.locator('.recipe-name')).toBeVisible()
  await page.locator('.natural-input textarea').fill('家里有番茄和豆腐')
  await page.locator('.natural-button').click()
  await page.locator('.natural-input textarea').fill('我高烧39度')
  await page.locator('.natural-button').click()
  await expect(page.locator('.safety-block')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.locator('.recipe-name')).toHaveCount(0)
})

test('食材条件改变后清除旧结果', async ({ page }) => {
  await page.goto(pantry)
  await page.locator('.search-input input').fill('番茄,豆腐,食用油')
  await page.locator('.add-action').click()
  await page.locator('.primary-button').click()
  await expect(page.locator('.result-name').filter({ hasText: '番茄豆腐汤' })).toBeVisible()
  await page.locator('.selected-chip').filter({ hasText: '豆腐' }).click()
  await expect(page.locator('.results')).toHaveCount(0)
})

test('返回食材页时过敏档案改变使旧结果失效', async ({ page }) => {
  await page.goto(pantry)
  await page.locator('.search-input input').fill('番茄,豆腐,食用油')
  await page.locator('.add-action').click()
  await page.locator('.primary-button').click()
  await expect(page.locator('.result-name').filter({ hasText: '番茄豆腐汤' })).toBeVisible()
  await page.locator('.uni-tabbar__label').filter({ hasText: /^我的$/ }).click()
  await page.locator('.input input').first().fill('大豆')
  await page.locator('.primary-button').click()
  await page.locator('.uni-tabbar__label').filter({ hasText: /^食材$/ }).click()
  await expect(page.locator('.results')).toHaveCount(0)
  await page.locator('.primary-button').click()
  await expect(page.locator('.result-name').filter({ hasText: '番茄豆腐汤' })).toHaveCount(0)
  await expect(page.locator('.message-title')).toHaveText('没有可安全展示的结果')
  await page.locator('.uni-tabbar__label').filter({ hasText: /^我的$/ }).click()
  await expect(page.getByText('已保存在本机', { exact: true })).toBeHidden()
  await page.screenshot({ path: 'test-results/m5-profile.png', fullPage: true })
})

test('常备食材去重保存、重开预填，仍按最新过敏档案过滤', async ({ page }) => {
  await page.goto(pantry)
  await page.locator('.search-input input').fill('番茄,西红柿,豆腐,食用油')
  await page.locator('.add-action').click()
  await page.getByText('保存为常备食材', { exact: true }).click()
  await expect(page.getByText('本机已保存 3 种', { exact: false })).toBeVisible()
  await page.reload()
  await expect(page.locator('.selected-chip')).toHaveCount(3)
  await page.locator('.selected-chip').filter({ hasText: '食用油' }).click()
  await expect(page.locator('.selected-chip')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.selected-chip')).toHaveCount(3)

  await page.locator('.uni-tabbar__label').filter({ hasText: /^我的$/ }).click()
  await page.locator('.input input').first().fill('大豆')
  await page.locator('.primary-button').click()
  await page.locator('.uni-tabbar__label').filter({ hasText: /^食材$/ }).click()
  await page.locator('.primary-button').click()
  await expect(page.locator('.result-name').filter({ hasText: '番茄豆腐汤' })).toHaveCount(0)
  await expect(page.locator('.filter-note')).toBeVisible()
  await page.getByText('清空常备食材', { exact: true }).click()
  await expect(page.locator('.results')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.selected-chip')).toHaveCount(0)
})

test('复制缺料清单只包含需要购买的食材，按当前份数换算', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(pantry)
  await page.locator('.search-input input').fill('番茄,豆腐')
  await page.locator('.add-action').click()
  const card = page.locator('.result-card').filter({ hasText: '番茄豆腐汤' })
  const copy = card.getByText('复制需购买材料', { exact: true })
  const clipboard = async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')

  await page.locator('.primary-button').click()
  await copy.click()
  await expect.poll(clipboard).toBe('番茄豆腐汤（2 人份）\n食用油 5毫升')
  expect(page.url()).toContain('/pages/pantry/index')
  await page.getByText('4人家庭', { exact: true }).click()
  await expect(copy).toHaveCount(0)
  await page.locator('.primary-button').click()
  await copy.click()
  await expect.poll(clipboard).toBe('番茄豆腐汤（4 人份）\n食用油 10毫升')

  await page.locator('.tag').filter({ hasText: /^食用油$/ }).click()
  await page.locator('.primary-button').click()
  await expect(card.locator('.match-badge')).toHaveText('材料齐全')
  await expect(copy).toHaveCount(0)
})

test('三道样例可逐步跟做并查看完成提示', async ({ page }) => {
  for (const id of ['demo-yam-millet', 'demo-tomato-tofu', 'demo-greens']) {
    await page.goto(`/#/pages/recipe/detail?id=${id}`)
    await page.reload()
    await expect(page.locator('.step')).toHaveCount(4)
    await page.getByText('开始跟做', { exact: true }).click()
    await expect(page.locator('.guided-step')).toContainText('完成提示')
    await expect(page.locator('.cooking-progress')).toHaveText('第 1 步 / 共 4 步')
    await page.getByText('下一步', { exact: true }).click()
    await expect(page.locator('.cooking-progress')).toHaveText('第 2 步 / 共 4 步')
    await page.getByText('上一步', { exact: true }).click()
    await expect(page.locator('.cooking-progress')).toHaveText('第 1 步 / 共 4 步')

    await page.getByText('下一步', { exact: true }).click()
    await page.getByText('下一步', { exact: true }).click()
    if (id === 'demo-tomato-tofu') await expect(page.locator('.guided-step')).toContainText('参考用时约 8 分钟')
    await page.getByText('下一步', { exact: true }).click()
    await page.getByText('完成跟做', { exact: true }).click()
    await expect(page.locator('.step')).toHaveCount(4)
    await page.getByText('开始跟做', { exact: true }).click()
    await page.getByText('查看全部步骤', { exact: true }).click()
    await expect(page.locator('.guided-step')).toHaveCount(0)
  }
})

test('无定位权限和离线时仍能打开食谱', async ({ page, context }) => {
  await context.clearPermissions()
  await page.goto(recipe)
  await expect(page.locator('.title')).toHaveText('山药小米粥')
  await context.setOffline(true)
  await page.locator('.favorite-button').click()
  await expect(page.locator('.favorite-button')).toHaveText('已收藏 · 取消收藏')
  await expect(page.locator('.step')).toHaveCount(4)
})

test('本地资源延迟500毫秒时首页仍能进入食谱详情', async ({ page }, testInfo) => {
  await page.route('http://127.0.0.1:5186/**', async route => {
    await new Promise(resolve => setTimeout(resolve, 500))
    await route.continue()
  })
  const started = Date.now()
  await page.goto(today)
  await expect(page.locator('.recipe-name')).toBeVisible()
  const elapsed = Date.now() - started
  expect(elapsed).toBeLessThan(5000)
  await testInfo.attach('simulated-latency', { body: JSON.stringify({ resourceDelayMs: 500, firstRecommendationMs: elapsed, dataMode: 'demo', realDeviceMeasurement: false }), contentType: 'application/json' })
  await page.locator('.primary-button').click()
  await expect(page.locator('.step')).not.toHaveCount(0)
})

test('本机健康数据可导出并在撤回后完整删除', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(pantry)
  await page.locator('.search-input input').fill('番茄')
  await page.locator('.add-action').click()
  await page.getByText('保存为常备食材', { exact: true }).click()
  await page.locator('.uni-tabbar__label').filter({ hasText: /^我的$/ }).click()
  await page.locator('.input input').first().fill('花生')
  await page.locator('.primary-button').click()
  await page.getByText('导出我的本机数据', { exact: true }).click()
  await expect(page.getByText('数据已复制', { exact: true })).toBeVisible()
  const exported = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))
  expect(exported.schemaVersion).toBe('yunsync-local-export-v1')
  expect(exported.data['yunsync:wellness-profile:v2'].allergens).toEqual(['花生'])
  expect(exported.data['yunsync:pantry-staples:v1']).toEqual(['番茄'])

  await page.getByText('撤回并删除全部本机数据', { exact: true }).click()
  await page.getByText('取消', { exact: true }).click()
  await expect(page.locator('.input input').first()).toHaveValue('花生')
  await page.getByText('撤回并删除全部本机数据', { exact: true }).click()
  await page.getByText('全部删除', { exact: true }).click()
  await expect(page.locator('.input input').first()).toHaveValue('')
  await expect(page.getByText('本机数据已删除', { exact: true })).toBeVisible()
  await page.locator('.uni-tabbar__label').filter({ hasText: /^食材$/ }).click()
  await expect(page.locator('.selected-chip')).toHaveCount(0)
  await expect(page.getByText('清空常备食材', { exact: true })).toHaveCount(0)
})

test('今日卡片沿用已筛查的推荐，并打开对应版本跟做', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-29T04:00:00Z'))
  await page.goto(today + '?view=card')
  await expect(page.locator('.daily-season')).toHaveText('小雪时节')
  const name = await page.locator('.daily-name').innerText()
  await page.locator('.daily-card').click()
  await expect(page).toHaveURL(/pages\/recipe\/detail\?id=[^&]+&version=[^&]+/)
  await expect(page.locator('.title')).toHaveText(name)
  await expect(page.locator('.amount').first()).toBeVisible()
  await page.getByText('开始跟做', { exact: true }).click()
  await expect(page.locator('.cooking-progress')).toContainText('第 1 步')
  await page.locator('.cooking-primary').click()
  await expect(page.locator('.cooking-progress')).toContainText('第 2 步')

  await page.goBack()
  await page.getByText('返回今日页', { exact: true }).click()
  await page.locator('.natural-input textarea').fill('我高烧39度')
  await page.locator('.natural-button').click()
  await expect(page.locator('.safety-block')).toBeVisible()
  await page.locator('.card-switch').click()
  await expect(page.locator('.safety-block')).toBeVisible()
  await expect(page.locator('.daily-card')).toHaveCount(0)
})
