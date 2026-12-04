/**
 * Prints atomic-a2ui's composition demos (from its playground entry, the package dist) as
 * `[{ id, messages }]`, so the Python tests check the same demos the package ships.
 * Usage: node apps/agent-server/tests/agreement/atomic-demos.mjs <input.json, ignored>
 */
import { importWithDom } from "./dom-stub.mjs";

const { atomicKit } = await importWithDom("atomic-a2ui-playground");

process.stdout.write(
  JSON.stringify(atomicKit.compositionDemos.map(({ id, messages }) => ({ id, messages }))),
);
