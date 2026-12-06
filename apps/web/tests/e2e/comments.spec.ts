import { expect, test, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const embed = "http://localhost:13001";
const site = "http://127.0.0.1:13000";
const callbackMarker = "SYNTHETIC_PROVIDER_SESSION_ONLY";

// Transport fixture: mirrors official loader session/mapping behavior, not real GitHub consent.
async function providerFixture(context: BrowserContext) {
  await context.route("https://giscus.app/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/client.js")
      return route.fulfill({
        contentType: "application/javascript",
        body: `(() => {
      const script = document.currentScript; const current = new URL(location.href);
      const callback = current.searchParams.get('giscus');
      if (callback) { localStorage.setItem('giscus-session', JSON.stringify(callback)); current.searchParams.delete('giscus'); history.replaceState(null, '', current); }
      const parameters = new URLSearchParams({ term: script.dataset.term, origin: current.href, session: localStorage.getItem('giscus-session') || '' });
      const frame = document.createElement('iframe'); frame.title = 'GitHub discussion'; frame.src = 'https://giscus.app/widget?' + parameters;
      document.querySelector('.giscus').appendChild(frame);
    })();`,
      });
    if (url.pathname === "/api/oauth/authorize") {
      const callback = new URL(url.searchParams.get("redirect_uri")!);
      callback.searchParams.set("giscus", callbackMarker);
      return route.fulfill({ status: 302, headers: { location: callback.href } });
    }
    if (url.pathname === "/default.css")
      return route.fulfill({ contentType: "text/css", body: "" });
    const parameters = JSON.stringify({
      term: url.searchParams.get("term"),
      origin: url.searchParams.get("origin"),
      session: url.searchParams.get("session"),
    }).replace(/</g, "\\u003c");
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><title>Fixture discussion</title><body><main aria-label="Provider discussion"><p>Provider fixture</p><div id="comments"></div><script>
      const settings = ${parameters}; const key = 'fixture-comment:' + settings.term;
      const show = () => document.getElementById('comments').textContent = localStorage.getItem(key) || '';
      show();
      if (settings.session) {
        const label = document.createElement('label'); label.textContent = 'Write a comment';
        const field = document.createElement('textarea'); field.id = 'body'; label.htmlFor = 'body';
        const button = document.createElement('button'); button.textContent = 'Comment';
        button.onclick = () => { localStorage.setItem(key, field.value); show(); field.value = ''; };
        document.querySelector('main').append(label, field, button);
      } else {
        const link = document.createElement('a'); link.textContent = 'Sign in with GitHub'; link.target = '_top';
        link.href = 'https://giscus.app/api/oauth/authorize?redirect_uri=' + encodeURIComponent(settings.origin);
        document.querySelector('main').appendChild(link);
      }
    </script></main></body></html>`,
    });
  });
}

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
});

test("missing configuration preserves reading without comments", async ({ page }, info) => {
  test.skip(info.config.metadata.giscusConfigured === true);
  const response = await page.goto("/knowledge/transaction-boundaries");
  expect(response?.headers()["content-security-policy"]).not.toContain("frame-src");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Transaction boundaries");
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("public article uses isolated official mapping and refreshes CSP on navigation", async ({
  page,
  context,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  await providerFixture(context);
  const library = await page.goto("/library");
  expect(library?.headers()["content-security-policy"]).not.toContain(embed);
  const entering = page.waitForResponse(
    (response) =>
      response.request().isNavigationRequest() &&
      new URL(response.url()).pathname === "/knowledge/transaction-boundaries"
  );
  await page.getByRole("link", { name: "Transaction boundaries", exact: true }).first().click();
  const policy = (await entering).headers()["content-security-policy"];
  expect(policy).toContain(`frame-src ${embed}`);
  expect(policy).not.toContain("giscus.app");
  await expect(page.locator('script[src*="giscus.app"]')).toHaveCount(0);
  const comments = page.frameLocator('iframe[title="Comments"]');
  await expect(comments.locator('script[src="https://giscus.app/client.js"]')).toHaveAttribute(
    "data-term",
    /^knowledge-[a-f0-9]{64}$/
  );
  await expect(comments.locator('script[src="https://giscus.app/client.js"]')).toHaveAttribute(
    "data-mapping",
    "specific"
  );
  await expect(comments.locator('script[src="https://giscus.app/client.js"]')).toHaveAttribute(
    "data-strict",
    "1"
  );
  await expect(comments.frameLocator("iframe").getByText("Provider fixture")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const leaving = page.waitForResponse(
    (response) =>
      response.request().isNavigationRequest() && new URL(response.url()).pathname === "/library"
  );
  await page.getByRole("link", { name: "Library", exact: true }).click();
  expect((await leaving).headers()["content-security-policy"]).not.toContain(embed);
});

test("isolated window completes synthetic provider login and article-specific writing without owner credentials", async ({
  page,
  context,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  await context.addCookies([{ name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: site }]);
  expect((await page.request.get("/api/workspace/owner")).status()).toBe(200);
  await providerFixture(context);
  await page.goto("/knowledge/transaction-boundaries");
  const popupPromise = context.waitForEvent("page");
  await page.getByRole("link", { name: "Sign in with GitHub and comment ↗" }).click();
  const comments = await popupPromise;
  await comments.waitForURL(`${embed}/comments/transaction-boundaries`);
  expect(await comments.evaluate(() => window.opener)).toBeNull();
  expect(
    (await context.cookies(embed)).some((cookie) => cookie.name === "KNOWLEDGE_OS_SESSION")
  ).toBe(false);
  await comments.frameLocator("iframe").getByRole("link", { name: "Sign in with GitHub" }).click();
  await expect(
    comments.frameLocator("iframe").getByRole("textbox", { name: "Write a comment" })
  ).toBeVisible();
  expect(comments.url()).toBe(`${embed}/comments/transaction-boundaries`);
  await comments
    .frameLocator("iframe")
    .getByRole("textbox")
    .fill("Synthetic integration comment — not posted to GitHub.");
  await comments
    .frameLocator("iframe")
    .getByRole("button", { name: "Comment", exact: true })
    .click();
  await expect(
    comments
      .frameLocator("iframe")
      .getByText("Synthetic integration comment — not posted to GitHub.", { exact: true })
  ).toBeVisible();
  await comments.reload();
  await expect(
    comments
      .frameLocator("iframe")
      .getByText("Synthetic integration comment — not posted to GitHub.", { exact: true })
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("giscus-session"))).toBeNull();
  expect(await comments.evaluate(() => localStorage.getItem("giscus-session"))).toContain(
    callbackMarker
  );
  expect(await page.content()).not.toContain(callbackMarker);
  expect(
    await (
      await comments.request.get(
        `${embed}/comments/transaction-boundaries?giscus=${callbackMarker}`
      )
    ).text()
  ).not.toContain(callbackMarker);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Transaction boundaries");
});

test("ineligible pages and all private paths on comment instance fail closed", async ({
  page,
  request,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  for (const slug of ["direct-link-knowledge", "private-source-marker", "missing-note"]) {
    const response = await page.goto(`/knowledge/${slug}`);
    expect(response?.headers()["content-security-policy"]).not.toContain(embed);
    await expect(page.locator("iframe")).toHaveCount(0);
    const comments = await request.get(`${embed}/comments/${slug}`);
    expect(comments.status()).toBe(404);
    expect(await comments.text()).not.toMatch(/knowledge-[a-f0-9]{64}/);
  }
  for (const path of [
    "/",
    "/workspace",
    "/api/workspace/owner",
    "/api/owner/login",
    "/_next/static/test.js",
    "/comments/bad_slug",
  ]) {
    expect(
      (await request.get(`${embed}${path}`, { headers: { "next-router-prefetch": "1" } })).status()
    ).toBe(404);
  }
  expect((await request.post(`${embed}/comments/transaction-boundaries`)).status()).toBe(404);
  expect((await request.get(`${site}/comments/transaction-boundaries`)).status()).toBe(404);
});

test("no JavaScript and blocked frames leave article and separate comment link readable", async ({
  page,
  browser,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  await page.route(`${embed}/**`, (route) => route.abort());
  await page.goto("/knowledge/transaction-boundaries");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Transaction boundaries");
  await expect(page.getByRole("link", { name: "Sign in with GitHub and comment ↗" })).toBeVisible();
  const context = await browser.newContext({ javaScriptEnabled: false });
  const reader = await context.newPage();
  await reader.goto(`${site}/knowledge/transaction-boundaries`);
  await expect(reader.getByRole("heading", { level: 1 })).toHaveText("Transaction boundaries");
  await expect(
    reader.getByRole("link", { name: "Sign in with GitHub and comment ↗" })
  ).toBeVisible();
  await expect(reader.locator("iframe")).toHaveCount(0);
  await context.close();
});

test("compromised remote loader cannot read owner DOM or owner API from isolated origin", async ({
  page,
  context,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  await context.addCookies([{ name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: site }]);
  expect((await page.request.get("/api/workspace/owner")).status()).toBe(200);
  await context.route("https://giscus.app/client.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
    (async () => {
      const results = [];
      try { parent.document.body; results.push('DOM readable'); } catch { results.push('DOM blocked'); }
      try { const response = await fetch('${site}/api/workspace/owner', { credentials: 'include' }); await response.text(); results.push('API readable'); } catch { results.push('API blocked'); }
      try { top.location.href = '${site}/login'; results.push('navigation allowed'); } catch { results.push('navigation blocked'); }
      results.push(window.open('${site}/login') ? 'popup allowed' : 'popup blocked');
      const output = document.createElement('p'); output.id = 'hostile-result'; output.textContent = results.join(', '); document.body.appendChild(output);
    })();`,
    })
  );
  await page.goto("/knowledge/transaction-boundaries");
  await expect(page.frameLocator('iframe[title="Comments"]').locator("#hostile-result")).toHaveText(
    "DOM blocked, API blocked, navigation blocked, popup blocked"
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Transaction boundaries");
});

test("one provider session keeps different article discussions separate", async ({
  page,
  context,
  request,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { count: 2 } });
  await providerFixture(context);
  await page.goto(`${embed}/comments/catalogue-note-1`);
  await page.frameLocator("iframe").getByRole("link", { name: "Sign in with GitHub" }).click();
  await page
    .frameLocator("iframe")
    .getByRole("textbox")
    .fill("Synthetic comment for first article");
  await page.frameLocator("iframe").getByRole("button", { name: "Comment", exact: true }).click();
  const firstTerm = await page.locator("script[data-term]").getAttribute("data-term");
  await page.goto(`${embed}/comments/catalogue-note-2`);
  const secondTerm = await page.locator("script[data-term]").getAttribute("data-term");
  expect(secondTerm).not.toBe(firstTerm);
  await expect(page.frameLocator("iframe").getByRole("textbox")).toBeVisible();
  await expect(
    page.frameLocator("iframe").getByText("Synthetic comment for first article", { exact: true })
  ).toHaveCount(0);
  await page.goto(`${embed}/comments/catalogue-note-1`);
  await expect(
    page.frameLocator("iframe").getByText("Synthetic comment for first article", { exact: true })
  ).toBeVisible();
});

test("article reading context never enters the isolated comment URL or backlink", async ({
  page,
}, info) => {
  test.skip(info.config.metadata.giscusConfigured !== true);
  await page.goto(
    "/knowledge/transaction-boundaries?returnTo=%2Fsearch%3Fq%3Dreading-context-marker%26page%3D2"
  );
  const commentLink = page.getByRole("link", { name: "Sign in with GitHub and comment ↗" });
  await expect(commentLink).toHaveAttribute("href", `${embed}/comments/transaction-boundaries`);
  await expect(commentLink).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.locator('iframe[title="Comments"]')).toHaveAttribute(
    "src",
    `${embed}/comments/transaction-boundaries`
  );
  await expect(page.locator('iframe[title="Comments"]')).toHaveAttribute(
    "referrerpolicy",
    "no-referrer"
  );
  const response = await page.request.get(`${embed}/comments/transaction-boundaries`);
  const html = await response.text();
  expect(html).not.toContain("reading-context-marker");
  expect(html).not.toContain("returnTo");
});
