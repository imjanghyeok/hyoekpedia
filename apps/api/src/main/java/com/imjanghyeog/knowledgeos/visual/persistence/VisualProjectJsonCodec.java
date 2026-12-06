package com.imjanghyeog.knowledgeos.visual.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import org.springframework.stereotype.Component;

@Component
public class VisualProjectJsonCodec {

    private final ObjectMapper objectMapper = new ObjectMapper();

    public VisualProjectJsonCodec() {}

    public JsonNode encode(VisualExplanationProject project) {
        return objectMapper.valueToTree(project);
    }

    public VisualExplanationProject decode(JsonNode payload) {
        try {
            return objectMapper.treeToValue(payload, VisualExplanationProject.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored visual project payload is invalid", exception);
        }
    }
}
