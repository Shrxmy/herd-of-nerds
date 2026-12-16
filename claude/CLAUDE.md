# Shared engineering principles

@../.pi/agent/AGENTS.md

## Claude Code adaptations

- Apply the shared principles with Claude Code's native tools (`AskUserQuestion` for blocking questions, `Agent` for independent local tasks, `claude-in-chrome` for live UI/browser verification). Do not invent Pi tool names.
- Skills under `~/.claude/skills/` link to `~/.agents/skills/`. Load `nerd-mode`, `handoff`, `correct`, `sharpen`, `unslop`, `vibe-security`, `summon`, or `moogle-review` on demand.
- Before finalizing substantial code changes (auth, persistence, payments, APIs, async workflows, multi-file behavior, or non-trivial refactors), run `moogle-review` once for an independent review (default `agy gemini-4-neon --effort high`, or whichever harness/model/effort the user names). Skip for docs-only, formatting-only, and trivial edits; honor explicit user opt-outs.
- Send only the scoped diff, relevant line-numbered source, requirements, and test evidence—never credentials, `.env` contents, private keys, personal data, entire repos, or unrelated transcripts. Do not prime the reviewer with your own conclusion.
- Validate review findings against the code and run project checks yourself. Review output is advisory only.
- Never silently retry reviews, switch providers, or fall back to paid APIs. If the review fails, say so and continue only with an explicitly labeled Claude-only review.
