import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

export const ENTRIES = [
  "src/index.ts",
  "src/validate.ts",
  "scripts/tooling.ts",
  "scripts/raw-text.ts",
];

export interface PublicName {
  readonly file: string;
  readonly name: string;
}

const parse = (file: string): ts.SourceFile =>
  ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.ESNext,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

const isExported = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);

const declaredNames = (statement: ts.Statement): string[] =>
  ts.isVariableStatement(statement)
    ? statement.declarationList.declarations.map((declaration) => declaration.name.getText())
    : "name" in statement && statement.name !== undefined
      ? [(statement.name as ts.Identifier).text]
      : [];

export function publicNames(root: string): PublicName[] {
  return ENTRIES.flatMap((entry) => {
    const file = join(root, entry);
    return parse(file).statements.flatMap((statement): PublicName[] => {
      if (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined) {
        const target = join(dirname(file), (statement.moduleSpecifier as ts.StringLiteral).text);
        const clause = statement.exportClause as ts.NamedExports;
        return clause.elements.map((element) => ({
          file: target,
          name: (element.propertyName ?? element.name).text,
        }));
      }
      return isExported(statement) ? declaredNames(statement).map((name) => ({ file, name })) : [];
    });
  });
}

export const declarationOf = ({ file, name }: PublicName): ts.Statement => {
  const found = parse(file).statements.find(
    (statement) => isExported(statement) && declaredNames(statement).includes(name),
  );
  if (found === undefined) throw new Error(`${file}: no exported declaration named ${name}`);
  return found;
};

const functionOf = (statement: ts.Statement): ts.SignatureDeclaration | undefined => {
  if (ts.isFunctionDeclaration(statement)) return statement;
  const init = ts.isVariableStatement(statement)
    ? statement.declarationList.declarations[0]?.initializer
    : undefined;
  return init !== undefined && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))
    ? init
    : undefined;
};

const parametersOf = (statement: ts.Statement): readonly ts.ParameterDeclaration[] =>
  functionOf(statement)?.parameters ?? [];

export const isFunction = (statement: ts.Statement): boolean => functionOf(statement) !== undefined;

export function jsdocOf(statement: ts.Statement): string | undefined {
  const text = statement.getSourceFile().text;
  const ranges = ts.getLeadingCommentRanges(text, statement.getFullStart()) ?? [];
  const block = ranges.findLast((range) => text.startsWith("/**", range.pos));
  return block === undefined ? undefined : text.slice(block.pos, block.end);
}

/** Problems of one public export's JSDoc: missing, no description, a function without `@param` per parameter or `@returns`. */
export function jsdocProblems(statement: ts.Statement): string[] {
  const doc = jsdocOf(statement);
  if (doc === undefined) return ["has no JSDoc"];
  const lines = doc.split("\n").map((line) => line.replace(/^\s*(\/\*\*|\*\/|\*)\s?/, "").trim());
  const problems = lines.some((line) => line !== "" && !line.startsWith("@"))
    ? []
    : ["has no description"];
  if (!isFunction(statement)) return problems;
  const params = parametersOf(statement);
  const documented = lines.filter((line) => line.startsWith("@param")).length;
  for (const parameter of params) {
    const name = parameter.name.getText();
    if (
      ts.isIdentifier(parameter.name) &&
      !lines.some((line) => line.startsWith(`@param ${name} `))
    )
      problems.push(`has no @param ${name}`);
  }
  if (params.some((parameter) => !ts.isIdentifier(parameter.name)) && documented < params.length)
    problems.push("documents fewer @param than the function has parameters");
  if (!lines.some((line) => line.startsWith("@returns"))) problems.push("has no @returns");
  return problems;
}

/** Every comment of `file` as `{ line, text, jsdoc }`. */
export function commentsOf(file: string): { line: number; jsdoc: boolean; pos: number }[] {
  const source = parse(file);
  const found = new Map<number, { line: number; jsdoc: boolean; pos: number }>();
  const note = (ranges: readonly ts.CommentRange[] | undefined) =>
    ranges?.forEach((range) =>
      found.set(range.pos, {
        pos: range.pos,
        jsdoc: source.text.startsWith("/**", range.pos),
        line: source.getLineAndCharacterOfPosition(range.pos).line + 1,
      }),
    );
  const visit = (node: ts.Node): void => {
    note(ts.getLeadingCommentRanges(source.text, node.getFullStart()));
    note(ts.getTrailingCommentRanges(source.text, node.getEnd()));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...found.values()].toSorted((a, b) => a.pos - b.pos);
}

/** The text range `[start, end)` of each public declaration of `file`, JSDoc included. */
export function publicRanges(file: string, names: readonly string[]): [number, number][] {
  return parse(file)
    .statements.filter(
      (statement) =>
        isExported(statement) && declaredNames(statement).some((name) => names.includes(name)),
    )
    .map((statement): [number, number] => [statement.getFullStart(), statement.getEnd()]);
}
