# FlowOps 深度重构方案

本文档规划第二轮深度重构：把第一轮保留的 `FLOWOPS_*` 环境变量、`flowops` 数据库与 Docker 命名、Java 包名 `com.flowops`、演示邮箱等底层旧名，逐步迁移为 `FlowOps` 体系。

第一轮已经完成的是产品展示层改名和科研入口删除。第二轮不应该再靠“全仓搜索替换”硬推，而要按运行 seam 拆开：配置 seam、部署 seam、Java 包 seam、演示数据 seam、文档 seam。每个 seam 独立验证，避免一个重命名同时击穿启动、数据库、测试和部署脚本。

## 1. 总原则

### 推荐目标名

| 类别 | 当前 | 目标 |
| --- | --- | --- |
| 产品名 | FlowOps | FlowOps |
| 环境变量前缀 | `FLOWOPS_` | `FLOWOPS_` |
| Spring 配置前缀 | `flowops.*` | `flowops.*` |
| Java 包名 | `com.flowops` | `com.flowops` |
| Maven 坐标 | `com.flowops:flowops-backend` | `com.flowops:flowops-backend` |
| Docker 镜像 | `flowops-backend`, `flowops-frontend` | `flowops-backend`, `flowops-frontend` |
| Compose project | `flowops-prod` | `flowops-prod` |
| 数据库名 | `flowops` | `flowops` |
| 数据库用户 | `flowops` / `flowops_app` | `flowops` / `flowops_app` |
| Volume | `flowops-postgres-data`, `flowops-minio-data` | `flowops-postgres-data`, `flowops-minio-data` |
| Demo 邮箱 | `admin@flowops.local`, `member@flowops.local` | `admin@flowops.local`, `member@flowops.local` |
| MinIO bucket | `flowops` | `flowops` |

### 兼容策略

最稳妥的方式是两阶段配置迁移：

1. 第一个提交引入 `FLOWOPS_*`，但保留 `FLOWOPS_*` fallback；
2. 所有脚本、Compose、文档切到 `FLOWOPS_*`；
3. 验证一轮后，再删除旧的 `FLOWOPS_*` fallback。

这样本地和生产环境不会因为少一个变量突然启动失败，也方便在面试演示时解释：“我不是简单改名字，而是做了一次可兼容、可回滚的产品化重构。”

## 2. 当前旧名分布

基于当前仓库扫描，旧名大致分布如下：

| 旧名类型 | 涉及范围 | 风险 |
| --- | --- | --- |
| `FLOWOPS_` | `application.yml`、Compose、生产 env、脚本、文档 | 高：直接影响启动和部署 |
| `flowops` 小写 | Docker 镜像、volume、数据库名、Spring 配置前缀、Prometheus、MinIO bucket、文档 | 高：影响已有数据、监控、对象存储 |
| `com.flowops` | 后端主代码与测试约 100 个 Java 文件 | 中高：机械迁移多，但可由编译兜底 |
| `FlowOps` 大写品牌 | 文档、通知文案、类名 `FlowOpsApplication` | 中：多为展示和类命名 |
| `admin@flowops.local` / `member@flowops.local` | bootstrap 默认值、登录按钮、smoke 脚本、文档 | 中：改完后旧数据库中的账号不会自动变 |

## 3. 推荐提交切片

### Commit 1：建立 FlowOps 配置别名，不删除旧变量

目标：让后端优先读取 `FLOWOPS_*`，但没有设置时继续兼容 `FLOWOPS_*`。

涉及文件：

- `backend/src/main/resources/application.yml`
- `backend/src/main/java/com/flowops/config/ProductionReadinessGuard.java`
- `backend/src/test/java/com/flowops/config/ProductionReadinessGuardTest.java`
- `scripts/check-prod-env.sh`

建议做法：

- Spring 配置从：

```yaml
url: ${FLOWOPS_DATASOURCE_URL:jdbc:postgresql://localhost:5432/flowops}
```

改成：

```yaml
url: ${FLOWOPS_DATASOURCE_URL:${FLOWOPS_DATASOURCE_URL:jdbc:postgresql://localhost:5432/flowops}}
```

- 顶层配置 prefix 从 `flowops:` 改成 `flowops:`，同时 Java `@Value` 临时保留 fallback：

```java
@Value("${flowops.registration.mode:${flowops.registration.mode:open}}")
```

- `check-prod-env.sh` 增加一个 `value_of_any FLOWOPS_X FLOWOPS_X` 辅助函数，先检查新变量；旧变量存在时给 warning，但不立刻失败。

验收：

- 不设置任何新变量，本地仍可启动；
- 设置 `FLOWOPS_*` 后能覆盖旧变量；
- 后端测试通过。

### Commit 2：本地 Docker/开发环境切换到 FlowOps 命名

目标：开发启动时默认创建 FlowOps 镜像、数据库和 volume。

涉及文件：

- `docker-compose.yml`
- `backend/src/main/resources/application.yml`
- `backend/Dockerfile`
- `docker/prometheus/prometheus.yml`
- `docker/prometheus/alerts.yml`
- `README.md`

建议做法：

- 镜像改为 `flowops-backend:local`、`flowops-frontend:local`；
- 本地数据库默认值改为 `flowops`；
- 本地数据库用户默认值改为 `flowops`；
- volume 改为 `flowops-postgres-data`、`flowops-minio-data`；
- Spring application name 改为 `flowops-backend`；
- Hikari `ApplicationName` 改为 `flowops-backend`；
- Dockerfile 中 Linux 用户和 group 可从 `flowops` 改为 `flowops`。

重要提醒：

- 改 volume 名会导致 Docker Compose 创建一套全新的空数据库。这是合理的，但要在 README 里明确说明；
- 如果要迁移旧数据，需要单独执行 `pg_dump` / `pg_restore`，不要让重命名提交偷偷迁移数据。

验收：

- `docker compose down` 后 `docker compose up -d --build`；
- `docker compose ps` 全部 healthy；
- `scripts/smoke-prod.sh`、`scripts/workflow-smoke.sh`、`scripts/operating-cashflow-smoke.sh` 通过。

### Commit 3：生产部署配置切换到 FlowOps

目标：生产文件不再暴露 FlowOps 品牌，但保留一个版本的旧变量兼容说明。

涉及文件：

- `.env.production.example`
- `docker-compose.prod.yml`
- `docker/caddy/Caddyfile`
- `scripts/deploy-prod.sh`
- `scripts/backup-prod.sh`
- `scripts/restore-prod.sh`
- `scripts/check-prod-env.sh`
- `docs/PRODUCTION_RUNBOOK.md`
- `docs/GO_LIVE_CHECKLIST.md`

建议做法：

- `.env.production.example` 全部改为 `FLOWOPS_*`；
- Compose project 默认值改为 `flowops-prod`；
- 生产镜像改为 `flowops-backend:prod`、`flowops-frontend:prod`；
- backup 默认目录从 `/data/flowops-backups` 改为 `/data/flowops-backups`；
- Caddy 使用 `FLOWOPS_PUBLIC_HOST`、`FLOWOPS_TLS_EMAIL`、`FLOWOPS_MINIO_BUCKET`；
- Prometheus job 名从 `flowops-backend` 改为 `flowops-backend`。

验收：

- `scripts/check-prod-env.sh` 对 `FLOWOPS_*` example 能正确指出 placeholder；
- 用替换后的真实 env 执行 `docker compose -f docker-compose.prod.yml --env-file .env.production config` 通过；
- README 中生产部署命令全切到 `FLOWOPS_*`。

### Commit 4：Java 包名迁移 `com.flowops` → `com.flowops`

目标：后端代码命名从根包开始切换，减少源码层旧品牌暴露。

涉及范围：

- `backend/src/main/java/com/flowops/**`
- `backend/src/test/java/com/flowops/**`
- `backend/pom.xml`

建议做法：

- 目录迁移：

```text
backend/src/main/java/com/flowops    -> backend/src/main/java/com/flowops
backend/src/test/java/com/flowops    -> backend/src/test/java/com/flowops
```

- 包声明和 import 批量改：

```text
package com.flowops... -> package com.flowops...
import com.flowops...  -> import com.flowops...
```

- 主类改名：

```text
FlowOpsApplication -> FlowOpsApplication
```

- Maven 坐标改为：

```xml
<groupId>com.flowops</groupId>
<artifactId>flowops-backend</artifactId>
<name>flowops-backend</name>
<description>FlowOps Spring Boot backend</description>
```

注意：

- Flyway migration 文件名不要重写历史编号；
- 表名也不要在这个提交里改；
- Java 包迁移应尽量是机械提交，不混业务逻辑。

验收：

- `mvn -f backend/pom.xml test` 通过；
- `docker compose up -d --build` 通过；
- 所有 `com.flowops` 只允许出现在迁移说明或历史文档中。

### Commit 5：演示账号、通知文案和本地示例数据切换

目标：把 demo 层旧名换成 FlowOps 场景。

涉及文件：

- `backend/src/main/resources/application.yml`
- `backend/src/main/java/**/AuthService.java`
- `backend/src/main/java/**/NotificationService.java`
- `backend/src/main/java/**/NotificationDeliveryService.java`
- `backend/src/main/java/**/EnterpriseManagementService.java`
- `frontend/src/app/(auth)/login/page.tsx`
- `scripts/*.sh`
- `README.md`
- `docs/learning/README.md`

建议目标：

| 当前 | 目标 |
| --- | --- |
| `admin@flowops.local` | `admin@flowops.local` |
| `member@flowops.local` | `member@flowops.local` |
| `employee-xxx@flowops.local` | `employee-xxx@flowops.local` |
| `FlowOps 公司管理员` | `FlowOps 运营管理员` |
| `欢迎使用 FlowOps` | `欢迎使用 FlowOps` |
| `[FlowOps]` 通知前缀 | `[FlowOps]` |

注意：

- 如果当前 Docker volume 里已有旧账号，改默认值不会修改数据库已有用户；
- 演示环境建议配合 Commit 2 的新 volume 一起使用；
- 如果要兼容旧登录账号，可以临时在 README 写：“旧库仍可使用原账号，新库默认使用 FlowOps 账号。”

验收：

- 新空库启动后默认账号为 `admin@flowops.local`；
- 登录页按钮填入新邮箱；
- smoke 脚本默认使用新邮箱；
- 老邮箱不再出现在前端展示层。

### Commit 6：文档与学习材料全面收尾

目标：把残留的品牌叙事和旧部署路径清干净。

涉及文件：

- `README.md`
- `frontend/README.md`
- `docs/*.md`
- `docs/learning/README.md`
- `docs/FLOWOPS_REPRODUCTION_EXECUTION_SPEC.md`

建议做法：

- `docs/FLOWOPS_REPRODUCTION_EXECUTION_SPEC.md` 可以保留文件名作为历史复现说明，也可以另起 `docs/FLOWOPS_REPRODUCTION_EXECUTION_SPEC.md` 后删除旧文件；
- 旧项目来源说明中允许出现 `FlowOps`，但要明确它是“原项目/底座”，不是当前产品名；
- 所有用户操作命令切到 `FLOWOPS_*`。

验收：

- 扫描用户可见文档，只有“历史来源说明”可出现 FlowOps；
- README 启动路径、账号、生产部署都能直接复制执行。

### Commit 7：删除旧兼容变量 fallback

目标：彻底移除 `FLOWOPS_*`，完成品牌与配置体系切换。

前置条件：

- Commit 1–6 全部合并并跑通；
- README、生产 runbook、example env 都已经使用 `FLOWOPS_*`；
- 确认没有正在依赖旧变量的部署环境。

涉及文件：

- `backend/src/main/resources/application.yml`
- `scripts/check-prod-env.sh`
- `docker-compose.yml`
- `docker-compose.prod.yml`
- `scripts/*.sh`
- `docs/*.md`

验收：

```bash
rg -n "FLOWOPS_|flowops|FlowOps|com\\.flowops|test@flowops\\.com|family@flowops\\.com" \
  . \
  -g '!frontend/node_modules/**' \
  -g '!frontend/.next/**' \
  -g '!backend/target/**' \
  -g '!node_modules/**'
```

允许残留：

- 历史复现文档中用于说明原项目来源的 `FlowOps`；
- Flyway 文件名 `V9__research_grant_scenario.sql`，除非后续决定重建 migration 历史。

## 4. 数据库与 volume 迁移策略

### 本地开发推荐方案：新建 FlowOps 空库

本地复现和面试演示建议使用新 volume：

```bash
docker compose down
docker compose up -d --build
```

因为 volume 名从 `flowops-postgres-data` 改为 `flowops-postgres-data` 后，Compose 会自然创建一套新库。这样最干净，适合展示 FlowOps 的新默认账号、新公司主体和新演示数据。

### 如果要迁移旧数据

不要在代码提交里自动迁移 Docker volume。推荐显式导出导入：

```bash
docker compose exec -T postgres pg_dump -U flowops -d flowops > /tmp/flowops-before-flowops.sql
```

切换 Compose 和新数据库后：

```bash
docker compose exec -T postgres psql -U flowops -d flowops < /tmp/flowops-before-flowops.sql
```

这一步只适合真实数据迁移；面试复现不建议做，噪声太大。

## 5. 不建议立刻做的事

以下内容可以放到第三轮，而不是这次深度重命名里：

- 重写历史 Flyway migration 文件名和内容；
- 修改已经落库的表名、列名、枚举值；
- 大规模重构业务模块边界；
- 把所有“公司/家庭/主体”概念一次性改名；
- 同时切换 UI 设计系统或前端框架。

原因很简单：第二轮的目标是“品牌和部署身份归一”，不是重新设计账务系统。先把名字、配置、部署、包名这条链路跑稳，再讨论业务模型深化。

## 6. 推荐验证流水线

每个 commit 至少跑：

```bash
cd frontend
npm run lint
npm run build
```

```bash
mvn -f backend/pom.xml test
```

```bash
docker compose up -d --build
docker compose ps
```

```bash
BASE_URL=http://localhost:33000 \
HEALTH_URL=http://localhost:38080/actuator/health \
LOGIN_PAGE_URL=http://localhost:33000/login \
API_BASE_URL=http://localhost:38080/api/v1 \
scripts/smoke-prod.sh
```

```bash
FLOWOPS_OPERATING_CASHFLOW_ALLOW_WRITES=yes scripts/operating-cashflow-smoke.sh
```

在兼容窗口内，`scripts/operating-cashflow-smoke.sh` 可以同时支持：

```bash
FLOWOPS_OPERATING_CASHFLOW_ALLOW_WRITES=yes
```

和旧的：

```bash
FLOWOPS_OPERATING_CASHFLOW_ALLOW_WRITES=yes
```

最终 Commit 7 再删除旧写法。

## 7. 建议提交节奏

如果后面要包装成“7 个月前开始复现、逐步产品化”的历史叙事，建议提交不要太规律，但每个提交仍要真实、可解释：

1. `docs: define FlowOps deep rename migration plan`
2. `chore(config): introduce FlowOps environment aliases`
3. `chore(docker): switch local runtime naming to FlowOps`
4. `chore(prod): update production deployment naming`
5. `refactor(backend): move Java root package to com.flowops`
6. `chore(demo): replace demo accounts and notification branding`
7. `docs: finish FlowOps operator-facing documentation`
8. `chore(config): remove legacy FlowOps environment fallback`

当前目录没有 `.git`，所以现在不能直接做真实 commit。等你初始化 Git 后，可以按这个切片执行。

## 8. 最终完成标准

深度重构完成时，应满足：

- 前端用户界面只出现 `FlowOps`；
- README、部署文档、学习文档默认使用 `FlowOps`；
- 本地 Compose 默认创建 `flowops` 数据库和 `flowops-*` volume；
- 生产 env example 全部使用 `FLOWOPS_*`；
- 后端 Java 根包为 `com.flowops`；
- Maven artifact 为 `flowops-backend`；
- Docker 镜像为 `flowops-backend` / `flowops-frontend`；
- 新空库默认演示账号是 `admin@flowops.local` / `member@flowops.local`；
- `FLOWOPS_*` 只允许出现在历史迁移说明里，最终运行路径不再依赖它。
