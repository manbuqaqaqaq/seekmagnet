# SeekMagnet

一个合规磁力元搜索网站 MVP，用于验证影视类公开/授权资源的聚合搜索体验。当前版本使用前端模拟数据源，重点落在插件化来源架构、搜索排序、网络模式、来源健康和后台维护界面。

## 功能

- 聚合多个来源并按网络模式自动筛选可用源
- 已接入真实合法来源：Internet Archive Advanced Search + Metadata API
- 已登记 11 个外部磁力来源为“待合规审核”来源，默认禁用且不会抓取
- 支持相关度、热度、大小、时间排序
- 支持类型、清晰度、大小范围筛选
- 按 `infoHash` 去重并保留更可信来源
- 来源可启用/禁用，展示健康分、延迟、成功率和合规边界
- 资源详情面板支持复制磁力、举报入口和评分条
- 真实来源结果支持打开 Archive 详情页和 `.torrent` 文件
- 响应式 UI，桌面为三栏工作台，窄屏自动堆叠

## 运行

```bash
npm install
npm run dev
```

默认地址：

```text
http://127.0.0.1:5173
```

构建生产包：

```bash
npm run build
```

## 项目结构

```text
src/
  data/
    mockSources.ts          模拟来源与示例资源
  domain/
    types.ts                搜索、来源、资源领域模型
  services/
    sourceAdapters.ts       来源适配器接口与模拟适配器
    internetArchiveAdapter.ts Internet Archive 真实来源适配器
    searchEngine.ts         聚合、过滤、去重、排序、评分
  utils/
    formatters.ts           展示格式化工具
  App.tsx                   页面交互与状态编排
  App.css                   应用样式
```

## 新增来源

新增真实来源时，不需要改主界面。建议步骤：

1. 在 `src/domain/types.ts` 保持 `SourceAdapter` 契约不变。
2. 新增一个适配器，实现 `healthCheck`、`search`、`normalize`。
3. 在来源注册处加入 `SourceProfile`，配置地区、优先级、可信度、限流和合规范围。
4. 让聚合服务只依赖 `SourceAdapter`，不要直接依赖具体站点字段。

## 待审核来源

以下来源已加入来源注册表，但默认禁用。它们只作为管理台记录存在，当前不会访问、抓取或聚合结果：

- BTSOW: `https://btsow.pics`
- MIX: `https://magnetsearch.org`
- ZHONGZISO: `https://m.zhongzidi.com`
- LIMETORRENTS: `https://www.limetorrents.fun`
- THEBAY: `https://thepiratebay10.org`
- SOLIDTORRENTS: `https://solidtorrents.to`
- NYAA: `https://nyaa.si`
- TORRENTKITTY: `https://www.torrentkitty.red`
- RARBG: `https://rargb.to`
- YHG: `https://yhg007.com`
- OMAGNET: `https://0magnet.co`

接入它们前需要先确认授权范围、站点条款、robots/抓取许可、投诉下架机制和 API 合规性。

## 一键启用授权来源

项目根目录提供了：

```text
enable-authorized-source.bat
```

使用方式：

1. 双击 `enable-authorized-source.bat`。
2. 输入来源 id 或名称，例如 `external-nyaa` 或 `NYAA`。
3. 如果授权文件不存在，脚本会自动生成 `authorizations/<source-id>.json` 模板。
4. 填好授权文件后再次运行 bat。
5. 脚本会自动修改来源配置，并执行 `npm run lint` 和 `npm run build`。

批量处理已有授权文件：

```bat
enable-authorized-source.bat all
```

列出来源：

```bat
node scripts\enable-authorized-source.mjs --list
```

## 合规边界

该项目应只接入公共领域、授权发布、创作者主动提交或明确允许索引的数据源。生产环境需要继续加入：

- 投诉下架工作流
- `infoHash`/标题/关键词黑名单
- 来源准入审核
- 搜索日志审计
- 恶意伪装资源识别
- 速率限制和反滥用策略

## 下一步

详见 [项目规划书](./docs/PROJECT_PLAN.md)。
