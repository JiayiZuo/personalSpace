# Personal Space 技术方案文档

> 版本：v0.1（评审稿）  
> 日期：2026-12-01  
> 技术选型：Go + MySQL + Redis + Kafka + React + TypeScript

## 1. 方案目标

在保证首期交付速度的同时，为后续模块增长、异步处理、数据分析和多用户能力预留清晰边界。建议采用“模块化单体 + 异步事件”的起步架构，而非直接拆分微服务：业务仍在一个 Go 服务内按领域隔离，MySQL 保证核心事务，Redis 提供缓存与短期状态，Kafka 承担可靠的领域事件分发。

## 2. 总体架构

```text
React Web / PWA
       |
       | HTTPS / REST (JSON)
       v
Go API（模块化单体）
  |-- Auth / User
  |-- Planning / Calendar
  |-- Climbing
  |-- Learning
  |-- Journal
  |-- Wardrobe
  |-- Review / Search
       |
       +---- MySQL：业务真相与事务
       +---- Redis：缓存、会话、限流、短期队列
       +---- Kafka：领域事件、异步任务、统计投影
       +---- Object Storage：图片/视频/附件（可先本地兼容）

Kafka Consumers
  |-- Notification Worker
  |-- Metrics / Review Projector
  |-- Search Index Projector
  |-- Media Metadata Worker
```

### 2.1 架构取舍

- 模块化单体减少部署和分布式事务成本，领域边界使未来可按需拆分服务。
- MySQL 是唯一核心数据事实源；Redis 缓存可随时重建。
- Kafka 不处于用户请求的强依赖路径。Kafka 暂时不可用时，核心写入仍通过 Outbox 保证最终投递。
- 首期搜索使用 MySQL FULLTEXT 或结构化筛选；数据量和语言分词需求增长后再引入 OpenSearch。
- 附件通过存储接口读写本地持久目录。S3 兼容实现放在独立文件，默认停用，装配处保留注释示例。默认启动无需云端凭据。

## 3. 技术栈建议

### 3.1 后端

| 类别 | 建议 | 说明 |
| --- | --- | --- |
| 语言 | Go 1.25+ | 以实施时稳定版本为准 |
| HTTP | `net/http` + chi | 轻量、标准库友好；也可评审 Gin |
| 数据访问 | sqlc + database/sql | SQL 明确、类型安全、便于性能控制 |
| 数据迁移 | golang-migrate | 版本化 schema |
| 配置 | 环境变量 + YAML/TOML | 敏感配置只通过环境/密钥系统注入 |
| 校验 | go-playground/validator | 请求参数校验 |
| 认证 | Argon2id + 服务端会话 | 浏览器场景优先 HttpOnly Cookie |
| 日志 | slog（JSON） | 结构化日志和 request ID |
| Kafka | franz-go | Producer/Consumer、事务和可观测性较完整 |
| Redis | go-redis | 缓存、限流和会话 |
| 测试 | testing + testcontainers-go | 单元、集成与契约测试 |

具体依赖版本在编码启动时锁定并核查兼容性，文档不提前绑定可能过期的小版本。

### 3.2 前端

| 类别 | 建议 | 说明 |
| --- | --- | --- |
| 基础 | React + TypeScript + Vite | SPA/PWA 起步 |
| 路由 | React Router | 模块级路由和懒加载 |
| 服务端状态 | TanStack Query | 请求缓存、失效和乐观更新 |
| 本地状态 | Zustand | 仅放 UI/编辑草稿等客户端状态 |
| UI | Ant Design + Design Tokens | 快速实现复杂表单、日历和淡紫主题 |
| 样式 | CSS Modules / CSS Variables | 业务样式隔离和主题变量 |
| 表单 | React Hook Form + Zod | 表单性能、校验与类型推导 |
| 图表 | Apache ECharts | 趋势、日历热力图、雷达图 |
| 编辑器 | Tiptap（Markdown 转换） | 结构化编辑、代码块与关联扩展 |
| 测试 | Vitest + Testing Library + Playwright | 单元、组件和端到端测试 |

### 3.3 基础设施

- 开发环境：Docker Compose 启动 MySQL、Redis 和 Kafka（KRaft），附件挂载本地目录。
- 公网首选 OCI Always Free A1 单机，采用 Docker Compose 和 ARM64 镜像。官方当前列出 2 OCPU、12 GB 内存及总计 200 GB 免费块存储。上线前核对注册区配额、实例库存和费用标识，空闲实例可能被回收。MySQL、Kafka 和附件使用持久卷，另做站外加密备份。Caddy 提供公网 HTTPS，数据库及消息组件留在容器私网。[OCI 免费资源说明](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- 反向代理：Caddy 或 Nginx，负责 TLS、压缩和静态资源缓存。
- CI：lint、类型检查、单测、集成测试、前端构建、镜像构建和迁移检查。

## 4. 后端领域设计

### 4.1 模块边界

```text
internal/
  platform/       # config、db、redis、kafka、http、observability
  identity/       # 用户、认证、会话、偏好
  planning/       # 目标、任务、事件、习惯、周期复盘
  climbing/       # 训练计划、会话、线路、动作、身体反馈
  learning/       # 技能、项目、资料、笔记、复习、计时
  journal/        # 灵感、日记、标签、关联、版本
  wardrobe/       # 单品、Look、穿着记录
  analytics/      # 指标投影、仪表盘查询
  notification/   # 提醒规则与发送状态
```

每个领域包含 `domain`、`application`、`repository`、`transport` 等内部层次，但避免为了形式创建过多空接口。跨模块写操作通过应用服务和领域事件协作，禁止直接修改其他模块的数据表。

### 4.2 统一基础模型

- ID：UUIDv7（数据库使用 `BINARY(16)` 或明确评审后使用 `CHAR(36)`）。
- 时间：数据库统一存 UTC，API 使用 RFC 3339，展示时按用户时区转换。
- 金额：使用最小货币单位整数 + ISO 货币代码。
- 软删除：用户内容保留 `deleted_at`，由回收站策略最终清理。
- 并发控制：可编辑聚合保留 `version`，更新时使用乐观锁。
- 标签：统一标签表和实体关联表；跨模块引用采用受控的实体类型 + ID。

## 5. 数据模型草案

### 5.1 账户与通用能力

- `users`：账户、状态、时区、locale。
- `user_credentials`：密码哈希、密码更新时间。
- `sessions`：会话元数据、过期时间、撤销状态。
- `user_preferences`：主题、周起始日、难度体系、提醒设置。
- `tags`、`entity_tags`：统一标签。
- `attachments`：对象键、类型、大小、校验值、归属实体。
- `entity_links`：来源实体、目标实体、关系类型。
- `audit_logs`：安全和高价值操作记录。
- `outbox_events`：待投递领域事件。

### 5.2 规划与日程

- `goals`：周期、父目标、指标、目标值、当前值、状态。
- `milestones`：目标里程碑、日期、完成状态。
- `tasks`、`task_dependencies`：任务、子任务和依赖。
- `calendar_events`：起止时间、全天标记、重复规则、来源实体。
- `reminders`：提醒时间/偏移、通道、状态。
- `habits`、`habit_checkins`：习惯规则和每日记录。
- `reviews`：周期类型、起止日期、结构化指标、复盘正文。

重复日程建议存 RRULE 和例外日期，不预生成无限实例；查询窗口内动态展开并缓存。

### 5.3 攀岩

- `climbing_profiles`：偏好难度体系和个人参数。
- `climbing_plans`、`climbing_plan_items`：训练周期和计划动作。
- `climbing_sessions`：时间、地点、类型、RPE、疲劳。
- `climbing_routes`：线路/问题及风格信息。
- `climbing_attempts`：难度、尝试序号、结果、失败原因。
- `climbing_exercises`、`climbing_sets`：专项训练动作与组记录。
- `body_checkins`：身体部位、疼痛与备注（敏感字段）。

抱石使用 V Scale，难度攀岩使用 YDS（如 5.11a）。保存体系和规范等级，并按各自体系的等级顺序统计。

### 5.4 学习

- `skill_domains`、`skill_nodes`、`skill_edges`：技能树/图。
- `learning_projects`、`learning_milestones`：学习项目与成果。
- `learning_resources`：书籍、课程、文章和状态。
- `notes`、`note_versions`：笔记与有限历史版本。
- `study_sessions`：计时时长、关联项目和总结。
- `review_cards`、`review_attempts`：复习卡和评分。

### 5.5 日记与灵感

- `entries`：统一承载 `inspiration`、`journal` 类型，含标题、正文、心情和发生时间。
- `entry_versions`：重要编辑历史。
- 标签、附件及业务关联使用通用表。

正文建议同时保存编辑器 JSON 与派生纯文本；JSON 用于无损编辑，纯文本用于搜索和导出。

### 5.6 衣橱

- `wardrobe_items`：品类、颜色、季节、价格、状态等。
- `looks`、`look_items`：穿搭组合及单品关系。
- `wear_logs`：日期、Look、实际单品、场景、评分。
- `care_logs`：清洗、维修和状态变更。
- `beauty_products`、`makeup_looks`、`makeup_look_items`：独立美妆数据，妆容可选关联穿搭 Look。

## 6. API 设计

### 6.1 约定

- 前缀：`/api/v1`。
- REST 资源风格，复杂动作使用明确子资源或命令端点。
- 响应统一包含 `data`；错误包含 `code`、`message`、`details`、`requestId`。
- 列表使用游标分页；日历窗口类查询使用明确的 `from`/`to`。
- 写接口支持 `Idempotency-Key`，重要更新支持版本号或 `If-Match`。
- OpenAPI 作为接口契约并生成 TypeScript client；Postman CLI 可用于集合验证和 CI 契约测试。

### 6.2 代表性接口

```http
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/today?date=2026-12-01

GET    /api/v1/goals?period=year&date=2026-12-01
POST   /api/v1/goals
PATCH  /api/v1/goals/{id}
GET    /api/v1/calendar?from=...&to=...
POST   /api/v1/tasks
POST   /api/v1/habits/{id}/check-ins
POST   /api/v1/reviews/generate

POST   /api/v1/climbing/sessions
POST   /api/v1/climbing/sessions/{id}/attempts
GET    /api/v1/climbing/analytics?from=...&to=...

POST   /api/v1/learning/projects
POST   /api/v1/learning/study-sessions
GET    /api/v1/learning/review-queue

POST   /api/v1/entries
GET    /api/v1/entries?type=journal&tag=...
POST   /api/v1/entries/{id}/convert-to-task

POST   /api/v1/wardrobe/items
POST   /api/v1/wardrobe/looks
POST   /api/v1/wardrobe/wear-logs

GET    /api/v1/search?q=...
POST   /api/v1/exports
```

### 6.3 Today 聚合接口

`GET /today` 由后端聚合当日目标、任务、事件、习惯和业务安排，减少首页瀑布请求。模块内详情仍独立加载。聚合接口只读，允许短时间缓存；任一相关写入后通过版本键使缓存失效。

### 6.4 日历导出与订阅

- `GET /api/v1/calendar/export.ics` 要求登录。只读订阅使用独立 URL，由登录用户创建、轮换或撤销。服务端生成随机令牌，仅保存摘要，日志和监控过滤完整订阅 URL。
- 订阅查询由令牌解析出账户，返回用户明确选择共享的日程。默认仅共享时间和忙碌状态，标题可单独开启。酒店地址、备注和其他模块正文不进入订阅。响应使用 HTTPS 和 `Cache-Control: private, no-store`。撤销阻止后续读取，客户端已缓存内容可能继续显示。
- Go 的 ICS 编码器输出稳定 UID、UTC 时间和全天日期。基础重复日程使用每日、每周和每月 RRULE。Apple、Google 和 Outlook 的实际刷新频率与兼容性在联调时验证。[iCalendar RFC 5545](https://www.rfc-editor.org/rfc/rfc5545)

## 7. Redis 设计

Redis 只承载可重建或有明确生命周期的数据：

- 服务端会话及会话撤销状态。
- 请求限流、登录失败计数、一次性 token。
- Today 聚合、仪表盘、重复事件展开结果的短 TTL 缓存。
- 草稿自动保存的短期副本（最终仍持久化 MySQL）。
- 分布式锁仅用于极少数任务协调，不用于业务正确性的核心保证。

Key 示例：`ps:{env}:user:{userID}:today:{date}:v{version}`。统一 TTL、命名和最大对象大小，避免将 Redis 变成第二数据库。

## 8. Kafka 与异步一致性

### 8.1 事件主题

- `personal-space.domain-events.v1`：通用领域事件，按 `user_id` 分区保证单用户有序。
- `personal-space.notifications.v1`：提醒调度与发送。
- `personal-space.analytics.v1`：统计投影更新。
- `personal-space.dlq.v1`：超过重试阈值的失败消息。

事件类型示例：`task.completed.v1`、`climbing.session.logged.v1`、`study.session.logged.v1`、`entry.created.v1`、`wardrobe.item.worn.v1`。

### 8.2 Outbox 流程

1. 业务数据和 `outbox_events` 在同一 MySQL 事务写入。
2. Relay 按批读取未发布事件并发送 Kafka。
3. 发送成功后标记 published；异常按退避策略重试。
4. Consumer 使用事件 ID 做幂等处理，并维护处理记录或幂等键。
5. 统计投影允许最终一致，核心详情始终可从业务表读取。

### 8.3 首期启用策略

Kafka 环境从第一阶段搭建，但只用于通知、统计投影和搜索文本更新。普通 CRUD 不同步等待 Kafka。这样既验证事件链路，又不让基础功能受消息系统可用性影响。

## 9. 前端架构

```text
src/
  app/            # router、providers、theme、query client
  pages/          # 路由页面
  features/       # goal、task、calendar、climbing...
  entities/       # 领域模型与展示组件
  shared/         # ui、api、hooks、utils、types
  widgets/        # Today、Dashboard 等组合组件
```

- API 类型由 OpenAPI 生成，避免手写前后端重复模型。
- TanStack Query 管理远端状态；组件内不复制服务端数据为全局 store。
- 列表/日历更新可乐观响应，失败时回滚并保留用户输入。
- 大模块路由懒加载，图表和编辑器按需加载。
- 设计 token 统一颜色、间距、圆角、字体和状态色。

### 9.1 主题 Token 示例

```ts
export const theme = {
  colorPrimary: '#8B7CC8',
  colorPrimaryHover: '#7565B8',
  colorBgLayout: '#F8F7FC',
  colorBgContainer: '#FFFFFF',
  colorText: '#272433',
  colorTextSecondary: '#6F6A7D',
  colorBorder: '#E4E0ED',
  borderRadius: 12,
};
```

支持浅色主题作为 MVP；深色主题可预留 token，但不建议首期同时打磨两套视觉。

## 10. 安全与隐私

- 全站 HTTPS，Cookie 设置 `HttpOnly`、`Secure`、`SameSite=Lax/Strict`。
- 密码使用 Argon2id，并配置合理的内存和时间成本。
- Cookie 会话写接口实施 CSRF 防护；登录和敏感接口限流。
- 数据访问层所有查询必须带 `user_id` 作用域，为未来多用户隔离做准备。
- 附件采用签名 URL，校验 MIME、扩展名和大小；生产环境增加恶意文件扫描。
- 日记、身体状态等敏感字段可在 P2 引入应用层字段加密；密钥与数据库分离。
- 日志不记录密码、正文、token、完整 Cookie 或敏感健康内容。
- 备份需加密，定期执行恢复演练；删除账户需覆盖业务数据和对象存储。

## 11. 性能、可靠性与可观测性

### 11.1 性能目标

- API 普通读请求 p95 < 300ms，普通写请求 p95 < 500ms（不含上传）。
- Today 聚合接口 p95 < 500ms。
- 列表默认分页 20–50 条，日历查询限制最大窗口。
- 图片生成缩略图，前端使用响应式尺寸和懒加载。

### 11.2 可靠性

- 写操作使用事务，Kafka 通过 Outbox 保证最终投递。
- 定时任务采用租约/幂等设计，允许重复执行而不重复产生业务结果。
- MySQL 每日全量 + binlog 增量备份；附件执行版本化或快照备份。
- 建议目标：RPO 24 小时（初期）/ 1 小时（公网正式使用），RTO 4 小时。

### 11.3 可观测性

- 日志：结构化 JSON，贯穿 `request_id`、`user_id`（脱敏）和 trace ID。
- 指标：请求耗时/错误率、数据库连接池、缓存命中率、Kafka lag、Outbox 积压。
- 链路：OpenTelemetry，导出到可选的观测后端。
- 健康检查拆分 liveness/readiness；Kafka 不作为 API readiness 的硬阻塞条件。

## 12. 测试策略

- 后端单元测试：领域规则、周期边界、难度换算、复习算法。
- 后端集成测试：真实 MySQL/Redis/Kafka 容器、事务和 Outbox。
- API 契约测试：OpenAPI lint、生成客户端编译、Postman collection 回归。
- 前端组件测试：表单、状态、可访问性和关键交互。
- E2E：首次登录、创建目标与任务、训练记录、学习记录、日记、穿搭闭环、导出恢复。
- 时区测试：跨日、跨周、夏令时、季度/年度边界。
- 迁移测试：空库升级、已有数据升级、失败回滚预案。

## 13. 建议仓库结构

```text
personalSpace/
  apps/
    api/                 # Go API 启动入口
    worker/              # Kafka consumer / scheduler
    web/                 # React + TypeScript
  internal/              # Go 业务模块
  db/
    migrations/
    queries/
  api/
    openapi.yaml
    postman/
  deploy/
    docker-compose.yml
  docs/
  Makefile
  go.mod
```

若希望前后端独立发布，也可采用 `backend/`、`frontend/`，但单仓库仍更适合个人项目的原子变更和统一 CI。

## 14. 实施阶段

### Phase 0：工程基线（约 1 周）

- Monorepo、Docker Compose、数据库迁移、OpenAPI、CI。
- 登录、会话、用户偏好、主题 token、基础布局。
- 日志、错误模型、Outbox/Kafka 最小链路。

### Phase 1：规划闭环（约 2 周）

- 目标、任务、日历、习惯、今日工作台。
- 周/月复盘与基础指标。
- 响应式导航和全局快速创建。

### Phase 2：成长模块（约 2–3 周）

- 攀岩训练计划/日志/趋势。
- 学习项目/笔记/计时/复习队列。

### Phase 3：生活记录（约 2 周）

- 灵感、日记、标签、关联、版本与附件。
- 衣橱、Look、穿着记录和基础统计。

### Phase 4：收口（约 1–2 周）

- 全局搜索、跨模块仪表盘、数据导出与恢复验证。
- 性能、安全、无障碍和 E2E 测试。
- 部署、备份、监控和使用文档。

## 15. 主要风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 模块过多导致 MVP 延期 | 高 | 先打通每个模块最小闭环，高级分析后移 |
| Kafka 增加运维负担 | 中 | 只用于异步路径，核心请求通过 Outbox 解耦 |
| 日历重复规则复杂 | 高 | 采用标准 RRULE 库，限制首期编辑能力并强化边界测试 |
| 富文本与 Markdown 转换丢失 | 中 | 以编辑器 JSON 为主存储，Markdown 为导出格式 |
| 跨模块通用关联失控 | 中 | 统一实体类型注册表，服务层校验目标归属和存在性 |
| 健康/训练建议被误用 | 中 | 仅展示趋势和规则提示，明确不构成医疗建议 |
| 图片视频快速膨胀 | 中 | 限额、压缩、缩略图、生命周期和对象存储监控 |

## 16. 已确认的实施方向

开放注册并按账户隔离查询、附件和导出。Go 采用模块化单体，前端采用 Ant Design。免费公网部署优先验证 OCI Always Free，附件默认写入本地持久目录，云存储实现默认停用。

