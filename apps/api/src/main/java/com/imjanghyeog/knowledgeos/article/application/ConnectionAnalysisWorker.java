package com.imjanghyeog.knowledgeos.article.application;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ConnectionAnalysisWorker {
    private final ConnectionAnalysisService service;
    private final boolean enabled;

    public ConnectionAnalysisWorker(
            ConnectionAnalysisService service,
            @Value("${knowledge-os.connections.polling-enabled:true}") boolean enabled) {
        this.service = service;
        this.enabled = enabled;
    }

    @Scheduled(fixedDelayString = "${knowledge-os.connections.poll-ms:500}")
    public void tick() {
        if (!enabled) return;
        for (int n = 0; n < 10; n++) {
            ConnectionAnalysisService.Claim claim = service.claim();
            if (claim == null) return;
            try {
                service.process(claim);
            } catch (RuntimeException failure) {
                service.failed(claim);
            }
        }
    }
}
