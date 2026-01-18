# FlowOps Git 提交拆分与历史重建 Spec

> 状态：可执行草案
>
> 目标：把当前单根提交仓库重组为一条更细粒度、更像真实工程演进的 FlowOps 提交历史，方便展示项目从复现、收束、重命名到交付闭环的思考路径。
>

## 1. 当前状态

- 当前分支：`main`
- 当前 Git 历史：只有 1 个提交
  - `6cbaa5d chore: initialize FlowOps cash operations console`
- 当前工作树存在 1 个未跟踪文档：
  - `docs/FLOWOPS_GIT_RECONSTRUCTION_SPEC.md`

这意味着当前仓库更适合做的是：

```text
保留当前完整状态
-> 新建一个用于重组历史的 orphan 分支
-> 按模块把最终文件状态重新组织成多个阶段提交
-> 在文档和 tag 中表达“7 个月演进节奏”
```


- 使用 `GIT_AUTHOR_DATE`、`GIT_COMMITTER_DATE` 回填 7 个月前时间。
- 用 `git filter-repo` 或交互式 rebase 实现过去几个月的活动痕迹。
- 写每日的 commit message。


## 3. 目标结果

重组完成后，仓库应满足：

- `git log --oneline --decorate --max-count=20` 能看到 10 到 14 个语义清楚的提交。
- 每个提交都能解释“为什么这一步独立存在”。
- 重组后的最终代码仍能启动、构建、测试。

建议里程碑 tag：

```text
m-4-scope
m-4-runtime
m-3-domain
m-2-workflow
m-2-dashboard
m-2-ops
m-1-verification
m0-refactor
```

## 4. 推荐执行方式

先保护当前单提交成果：

```bash
git branch single-root-backup
```

然后在新 orphan 分支上重建历史：

```bash
git switch --orphan reconstructed-main
git rm -r --cached .
```

之后不要一把全加，而是按本 spec 的提交块逐步：

```bash
git add <files...>
git commit -m "<message>"
```

最后检查：

```bash
git status --short
git log --oneline --decorate --max-count=30
```

## 5. 四个月叙事映射

这里的“4 个月”是项目建设节奏映射，不是原始 upstream 开发时间戳。

建议按以下叙事讲：

| 阶段 | 主题 | 核心问题 |
| --- | --- | --- |
| Month -4 | 项目定位与运行基线 | 这个系统解决什么经营问题，以及它怎么跑起来？ |
| Month -3 | 领域抽象与资金主链路 | 预算、账户、流水和公司上下文如何建模？ |
| Month -2 | 流程闭环与工作台体验 | 审批、付款、票据、读模型和经营视图如何串起来？ |
| Month -1 | 运维交付与测试验证 | 如何证明它可部署、可巡检、边界受控？ |
| Month 0 | 命名收口 | 如何把 FlowOps 品牌和文档彻底落下来？ |

## 6. 细粒度提交方案

下面这套方案基于当前仓库实际文件分布整理，目标是“细，但不碎”。

### Commit 1

提交信息：

```text
docs: define FlowOps scope and business narrative
```

建议纳入文件：

- `README.md`
- `docs/BUSINESS_UNDERSTANDING.md`
- `docs/ENTERPRISE_PRODUCT_POSITIONING.md`
- `docs/FLOWOPS_REPRODUCTION_EXECUTION_SPEC.md`
- `docs/FLOWOPS_GIT_RECONSTRUCTION_SPEC.md`

为什么单独成提交：

- 先交代产品定位和复现动机。
- 让后续所有技术提交都能挂在经营资金叙事下。

验收标准：

- 不读代码，也能理解 FlowOps 是“小型公司经营资金控制台”。

建议 tag：

```bash
git tag m-4-scope
```

### Commit 2

提交信息：

```text
chore: establish local and production runtime baseline
```

建议纳入文件：

- `.gitignore`
- `.dockerignore`
- `docker-compose.yml`
- `docker-compose.prod.yml`
- `backend/Dockerfile`
- `frontend/Dockerfile`
- `backend/pom.xml`
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/pnpm-workspace.yaml`
- `frontend/next.config.ts`
- `frontend/tsconfig.json`
- `frontend/eslint.config.mjs`
- `frontend/postcss.config.mjs`
- `frontend/README.md`

为什么单独成提交：

- 先给出“怎么跑”的骨架，再谈业务。
- 这一步代表复现项目的工程基线，而不是业务功能。

验收标准：

- 能说明前后端、构建、容器、开发环境是怎么协同工作的。

建议 tag：

```bash
git tag m-4-runtime
```

### Commit 3

提交信息：

```text
feat(domain): add shared paging auth and permission foundation
```

建议纳入文件：

- `backend/src/main/java/com/flowops/FlowOpsApplication.java`
- `backend/src/main/java/com/flowops/common/**`
- `backend/src/main/java/com/flowops/platform/identity/**`
- `backend/src/main/java/com/flowops/platform/access/**`
- `backend/src/main/java/com/flowops/platform/web/**`
- `backend/src/main/java/com/flowops/repository/InMemoryStore.java`
- `backend/src/main/java/com/flowops/repository/EnterpriseStore.java`
- `backend/src/main/java/com/flowops/service/AuthService.java`
- `backend/src/main/java/com/flowops/service/LoginSecurityService.java`
- `backend/src/main/java/com/flowops/service/support/AccessControlService.java`
- `backend/src/main/java/com/flowops/service/support/PasswordHasher.java`
- `backend/src/main/java/com/flowops/service/support/EnterprisePermissionCatalog.java`

为什么单独成提交：

- 公司上下文、权限、访问者身份是所有经营数据的前提。
- 这一步代表“从个人账本切到公司系统”的基础。

验收标准：

- 能讲清楚谁在操作、属于哪家公司、能看哪些数据。

### Commit 4

提交信息：

```text
feat(data): add schema migrations and enterprise data foundation
```

建议纳入文件：

- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/db/migration/V1__initial_schema.sql`
- `backend/src/main/resources/db/migration/V2__outbox_events.sql`
- `backend/src/main/resources/db/migration/V3__notifications.sql`
- `backend/src/main/resources/db/migration/V4__notification_preferences_and_deliveries.sql`
- `backend/src/main/resources/db/migration/V5__company_scoped_accounting_and_employee_overtime.sql`
- `backend/src/main/resources/db/migration/V6__reconciliation_and_workflow_foundation.sql`
- `backend/src/main/resources/db/migration/V7__receipt_file_deduplication.sql`
- `backend/src/main/resources/db/migration/V8__enterprise_memberships_and_integrity_foundation.sql`

为什么单独成提交：

- 数据迁移是系统可重复建库的基础。
- 这一步可以明确保留“可重复构建”的工程约束。

注意：

- `V9__research_grant_scenario.sql` 不建议放在这里。
- 它更适合在后面的“历史包袱/待移除模块”提交中出现，或者在重组仓库时直接不纳入。

验收标准：

- 数据层基础能独立解释，不依赖上层页面。

### Commit 5

提交信息：

```text
feat(accounts): implement accounts transactions and ledgers
```

建议纳入文件：

- `backend/src/main/java/com/flowops/domain/Models.java`
- `backend/src/main/java/com/flowops/controller/AccountController.java`
- `backend/src/main/java/com/flowops/controller/TransactionController.java`
- `backend/src/main/java/com/flowops/controller/CategoryController.java`
- `backend/src/main/java/com/flowops/controller/LedgerController.java`
- `backend/src/main/java/com/flowops/service/AccountingService.java`
- `backend/src/main/java/com/flowops/service/LedgerService.java`
- `backend/src/main/java/com/flowops/service/TransactionImportService.java`
- `backend/src/main/java/com/flowops/service/AccountReconciliationService.java`
- `frontend/src/lib/api/accounts.ts`
- `frontend/src/lib/api/transactions.ts`
- `frontend/src/lib/api/categories.ts`
- `frontend/src/lib/api/ledgers.ts`
- `frontend/src/lib/types/account.ts`
- `frontend/src/lib/types/transaction.ts`
- `frontend/src/lib/types/category.ts`
- `frontend/src/lib/types/ledger.ts`
- `frontend/src/app/(main)/accounts/page.tsx`
- `frontend/src/app/(main)/transactions/page.tsx`
- `frontend/src/app/(main)/transactions/new/page.tsx`
- `frontend/src/app/(main)/finance/page.tsx`
- `frontend/src/components/transactions/**`
- `frontend/src/components/accounts/**`

为什么单独成提交：

- 这是资金流转的核心底座。
- 能先讲“钱怎么记”，再讲“钱怎么被约束”。

验收标准：

- 可演示账户、流水、分类、台账之间的基本闭环。

### Commit 6

提交信息：

```text
feat(budgets): add budget policies and risk evaluation
```

建议纳入文件：

- `backend/src/main/java/com/flowops/budget/**`
- `frontend/src/lib/api/budgets.ts`
- `frontend/src/lib/types/budget.ts`
- `frontend/src/app/(main)/budgets/page.tsx`
- `frontend/src/components/common/BudgetProgress.tsx`
- `frontend/src/components/common/RiskBadge.tsx`

为什么单独成提交：

- 预算不是报表附属，而是经营约束。
- 这一步能独立表达“支出在付款前就应被管理”。

验收标准：

- 能讲清楚预算使用率、风险等级和冲突边界。

建议 tag：

```bash
git tag m-3-domain
```

### Commit 7

提交信息：

```text
feat(workflow): connect approvals recurring and receipt evidence
```

建议纳入文件：

- `backend/src/main/java/com/flowops/controller/ApprovalController.java`
- `backend/src/main/java/com/flowops/controller/RecurringController.java`
- `backend/src/main/java/com/flowops/controller/ReceiptController.java`
- `backend/src/main/java/com/flowops/service/ApprovalService.java`
- `backend/src/main/java/com/flowops/service/RecurringService.java`
- `backend/src/main/java/com/flowops/service/ReceiptService.java`
- `backend/src/main/java/com/flowops/service/support/ObjectStorageService.java`
- `backend/src/main/java/com/flowops/service/support/ReceiptFileValidator.java`
- `frontend/src/lib/api/approvals.ts`
- `frontend/src/lib/api/recurring.ts`
- `frontend/src/lib/api/receipts.ts`
- `frontend/src/lib/types/approval.ts`
- `frontend/src/lib/types/receipt.ts`
- `frontend/src/app/(main)/approvals/page.tsx`
- `frontend/src/app/(main)/recurring/page.tsx`
- `frontend/src/app/(main)/receipts/page.tsx`

为什么单独成提交：

- 这一层把“承诺支出、周期事项、付款证据”串成流程。
- 它比账户流水更能体现经营系统和普通记账工具的差异。

验收标准：

- 能描述申请、审批、付款、票据归档之间的业务关系。

### Commit 8

提交信息：

```text
feat(workspace): add dashboard search notifications and reporting
```

建议纳入文件：

- `backend/src/main/java/com/flowops/workspace/**`
- `backend/src/main/java/com/flowops/controller/StatsController.java`
- `backend/src/main/java/com/flowops/controller/NotificationController.java`
- `backend/src/main/java/com/flowops/controller/GlobalSearchController.java`
- `backend/src/main/java/com/flowops/service/ReportingService.java`
- `backend/src/main/java/com/flowops/service/NotificationService.java`
- `backend/src/main/java/com/flowops/service/NotificationDeliveryService.java`
- `backend/src/main/java/com/flowops/service/GlobalSearchService.java`
- `frontend/src/lib/api/workspace.ts`
- `frontend/src/lib/api/stats.ts`
- `frontend/src/lib/api/notifications.ts`
- `frontend/src/lib/api/search.ts`
- `frontend/src/lib/types/workspace.ts`
- `frontend/src/lib/types/stats.ts`
- `frontend/src/lib/types/notification.ts`
- `frontend/src/app/(main)/dashboard/page.tsx`
- `frontend/src/app/(main)/reports/page.tsx`
- `frontend/src/app/(main)/reports/advanced/page.tsx`
- `frontend/src/app/(main)/operations/page.tsx`

为什么单独成提交：

- 工作台是“把业务对象变成管理视图”的关键一步。
- 报表、搜索、通知更适合作为一个“读模型与观察层”提交。

验收标准：

- 首页能够回答“现在哪些现金风险、预算风险、证据风险最重要”。

建议 tag：

```bash
git tag m-2-workflow
git tag m-2-dashboard
```

### Commit 9

提交信息：

```text
feat(workforce): model organization payroll and workforce cost
```

建议纳入文件：

- `backend/src/main/java/com/flowops/workforce/**`
- `backend/src/main/java/com/flowops/controller/PayrollController.java`
- `backend/src/main/java/com/flowops/service/PayrollService.java`
- `backend/src/main/java/com/flowops/service/EnterpriseManagementService.java`
- `frontend/src/lib/api/workforce.ts`
- `frontend/src/lib/api/enterprise.ts`
- `frontend/src/lib/api/admin.ts`
- `frontend/src/lib/types/workforce.ts`
- `frontend/src/lib/types/enterprise.ts`
- `frontend/src/app/(main)/hr/organization/page.tsx`
- `frontend/src/app/(main)/hr/workforce-cost/page.tsx`
- `frontend/src/app/(main)/admin/compensation/page.tsx`
- `frontend/src/app/(main)/admin/users/page.tsx`

为什么单独成提交：

- 人力成本是小公司最大的固定现金压力之一。
- 它值得作为单独阶段，而不是混在 dashboard 或审批里。

验收标准：

- 能讲清楚组织、薪酬、部门成本和现金流压力的关系。

### Commit 10

提交信息：

```text
feat(product): add module catalog tax backup and policy switches
```

建议纳入文件：

- `backend/src/main/java/com/flowops/platform/product/**`
- `backend/src/main/java/com/flowops/controller/BackupController.java`
- `backend/src/main/java/com/flowops/service/BackupService.java`
- `backend/src/main/java/com/flowops/service/TaxComplianceService.java`
- `frontend/src/lib/api/backup.ts`
- `frontend/src/app/(main)/tax/page.tsx`
- `frontend/src/app/(main)/backup/page.tsx`
- `frontend/src/app/(main)/policy-center/page.tsx`
- `docs/ENTERPRISE_MODULE_ARCHITECTURE.md`
- `docs/ENTERPRISE_MULTI_COMPANY_POLICY.md`
- `docs/ENTERPRISE_PERMISSION_MATRIX.md`

为什么单独成提交：

- 这一步表达“主产品 + 可选模块”的架构边界。
- 也能解释为什么某些能力默认关闭，但仍保留可扩展性。

验收标准：

- 能说清哪些模块是默认经营主线，哪些是按需能力。

### Commit 11

提交信息：

```text
refactor(frontend): focus navigation and app shell on FlowOps
```

建议纳入文件：

- `frontend/src/app/layout.tsx`
- `frontend/src/app/page.tsx`
- `frontend/src/app/(main)/layout.tsx`
- `frontend/src/app/(main)/loading.tsx`
- `frontend/src/app/(main)/error.tsx`
- `frontend/src/components/layout/**`
- `frontend/src/components/auth/**`
- `frontend/src/components/common/AmountDisplay.tsx`
- `frontend/src/components/common/AppPagination.tsx`
- `frontend/src/components/common/CategoryTag.tsx`
- `frontend/src/components/common/EmptyState.tsx`
- `frontend/src/components/common/PageHeader.tsx`
- `frontend/src/lib/stores/**`
- `frontend/src/lib/hooks/**`
- `frontend/src/lib/utils/**`
- `frontend/src/lib/i18n/**`
- `frontend/public/locales/**`
- `frontend/src/lib/i18n/messages/zh.json`
- `frontend/src/styles/globals.css`
- `frontend/src/app/globals.css`
- `frontend/src/app/ArcoReact19Adapter.tsx`
- `frontend/src/proxy.ts`

为什么单独成提交：

- 这里集中收前端体验层，而不是和业务 API 混在一起。
- 也是“删掉杂音、强化主线”的最佳落点。

验收标准：

- 导航、布局、文案和全局壳层统一围绕经营资金控制台展开。

### Commit 12

提交信息：

```text
test: add backend integration coverage and production guards
```

建议纳入文件：

- `backend/src/test/java/com/flowops/**`
- `backend/src/main/java/com/flowops/config/**`
- `docs/OUTBOX_EVENTS.md`

为什么单独成提交：

- 测试和守卫更适合放在系统功能稳定之后。
- 这一步代表“不是只有功能，还有边界和可验证性”。

验收标准：

- 能说明预算冲突、权限隔离、并发、生产保护等验证点。

建议 tag：

```bash
git tag m-1-verification
```

### Commit 13

提交信息：

```text
docs(ops): add runbooks checklists and smoke workflow
```

建议纳入文件：

- `docs/PRODUCTION_RUNBOOK.md`
- `docs/GO_LIVE_CHECKLIST.md`
- `docs/learning/README.md`
- `docs/assets/screenshots/**`

如果仓库里有对应脚本，再一并纳入：

- `scripts/check-prod-env.sh`
- `scripts/smoke-prod.sh`
- `scripts/workflow-smoke.sh`
- `scripts/operating-cashflow-smoke.sh`
- `scripts/concurrency-smoke.sh`

为什么单独成提交：

- 这是“交付与演示”的提交，不应该掺在业务实现里。
- 截图、runbook、上线清单能把项目从 demo 拉到工程作品。

验收标准：

- 别人不看你口头介绍，也知道怎么验证和演示这个项目。

建议 tag：

```bash
git tag m-1-ops
```

### Commit 14

提交信息：

```text
refactor: complete FlowOps naming and document final tradeoffs
```

建议纳入文件：

- `docs/FLOWOPS_DEEP_REFACTOR_PLAN.md`
- 其余仍需统一品牌、环境变量、默认账号命名、Docker volume 命名的文件
- 若保留 `V9__research_grant_scenario.sql`，应在本提交附带说明文档解释为什么保留历史迁移

为什么单独成提交：

- 深层命名收口是一轮工程决策，不是零散修字。
- 这一步能解释哪些地方彻底重命名，哪些地方因历史包袱暂时保留。

验收标准：

- 文档对遗留命名、保留迁移、可选模块边界都有明确说明。

建议 tag：

```bash
git tag m0-refactor
```

## 7. 如果你想拆得更细

如果 14 个提交还不够细，可以安全再拆成 18 个左右，但只建议继续拆下面这些边界：

- 把 `accounts` 和 `transactions` 分成两个提交。
- 把 `approvals`、`recurring`、`receipts` 分成三个提交。
- 把 `dashboard` 和 `reports` 分成两个提交。
- 把 `organization` 和 `payroll/workforce-cost` 分成两个提交。

不要再往下拆的情况：

- 一个提交只改一两个 type 文件。
- 一个提交只改文案或样式细节，但没有独立行为意义。
- 为了“看起来忙”把同一 feature 硬切成碎片。


## 9. 执行顺序建议

建议实际操作顺序：

1. 先建备份分支 `single-root-backup`。
2. 新建 `reconstructed-main` orphan 分支。
3. 先提交文档和 runtime 基线。
4. 再提交后端基础、数据迁移、资金主链路。
5. 然后补 workflow、workspace、workforce。
6. 最后提交前端壳层、测试、运维文档和命名收口。

这样做的原因：

- 越靠前的提交越应该“解释项目是什么”。
- 越靠后的提交越应该“解释项目如何变完整”。

## 10. 最终验收清单

重组完成后至少检查：

- `git status --short` 为空。
- `git log --oneline --decorate --max-count=30` 中提交主题顺序合理。
- `README.md` 与 docs 的产品叙事一致。
- 前端能构建。
- 后端测试能跑。
- Docker Compose 能拉起主要服务。
- 如果保留了历史迁移或历史模块，文档里已经解释原因。

建议命令：

```bash
git status --short
git log --oneline --decorate --max-count=30

mvn --settings docker/maven-settings.xml -f backend/pom.xml test

cd frontend
npm run build
```
