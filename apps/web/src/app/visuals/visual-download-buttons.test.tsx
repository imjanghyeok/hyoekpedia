import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { VisualDownloadButtons } from "./visual-download-buttons";

it("provides distinct keyboard buttons and disables both for an unsaved scene", () => {
  const html = renderToStaticMarkup(<VisualDownloadButtons svgUrl="/unused" disabled />);
  expect(html).toContain('aria-label="그림 파일 다운로드"');
  expect(html).toContain("SVG 다운로드");
  expect(html).toContain("PNG 다운로드");
  expect(html.match(/disabled=""/g)).toHaveLength(2);
  expect(html).toContain('role="status"');
});
