import { issuePass, currentPeriod } from "./pass";
import { get } from "./store";
import { PLANS, PlanId } from "./config";

/** What the browser gets after a purchase or restore. */
export async function passResponse(paymentId: string, plan: PlanId, paidAtSeconds: number) {
  const pass = issuePass(paymentId, plan, paidAtSeconds * 1000);
  const period = currentPeriod(pass);
  const used = await get(period.key);
  return {
    token: pass.token,
    plan,
    exp: pass.exp,
    left: Math.max(0, PLANS[plan].runsPerPeriod - used),
    resetsAt: period.resetsAt,
    paymentId,
  };
}
