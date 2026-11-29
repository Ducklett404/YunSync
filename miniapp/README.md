# 云循微信小程序

技术栈：uni-app、Vue 3、TypeScript、Vite。默认运行家常菜谱版，按北京时间显示日期、农历与节气。

推荐使用 Node.js 20 与 npm 10。当前官方模板未声明支持 Node.js 24。

## 当前范围

- 今日 / 食材 / 我的三栏原生 tabBar；
- 今日首页展示日期、天气和主推荐，本地食谱最多展示五条备选；
- 加载、错误和无天气降级结构；
- 五个首批城市的选择入口；
- 简化档案与本地缓存；
- 天气、日历和内容的可替换适配器；
- 正式构建的真实数据配置门禁。
- 香港天文台 2025—2028 年公历农历与 24 节气离线基线，以及开放 API 日历适配器；
- 家常菜谱保存在 `src/data/cookbook.json`。每道菜带有稳定 ID、版本、工具、用量、步骤和忌口信息。
- 8 个日期内容包和 12 道验收食谱只在测试构建中使用。
- 轻量安全档案、体感、高风险阻断和近期主推荐去重复；
- 食材、厨具、份数、时间和补购条件匹配；
- 收藏、最近浏览、四种本机反馈、内容停用与版本更新提示；
- H5 页面回归、实际内容发布检查与真实用户验收记录检查。
- 可配置 HTTPS 天气代理、30 分钟缓存、6 小时故障缓存与季节通用降级；天气指标参与排序。
- 本机数据 JSON 导出、主体/隐私联系人展示、撤回并删除全部云循本机数据。
- 独立正式内容文件；个体化推荐与授权问卷使用独立的签署检查。
- 授权问卷的通用渲染、结构化计分和谨慎结果页；空白正式题库时入口隐藏并阻断发布。
- M12 可选云 API：配置 `VITE_YUNSYNC_API_BASE_URL` 后，今日推荐和食材匹配调用后端；失败时保留离线确定性规则。
- M13 首页“一句话告诉云循”：明确提交后临时向后端发送最多 200 字描述，展示受控解释和实际参与的推荐条件；不在本机持久化该描述。

## 本地菜谱搜索

「今日」的查找入口会先按菜名检索，按精确匹配、前缀匹配和包含匹配排序。无菜名结果时沿用一句话食材匹配。HowToCook 的 375 篇菜谱与项目本身的菜谱一起在本地检索，详情保留上游原料、用量、做法、补充说明和固定版本来源。开放菜谱用于烹饪查阅，现有个性化推荐依然使用自己的内容库。

来源为 [HowToCook 固定版本](https://github.com/Anduin2017/HowToCook/tree/58c1b9af7900a9489c340bca39ef94a9a62314b1)，授权文本随数据保存在 `src/data/howtocook-LICENSE.txt`。更新时下载目标版本的 GitHub 源码 ZIP，在 PowerShell 7 运行 `./scripts/import-howtocook.ps1 -Archive <ZIP路径>`。

`searchRecipes({ dishNames, ingredients })` 接收结构化搜索条件。后续接入模型时，可以让服务端从自然语言提取这两个字段，再由本地检索返回真实菜谱及来源。

## 命令

```bash
npm install
npm run dev:mp-weixin
npm run type-check
npm run validate:m2
npm run validate:m3
npm run validate:m4
npm run validate:m5
npm run validate:m6
npm run build:mp-weixin
```

运行 `npm run release:check` 检查本次构建使用的菜谱、日历和微信项目配置。个体化食养版的完整签署与配置检查可单独运行 `npm run release:check:personalized`，接入契约见 `../docs/FORMAL_RELEASE_INPUTS.md`。

## M12 云 API

在本地未提交的环境文件中设置：

```text
VITE_YUNSYNC_API_BASE_URL=https://你的后端域名
VITE_YUNSYNC_API_TIMEOUT_MS=5000
```

小程序只向后端发送城市、受控体感标签、过敏/饮食限制、偏好和食材条件，不发送体感备注原文。天气供应商密钥只配置在后端。API 地址未配置、请求超时或后端降级时，应用继续使用原有离线演示规则。

M13 一句话输入是独立流程。用户点击“看看适合做什么”后，文字才发送到 `POST /v1/recommendations/natural`；后端负责脱敏、风险筛查、MaaS 调用与审计。小程序既不持有 MaaS API Key，也不持久化这段输入。未配置云 API 时，今日页仍可用本地规则处理受控体感与明确过敏描述。

## H5 自动化交互回归

使用已安装的 Microsoft Edge，创建独立测试会话。准备录像组件后运行：

```bash
npm exec playwright -- install ffmpeg
npm run validate:h5
```

测试服务器只监听 `127.0.0.1:5186`。结果、截图和录像存放于 `test-results/`（不提交）。该命令会构建 H5、启动测试服务器并在测试结束后停止自己启动的服务器。若使用其他已安装浏览器，可通过 `PLAYWRIGHT_CHANNEL` 指定；不使用用户浏览器登录状态。

## M6 试用与发布准备

`npm run validate:m6` 检查发布门禁和验收记录计算逻辑，合成测试数据只用于工程验证。

实际走查和封闭试用结果填写于 `../docs/M6_TRIAL_RESULTS.json`，运行 `npm run check:m6` 检查人数、90% 任务完成率、未关闭严重缺陷、设备证据和五类签署。未执行的空记录必须失败。

操作说明与流程见 `../docs/USER_MANUAL.md`、`../docs/M6_TRIAL_PLAN.md`、`../docs/M6_RELEASE_AND_ROLLBACK.md`。

## 微信构建

运行 `npm run build:mp-weixin:release`，在微信开发者工具导入 `dist/build/mp-weixin`。公共家常菜谱使用 `published` 状态；专业审核食谱沿用 `approved`。接入云端个体化推荐、已审核内容或授权问卷时，此命令自动执行完整的正式配置与签署检查。微信公众平台的版本管理用于提审和发布。

运行 `npm run validate:h5:release` 可验证首发内容、跨北京时间零点更新和跟做流程。`npm run validate:h5` 单独构建 H5 验收数据，结束后运行 `npm run build:h5` 可重建普通用户版本。
