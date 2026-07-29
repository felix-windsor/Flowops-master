CREATE TABLE research_projects (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    budget_amount NUMERIC(18, 2) NOT NULL,
    reserved_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    spent_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    version BIGINT NOT NULL DEFAULT 0,
    created_by_user_id BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_research_projects_company_code UNIQUE (company_id, code),
    CONSTRAINT ck_research_projects_amounts CHECK (
        budget_amount > 0 AND reserved_amount >= 0 AND spent_amount >= 0
        AND reserved_amount + spent_amount <= budget_amount
    ),
    CONSTRAINT ck_research_projects_status CHECK (status IN ('open', 'closed'))
);

CREATE TABLE research_expense_requests (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    project_id BIGINT NOT NULL REFERENCES research_projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    amount NUMERIC(18, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    applicant_user_id BIGINT NOT NULL REFERENCES users(id),
    decided_by_user_id BIGINT REFERENCES users(id),
    evidence_file_name TEXT,
    evidence_storage_provider TEXT,
    evidence_bucket TEXT,
    evidence_object_key TEXT,
    evidence_content_type TEXT,
    evidence_verified_by_user_id BIGINT REFERENCES users(id),
    evidence_verified_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_research_requests_amount CHECK (amount > 0),
    CONSTRAINT ck_research_requests_status CHECK (status IN (
        'draft', 'pending', 'approved', 'rejected', 'purchased',
        'materials_attached', 'materials_verified', 'closed'
    ))
);

CREATE INDEX idx_research_projects_company_status
    ON research_projects(company_id, status, id);
CREATE INDEX idx_research_requests_project_status
    ON research_expense_requests(project_id, status, id DESC);
CREATE INDEX idx_research_requests_company_status
    ON research_expense_requests(company_id, status, id DESC);

COMMENT ON TABLE research_projects IS
    'Research-grant scenario project budget with explicit reserved and spent amounts.';
COMMENT ON TABLE research_expense_requests IS
    'Research purchase workflow: draft -> pending -> approved -> purchased -> materials_attached -> materials_verified -> closed.';
