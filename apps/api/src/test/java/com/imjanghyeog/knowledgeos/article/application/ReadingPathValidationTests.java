package com.imjanghyeog.knowledgeos.article.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class ReadingPathValidationTests {
    @Test
    void limitsRejectDuplicateNullAndOverlongInputs() {
        var ids = IntStream.range(0, 50).mapToObj(i -> UUID.randomUUID()).toList();
        ReadingPathService.validate(
                new ReadingPathModels.Edit(
                        "x".repeat(200), "i".repeat(2000), "a".repeat(1000), ids, null));
        assertThatThrownBy(
                        () ->
                                ReadingPathService.validate(
                                        new ReadingPathModels.Edit(
                                                "x".repeat(201), "", "", ids, null)))
                .isInstanceOf(ReadingPathFailure.class);
        assertThatThrownBy(
                        () ->
                                ReadingPathService.validate(
                                        new ReadingPathModels.Edit(
                                                "x",
                                                "",
                                                "",
                                                List.of(ids.get(0), ids.get(0)),
                                                null)))
                .isInstanceOf(ReadingPathFailure.class);
        assertThatThrownBy(
                        () ->
                                ReadingPathService.validate(
                                        new ReadingPathModels.Edit(
                                                "x",
                                                "",
                                                "",
                                                IntStream.range(0, 51)
                                                        .mapToObj(i -> UUID.randomUUID())
                                                        .toList(),
                                                null)))
                .isInstanceOf(ReadingPathFailure.class);
        assertThatThrownBy(
                        () ->
                                ReadingPathService.validate(
                                        new ReadingPathModels.Edit(
                                                "x",
                                                "",
                                                "",
                                                java.util.Arrays.asList((UUID) null),
                                                null)))
                .isInstanceOf(ReadingPathFailure.class);
    }
}
