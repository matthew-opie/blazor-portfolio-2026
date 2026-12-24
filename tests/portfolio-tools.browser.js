/* Inject only into an isolated browser fixture before Blazor starts. */
(async () => {
    const q = selector => document.querySelector(selector);
    async function wait(predicate) {
        for (let i = 0; i < 200; i++) {
            if (predicate()) return;
            await new Promise(resolve => setTimeout(resolve, 40));
        }
        throw Error(String(predicate));
    }
    function input(element, value) {
        element.value = value;
        element.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function check(condition, label) {
        if (!condition) throw Error(label);
    }
    function fits() {
        check(document.documentElement.scrollWidth <= innerWidth, "horizontal overflow");
    }

    try {
        if (location.pathname === "/markdown") {
            await wait(() => q(".mp-editor")?.value);
            const editor = q(".mp-editor");
            check(editor.scrollTop === 0, "editor starts scrolled");
            input(editor, "test");
            editor.setSelectionRange(0, 4);
            editor.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true }));
            await wait(() => q(".mp-preview strong")?.textContent === "test");
            input(editor, "abc\n\n".repeat(120));
            q(".mp-sync input").click();
            await wait(() => q(".mp-body").dataset.sync === "true");
            editor.scrollTop = editor.scrollHeight;
            editor.dispatchEvent(new Event("scroll"));
            await wait(() => q(".mp-preview").scrollTop > 0);
            const source = "# Café\n\n**Hello**";
            input(editor, source);
            await wait(() => q(".mp-preview strong")?.textContent === "Hello");
            fits();
            q(".mp-view-preview").click();
            await wait(() => !editor.offsetWidth && q(".mp-preview").offsetWidth);
            q(".mp-view-write").click();
            await wait(() => !q(".mp-preview").offsetWidth && editor.offsetWidth);
            check(editor.value === source, "lost source");
            q(".mp-view-split").click();
            await wait(() => q(".mp-preview").offsetWidth && editor.offsetWidth);
            let file;
            const create = URL.createObjectURL.bind(URL);
            URL.createObjectURL = blob => { file = blob; return create(blob); };
            let filename;
            HTMLAnchorElement.prototype.click = function () { filename = this.download; };
            q(".mp-download").click();
            await wait(() => filename);
            check(filename.endsWith(".md") && await file.text() === source, "download contents");
            Object.defineProperty(navigator, "clipboard", {
                value: { writeText: async () => { throw new Error("blocked"); } }
            });
            q(".mp-copy-btn").click();
            await wait(() => q(".mp-feedback").textContent.includes("unavailable"));
            input(editor, "");
            await wait(() => q(".mp-download").disabled);
        } else if (location.pathname === "/typing") {
            const original = window.fetch;
            let loads = 0;
            window.fetch = async (url, options) => {
                if (!String(url.url || url).endsWith("data/passages.json")) return original(url, options);
                if (++loads === 1) return new Response(null, { status: 503 });
                return Response.json([{ text: "quick fox", attribution: "Fixture" }]);
            };
            await wait(() => q("#typing-test [role=alert]"));
            q(".tt-restart-btn").click();
            await wait(() => q(".tt-duration"));
            const field = q(".tt-ghost-input");
            q(".tt-duration button").click();
            await wait(() => q(".tt-countdown").textContent.trim() === "15" && document.activeElement === field);
            input(field, "quack ");
            await wait(() => !field.value);
            input(field, "fox ");
            await wait(() => q(".tt-retry"));
            check(q(".tt-review").textContent.includes("quack") && q(".tt-review").textContent.includes("quick"), "review");
            fits();
            q(".tt-retry").click();
            await wait(() => q("#ttw-0")?.textContent.trim() === "quick" && document.activeElement === field);
            check(q(".tt-countdown").textContent.trim() === "15", "duration reset");
            input(field, "quick ");
            await wait(() => !field.value);
            input(field, "fox ");
            await wait(() => q(".tt-results"));
            check(!q(".tt-review"), "stale mistakes");
            q(".tt-retry").click();
            await wait(() => !field.disabled && !field.value);
            input(field, "qui");
            await wait(() => q(".tt-duration button").disabled);
            await new Promise(resolve => setTimeout(resolve, 15500));
            await wait(() => q(".tt-results"));
            check(q(".correct-color").textContent === "3" && q(".wrong-color").textContent === "0", "partial word");
            check(q(".tt-results").textContent.includes("15s"), "deadline");
            check(document.querySelectorAll(".tt-history tbody tr").length === 3, "round history");
        } else if (location.pathname === "/portfolio") {
            await wait(() => document.body.innerText.includes("Review missed words") && document.body.innerText.includes("Download the Markdown"));
        } else return;
        fits();
        document.body.dataset.check = "PASS " + location.pathname + " " + innerWidth;
    } catch (error) {
        document.body.dataset.check = "FAIL " + error.message;
    }
})();
