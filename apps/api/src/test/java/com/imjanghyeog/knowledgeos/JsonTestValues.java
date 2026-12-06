package com.imjanghyeog.knowledgeos;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

final class JsonTestValues {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private JsonTestValues() {}

    static String stringValue(String json, String fieldName) throws JsonProcessingException {
        JsonNode value = OBJECT_MAPPER.readTree(json).get(fieldName);
        if (value == null || !value.isTextual()) {
            throw new IllegalArgumentException("Missing textual JSON field: " + fieldName);
        }
        return value.textValue();
    }
}
