import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CatalogueNavigation, ListCount, ListPagination } from "./catalogue-navigation";

const page = { items: Array(24).fill(null), page: 0, size: 24, totalElements: 50, totalPages: 3 };
const href = (number: number) => `/dictionary?q=DNS&page=${number}`;

it("keeps first, middle and final controls in stable slots with accurate ranges", () => {
  for (const number of [0, 1, 2]) {
    const data = { ...page, page: number, items: Array(number === 2 ? 2 : 24).fill(null) };
    const html = renderToStaticMarkup(<ListPagination page={data} href={href} />);
    expect(html).toContain(`aria-label="3페이지 중 ${number + 1}페이지"`);
    expect(html).toContain("← 이전 페이지");
    expect(html).toContain("다음 페이지 →");
    expect(html.includes('rel="prev"')).toBe(number > 0);
    expect(html.includes('rel="next"')).toBe(number < 2);
    const count = renderToStaticMarkup(<ListCount page={data} />);
    expect(count).toContain(number === 2 ? "49–50" : number === 1 ? "25–48" : "1–24");
  }
});
it("does not invent ranges or pages for empty and out-of-range results", () => {
  const empty = { ...page, items: [], totalPages: 0, totalElements: 0 };
  expect(renderToStaticMarkup(<ListPagination page={empty} href={href} />)).toBe("");
  expect(renderToStaticMarkup(<ListCount page={empty} />)).toContain("0 / 0");
  const html = renderToStaticMarkup(<ListPagination page={{ ...empty, page: 999 }} href={href} />);
  expect(html).toContain("첫 페이지로");
  expect(html).toContain('href="/dictionary?q=DNS&amp;page=0"');
  expect(html).not.toContain("1000 /");
});
it("retains all active search filters in both pagination directions", () => {
  const html = renderToStaticMarkup(
    <CatalogueNavigation
      page={{ ...page, page: 1 }}
      path="/search"
      query="DNS"
      tag="network"
      topic="web"
      section="JOURNAL"
    />
  );
  expect(html).toContain('href="/search?section=JOURNAL&amp;topic=web&amp;q=DNS&amp;tag=network"');
  expect(html).toContain(
    'href="/search?section=JOURNAL&amp;topic=web&amp;q=DNS&amp;tag=network&amp;page=2"'
  );
});
