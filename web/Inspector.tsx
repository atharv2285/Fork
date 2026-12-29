import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CircleX,
  GitFork,
  Braces,
  ArrowRight,
} from "lucide-react";
import { Run, frame, fmt, money, total } from "./model";
export const Json = ({ value }: { value: unknown }) => (
  <pre>{JSON.stringify(value, null, 2)}</pre>
);
export function Checks({ run }: { run: Run }) {
  return (
    <>
      {Object.entries(run.grade.checks)
        .sort((a, b) => Number(a[1]) - Number(b[1]))
        .map(([name, ok]) => (
          <div className={"check " + (ok ? "" : "red")} key={name}>
            {ok ? <Check className="green" /> : <CircleX />}
            {fmt(name)}
          </div>
        ))}
    </>
  );
}
export function Inspector({
  r,
  seq,
  fork,
}: {
  r: Run;
  seq: number;
  fork?: () => void;
}) {
  const [tab, setTab] = useState("Details");
  const e = r.events[seq];
  const end = e.kind === "evaluation";
  const cp = r.checkpoints.filter((x) => x <= seq).at(-1);
  const idx = r.checkpoints.indexOf(cp!);
  const group = r.events.slice(r.checkpoints[idx - 1] ?? 0, seq + 1);
  const call = cp !== undefined ? frame(r, cp).calls.at(-1) : undefined;
  const fault = group.find((x) => x.kind === "fault")?.data.fault;
  const changes = group.find((x) => x.kind === "mutation")?.data.changes;
  const a = changes?.account as
    | { before: { balance: number }; after: { balance: number } }
    | undefined;
  const snapshot = cp !== undefined ? frame(r, cp).state : r.initial;
  const reply = r.events.filter((x) => x.kind === "assistant").at(-1)
    ?.data.text;
  return (
    <aside className="inspector">
      <div className="subhead">
        <Braces /> Inspector{" "}
        <code className="push">#{String(seq).padStart(3, "0")}</code>
      </div>
      <div className="tabs">
        {["Details", "State", "Checks"].map((t) => (
          <button
            key={t}
            className={t === tab ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="scroll">
        {tab === "Checks" ? (
          <>
            <h3>Final evaluation</h3>
            <Checks run={r} />
          </>
        ) : tab === "State" ? (
          <>
            <h3>Snapshot · {total(snapshot)}</h3>
            <Json value={snapshot} />
          </>
        ) : end ? (
          <>
            <h3>Assistant response</h3>
            <p>{reply}</p>
            <h3>Final state · {total(r.state)}</h3>
            <Checks run={r} />
          </>
        ) : e.kind !== "checkpoint" ? (
          <>
            <h3>{fmt(e.kind)}</h3>
            <Json value={e.data} />
          </>
        ) : !call ? (
          <>
            <h3>Customer request</h3>
            <p>{r.scenario.request}</p>
            <h3>Initial environment</h3>
            <Json value={r.initial} />
          </>
        ) : (
          <>
            <div className="eyebrow">Tool call · {call.ms} ms</div>
            <h2>{call.name}</h2>
            {fault && (
              <div className="warn">
                <strong>
                  <AlertTriangle />
                  {fmt(fault.kind)}
                </strong>
                {fault.kind === "timeout_after_commit" && (
                  <p>
                    The simulator committed the write. The agent received only a
                    timeout.
                  </p>
                )}
              </div>
            )}
            {a && (
              <>
                <h3>Account balance</h3>
                <div className="balance">
                  {money(a.before.balance)} <ArrowRight />{" "}
                  <b>{money(a.after.balance)}</b>
                </div>
              </>
            )}
            <h3>Request arguments</h3>
            <Json value={call.args} />
            <h3>Tool response</h3>
            <Json value={call.result} />
            {changes && (
              <details>
                <summary>Environment changes</summary>
                <Json value={changes} />
              </details>
            )}
            <details>
              <summary>Recorded events</summary>
              <Json value={group.filter((x) => x.kind !== "checkpoint")} />
            </details>
          </>
        )}
      </div>
      {fork && (
        <footer>
          <button
            className="primary full"
            disabled={cp === undefined}
            onClick={fork}
          >
            <GitFork />
            Fork from checkpoint {cp}
          </button>
        </footer>
      )}
    </aside>
  );
}
