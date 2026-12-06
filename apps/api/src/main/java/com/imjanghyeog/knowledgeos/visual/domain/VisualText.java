package com.imjanghyeog.knowledgeos.visual.domain;

/** Plain authored labels, not markup. Values may be empty but must be XML-safe. */
final class VisualText {
    private VisualText() {}

    static void validate(String value, int maximum) {
        if (value != null
                && (value.length() > maximum
                        || value.codePoints()
                                .anyMatch(
                                        point ->
                                                !(point == 9
                                                        || point == 10
                                                        || point == 13
                                                        || point >= 32 && point <= 0xd7ff
                                                        || point >= 0xe000 && point <= 0xfffd
                                                        || point >= 0x10000
                                                                && point <= 0x10ffff)))) {
            throw new VisualExplanationException(
                    VisualExplanationErrorCode.INVALID_STRUCTURE,
                    "Visual text exceeds its plain text bounds");
        }
    }
}
