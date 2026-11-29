import { UIAbility, Want } from '@kit.AbilityKit'
import { window } from '@kit.ArkUI'

interface CardRoute { recipeId?: string; version?: string }

export default class EntryAbility extends UIAbility {
  private receive(want: Want): void {
    let link: CardRoute = {}
    const parameters = want.parameters
    if (parameters && typeof parameters.params === 'string') {
      try { link = JSON.parse(parameters.params as string) as CardRoute } catch { link = {} }
    } else if (parameters) {
      link = { recipeId: parameters.recipeId as string, version: parameters.version as string }
    }
    AppStorage.setOrCreate('recipeId', typeof link?.recipeId === 'string' ? link.recipeId : '')
    AppStorage.setOrCreate('version', typeof link?.version === 'string' ? link.version : '')
    AppStorage.setOrCreate('openCount', (AppStorage.get<number>('openCount') || 0) + 1)
  }

  onCreate(want: Want): void { this.receive(want) }
  onNewWant(want: Want): void { this.receive(want) }
  onWindowStageCreate(stage: window.WindowStage): void { stage.loadContent('pages/Index') }
}
