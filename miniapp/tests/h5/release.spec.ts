import { test, expect } from '@playwright/test'

test('公开版忽略历史验收设置，跨北京时间零点更新节气并打开同版食谱', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-06T15:59:58Z') })
  await page.addInitScript(() => {
    localStorage.setItem('yunsync:m2-acceptance-date', 'laba')
    localStorage.setItem('yunsync:m1-acceptance-scenario', 'error')
  })
  await page.goto('/#/pages/today/index')
  await expect(page.locator('.recipe-name')).toHaveText('莲藕雪梨汤')
  await expect(page.locator('.date')).toContainText('12月6日')
  await expect(page.locator('.calendar-context')).toContainText('小雪时节')
  await page.clock.fastForward(3200)
  await expect(page.locator('.date')).toContainText('12月7日')
  await expect(page.locator('.calendar-context')).toContainText('大雪 10:53 交节')
  await expect(page.locator('body')).not.toContainText(/DEMO|演示|验收|样例/i)
  await page.locator('.card-switch').click()
  await page.locator('.daily-card').click()
  await expect(page.locator('.title')).toHaveText('莲藕雪梨汤')
  await expect(page.locator('.amount')).toHaveText(['250克', '220克', '1000毫升'])
  await page.getByText('开始跟做', { exact: true }).click()
  for (let step = 1; step <= 4; step++) {
    await expect(page.locator('.cooking-progress')).toContainText('第 ' + step + ' 步')
    await page.locator('.cooking-primary').click()
  }
  await expect(page.locator('.cooking-progress')).toHaveCount(0)
})

test('食材匹配只使用公开食谱，个人页不出现演示标记', async ({ page }) => {
  await page.goto('/#/pages/pantry/index')
  for (const value of ['莲藕', '雪梨']) await page.locator('.tag').filter({ hasText: new RegExp('^' + value + '$') }).click()
  await page.locator('.primary-button').click()
  await expect(page.locator('.result-name')).toHaveText(['莲藕雪梨汤'])
  await page.goto('/#/pages/profile/index')
  await expect(page.locator('.title')).toHaveText('我的')
  await expect(page.locator('body')).not.toContainText(/DEMO|演示|验收|样例/i)
})


test('只输入食材也会匹配，缺少关键食材时不给出这道菜', async ({ page }) => {
  await page.goto('/#/pages/today/index')
  await page.locator('.natural-input textarea').fill('莲藕、雪梨')
  await page.locator('.natural-button').click()
  await expect(page.locator('.reason')).toContainText('按你提供的食材匹配')
  await page.locator('.natural-input textarea').fill('只有西红柿')
  await page.locator('.natural-button').click()
  await expect(page.locator('.state-title')).toHaveText('暂时没有匹配的食谱')
  await expect(page.locator('.recipe-name')).toHaveCount(0)
})
