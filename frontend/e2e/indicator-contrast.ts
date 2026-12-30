// Runs in the browser so light-dark(), color-mix() and alpha are all resolved.
export function measureIndicatorContrast(indicators: Element[]) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("색 대비 계산에 캔버스가 필요해요");

  const paint = (color: string) => {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
  };

  const pixel = () =>
    Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);

  function luminance(rgb: number[]) {
    const [r, g, b] = rgb.map((value) => {
      const n = value / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function ratio(first: number[], second: number[]) {
    const a = luminance(first);
    const b = luminance(second);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  return indicators.map((indicator) => {
    const track = indicator.closest(".astryx-progress-bar-track");
    const surface = (track ?? indicator).parentElement;
    const layers: string[] = [];
    for (let ancestor = surface; ancestor; ancestor = ancestor.parentElement) {
      layers.push(getComputedStyle(ancestor).backgroundColor);
    }
    paint("white");
    layers.reverse().forEach(paint);
    const background = pixel();
    if (track) paint(getComputedStyle(track).backgroundColor);
    const trackColor = pixel();
    paint(getComputedStyle(indicator).backgroundColor);
    const fill = pixel();
    return {
      kind:
        indicator.getAttribute("data-variant") ??
        indicator
          .closest("[data-concept-color]")
          ?.getAttribute("data-concept-color"),
      fill,
      backgroundContrast: ratio(fill, background),
      trackContrast: track ? ratio(fill, trackColor) : null,
    };
  });
}

// Text color against the element's own painted background (ancestors first).
export function measureTextContrast(elements: Element[]) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("색 대비 계산에 캔버스가 필요해요");

  const paint = (color: string) => {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
  };

  const pixel = () =>
    Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);

  function luminance(rgb: number[]) {
    const [r, g, b] = rgb.map((value) => {
      const n = value / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  return elements.map((element) => {
    const layers: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement)
      layers.push(getComputedStyle(node).backgroundColor);
    paint("white");
    layers.reverse().forEach(paint);
    const background = pixel();
    paint(getComputedStyle(element).color);
    const text = pixel();
    const a = luminance(text);
    const b = luminance(background);
    return {
      text,
      background,
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    };
  });
}
