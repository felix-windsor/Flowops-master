"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { workspaceApi } from "@/lib/api/workspace";
import { statsApi } from "@/lib/api/stats";
import { recurringApi, type RecurringItem } from "@/lib/api/recurring";
import { useAppStore } from "@/lib/stores/appStore";
import PageHeader from "@/components/common/PageHeader";
import type { AdvancedInsight, TrendPoint, WorkspaceSeverity, WorkspaceView } from "@/lib/types";
import styles from "./OperatingWorkbench.module.css";

type ViewKey = "today" | "weekly" | "calendar" | "health";

type EndpointStatus = "idle" | "loading" | "success" | "empty" | "unauthorized" | "forbidden" | "error";

type EndpointState<T> = {
  endpoint: string;
  label: string;
  status: EndpointStatus;
  data: T | null;
  message?: string;
};

type WorkspaceData = {
  workspace: EndpointState<WorkspaceView>;
  trend: EndpointState<TrendPoint[]>;
  insights: EndpointState<AdvancedInsight>;
  recurring: EndpointState<RecurringItem[]>;
};

const workspaceViews: Array<{ key: ViewKey; label: string; endpoint: string; description: string }> = [
  { key: "today", label: "今日经营", endpoint: "/workspace", description: "经营状态、优先行动、资金和预算健康度" },
  { key: "weekly", label: "本周计划", endpoint: "/stats/trend", description: "收入、支出、净额的近期趋势" },
  { key: "calendar", label: "经营日历", endpoint: "/recurring", description: "周期事项与即将执行的经营动作" },
  { key: "health", label: "模块健康", endpoint: "/stats/insights", description: "预算告警、异常交易和分类波动" },
];

const emptyEndpoint = <T,>(label: string, endpoint: string): EndpointState<T> => ({
  endpoint,
  label,
  status: "idle",
  data: null,
});

const initialWorkspaceData = (): WorkspaceData => ({
  workspace: emptyEndpoint("工作台状态", "/workspace"),
  trend: emptyEndpoint("经营趋势", "/stats/trend?period=month&limit=6"),
  insights: emptyEndpoint("经营洞察", "/stats/insights"),
  recurring: emptyEndpoint("周期事项", "/recurring"),
});

const money = (value: number | null | undefined) => {
  if (typeof value !== "number") return "—";
  return `¥ ${value.toLocaleString("zh-CN", { maximumFractionDigits: 0 })}`;
};

const percent = (value: number | null | undefined) => {
  if (typeof value !== "number") return "—";
  return `${Math.min(value * 100, 999).toFixed(1)}%`;
};

const statusLabel: Record<WorkspaceSeverity, string> = {
  success: "健康",
  notice: "关注",
  warning: "预警",
  danger: "高风险",
};

const statusClass: Record<EndpointStatus, string> = {
  idle: styles.stateIdle,
  loading: styles.stateLoading,
  success: styles.stateSuccess,
  empty: styles.stateEmpty,
  unauthorized: styles.stateError,
  forbidden: styles.stateError,
  error: styles.stateError,
};

const isEmptyPayload = (value: unknown) => {
  if (Array.isArray(value)) return value.length === 0;
  if (!value || typeof value !== "object") return value === null || value === undefined || value === "";
  return Object.keys(value).length === 0;
};

const errorStatus = (error: unknown) => {
  const candidate = error as { response?: { status?: number; data?: { message?: string; error?: string } }; message?: string };
  const status = candidate.response?.status;
  const message = candidate.response?.data?.message || candidate.response?.data?.error || candidate.message || "接口请求失败";
  return { status, message };
};

async function readEndpoint<T>(label: string, endpoint: string, request: () => Promise<{ data: T }>): Promise<EndpointState<T>> {
  try {
    const response = await request();
    return {
      label,
      endpoint,
      status: isEmptyPayload(response.data) ? "empty" : "success",
      data: response.data,
    };
  } catch (error) {
    const { status, message } = errorStatus(error);
    return {
      label,
      endpoint,
      status: status === 401 ? "unauthorized" : status === 403 ? "forbidden" : "error",
      data: null,
      message,
    };
  }
}

export default function OperatingWorkbenchClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeCompanyId = useAppStore((state) => state.activeCompanyId);
  const [reloadKey, setReloadKey] = useState(0);
  const [workspaceData, setWorkspaceData] = useState<WorkspaceData>(initialWorkspaceData);

  const workspace = workspaceData.workspace.data;
  const requestedView = (searchParams.get("view") || "today") as ViewKey;
  const currentView = workspaceViews.some((item) => item.key === requestedView) ? requestedView : "today";

  const navigate = useCallback((view: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("module", "workspace");
    params.set("view", view);
    router.push(`${pathname}?${params.toString()}`);
  }, [pathname, router, searchParams]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;
    if (params.get("module") !== "workspace") {
      params.set("module", "workspace");
      changed = true;
    }
    if (!params.get("view") || params.get("view") !== currentView) {
      params.set("view", currentView);
      changed = true;
    }
    if (changed) {
      router.replace(`${pathname}?${params.toString()}`);
    }
  }, [currentView, pathname, router, searchParams]);

  useEffect(() => {
    let cancelled = false;
    const loadingState: WorkspaceData = {
      workspace: { ...emptyEndpoint<WorkspaceView>("工作台状态", "/workspace"), status: "loading" },
      trend: { ...emptyEndpoint<TrendPoint[]>("经营趋势", "/stats/trend?period=month&limit=6"), status: "loading" },
      insights: { ...emptyEndpoint<AdvancedInsight>("经营洞察", "/stats/insights"), status: "loading" },
      recurring: { ...emptyEndpoint<RecurringItem[]>("周期事项", "/recurring"), status: "loading" },
    };

    void Promise.resolve().then(() => {
      if (!cancelled) setWorkspaceData(loadingState);
    });

    const load = async () => {
      const [workspaceState, trendState, insightsState, recurringState] = await Promise.all([
        readEndpoint("工作台状态", "/workspace", workspaceApi.view),
        readEndpoint("经营趋势", "/stats/trend?period=month&limit=6", () => statsApi.trend({ period: "month", limit: 6 })),
        readEndpoint("经营洞察", "/stats/insights", statsApi.insights),
        readEndpoint("周期事项", "/recurring", recurringApi.list),
      ]);
      if (!cancelled) {
        setWorkspaceData({
          workspace: workspaceState,
          trend: trendState,
          insights: insightsState,
          recurring: recurringState,
        });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, reloadKey]);

  return (
    <div className={styles.workspace}>
      <PageHeader
        eyebrow="OPERATING WORKBENCH / LIVE API"
        title="经营工作台"
        subtitle={`${workspace?.companyName || "当前经营主体"} · 聚合现金、预算、周期事项和经营风险，所有入口继续使用正式业务接口`}
        extra={(
          <div className={styles.headerActions}>
            <button type="button" className={styles.secondaryButton} onClick={() => setReloadKey((value) => value + 1)}>刷新数据</button>
            <button type="button" className={styles.primaryButton} onClick={() => router.push("/transactions?action=new")}>＋ 记一笔</button>
          </div>
        )}
      />

      <nav className={styles.viewNav} aria-label="经营工作台视图">
        {workspaceViews.map((view) => (
          <button
            key={view.key}
            type="button"
            aria-current={currentView === view.key ? "page" : undefined}
            onClick={() => navigate(view.key)}
          >
            <span>{view.label}</span>
            <small>{view.description}</small>
            <code>{view.endpoint}</code>
          </button>
        ))}
      </nav>

      <div className={styles.workspaceLayout}>
        <WorkspaceViewPane data={workspaceData} currentView={currentView} onRefresh={() => setReloadKey((value) => value + 1)} />
        <aside className={styles.contextRail} aria-label="经营接口与检查上下文">
          <ContextPanel data={workspaceData} />
        </aside>
      </div>
    </div>
  );
}

function WorkspaceViewPane({ data, currentView, onRefresh }: { data: WorkspaceData; currentView: ViewKey; onRefresh: () => void }) {
  const workspace = data.workspace.data;
  const metrics = workspace?.metrics;

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <div>
          <span>LIVE API VIEW · WORKSPACE</span>
          <h1>{workspace ? `今天有 ${workspace.priorityActions.length} 件事值得关注。` : "今日经营正在读取真实接口。"}</h1>
          <p>数据来自 `/workspace`、`/stats/trend`、`/stats/insights`、`/recurring`，请求层复用正式 API client。</p>
        </div>
        <EndpointBadge state={data.workspace} />
      </div>

      <div className={styles.heroGrid}>
        <section className={styles.healthCard}>
          <div className={styles.panelHead}>
            <div>
              <small>企业经营健康</small>
              <strong>{workspace ? statusLabel[workspace.severity] : "读取中"}</strong>
            </div>
            <button onClick={onRefresh}>刷新</button>
          </div>
          <EndpointBody state={data.workspace}>
            {workspace ? (
              <>
                <div className={styles.scoreBlock}>
                  <div className={styles.scoreRing} style={{ "--score": workspace.score } as React.CSSProperties}>
                    <strong>{workspace.score}</strong>
                    <span>健康分</span>
                  </div>
                  <div>
                    <h2>{workspace.severity === "success" ? "现金流健康，经营节奏稳定" : "整体可控，但需要处理优先事项"}</h2>
                    <p>{workspace.companyName} · {workspace.period}</p>
                  </div>
                </div>
                <div className={styles.metricsGrid}>
                  <Metric label="可用现金" value={money(metrics?.availableCash)} helper="来自资金账户口径" />
                  <Metric label="经营结余" value={money(metrics?.monthlyProfit)} helper={`收入 ${money(metrics?.monthlyIncome)}`} />
                  <Metric label="预算使用" value={percent(metrics?.budgetUsageRate)} helper={`${money(metrics?.budgetSpent)} / ${money(metrics?.budgetAmount)}`} />
                </div>
              </>
            ) : null}
          </EndpointBody>
        </section>

        <section className={styles.actionCard}>
          <div className={styles.panelHead}>
            <div>
              <small>优先行动</small>
              <strong>工作流收件箱</strong>
            </div>
            <span>{workspace?.priorityActions.length || 0}</span>
          </div>
          <EndpointBody state={data.workspace}>
            <div className={styles.actionList}>
              {workspace?.priorityActions.slice(0, 5).map((item) => (
                <button key={item.code} type="button" className={styles.actionRow}>
                  <i className={styles[item.severity]} />
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </div>
                  <span>→</span>
                </button>
              ))}
            </div>
          </EndpointBody>
        </section>
      </div>

      {currentView === "today" && <TodayPanels data={data} />}
      {currentView === "weekly" && <TrendPanel state={data.trend} />}
      {currentView === "calendar" && <RecurringPanel state={data.recurring} />}
      {currentView === "health" && <InsightsPanel state={data.insights} />}
    </div>
  );
}

function TodayPanels({ data }: { data: WorkspaceData }) {
  const workspace = data.workspace.data;
  return (
    <div className={styles.bottomGrid}>
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <small>模块健康</small>
            <strong>后端聚合评分</strong>
          </div>
          <EndpointBadge state={data.workspace} />
        </div>
        <EndpointBody state={data.workspace}>
          <div className={styles.moduleGrid}>
            {workspace?.modules.map((item) => (
              <button key={item.key} type="button">
                <span>{item.title}</span>
                <strong>{item.score}</strong>
                <small>{item.detail}</small>
              </button>
            ))}
          </div>
        </EndpointBody>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <small>近期资金动态</small>
            <strong>最近交易</strong>
          </div>
        </div>
        <EndpointBody state={data.workspace}>
          <div className={styles.transactionList}>
            {workspace?.recentTransactions.slice(0, 5).map((item) => (
              <div key={item.id}>
                <span>{item.categoryName.slice(0, 1) || "流"}</span>
                <div>
                  <strong>{item.note || item.categoryName}</strong>
                  <small>{item.accountName} · {item.date}</small>
                </div>
                <b>{item.type === 1 ? "+" : "−"} {money(item.amount)}</b>
              </div>
            ))}
          </div>
        </EndpointBody>
      </section>
    </div>
  );
}

function TrendPanel({ state }: { state: EndpointState<TrendPoint[]> }) {
  const points = state.data || [];
  const max = Math.max(1, ...points.map((item) => Math.max(item.income, item.expense)));
  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <small>/stats/trend</small>
          <strong>经营趋势</strong>
        </div>
        <EndpointBadge state={state} />
      </div>
      <EndpointBody state={state}>
        <div className={styles.trendBars}>
          {points.map((point) => (
            <div key={point.month}>
              <span>{point.month}</span>
              <i style={{ height: `${Math.max(6, (point.income / max) * 100)}%` }} />
              <b style={{ height: `${Math.max(6, (point.expense / max) * 100)}%` }} />
              <small>{money(point.balance)}</small>
            </div>
          ))}
        </div>
      </EndpointBody>
    </section>
  );
}

function RecurringPanel({ state }: { state: EndpointState<RecurringItem[]> }) {
  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <small>/recurring</small>
          <strong>经营日历</strong>
        </div>
        <EndpointBadge state={state} />
      </div>
      <EndpointBody state={state}>
        <div className={styles.recurringList}>
          {state.data?.map((item) => (
            <div key={item.id}>
              <span>{item.frequency}</span>
              <div>
                <strong>{item.name}</strong>
                <small>下次执行 {item.nextExecution} · 已执行 {item.executionCount} 次</small>
              </div>
              <b>{money(item.amount)}</b>
            </div>
          ))}
        </div>
      </EndpointBody>
    </section>
  );
}

function InsightsPanel({ state }: { state: EndpointState<AdvancedInsight> }) {
  const insight = state.data;
  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <small>/stats/insights</small>
          <strong>模块健康洞察</strong>
        </div>
        <EndpointBadge state={state} />
      </div>
      <EndpointBody state={state}>
        <div className={styles.insightGrid}>
          <InsightColumn title="大额交易" rows={insight?.largeTransactions.map((item) => `${item.category} · ${money(item.amount)} · ${item.date}`) || []} />
          <InsightColumn title="分类波动" rows={insight?.categorySpikes.map((item) => `${item.category} · 变化 ${money(item.change)}`) || []} />
          <InsightColumn title="预算告警" rows={insight?.budgetAlerts.map((item) => `${item.name} · ${item.riskLevel} · ${item.usageRate}`) || []} />
        </div>
      </EndpointBody>
    </section>
  );
}

function ContextPanel({ data }: { data: WorkspaceData }) {
  const workspace = data.workspace.data;
  const states = [data.workspace, data.trend, data.insights, data.recurring];
  return (
    <div className={styles.contextInner}>
      <header>
        <strong>右侧上下文</strong>
        <small>真实接口覆盖</small>
      </header>
      <section>
        <p className={styles.contextTitle}>接口状态</p>
        {states.map((state) => (
          <div key={state.endpoint} className={styles.endpointLine}>
            <i className={statusClass[state.status]} />
            <div>
              <strong>{state.label}</strong>
              <small>{state.endpoint}</small>
            </div>
            <span>{state.status}</span>
          </div>
        ))}
      </section>
      <section>
        <p className={styles.contextTitle}>今日检查</p>
        {workspace?.dailyChecks.slice(0, 5).map((item) => (
          <div key={item.key} className={styles.checkLine}>
            <i>{item.done ? "✓" : "!"}</i>
            <div>
              <strong>{item.label}</strong>
              <small>{item.detail}</small>
            </div>
          </div>
        )) || <p className={styles.muted}>等待 /workspace 返回每日检查。</p>}
      </section>
    </div>
  );
}

function Metric({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <span>
      <small>{label}</small>
      <strong>{value}</strong>
      <em>{helper}</em>
    </span>
  );
}

function EndpointBadge<T>({ state }: { state: EndpointState<T> }) {
  return (
    <div className={styles.endpointBadge}>
      <span className={statusClass[state.status]} />
      <code>{state.endpoint}</code>
    </div>
  );
}

function EndpointBody<T>({ state, children }: { state: EndpointState<T>; children: React.ReactNode }) {
  if (state.status === "loading" || state.status === "idle") {
    return <div className={styles.stateBox}><i className={styles.spinner} />正在读取真实接口…</div>;
  }
  if (state.status === "unauthorized") {
    return <div className={styles.stateBox}><strong>401：登录已失效</strong><p>正式 API client 会清理 session 并跳转登录页。</p></div>;
  }
  if (state.status === "forbidden") {
    return <div className={styles.stateBox}><strong>403：当前角色无权限</strong><p>该入口不会伪装为成功，请切换有权限账号或调整权限。</p></div>;
  }
  if (state.status === "error") {
    return <div className={styles.stateBox}><strong>接口失败</strong><p>{state.message || "请稍后重试。"}</p></div>;
  }
  if (state.status === "empty") {
    return <div className={styles.stateBox}><strong>暂无数据</strong><p>{state.endpoint} 返回空数据。</p></div>;
  }
  return <>{children}</>;
}

function InsightColumn({ title, rows }: { title: string; rows: string[] }) {
  return (
    <div>
      <strong>{title}</strong>
      {rows.length ? rows.slice(0, 6).map((row) => <p key={row}>{row}</p>) : <p>暂无记录</p>}
    </div>
  );
}
