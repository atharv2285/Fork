import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Clock3,
  Download,
  FileJson,
  FlaskConical,
  GitBranch,
  GitCompare,
  GitFork,
  History,
  Layers,
  List,
  Network,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import {
  api,
  Run,
  Diagnosis,
  Summary,
  Scenario,
  frame,
  fmt,
  labels,
  Policy,
  desc,
  total,
  short,
  Obj,
} from "./model";
import { Graph } from "./Graph";
import { Inspector, Json } from "./Inspector";
import "./style.css";

const Brand = () => (
  <a className="brand" href="#home">
    <img alt="" src="/static/mark.svg" />
    Fork
  </a>
);
const status = (r: Run) =>
  r.grade.passed ? (
    <CheckCircle2 className="green" />
  ) : (
    <CircleX className="red" />
  );
const path = (r: Run) => "runs/" + r.id;
function focus(r: Run) {
  const fault = r.events.find((e) => e.kind === "fault");
  return fault
    ? r.checkpoints.find((x) => x > fault.seq)!
    : r.events.length - 2;
}
function App() {
  const [catalog, setCatalog] = useState<Scenario[]>([]),
    [history, setHistory] = useState<Summary[]>([]);
  const [r, setRun] = useState<Run>(),
    [parent, setParent] = useState<Run>(),
    [child, setChild] = useState<Run>();
  const [seq, setSeq] = useState(0),
    [playing, play] = useState(false),
    [log, setLog] = useState(false);
  const [modal, show] = useState(""),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false);
  const [filter, search] = useState(""),
    [policy, choose] = useState<Policy>("verify"),
    [point, change] = useState(0);
  const [diagnosis, setDiagnosis] = useState<Diagnosis>(),
    [accepted, accept] = useState<Policy[]>([]);
  const [comp, setComp] = useState<(Run & { diff: Obj })[]>([]);
  const [home, landing] = useState(location.hash === "#home");
  const [pane, switchPane] = useState("Graph");
  function task(fn: () => Promise<void>) {
    error("");
    setBusy(true);
    play(false);
    fn()
      .catch((e) => error(e.message))
      .finally(() => setBusy(false));
  }
  function select(run: Run, i: number) {
    play(false);
    setRun(run);
    setSeq(i);
  }
  async function refresh() {
    const h = await api<Summary[]>("history");
    setHistory(h);
    return h;
  }
  async function load(run: Run, initial = false) {
    const h = await refresh();
    const root = run.parent ? await api<Run>("runs/" + run.parent) : run;
    const prior = h.find((x) => x.parent === run.id);
    const other = run.parent
      ? run
      : prior
        ? await api<Run>("runs/" + prior.id)
        : undefined;
    setParent(root);
    setChild(other);
    select(run, run.parent ? run.events.length - 2 : focus(run));
    show("");
    switchPane("Graph");
    setLog(false);
    if (initial) location.hash = "debug";
  }
  function start(id: string) {
    task(async () => {
      await load(await api<Run>("run/" + id, {}), true);
    });
  }
  useEffect(() => {
    const onHash = () => landing(location.hash === "#home");
    window.addEventListener("hashchange", onHash);
    task(async () => {
      setCatalog(await api("library"));
      const h = await refresh();
      let first = h.find(
        (x) =>
          x.scenario.id === "double-debit" &&
          !x.parent &&
          x.config.policy === "original",
      );
      const run = first
        ? await api<Run>("runs/" + first.id)
        : await api<Run>("run/double-debit", {});
      if (!h.some((x) => x.parent === run.id))
        await api(path(run) + "/branch", {
          checkpoint: focus(run),
          policy: "verify",
        });
      await load(run);
    });
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (!r || !playing) return;
    const next = [...r.checkpoints, r.events.length - 2].find((s) => s > seq);
    if (!next) {
      play(false);
      return;
    }
    const t = setTimeout(() => setSeq(next), 700);
    return () => clearTimeout(t);
  }, [playing, r, seq]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") show("");
      if (
        !r ||
        modal ||
        home ||
        ["INPUT", "BUTTON", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        select(
          r,
          Math.min(
            r.events.length - 1,
            Math.max(0, seq + (e.key === "ArrowLeft" ? -1 : 1)),
          ),
        );
      }
      if (e.key === " ") {
        e.preventDefault();
        play(!playing);
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  if (!r || !parent)
    return (
      <div className="loading">
        <Brand />
        {err || "Opening the local simulator…"}
      </div>
    );
  const run = r;
  const root = parent;
  const branches = history.filter((x) => x.parent === root.id);
  const cp =
    run.checkpoints.filter((x) => x <= seq).at(-1) ?? run.checkpoints[0];
  const open = (id: string) =>
    task(async () => load(await api<Run>("runs/" + id)));
  function fork() {
    task(async () => {
      const d = await api<Diagnosis>(path(run) + "/diagnose");
      setDiagnosis(d);
      choose("verify");
      change(cp);
      show("Fork execution");
    });
  }
  function investigate() {
    task(async () => {
      const d = await api<Diagnosis>(path(run) + "/diagnose");
      setDiagnosis(d);
      accept(d.proposals.map((p) => p.policy));
      show("Investigation");
    });
  }
  function compare(ids = [root.id, ...branches.slice(0, 10).map((x) => x.id)]) {
    task(async () => {
      setComp(await api("compare/" + ids.join(",")));
      show("Compare branches");
    });
  }
  const tools = (
    <>
      <button onClick={investigate}>
        <FlaskConical />
        Investigate
      </button>
      <button onClick={() => show("Regression test")}>
        <Download />
        Export
      </button>
    </>
  );
  const header = (
    <header>
      <Brand />
      <nav>
        {[
          ["Playground", Network],
          ["Scenarios", Boxes],
          ["History", History],
          ["Docs", BookOpen],
        ].map(([name, Icon]) => (
          <button
            aria-label={String(name)}
            key={String(name)}
            className={
              modal === name || (!home && !modal && name === "Playground")
                ? "active"
                : ""
            }
            onClick={() => {
              location.hash = "debug";
              search("");
              show(name === "Playground" ? "" : String(name));
            }}
          >
            <Icon />
            {String(name)}
          </button>
        ))}
      </nav>
      <span className="push mode">
        <i />
        Scripted · Local
      </span>
      <button className="primary" onClick={() => start(run.scenario.id)}>
        <Play size={14} />
        Run scenario
      </button>
    </header>
  );
  if (home)
    return (
      <>
        {header}
        <main className="home">
          <div>
            <div className="eyebrow green">Fork / Agent debugger</div>
            <h1>What happened after the timeout?</h1>
            <p>
              Rewind an agent’s tool calls. Change one decision. Check the
              ledger before you trust the reply.
            </p>
            <button
              className="primary"
              onClick={() => {
                location.hash = "debug";
              }}
            >
              Explore the trace <ArrowRight />
            </button>
          </div>
          <Graph
            root={root}
            child={child}
            current={run}
            seq={seq}
            select={(a, b) => {
              select(a, b);
              location.hash = "debug";
            }}
          />
        </main>
      </>
    );
  return (
    <div className="app">
      {header}
      <div className="mobile">
        {["Runs", "Graph", "Inspect"].map((x) => (
          <button
            className={pane === x ? "active" : ""}
            key={x}
            onClick={() => switchPane(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <main className={"work show" + pane}>
        <aside className="side">
          <div className="sidebody">
            <div className="eyebrow">Scenario</div>
            <button
              className="picker"
              onClick={() => {
                search("");
                show("Scenarios");
              }}
            >
              <Layers />
              {run.scenario.title}
              <ChevronDown className="push" />
            </button>
            <p>{run.scenario.request}</p>
            <div className="tags">
              <span>
                {run.scenario.domain === "bank" ? "Banking" : "Orders"}
              </span>
              <span>
                {run.scenario.faults.length} fault
                {run.scenario.faults.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>
          <section>
            <div className="eyebrow">
              Branches <code>{1 + branches.length}</code>
            </div>
            {[root, ...branches].map((b) => (
              <button
                key={b.id}
                className={"branch " + (run.id === b.id ? "on" : "")}
                onClick={() => open(b.id)}
              >
                <GitBranch className={b.parent ? "green" : "purple"} />
                <span>
                  {b.parent ? labels[b.config.policy] : "Baseline"}
                  <small>
                    {short(b.id)} {b.parent ? " · #" + b.parent_checkpoint : ""}
                  </small>
                </span>
                {b.id === root.id
                  ? status(root)
                  : b.id === child?.id
                    ? status(child)
                    : null}
              </button>
            ))}
            <button
              disabled={!branches.length}
              className="full compare"
              onClick={() => compare()}
            >
              <GitCompare />
              Compare branches
            </button>
          </section>
          <section>
            <div className="eyebrow">Recent runs</div>
            {history.slice(0, 4).map((h) => (
              <button className="recent" key={h.id} onClick={() => open(h.id)}>
                <Clock3 />
                {h.scenario.title}
                <code className="push">{short(h.id)}</code>
              </button>
            ))}
          </section>
          <div className="asideFoot">{tools}</div>
        </aside>
        <div className="center">
          <div className="subhead">
            <button
              className={!log ? "active" : ""}
              onClick={() => setLog(false)}
            >
              <Network />
              Graph
            </button>
            <button
              className={log ? "active" : ""}
              onClick={() => setLog(true)}
            >
              <List />
              Events
            </button>
            <div className="push" />
            <button
              title="Rerun from initial state"
              onClick={() =>
                task(async () => load(await api<Run>(path(run) + "/rerun", {})))
              }
            >
              <RotateCcw />
              Rerun
            </button>
            <button className="outline" onClick={fork}>
              <GitFork />
              Fork
            </button>
          </div>
          {log ? (
            <div className="eventlist">
              {run.events.map((e) => (
                <button
                  key={e.seq}
                  className={e.seq === seq ? "on" : ""}
                  onClick={() => select(run, e.seq)}
                >
                  <code>#{e.seq}</code>
                  <b>{e.kind}</b>
                  <span>
                    {String(
                      e.data.name ?? e.data.text ?? e.data.fault?.kind ?? "",
                    )}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Graph
              root={root}
              child={child}
              current={run}
              seq={seq}
              select={select}
            />
          )}
          <div className="timeline">
            <div className="line">
              <b className={run.grade.passed ? "green" : "red"}>
                {status(run)}
                {run.grade.passed
                  ? "Passed"
                  : run.grade.failed.length + " checks failed"}
              </b>
              <span>{total(run.state)}</span>
              <code className="push">
                {run.metrics.tools.length} calls ·{" "}
                {(run.metrics.logical_ms / 1000).toFixed(2)}s simulated
              </code>
            </div>
            <div className="line">
              <button
                title="Previous event"
                disabled={!seq}
                onClick={() => select(run, seq - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                title={playing ? "Pause" : "Play trace"}
                onClick={() => {
                  if (seq >= run.events.length - 2) setSeq(0);
                  play(!playing);
                }}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <button
                title="Next event"
                disabled={seq === run.events.length - 1}
                onClick={() => select(run, seq + 1)}
              >
                <ChevronRight />
              </button>
              <input
                aria-label="Timeline"
                type="range"
                min={0}
                max={run.events.length - 1}
                value={seq}
                onChange={(e) => select(run, +e.target.value)}
              />
              <code>
                {seq + 1} / {run.events.length}
              </code>
            </div>
          </div>
        </div>
        <Inspector key={run.id + ":" + seq} r={run} seq={seq} fork={fork} />
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modal}
            className="modal"
          >
            <div className="modalhead">
              <h2>{modal}</h2>
              <button
                autoFocus
                className="push"
                title="Close"
                onClick={() => show("")}
              >
                <X />
              </button>
            </div>
            <div className="content">
              {modal === "Scenarios" && (
                <>
                  <input
                    className="search"
                    placeholder="Filter by name, domain or fault"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                  <p>Choose a scenario to execute a new scripted baseline.</p>
                  {catalog
                    .filter((s) =>
                      JSON.stringify(s)
                        .toLowerCase()
                        .includes(filter.toLowerCase()),
                    )
                    .map((s) => (
                      <button
                        className="item"
                        key={s.id}
                        onClick={() => start(s.id)}
                      >
                        <Boxes />
                        <span>
                          {s.title}
                          <small>
                            {s.domain} ·{" "}
                            {s.faults.map((x) => fmt(x.kind)).join(", ") ||
                              "No faults"}
                          </small>
                        </span>
                        <Play className="push" />
                      </button>
                    ))}
                </>
              )}
              {modal === "History" &&
                history.map((h) => (
                  <button
                    key={h.id}
                    className="item"
                    onClick={() => open(h.id)}
                  >
                    <History />
                    <span>
                      {h.scenario.title} · {labels[h.config.policy]}
                      <small>{new Date(h.created).toLocaleString()}</small>
                    </span>
                    <code className="push">{short(h.id)}</code>
                  </button>
                ))}
              {modal === "Fork execution" && diagnosis && (
                <>
                  <h3>Restore after</h3>
                  <select
                    value={point}
                    onChange={(e) => change(+e.target.value)}
                  >
                    {run.checkpoints.map((id) => (
                      <option key={id} value={id}>
                        #{id} ·{" "}
                        {frame(run, id).calls.at(-1)?.name ||
                          "Customer request"}
                      </option>
                    ))}
                  </select>
                  <h3>Intervention</h3>
                  {(Object.keys(labels) as Policy[]).map((k) => (
                    <button
                      className={"item " + (policy === k ? "on" : "")}
                      key={k}
                      onClick={() => {
                        choose(k);
                        change(k === "idempotent" ? diagnosis.early : cp);
                      }}
                    >
                      <GitFork />
                      <span>
                        {labels[k]}
                        <small>{desc[k]}</small>
                      </span>
                    </button>
                  ))}
                  {policy === "idempotent" && (
                    <p>
                      A key must protect the first dispatch. Fork selects the
                      earlier boundary automatically. If this branch inherited
                      an unkeyed payment, switch to its parent.
                    </p>
                  )}
                  <button
                    className="primary full"
                    disabled={busy}
                    onClick={() =>
                      task(async () =>
                        load(
                          await api<Run>(path(run) + "/branch", {
                            checkpoint: point,
                            policy,
                          }),
                        ),
                      )
                    }
                  >
                    Create branch <ArrowRight />
                  </button>
                </>
              )}
              {modal === "Compare branches" && (
                <>
                  {comp.map((x, i) => (
                    <article key={x.id}>
                      <h3>
                        {status(x)}
                        {i ? labels[x.config.policy] : "Baseline"} ·{" "}
                        {short(x.id)} · {total(x.state)}
                      </h3>
                      <p>{x.metrics.tools.join(" → ")}</p>
                      <code>
                        {x.metrics.latency_ms} ms wall · {x.metrics.logical_ms}{" "}
                        ms logical · $0 scripted
                      </code>
                      <p>{x.grade.failed.join(", ") || "All checks passed"}</p>
                      {i > 0 && (
                        <details>
                          <summary>State diff against baseline</summary>
                          <Json value={x.diff} />
                        </details>
                      )}
                      <button onClick={() => open(x.id)}>
                        Inspect run <ArrowRight />
                      </button>
                    </article>
                  ))}
                </>
              )}
              {modal === "Investigation" && diagnosis && (
                <>
                  <h3>Observed · {short(run.id)}</h3>
                  <p>
                    {total(run.state)} ·{" "}
                    {run.grade.failed.join(", ") || "All checks passed"}
                  </p>
                  <p>{run.metrics.tools.join(" → ")}</p>
                  <details>
                    <summary>Observed state changes and faults</summary>
                    <Json value={diagnosis.facts} />
                  </details>
                  <h3>Hypotheses · rule-based</h3>
                  {diagnosis.proposals.map((p) => (
                    <label key={p.policy} className="item">
                      <input
                        type="checkbox"
                        checked={accepted.includes(p.policy)}
                        onChange={() =>
                          accept(
                            accepted.includes(p.policy)
                              ? accepted.filter((x) => x !== p.policy)
                              : [...accepted, p.policy],
                          )
                        }
                      />
                      <span>
                        {labels[p.policy]} · #{p.checkpoint}
                        <small>{p.hypothesis}</small>
                      </span>
                    </label>
                  ))}
                  {!diagnosis.proposals.length ? (
                    <p>No retry intervention suggested for this trace.</p>
                  ) : (
                    <button
                      disabled={!accepted.length || busy}
                      className="primary full"
                      onClick={() =>
                        task(async () => {
                          const report = await api<Diagnosis>(
                            path(run) + "/investigate",
                            { accepted, trials: 2 },
                          );
                          setDiagnosis({
                            ...diagnosis,
                            experiments: report.experiments,
                          });
                          await refresh();
                        })
                      }
                    >
                      Run two trials per selection
                    </button>
                  )}
                  {diagnosis.experiments?.map((x) => (
                    <article key={x.policy}>
                      <h3>{labels[x.policy]}</h3>
                      <p>{x.observed}</p>
                      <details>
                        <summary>Trial statistics</summary>
                        <Json value={x.statistics} />
                      </details>
                      <button onClick={() => compare([run.id, ...x.ids])}>
                        Compare trials
                      </button>
                    </article>
                  ))}
                </>
              )}
              {modal === "Regression test" && (
                <>
                  <h3>
                    {run.scenario.title} · {short(run.id)}
                  </h3>
                  <p>
                    Bundle the initial scenario, fault schedule, trace and
                    executable pytest. Replay the original scripted policy, then
                    try the idempotent variant.
                  </p>
                  <pre>
                    FORK_POLICY={run.config.policy} python -m pytest -q{"\n"}
                    FORK_POLICY=idempotent python -m pytest -q
                  </pre>
                  <a
                    className="primary full"
                    href={"/api/" + path(run) + "/export"}
                  >
                    <Download />
                    Convert to regression test
                  </a>
                  <a className="full" href={"/api/" + path(run) + "/report"}>
                    <FileJson />
                    Download trace JSON
                  </a>
                </>
              )}
              {modal === "Docs" && (
                <>
                  <h3>One-minute walkthrough</h3>
                  <p>
                    Open Duplicate payment in Scenarios. Select the amber
                    timeout. The ledger has changed even though the assistant
                    saw an error. Select Fork, then Verify status. Compare the
                    two outcomes.
                  </p>
                  <h3>Try a stronger fix</h3>
                  <p>
                    Return to Baseline. Choose Idempotent tool to start before
                    dispatch. Run “Timeout and stale status index” to see why
                    checking status alone can fail.
                  </p>
                  <h3>Navigation</h3>
                  <p>
                    Drag the graph to pan. Select a tool for the state after it
                    completed. Use ← and → to step through raw events or Space
                    for checkpoint playback. Esc closes a dialog.
                  </p>
                  <h3>Local execution</h3>
                  <p>
                    Scripted agents follow explicit rules. The revised
                    instruction is a programmed reconciliation strategy. Claude
                    runs require CLI opt-in. Latency on graph nodes is
                    simulated.
                  </p>
                  <a href="/api/docs" target="_blank" rel="noreferrer">
                    API reference <ArrowRight />
                  </a>
                  <pre>forklab run double-debit{"\n"}forklab replay RUN_ID</pre>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {err && (
        <button className="toast" onClick={() => error("")}>
          {err}
          <X />
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
