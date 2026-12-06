import { expect, type Page } from "@playwright/test";
/** Open secondary controls through their actual summary; never bypass owner checks. */
export async function openVisualDetails(page: Page) {
  await expect(page.getByRole("button", { name: "카드 추가", exact: true })).toBeEnabled();
  for (const label of [
    "파일 다운로드·글에 사용할 그림 공개",
    "기존 예제 불러오기",
    "위치·크기",
    "연결선 목록",
  ]) {
    const summary = page.getByText(label, { exact: true });
    if (
      (await summary.count()) &&
      (await summary.isVisible()) &&
      !(await summary.evaluate((element) => element.closest("details")?.open))
    )
      await summary.click();
  }
}
