# Barbell Financial Console

自托管的个人资产负债与工资分配控制台。把资产按「安全端 / 进攻端 / 中性 / 加密」分池，工资按比例自动拆分，多人使用各自独立账本；行情取腾讯财经、新浪、东方财富三源。

- 前端：Vue 3 + TypeScript + Vite + UnoCSS + Element Plus
- 后端：Spring Boot 3 + MySQL 8 + Flyway
- 部署：nginx 反代 + systemd，单机即可跑

## 功能

- **总览**：资产分池、安全线、恐惧贪婪指数、月度脉搏
- **工资分配**：按比例拆分工资（给爸妈 / 安全垫 / 美股种子 / 快乐基金 / 旅游基金），支持发薪日、结转、汇款记录
- **账户**：人民币池、港币池、美股持仓（现价自动拉取）、券商现金、加密池
- **行情**：腾讯财经主源 → 新浪兜底（唯一带盘前/盘后价） → 东方财富再兜底
- **多用户**：邀请码注册、管理员重置密码，每个账号的数据按 `user_id` 隔离

## 快速开始（前端）

需要 Node.js 22+ 和 npm。

```bash
npm install
npm run dev
```

打开 <http://localhost:8888>。

- `.env.development` 中 `VITE_API_TARGET` 为空时，前端运行在**本地 mock 模式**：数据存浏览器 localStorage，不需要后端，方便先看界面。
- 需要连真实后端时，把 `VITE_API_TARGET` 改成后端地址（例如 `http://127.0.0.1:8081`）后重启 `npm run dev`。

## 后端

需要 Java 17、Maven 3.9+、MySQL 8。

```bash
mysql -uroot -p -e "CREATE DATABASE pbfc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
cd backend
APP_DB_PASSWORD=your-db-password APP_JWT_SECRET=$(openssl rand -base64 48) mvn spring-boot:run
```

Flyway 会自动建表。主要环境变量：

| 变量 | 说明 |
| --- | --- |
| `APP_DB_URL` / `APP_DB_USERNAME` / `APP_DB_PASSWORD` | MySQL 连接 |
| `APP_JWT_SECRET` | JWT 签名密钥，至少 32 字节 |
| `APP_BOOTSTRAP_USERNAME` / `APP_BOOTSTRAP_PASSWORD` | 仅在 `app_user` 表为空时创建初始账号 |
| `APP_REGISTER_INVITE_CODE` | 邀请码注册；留空 = 关闭注册 |
| `APP_ADMIN_TOKEN` | 管理员重置密码令牌；留空 = 关闭该接口 |
| `APP_HOST` / `APP_PORT` | 默认 `127.0.0.1:8081`，由 nginx 反代 |
| `APP_CORS_ORIGINS` | 同源部署留空；前后端分域时填前端 Origin |

首次启动用 bootstrap 账号登录，登录后在设置页改密码。开启邀请码后，登录页会出现「使用邀请码注册」；管理员帮同事重置密码：

```bash
curl -X POST https://finance.example.com/api/auth/admin/reset-password \
  -H 'Content-Type: application/json' \
  -H "X-Admin-Token: $APP_ADMIN_TOKEN" \
  -d '{"username":"同事账号","new_password":"至少8位的新密码"}'
```

## 打包

```bash
npm run build            # 前端产物在 dist/
cd backend
mvn -q -DskipTests package   # 后端产物在 backend/target/*.jar
```

## 部署

`deploy/` 提供了 nginx 配置、systemd 单元和环境变量示例，基本步骤：

1. 前端 `dist/` 放到 nginx 的 `root`（示例 `/srv/pbfc/dist`）
2. 后端 jar 放到 `/deploy/java/run/pbfc-backend.jar`，环境变量写入 `/etc/pbfc/backend.env`
3. nginx 反代 `/api/` 到 `127.0.0.1:8081`，并保留 `/api/tencent`、`/api/sina-hq`、`/api/em-quote` 三个行情路径
4. 公网访问建议配 HTTPS（certbot 或云厂商证书）+ 安全组限制来源 IP；纯 HTTP 下账号密码是明文传输

## 目录结构

```
src/          前端（视图、组件、store、工具）
backend/      Spring Boot 后端（Flyway 迁移、JWT、多用户）
deploy/       nginx / systemd / env 示例
server/       可选的 Node BFF（没有 Java 时兜底）
share/        账本 JSON 模板
```

## 数据与隐私

- 账本存在自己的 MySQL 里，按用户隔离；仓库中的初始数据是演示值，不含真实账本
- 备份：`mysqldump`；前端设置页也支持导出 / 导入 JSON

## 开发

```bash
npm run lint
npm run build
cd backend && mvn test
```

## License

[MIT](./LICENSE)
