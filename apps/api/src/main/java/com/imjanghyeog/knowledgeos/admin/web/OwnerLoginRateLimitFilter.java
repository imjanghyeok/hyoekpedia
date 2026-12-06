package com.imjanghyeog.knowledgeos.admin.web;

import java.io.IOException;
import java.time.Clock;
import java.util.ArrayDeque;
import java.util.Deque;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

/** A single-owner, single-process budget. Caller-provided network headers cannot create new buckets. */
public final class OwnerLoginRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MILLIS = 300_000;
    private static final int MAX_ATTEMPTS = 5;
    private final Clock clock;
    private final Deque<Long> failures = new ArrayDeque<>();
    private int inFlight;

    public OwnerLoginRateLimitFilter() {
        this(Clock.systemUTC());
    }

    public OwnerLoginRateLimitFilter(Clock clock) {
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equals(request.getMethod())
                || !(request.getContextPath() + "/api/owner/session")
                        .equals(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("Cache-Control", "no-store");
        if (!reserve()) {
            response.setStatus(429);
            response.setHeader("Retry-After", "300");
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"OWNER_LOGIN_RATE_LIMITED\"}");
            return;
        }
        try {
            chain.doFilter(request, response);
        } finally {
            complete(response.getStatus() == 204);
        }
    }

    private synchronized boolean reserve() {
        long cutoff = clock.millis() - WINDOW_MILLIS;
        while (!failures.isEmpty() && failures.peekFirst() <= cutoff) {
            failures.removeFirst();
        }
        if (failures.size() + inFlight >= MAX_ATTEMPTS) {
            return false;
        }
        inFlight++;
        return true;
    }

    private synchronized void complete(boolean success) {
        inFlight--;
        if (success) {
            failures.clear();
        } else {
            failures.addLast(clock.millis());
        }
    }
}
