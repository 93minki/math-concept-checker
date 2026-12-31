/**
 * Places the learning-map path (plan #56 decision 6, mockup
 * experiments/home-mockups/path2/path2-a1a2.html "A1+A2 주안").
 *
 * Dots alternate between the two card edges, each pulled in by a different
 * amount so the wide S breathes; every unit name starts on one shared reading
 * column. One soft band runs through all the dots, fades in above the first
 * and out below the last (no start or end point), and deepens around the
 * selected unit.
 *
 * The function only measures and writes inline positions on markup that
 * React rendered (`learning-map.tsx`), so it is self-contained: no imports
 * and no module helpers, which also lets the Playwright checks run it on
 * static markup (`page.evaluate(layoutPath, …)`).
 */
export function layoutPath(plot: HTMLElement): { points: number[][] } {
  const rows = Array.from(
    plot.querySelectorAll<HTMLElement>(".path-list > .path-row"),
  );
  const band = plot.querySelector(".path-band");
  const hi = plot.querySelector(".path-hi");
  const glow = plot.querySelector<SVGCircleElement>(".path-glow");
  const W = plot.clientWidth;
  if (!rows.length || !W) return { points: [] };
  const wide = W > 420;
  const style = getComputedStyle(plot);
  const dot = parseFloat(style.getPropertyValue("--dot")) || 42;
  const ribbon = parseFloat(style.getPropertyValue("--ribbon-w")) || 40;
  const pad = 4;
  const top = wide ? 34 : 18;
  const bottom = wide ? 34 : 24;
  // Tight enough that one grade (8 units) nearly fits a 1280×800 screen and
  // three or more points show on a 360×800 phone (re-critique F6, F7).
  const rowGap = wide ? 24 : 18;
  const minRow = wide ? 80 : 72;
  const half = dot / 2;
  const edge = pad + half;
  // Alternate edges, each turn pulled in by a different share of the card;
  // the left lane barely drifts so names stay close to their dots.
  const insets = [0, 0.05, 0.1, 0.02, 0.07, 0.12, 0.03, 0.08];
  const scale = wide ? W * 0.9 : W * 0.3;
  const leftDrift = 0.35;
  const xs = rows.map((_, i) => {
    const inset = insets[i % 8] * scale * (i % 2 === 0 ? leftDrift : 1);
    return i % 2 === 0 ? edge + inset : W - edge - inset;
  });
  const leftMax = Math.max(...insets.filter((_, i) => i % 2 === 0));
  const column = edge + leftMax * scale * leftDrift + half + 12;

  rows.forEach((row, i) => {
    const button = row.firstElementChild as HTMLElement | null;
    row.style.position = "absolute";
    row.style.maxWidth = "none";
    delete row.dataset.edge;
    if (!button) return;
    button.style.gap = "";
    button.style.paddingLeft = "";
    if (i % 2 === 0) {
      // Dot on the left lane; the gap lands the text on the column.
      const left = xs[i] - half - pad;
      row.dataset.side = "r";
      row.style.left = `${left}px`;
      row.style.right = "auto";
      row.style.maxWidth = `${W - left}px`;
      button.style.gap = `${column - (left + pad + dot)}px`;
    } else {
      // Dot on the right edge; the row spans from the card edge so the name
      // still starts on the column.
      row.dataset.side = "l";
      row.style.left = "0px";
      row.style.right = `${W - (xs[i] + half + pad)}px`;
      button.style.paddingLeft = `${column}px`;
    }
  });
  // Very narrow cards (320px): a right-turn name that wraps on the column
  // but fits on one line from the card edge starts at the edge instead.
  const lines = (row: HTMLElement) => {
    const name = row.querySelector<HTMLElement>(".path-name");
    if (!name) return 1;
    const height = parseFloat(getComputedStyle(name).lineHeight);
    return height
      ? Math.round(name.getBoundingClientRect().height / height)
      : 1;
  };
  rows.forEach((row) => {
    const button = row.firstElementChild as HTMLElement | null;
    if (!button || row.dataset.side !== "l" || lines(row) < 2) return;
    button.style.paddingLeft = "8px";
    if (lines(row) > 1) button.style.paddingLeft = `${column}px`;
    else row.dataset.edge = "true";
  });

  const heights = rows.map((row) => row.getBoundingClientRect().height);
  const ys: number[] = [];
  heights.forEach((h, i) => {
    ys[i] =
      i === 0
        ? h / 2 + top
        : ys[i - 1] + Math.max(minRow, (heights[i - 1] + h) / 2 + rowGap);
    rows[i].style.top = `${ys[i] - h / 2}px`;
  });
  const H = ys[ys.length - 1] + heights[heights.length - 1] / 2 + bottom;
  plot.style.height = `${H}px`;
  const points = xs.map((x, i) => [x, ys[i]]);

  // Lead in from the opposite edge above unit 1 and out below the last unit,
  // so the S runs past the card and fades instead of starting at a dot.
  const n = points.length;
  const step = n > 1 ? points[1][1] - points[0][1] : minRow;
  const ext = [
    [n > 1 ? points[1][0] : W - points[0][0], points[0][1] - step],
    ...points,
    [n > 1 ? points[n - 2][0] : W - points[n - 1][0], points[n - 1][1] + step],
  ];
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(ext[0][0])} ${f(ext[0][1])}`;
  for (let i = 0; i < ext.length - 1; i++) {
    const [x1, y1] = ext[i];
    const [x2, y2] = ext[i + 1];
    const t = (y2 - y1) * 0.72;
    d += ` C${f(x1)} ${f(y1 + t)} ${f(x2)} ${f(y2 - t)} ${f(x2)} ${f(y2)}`;
  }
  band?.setAttribute("d", d);
  hi?.setAttribute("d", d);
  const gradient = plot.querySelector(".path-fade-g");
  gradient?.setAttribute("y1", "0");
  gradient?.setAttribute("y2", `${H}`);
  const fade = Math.min(0.3, 30 / H);
  plot.querySelector(".path-f1")?.setAttribute("offset", `${fade}`);
  plot.querySelector(".path-f2")?.setAttribute("offset", `${1 - fade}`);
  const rect = plot.querySelector(".path-fade-r");
  rect?.setAttribute("x", `${-ribbon}`);
  rect?.setAttribute("y", "0");
  rect?.setAttribute("width", `${W + ribbon * 2}`);
  rect?.setAttribute("height", `${H}`);

  const selected = rows.findIndex(
    (row) => row.firstElementChild?.getAttribute("aria-current") === "true",
  );
  if (glow) {
    if (selected < 0) glow.setAttribute("r", "0");
    else {
      // The deeper part glides between units (CSS transition); the first
      // selection appears in place instead of sliding in from the corner.
      const appearing = (glow.getAttribute("r") ?? "0") === "0";
      if (appearing) glow.style.transition = "none";
      glow.setAttribute("r", wide ? "88" : "68");
      glow.style.setProperty("cx", `${points[selected][0]}px`);
      glow.style.setProperty("cy", `${points[selected][1]}px`);
      if (appearing) {
        void getComputedStyle(glow).getPropertyValue("cx");
        glow.style.transition = "";
      }
    }
  }
  plot.dataset.laid = "true";
  return { points };
}
