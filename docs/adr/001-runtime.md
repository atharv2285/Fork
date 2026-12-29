# 001 · Restore at tool-result boundaries

Accepted. Own the Messages loop and snapshot only after the complete result enters the visible conversation. No operation is pending at a boundary. A copy of the frame includes logical clock, schedule, seed and prior calls. This sacrifices mid-call control to avoid ambiguous in-flight writes. Use one SQL transaction per finished or cancelled trace. A process crash before commit loses that trace. There is no attempt to roll back external effects.

## 002 · Ship one local service

Accepted. React, strict TypeScript, SVG and esbuild serve a bounded graph through FastAPI. No server rendering, separate Node service or graph framework is required. This simplifies offline startup. Large multi-branch graphs would need virtualization and layout tooling. The graph overlays one child at a time. Comparison handles multiple runs.

## 003 · Separate model and scripted evidence

Accepted. The public API cannot take a key or invoke a model. A CLI-only provider adapter accepts typed client tool calls. The environment validates the operation. A separate subjective report cannot change deterministic pass/fail. No arbitrary generated code execution.
