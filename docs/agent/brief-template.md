# Brief

Keep this under 800 words. One batch, one PR. Do not merge it.

## Scope

Name the branch, the base branch, and the PR target. Say what is in the batch and what is held. Link the frames in `design/approved/` that this batch must match. Frames beat `docs/DECISIONS.md`. `docs/DECISIONS.md` beats skills.

## Frames

List each frame id, the route, and the viewport. Say which approved PNG is light and which is dark. If a screen has no approved PNG, say so.

## Rulings

Only the decisions this batch needs. Quote the id (D-228 and so on). Do not repeat the standing rules in `AGENTS.md`.

## Proof required

Say which commands must pass, which screenshots to save under `artifacts/`, and which CI jobs must be green on both the push run and the PR run. Proof is screenshots, side-by-sides, and command output with exit codes. Never video.

## Out of scope

Name the files and screens the batch must not change.
