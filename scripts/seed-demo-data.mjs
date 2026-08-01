#!/usr/bin/env node

const WRITE_GUARD = "FLOWOPS_DEMO_SEED_ALLOW_WRITES";

if (process.env[WRITE_GUARD] !== "yes") {
  console.error(`Demo seed writes data through the FlowOps API; set ${WRITE_GUARD}=yes to continue.`);
  process.exit(1);
}

const apiBaseUrl = (process.env.FLOWOPS_DEMO_SEED_API_BASE_URL || "http://localhost:38080/api/v1").replace(/\/+$/, "");
const email = process.env.FLOWOPS_DEMO_SEED_EMAIL || "admin@flowops.local";
const password = process.env.FLOWOPS_DEMO_SEED_PASSWORD || "123456";
const timeoutMs = Number.parseInt(process.env.FLOWOPS_DEMO_SEED_TIMEOUT_MS || "10000", 10);
const seedDate = process.env.FLOWOPS_DEMO_SEED_DATE || new Intl.DateTimeFormat("en-CA", {
  timeZone: process.env.FLOWOPS_DEMO_SEED_TIMEZONE || "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const period = seedDate.slice(0, 7);
const compactPeriod = period.replace("-", "");
const monthStart = `${period}-01`;
const monthEnd = `${period}-${String(new Date(`${period}-01T00:00:00Z`).getUTCMonth() === 11
  ? 31
  : new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate()).padStart(2, "0")}`;
const marker = `[MOCK-${period}]`;
const counters = new Map();

if (!/^\d{4}-\d{2}-\d{2}$/.test(seedDate)) {
  throw new Error("FLOWOPS_DEMO_SEED_DATE must use yyyy-MM-dd format");
}
if (!Number.isInteger(timeoutMs) || timeoutMs < 1000) {
  throw new Error("FLOWOPS_DEMO_SEED_TIMEOUT_MS must be an integer of at least 1000");
}

let token = process.env.FLOWOPS_DEMO_SEED_TOKEN || "";
let companyId;

const increment = (module, outcome) => {
  const current = counters.get(module) || { created: 0, existing: 0, updated: 0 };
  current[outcome] += 1;
  counters.set(module, current);
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

async function request(label, path, options = {}) {
  const url = path.startsWith("http") ? path : `${apiBaseUrl}${path}`;
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${label} failed with HTTP ${response.status}${text ? `: ${text.slice(0, 400)}` : ""}`);
  }
  return text ? JSON.parse(text) : null;
}

const authHeaders = (json = false) => ({
  Authorization: `Bearer ${token}`,
  ...(json ? { "Content-Type": "application/json" } : {}),
});

const scopedUrl = (path, params = {}) => {
  const url = new URL(`${apiBaseUrl}${path}`);
  if (companyId) url.searchParams.set("companyId", String(companyId));
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
};

const rowsOf = (payload) => Array.isArray(payload) ? payload : payload?.content || [];

async function acquireSession() {
  if (token) return;
  const login = await request("login", "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  token = login?.token;
  assert(token, "Login did not return a token");
}

async function resolveCompany() {
  const companies = await request("companies.list", "/enterprise/companies", { headers: authHeaders() });
  assert(Array.isArray(companies) && companies.length > 0, "No accessible company was returned");
  const requestedId = Number(process.env.FLOWOPS_DEMO_SEED_COMPANY_ID || 0);
  const company = requestedId > 0
    ? companies.find((item) => Number(item.id) === requestedId)
    : companies.find((item) => item.entityType !== "household") || companies[0];
  assert(company, `Company ${requestedId} is not accessible`);
  companyId = Number(company.id);
  return company;
}

async function loadMasterData() {
  const [accounts, categories] = await Promise.all([
    request("accounts.list", scopedUrl("/accounts"), { headers: authHeaders() }),
    request("categories.list", scopedUrl("/categories"), { headers: authHeaders() }),
  ]);
  assert(Array.isArray(accounts) && accounts.length > 0, "Create at least one account before seeding demo data");
  assert(Array.isArray(categories) && categories.length > 0, "Create categories before seeding demo data");

  const categoryByName = (name, type) => categories.find((item) => item.name === name)
    || categories.find((item) => item.type === type);
  const accountByType = (type) => accounts.find((item) => item.type === type) || accounts[0];
  const result = {
    accounts: {
      bank: accountByType("bank"),
      cash: accountByType("cash"),
      credit: accountByType("credit"),
    },
    categories: {
      income: categoryByName("主营业务收入", "income"),
      meals: categoryByName("团队餐饮", "expense"),
      travel: categoryByName("差旅交通", "expense"),
      office: categoryByName("办公采购", "expense"),
      customerRefund: categoryByName("客户退款", "expense"),
      severance: categoryByName("离职补偿", "expense"),
      rent: categoryByName("办公租赁", "expense"),
      tax: categoryByName("税费", "expense"),
    },
  };
  for (const [name, category] of Object.entries(result.categories)) {
    assert(category?.id, `A usable ${name} category was not found`);
  }
  return result;
}

async function seedTransactions(masterData) {
  const existingPayload = await request("transactions.list", scopedUrl("/transactions", { page: 0, size: 200 }), {
    headers: authHeaders(),
  });
  const existing = rowsOf(existingPayload);
  const { accounts, categories } = masterData;
  const definitions = [
    { slug: "project-deposit", type: 1, amount: 56000, category: categories.income, account: accounts.bank, note: "星河零售数字化项目首期回款" },
    { slug: "project-final", type: 1, amount: 32800, category: categories.income, account: accounts.bank, note: "智能零售系统二期验收尾款，客户已付款" },
    { slug: "subscription-income", type: 1, amount: 16800, category: categories.income, account: accounts.bank, note: "企业订阅服务八月月费到账" },
    { slug: "office-rent", type: 2, amount: 12800, category: categories.rent, account: accounts.bank, note: "八月办公室租金及物业费" },
    { slug: "workstations", type: 2, amount: 6200, category: categories.office, account: accounts.credit, note: "设计团队工作站配件采购" },
    { slug: "team-meal", type: 2, amount: 580, category: categories.meals, account: accounts.cash, note: "项目上线团队工作餐" },
    { slug: "travel-advance", type: 2, amount: 6200, category: categories.travel, account: accounts.bank, note: "上海客户现场实施差旅预付款" },
    { slug: "cloud-service", type: 2, amount: 9800, category: categories.office, account: accounts.credit, note: "云计算与监控平台季度服务费" },
    { slug: "tax-service", type: 2, amount: 2600, category: categories.tax, account: accounts.bank, note: "税务顾问与申报服务费" },
    { slug: "customer-refund", type: 2, amount: 4500, category: categories.customerRefund, account: accounts.bank, note: "客户退款：交付范围调整差额退还" },
    { slug: "severance", type: 2, amount: 16000, category: categories.severance, account: accounts.bank, note: "离职补偿：员工协商解除补偿金" },
  ];
  const result = new Map();

  for (const definition of definitions) {
    const tag = `[TX:${definition.slug}]`;
    let transaction = existing.find((item) => String(item.note || "").includes(`${marker} ${tag}`));
    if (!transaction) {
      const created = await request(`transactions.create.${definition.slug}`, "/transactions", {
        method: "POST",
        headers: {
          ...authHeaders(true),
          "Idempotency-Key": `mock:${period}:transaction:${definition.slug}`,
        },
        body: JSON.stringify({
          companyId,
          type: definition.type,
          amount: definition.amount,
          categoryId: definition.category.id,
          accountId: definition.account.id,
          date: seedDate,
          note: `${marker} ${tag} ${definition.note}`,
        }),
      });
      transaction = created?.transaction;
      increment("transactions", "created");
    } else {
      increment("transactions", "existing");
    }
    assert(transaction?.id, `Transaction ${definition.slug} did not resolve to an id`);
    result.set(definition.slug, transaction);
  }

  const refundTag = `${marker} [REFUND:travel-adjustment]`;
  let refund = existing.find((item) => String(item.note || "").includes(refundTag));
  if (!refund) {
    const original = result.get("travel-advance");
    const created = await request("transactions.refund.travel-adjustment", `/transactions/${original.id}/refund`, {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        companyId,
        amount: 1200,
        date: seedDate,
        note: `${refundTag} 差旅行程调整，供应商退回预付款`,
      }),
    });
    refund = created?.transaction;
    increment("refunds", "created");
  } else {
    increment("refunds", "existing");
  }
  assert(refund?.id, "Travel refund did not resolve to an id");
  result.set("travel-refund", refund);
  return result;
}

async function seedBudgets(categories) {
  const payload = await request("budgets.list", scopedUrl("/budgets", { page: 0, size: 200 }), { headers: authHeaders() });
  const existing = rowsOf(payload);
  const definitions = [
    { slug: "operating", name: "八月经营总预算", amount: 72000, warningThreshold: 80, categoryId: undefined },
    { slug: "office", name: "办公与数字化采购", amount: 18000, warningThreshold: 75, categoryId: categories.office.id },
    { slug: "travel", name: "项目差旅与交付", amount: 8000, warningThreshold: 70, categoryId: categories.travel.id },
    { slug: "team", name: "团队关怀与餐饮", amount: 3000, warningThreshold: 60, categoryId: categories.meals.id },
    { slug: "rent", name: "办公场地租赁", amount: 15000, warningThreshold: 80, categoryId: categories.rent.id },
  ];
  for (const definition of definitions) {
    const name = `${marker} ${definition.name}`;
    if (existing.some((item) => item.name === name)) {
      increment("budgets", "existing");
      continue;
    }
    await request(`budgets.create.${definition.slug}`, "/budgets", {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        companyId,
        name,
        amount: definition.amount,
        startDate: monthStart,
        endDate: monthEnd,
        warningThreshold: definition.warningThreshold,
        ...(definition.categoryId ? { categoryId: definition.categoryId } : {}),
      }),
    });
    increment("budgets", "created");
  }
}

async function seedApprovals() {
  const payload = await request("approvals.list", scopedUrl("/approvals", { page: 0, size: 200 }), { headers: authHeaders() });
  const existing = rowsOf(payload);
  const definitions = [
    { slug: "pending-cloud", title: "云服务年度框架采购", requestType: "payment", amount: 68000, status: "pending", description: "等待财务负责人核对年度折扣、预算占用和付款节点。" },
    { slug: "approved-campaign", title: "新品发布活动预付款", requestType: "payment", amount: 32000, status: "approved", description: "市场活动场地和执行供应商首期款。" },
    { slug: "rejected-device", title: "高配摄影设备临时采购", requestType: "other", amount: 45800, status: "rejected", description: "现阶段可先使用租赁方案，暂缓固定资产采购。" },
    { slug: "withdrawn-trip", title: "北京客户交流差旅申请", requestType: "reimbursement", amount: 8600, status: "withdrawn", description: "客户会议改为线上进行，申请人主动撤回。" },
  ];

  for (const definition of definitions) {
    const title = `${marker} ${definition.title}`;
    let approval = existing.find((item) => item.title === title);
    if (!approval) {
      const detail = await request(`approvals.create.${definition.slug}`, "/approvals", {
        method: "POST",
        headers: {
          ...authHeaders(true),
          "Idempotency-Key": `mock:${period}:approval:${definition.slug}`,
        },
        body: JSON.stringify({
          companyId,
          requestType: definition.requestType,
          entityType: "other",
          title,
          amount: definition.amount,
          description: `${marker} ${definition.description}`,
        }),
      });
      approval = detail?.request;
      increment("approvals", "created");
    } else {
      increment("approvals", "existing");
    }
    assert(approval?.id, `Approval ${definition.slug} did not resolve to an id`);

    if (approval.status === "pending" && definition.status !== "pending") {
      const action = definition.status === "approved" ? "approve" : definition.status === "rejected" ? "reject" : "withdraw";
      const comment = definition.status === "approved"
        ? "演示数据：预算与合同条款核验通过。"
        : definition.status === "rejected"
          ? "演示数据：投入产出依据不足，本轮不予批准。"
          : "演示数据：业务安排变化，申请人主动撤回。";
      await request(`approvals.${action}.${definition.slug}`, `/approvals/${approval.id}/${action}`, {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify({ comment }),
      });
      increment("approvals", "updated");
    }
  }
}

async function seedReceipts(transactions) {
  const payload = await request("receipts.list", scopedUrl("/receipts", { page: 0, size: 200 }), { headers: authHeaders() });
  const existing = rowsOf(payload);
  const definitions = [
    {
      slug: "sales-project", voucherNo: `MOCK-${compactPeriod}-S001`, title: "星河项目首期款销项发票", voucherType: "sales_invoice", direction: "income",
      counterparty: "深圳星河零售有限公司", amount: 56000, taxAmount: 1584.91, transactionId: transactions.get("project-deposit")?.id,
      status: "linked", invoiceCheckStatus: "verified", taxPeriod: period, dueDate: seedDate, fileName: `sales-${compactPeriod}-001.pdf`, fileSize: 286420, fileType: "application/pdf",
      businessPurpose: "数字化项目实施服务收入", note: "已开票、已回款并关联银行流水。",
    },
    {
      slug: "purchase-workstation", voucherNo: `MOCK-${compactPeriod}-P001`, title: "工作站配件采购进项发票", voucherType: "purchase_invoice", direction: "expense",
      counterparty: "深圳创科办公设备有限公司", amount: 6200, taxAmount: 713.27, transactionId: transactions.get("workstations")?.id,
      status: "linked", invoiceCheckStatus: "verified", deductionStatus: "deductible", taxPeriod: period, fileName: `purchase-${compactPeriod}-001.jpg`, fileSize: 618240, fileType: "image/jpeg",
      businessPurpose: "设计团队生产设备升级", expenseOwner: "产品设计部", note: "验真通过，待本期申报抵扣。",
    },
    {
      slug: "reimbursement-trip", voucherNo: `MOCK-${compactPeriod}-R001`, title: "客户现场差旅报销单", voucherType: "reimbursement", direction: "expense",
      counterparty: "项目实施同事", amount: 4860, taxAmount: 126.4, status: "pending_review", reimbursementStatus: "submitted", taxPeriod: period,
      dueDate: monthEnd, businessPurpose: "上海客户现场上线支持", expenseOwner: "交付中心", note: "待补充酒店发票与出差审批截图。",
    },
    {
      slug: "contract-cloud", voucherNo: `MOCK-${compactPeriod}-C001`, title: "云平台年度服务合同", voucherType: "contract", direction: "expense",
      counterparty: "云启科技服务有限公司", amount: 68000, taxAmount: 0, status: "pending_review", dueDate: monthEnd,
      businessPurpose: "生产环境云资源与安全监控", expenseOwner: "技术中心", note: "合同已归档，付款审批仍在流转。",
    },
    {
      slug: "bank-rent", voucherNo: `MOCK-${compactPeriod}-B001`, title: "八月办公室租金银行回单", voucherType: "bank_slip", direction: "expense",
      counterparty: "深圳湾联合办公有限公司", amount: 12800, taxAmount: 0, transactionId: transactions.get("office-rent")?.id,
      status: "linked", taxPeriod: period, fileName: `bank-slip-${compactPeriod}-001.png`, fileSize: 422180, fileType: "image/png",
      businessPurpose: "办公场地租赁", expenseOwner: "财务行政", note: "银行回单已与租金流水关联。",
    },
  ];

  for (const definition of definitions) {
    if (existing.some((item) => item.voucherNo === definition.voucherNo)) {
      increment("receipts", "existing");
      continue;
    }
    await request(`receipts.create.${definition.slug}`, "/receipts", {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        companyId,
        ...definition,
        issueDate: seedDate,
        title: `${marker} ${definition.title}`,
        note: `${marker} ${definition.note}`,
      }),
    });
    increment("receipts", "created");
  }
}

async function seedRecurring() {
  const existing = await request("recurring.list", scopedUrl("/recurring"), { headers: authHeaders() });
  const definitions = [
    { slug: "cloud", name: "云平台与监控服务费", type: 2, amount: 9800, frequency: "monthly", interval: 1, dayOfMonth: 8, status: 1, note: "技术中心每月云资源固定支出" },
    { slug: "maintenance", name: "客户运维订阅收入", type: 1, amount: 16800, frequency: "monthly", interval: 1, dayOfMonth: 15, status: 1, note: "企业客户运维订阅按月回款" },
    { slug: "team-event", name: "团队月度文化活动", type: 2, amount: 3000, frequency: "monthly", interval: 1, dayOfMonth: 20, status: 1, note: "团队活动预算提醒" },
    { slug: "insurance", name: "企业补充商业保险", type: 2, amount: 28800, frequency: "yearly", interval: 1, monthOfYear: 9, dayOfMonth: 1, status: 1, note: "年度团体商业保险续费" },
    { slug: "paused-tool", name: "已暂停的设计工具订阅", type: 2, amount: 2400, frequency: "monthly", interval: 1, dayOfMonth: 12, status: 0, note: "演示停用状态，不会自动生成流水" },
  ];

  for (const definition of definitions) {
    const name = `${marker} ${definition.name}`;
    let item = existing.find((row) => row.name === name);
    if (!item) {
      item = await request(`recurring.create.${definition.slug}`, "/recurring", {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify({
          companyId,
          name,
          type: definition.type,
          amount: definition.amount,
          frequency: definition.frequency,
          interval: definition.interval,
          ...(definition.dayOfMonth ? { dayOfMonth: definition.dayOfMonth } : {}),
          ...(definition.monthOfYear ? { monthOfYear: definition.monthOfYear } : {}),
          startDate: monthStart,
          note: `${marker} ${definition.note}`,
        }),
      });
      increment("recurring", "created");
    } else {
      increment("recurring", "existing");
    }
    if (Number(item.status) !== definition.status) {
      await request(`recurring.toggle.${definition.slug}`, scopedUrl(`/recurring/${item.id}/toggle`), {
        method: "POST",
        headers: authHeaders(),
      });
      increment("recurring", "updated");
    }
  }
}

async function seedPayroll() {
  const runs = await request("payroll.list", scopedUrl("/payroll-runs", { period }), { headers: authHeaders() });
  if (runs.some((run) => run.period === period)) {
    increment("payroll", "existing");
    return;
  }
  await request("payroll.create", "/payroll-runs", {
    method: "POST",
    headers: authHeaders(true),
    body: JSON.stringify({ companyId, period }),
  });
  increment("payroll", "created");
}

async function seedReconciliations(masterData) {
  const accounts = await request("accounts.refresh", scopedUrl("/accounts"), { headers: authHeaders() });
  const definitions = [
    { slug: "bank", accountId: masterData.accounts.bank.id, difference: 0, note: "公司基本户月初自动对账，账实一致。" },
    { slug: "credit", accountId: masterData.accounts.credit.id, difference: 420.18, note: "企业信用卡存在未入账的平台服务费，待核对。" },
  ];
  for (const definition of definitions) {
    const account = accounts.find((item) => Number(item.id) === Number(definition.accountId));
    assert(account, `Account ${definition.accountId} was not returned after transaction seeding`);
    const history = await request(`reconciliations.list.${definition.slug}`, scopedUrl(`/accounts/${definition.accountId}/reconciliations`), {
      headers: authHeaders(),
    });
    const note = `${marker} ${definition.note}`;
    if (history.some((item) => item.note === note)) {
      increment("reconciliations", "existing");
      continue;
    }
    await request(`reconciliations.create.${definition.slug}`, scopedUrl(`/accounts/${definition.accountId}/reconciliations`), {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        statementDate: seedDate,
        statementBalance: Number(account.balance) + definition.difference,
        note,
      }),
    });
    increment("reconciliations", "created");
  }
}

async function verificationSummary() {
  const [transactions, budgets, approvals, receipts, recurring, payroll, workspace] = await Promise.all([
    request("verify.transactions", scopedUrl("/transactions/summary", { startDate: monthStart, endDate: monthEnd }), { headers: authHeaders() }),
    request("verify.budgets", scopedUrl("/budgets", { page: 0, size: 200 }), { headers: authHeaders() }),
    request("verify.approvals", scopedUrl("/approvals", { page: 0, size: 200 }), { headers: authHeaders() }),
    request("verify.receipts", scopedUrl("/receipts/summary"), { headers: authHeaders() }),
    request("verify.recurring", scopedUrl("/recurring"), { headers: authHeaders() }),
    request("verify.payroll", scopedUrl("/payroll-runs", { period }), { headers: authHeaders() }),
    request("verify.workspace", scopedUrl("/workspace"), { headers: authHeaders() }),
  ]);
  const approvalRows = rowsOf(approvals);
  return {
    transactionRowsThisMonth: transactions.rows,
    incomeThisMonth: transactions.income,
    expenseThisMonth: transactions.expense,
    refundsThisMonth: transactions.refund,
    budgets: budgets.totalElements,
    approvals: approvalRows.reduce((acc, item) => ({ ...acc, [item.status]: (acc[item.status] || 0) + 1 }), {}),
    receipts: receipts.totalCount,
    recurring: recurring.length,
    payrollRunsThisMonth: payroll.length,
    workspaceMetrics: workspace.metrics,
  };
}

async function main() {
  await acquireSession();
  const company = await resolveCompany();
  const masterData = await loadMasterData();
  const transactions = await seedTransactions(masterData);
  await seedBudgets(masterData.categories);
  await seedApprovals();
  await seedReceipts(transactions);
  await seedRecurring();
  await seedPayroll();
  await seedReconciliations(masterData);
  const summary = await verificationSummary();

  console.log(`Demo data ready for company=${company.id} (${company.name}), period=${period}`);
  for (const [module, counts] of counters) {
    console.log(`  ${module.padEnd(17)} created=${counts.created} existing=${counts.existing} updated=${counts.updated}`);
  }
  console.log("Verification summary:");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(`Demo seed failed: ${error.message || error}`);
  process.exitCode = 1;
});
