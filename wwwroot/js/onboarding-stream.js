const onboardingRequests = new Map();
window.onboardingStream = {
    abort(requestId) {
        onboardingRequests.get(requestId)?.abort();
    },
    async streamQuery(baseUrl, tenantId, query, dotnetRef, requestId) {
        const controller = new AbortController();
        onboardingRequests.set(requestId, controller);
        try {
            await readOnboardingStream(baseUrl, tenantId, query, dotnetRef, controller.signal);
        } finally {
            onboardingRequests.delete(requestId);
        }
    }
};

async function readOnboardingStream(baseUrl, tenantId, query, dotnetRef, signal) {
    const response = await fetch(`${baseUrl}/tenants/${tenantId}/query/stream`, {
        signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query })
    });

    if (!response.ok || !response.body) {
        const text = await response.text();
        await dotnetRef.invokeMethodAsync("HandleError", text || `Stream request failed (${response.status})`);
        return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
        while (true) {
            const { done, value } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });
            buffer = buffer.replaceAll("\r\n", "\n");

            let boundary;
            while ((boundary = buffer.indexOf("\n\n")) >= 0) {
                const rawEvent = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                if (await dispatchEvent(rawEvent, dotnetRef)) return;
            }

            if (done) {
                if (buffer.trim()) await dispatchEvent(buffer, dotnetRef);
                return;
            }
        }
    } finally {
        // Stop consuming an open response after a terminal event or parser error.
        void reader.cancel().catch(() => {});
        reader.releaseLock();
    }
}

async function dispatchEvent(rawEvent, dotnetRef) {
    const lines = rawEvent.split("\n");
    let eventName = "message";
    const dataLines = [];

    for (const line of lines) {
        if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trim());
        }
    }

    const data = dataLines.join("\n");
    if (!data) {
        return;
    }

    switch (eventName) {
        case "toolLog":
            await dotnetRef.invokeMethodAsync("HandleToolLog", data);
            break;
        case "token":
            await dotnetRef.invokeMethodAsync("HandleToken", JSON.parse(data).text ?? "");
            break;
        case "contexts":
            await dotnetRef.invokeMethodAsync("HandleContexts", data);
            break;
        case "telemetry":
            await dotnetRef.invokeMethodAsync("HandleTelemetry", data);
            break;
        case "done":
            await dotnetRef.invokeMethodAsync("HandleDone");
            return true;
        case "error":
            await dotnetRef.invokeMethodAsync("HandleError", JSON.parse(data).message ?? data);
            return true;
    }
}
