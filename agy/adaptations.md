## Antigravity adaptations

- Apply the shared principles with Antigravity's native tools (`ask_question` for blocking questions, `invoke_subagent` for independent local tasks). Do not invent Pi or Claude tool names.
- Shared skills live in `~/.agents/skills/` (wired via `~/.gemini/config/skills.json`). Load `nerd-mode`, `handoff`, `correct`, `sharpen`, `unslop`, `vibe-security`, `summon`, or `moogle-review` on demand.
- Before finalizing substantial code changes (auth, persistence, payments, APIs, async workflows, multi-file behavior, or non-trivial refactors), run `moogle-review` once for an independent review by a different model than the one you are running on, or whichever harness/model/effort the user names. Skip for docs-only, formatting-only, and trivial edits; honor explicit user opt-outs.
- Send only the scoped diff, relevant line-numbered source, requirements, and test evidence—never credentials, `.env` contents, private keys, personal data, entire repos, or unrelated transcripts. Do not prime the reviewer with your own conclusion.
- Validate review findings against the code and run project checks yourself. Review output is advisory only.
- Never silently retry reviews, switch providers, or fall back to paid APIs. If the review fails, say so and continue only with an explicitly labeled Antigravity-only review.
