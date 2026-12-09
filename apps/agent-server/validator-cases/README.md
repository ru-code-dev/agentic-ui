# validator-cases (SV-C23 / SV-C28 hand-over)

Generated, do not edit: `cases.json` holds chats of A2UI replies for the atomic-a2ui contract with the expected
verdict of every reply. A production server validates statefully (SV-C28, a REQUIREMENT): it keeps each chat's
surfaces (components + data model per surfaceId, deletes applied) after every valid reply and checks every new reply
merged into a copy of them. So each case is one chat that starts EMPTY: `steps[]` are its replies in order, each
checked against the surfaces of the earlier valid steps; an invalid step leaves the state as it was.

- `steps[].expected.valid`: the verdict of atomic's own chat surfaces (`atomic-a2ui`, `@a2ui/agent` `RendererState` over
  web_core's `MessageProcessor` plus the project rules of `handover/README.md` step 3–5);
  `nodeError` its error; `pythonErrors` every problem the reference Python validator
  (`apps/agent-server/src/agentic_ui_server/validation/`) reports. A conforming production validator gives the
  same `valid` verdict for every step of every case.
- Cases: every example of `packages/atomic-a2ui-playground/src/demos/` (`compositions/`, `components/`; a follow-up
  example comes after the composition that creates its surface, so it is step 2), per mutation of
  `apps/agent-server/tests/agreement/mutate.py` its two smallest broken variants (as chats the same way), and the
  multi-turn scenarios of `tests/agreement/sequences.py` (`mutation: "multi-turn"`: create → update → action → update
  → delete, delete-then-create, update after delete, unknown surface, data-model writes, bound values, depth 50/51).
- Regenerate (after a contract change): `pnpm run handover` (`scripts/server-artifacts.mjs handover` runs
  `cd apps/agent-server && python3.13 -m tests.agreement.validator_cases --write`, then the hand-over bundle copies
  this folder; it needs a Python 3.13 and a built tree; `pnpm build` itself runs no referee).
- Verification: `tests/agreement/test_validator_agreement.py` (root `pnpm run check:server-agreement`, part of
  `pnpm check`) holds the Python validator to Node's verdicts on the same corpus; `tests/agreement/test_surface_agreement.py`
  checks the full corpus, the scenarios and seeded follow-up fuzzing step by step against the referee (atomic's chat surfaces).
