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

        const copyToClipboard = async (taskId, summary, currentFormat, currentCopyMode) => {
            const copyText = getCopyText(taskId, summary, window.location.href, currentFormat, currentCopyMode);
            const plainText = copyText.replace(/<[^>]+>/g, "");

            try {
                await navigator.clipboard.write([
                    new ClipboardItem({
                        "text/html": new Blob([copyText], { type: "text/html" }),
                        "text/plain": new Blob([plainText], { type: "text/plain" })
                    })
                ]);
                showToastMsg(taskId, true);
            } catch (error) {
                showToastMsg(taskId, false);
            }
        };

        document.addEventListener("copy", (e) => {
            if (!replaceShortcutEnabled) return;
            if (window.getSelection().toString().trim()) return;

            const taskId = getJiraTaskId();
            if (!taskId) return;

            const summary = getJiraSummary();
            copyToClipboard(taskId, summary, format, copyMode);

            e.preventDefault();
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

                    const summary = getJiraSummary();
                    copyToClipboard(taskId, summary, format, copyMode);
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

function getCopyText(taskId, summary, url, format, copyMode) {
    const summaryPart = (copyMode === "full" && summary) ? ` ${summary}` : "";

    const formats = {
        slack: `<${url}|${taskId}>${summaryPart}`,
        plain: `${taskId}${summaryPart}`,
        markdown: `[${taskId}](${url})${summaryPart}`,
        html: `<a href="${url}">${taskId}</a>${summaryPart}`
    };

    return formats[format] || formats.html;
}

function getJiraTaskId() {
    return window.location.pathname.match(/\/browse\/([^\/]+)/)?.[1] || null;
}

function getJiraSummary() {
    return document.querySelector('h1[data-testid="issue.views.issue-base.foundation.summary.heading"]')?.innerText.trim() || null;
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