@Entry
@Component
struct TodayCard {
  @LocalStorageProp('day') day: string = ''
  @LocalStorageProp('period') period: string = '今日食谱'
  @LocalStorageProp('title') title: string = '点此连接云循'
  @LocalStorageProp('info') info: string = '使用香橙派的服务地址'
  @LocalStorageProp('recipeId') recipeId: string = ''
  @LocalStorageProp('version') version: string = ''

  build() {
    Column({ space: 5 }) {
      Text('云循  /  ' + this.day).fontSize(12).fontColor('#D3E2DA')
      Text(this.period).fontSize(15).fontColor('#F3D594')
      Text(this.title).fontSize(23).fontWeight(FontWeight.Bold).fontColor(Color.White)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
      Text(this.info).fontSize(13).fontColor('#E0E9DF')
    }
    .width('100%').height('100%').padding(16)
    .alignItems(HorizontalAlign.Start).justifyContent(FlexAlign.Center)
    .backgroundColor('#123D35')
    .onClick(() => {
      postCardAction(this, { action: 'router', abilityName: 'EntryAbility',
        params: { recipeId: this.recipeId, version: this.version } })
    })
  }
}
