# FlowOps Frontend

FlowOps 现金流运营台前端，基于 Next.js 和 Arco Design 构建。

## Interface Direction

FlowOps 前端面向公司内部经营协同，不按个人记账 App 或营销站点设计。界面默认采用工作台布局：

- 主导航收敛为经营工作台、经营管理、财务管理、组织与人力成本、系统管理五组。
- 品牌入口统一使用 FlowOps 仪表盘标记和现金流运营台副标题。
- 首页优先展示经营健康度、现金覆盖、预算承诺、审批待办和票据缺口。
- 深层页面保持高密度、可扫描的表格与指标区，减少装饰性卡片和旧模板式欢迎区。
- 默认 `internal-module` 模式只显示启用模块；税务、政策、人才扩展和备份 UI 由后端访问上下文控制。

README 使用的截图位于 `../docs/assets/screenshots/`，应从真实前端页面重新截取，不再复用旧项目截图。

## Development

```bash
npm install
npm run dev
```

默认访问地址：

- http://localhost:33000

前端默认请求后端：

- http://localhost:38080/api/v1

## Verification

```bash
npm run build
```
