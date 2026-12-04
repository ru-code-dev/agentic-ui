export interface DesignProbe {
  readonly fontSizes: readonly number[];
  readonly fontWeights: readonly number[];
  readonly spacings: readonly number[];
  readonly loudBorders: readonly string[];
  readonly foreignIcons: readonly string[];
  readonly icons: number;
}

/** Runs in the page: the playground chrome only, without what `excluded` (a selector) matches: the kit's previews, the code editor, highlighted code. */
export function probeDesign(excluded: string): DesignProbe {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) throw new Error("no 2d canvas");
  const rgba = (css: string) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "#000";
    context.fillStyle = css;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate serialises probeDesign alone, so its helpers must live inside it
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const page = rgba(getComputedStyle(document.body).backgroundColor);
  /** WCAG luminance of `css` painted over the page background. */
  const luminance = (css: string) => {
    const { r, g, b, a } = rgba(css);
    const mix = (fg: number, bg: number) => linear(a * fg + (1 - a) * bg);
    return 0.2126 * mix(r, page.r) + 0.7152 * mix(g, page.g) + 0.0722 * mix(b, page.b);
  };
  const pageLuminance = luminance(getComputedStyle(document.body).backgroundColor);
  const sizes = new Set<number>();
  const weights = new Set<number>();
  const spacings = new Set<number>();
  const loudBorders: string[] = [];
  const foreignIcons: string[] = [];
  let icons = 0;
  for (const element of document.querySelectorAll("body *")) {
    if (element.closest(excluded) !== null) continue;
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    if (style.display === "none" || style.visibility !== "visible" || box.width * box.height === 0)
      continue;
    if ([...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim())) {
      sizes.add(Number.parseFloat(style.fontSize));
      weights.add(Number(style.fontWeight));
    }
    for (const value of [
      style.paddingTop,
      style.paddingRight,
      style.paddingBottom,
      style.paddingLeft,
    ])
      if (Number.parseFloat(value) > 0) spacings.add(Number.parseFloat(value));
    for (const value of [style.rowGap, style.columnGap])
      if (value.endsWith("px") && Number.parseFloat(value) > 0)
        spacings.add(Number.parseFloat(value));
    const border = style.borderTopColor;
    const bordered = Number.parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== "none";
    if (bordered && rgba(border).a > 0 && border !== style.backgroundColor) {
      const ratio =
        (Math.max(luminance(border), pageLuminance) + 0.05) /
        (Math.min(luminance(border), pageLuminance) + 0.05);
      if (ratio > 2)
        loudBorders.push(`${element.tagName} ${element.getAttribute("class")} ${border} ${ratio}`);
    }
    if (element.tagName.toLowerCase() === "svg") {
      icons += 1;
      if (!element.classList.contains("lucide"))
        foreignIcons.push(`svg in ${element.parentElement?.getAttribute("class") ?? "?"}`);
    }
  }
  return {
    fontSizes: [...sizes].toSorted((a, b) => a - b),
    fontWeights: [...weights].toSorted((a, b) => a - b),
    spacings: [...spacings].toSorted((a, b) => a - b),
    loudBorders,
    foreignIcons,
    icons,
  };
}
