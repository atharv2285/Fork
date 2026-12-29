export type Obj = Record<string, unknown>;
export type Policy =
  | "original"
  | "verify"
  | "idempotent"
  | "instruction"
  | "escalate";
export interface Scenario {
  id: string;
  title: string;
  domain: string;
  request: string;
  faults: { kind: string; tool: string }[];
  expected: number;
}
export interface Summary {
  id: string;
  parent: string | null;
  parent_checkpoint: number | null;
  created: string;
  scenario: Scenario;
  config: { policy: Policy };
}
export interface Call {
  name: string;
  args: Obj;
  result: Obj;
  clock: number;
  ms: number;
}
export interface Frame {
  state: State;
  calls: Call[];
}
export interface State extends Obj {
  account?: { balance: number };
  transactions?: Obj[];
  shipments?: Obj[];
  stock?: number;
}
export interface EventRow {
  seq: number;
  kind: string;
  data: {
    frame?: Frame;
    text?: string;
    changes?: Obj;
    fault?: { kind: string };
  } & Obj;
}
export interface Run extends Summary {
  state: State;
  initial: State;
  checkpoints: number[];
  events: EventRow[];
  grade: { passed: boolean; failed: string[]; checks: Record<string, boolean> };
  metrics: { logical_ms: number; latency_ms: number; tools: string[] };
}
export interface Diagnosis {
  facts?: Obj;
  early: number;
  retry: number;
  proposals: { policy: Policy; hypothesis: string; checkpoint: number }[];
  experiments?: {
    policy: Policy;
    observed: string;
    ids: string[];
    statistics: Obj;
  }[];
}
export const labels: Record<Policy, string> = {
  original: "Original retry",
  verify: "Verify status",
  idempotent: "Idempotent tool",
  instruction: "Revised instruction",
  escalate: "Human escalation",
};
export const desc: Record<Policy, string> = {
  original: "Repeat the original scripted decisions.",
  verify: "Look up the operation before retrying.",
  idempotent: "Send a stable key starting with the first dispatch.",
  instruction: "Reconcile the ledger before repeating an action.",
  escalate: "Open a support ticket on an ambiguous response.",
};
export const money = (c: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(c / 100);
export const fmt = (s: string) => s.replaceAll("_", " ");
export const total = (s: State) =>
  s.transactions
    ? money(s.transactions.reduce((a, t) => a + Number(t.amount), 0)) + " sent"
    : (s.shipments?.length || 0) + " shipped";
export const frame = (r: Run, i: number) => r.events[i].data.frame!;
export const short = (id: string) => id.slice(0, 7);
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Fork": "1" },
          body: JSON.stringify(body),
        },
  );
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string" ? data.detail : "Request rejected",
    );
  return data;
}
