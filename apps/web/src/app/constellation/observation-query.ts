export type SkySelection = { galaxy?: string; overview: boolean; error?: string };
export type SkySearch = { galaxy?: string | string[]; sky?: string | string[] };
export function parseSkySelection(search: SkySearch): SkySelection {
  if (
    (search.galaxy !== undefined &&
      (typeof search.galaxy !== "string" ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(search.galaxy) ||
        search.galaxy.length > 120)) ||
    (search.sky !== undefined && search.sky !== "all")
  )
    return { overview: true, error: "은하를 선택할 수 없습니다. 전체 하늘에서 다시 골라 주세요." };
  return { galaxy: search.galaxy as string | undefined, overview: search.sky === "all" };
}
export function skyHref(galaxy?: string) {
  return galaxy ? `/main?${new URLSearchParams({ galaxy })}` : "/main?sky=all";
}
/** Legacy root links keep only validated public observation parameters. */
export function legacySkyDestination(search: SkySearch) {
  if (search.galaxy === undefined && search.sky === undefined) return null;
  const selected = parseSkySelection(search);
  return skyHref(selected.error || selected.overview ? undefined : selected.galaxy);
}

export function graphSearch(selection: SkySelection) {
  const params = new URLSearchParams({ section: "JOURNAL" });
  if (selection.galaxy) params.set("galaxy", selection.galaxy);
  if (selection.overview) params.set("overview", "true");
  return params.toString();
}

// Adjacent areas have different silhouettes; the same filter/page has the same dust pattern.
export function celestialAppearance(root: string) {
  const key = root;
  let seed = 2166136261;
  for (const c of key) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const kind = (seed >>> 0) % 5;
  return {
    kind,
    name: ["나선 은하", "성운", "타원 은하", "고리 성운", "혜성"][kind],
    seed: seed >>> 0,
  };
}

export function celestialDust(kind: number, seed: number) {
  let state = seed || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const dust = Array.from({ length: 52 }, (_, i) => {
    const angle = random() * Math.PI * 2,
      radius = Math.sqrt(random());
    let x = 0,
      y = 0;
    if (kind === 0) {
      const a = radius * 7 + (i % 2) * Math.PI + (random() - 0.5) * 0.4;
      x = Math.cos(a) * radius * 45;
      y = Math.sin(a) * radius * 24;
    } else if (kind === 1) {
      x = (random() - 0.5) * 80;
      y = Math.sin(x / 15) * 12 + (random() - 0.5) * 25;
    } else if (kind === 2) {
      x = Math.cos(angle) * radius * 39;
      y = Math.sin(angle) * radius * 24;
    } else if (kind === 3) {
      const r = 0.7 + random() * 0.3;
      x = Math.cos(angle) * r * 42;
      y = Math.sin(angle) * r * 22;
    } else {
      x = 30 - radius * 75;
      y = (random() - 0.5) * radius * 35;
    }
    return { x: 60 + x, y: 38 + y, radius: 0.6 + random() * 1.2, opacity: 0.35 + random() * 0.65 };
  });
  return dust;
}
