/* Real-clock browser regression. Run on an isolated /typing build before Blazor starts. */
(async () => {
    if (location.pathname !== "/typing") return;
    const delay = ms => new Promise(r => setTimeout(r, ms));
    const q = s => document.querySelector(s);
    const get = window.fetch;
    window.fetch = (request, ...args) => String(request.url || request).endsWith("data/passages.json")
        ? Promise.resolve(Response.json([{ text: "tests ".repeat(140), attribution: "Timing fixture" }]))
        : get(request, ...args);
    const input = value => {
        const el = q(".tt-ghost-input");
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    try {
        while (!q(".tt-duration")) await delay(100);
        const reports = [];
        for (const duration of [15, 30, 60, 120, 120, 120]) {
            const button = [...document.querySelectorAll(".tt-duration button")].find(b => b.textContent === duration + "s");
            button.click();
            await delay(200);
            const started = performance.now();
            let words = 0;
            while (performance.now() - started < (duration - 1.6) * 1000) {
                for (const word of ["t", "te", "tes", "test", "tests", "tests "]) {
                    input(word);
                    await delay(185);
                }
                words++;
            }
            while (!q(".tt-results")) {
                if (performance.now() - started > (duration + 4) * 1000) throw Error("timeout");
                await delay(100);
            }
            const count = Number(q(".correct-color").textContent);
            const speed = Number(q(".tt-big-num").textContent);
            if (count !== words * 5 || speed !== Math.round(words * 60 / duration) || q(".tt-review"))
                throw Error(JSON.stringify({ duration, words, count, speed }));
            reports.push([duration, words, speed]);
            if (reports.length < 6) {
                q(".tt-retry").click();
                await delay(200);
            }
        }
        if (document.querySelectorAll(".tt-history tbody tr").length !== 5) throw Error("history limit");
        document.body.dataset.result = "PASS " + JSON.stringify(reports);
    } catch (error) { document.body.dataset.result = "FAIL " + error.message; }
})();
