# Independent workflow review — 2026-10-27

Scope: report-only review of the requested web workflow files and local Git refs. No builds, remote checks, provider launches, or source/config/policy edits were performed. The dispatch requests GPT-6.1 Terra at medium in `teams.json`, but this reviewer has no independent runtime receipt establishing the effective model or effort; both are **unverified**. Official provider documentation was not independently rechecked in this review.

## Findings

### Medium — example implies selector verification without evidence

`docs/workflow/AI_ORCHESTRA.md:70-76` calls the `gpt-6.1-terra --effort medium` example a verified selector, yet immediately says the actual launch receipt must still be verified, and `teams.json:82-85` records this reviewer only as planned. A reader could mistake the example for proof that this adapter accepted and actually applied both values. Change the heading to “illustrative request, not verified” until a specific receipt and effective provider state are recorded; link the evidence and separately label requested and effective model/effort. Likewise, `model-routing.json` specifies adapters for all models: label these as intended routes rather than verified capabilities, including Codex, unless backed by evidence.

### Medium — ownership and continuation status can be misread

`AGENTS.md` says Claude remains source implementation owner before its later continuation exception assigns the bounded ping work to Codex; `teams.json:59-61` says that continuation is completed, while the exception reads as a current ownership grant. Though the exception explains the historical fence, the combined text does not explicitly say whether that grant remains active. Mark the Claude sentence historical for this continuation, record the bounded assignment as completed/settled if confirmed, and require a fresh Task and explicit file ownership for subsequent work. Do not reactivate the retired dispatch.

### Medium — release language needs to respect terminal ownership and active dispatches

`docs/workflow/AI_ORCHESTRA.md:76` says to reuse or release settled tasks immediately, but the recorded continuation deliberately retains a user-owned terminal (`teams.json:55-57`). The policy also says not to forcibly stop a user-owned terminal. Clarify that only the lifecycle owner may release an eligible terminal after confirmed settlement, that retained/user-owned terminals are preserved, and that abandonment/fencing is not proof the process stopped; avoid reassignment of overlapping files until the previous writer is fenced and ownership is recorded.

### Low — QA candidate movement and ancestry need explicit safeguards

`docs/workflow/BRANCHING.md:23-25` describes promoting a specific develop commit and replacing a failed QA candidate but does not specify how to handle a non-descendant candidate, accumulated test-only history, or main-only commits/hotfixes. Specify checking candidate ancestry and the resulting tree before promotion, using an approved non-destructive integration strategy when histories diverge, never force-moving protected refs, and revalidating any resulting tree that differs from the tested candidate. Separate authorization remains required for each commit, PR, merge, push, and deploy. Current refs have `main` at merge commit `aa5341c18a2845daf246774e4dbf1edec20e4ae1`, with `develop`/`test` at its parent `d02f543f07f89195a2d1963d184e1f6f737fb9b9`; their trees currently match, but their commit IDs differ.

### Low — unconditional validation conflicts with scoped work

`docs/workflow/BRANCHING.md:21` requires npm tests, build, and browser verification while also saying unrelated checks should not be repeated; `AI_ORCHESTRA.md:82` requires browser evidence for each result. For docs-only and report-only tasks this implies irrelevant builds or browser work. State that checks are risk- and change-appropriate, record explicit reasons for omissions, and retain full relevant checks for code and release candidates.

## Verified observations

`git status --short --branch`, `git branch -avv`, `git show-ref --heads --tags`, `git log --all`, and `git diff --stat develop..main` were read-only and exited successfully. Current branch is `feature/admin-web-initial`; `develop`, `test`, `feature/admin-web-initial`, and `fix/admin-web-followup` point to `d02f543`, and local `main` and `origin/main` point to `aa5341c`. README is modified and the implementation, workflow files, and other files are untracked; these are working-tree contents, not committed branch snapshots. No remote freshness claim follows from local refs. The branch document correctly warns about uncommitted work and separate authorization, and the model policy prohibits silent fallback and distinguishes provider IDs from adapter selectors. Provider model names, supported levels, and effective runtime settings remain outside this review's independent verification.
