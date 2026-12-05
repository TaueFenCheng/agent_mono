# Oracle Cloud Always Free 部署准备

本文记录将本仓库部署到 Oracle Cloud Always Free VM，并通过免费子域名公开访问的步骤。需要先创建 Oracle Cloud 账号；目前没有创建云资源或对外发布。

## 架构与限制

项目的完整 Web 运行依赖 Next.js、NestJS API、Python RAG、PostgreSQL/pgvector、Redis 和 MinIO。当前仓库已有 `infra/docker-compose.yml`，但其中部分端口发布到宿主机、MinIO 使用固定默认凭据，Web 构建参数也默认指向 `http://localhost:8080`。不要直接把当前 Compose 原样暴露到公网。

建议在上线前补齐以下生产配置：

- PostgreSQL、Redis、MinIO 和 API 只允许 Docker 内部网络访问；公网仅开放 SSH、HTTP、HTTPS。
- 把数据库和 MinIO 凭据改为部署环境注入的强随机值，不把真实密钥提交到 Git。
- Web 使用服务端内部地址 `http://api:8080`；浏览器可访问的 API 地址必须指向 HTTPS 公网域名，不能是 `localhost`。
- 设置非默认的 `JWT_SECRET`、登录账号密码，以及至少一个 LLM Provider 的 API Key。
- 配置数据卷备份。免费 VM 的可用性、区域容量及 Oracle 的闲置资源回收政策不等同于托管数据库的持久性保证。

## 免费地址

优先使用托管平台自带的子域名做临时预览；完整项目在单台 VM 上运行时，可申请 `is-a.dev` 子域名并将 DNS A 记录指向 VM 的公网 IP。`is-a.dev` 是社区维护的开发者子域名服务，需按其当前注册流程提交申请，不能保证名称可用或审批通过。

## Oracle VM 准备

1. 注册并登录 Oracle Cloud，创建符合 Always Free 额度的 Ampere A1 VM（Ubuntu 22.04/24.04）。区域容量可能不足；创建时确认控制台标记为 Always Free。
2. 为 VM 分配公网 IPv4，并在 VCN Security List 或 Network Security Group 仅开放 TCP 22、80、443。不要开放 PostgreSQL、Redis、MinIO Console、API 或 RAG 端口。
3. 在 VM 安装 Docker Engine 和 Docker Compose plugin，并确认 `docker compose version` 可用。
4. 把仓库部署到 VM。若 GitHub 仓库不是公开的，使用部署专用只读 Deploy Key；不要把个人访问令牌写进启动脚本。
5. 创建仅存在于 VM 上的生产环境文件，按 `infra/docker-compose.yml` 的变量要求设置数据库、对象存储、认证和模型提供商参数。权限设为仅部署用户可读。
6. 使用生产 Compose 配置构建并启动服务；首次启动后检查 Web、API、RAG 健康状态，并验证登录、流式对话和附件上传。
7. 在 `is-a.dev` 注册流程提交子域名申请。审批通过后添加 A 记录到 VM 公网 IPv4。
8. 配置 Caddy 或 Nginx 作为 HTTPS 反向代理，只将 Web 入口发布到公网。确认 TLS 正常后，再验证域名访问和登录流程。

## 上线前检查

- [ ] 免费额度和 VM 在目标区域可创建，记录实例的 Always Free 状态。
- [ ] 申请到未被占用的子域名并完成 DNS 解析。
- [ ] 生产 Compose 不公开数据库、Redis、MinIO 或内部 API 端口。
- [ ] 没有使用仓库中的默认密码或示例密钥。
- [ ] 至少配置一个有效的 Provider API Key；模型调用通常不在云主机免费额度内。
- [ ] PostgreSQL 和 MinIO 数据卷已有备份与恢复办法。
- [ ] HTTP 自动跳转到 HTTPS，防火墙只开放必要端口。
- [ ] 仓库变更已经审核；部署凭据不进入仓库或聊天记录。

## 官方资料

- [Oracle Always Free 资源与限制](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/)
- [is-a.dev 注册项目](https://github.com/is-a-dev/register)
- [is-a.dev 服务条款](https://github.com/is-a-dev/register/blob/main/TERMS_OF_SERVICE.md)
