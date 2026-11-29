import { common } from '@kit.AbilityKit'
import { CardData, Ingredient, Recipe, apiAddress, loadDetail, loadSettings, loadToday, publishCards, saveSettings } from '../service/Recipes'

@Entry
@Component
struct Index {
  @StorageProp('openCount') @Watch('handleLaunch') openCount: number = 0
  @State address: string = ''
  @State card: CardData = new CardData()
  @State recipe: Recipe | undefined = undefined
  @State message: string = ''
  @State busy: boolean = false
  @State step: number = -1
  private generation: number = 0

  aboutToAppear(): void { this.handleLaunch() }

  private context(): common.UIAbilityContext {
    return this.getUIContext().getHostContext() as common.UIAbilityContext
  }

  private handleLaunch(): void {
    this.generation++
    this.busy = false
    this.step = -1
    this.recipe = undefined
    this.message = ''
    const saved = loadSettings(this.context())
    this.address = saved.api
    this.card = saved.card
    const id = AppStorage.get<string>('recipeId') || ''
    const version = AppStorage.get<string>('version') || ''
    if (id && version && saved.api) this.openRecipe(id, version)
  }

  private async refresh(): Promise<void> {
    const sequence = ++this.generation
    this.busy = true
    this.message = ''
    this.recipe = undefined
    try {
      const base = apiAddress(this.address)
      const card = await loadToday(base)
      if (this.generation !== sequence) return
      saveSettings(this.context(), base, card)
      this.card = card
      this.address = base
      try {
        await publishCards(card)
      } catch {
        if (this.generation === sequence) this.message = '食谱已获取。桌面卡片暂未刷新，可稍后重试。'
      }
    } catch (e) {
      if (this.generation === sequence) {
        this.card = new CardData()
        this.message = '未能获取推荐。请核对板端地址和网络。' + (e as Error).message
      }
    } finally {
      if (this.generation === sequence) this.busy = false
    }
  }

  private async openRecipe(id: string, version: string): Promise<void> {
    const sequence = ++this.generation
    this.recipe = undefined
    this.step = -1
    this.message = ''
    this.busy = true
    try {
      const result = await loadDetail(loadSettings(this.context()).api, id, version)
      if (this.generation === sequence) this.recipe = result
    } catch (e) {
      if (this.generation === sequence) this.message = (e as Error).message || '无法读取食谱，请检查板端连接。'
    } finally {
      if (this.generation === sequence) this.busy = false
    }
  }

  build() {
    Scroll() {
      Column({ space: 14 }) {
        if (this.recipe) {
          Button('返回今日食谱').onClick(() => { this.recipe = undefined; this.step = -1 })
          Text(this.recipe.name).fontSize(29).fontWeight(FontWeight.Bold)
          Text((this.recipe.isDemo ? '演示食谱 · ' : '') + this.recipe.servings + ' 人份 · 约 ' + this.recipe.minutes + ' 分钟')
          Text('食材用量').fontSize(20).fontWeight(FontWeight.Bold)
          ForEach(this.recipe.ingredients, (item: Ingredient) => {
            Row() {
              Text(item.name).layoutWeight(1)
              Text(item.amount)
            }.width('100%').padding({ bottom: 7 })
          })
          if (this.recipe.allergens.length) { Text('过敏原：' + this.recipe.allergens.join('、')) }
          if (this.recipe.exclusions.length) { Text('不适用：' + this.recipe.exclusions.join('、')) }
          Text(this.recipe.sourceNote + '  ·  ' + this.recipe.version).fontSize(13).fontColor('#50655C')
          if (this.recipe.steps.length && this.step < 0) {
            Button('开始跟做').backgroundColor('#123D35').onClick(() => { this.step = 0 })
          } else if (this.step >= 0 && this.step < this.recipe.steps.length) {
            Text('第 ' + (this.step + 1) + ' / ' + this.recipe.steps.length + ' 步').fontColor('#386855')
            Text(this.recipe.steps[this.step].action).fontSize(22)
            if (this.recipe.steps[this.step].doneWhen) { Text(this.recipe.steps[this.step].doneWhen || '').fontSize(16) }
            Row({ space: 10 }) {
              Button('上一步').enabled(this.step > 0).onClick(() => { this.step-- })
              Button(this.step + 1 === this.recipe!.steps.length ? '完成跟做' : '下一步')
                .backgroundColor('#123D35').onClick(() => { this.step++ })
            }
          } else if (this.step >= 0) {
            Text('已完成跟做').fontSize(22)
            Button('再看一遍').onClick(() => { this.step = 0 })
          }
        } else {
          Text('云循 · 今日食谱').fontSize(29).fontWeight(FontWeight.Bold)
          Text('服务地址').fontSize(16)
          TextInput({ text: this.address, placeholder: 'http://板卡IP:8080/api' })
            .enabled(!this.busy).onChange((value: string) => { this.address = value })
          Button(this.busy ? '正在读取…' : '获取今日食谱并更新卡片')
            .enabled(!this.busy).backgroundColor('#123D35').onClick(() => { this.refresh() })
          if (this.card.day) {
            Text(this.card.day + '  ·  ' + this.card.period)
            Text(this.card.title).fontSize(23)
            Text(this.card.info)
            if (this.card.recipeId) {
              Button('查看食材与做法').enabled(!this.busy).onClick(() => { this.openRecipe(this.card.recipeId, this.card.version) })
            }
          }
        }
        if (this.message) { Text(this.message).fontColor('#8B4B24') }
      }.width('100%').alignItems(HorizontalAlign.Start).padding(24)
    }.width('100%').height('100%').backgroundColor('#F7F5ED')
  }
}
