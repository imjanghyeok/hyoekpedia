package com.imjanghyeog.knowledgeos.shared.web;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Semaphore;
import java.util.regex.Pattern;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/** Limits only non-persisting simulation calculations, through response serialization. */
public final class SimulationRequestLimits extends OncePerRequestFilter {
    private static final int MAX_INPUT_BYTES = 65536;
    private static final Pattern PUBLIC_PATH =
            Pattern.compile(
                    "^/api/public/visuals/[a-z0-9]+(?:-[a-z0-9]+)*/snapshots/[a-f0-9-]{36}/scenes/[0-9]+/simulations/[0-9]+/run$");
    public static final RequestMatcher PUBLIC_RUN =
            request ->
                    "POST".equals(request.getMethod())
                            && PUBLIC_PATH.matcher(appPath(request)).matches();
    private final Semaphore slots = new Semaphore(4);

    private static String appPath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String context = request.getContextPath();
        return uri.startsWith(context) ? uri.substring(context.length()) : "";
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !PUBLIC_RUN.matches(request)
                && !("POST".equals(request.getMethod())
                        && appPath(request).equals("/api/workspace/visual-simulation-preview"));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (request.getContentLengthLong() > MAX_INPUT_BYTES) {
            reject(response, 413, "SIMULATION_INPUT_TOO_LARGE");
            return;
        }
        String encoding = request.getHeader("Content-Encoding");
        if (encoding != null && !encoding.equalsIgnoreCase("identity")) {
            reject(response, 415, "SIMULATION_ENCODING_UNSUPPORTED");
            return;
        }
        // Read at most one byte beyond the bound. Slow body delivery cannot occupy computation
        // slots.
        byte[] body = request.getInputStream().readNBytes(MAX_INPUT_BYTES + 1);
        if (body.length > MAX_INPUT_BYTES) {
            reject(response, 413, "SIMULATION_INPUT_TOO_LARGE");
            return;
        }
        if (!slots.tryAcquire()) {
            response.setHeader("Retry-After", "1");
            reject(response, 429, "SIMULATION_BUSY");
            return;
        }
        try {
            chain.doFilter(new BoundedRequest(request, body), response);
        } finally {
            slots.release();
        }
    }

    private static void reject(HttpServletResponse response, int status, String code)
            throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write("{\"code\":\"" + code + "\"}");
    }

    private static final class BoundedRequest extends HttpServletRequestWrapper {
        private final ServletInputStream input;

        private BoundedRequest(HttpServletRequest request, byte[] bytes) {
            super(request);
            var body = new ByteArrayInputStream(bytes);
            input =
                    new ServletInputStream() {
                        @Override
                        public int read() {
                            return body.read();
                        }

                        @Override
                        public int read(byte[] buffer, int offset, int length) {
                            return body.read(buffer, offset, length);
                        }

                        @Override
                        public boolean isFinished() {
                            return body.available() == 0;
                        }

                        @Override
                        public boolean isReady() {
                            return true;
                        }

                        @Override
                        public void setReadListener(ReadListener listener) {
                            throw new UnsupportedOperationException(
                                    "Simulation calculation uses synchronous bounded JSON only");
                        }
                    };
        }

        @Override
        public ServletInputStream getInputStream() {
            return input;
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8));
        }
    }
}
