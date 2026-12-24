# Architecture decisions

One file per decision that departs from the RN-TEMPO template, or that a new teammate would ask "why?" about. Name it `001-short-title.md`, count up, and never reuse a number.

Add a row to the "Deviations from template" table in `specs/tech.md` that points to the file.

```markdown
# 001 Short title

- **Status:** accepted
- **Date:** 2026-01-31

## Context

What forces the decision: the problem, the limits, the options.

## Decision

What you do, in one or two sentences.

## Consequences

What gets easier, what gets harder, and what to watch.
```

When a later decision replaces this one, change its status to `superseded by 004` and keep the file.
