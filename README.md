# Personal Space

面向个人长期成长与生活管理的一体化私人空间。

## 本地启动

安装 Docker 和 Compose，复制 `.env.example` 为 `.env`，并设定两个不同的随机数据库密码。首次启动会在空数据库应用迁移。

```sh
docker compose up --build
```

打开 [http://localhost:8080](http://localhost:8080) 并注册账户。MySQL、Redis、Kafka 和附件通过命名卷持久化。

如果 8080 已被占用，在 `.env` 中设置 `APP_PORT`，并将 `APP_ORIGIN` 中的端口改为同一个值。

## 公网部署

优先部署到 Render Free 时，使用 [Render Blueprint](render.yaml) 和 [公网部署手册](docs/DEPLOYMENT.md)。同一份手册也包含 Oracle A1 部署与备份步骤。

在 OCI Always Free A1 或兼容 Docker 的服务器上，将域名解析到服务器，设置 `PUBLIC_HOST` 为域名，设置 `APP_ORIGIN` 为同一个域名的 HTTPS 地址。对公网开放 TCP 80 和 443，并执行：

```sh
docker compose --profile public up -d --build
```

保留 MySQL 数据和附件卷的站外备份。更新已有数据库时按顺序应用新的 *.up.sql 文件。Docker 初始化脚本只在空数据卷上执行。

## 独立构建与检查

- 后端使用 Go 1.26，执行 `go test ./...`。
- 前端使用 Node.js 24，在 `apps/web` 执行 `npm ci` 与 `npm run build`。
- 服务启动后，可在独立的测试数据库上运行 `node scripts/smoke.mjs`。脚本会创建两个测试账户，验证账户隔离、附件、订阅轮换和回收站。

## 方案与范围

- [产品需求文档](docs/PRD.md)
- [技术方案文档](docs/TECHNICAL_DESIGN.md)

当前版本覆盖主要模块的基础记录，提供账户隔离、附件下载、搜索、七天概览、回收站与只读日历订阅。完整 PRD 中的高级日历、自动化复盘、训练分析及学习工作流仍待完善。
