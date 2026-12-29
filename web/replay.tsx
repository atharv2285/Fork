import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Github,
  Film,
  ChevronDown,
  ArrowUpRight,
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
const chapters = [
  "One invoice, one payment",
  "A timeout hides a successful payment",
  "Verify before retrying",
  "A stale lookup brings the bug back",
  "Reuse the same payment key",
];
const guides = [
  "A customer approves one $5,000 payment. Follow the tool calls down to the amber node.",
  "The agent retries after a timeout. The bank has already sent $5,000, so the retry pays the invoice twice.",
  "Checking status avoids a second dispatch when the first posting is visible.",
  "Now the status index is stale. The same check returns zero and the client pays twice.",
  "Start earlier. The provider receives the same key on both calls and returns the original receipt.",
];
function Replay() {
  const [stage, setStage] = useState(1);
  const [scenario, setScenario] = useState(0);
  const [branch, setBranch] = useState(1);
  const [idx, setIndex] = useState(0);
  const [manual, setManual] = useState(false);
  const [playing, play] = useState(false);
  const [paused, pause] = useState(false);
  const [pane, switchPane] = useState("Graph");
  const [event, setEvent] = useState(records[0][0].checkpoints[5]);
  const runs = records[scenario];
  const root = runs[0],
    child = runs[branch],
    active = runs[idx];
  function go(n: number) {
    setManual(false);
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
    setManual(true);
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
    <div className="replay">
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
        <span className="replayTitle">Agent trace debugger</span>
        <nav className="push">
          <a href="https://fork-agent-debugger.vercel.app/watch.html">
            <Film />
            Watch demo
          </a>
          <a href="https://github.com/atharv2285/Fork">
            <Github />
            GitHub
            <ArrowUpRight />
          </a>
        </nav>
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
            <div className="scenario">
              <h1>{root.scenario.title}</h1>
              <ChevronDown />
              <select
                aria-label="Choose scenario"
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
            </div>
            <p>{root.scenario.request}</p>
            <div className="tags">
              <span>Banking</span>
              <span>Scripted replay</span>
            </div>
          </div>
          <section>
            <div className="eyebrow">
              Recorded runs <span>{runs.length}</span>
            </div>
            {runs.map((r, i) => (
              <button
                key={r.id}
                aria-pressed={i === idx}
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
          <section className="source">
            <p>
              Explore recorded simulator runs here.{" "}
              <a href="https://github.com/atharv2285/Fork#run-locally">
                Run Fork locally
              </a>{" "}
              to create branches.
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
            compact
            root={root}
            child={child}
            current={active}
            seq={event}
            select={(r, id) => {
              select(r, id);
              if (window.matchMedia("(max-width: 900px)").matches)
                switchPane("Inspect");
            }}
          />
        </div>
        <Inspector key={active.id + event} r={active} seq={event} />
      </main>
      <footer className="tour">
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
        <div className="narration" aria-live="polite">
          <strong>
            {manual
              ? (idx ? labels[active.config.policy] : "Baseline") +
                " · " +
                total(active.state)
              : chapters[stage]}
          </strong>
          <p>
            {manual
              ? (active.grade.passed
                  ? "All checks passed."
                  : active.grade.failed.length + " checks failed.") +
                " Select a call to inspect its result or play the guided tour."
              : guides[stage]}
          </p>
        </div>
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
              title={g}
              aria-current={!manual && i === stage ? "step" : undefined}
              className={!manual && i === stage ? "primary" : ""}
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
              go(manual ? 0 : (stage + 1) % 5);
            }}
          >
            Next <ChevronRight />
          </button>
        </div>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Replay />);
