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

async function loadContentScript(settings = {}, { locationUrl = url } = {}) {
    const docListeners = new Map();
    const wrapperListeners = new Map();
    const onChangedListeners = [];
    const scheduledTimeouts = [];
    const toasts = [];
    const writes = [];
    const wrapper = {
        dataset: {},
        querySelector: () => null,
        addEventListener: (type, listener) => wrapperListeners.set(type, listener)
    };
    const context = {
        URL,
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
                onChanged: { addListener: listener => onChangedListeners.push(listener) }
            }
        },
        window: { location: new URL(locationUrl), getSelection: () => "" },
        document: {
            addEventListener: (type, listener) => docListeners.set(type, listener),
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
        setTimeout: fn => { scheduledTimeouts.push(fn); }
    };
    runInNewContext(scripts, context);
    function copy(target = {}) {
        const data = {};
        let prevented = false;
        docListeners.get("copy")({
            target,
            clipboardData: { setData: (type, value) => { data[type] = value; } },
            preventDefault: () => { prevented = true; }
        });
        return { data, prevented };
    }
    function clickCopyButton() {
        wrapperListeners.get("click")({ preventDefault() {}, stopImmediatePropagation() {} });
    }
    function clickDocument(target, eventProps = {}) {
        let prevented = false;
        let stoppedImmediate = false;
        docListeners.get("click")({
            button: 0,
            metaKey: false,
            ctrlKey: false,
            shiftKey: false,
            altKey: false,
            defaultPrevented: false,
            target,
            preventDefault: () => { prevented = true; },
            stopImmediatePropagation: () => { stoppedImmediate = true; },
            ...eventProps
        });
        return { prevented, stoppedImmediate };
    }
    function flushTimeouts() {
        while (scheduledTimeouts.length) {
            scheduledTimeouts.shift()();
        }
    }
    function changeStorage(changes, area = "local") {
        for (const listener of onChangedListeners) {
            listener(changes, area);
        }
    }
    return { context, copy, clickCopyButton, clickDocument, flushTimeouts, changeStorage, writes, toasts };
}

function createAnchor({ href, target, rel, editable = false, interactiveChild = null } = {}) {
    const attrs = new Map();
    if (href !== undefined) attrs.set("href", href);
    if (target !== undefined) attrs.set("target", target);
    if (rel !== undefined) attrs.set("rel", rel);
    const anchor = {
        get target() { return attrs.get("target") ?? ""; },
        hasAttribute: name => attrs.has(name),
        getAttribute: name => attrs.get(name) ?? null,
        setAttribute: (name, value) => attrs.set(name, String(value)),
        removeAttribute: name => attrs.delete(name),
        contains: node => node === anchor || node === interactiveChild,
        closest: selector => {
            if (selector === "a[href]" && attrs.has("href")) return anchor;
            if (selector === "[contenteditable='true']" && editable) return {};
            return null;
        }
    };
    return anchor;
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

for (const href of [
    "/browse/ABC-123",
    "/jira/browse/ABC-123",
    "/issues/ABC-123",
    "/jira/software/c/projects/ABC/issues/ABC-123",
    "https://acme.atlassian.net/browse/ABC-123?searchSessionId=123"
]) {
    test(`opens Jira Cloud ticket link ${href} in a new tab by default`, async () => {
        const { clickDocument, flushTimeouts } = await loadContentScript(
            {},
            { locationUrl: "https://acme.atlassian.net/issues?filter=100" }
        );
        const anchor = createAnchor({ href, target: "_self", rel: "noreferrer" });
        const result = clickDocument(anchor);

        assert.deepEqual(result, { prevented: false, stoppedImmediate: true });
        assert.equal(anchor.getAttribute("target"), "_blank");
        assert.equal(anchor.getAttribute("rel"), "noreferrer noopener");

        flushTimeouts();
        assert.equal(anchor.getAttribute("target"), "_self");
        assert.equal(anchor.getAttribute("rel"), "noreferrer");
    });
}

test("opens ticket link inside modal/side-panel even when selectedIssue matches", async () => {
    const { clickDocument, flushTimeouts } = await loadContentScript(
        {},
        { locationUrl: "https://acme.atlassian.net/issues?filter=100&selectedIssue=ABC-123" }
    );
    const anchor = createAnchor({ href: "/browse/ABC-123" });
    const result = clickDocument(anchor);

    assert.deepEqual(result, { prevented: false, stoppedImmediate: true });
    assert.equal(anchor.getAttribute("target"), "_blank");
    assert.equal(anchor.getAttribute("rel"), "noopener");

    flushTimeouts();
    assert.equal(anchor.hasAttribute("target"), false);
    assert.equal(anchor.hasAttribute("rel"), false);
});

test("does not intercept self-links on a full issue page", async () => {
    const { clickDocument } = await loadContentScript(
        {},
        { locationUrl: "https://acme.atlassian.net/browse/ABC-123" }
    );
    const anchor = createAnchor({ href: "/browse/ABC-123#comment-1", target: "_self" });
    assert.deepEqual(clickDocument(anchor), { prevented: false, stoppedImmediate: false });
    assert.equal(anchor.getAttribute("target"), "_self");
});

test("opens linked issues in a new tab from a full issue page", async () => {
    const { clickDocument } = await loadContentScript(
        {},
        { locationUrl: "https://acme.atlassian.net/browse/ABC-123" }
    );
    const anchor = createAnchor({ href: "/browse/ABC-456", target: "_self" });
    assert.deepEqual(clickDocument(anchor), { prevented: false, stoppedImmediate: true });
    assert.equal(anchor.getAttribute("target"), "_blank");
});

test("preserves project links, external links, modified clicks, editable links, and nested buttons", async () => {
    const { clickDocument } = await loadContentScript(
        {},
        { locationUrl: "https://acme.atlassian.net/issues?filter=100" }
    );

    const projectAnchor = createAnchor({ href: "/browse/ABC?searchSessionId=1", target: "_self" });
    assert.deepEqual(clickDocument(projectAnchor), { prevented: false, stoppedImmediate: false });

    const externalAnchor = createAnchor({ href: "https://example.com/browse/ABC-123" });
    assert.deepEqual(clickDocument(externalAnchor), { prevented: false, stoppedImmediate: false });

    const cmdClickAnchor = createAnchor({ href: "/browse/ABC-123", target: "_self" });
    assert.deepEqual(clickDocument(cmdClickAnchor, { metaKey: true }), { prevented: false, stoppedImmediate: false });

    const editableAnchor = createAnchor({ href: "/browse/ABC-123", editable: true });
    assert.deepEqual(clickDocument(editableAnchor), { prevented: false, stoppedImmediate: false });

    const buttonChild = { closest: s => (s === "a[href]" ? nestedAnchor : buttonChild) };
    const nestedAnchor = createAnchor({ href: "/browse/ABC-123", interactiveChild: buttonChild });
    assert.deepEqual(clickDocument(buttonChild), { prevented: false, stoppedImmediate: false });
});

test("respects openInNewTab setting and live storage updates", async () => {
    const { clickDocument, changeStorage } = await loadContentScript(
        { openInNewTab: false },
        { locationUrl: "https://acme.atlassian.net/issues?filter=100" }
    );
    const anchor = createAnchor({ href: "/browse/ABC-123", target: "_self" });
    assert.deepEqual(clickDocument(anchor), { prevented: false, stoppedImmediate: false });
    assert.equal(anchor.getAttribute("target"), "_self");

    changeStorage({ openInNewTab: { newValue: true } });
    assert.deepEqual(clickDocument(anchor), { prevented: false, stoppedImmediate: true });
    assert.equal(anchor.getAttribute("target"), "_blank");
});

test("does not intercept links on non-Atlassian Cloud hosts", async () => {
    const { clickDocument } = await loadContentScript(
        {},
        { locationUrl: "https://jira.example.com/browse/TASK-123" }
    );
    const anchor = createAnchor({ href: "/browse/TASK-456", target: "_self" });
    assert.deepEqual(clickDocument(anchor), { prevented: false, stoppedImmediate: false });
});
