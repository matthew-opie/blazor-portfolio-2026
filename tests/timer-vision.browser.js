/* Isolated browser test only. Load before Blazor.
   Serve local OpenCV and stub the unused TensorFlow/face scripts. */
(async () => {
    const q = s => document.querySelector(s);
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const check = (ok, label) => { if (!ok) throw Error(label); };
    async function wait(predicate) {
        for (let i = 0; i < 300; i++) {
            if (predicate()) return;
            await delay(60);
        }
        throw Error(String(predicate));
    }
    function input(el, value) {
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
    }

    async function timer() {
        let requests = 0;
        window.notifications = {
            isSupported: () => true, getPermission: () => "default",
            requestPermission: () => { requests++; return "denied"; }, show() {}
        };
        await wait(() => q(".enable-alerts"));
        check(requests === 0, "unexpected permission prompt");
        q(".enable-alerts").click();
        await wait(() => q(".notification-hint"));
        input(q("#duration"), 1);
        await wait(() => q(".time-display").textContent === "1:00");
        q(".tab:nth-child(2)").click();
        await wait(() => q("#duration").value === "5");
        input(q("#duration"), 2);
        await wait(() => q(".time-display").textContent === "2:00");
        q(".duration-default").click();
        await wait(() => q("#duration").value === "5");
        q(".tab").click();
        await wait(() => q("#duration").value === "1");
        for (let n = 1; n <= 4; n++) {
            q(".btn-main").click();
            await wait(() => q("#duration").disabled && q(".btn-main").textContent.trim() === "Pause");
            if (n === 1) {
                q(".btn-main").click();
                await wait(() => q(".btn-main").textContent.trim() === "Resume");
                q(".btn-main").click();
            }
            await delay(61000);
            await wait(() => q(".btn-main").textContent.includes("Break"));
            check(q(".btn-main").textContent.includes(n === 4 ? "Long" : "Short"), "cycle " + n);
            check(document.querySelectorAll(".session-dot.filled").length === n, "dots");
            check(q(".session-label").textContent.includes(n + " min focused"), "focus total");
            if (n < 4) q(".btn-minor").click();
        }
        q(".btn-main").click();
        await wait(() => q(".mode-long-break") && q(".btn-main").textContent.trim() === "Pause");
    }

    async function playground() {
        // Headless virtual time can advance without a compositor refresh.
        // Schedule synthetic video frames on the same clock as the assertions.
        window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 33);
        window.cancelAnimationFrame = clearTimeout;
        // Use an asymmetric frame so mirror errors show up in pixel checks.
        const frame = document.createElement("canvas");
        frame.width = 160;
        frame.height = 100;
        const ctx = frame.getContext("2d");
        ctx.fillStyle = "red"; ctx.fillRect(0, 0, 80, 100);
        ctx.fillStyle = "blue"; ctx.fillRect(80, 0, 80, 100);
        let requests = 0, stopped = 0;
        Object.defineProperty(navigator, "mediaDevices", { value: {
            async getUserMedia() {
                if (++requests === 1) throw Error("camera denied");
                return { getTracks: () => [{ stop: () => stopped++ }] };
            }
        }});
        await wait(() => window.cvEngine);
        const init = cvEngine.init;
        Object.assign(frame, { videoWidth: 160, videoHeight: 100, readyState: 4, play: async () => {} });
        cvEngine.init = (_, canvas) => init(frame, canvas);
        const fetch = window.fetch;
        window.fetch = (resource, options) => {
            const path = new URL(resource.url || resource, location.href).pathname;
            if (path.startsWith("/lib/cv/") || path.startsWith("/data/")) return Promise.resolve(new Response(""));
            return fetch(resource, options);
        };
        await wait(() => q(".cv-load-btn"));
        check(requests === 0, "unexpected camera request");
        q(".sample-photo").click();
        await wait(() => q(".compare-split") && q(".cv-canvas").width === 400);
        check(document.querySelectorAll(".tool-btn").length === 14, "photo tools");
        const photo = q(".cv-canvas");
        const sample = () => photo.getContext("2d")
            .getImageData(Math.floor(photo.width * 0.75), Math.floor(photo.height / 2), 1, 1).data.join();
        const edge = sample();
        Array.from(document.querySelectorAll(".tool-btn")).find(el => el.textContent === "Invert").click();
        await wait(() => sample() !== edge);
        let saved;
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () { saved = this.download; };
        q(".save-frame").click();
        await wait(() => saved === "mattopie-invert.png");
        HTMLAnchorElement.prototype.click = click;
        q(".stop-camera").click();
        await wait(() => q(".sample-photo"));
        async function choose(file) {
            const selection = new DataTransfer();
            selection.items.add(file);
            const input = q(".local-photo input");
            input.files = selection.files;
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }
        await choose(new File(["text"], "bad.txt", { type: "text/plain" }));
        await wait(() => q(".cv-loader p")?.textContent.includes("JPEG"));
        const blob = await new Promise(resolve => frame.toBlob(resolve));
        await choose(new File([blob], "test.png", { type: "image/png" }));
        await wait(() => q(".stop-camera") && photo.width === 160);
        check(requests === 0, "camera requested in photo mode");
        q(".stop-camera").click();
        await wait(() => q(".sample-photo"));
        input(q("#tool-filter"), "nothingmatches");
        await wait(() => q(".cv-tools-scroll .cv-action"));
        q(".cv-tools-scroll .cv-action").click();
        await wait(() => q(".tool-btn"));
        input(q("#tool-filter"), "gaussian");
        await wait(() => q(".tool-btn")?.textContent === "Gaussian Blur");
        q(".tool-btn").click();
        await wait(() => q(".reset-sliders"));
        input(q(".sliders input"), 15);
        await wait(() => !q(".reset-sliders").disabled);
        q(".reset-sliders").click();
        await wait(() => q(".sliders input").value === "5");
        input(q("#tool-filter"), "invert");
        await wait(() => q(".tool-btn")?.textContent === "Invert");
        q(".tool-btn").click();
        q(".cv-load-btn").click();
        await wait(() => q(".cv-loader p")?.textContent.includes("camera denied"));
        q(".cv-load-btn").click();
        await wait(() => q(".stop-camera"));
        q(".cv-options .option-check input").click();
        await wait(() => q(".compare-split"));
        const canvas = q(".cv-canvas");
        const pixel = x => canvas.getContext("2d").getImageData(x, 30, 1, 1).data.slice(0, 3).join();
        await wait(() => pixel(55) === "0,0,255" && pixel(130) === "0,255,255");
        input(q(".compare-split"), 20);
        await wait(() => pixel(55) === "255,255,0");
        const options = document.querySelectorAll(".cv-options input[type=checkbox]");
        options[1].click();
        await wait(() => pixel(10) === "255,0,0" && pixel(55) === "0,255,255");
        options[2].click();
        await wait(() => q(".compare-split").disabled);
        options[2].click();
        await wait(() => !q(".compare-split").disabled);
        options[0].click();
        await wait(() => pixel(10) === "0,255,255");
        q(".stop-camera").click();
        await wait(() => q(".cv-load-btn") && stopped === 1 && canvas.width === 0);
        q(".cv-load-btn").click();
        await wait(() => q(".stop-camera") && pixel(10) === "0,255,255");
        q(".stop-camera").click();
        await wait(() => stopped === 2);
    }

    try {
        if (location.pathname === "/pomodoro") await timer();
        else if (location.pathname === "/cv") await playground();
        else return;
        check(document.documentElement.scrollWidth <= innerWidth, "horizontal overflow");
        document.body.dataset.check = "PASS " + location.pathname + " " + innerWidth;
    } catch (error) {
        document.body.dataset.check = "FAIL " + error.message + " " +
            (q(".cv-loader p")?.textContent || q(".time-display")?.textContent || "");
    }
})();
