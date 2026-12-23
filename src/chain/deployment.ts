/** The recorded Testnet deployments, rewritten by `npm run deploy:testnet`. */
import record from "../../deployments/testnet.json" with { type: "json" };

export const DEPLOYMENT = record;
export type DeploymentName = "teaching" | "shapes";
