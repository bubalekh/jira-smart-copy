import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const scripts = ["constants.js", "locales.js", "content.js"]
    .map(name => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8"))
    .join("\n");
const taskId = "TASK-123";
const url = `https://jira.example.com/browse/${taskId}?a=1&b=2`;
const summary = 'R&D <draft> "example"';

async function loadContentScript(settings = {}) {
    const listeners = new Map();
    const toasts = [];
    const writes = [];
    const wrapper = {
        dataset: {},
        querySelector: () => null,
        addEventListener: (type, listener) => listeners.set(type, listener)
    };
    const context = {
        Blob,
        ClipboardItem: class { constructor(data) { this.data = data; } },
        navigator: {
            clipboard: {
                write: async items => { writes.push(items[0].data); },
                writeText: async text => { writes.push(text); }
            }
        },
        chrome: {
            storage: {
                local: { get: (keys, callback) => queueMicrotask(() => callback(settings)) },
                onChanged: { addListener() {} }
            }
        },
        window: { location: new URL(url), getSelection: () => "" },
        document: {
            addEventListener: (type, listener) => listeners.set(type, listener),
            querySelector: selector => {
                if (selector === "#summary-val") return { innerText: summary };
                if (selector.includes("copy-link-button-wrapper")) return wrapper;
                return null;
            },
            getElementById: () => null,
            createElement: () => ({ style: {} }),
            body: { appendChild: toast => toasts.push(toast.innerText) }
        },
        MutationObserver: class { observe() {} },
        requestAnimationFrame() {},
        setTimeout() {}
    };
    runInNewContext(scripts, context);
    function copy(target = {}) {
        const data = {};
        let prevented = false;
        listeners.get("copy")({
            target,
            clipboardData: { setData: (type, value) => { data[type] = value; } },
            preventDefault: () => { prevented = true; }
        });
        return { data, prevented };
    }
    function clickCopyButton() {
        listeners.get("click")({ preventDefault() {}, stopImmediatePropagation() {} });
    }
    return { context, copy, clickCopyButton, writes, toasts };
}

for (const [format, expected] of Object.entries({
    slack: `<${url}|${taskId}> ${summary}`,
    markdown: `[${taskId}](${url}) ${summary}`,
    plain: `${taskId} ${summary}`
})) {
    test(`copy event writes ${format} without stripping angle brackets`, async () => {
        const { copy, toasts } = await loadContentScript({ format, copyMode: "full" });
        assert.deepEqual(copy(), { data: { "text/plain": expected }, prevented: true });
        assert.equal(toasts.length, 1);
    });
}

test("HTML copy writes rich text and a plain-text fallback", async () => {
    const { copy } = await loadContentScript({ copyMode: "full" });
    assert.deepEqual(copy(), {
        data: {
            "text/plain": `${taskId} ${summary}`,
            "text/html": `<a href="${url.replace("&", "&amp;")}">${taskId}</a> R&amp;D &lt;draft&gt; &quot;example&quot;`
        },
        prevented: true
    });
});

test("ordinary copy is preserved for page and input selections", async () => {
    const { context, copy, toasts } = await loadContentScript();
    context.window.getSelection = () => "selected text";
    assert.deepEqual(copy(), { data: {}, prevented: false });
    context.window.getSelection = () => "";
    assert.deepEqual(copy({ selectionStart: 0, selectionEnd: 4 }), { data: {}, prevented: false });
    assert.equal(toasts.length, 0);
});

test("copy does not include the summary in ID-only mode", async () => {
    const { copy } = await loadContentScript({ format: "plain" });
    assert.deepEqual(copy(), { data: { "text/plain": taskId }, prevented: true });
});

test("ordinary copy is preserved when the extension shortcut is disabled", async () => {
    const { copy } = await loadContentScript({ replaceShortcut: false });
    assert.deepEqual(copy(), { data: {}, prevented: false });
});

test("Jira button writes Slack syntax as plain text", async () => {
    const { clickCopyButton, writes } = await loadContentScript({ replaceDefault: true, format: "slack" });
    clickCopyButton();
    assert.deepEqual(writes, [`<${url}|${taskId}>`]);
});

test("Jira button writes both rich and plain representations for HTML", async () => {
    const { clickCopyButton, writes } = await loadContentScript({ replaceDefault: true });
    clickCopyButton();
    const [data] = writes;
    assert.equal(await data["text/plain"].text(), taskId);
    assert.equal(await data["text/html"].text(), `<a href="${url.replace("&", "&amp;")}">${taskId}</a>`);
});
