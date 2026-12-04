/**
 * P4 validator referee: atomic-a2ui's own `validate` (the verdict the page and `useA2UIStore().validate` give: the
 * @a2ui/agent payload checks over web_core plus atomic's project rules, A4F, A5-01) on each payload, and the
 * contract's componentRefMap (child reference fields per component type) that the Python topology check must equal.
 * Imports atomic-a2ui and its tooling entry by package name (their dist), so it skips when they are not built.
 * Usage: node apps/agent-server/tests/agreement/validator-referee.mjs <cases.json>   ([{ id, messages }])
 * Prints { refMap, functions, results: [{ id, valid, error }] }: `error` = the first problem, or null; `functions` =
 * the names of the catalog's functions (none: a call to one is an unknown function).
 */
import { readFileSync } from "node:fs";
import { importWithDom } from "./dom-stub.mjs";

const { validate } = await importWithDom("atomic-a2ui");
const { contract } = await importWithDom("atomic-a2ui/tooling");

const cases = JSON.parse(readFileSync(process.argv[2], "utf8"));
const results = cases.map(({ id, messages }) => {
  const result = validate(messages);
  return { id, valid: result.ok, error: result.ok ? null : (result.errors[0] ?? "invalid") };
});
const sorted = (set) => [...(set ?? [])].toSorted();
const refMap = Object.fromEntries(
  Object.entries(contract.componentRefMap)
    .map(([name, refs]) => [
      name,
      {
        single: sorted(refs.singleRefs),
        lists: sorted(refs.listRefs),
        nested: Object.fromEntries(
          Object.entries(refs.nestedRefs ?? {}).map(([key, keys]) => [key, sorted(keys)]),
        ),
      },
    ])
    .filter(([, refs]) => refs.single.length + refs.lists.length > 0),
);
process.stdout.write(
  JSON.stringify({ refMap, functions: [...contract.functions.keys()], results }),
);
