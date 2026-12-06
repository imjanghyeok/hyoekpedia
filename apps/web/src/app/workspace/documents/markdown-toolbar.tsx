"use client";

import { useRef, useState, type RefObject } from "react";
import { formatMarkdown, type MarkdownFormat } from "./markdown-format";
import styles from "./authoring.module.css";

const tools: { format: MarkdownFormat; label: string }[] = [
  { format: "heading", label: "Heading" },
  { format: "bold", label: "Bold" },
  { format: "italic", label: "Italic" },
  { format: "link", label: "Link" },
  { format: "code", label: "Code" },
  { format: "list", label: "List" },
  { format: "table", label: "Table" },
];

export function MarkdownToolbar({
  value,
  onChange,
  disabled,
  inputRef,
  korean = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  korean?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const localInput = useRef<HTMLTextAreaElement>(null);
  const textarea = inputRef ?? localInput;
  const [warning, setWarning] = useState("");

  function apply(format: MarkdownFormat) {
    const input = textarea.current;
    if (!input || disabled) return;
    const edit = formatMarkdown(value, input.selectionStart, input.selectionEnd, format);
    if (edit.text.length > 200000) {
      setWarning("Formatting would exceed the 200000 character limit. Your text is unchanged.");
      input.focus();
      return;
    }
    setWarning("");
    onChange(edit.text);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(edit.start, edit.end);
    });
  }

  return (
    <div className={styles.authoring}>
      <div role="group" aria-label="Text formatting" className={styles.toolbar}>
        {tools.map((tool) => (
          <button
            key={tool.format}
            type="button"
            disabled={disabled}
            onClick={() => apply(tool.format)}
          >
            {korean
              ? (
                  {
                    heading: "소제목",
                    bold: "굵게",
                    italic: "기울임",
                    link: "링크",
                    code: "코드",
                    list: "목록",
                    table: "표",
                  } as const
                )[tool.format]
              : tool.label}
          </button>
        ))}
      </div>
      <label>
        {korean ? "본문" : "Markdown"} <span>{value.length}/200000</span>
        <textarea
          ref={textarea}
          value={value}
          disabled={disabled}
          maxLength={200000}
          rows={18}
          aria-describedby="markdown-shortcuts"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
            const format = ({ b: "bold", i: "italic", k: "link" } as const)[
              event.key.toLowerCase() as "b" | "i" | "k"
            ];
            if (format) {
              event.preventDefault();
              apply(format);
            }
          }}
        />
      </label>
      <p id="markdown-shortcuts">
        {korean ? (
          "마크다운으로 작성합니다. 글자를 선택하고 서식 버튼을 누르세요. ⌘/Ctrl+B: 굵게 · I: 기울임 · K: 링크"
        ) : (
          <>
            Select text, then choose formatting. Ctrl/Cmd+B: bold, Ctrl/Cmd+I: italic, Ctrl/Cmd+K:
            link. Review the inserted Markdown before saving.
          </>
        )}
      </p>
      {warning && <p role="alert">{warning}</p>}
    </div>
  );
}
