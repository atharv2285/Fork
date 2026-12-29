import React, { useEffect, useRef, useState } from "react";
import {
  Layers,
  ChevronDown,
  ChevronUp,
  Receipt,
  ShieldCheck,
  AlertTriangle,
  ArrowDownRight,
  Check,
  CircleCheck,
  CircleX,
  Focus,
  GitFork,
  MessageSquare,
  Minus,
  Plus,
  Terminal,
} from "lucide-react";
import { Run, frame, labels, total, fmt } from "./model";

type Props = {
  compact?: boolean;
  root: Run;
  child?: Run;
  current: Run;
  seq: number;
  select: (r: Run, s: number) => void;
};
export function Graph({ compact, root, child, current, seq, select }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, move] = useState([0, 0]);
  const [size, resize] = useState([720, 700]);
  const drag = useRef<number[] | null>(null);
  useEffect(() => {
    const el = area.current!;
    function measure() {
      resize([el.clientWidth, el.clientHeight]);
    }
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    move([0, 0]);
    setZoom(1);
  }, [root.id, child?.id]);
  const split = child
    ? root.checkpoints.indexOf(child.parent_checkpoint!)
    : root.checkpoints.length - 1;
  const [expanded, expand] = useState(false);
  const fold = compact && !expanded && split >= 4;
  const branchRow = split - (fold ? 2 : 0);
  const rows =
    branchRow +
    Math.max(
      root.checkpoints.length - 1 - split,
      (child?.checkpoints.length || 1) - 1,
    ) +
    1;
  const narrow = compact && size[0] < 510;
  const stride = narrow ? 88 : 74;
  const laneX = narrow ? 112 : 149;
  const height = rows * stride + (compact ? 104 : 112);
  const width = child ? (narrow ? 436 : 586) : 294;
  const scale =
    Math.max(
      0.51,
      Math.min(
        compact ? 1.36 : 1.18,
        (size[0] - (compact ? 24 : 32)) / width,
        (size[1] - (compact ? 54 : 42)) / height,
      ),
    ) * zoom;
  const left = size[0] / 2 + pan[0],
    top = (size[1] - height * scale) / 2 + pan[1] - (compact ? 18 : 0);
  const nodes: React.ReactNode[] = [];
  const lines: React.ReactNode[] = [];
  function add(
    r: Run,
    i: number,
    x: number,
    y: number,
    color: string,
    fromX: number,
  ) {
    const cp = r.checkpoints[i];
    const end = cp === undefined;
    const sid = end ? r.events.length - 2 : cp;
    const key = r.id + sid;
    const c = end ? undefined : frame(r, cp).calls.at(-1);
    const err = c?.result.error;
    const good = r.grade.passed;
    const active = current.id === r.id && sid === seq;
    const hue = end ? (good ? "green" : "red") : err ? "amber" : color;
    const Icon = end
      ? good
        ? CircleCheck
        : CircleX
      : err
        ? AlertTriangle
        : !c
          ? compact
            ? Receipt
            : MessageSquare
          : c.name === "request_confirmation"
            ? compact
              ? ShieldCheck
              : Check
            : Terminal;
    const title = end
      ? good
        ? "Checks passed"
        : "Checks failed"
      : !i
        ? "Customer request"
        : c?.name;
    const sub = end
      ? total(r.state)
      : !i
        ? r.parent
          ? "Restored checkpoint"
          : r.scenario.title
        : err
          ? fmt(String(err))
          : c?.result.confirmed
            ? "Approved"
            : c?.result.status
              ? String(c.result.status)
              : "Completed";
    const folded = fold && r === root && i === 3;
    const CaptionIcon = folded ? Layers : Icon;
    if (y)
      lines.push(
        <path
          key={key}
          className={color}
          d={
            fromX === x
              ? "M" + x + " " + (y - stride + 24) + "v" + (stride - 48)
              : "M" +
                fromX +
                " " +
                (y - stride + 24) +
                " C" +
                fromX +
                " " +
                (y - 5) +
                " " +
                x +
                " " +
                (y - 67) +
                " " +
                x +
                " " +
                (y - 24)
          }
        />,
      );
    nodes.push(
      <button
        key={key}
        style={{
          left: x - (narrow && x ? 104 : 132),
          width: narrow && x ? 208 : 264,
          top: y - 26,
        }}
        className={
          "node " +
          (narrow && x ? "slim " : "") +
          hue +
          (active ? " chosen" : "") +
          (end ? " outcome" : "") +
          (folded ? " folded" : "")
        }
        onClick={() => (folded ? expand(true) : select(r, sid))}
      >
        <i>
          <CaptionIcon size={17} />
        </i>
        <span>
          <strong>
            {folded ? "3 preparation calls" : compact && end ? sub : title}
          </strong>
          <small>
            {folded
              ? "Invoice, payee and preview"
              : compact && end
                ? title
                : sub}
          </small>
        </span>
        {folded ? (
          <ChevronDown />
        ) : end ? (
          <ArrowDownRight size={15} />
        ) : c ? (
          <code>{c.ms}ms</code>
        ) : (
          <code>START</code>
        )}
      </button>,
    );
  }
  for (let i = 0; i <= split; i++) {
    if (fold && (i === 1 || i === 2)) continue;
    add(root, i, 0, (fold && i ? i - 2 : i) * stride, "base", 0);
  }
  function lane(r: Run, isChild: boolean) {
    const x = child ? (isChild ? laneX : -laneX) : 0;
    const color = child ? (isChild ? "green" : "purple") : "base";
    const offset = isChild ? 0 : split;
    const gap = child ? 34 : 0;
    for (let j = offset + 1; j <= r.checkpoints.length; j++) {
      const y = (branchRow + j - offset) * stride + gap;
      const start = j === offset + 1;
      if (start && child) {
        lines.push(
          <path
            key={"fork" + x}
            className={color}
            d={
              "M0 " +
              (branchRow * stride + 25) +
              "C0 " +
              (y - 48) +
              " " +
              x +
              " " +
              (y - 86) +
              " " +
              x +
              " " +
              (y - 26)
            }
          />,
        );
        nodes.push(
          <span
            key={"tag" + x}
            className={"lane " + color}
            style={{ left: x, top: y - 62 }}
          >
            <GitFork size={12} />
            {isChild ? labels[r.config.policy] : "Baseline"}
          </span>,
        );
      }
      add(r, j, x, y, color, x);
      if (start && child) lines.pop();
    }
  }
  lane(root, false);
  if (child) lane(child, true);
  return (
    <div
      className="canvas"
      ref={area}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button")) return;
        drag.current = [e.clientX - pan[0], e.clientY - pan[1]];
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current)
          move([e.clientX - drag.current[0], e.clientY - drag.current[1]]);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <div
        className="drawing"
        style={{
          transform:
            "translate(" +
            left +
            "px," +
            (top + 34 * scale) +
            "px) scale(" +
            scale +
            ")",
        }}
      >
        <svg width="1" height="1" style={{ overflow: "visible" }}>
          {lines}
        </svg>
        {nodes}
      </div>
      {compact && expanded && (
        <button
          className="collapse"
          onClick={() => {
            expand(false);
            if (current === root && root.checkpoints.slice(1, 4).includes(seq))
              select(root, root.checkpoints[4]);
          }}
        >
          <ChevronUp />
          Collapse calls
        </button>
      )}
      <div className="zoom">
        <button
          title="Zoom out"
          onClick={() => setZoom(Math.max(0.6, zoom - 0.15))}
        >
          <Minus />
        </button>
        <code>{Math.round(scale * 100)}%</code>
        <button
          title="Zoom in"
          onClick={() => setZoom(Math.min(2.5, zoom + 0.15))}
        >
          <Plus />
        </button>
        <button
          title="Fit graph"
          onClick={() => {
            move([0, 0]);
            setZoom(1);
          }}
        >
          <Focus />
        </button>
      </div>
    </div>
  );
}
