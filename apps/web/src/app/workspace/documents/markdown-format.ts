export type MarkdownFormat = "heading" | "bold" | "italic" | "link" | "code" | "list" | "table";
export type MarkdownEdit = { text: string; start: number; end: number };

/** Returns the replacement and selection; the toolbar owns focus, the editor owns persistence. */
export function formatMarkdown(
  text: string,
  start: number,
  end: number,
  format: MarkdownFormat
): MarkdownEdit {
  const selected = text.slice(start, end);
  if (format === "heading" || format === "list") {
    const lineStart = text.slice(0, start).lastIndexOf("\n") + 1;
    const lineEnd = end > start && text[end - 1] === "\n" ? end - 1 : end;
    const prefix = format === "heading" ? "## " : "- ";
    const replacement = text
      .slice(lineStart, lineEnd)
      .split("\n")
      .map((line) => prefix + line)
      .join("\n");
    return {
      text: text.slice(0, lineStart) + replacement + text.slice(lineEnd),
      start: lineStart,
      end: lineStart + replacement.length,
    };
  }
  if (format === "table") {
    // Keep the selection as prose: arbitrary pipes/newlines must not become malformed table cells.
    const table = "\n\n| Column | Value |\n| --- | --- |\n| Item | Description |\n\n";
    const nextNewline = text.indexOf("\n", end);
    const insertion = nextNewline < 0 ? text.length : nextNewline;
    return {
      text: text.slice(0, insertion) + table + text.slice(insertion),
      start: insertion + 4,
      end: insertion + 10,
    };
  }
  if (format === "code") {
    const content = selected || "code";
    const longestRun = (content.match(/`+/g) ?? []).reduce(
      (longest, run) => Math.max(longest, run.length),
      0
    );
    if (content.includes("\n")) {
      const fence = "`".repeat(Math.max(3, longestRun + 1));
      const before = `\n${fence}\n`;
      return {
        text: text.slice(0, start) + before + content + `\n${fence}\n` + text.slice(end),
        start: start + before.length,
        end: start + before.length + content.length,
      };
    }
    const delimiter = "`".repeat(longestRun + 1);
    // CommonMark removes one surrounding space pair except for an all-space span.
    const needsPadding =
      content.startsWith("`") ||
      content.endsWith("`") ||
      (content.startsWith(" ") && content.endsWith(" ") && content.trim() !== "");
    const padding = needsPadding ? " " : "";
    const before = delimiter + padding;
    return {
      text: text.slice(0, start) + before + content + padding + delimiter + text.slice(end),
      start: start + before.length,
      end: start + before.length + content.length,
    };
  }
  const wrappers = {
    bold: ["**", "**", "bold text"],
    italic: ["*", "*", "italic text"],
    link: ["[", "](https://example.com)", "link text"],
  } as const;
  const [before, after, placeholder] = wrappers[format];
  const content = selected || placeholder;
  return {
    text: text.slice(0, start) + before + content + after + text.slice(end),
    start: start + before.length,
    end: start + before.length + content.length,
  };
}
