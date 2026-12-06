package com.imjanghyeog.knowledgeos.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SimulationRequestLimitsTests {
    private static final String PATH =
            "/api/public/visuals/example/snapshots/00000000-0000-0000-0000-000000000001/scenes/0/simulations/0/run";

    private static MockHttpServletRequest request() {
        var request = new MockHttpServletRequest("POST", PATH);
        request.setContentType("application/json");
        request.setContent("{}".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        return request;
    }

    @Test
    void onlyTheExactPublicCalculationPostGetsThePublicAndCsrfException() {
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request())).isTrue();
        var request = request();
        request.setMethod("PUT");
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request)).isFalse();
        request.setMethod("POST");
        request.setRequestURI(PATH + "/extra");
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request)).isFalse();
        request.setRequestURI("/api/workspace/visual-simulation-preview");
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request)).isFalse();
        request.setRequestURI("/api/owner/session");
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request)).isFalse();
        request.setRequestURI("/api/public/visuals/example");
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request)).isFalse();
        request.setContextPath("/mount");
        request.setRequestURI("/mount" + PATH);
        assertThat(SimulationRequestLimits.PUBLIC_RUN.matches(request)).isTrue();
    }

    @Test
    void actualReadBoundAppliesEvenWithMissingOrDishonestLengthAndCompressedBodiesAreRejected()
            throws Exception {
        var filter = new SimulationRequestLimits();
        var unknown =
                new MockHttpServletRequest("POST", PATH) {
                    @Override
                    public long getContentLengthLong() {
                        return -1;
                    }
                };
        unknown.setContent(new byte[65537]);
        var response = new MockHttpServletResponse();
        filter.doFilter(
                unknown,
                response,
                (req, res) -> {
                    throw new AssertionError("Oversized body reached calculation");
                });
        assertThat(response.getStatus()).isEqualTo(413);
        assertThat(response.getContentAsString()).contains("SIMULATION_INPUT_TOO_LARGE");
        var falseLength =
                new MockHttpServletRequest("POST", PATH) {
                    @Override
                    public long getContentLengthLong() {
                        return 1;
                    }
                };
        falseLength.setContent(new byte[65537]);
        response = new MockHttpServletResponse();
        filter.doFilter(
                falseLength,
                response,
                (req, res) -> {
                    throw new AssertionError("Dishonest body reached calculation");
                });
        assertThat(response.getStatus()).isEqualTo(413);
        var compressed = request();
        compressed.addHeader("Content-Encoding", "gzip");
        response = new MockHttpServletResponse();
        filter.doFilter(
                compressed,
                response,
                (req, res) -> {
                    throw new AssertionError("Compressed body reached calculation");
                });
        assertThat(response.getStatus()).isEqualTo(415);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
    }

    @Test
    void computationSlotsReturnRetryableBusyAndRecoverAfterHeldResponsesFinish() throws Exception {
        var filter = new SimulationRequestLimits();
        var entered = new CountDownLatch(4);
        var finish = new CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(4)) {
            var work = new ArrayList<java.util.concurrent.Future<?>>();
            for (int i = 0; i < 4; i++) {
                work.add(
                        executor.submit(
                                () -> {
                                    try {
                                        filter.doFilter(
                                                request(),
                                                new MockHttpServletResponse(),
                                                (req, res) -> {
                                                    assertThat(req.getInputStream().readAllBytes())
                                                            .isEqualTo(
                                                                    "{}"
                                                                            .getBytes(
                                                                                    java.nio.charset
                                                                                            .StandardCharsets
                                                                                            .UTF_8));
                                                    entered.countDown();
                                                    try {
                                                        assertThat(
                                                                        finish.await(
                                                                                10,
                                                                                TimeUnit.SECONDS))
                                                                .isTrue();
                                                    } catch (InterruptedException failure) {
                                                        Thread.currentThread().interrupt();
                                                        throw new java.io.IOException(
                                                                "Interrupted test");
                                                    }
                                                });
                                    } catch (Exception failure) {
                                        throw new AssertionError(failure);
                                    }
                                }));
            }
            try {
                assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue();
                var busy = new MockHttpServletResponse();
                filter.doFilter(
                        request(),
                        busy,
                        (req, res) -> {
                            throw new AssertionError("Fifth request reached calculation");
                        });
                assertThat(busy.getStatus()).isEqualTo(429);
                assertThat(busy.getHeader("Retry-After")).isEqualTo("1");
            } finally {
                finish.countDown();
            }
            for (var task : work) {
                task.get(5, TimeUnit.SECONDS);
            }
        }
        var recovered = new MockHttpServletResponse();
        filter.doFilter(request(), recovered, (req, res) -> res.getWriter().write("ready"));
        assertThat(recovered.getContentAsString()).isEqualTo("ready");
    }
}
