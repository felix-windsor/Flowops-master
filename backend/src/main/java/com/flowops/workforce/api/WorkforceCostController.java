package com.flowops.workforce.api;

import com.flowops.platform.identity.ActorContext;
import com.flowops.platform.identity.CurrentActor;
import com.flowops.platform.product.RequiresProductModule;
import com.flowops.workforce.application.WorkforceCostApplicationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/workforce-cost")
@RequiresProductModule("workforce-cost")
public class WorkforceCostController {
    private final WorkforceCostApplicationService service;

    public WorkforceCostController(WorkforceCostApplicationService service) {
        this.service = service;
    }

    @GetMapping
    public WorkforceCostView view(
        @CurrentActor ActorContext actor,
        @RequestParam(value = "companyId", required = false) Long companyId,
        @RequestParam(value = "period", required = false) String period
    ) {
        return service.view(actor, companyId, period);
    }
}
