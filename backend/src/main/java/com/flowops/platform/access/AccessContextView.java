package com.flowops.platform.access;

import com.flowops.domain.Models.Company;
import com.flowops.domain.Models.User;
import com.flowops.platform.product.ProductModuleCatalog.ProductModules;
import java.util.List;
import java.util.Set;

/** Stable frontend contract for identity, tenant and capability-aware UI. */
public record AccessContextView(
    User actor,
    Company company,
    List<Company> companies,
    String role,
    String scope,
    Long departmentId,
    Set<String> permissions,
    ProductModules modules
) {
}
