# Prior art and design constraints

Research snapshot · December 2026. Capability claims below describe linked documentation, not head-to-head tests. Discussion posts are anecdotal.

| Source | Relevant capability or problem | Design consequence |
| --- | --- | --- |
| Anthropic [effective agents](https://www.anthropic.com/engineering/building-effective-agents), [tools](https://www.anthropic.com/engineering/writing-tools-for-agents) | Workflows can be predictable, tool descriptions influence choices. | Separate explicit control policies from the tool contract. Print schemas alongside traces. |
| [Agent evals](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents), [context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | Outcomes can diverge from a transcript. Context selection changes behavior. | Grade the ledger independently. Keep exact visible messages and withhold simulator internals. |
| [Agent SDK](https://code.claude.com/docs/en/agent-sdk/python), [Messages](https://platform.claude.com/docs/en/api/messages/create), [model ID](https://platform.claude.com/docs/en/models/haiku-4-5/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing) | SDK sessions and hooks support orchestration. Messages gives the caller control of tool results. | Own the turn boundary. Use explicit client tools, disable SDK retries, pin a model ID. No copying hidden state. |
| [MCP](https://modelcontextprotocol.io/specification/latest), [Python SDK](https://github.com/modelcontextprotocol/python-sdk), [Skills](https://agentskills.io/specification) | Tool discovery and calls, portable procedural instructions. No guarantee of transactional rollback across servers. | Expose the same typed handlers over local stdio. Keep the sandbox in-process for branching. |
| LangGraph [persistence](https://docs.langchain.com/oss/python/langgraph/persistence) and [time travel](https://docs.langchain.com/oss/python/langgraph/use-time-travel) | Super-step snapshots and branching exist. Replaying after a checkpoint can reissue calls. | Distinguish pure playback from a re-executed suffix. Never rewind a live provider. |
| LangSmith [traces](https://docs.langchain.com/langsmith/observability-concepts) and [evaluation](https://docs.langchain.com/langsmith/evaluation-concepts) | Nested runs, datasets and evaluators help find regressions. A trace alone cannot tell whether a lost response committed. | Capture simulator effects alongside observations and export fixtures. |
| [τ-bench](https://github.com/sierra-research/tau-bench), [Inspect AI](https://inspect.aisi.org.uk/) | Stateful domain tasks, repeated success, extensible solvers and scorers. | Keep scenario, policy and grader replaceable. Separate reliability from best-of-k. |
| [AgentTwin](https://github.com/dataagentsai/agenttwin), [Agent Replay](https://github.com/agent-experience/agent-replay), [agent-vcr](https://github.com/ixchio/agent-vcr/blob/main/docs/recording-and-replay.md) | Simulated MCP worlds, failure injection, trace playback and recorded fixtures already exist across these projects. | Focus this implementation on a small inspectable intervention loop. Cached responses alone cannot predict the effect of a new write. |

## Developer signals

- [GitHub #7361](https://github.com/langchain-ai/langgraph/issues/7361) documents confusion about resume versus replay. Show the exact restored boundary, including inherited tool calls.
- [Reddit, cached tool outputs](https://www.reddit.com/r/LLMDevs/comments/1wwiy54/) and [fork and replay](https://www.reddit.com/r/LangChain/comments/1sb66eq/) highlight the tension between cost, side effects and live reruns.
- [Show HN, Time Machine](https://news.ycombinator.com/item?id=47315394), [SafeAgent](https://news.ycombinator.com/item?id=47294291) and [AgentRewind on X](https://x.com/AkshatKasez/status/2045461896464396375) are public examples of demand from builders for branch comparison and duplicate protection. They do not establish market size or independent adoption.
- [Exactly-once study](https://arxiv.org/abs/2609.29095) motivates separating retry instructions from enforcement at the tool boundary. Fork's synthetic results are independent of that paper.

## Feasibility

A finite JSON simulator can be copied cheaply at a quiescent boundary. A remote provider, arbitrary Python heap or provider-side model state cannot. The useful comparison is a shared observed prefix plus independent simulated suffixes, including a deliberately earlier fork for keys. No claim of novelty or production coverage.
