import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const popupScripts = ["constants.js", "locales.js", "popup.js"]
    .map(name => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8"))
    .join("\n");

async function loadPopupScript(settings = {}) {
    const stored = { ...settings };
    const sets = [];
    const listeners = new Map();
    const elementsById = new Map();
    const getEl = id => {
        if (!elementsById.has(id)) {
            elementsById.set(id, {
                id,
                innerText: "",
                innerHTML: "",
                checked: false,
                appendChild() {}
            });
        }
        return elementsById.get(id);
    };

    const context = {
        chrome: {
            storage: {
                local: {
                    get: (keys, callback) => queueMicrotask(() => callback({ ...stored })),
                    set: values => {
                        Object.assign(stored, values);
                        sets.push(values);
                    }
                }
            }
        },
        document: {
            getElementById: id => getEl(id),
            createElement: () => ({ innerHTML: "" }),
            addEventListener: (type, listener) => listeners.set(type, listener)
        }
    };

    runInNewContext(popupScripts, context);
    await new Promise(resolve => queueMicrotask(resolve));

    return {
        getEl,
        sets,
        triggerChange: target => listeners.get("change")({ target })
    };
}

test("popup enables openInNewTab by default and applies translations", async () => {
    const { getEl, triggerChange, sets } = await loadPopupScript();

    assert.equal(getEl("openInNewTab").checked, true);
    assert.equal(getEl("open-in-new-tab-label").innerText, "Open tickets in new tab");

    triggerChange({ name: "lang", value: "ru" });
    await new Promise(resolve => queueMicrotask(resolve));
    assert.equal(getEl("open-in-new-tab-label").innerText, "Открывать тикеты в новой вкладке");

    triggerChange({ id: "openInNewTab", checked: false });
    assert.deepEqual({ ...sets.at(-1) }, { openInNewTab: false });
});

test("popup respects stored openInNewTab=false", async () => {
    const { getEl } = await loadPopupScript({ openInNewTab: false, lang: "fr" });

    assert.equal(getEl("openInNewTab").checked, false);
    assert.equal(getEl("open-in-new-tab-label").innerText, "Ouvrir les tickets dans un nouvel onglet");
});
