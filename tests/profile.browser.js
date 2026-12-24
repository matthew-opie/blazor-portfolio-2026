/* Inject in the local browser smoke site before Blazor starts. No external requests. */
(async () => {
    const q = selector => document.querySelector(selector);
    const check = (ok, message) => { if (!ok) throw Error(message); };
    async function wait(predicate) {
        for (let i = 0; i < 180; i++) {
            if (predicate()) return;
            await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw Error(String(predicate));
    }
    try {
        await wait(() => q("main h1"));
        if (location.pathname === "/") {
            await wait(() => q(".portrait")?.naturalWidth > 0);
            const portrait = q(".portrait");
            check(portrait.currentSrc.includes("matthew-opie-"), "current headshot");
            check(q('script[type="application/ld+json"]') && q('link[rel="canonical"]').href === "https://www.mattopie.com/", "home identity");
            check(portrait.currentSrc.endsWith(".webp") && portrait.fetchPriority === "high", "responsive portrait");
            check(!window.cvEngine, "vision engine loaded on home");
            check(document.documentElement.scrollWidth <= innerWidth, "home overflow");
            const modes = document.querySelectorAll(".modes button");
            modes[1].click();
            await wait(() => !q(".image-plane canvas").hidden && modes[1].getAttribute("aria-pressed") === "true");
            modes[2].click();
            await wait(() => q(".image-plane canvas").width === 152 && !modes[2].disabled);
            modes[0].click();
            await wait(() => q(".image-plane canvas").hidden);
            q('a[href="#lens-inspection"]').click();
            const panel = q("#lens-inspection");
            await wait(() => panel.getBoundingClientRect().top < innerHeight && location.hash === "#lens-inspection");
            const samples = panel.querySelectorAll("button");
            samples[1].click();
            await wait(() => panel.textContent.includes("Only the package rim"));
            samples[2].click();
            await wait(() => panel.textContent.includes("A speck") && samples[2].getAttribute("aria-pressed") === "true");
            check(panel.querySelector('a[href*="US12517006B2"]'), "patent record");
            window.scrollTo(0, 0);
            q(".jump-toggle").focus();
            q(".jump-toggle").click();
            const dialog = q("#site-finder");
            await wait(() => dialog.open && document.activeElement === dialog.querySelector("input"));
            const find = document.activeElement;
            find.value = "qdrant";
            find.dispatchEvent(new Event("input", { bubbles: true }));
            check(dialog.querySelectorAll("a:not([hidden])").length === 1, "finder results");
            find.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
            check(document.activeElement.pathname === "/onboarding", "finder navigation");
            q(".finder-close").click();
            await wait(() => !dialog.open && document.activeElement === q(".jump-toggle"));
            for (const route of ["/resume", "/portfolio", "/cv", "/onboarding"])
                check(q('main a[href="' + route + '"]'), route);
            const toggle = q(".nav-toggle");
            if (toggle.offsetWidth) {
                toggle.click();
                await wait(() => q(".nav-body.open"));
                toggle.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
                await wait(() => !q(".nav-body.open") && document.activeElement === toggle);
                toggle.click();
                await wait(() => q(".nav-body.open"));
                q('.nav-links a[href="portfolio"]').click();
                await wait(() => q("#project-search") && !q(".nav-body.open"));
                await wait(() => q('link[rel="canonical"]')?.href === "https://www.mattopie.com/portfolio");
                check(!q('script[type="application/ld+json"]'), "stale profile after navigation");
            }
        } else if (location.pathname === "/portfolio") {
            const cards = () => document.querySelectorAll(".project-entry");
            if (location.search) {
                await wait(() => q("#project-search")?.value === "C#" && cards().length === 3);
                check(q('.categories button[aria-pressed="true"]').textContent === "Tools", "shared category");
                check(document.documentElement.scrollWidth <= innerWidth, "shared link overflow");
                document.body.dataset.check = "PASS shared portfolio " + innerWidth;
                return;
            }
            check(cards().length === 6, "all projects");
            const search = q("#project-search");
            const type = value => {
                search.value = value;
                search.dispatchEvent(new Event("input", { bubbles: true }));
            };
            type("qDRant");
            await wait(() => cards().length === 1 && q(".project-entry a").pathname === "/onboarding");
            q("summary").click();
            check(q("details").open, "engineering notes");
            type("no-such-project");
            await wait(() => q(".reset-filter"));
            q(".reset-filter").click();
            await wait(() => cards().length === 6 && document.activeElement === search);
            q(".categories button:last-child").click();
            await wait(() => cards().length === 3);
            const tag = Array.from(document.querySelectorAll(".tech button")).find(b => b.textContent === "C#");
            tag.click();
            await wait(() => search.value === "C#" && cards().length === 3);
            let shared;
            let deny = false;
            Object.defineProperty(navigator, "clipboard", { value: { writeText: async url => {
                if (deny) throw Error("denied");
                shared = new URL(url);
            } } });
            q(".share-link").click();
            await wait(() => shared?.searchParams.get("q") === "C#" && shared.searchParams.get("category") === "Tools");
            deny = true;
            q(".share-link").click();
            await wait(() => q(".manual-link")?.value === shared.href);
            q(".reset-filter").click();
            await wait(() => cards().length === 6 && !q(".manual-link"));
            location.replace(shared.href);
            return;
        } else if (location.pathname === "/resume") {
            check(q('main a[download]').pathname === "/documents/resume.pdf", "PDF");
            const opened = () => document.querySelectorAll("details.job-description[open]").length;
            check(opened() === 6, "full résumé");
            q(".compact-view").click();
            await wait(() => opened() === 0);
            q(".job-description summary").click();
            await wait(() => opened() === 1);
            q(".full-view").click();
            await wait(() => opened() === 6);
            for (const link of document.querySelectorAll(".resume-nav a"))
                check(document.getElementById(link.hash.slice(1)), link.hash);
            q('.resume-nav a[href$="#resume-experience"]').click();
            await wait(() => location.hash === "#resume-experience" &&
                q("#resume-experience").getBoundingClientRect().top >= 63 &&
                q("#resume-experience").getBoundingClientRect().top < 175);
        } else return;
        check(document.documentElement.scrollWidth <= innerWidth, "horizontal overflow");
        document.body.dataset.check = "PASS " + location.pathname + " " + innerWidth;
    } catch (error) {
        document.body.dataset.check = "FAIL " + error.message + " at " + location.search +
            " input=" + q("#project-search")?.value + " count=" + document.querySelectorAll(".project-entry").length;
    }
})();
