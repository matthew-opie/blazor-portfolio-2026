const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../wwwroot/js/onboarding-stream.js"), "utf8");

async function replay(response) {
    const window = {};
    const calls = [];
    vm.runInNewContext(source, { window, TextDecoder, AbortController, fetch: async (url, options) => {
        assert.equal(url, "https://mock.invalid/tenants/tenant_002/query/stream");
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), { query: "test" });
        return response;
    } });
    await window.onboardingStream.streamQuery("https://mock.invalid", "tenant_002", "test", {
        invokeMethodAsync: async (...args) => calls.push(args)
    });
    return calls;
}

test("preserves UTF-8, event ordering and an unterminated final event", async () => {
    const bytes = new TextEncoder().encode('event: token\ndata: {"text":"£"}\n\nevent: done\ndata: {}');
    const body = new ReadableStream({
        start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
        }
    });
    assert.deepEqual(await replay(new Response(body)), [["HandleToken", "£"], ["HandleDone"]]);
});

test("HTTP failure reports an error without completing", async () => {
    assert.deepEqual(await replay(new Response("offline", { status: 503 })), [["HandleError", "offline"]]);
});

test("malformed token JSON rejects the interop call", async () => {
    await assert.rejects(replay(new Response("event: token\ndata: {\n\n")), { name: "SyntaxError" });
});

test("CRLF events terminate at done even with trailing tokens", async () => {
    const body = 'event: token\r\ndata: {"text":"ok"}\r\n\r\nevent: done\r\ndata: {}\r\n\r\nevent: token\r\ndata: {"text":"late"}';
    assert.deepEqual(await replay(new Response(body)), [["HandleToken", "ok"], ["HandleDone"]]);
});

test("an explicit error ends the stream", async () => {
    const body = 'event: error\ndata: {"message":"failed"}\n\nevent: done\ndata: {}';
    assert.deepEqual(await replay(new Response(body)), [["HandleError", "failed"]]);
});

test("stop aborts only the selected browser request", async () => {
    const window = {};
    let signal;
    const fetch = (_, options) => new Promise((resolve, reject) => {
        signal = options.signal;
        signal.addEventListener("abort", () => reject(signal.reason));
    });
    vm.runInNewContext(source, { window, fetch, AbortController });
    const stream = window.onboardingStream;
    const pending = stream.streamQuery("https://mock.invalid", "tenant_001", "test", {}, "new");
    stream.abort("old");
    assert.equal(signal.aborted, false);
    stream.abort("new");
    await assert.rejects(pending, { name: "AbortError" });
});
