import { Want } from '@kit.AbilityKit'
import { FormExtensionAbility, formInfo, formBindingData, formProvider } from '@kit.FormKit'
import { CardData, loadSettings, loadToday } from '../service/Recipes'

export default class TodayFormAbility extends FormExtensionAbility {
  onAddForm(want: Want): formBindingData.FormBindingData {
    const settings = loadSettings(this.context)
    const id = want.parameters?.[formInfo.FormParam.IDENTITY_KEY] as string
    if (id && settings.api) this.onUpdateForm(id)
    return formBindingData.createFormBindingData(settings.card)
  }

  async onUpdateForm(id: string): Promise<void> {
    const api = loadSettings(this.context).api
    let card = new CardData()
    if (api) {
      try {
        card = await loadToday(api)
      } catch {
        card.title = '食谱暂时无法更新'
        card.info = '检查网络，点此重试'
      }
    }
    if (loadSettings(this.context).api === api) {
      await formProvider.updateForm(id, formBindingData.createFormBindingData(card)).catch(() => {})
    }
  }
}
