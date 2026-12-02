# 公网部署

## Render Free

使用根目录的 `render.yaml` 创建 Blueprint。它部署一个免费 Docker Web Service 和一个免费 Key Value 实例。Render 提供 HTTPS 与 `onrender.com` 地址。Web Service 会休眠，会话缓存重启后需要重新登录。

1. 在 [TiDB Cloud](https://tidbcloud.com/) 创建 MySQL-compatible Starter 实例，将消费上限设置为 0。创建应用专用数据库，依次执行 `db/migrations` 中的 000001、000002 和 000004 的 up SQL。Render 方案停用 Kafka，跳过含 MySQL 触发器的 000003。使用 TLS，优先把数据库网络放行范围限制为 Render 服务的出站地址及执行迁移所需的管理地址。
2. 创建私有 S3 兼容存储桶和仅具该桶权限的应用凭据。可以选用已有的对象存储，或使用 [Cloudflare R2 免费额度](https://developers.cloudflare.com/r2/pricing/)。R2 的免费额度有上限，超额可能计费。若必须保证零支出，先确认存储账户的计费设置。
3. 将源代码放入你授权的 Git 仓库，在 [Render Dashboard](https://dashboard.render.com/) 选择 New Blueprint 并连接该仓库。在控制台填写数据库 DSN 和对象存储凭据。DSN 格式为 `USER:PASSWORD@tcp(HOST:4000)/DB?tls=true`。R2 的 S3 endpoint 格式为 `https://ACCOUNT_ID.r2.cloudflarestorage.com`。敏感值保存在平台控制台。
4. 部署成功后访问服务地址的 `/healthz`。在测试账户中验证注册、保存日记、上传并下载附件，再验证一次重新部署后的数据读取。若启用自定义域名，将 `APP_ORIGIN` 设为用户实际访问的 HTTPS 地址。

Render 免费版无持久盘。应用会拒绝在 Render 上以本地附件模式启动。Render 方案的数据库使用 MySQL 协议兼容服务，真实 TiDB 环境仍需执行上线验证。

## Oracle Cloud Always Free

Oracle 方案使用单台 A1 Linux 主机运行现有 Compose 全栈，保留 MySQL、Redis、Kafka 和本地持久附件。

1. 在 OCI 主区域创建标记为 Always Free Eligible 的 A1 实例，核对实际配额和可用容量。安装 ARM64 版 Docker Engine 和 Compose 插件，将源码复制到服务器。
2. 让域名指向实例公网 IP，在 OCI 网络规则和系统防火墙放行 TCP 80/443。SSH 限制为管理地址。Compose 仅通过 Caddy 对外暴露 Web 服务。
3. 复制 `deploy/oracle.env.example` 为仓库根目录的 `.env`，更换随机数据库密码，设置 `PUBLIC_HOST` 和 `APP_ORIGIN`。执行 `sh deploy/oracle-up.sh`。
4. 打开 HTTPS 域名和 `/healthz`，验证注册、记录和附件。运行 `docker compose --profile public logs --tail 100 app caddy` 排查启动或证书问题。

MySQL、Redis、Kafka 和附件使用命名卷。定期向实例之外保存 MySQL 逻辑备份和附件归档，并验证恢复。实例存在空闲回收风险。将 Render 数据迁移到 Oracle 时，还需复制对象桶内的附件，并保留以附件 ID 命名的文件。

[Render 免费服务说明](https://render.com/docs/free) · [TiDB Starter 免费额度](https://docs.pingcap.com/tidbcloud/serverless-limitations/) · [OCI Always Free 配额](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
