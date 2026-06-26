# MVP Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first runnable foundation for the project management MVP: a Tauri-ready Svelte desktop app with account/session flows and a mailer configuration skeleton.

**Architecture:** The first slice creates an `apps/desktop` Svelte + Vite application and a Tauri configuration skeleton. Account/session behavior is implemented as testable TypeScript modules first so the UI can be verified before the Rust command layer is available. Rust/Tauri compilation remains blocked until the local Rust toolchain is installed.

**Tech Stack:** Svelte, Vite, TypeScript, Vitest, Tauri config, Node/npm.

---

## Scope

- Create a desktop app workspace under `apps/desktop`.
- Implement email/password register, login, logout, and session restoration against local browser storage.
- Add a mailer settings skeleton for future SMTP or third-party provider wiring.
- Build a restrained first-screen app shell showing auth state and the next MVP areas.
- Verify with TypeScript checks, unit tests, and production web build.

## Out Of Scope For This Slice

- Real SQLite persistence.
- Rust command implementation.
- Real email delivery.
- Cloud sync.
- Project CRUD and timeline editing.
- Git version snapshots and worktree automation.

## Files

- Create: `apps/desktop/package.json`
- Create: `apps/desktop/index.html`
- Create: `apps/desktop/vite.config.ts`
- Create: `apps/desktop/tsconfig.json`
- Create: `apps/desktop/src/main.ts`
- Create: `apps/desktop/src/App.svelte`
- Create: `apps/desktop/src/lib/auth.ts`
- Create: `apps/desktop/src/lib/auth.test.ts`
- Create: `apps/desktop/src/lib/mailer.ts`
- Create: `apps/desktop/src/styles.css`
- Create: `apps/desktop/src-tauri/tauri.conf.json`
- Create: `apps/desktop/src-tauri/Cargo.toml`
- Create: `apps/desktop/src-tauri/src/main.rs`
- Modify: `agent.md`

## Task 1: Desktop Workspace

- [x] **Step 1: Create Svelte/Vite workspace files**

Create the app manifest, Vite config, TypeScript config, HTML entry, and Svelte entrypoint under `apps/desktop`.

- [x] **Step 2: Install npm dependencies**

Run: `npm install`

Expected: dependency install succeeds and creates `apps/desktop/package-lock.json`.

- [x] **Step 3: Verify scaffold**

Run: `npm run check`

Expected: Svelte and TypeScript checks pass.

## Task 2: Account And Session Core

- [x] **Step 1: Write failing auth tests**

Create tests proving:

- registration rejects invalid email and short password;
- registration stores a user and session;
- duplicate registration is rejected;
- login restores a session for a valid user;
- logout clears the session;
- restoring a missing session returns `null`.

Run: `npm test -- --run src/lib/auth.test.ts`

Expected before implementation: tests fail because the auth module is not implemented.

- [x] **Step 2: Implement minimal auth module**

Implement storage-backed user/session functions in `src/lib/auth.ts`.

- [x] **Step 3: Verify auth tests**

Run: `npm test -- --run src/lib/auth.test.ts`

Expected: all auth tests pass.

## Task 3: MVP Shell UI

- [x] **Step 1: Create app shell using auth module**

Implement a restrained first screen with register/login/logout controls, current session display, mailer configuration status, and disabled cards for the next MVP modules.

- [x] **Step 2: Verify UI build**

Run: `npm run build`

Expected: production web build succeeds.

## Task 4: Tauri Skeleton

- [x] **Step 1: Add Tauri config skeleton**

Create `src-tauri` with config, Cargo manifest, and minimal Rust entrypoint.

- [x] **Step 2: Record Rust verification limitation**

Run: `rustc --version` and `cargo --version`.

Expected in the current environment: both commands are unavailable, so native Tauri build cannot be verified yet.

## Task 5: Project Memory

- [x] **Step 1: Update agent.md**

Record the chosen frontend framework, desktop workspace path, current verification commands, and Rust toolchain blocker.

- [x] **Step 2: Final verification**

Run:

```bash
npm run check
npm test -- --run
npm run build
```

Expected: all three commands pass from `apps/desktop`.

## Execution Notes

- `npm run check` passed with 0 errors and 0 warnings.
- `npm test -- --run` passed with 1 test file and 6 tests.
- `npm run build` passed and generated `apps/desktop/dist`.
- `npm audit` passed with 0 vulnerabilities after upgrading Vitest to 4.1.9.
- Browser smoke verification passed at `http://127.0.0.1:1420`: first screen rendered, test user registration showed the current session, logout returned to the auth form, and login restored the session.
- Native Tauri compilation was not run because `rustc` and `cargo` are not installed or not available in PATH.
