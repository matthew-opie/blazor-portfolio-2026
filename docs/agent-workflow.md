# ECC for mattopie.com
A curated project-local integration of the installed ECC 2.2.3 checkout (commit 40de59afeb0e345d880c9847ee7e4abaf77a918e; MIT license in docs/ecc/LICENSE). Not a global ECC plugin installation and not every ECC capability. No paid services, new MCP servers, shell permission changes, global settings, or deploy changes. Do not stack a second complete plugin/manual install into the same harness without resolving duplicates.

## Start here
- Claude Code: restart/open a project session, then use /ecc-plan, /ecc-tdd, /ecc-review, /ecc-verify, /ecc-security, /ecc-checkpoint. Project skills and agents under .claude; local SessionStart/PostToolUse reminder hooks perform no network, execution of project commands or file writes.
- Codex: open this repo; AGENTS.md, .agents/skills and .codex/config.toml provide project context and named roles. Trust/loading and delegation remain controlled by your client; models/permissions inherit user defaults.
- Antigravity: restart/open repo and use .agents/skills, .agents/rules, .agents/workflows and available role definitions under .agents/agents. Use the workspace customizations UI to confirm discovery in your installed version.
- Gemini CLI reads GEMINI.md and discovers the shared .agents/skills alias. Cursor has .cursor/rules and .cursor/skills; existing Cursor MCP configuration remains intact.
- GitHub Copilot: project instructions and .github/skills provide a native local library; no workflow added to GitHub Actions.

## Core workflow
Search/reuse -> plan -> test -> implement -> scoped review -> verify -> handoff. Select specific ECC skills instead of loading everything. Generic examples may target other frameworks; apply only relevant .NET/Blazor patterns. Source rules retained as reference in docs/ecc/rules (not all automatically loaded). Project AGENTS.md wins on deployment, authorization, tooling, and context. Roles are focused descriptions patterned after ECC, adapted for installed harnesses; they aren't a promise of equivalent runtime support.

## Quality gate
Use PowerShell, Git, Node 22+, Python 3.11+ (standard-library TOML parser), and the .NET 10 SDK. After restoring the portfolio dependencies, restore the test project once with `dotnet restore tests/Onboarding.Tests.csproj`. With the packages cached, PowerShell users can restore offline with `dotnet restore tests --source "$HOME/.nuget/packages"`.

```powershell
& .\scripts\ecc-verify.ps1 -ConfigOnly
& .\scripts\ecc-verify.ps1
```

The configuration check verifies upstream hashes, LF checkout rules, skill pins across four clients, Codex role registrations, Claude hook wiring and smoke events, and staged and unstaged diff whitespace. Git diff excludes untracked files. Review those separately with `git status --short -uall`.

The full check also runs MSBuild Compile and offline xUnit and Node tests without restore. Compile skips the website's BeforeBuild step, which generates tracked wwwroot/appsettings.json from .env. The isolated test project links the onboarding models and services directly to avoid triggering that step. Keep linked sources aligned when moving these files.

- Run `dotnet test tests --no-restore` for document partitioning and tenant switches during and after streaming. HTTP and JS interop use in-memory doubles.
- Run `node tests/stream.test.cjs` for the production stream reader with synthetic fetch responses.
- These checks exclude browser rendering and live API compatibility. Golden and MCP scripts default to live endpoints. Inspect them and use an explicitly authorized local/test target.

## Memory / handoff
Record durable project decisions in docs/agent-handoff.md or an ADR when justified, without private or secret data; do not automatically upload or mine chat/session history. Project-specific verification is authoritative. Manifest docs/ecc/install-manifest.json records the selected upstream version and files. To update, compare the new verified ECC source against this manifest and review changes rather than blind-copying all hooks or settings; keep user-owned files.

Open `tests/stream.browser.html` locally for the optional browser check. PASS confirms split UTF-8 and CRLF parsing and cancellation of an open mock response on completion. It does not load the portfolio or call a backend.
