package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.visual.application.EffectRenderer;
import com.imjanghyeog.knowledgeos.visual.domain.VisualEffect;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SecurityRequirement(name = "ownerSession")
public class VisualEffectPreviewController {
    public record Request(VisualEffect effect, Double timeMillis) {
        public Request {
            if (effect == null
                    || timeMillis == null
                    || !Double.isFinite(timeMillis)
                    || timeMillis < 0
                    || timeMillis > 60000
                    || timeMillis != Math.rint(timeMillis)) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @PostMapping("/api/workspace/visual-effect-preview")
    public ResponseEntity<EffectRenderer.Preview> preview(
            Authentication principal, @RequestBody Request request) {
        OwnerActor.id(principal);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(EffectRenderer.preview(request.effect(), request.timeMillis().longValue()));
    }

    private static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE, "Invalid bounded effect preview");
    }
}
