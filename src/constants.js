const DEFAULTS = {
    lang: "en",
    format: "html",
    copyMode: "onlyTask",
    replaceShortcut: true,
    replaceDefault: false,
    openInNewTab: true
};

const FORMATS = ["markdown", "slack", "plain", "html"];
const COPY_MODES = ["onlyTask", "full"];
const LANGUAGES = [
    { code: "en", name: "English" },
    { code: "fr", name: "Français" },
    { code: "ru", name: "Русский" }
];