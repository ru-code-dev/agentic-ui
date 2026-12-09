/**
 * atomic-a2ui's own oxlint JS plugin (`jsPlugins` in .oxlintrc.json): every public name is listed explicitly, so
 * `export * from` and `export * as` are errors (`import * as` is the built-in `import/no-namespace`); an effect
 * callback has a block body, so it can only return a cleanup on purpose; a component's `component.tsx` imports its
 * `schema.ts` as a type only (the generated registry pairs the two, so no component file reaches a schema module at
 * runtime); `src/styles/` (the CSS mapping of the style props) is reached only from `src/components/**`, never from
 * atomic's core (`src/contract`, `src/validation`, `src/render`, `src/index.ts`, `src/validate.ts`, `scripts/`), so
 * the folder can be replaced or deleted with the components. Proof: tests/lint/rules.test.ts.
 */
import { posix, relative, sep } from "node:path";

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

const SCHEMA = /(^|\/)schema(\.ts)?$/;

/** In `src/components/<folder>/component.tsx` the schema is a type: `import type schema from "./schema.ts"`. */
const schemaTypeOnly = {
  meta: {
    type: "problem",
    docs: { description: "A component file imports its schema as a type only." },
    schema: [],
  },
  create(context) {
    if (!/(^|\/)src\/components\/[^/]+\/component\.tsx$/.test(context.filename)) return {};
    return {
      ImportDeclaration(node) {
        if (!SCHEMA.test(node.source.value) || node.importKind === "type") return;
        if (
          node.specifiers.length > 0 &&
          node.specifiers.every((specifier) => specifier.importKind === "type")
        )
          return;
        context.report({
          node,
          message: `a component imports its schema as a type only (\`import type schema from "${node.source.value}"\`): the generated registry pairs the schema and the component at runtime.`,
        });
      },
    };
  },
};

const CORE = /^(src|scripts)\//;
const EXEMPT = /^(tests|src\/(components|styles))\//;
const STYLES = "src/styles";

/** The linted file's path inside the linted folder (`src/contract/style.ts`), never the folders above it. */
const insideFolder = (context) => relative(context.cwd, context.filename).split(sep).join("/");

/** Whether a relative import source, read from `file`, names `src/styles` or a file in it (`"../styles"`, `"../styles/css.ts"`); a package path or another `styles/` folder is not it. */
const reachesStyles = (file, source) => {
  if (!source.startsWith(".")) return false;
  const target = posix.normalize(posix.join(posix.dirname(file), source));
  return target === STYLES || target.startsWith(`${STYLES}/`);
};

/** Only `src/components/**` (and tests) import `src/styles/`: the core and the scripts never do. */
const stylesInComponentsOnly = {
  meta: {
    type: "problem",
    docs: { description: "atomic's core never imports src/styles/." },
    schema: [],
  },
  create(context) {
    const file = insideFolder(context);
    if (!CORE.test(file) || EXEMPT.test(file)) return {};
    const check = (node) => {
      const source = node.source?.type === "Literal" ? node.source.value : undefined;
      if (typeof source !== "string" || !reachesStyles(file, source)) return;
      context.report({
        node,
        message: `\`${source}\`: atomic's core never imports src/styles/ (the CSS mapping only the components use); only src/components/** and tests may.`,
      });
    };
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};

export default {
  meta: { name: "atomic" },
  rules: {
    "no-export-star": noExportStar,
    "effect-block-body": effectBlockBody,
    "schema-type-only": schemaTypeOnly,
    "styles-in-components-only": stylesInComponentsOnly,
  },
};
