/** Process helpers of the standalone proof: steps run on the project-local Node 22.16 (scripts/node22/run.mjs). */
import { ownerEnv, root, runner } from "../node22/run.mjs";

export { root };
/** The runner of the owner-flow phase: a clean env (`ownerEnv`) with `home` as HOME. */
export const ownerRunner = (home) => runner("standalone", ownerEnv(home));
export const { step, pnpm, node } = runner("standalone");
