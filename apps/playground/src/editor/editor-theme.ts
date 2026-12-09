import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

type Mode = "light" | "dark";

/** The palette of each mode: GitHub dark (the Shiki theme of dark kits) and GitHub light. */
const PALETTE = {
  dark: {
    text: "#e6edf3",
    gutter: "#52525b",
    activeGutter: "#a1a1aa",
    activeLine: "rgba(255,255,255,0.03)",
    bracket: "rgba(255,255,255,0.08)",
    tooltip: "#18181b",
    tooltipBorder: "rgba(255,255,255,0.1)",
    tooltipText: "#e4e4e7",
    panel: "#111113",
    squiggle: "#f87171",
    property: "#79c0ff",
    string: "#a5d6ff",
    number: "#ffa657",
    keyword: "#ff7b72",
    punctuation: "#8b949e",
  },
  light: {
    text: "#1f2328",
    gutter: "#a1a1aa",
    activeGutter: "#52525b",
    activeLine: "rgba(0,0,0,0.04)",
    bracket: "rgba(0,0,0,0.08)",
    tooltip: "#ffffff",
    tooltipBorder: "rgba(0,0,0,0.12)",
    tooltipText: "#27272a",
    panel: "#f4f4f6",
    squiggle: "#dc2626",
    property: "#0550ae",
    string: "#0a3069",
    number: "#953800",
    keyword: "#cf222e",
    punctuation: "#57606a",
  },
} as const;

/** CodeMirror theme matching the playground shell of the kit's mode and the Shiki palette of that mode. */
export const editorTheme = (mode: Mode) => {
  const color = PALETTE[mode];
  return [
    EditorView.theme(
      {
        "&": {
          height: "100%",
          backgroundColor: "transparent",
          color: color.text,
          fontSize: "12.5px",
        },
        ".cm-scroller": {
          fontFamily: "var(--font-mono)",
          lineHeight: "1.6",
        },
        ".cm-content": { padding: "12px 0", caretColor: color.text },
        ".cm-gutters": {
          backgroundColor: "transparent",
          color: color.gutter,
          border: "none",
          paddingLeft: "8px",
        },
        ".cm-activeLineGutter": { backgroundColor: "transparent", color: color.activeGutter },
        ".cm-activeLine": { backgroundColor: color.activeLine },
        ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
          backgroundColor: "rgba(56,139,253,0.25) !important",
        },
        ".cm-cursor": { borderLeftColor: color.text },
        ".cm-matchingBracket": { backgroundColor: color.bracket, outline: "none" },
        ".cm-foldGutter .cm-gutterElement": { color: color.gutter },
        ".cm-lintRange-error": {
          backgroundImage: "none",
          textDecoration: `underline wavy ${color.squiggle}`,
          textUnderlineOffset: "3px",
        },
        ".cm-diagnostic": { fontFamily: "var(--font-sans)", fontSize: "12px" },
        ".cm-tooltip": {
          backgroundColor: color.tooltip,
          border: `1px solid ${color.tooltipBorder}`,
          borderRadius: "8px",
          color: color.tooltipText,
        },
        ".cm-panels": { backgroundColor: color.panel, color: color.tooltipText },
      },
      { dark: mode === "dark" },
    ),
    syntaxHighlighting(
      HighlightStyle.define([
        { tag: tags.propertyName, color: color.property },
        { tag: tags.string, color: color.string },
        { tag: tags.number, color: color.number },
        { tag: [tags.bool, tags.null], color: color.keyword },
        {
          tag: [tags.brace, tags.squareBracket, tags.separator, tags.punctuation],
          color: color.punctuation,
        },
      ]),
    ),
  ];
};
