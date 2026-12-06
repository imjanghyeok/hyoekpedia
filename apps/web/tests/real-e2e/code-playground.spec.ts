import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import { effectStarter, effectProgress } from "../../src/components/visual-motion/effect-types";
import { effectFrame } from "../../src/components/visual-motion/effect-math";
test("actual isolated Worker executes reviewed code with limits, cancellation and immutable public source", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await page.getByRole("tab", { name: "효과·3D", exact: true }).click();
  const inspector = page.getByRole("region", { name: "효과와 3D 편집", exact: true });
  await inspector
    .getByRole("combobox", { name: "그래픽 종류", exact: true })
    .selectOption("PLAYGROUND");
  await inspector.getByRole("button", { name: "그래픽 추가", exact: true }).click();
  const code = inspector.getByLabel("실험할 JavaScript 코드", { exact: true });
  const source =
    'const values = [3, 1, 2];\nconsole.log(values.sort((a,b)=>a-b));\nconsole.log("<script>text</script>");';
  await code.fill(source);
  const ownerRunner = inspector.getByRole("region", { name: /코드 실험$/ });
  await ownerRunner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(ownerRunner.getByRole("status")).toHaveText("실행 완료");
  await expect(ownerRunner.getByLabel("실행 결과", { exact: true })).toContainText("[1,2,3]");
  await inspector.getByLabel("잠금", { exact: true }).check();
  await expect(code).toBeDisabled();
  await inspector.getByLabel("잠금", { exact: true }).uncheck();
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  const id = page.url().split("/").at(-1);
  const auth = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [auth.csrfHeaderName]: auth.csrfToken };
  const project = await (await page.request.get("/api/workspace/visual-projects/" + id)).json();
  expect(project.scenes[0].effects[0].playground.source).toBe(source);
  for (const width of [480, 1000]) {
    const e = {
      ...effectStarter("PLAYGROUND", "PRIVATE_ID"),
      width,
      height: 640,
      playground: { source },
    };
    const r = await page.request.post("/api/workspace/visual-effect-preview", {
      headers,
      data: { effect: e, timeMillis: 4000 },
    });
    expect(r.status()).toBe(200);
    const preview = await r.json();
    expect(preview.frame).toEqual(
      effectFrame(preview.effect, effectProgress(preview.effect, 4000))
    );
    expect(preview.svg).not.toContain("<script>");
  }
  const scenes = [
    project.scenes[0],
    {
      ...project.scenes[0],
      id: "PRIVATE_SECOND_SCENE",
      effects: [{ ...project.scenes[0].effects[0], id: "PRIVATE_SECOND_EFFECT" }],
    },
  ];
  expect(
    (
      await page.request.put("/api/workspace/visual-projects/" + id, {
        headers,
        data: { expectedRevisionNumber: 1, schemaVersion: 1, scenes },
      })
    ).status()
  ).toBe(200);
  const base = "/api/workspace/visual-projects/" + id + "/publication";
  const review = await page.request.post(base + "/review", {
    headers,
    data: {
      expectedProjectRevisionNumber: 2,
      revisionNumber: 2,
      title: "합성 코드 실험",
      summary: "Synthetic isolated JavaScript",
      slug: "synthetic-code-playground",
      visibility: "PUBLIC",
      scenes: [0, 1].map((sceneIndex) => ({
        sceneIndex,
        caption: "Code calculation",
        transcript: "Reviewed synthetic source",
      })),
    },
  });
  expect(review.status()).toBe(200);
  const publish = await page.request.post(base + "/publish", {
    headers,
    data: { reviewId: (await review.json()).reviewId, expectedPublicationRevisionNumber: 0 },
  });
  expect(publish.status()).toBe(200);
  const context = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    const reader = await context.newPage();
    const response = await reader.goto("/visuals/synthetic-code-playground");
    expect(response!.headers()["content-security-policy"]).not.toContain("unsafe-eval");
    const approved = await (
      await reader.request.get("/api/public/visuals/synthetic-code-playground")
    ).json();
    expect(approved.scenes[0].motion.effects[0].playground.source).toBe(source);
    const worker = await reader.request.get("/visual-runtime/code-worker.js");
    expect(worker.status()).toBe(200);
    expect(worker.headers()["content-security-policy"]).toContain("connect-src 'none'");
    expect(worker.headers()["content-security-policy"]).toContain("'wasm-unsafe-eval'");
    expect(await worker.text()).toContain("Permission is hereby granted");
    const experiments = reader.getByRole("region", { name: /코드 실험$/ });
    const experiment = experiments.first();
    const input = experiment.getByLabel("JavaScript 코드", { exact: true });
    const run = async (text: string, status: string) => {
      await input.fill(text);
      await experiment.getByRole("button", { name: "실행", exact: true }).click();
      await expect(experiment.getByRole("status")).toHaveText(status, { timeout: 10000 });
    };
    await run(source, "실행 완료");
    await expect(experiment.getByLabel("실행 결과", { exact: true })).toContainText(
      "<script>text</script>"
    );
    expect(await reader.evaluate(() => Reflect.get(globalThis, "__guestCanary"))).toBeUndefined();
    await run(
      "console.log([typeof fetch,typeof document,typeof process,typeof Worker]);globalThis.__guestCanary=true;",
      "실행 완료"
    );
    await expect(experiment.getByLabel("실행 결과", { exact: true })).toContainText(
      '["undefined","undefined","undefined","undefined"]'
    );
    expect(await reader.evaluate(() => Reflect.get(globalThis, "__guestCanary"))).toBeUndefined();
    await run("while(true){}", "실행 제한");
    await run('console.log("x".repeat(200000))', "출력 제한");
    await run("new Array(100000000).fill(1)", "실행 오류");
    await input.fill("while(true){}");
    await experiment.getByRole("button", { name: "실행", exact: true }).click();
    await experiments.nth(1).getByRole("button", { name: "실행", exact: true }).click();
    await expect(experiments.nth(1).getByRole("status")).toHaveText("다른 코드 실행 중");
    await experiment.getByRole("button", { name: "중지", exact: true }).click();
    await expect(experiment.getByRole("status")).toHaveText("중지함");
    await run("console.log(7)", "실행 완료");
    await expect(experiment.getByLabel("실행 결과", { exact: true })).toHaveText("7");
    await run('/(a+)+$/.test("a".repeat(100)+"!")', "실행 제한");
    await run(
      'console.log(Function("return typeof fetch")());console.log(console.log.constructor("return typeof document")());',
      "실행 완료"
    );
    await expect(experiment.getByLabel("실행 결과", { exact: true })).toHaveText(
      "undefined\nundefined"
    );
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await run("console.log(8)", "실행 완료");
    await reader.route("**/visual-runtime/code-worker.js", (route) => route.abort());
    await run("console.log(9)", "준비 실패");
    await reader.unroute("**/visual-runtime/code-worker.js");
    await run("console.log(10)", "실행 완료");
    await experiment.getByRole("button", { name: "기본 코드", exact: true }).click();
    await expect(input).toHaveValue(source);
    const publicDto = await (
      await reader.request.get("/api/public/visuals/synthetic-code-playground")
    ).json();
    expect(publicDto.scenes[0].motion.effects[0].playground.source).toBe(source);
    await reader.setViewportSize({ width: 375, height: 812 });
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const noJs = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      javaScriptEnabled: false,
    });
    try {
      const staticPage = await noJs.newPage();
      await staticPage.goto("/visuals/synthetic-code-playground");
      await expect(
        staticPage
          .getByRole("region", { name: /코드 실험$/ })
          .first()
          .locator("pre")
      ).toHaveText(source);
      await expect(staticPage.getByRole("button", { name: "실행", exact: true })).toHaveCount(0);
    } finally {
      await noJs.close();
    }
    await page.request.put("/api/workspace/visual-projects/" + id, {
      headers,
      data: {
        expectedRevisionNumber: 2,
        schemaVersion: 1,
        scenes: project.scenes.map((scene: object) => ({ ...scene, effects: [] })),
      },
    });
    expect(
      (await (await reader.request.get("/api/public/visuals/synthetic-code-playground")).json())
        .scenes[0].motion.effects[0].playground.source
    ).toBe(source);
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    expect(
      (await reader.request.get("/api/public/visuals/synthetic-code-playground")).status()
    ).toBe(404);
  } finally {
    await context.close();
  }
});
