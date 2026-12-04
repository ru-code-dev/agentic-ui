/**
 * atomic-a2ui's own oxlint JS plugin (`jsPlugins` in .oxlintrc.json): every public name is listed explicitly, so
 * `export * from` and `export * as` are errors (`import * as` is the built-in `import/no-namespace`); an effect
 * callback has a block body, so it can only return a cleanup on purpose. Proof: tests/lint/rules.test.ts.
 */
const noExportStar = {
  meta: {
    type: "problem",
    docs: { description: "Disallow `export * from` and `export * as`." },
    schema: [],
  },
  create(context) {
    return {
      ExportAllDeclaration(node) {
        const source = node.source.value;
        context.report({
          node,
          message:
            node.exported === null
              ? `\`export * from "${source}"\` hides the public API; re-export names explicitly: \`export { A, type B } from "${source}"\`.`
              : `\`export * as ${node.exported.name ?? node.exported.value}\` re-exports a namespace; export the names explicitly.`,
        });
      },
    };
  },
};

const EFFECTS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"]);
const calleeName = (callee) =>
  callee.type === "Identifier"
    ? callee.name
    : callee.type === "MemberExpression" && !callee.computed
      ? callee.property.name
      : undefined;

/**
 * `useEffect(() => end.current?.scrollIntoView())` returns what the expression returns; React
 * calls a returned value as the cleanup, and browsers whose scroll methods return a Promise crash the
 * app ("destroy is not a function"). Only a block body (which returns a cleanup explicitly) is allowed.
 */
const effectBlockBody = {
  meta: {
    type: "problem",
    docs: { description: "Effect callbacks need a block body." },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const name = calleeName(node.callee);
        const [effect] = node.arguments;
        if (!EFFECTS.has(name) || effect?.type !== "ArrowFunctionExpression") return;
        if (effect.body.type === "BlockStatement") return;
        context.report({
          node: effect,
          message: `\`${name}(() => expression)\` returns the expression's value, and React calls it as the cleanup (a Promise crashes the app); use a block body: \`${name}(() => { ... })\`.`,
        });
      },
    };
  },
};

export default {
  meta: { name: "atomic" },
  rules: {
    "no-export-star": noExportStar,
    "effect-block-body": effectBlockBody,
  },
};
