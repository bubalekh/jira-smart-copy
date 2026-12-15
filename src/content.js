chrome.storage.local.get(
    ["lang", "format", "copyMode", "replaceShortcut", "replaceDefault"],
    ({
        lang: storedLang = DEFAULTS.lang,
        format: storedFormat = DEFAULTS.format,
        copyMode: storedCopyMode = DEFAULTS.copyMode,
        replaceShortcut: storedReplaceShortcut = DEFAULTS.replaceShortcut,
        replaceDefault: storedReplaceDefault = DEFAULTS.replaceDefault
    }) => {
        let lang = storedLang;
        let format = storedFormat;
        let copyMode = storedCopyMode;
        let replaceShortcutEnabled = storedReplaceShortcut;
        let replaceDefaultEnabled = storedReplaceDefault;

        const showToastMsg = (taskId, success = true) => {
            const text = success
                ? `${locales[lang].copied}${taskId}`
                : locales[lang].copyError;
            showToast(text);
        };

        const clipboardDataFor = (taskId) =>
            getClipboardData(taskId, getJiraSummary(taskId), window.location.href, format, copyMode);

        const copyToClipboard = async (taskId) => {
            try {
                const data = clipboardDataFor(taskId);
                if (data["text/html"]) {
                    const entries = Object.entries(data).map(([type, text]) => [type, new Blob([text], { type })]);
                    await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(entries))]);
                } else {
                    await navigator.clipboard.writeText(data["text/plain"]);
                }
                showToastMsg(taskId, true);
            } catch (error) {
                showToastMsg(taskId, false);
            }
        };

        document.addEventListener("copy", (e) => {
            if (!replaceShortcutEnabled || e.defaultPrevented || !e.clipboardData) return;
            if (window.getSelection()?.toString()) return;
            if (e.target?.selectionEnd > e.target?.selectionStart) return;

            const taskId = getJiraTaskId();
            if (!taskId) return;

            // Use the native copy event's clipboard instead of starting an async write.
            for (const [type, text] of Object.entries(clipboardDataFor(taskId))) {
                e.clipboardData.setData(type, text);
            }
            e.preventDefault();
            showToastMsg(taskId, true);
        });

        chrome.storage.onChanged.addListener((changes, area) => {
            if (area !== "local") return;

            if (changes.lang) {
                lang = changes.lang.newValue ?? DEFAULTS.lang;
            }
            if (changes.format) {
                format = changes.format.newValue ?? DEFAULTS.format;
            }
            if (changes.copyMode) {
                copyMode = changes.copyMode.newValue ?? DEFAULTS.copyMode;
            }
            if (changes.replaceShortcut) {
                replaceShortcutEnabled = changes.replaceShortcut.newValue ?? DEFAULTS.replaceShortcut;
            }
            if (changes.replaceDefault) {
                replaceDefaultEnabled = changes.replaceDefault.newValue ?? DEFAULTS.replaceDefault;
                replaceJiraCopyButton();
            }
        });

        function replaceJiraCopyButton() {
            const wrapper = document.querySelector(
                '[data-testid="issue.common.component.permalink-button.button.copy-link-button-wrapper"]'
            );
            if (!wrapper) return;

            const isActive = replaceDefaultEnabled && Boolean(getJiraTaskId());
            const icon = wrapper.querySelector(
                '[data-testid="issue.common.component.permalink-button.button.link-icon"]'
            );
            if (icon) {
                icon.style.color = isActive ? "#FFD700" : "";
            }

            if (wrapper.dataset.smartCopyProcessed) {
                return;
            }

            wrapper.dataset.smartCopyProcessed = "true";

            wrapper.addEventListener(
                "click",
                (e) => {
                    if (!replaceDefaultEnabled) return;

                    const taskId = getJiraTaskId();
                    if (!taskId) return;

                    e.preventDefault();
                    e.stopImmediatePropagation();

                    copyToClipboard(taskId);
                },
                true
            );
        }

        const observer = new MutationObserver(() => {
            replaceJiraCopyButton();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        replaceJiraCopyButton();
    }
);

function escapeHtml(text) {
    return text.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
}

function getClipboardData(taskId, summary, url, format, copyMode) {
    const summaryPart = (copyMode === "full" && summary) ? ` ${summary}` : "";
    switch (format) {
        case "slack":
            return { "text/plain": `<${url}|${taskId}>${summaryPart}` };
        case "markdown":
            return { "text/plain": `[${taskId}](${url})${summaryPart}` };
        case "plain":
            return { "text/plain": `${taskId}${summaryPart}` };
        default:
            return {
                "text/plain": `${taskId}${summaryPart}`,
                "text/html": `<a href="${escapeHtml(url)}">${escapeHtml(taskId)}</a>${escapeHtml(summaryPart)}`
            };
    }
}

function getJiraTaskId() {
    return window.location.pathname.match(/\/browse\/([^\/]+)/)?.[1] || null;
}

const SUMMARY_SELECTORS = [
    'h1[data-testid="work.item.summary.heading"]',
    'h1[data-testid="issue.views.issue-base.foundation.summary.heading"]',
    '[data-testid="issue-field-summary.ui.issue-field-summary-inline-edit--container"] h1',
    '[data-testid="issue-field-single-line-text-inline-edit-heading.ui.single-line-text-heading.read-view"]',
    '#summary-val'
];

function getJiraSummary(taskId) {
    for (const selector of SUMMARY_SELECTORS) {
        const el = document.querySelector(selector);
        const text = (el?.innerText || el?.textContent || "").trim();
        if (text) return text;
    }

    if (taskId && document.title) {
        const escapedTaskId = taskId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const titleMatch = document.title.match(new RegExp(`^\\[?${escapedTaskId}\\]?[\\s:–—-]+(.+)$`));
        if (titleMatch) {
            const titleSummary = titleMatch[1].replace(/\s+-\s+[^-]+$/, "").trim();
            if (titleSummary) return titleSummary;
        }
    }

    return null;
}

function showToast(text) {
    const TOAST_ID = "jira-smart-copy-toast";
    const TOAST_DURATION = 2000;
    const FADE_DURATION = 250;

    document.getElementById(TOAST_ID)?.remove();

    const toast = document.createElement("div");
    toast.id = TOAST_ID;
    toast.innerText = text;

    Object.assign(toast.style, {
        position: "fixed",
        bottom: "24px",
        right: "24px",
        background: "rgba(0,0,0,0.85)",
        color: "white",
        padding: "12px 18px",
        borderRadius: "8px",
        fontSize: "14px",
        zIndex: 2147483647,
        opacity: "0",
        transition: `opacity ${FADE_DURATION}ms ease`
    });

    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.style.opacity = "1");

    setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => toast.remove(), FADE_DURATION);
    }, TOAST_DURATION);
}