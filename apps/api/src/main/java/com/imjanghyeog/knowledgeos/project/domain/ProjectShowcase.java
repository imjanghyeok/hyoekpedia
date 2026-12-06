package com.imjanghyeog.knowledgeos.project.domain;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.List;
import org.springframework.core.io.ClassPathResource;

/** Introduction only: private claims and review records have no fields in this contract. */
public final class ProjectShowcase {
    private static final ObjectMapper JSON = new ObjectMapper();

    private ProjectShowcase() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ProjectShowcaseTechnology")
    public record Technology(String name, String usage) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ProjectShowcaseLink")
    public record Link(String label, String url) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ProjectShowcaseContent")
    public record Content(
            String category,
            String period,
            String intro,
            String description,
            String team,
            String role,
            String process,
            List<Technology> technologyUses,
            List<String> contributions,
            String learning,
            List<Link> links,
            Integer startedYear,
            Integer startedMonth,
            int sortOrder,
            String image,
            String caption,
            String imageSource,
            String coverText,
            boolean icon) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ProjectShowcaseEdit")
    public record Edit(Content content, Integer expectedRevisionNumber) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ProjectShowcaseWorking")
    public record Working(Content content, int currentRevisionNumber) {}

    public static Content read(String value) {
        if (value == null) return null;
        try {
            return JSON.readValue(value, Content.class);
        } catch (Exception e) {
            throw new IllegalStateException("Invalid stored project introduction");
        }
    }

    public static String write(Content value) {
        validate(value);
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot encode project introduction");
        }
    }

    static void validate(Content c) {
        if (c == null) invalid();
        text(c.category(), 120);
        text(c.period(), 120);
        text(c.intro(), 200);
        text(c.description(), 2000);
        text(c.team(), 500);
        text(c.role(), 500);
        text(c.process(), 2000);
        text(c.learning(), 2000);
        text(c.caption(), 500);
        if (c.startedYear() == null
                || c.startedYear() < 1900
                || c.startedYear() > 2200
                || c.startedMonth() != null && (c.startedMonth() < 1 || c.startedMonth() > 12)
                || c.sortOrder() < 0
                || c.sortOrder() > 10000) invalid();
        if (c.technologyUses() == null
                || c.technologyUses().isEmpty()
                || c.technologyUses().size() > 20
                || c.contributions() == null
                || c.contributions().isEmpty()
                || c.contributions().size() > 20
                || c.links() == null
                || c.links().isEmpty()
                || c.links().size() > 20) invalid();
        for (var t : c.technologyUses()) {
            if (t == null) invalid();
            text(t.name(), 120);
            text(t.usage(), 500);
        }
        for (var t : c.contributions()) text(t, 2000);
        for (var link : c.links()) {
            if (link == null) invalid();
            text(link.label(), 120);
            url(link.url());
        }
        if (c.image() != null) {
            if (!c.image().matches("[a-z0-9-]+\\.(png|jpg)")
                    || !new ClassPathResource("project-covers/" + c.image()).exists()
                    || c.coverText() != null) invalid();
            url(c.imageSource());
        } else {
            text(c.coverText(), 200);
            if (c.imageSource() != null) invalid();
        }
    }

    private static void text(String s, int max) {
        if (s == null || s.isBlank() || s.length() > max || s.chars().anyMatch(v -> v < 32))
            invalid();
    }

    private static void url(String s) {
        text(s, 2048);
        try {
            URI u = URI.create(s);
            if (!"https".equals(u.getScheme())
                    || u.getHost() == null
                    || u.getRawUserInfo() != null
                    || u.getRawAuthority().contains("@")) invalid();
        } catch (IllegalArgumentException e) {
            invalid();
        }
    }

    private static void invalid() {
        throw new ProjectFailure(400, "PROJECT_SHOWCASE_INVALID");
    }
}
