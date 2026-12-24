/* Endurance checks for the local isolated browser build. Use a real clock. */
(async () => {
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const q = selector => document.querySelector(selector);
    async function wait(predicate, limit = 15000) {
        const start = performance.now();
        while (!predicate()) {
            if (performance.now() - start > limit) throw Error(String(predicate));
            await delay(100);
        }
    }
    const assert = (ok, what) => { if (!ok) throw Error(what); };
    async function photos() {
        await wait(() => q(".sample-photo"));
        let processed = 0;
        for (let round = 0; round < 3; round++) {
            q(".sample-photo").click();
            await wait(() => q(".compare-split") && q(".cv-canvas").width > 0);
            const buttons = [...document.querySelectorAll(".tool-btn")];
            assert(buttons.length === 14, "unexpected photo tools");
            for (const button of buttons) {
                button.click();
                await wait(() => button.getAttribute("aria-pressed") === "true");
                await delay(400);
                const split = q(".compare-split");
                split.value = round === 1 ? 10 : 60;
                split.dispatchEvent(new Event("input", { bubbles: true }));
                await delay(400);
                const canvas = q(".cv-canvas");
                assert(canvas.width === 400 && canvas.height === 400, "render failed for " + button.textContent);
                assert(!q(".cv-options [role=status]"), "status error for " + button.textContent);
                processed++;
            }
            q(".stop-camera").click();
            await wait(() => q(".sample-photo") && q(".cv-canvas").width === 0);
        }
        return processed + " photo renders";
    }
    async function timer() {
        window.notifications = { isSupported: () => true, getPermission: () => "default", show() {} };
        await wait(() => q("#duration"));
        const slider = q("#duration");
        slider.value = "1";
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(() => q(".time-display").textContent === "1:00");
        for (let cycle = 1; cycle <= 4; cycle++) {
            q(".btn-main").click();
            await wait(() => q(".btn-main").textContent.trim() === "Pause");
            if (cycle === 1) {
                await delay(7200);
                q(".btn-main").click();
                await wait(() => q(".btn-main").textContent.trim() === "Resume");
                const paused = q(".time-display").textContent;
                await delay(3000);
                assert(paused === q(".time-display").textContent, "timer drifted while paused");
                q(".btn-main").click();
            }
            await wait(() => q(".btn-main").textContent.includes("Break"), 70000);
            assert(q(".btn-main").textContent.includes(cycle === 4 ? "Long" : "Short"), "wrong break");
            assert(q(".session-label").textContent.includes(cycle + " min focused"), "incorrect minutes");
            q(".btn-minor").click();
            await wait(() => !slider.disabled);
        }
        return "four real focus cycles";
    }
    try {
        const result = await (location.pathname === "/pomodoro" ? timer() : photos());
        document.body.dataset.result = "PASS " + result;
    } catch (e) {
        document.body.dataset.result = "FAIL " + e.message;
    }
})();
