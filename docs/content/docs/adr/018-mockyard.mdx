---
title: "ADR-018: Mockyard and the standalone boundary"
description: "Display branding, compatibility and the Local Backend repository move"
---

- **Status:** accepted · 2026-11-29

## Context

The Local Backend app is becoming a standalone, framework-agnostic tool for backends, mocks and content. Phase L moves it into its own repository. Its identity should be easy to change while the owner chooses the final name, without repeatedly migrating existing users' contracts and data.

## Decision

Use **Mockyard** as the working name. `apps/local-backend/brand.json` owns display branding; the brand script generates TypeScript and Rust constants and patches metadata that cannot import them. Source consumers use those constants. The `retired` names guard rejects old display names outside explicit compatibility exemptions; generated-output checks detect drift.

Freeze wire contracts, npm package names, Docker and CI names, the bundle identifier and the data folder until the final-name gate **T17.K0**. That gate confirms the name and plans identifier migrations. Cryptographic labels and snapshot identifiers remain compatibility contracts and must never be derived from branding.

Keep the app and engine inside one extraction boundary. Locally owned compiler and formatter configs replace shared config packages. `boundary:check` scans source, configs and scripts for escaping paths and monorepo dependencies, allowing only the two existing backend package names. Exact, justified exemptions record remaining Docker and optional workflow ties for Phase L; stale exemptions fail. `EXTRACTION.md` records the root tooling and CI setup to carry into the new repository.

## Consequences

Display names can change centrally while release identity changes remain deliberate. Existing backend folders (`backend.json`, `handlers/`, `seed/`, `.data/`) open unchanged. The template keeps its `@rn-tempo/local-backend` dependency key and import path, including the test kit. The engine's public and admin APIs retain their compatibility promises.

The repository move needs its own root tooling, lockfile, workflows and packaging dry run. Docker context assumptions and the optional image-workflow patch remain visible exemptions until Phase L. CI wiring and the root lockfile refresh accompany integration.

## Alternatives

Renaming everything at once would mix display changes with package, wire and persisted-data migrations before the final name is confirmed. Keeping Tempo would keep a framework-specific identity for a framework-agnostic tool and make the later repository move harder to explain.
