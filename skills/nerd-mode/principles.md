# Engineering Principles

Short, named guardrails. Any principle can be invoked by name to steer an agent
without writing a paragraph.

## `prove-it-works`
A passing build, typecheck, or linter only proves syntax—not correctness. Prove
the change works against real runtime behavior (test, CLI output, API response,
or live browser check with console errors inspected). If something could not be
verified live, state it plainly—never claim it works.

## `repro-first`
Never edit code for a bug until you have reproduced the failure (failing test,
script, stack trace, or live browser reproduction) or pinpointed the exact
failing code path with evidence. Fixing without a repro breeds "still broken"
loops.

## `root-cause`
Trace the bug to the broken invariant (auth state, stale cache, race condition,
wrong data source, missing cleanup) instead of stacking patches on symptoms.
Check siblings: if one tab/handler has the bug, check if neighboring ones share
it.

## `narrow-diff`
Change only what the task requires. Don't opportunistically reformat unrelated
files, swap dependencies, or redesign working UI. Preserve pre-existing user
edits.

## `no-hardcoded-data`
Dashboards, tables, counters, and forms must read from real state/APIs—never
leave placeholder numbers, mock arrays, or leftover demo IDs in production views.

## `elegance-first`
Priority #1: optimize for **speed, app lightness, responsiveness, correctness,
and minimal bugs**. Code like a real systems engineer—idiomatic, intentional,
battle-tested, and easy to reason about. Prefer zero/minimal dependencies,
0 compiler/linter warnings, no lazy `.unwrap()`/`panic!` in production paths,
and fast, deterministic tests.

## `research-first`
When dealing with hardware registers, emulator specs, binary formats, or
external APIs, check primary docs or reference implementations before guessing.
Give clear, respectful credit to upstream open-source projects and authors when
building on or interoperating with their formats or tools.

## `model-data-first`
Define the exact data shapes, types, and state transitions before writing UI or
control flow. Most state bugs (stale org profiles after re-login, duplicate
queue sends) come from muddy state ownership.

## `deslop`
Zero boilerplate, zero over-engineered indirection, zero purple-gradient AI UI
slop. Comment like a human having fun—natural, conversational phrasing (light
humor or the occasional `haha` is fine when hardware or specs are genuinely
weird) that explains the *why* (quirks, invariants, edge cases), never narrating
the obvious.
