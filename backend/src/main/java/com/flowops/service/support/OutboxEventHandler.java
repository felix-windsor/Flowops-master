package com.flowops.service.support;

import com.flowops.domain.Models.OutboxEvent;

public interface OutboxEventHandler {
    void handle(OutboxEvent event);
}
