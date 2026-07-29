#!/usr/bin/env bash
set -euo pipefail

if [[ "${FLOWOPS_OPERATING_CASHFLOW_ALLOW_WRITES:-no}" != "yes" ]]; then
  echo "Operating cashflow smoke creates marked approval and receipt demo records; set FLOWOPS_OPERATING_CASHFLOW_ALLOW_WRITES=yes to continue" >&2
  exit 1
fi

API_BASE_URL="${API_BASE_URL:-http://localhost:38080/api/v1}" \
HEALTH_URL="${HEALTH_URL:-http://localhost:38080/actuator/health}" \
APP_ORIGIN="${APP_ORIGIN:-http://localhost:33000}" \
CASHFLOW_TOKEN="${FLOWOPS_CASHFLOW_TOKEN:-}" \
CASHFLOW_EMAIL="${FLOWOPS_CASHFLOW_EMAIL:-admin@flowops.local}" \
CASHFLOW_PASSWORD="${FLOWOPS_CASHFLOW_PASSWORD:-123456}" \
CASHFLOW_COMPANY_ID="${FLOWOPS_CASHFLOW_COMPANY_ID:-}" \
CASHFLOW_TIMEOUT_MS="${FLOWOPS_CASHFLOW_TIMEOUT_MS:-10000}" \
node <<'NODE'
const { performance } = require("node:perf_hooks");

const apiBaseUrl = process.env.API_BASE_URL.replace(/\/+$/, "");
const timeoutMs = Number.parseInt(process.env.CASHFLOW_TIMEOUT_MS, 10);
const runId = `${Date.now()}-${process.pid}`;
const marker = `__cashflow_demo_${runId}`;
const today = new Date().toISOString().slice(0, 10);
const yearEnd = `${today.slice(0, 4)}-12-31`;
const timings = [];

if (!Number.isInteger(timeoutMs) || timeoutMs < 1000) {
  throw new Error("FLOWOPS_CASHFLOW_TIMEOUT_MS must be an integer of at least 1000");
}

let token = process.env.CASHFLOW_TOKEN;
let ownsToken = false;
let companyId = null;
let accountId = null;
let categoryId = null;
let budgetId = null;
let transactionId = null;

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

async function request(label, pathOrUrl, options = {}, { measure = true, allowNotFound = false } = {}) {
  const url = pathOrUrl.startsWith("http") ? pathOrUrl : `${apiBaseUrl}${pathOrUrl}`;
  const startedAt = performance.now();
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  const elapsedMs = performance.now() - startedAt;
  if (measure) timings.push({ label, elapsedMs });
  if (allowNotFound && response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`${label} failed with HTTP ${response.status}${text ? `: ${text.slice(0, 240)}` : ""}`);
  }
  return text ? JSON.parse(text) : null;
}

const authHeaders = (json = false) => ({
  Authorization: `Bearer ${token}`,
  ...(json ? { "Content-Type": "application/json" } : {}),
});

const scopedPath = (path, params = {}) => {
  const url = new URL(`${apiBaseUrl}${path}`);
  if (companyId) url.searchParams.set("companyId", String(companyId));
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
};

async function acquireSession() {
  await request("health", process.env.HEALTH_URL, {}, { measure: false });
  if (token) return;
  const login = await request("login", "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: process.env.APP_ORIGIN },
    body: JSON.stringify({
      email: process.env.CASHFLOW_EMAIL,
      password: process.env.CASHFLOW_PASSWORD,
    }),
  });
  token = login?.token;
  assert(token, "login did not return a token");
  ownsToken = true;
}

async function resolveCompany() {
  const companies = await request("companies", "/enterprise/companies", { headers: authHeaders() });
  assert(Array.isArray(companies) && companies.length > 0, "no accessible company was returned");
  const requested = process.env.CASHFLOW_COMPANY_ID ? Number(process.env.CASHFLOW_COMPANY_ID) : null;
  const company = requested ? companies.find((item) => Number(item.id) === requested) : companies.find((item) => item.entityType !== "household") || companies[0];
  assert(company, `company ${process.env.CASHFLOW_COMPANY_ID} is not accessible`);
  companyId = Number(company.id);
}

async function cleanup() {
  if (!token || !companyId) return [];
  const failures = [];
  for (const [label, id, path] of [
    ["transaction", transactionId, "/transactions/"],
    ["budget", budgetId, "/budgets/"],
    ["account", accountId, "/accounts/"],
    ["category", categoryId, "/categories/"],
  ]) {
    if (!id) continue;
    try {
      await request(`cleanup.${label}`, scopedPath(`${path}${id}`), {
        method: "DELETE",
        headers: authHeaders(),
      }, { measure: false, allowNotFound: true });
    } catch (error) {
      failures.push(`${label} ${id}: ${error.message || error}`);
    }
  }
  return failures;
}

async function runScenario() {
  await acquireSession();
  await resolveCompany();

  const before = await request("workspace.before", scopedPath("/workspace"), { headers: authHeaders() });

  const account = await request("account.create", "/accounts", {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({
      companyId,
      name: `${marker}_operating_bank`,
      type: "bank",
      currency: "CNY",
      balance: 50000,
      availableBalance: 50000,
      includeInNetWorth: true,
      ownerName: "cashflow-smoke",
      purpose: "operating cashflow demo",
    }),
  });
  accountId = Number(account?.id);
  assert(accountId > 0, "account.create did not return an id");

  const category = await request("category.create", "/categories", {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({
      companyId,
      name: `${marker}_delivery_cost`,
      type: "expense",
      icon: "cashflow",
      color: "#2563eb",
    }),
  });
  categoryId = Number(category?.id);
  assert(categoryId > 0, "category.create did not return an id");

  const budget = await request("budget.create", "/budgets", {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({
      companyId,
      name: `${marker}_project_delivery_budget`,
      amount: 20000,
      startDate: today,
      endDate: yearEnd,
      warningThreshold: 60,
      categoryId,
    }),
  });
  budgetId = Number(budget?.id);
  assert(budgetId > 0, "budget.create did not return an id");

  const transaction = await request("transaction.create", "/transactions", {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({
      companyId,
      type: 2,
      amount: 12000,
      categoryId,
      accountId,
      date: today,
      note: `${marker} 客户交付云服务采购付款`,
    }),
  });
  transactionId = Number(transaction?.transaction?.id);
  assert(transactionId > 0, "transaction.create did not return an id");

  const approval = await request("approval.create", "/approvals", {
    method: "POST",
    headers: {
      ...authHeaders(true),
      "Idempotency-Key": `${marker}-approval`,
    },
    body: JSON.stringify({
      companyId,
      requestType: "payment",
      entityType: "other",
      title: `${marker} 客户项目交付采购付款`,
      amount: 18000,
      description: "演示支出在付款前进入审批和预算承诺判断。",
    }),
  });
  const approvalId = Number(approval?.request?.id);
  assert(approvalId > 0 && approval.request.status === "pending", "approval.create did not create a pending request");

  const pendingWorkspace = await request("workspace.pending-approval", scopedPath("/workspace"), { headers: authHeaders() });
  assert(
    pendingWorkspace.metrics.pendingApprovalCount >= before.metrics.pendingApprovalCount + 1,
    "workspace did not reflect the pending approval"
  );

  const approved = await request("approval.approve", `/approvals/${approvalId}/approve`, {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({ comment: "经营资金闭环演示审批通过" }),
  });
  assert(approved?.request?.status === "approved", "approval.approve did not approve the request");

  const receipt = await request("receipt.create", "/receipts", {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({
      companyId,
      voucherNo: `${marker}_voucher`,
      title: `${marker} 采购发票待补附件`,
      voucherType: "purchase_invoice",
      direction: "expense",
      counterparty: "深圳云服务供应商",
      amount: 12000,
      taxAmount: 720,
      issueDate: today,
      status: "pending_review",
      note: "演示付款后仍需要补齐合同、发票或银行回单。",
    }),
  });
  assert(Number(receipt?.id) > 0 && receipt.status === "pending_review", "receipt.create did not create a pending review voucher");

  const after = await request("workspace.after", scopedPath("/workspace"), { headers: authHeaders() });
  assert(after.metrics.evidenceIssueCount >= before.metrics.evidenceIssueCount + 1, "workspace did not reflect the evidence gap");
  assert(after.recentTransactions.some((item) => String(item.note || "").includes(marker)), "workspace did not include the marked operating transaction");

  console.log(`Operating cashflow smoke passed for company=${companyId}`);
  console.log(`  pending approval ${before.metrics.pendingApprovalCount} -> ${pendingWorkspace.metrics.pendingApprovalCount} -> approved`);
  console.log(`  evidence gaps    ${before.metrics.evidenceIssueCount} -> ${after.metrics.evidenceIssueCount}`);
  console.log(`  marked receipt   ${receipt.voucherNo}`);
  for (const timing of timings) {
    console.log(`  ${timing.label.padEnd(28)} ${timing.elapsedMs.toFixed(1).padStart(8)} ms`);
  }
}

(async () => {
  let cleanupFailures = [];
  try {
    await runScenario();
  } finally {
    cleanupFailures = await cleanup();
    if (ownsToken && token) {
      await request("logout", "/auth/logout", { method: "POST", headers: authHeaders() }, { measure: false }).catch(() => {});
    }
    if (cleanupFailures.length > 0) {
      throw new Error(`temporary operating cashflow cleanup failed: ${cleanupFailures.join("; ")}`);
    }
  }
})().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
NODE
