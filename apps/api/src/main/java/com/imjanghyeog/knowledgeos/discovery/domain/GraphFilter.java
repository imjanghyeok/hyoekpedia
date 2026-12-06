package com.imjanghyeog.knowledgeos.discovery.domain;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;

/** Public discovery filters always apply to the persisted publication snapshot. */
public record GraphFilter(String section, LocalDate from, LocalDate to) {
    public static GraphFilter parse(String section, String from, String to) {
        String normalized =
                section == null || section.isEmpty() || section.equals("ALL") ? null : section;
        if (normalized != null && !normalized.equals("JOURNAL") && !normalized.equals("DICTIONARY"))
            throw invalid();
        LocalDate start = date(from), end = date(to);
        if (start != null && end != null && start.isAfter(end)) throw invalid();
        return new GraphFilter(normalized, start, end);
    }

    private static LocalDate date(String value) {
        if (value == null || value.isEmpty()) return null;
        if (!value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) throw invalid();
        try {
            LocalDate result = LocalDate.parse(value);
            if (result.getYear() < 1) throw invalid();
            return result;
        } catch (DateTimeParseException ex) {
            throw invalid();
        }
    }

    private static DiscoveryInputException invalid() {
        return new DiscoveryInputException("Invalid graph filters");
    }
}
