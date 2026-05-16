# SeekMagnet 项目规划书

## 1. 项目目标

SeekMagnet 是一个面向公开、授权、公共领域影视资源的磁力元搜索平台。系统目标是通过多个来源聚合搜索结果，并在不同网络条件下自动选择可用来源，提供稳定、可维护、可扩展的搜索体验。

## 2. 当前 MVP

当前仓库已经完成前端可运行 MVP：

- React + TypeScript + Vite
- 插件化来源模型
- Internet Archive 真实来源适配器
- 11 个外部来源登记为待合规审核来源
- 模拟来源适配器
- 聚合搜索、过滤、去重、排序、评分
- 来源启用/禁用
- 来源健康与合规信息展示
- 美化后的搜索工作台 UI

当前版本包含本地演示来源和 Internet Archive 真实来源。
Internet Archive 适配器会访问官方公开 API，并只查询带有公共领域或 Creative Commons 授权标记、且包含 Archive BitTorrent 的条目。
截图中的 11 个磁力站点已加入来源注册表，但被标记为待审核或无效来源；当前版本不会访问或抓取这些站点。

## 3. 推荐生产架构

```text
Web App
  |
API Gateway
  |
Search Service  ---- OpenSearch / Elasticsearch
  |
Aggregation Service
  |
Source Adapter Registry
  |-- Adapter A
  |-- Adapter B
  |-- Adapter C
  |
Queue Workers ---- Redis / BullMQ / Celery
  |
PostgreSQL
```

## 4. 核心模块

### 前端

- 搜索首页和结果页
- 高级筛选
- 资源详情
- 来源状态
- 投诉举报入口
- 后台管理

### 后端

- 搜索 API
- 来源注册中心
- 聚合服务
- 去重服务
- 排序评分服务
- 健康检测服务
- 合规屏蔽服务

### 数据层

- PostgreSQL：资源、来源、下架记录、举报、审计日志
- Redis：热门搜索缓存、限流、异步任务状态
- OpenSearch：全文检索、排序、聚合筛选

## 5. 来源适配器设计

每个来源都应该是独立适配器：

```ts
interface SourceAdapter {
  profile: SourceProfile
  healthCheck(): Promise<HealthStatus>
  search(request: SearchRequest): Promise<RawSourceResult[]>
  normalize(raw: RawSourceResult, query: string): ResourceItem
}
```

主搜索流程只面向接口，不直接读取具体来源字段。这样新增、删除、降级来源时不会影响主体架构。

## 6. 排序策略

### 相关度

- 标题命中
- 标签命中
- 年份命中
- 清晰度命中
- 来源可信度

### 热度

- 做种数
- 下载量
- 吸血数比例
- 发布时间新鲜度

### 大小

所有大小统一转成 bytes，再进行排序或区间筛选。

### 时间

优先使用来源发布时间 `publishedAt`，缺失时再使用本站发现时间。

## 7. 网络环境策略

来源配置中保留 `supportedModes`：

- `auto`
- `domestic`
- `global`
- `stable`

生产环境建议部署多区域健康检测节点，并将来源可用性写入共享状态。用户搜索时按当前节点和网络模式选择可用来源。

## 8. 合规与风控

生产环境必须补齐：

- 版权投诉入口
- 下架审核后台
- `infoHash` 黑名单
- 标题关键词黑名单
- 来源黑名单
- 用户行为限流
- 搜索审计日志
- 高风险内容识别

## 9. 里程碑

### 第一阶段：MVP

- 完成当前前端工作台
- 完成模拟聚合搜索
- 完成来源适配器接口

### 第二阶段：真实后端

- FastAPI 或 NestJS
- PostgreSQL
- Redis
- OpenSearch
- 后端适配器注册中心

### 第三阶段：后台和风控

- 来源管理后台
- 下架管理
- 黑名单管理
- 健康监控
- 搜索审计

### 第四阶段：多区域部署

- 国内可访问节点
- 全球节点
- 多节点健康检测
- 搜索结果缓存和同步

## 10. 推荐技术栈

前端：

- React / Next.js
- TypeScript
- Tailwind CSS 或 CSS Modules

后端：

- FastAPI + Celery
- 或 NestJS + BullMQ

基础设施：

- PostgreSQL
- Redis
- OpenSearch
- Docker Compose
- Prometheus + Grafana

## 11. 验收标准

- 单个来源故障不影响整体搜索
- 新增来源不需要修改主搜索流程
- 搜索结果可按相关度、热度、大小、时间排序
- 重复资源可按 `infoHash` 合并
- 来源可按网络模式动态选择
- 管理端可快速禁用问题来源
- 合规下架链路可审计
