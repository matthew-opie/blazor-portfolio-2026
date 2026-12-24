(() => {
    const finder = () => document.getElementById("site-finder");
    const search = dialog => dialog.querySelector("input");
    const links = dialog => [...dialog.querySelectorAll(".finder-results a")];

    function filter(dialog) {
        const term = search(dialog).value.trim().toLocaleLowerCase();
        let count = 0;
        for (const link of links(dialog)) {
            const text = [link.innerText || link.textContent, link.dataset.terms, link.pathname].join(" ");
            link.hidden = !text.toLocaleLowerCase().includes(term);
            if (!link.hidden) count++;
        }
        dialog.querySelector('[role="status"]').textContent =
            count ? count + (count === 1 ? " result" : " results") : "No results. Try another term.";
    }

    function handleKey(event) {
        const dialog = event.currentTarget;
        const results = links(dialog).filter(link => !link.hidden);
        if (!results.length || event.isComposing) return;
        if (event.key === "Enter" && event.target === search(dialog)) {
            event.preventDefault();
            results[0].click();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const items = [search(dialog), ...results];
            const current = items.indexOf(event.target);
            const step = event.key === "ArrowDown" ? 1 : -1;
            items[(Math.max(0, current) + items.length + step) % items.length].focus();
        }
    }

    function open() {
        const dialog = finder();
        if (!dialog || dialog.open || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return;
        const input = search(dialog);
        input.value = "";
        input.oninput = () => filter(dialog);
        dialog.onkeydown = handleKey;
        dialog.onclick = event => {
            if (event.target.closest("a")) dialog.close();
            if (event.target !== dialog) return;
            const box = dialog.getBoundingClientRect();
            if (event.clientX < box.left || event.clientX > box.right ||
                event.clientY < box.top || event.clientY > box.bottom) dialog.close();
        };
        dialog.showModal();
        filter(dialog);
        input.focus();
    }

    document.addEventListener("keydown", event => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey ||
            event.key.toLowerCase() !== "k" || event.isComposing || event.defaultPrevented) return;
        if (event.target instanceof Element &&
            event.target.closest('textarea, [contenteditable="true"], input:not(.tt-ghost-input)')) return;
        if (!finder() || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return;
        event.preventDefault();
        open();
    });

    window.siteNavigation = {
        open,
        close: () => finder()?.close(),
        focusMain() {
            const main = document.getElementById("main-content");
            main?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
        }
    };
})();
