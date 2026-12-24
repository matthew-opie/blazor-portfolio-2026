window.markdownEditor = {
    download(source) {
        const file = new Blob([source], { type: "text/markdown;charset=utf-8" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "document.md";
        try {
            link.click();
        } finally {
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }
    },
    init: (el, value) => {
        if (!el) return;
        el.value = value;
        el.setSelectionRange(0, 0);
        el.scrollTop = 0;
        el.focus({ preventScroll: true });
        const workspace = el.closest("#markdown-previewer");
        el.onkeydown = event => {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.isComposing) return;
            const key = event.key.toLowerCase();
            if (key !== "b" && key !== "i") return;
            event.preventDefault();
            workspace.querySelector('[data-format="' + key + '"]')?.click();
        };
        el.onscroll = () => {
            const preview = workspace.querySelector('.mp-body[data-sync="true"] .mp-preview');
            if (!preview) return;
            const range = el.scrollHeight - el.clientHeight;
            preview.scrollTop = range > 0 ? el.scrollTop / range * (preview.scrollHeight - preview.clientHeight) : 0;
        };
    },
    insertAtCursor: (el, before, after) => {
        if (!el) return '';
        const start = el.selectionStart;
        const end   = el.selectionEnd;
        const sel   = el.value.substring(start, end);
        const ins   = before + sel + (after || '');
        el.value    = el.value.substring(0, start) + ins + el.value.substring(end);
        const cursor = start + before.length + (after ? sel.length : 0);
        el.setSelectionRange(cursor, cursor);
        el.focus();
        return el.value;
    }
};

window.typingTest = {
    init: (el) => {
        if (el) { el.value = ''; el.focus(); }
    },
    focus: (el) => {
        if (el) el.focus();
    },
    clearInput: (el) => {
        if (el) { el.value = ''; el.focus(); }
    },
    setInputValue: (el, val) => {
        if (!el) return;
        el.value = val;
        el.setSelectionRange(val.length, val.length);
        el.focus();
    },
    scrollToWord: (container, wordId) => {
        const word = document.getElementById(wordId);
        if (!container || !word) return;
        const cRect = container.getBoundingClientRect();
        const wRect = word.getBoundingClientRect();
        const relTop = wRect.top - cRect.top + container.scrollTop;
        const lineH  = word.offsetHeight || 32;
        container.scrollTop = Math.max(0, relTop - lineH - 2);
    }
};

window.notifications = {
    isSupported: () => 'Notification' in window,
    getPermission: () => Notification.permission,
    requestPermission: async () => await Notification.requestPermission(),
    show: (title, body, icon) => {
        if (Notification.permission === 'granted') {
            new Notification(title, { body, icon });
        }
        if (navigator.vibrate) {
            navigator.vibrate([100, 200, 100]);
        }
    }
};
window.onboardingChat = {
    revealLatestQuestion(transcript) {
        const questions = transcript?.querySelectorAll(".chat-bubble--user");
        const latest = questions?.[questions.length - 1];
        if (!latest) return;
        transcript.scrollTop += latest.getBoundingClientRect().top - transcript.getBoundingClientRect().top - 8;
    },
    revealMatch(transcript) {
        const match = transcript?.querySelector(".chat-content > mark");
        if (!match) return;
        const bounds = transcript.getBoundingClientRect();
        const target = match.getBoundingClientRect();
        transcript.scrollTop += target.top - bounds.top - (transcript.clientHeight - target.height) / 2;
    }
};
