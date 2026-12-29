import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Play,
  Pause,
  RotateCcw,
  GitBranch,
  ChevronRight,
  CheckCircle2,
  CircleX,
  FileJson,
} from "lucide-react";
import { Run, labels, total, frame, money } from "./model";
import { Graph } from "./Graph";
import { Inspector } from "./Inspector";

const records: Run[][] = JSON.parse(
  document.getElementById("records")!.textContent!,
);
const guides = [
  "A customer approves one $5,000 payment. Follow the tool calls down to the amber node.",
  "The ledger changed. The client only saw a timeout, so it retried and reported success.",
  "Checking status avoids a second dispatch when the first posting is visible.",
  "Now the status index is stale. The same check returns zero and the client pays twice.",
  "Start earlier. The provider receives the same key on both calls and returns the original receipt.",
];
function Replay() {
  const [stage, setStage] = useState(1);
  const [scenario, setScenario] = useState(0);
  const [branch, setBranch] = useState(1);
  const [idx, setIndex] = useState(0);
  const [playing, play] = useState(false);
  const [paused, pause] = useState(false);
  const [pane, switchPane] = useState("Graph");
  const [event, setEvent] = useState(records[0][0].checkpoints[5]);
  const runs = records[scenario];
  const root = runs[0],
    child = runs[branch],
    active = runs[idx];
  function go(n: number) {
    pause(false);
    const s = n >= 3 ? 1 : 0,
      b = n === 4 ? 2 : 1,
      i = n >= 2 ? b : 0;
    const r = records[s][i];
    setStage(n);
    setScenario(s);
    setBranch(b);
    setIndex(i);
    setEvent(
      n === 0
        ? r.checkpoints[0]
        : n === 1
          ? r.checkpoints[5]
          : r.events.length - 2,
    );
    switchPane("Graph");
  }
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (stage === 4) play(false);
      else go(stage + 1);
    }, 5500);
    return () => clearTimeout(t);
  }, [stage, playing]);
  function select(r: Run, id: number) {
    play(false);
    pause(false);
    setIndex(runs.indexOf(r));
    setEvent(id);
  }
  function choose(i: number) {
    if (i) setBranch(i);
    select(runs[i], runs[i].events.length - 2);
    switchPane("Graph");
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(active, null, 2)], { type: "application/json" }),
    );
    link.download = active.scenario.id + "-" + active.config.policy + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const at =
    active.checkpoints.filter((x) => x <= event).at(-1) ??
    active.checkpoints[0];
  const state = frame(active, at).state;
  return (
    <>
      <header>
        <div className="brand">
          <img
            src={
              document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href
            }
            alt=""
          />
          Fork
        </div>
        <strong className="replayTitle">Trace replay</strong>
        <a href="https://fork-agent-debugger.vercel.app/watch.html">Watch demo</a>
        <a href="https://github.com/atharv2285/Fork">GitHub</a>
        <span className="push mode">
          <i />
          Recorded · Scripted
        </span>
        <button
          className="primary"
          onClick={() => {
            if (!playing && !paused) go(0);
            pause(playing);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause" : paused ? "Resume" : "Play tour"}
        </button>
      </header>
      <div className="mobile">
        {["Runs", "Graph", "Inspect"].map((x) => (
          <button
            key={x}
            className={x === pane ? "active" : ""}
            onClick={() => switchPane(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <main className={"work show" + pane}>
        <aside className="side">
          <div className="sidebody">
            <div className="eyebrow">Recorded scenario</div>
            <select
              style={{ marginTop: 10 }}
              value={scenario}
              onChange={(e) => {
                play(false);
                go(+e.target.value ? 3 : 1);
              }}
            >
              {records.map(([r], i) => (
                <option value={i} key={i}>
                  {r.scenario.title}
                </option>
              ))}
            </select>
            <p>{root.scenario.request}</p>
            <div className="tags">
              <span>Banking</span>
              <span>Scripted agent</span>
            </div>
          </div>
          <section>
            <div className="eyebrow">Recorded runs</div>
            {runs.map((r, i) => (
              <button
                key={r.id}
                className={"branch " + (i === idx ? "on" : "")}
                onClick={() => choose(i)}
              >
                <GitBranch className={i ? "green" : "purple"} />
                <span>
                  {i ? labels[r.config.policy] : "Baseline"}
                  <small>{total(r.state)}</small>
                </span>
                {r.grade.passed ? (
                  <CheckCircle2 className="green" />
                ) : (
                  <CircleX className="red" />
                )}
              </button>
            ))}
          </section>
          <section>
            <div className="eyebrow">Source</div>
            <p>
              Captured from the local simulator. Select any node to inspect its
              actual state. Run the Python app to create new branches.
            </p>
            <button className="outline" onClick={download}>
              <FileJson />
              Save trace
            </button>
          </section>
        </aside>
        <div className="center">
          <div className="subhead">
            <GitBranch />
            {idx ? labels[active.config.policy] : "Baseline"}
            <code className="push">Balance at #{at}</code>
            <strong className="green">{money(state.account!.balance)}</strong>
          </div>
          <Graph
            root={root}
            child={child}
            current={active}
            seq={event}
            select={select}
          />
          <div className="timeline">
            <div className="line">
              <button
                title="Restart"
                onClick={() => {
                  play(false);
                  go(0);
                }}
              >
                <RotateCcw />
              </button>
              {guides.map((g, i) => (
                <button
                  key={i}
                  className={i === stage ? "primary" : ""}
                  onClick={() => {
                    play(false);
                    go(i);
                  }}
                >
                  {i + 1}
                </button>
              ))}
              <button
                className="push"
                onClick={() => {
                  play(false);
                  go((stage + 1) % 5);
                }}
              >
                Next <ChevronRight />
              </button>
            </div>
            <p style={{ margin: "6px 8px" }}>{guides[stage]}</p>
          </div>
        </div>
        <Inspector key={active.id + event} r={active} seq={event} />
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Replay />);
