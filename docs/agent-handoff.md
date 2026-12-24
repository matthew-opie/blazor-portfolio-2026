# Agent handoff

- Home uses a responsive WebP portrait with the original PNG as fallback. Keep the sizes attribute in Components/PortraitLab.razor aligned with the home grid. The vision playground imports its engine on entry and uses the full 587px sample for consistent processing. Run tests/timer-vision.browser.js before Blazor without preloading the engine.
- The home inspection illustration is a schematic based on the published patent US12517006B2. It uses no manufacturing images or inference.
- Run tests/typing-clock.browser.js in an isolated /typing session with real time for six rounds (about eight minutes). Live and final WPM round half units up. Browser fixtures belong only in an isolated site copy and must never ship in wwwroot.

- ECC runs 15 offline checks. See docs/agent-workflow.md for setup.
- Stop aborts the browser request and keeps partial text. Retry replaces that partial answer. Tenant changes reset the visible transcript and retry state.
- Saved history is an in-memory queue of ten completed exchanges per tenant. Restore is explicit and does not replay queries. Clear chat removes the current tenant’s transcript and queue. Answer timing measures client submission through stream completion.
- Isolated Chrome checks on /onboarding at 1264, 500 and 390 pixels covered Stop, Retry, focus, simulated clipboard success and denial, timing, tenant isolation, restore, clear, search navigation, draft protection and prompt editing. No live endpoint or OS clipboard was used.
- Markdown and typing changes have separate Chrome coverage in tests/portfolio-tools.browser.js. Load it before Blazor in an isolated site copy on /markdown, /typing and /portfolio. It mocks passage responses, clipboard denial and the download click. Allow 32 seconds of browser time and check body[data-check] for PASS. Passed at 390px and 1264px.
- Pomodoro and CV have separate checks in tests/timer-vision.browser.js. Use an isolated copy with local OpenCV, stub TF/face scripts and a virtual time budget of 280 seconds. Chrome passed both routes at 390px and 1264px with simulated notifications and synthetic video. No physical camera, OS notification or ML model was tested.
- Home and portfolio share Models/PortfolioProject.cs. Resume links to the existing PDF. Inject tests/profile.browser.js before Blazor in an isolated local site to check home links, mobile navigation, portfolio search/category filters and resume anchors. Chrome passed at 390px and 1264px.
- Portfolio Copy link encodes category and query only on demand. tests/profile.browser.js verifies page reload from a copied C# filter URL, denied clipboard fallback and switches between compact and full résumé modes. Both Chrome widths passed with a mock clipboard.
