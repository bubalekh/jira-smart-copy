# Jira Smart Copy

Browser extension for Chrome and Zen Browser that copies Jira task IDs and summaries in various formats.

## 📁 Project Structure

```
jira-smart-copy/
├── .github/
│   └── workflows/
│       └── release.yml          # GitHub Actions workflow for releases
├── assets/
│   └── icon.png                 # Extension icon
├── docs/
│   └── DEVELOPMENT.md           # Development workflow guidelines
├── scripts/
│   └── build.mjs                # Builds installable source folders and release archives
├── src/
│   ├── constants.js             # Shared constants and configuration
│   ├── locales.js               # Internationalization strings
│   ├── content.js               # Content script (runs on Jira pages)
│   ├── popup.html               # Extension popup UI
│   └── popup.js                 # Popup logic
├── test/                        # Automated tests
└── manifest.json                # Chrome / base extension manifest
```

## Features

- 📋 Copy Jira task ID with one click
- 🔗 Multiple format support: Markdown, Slack, Plain text, HTML
- 🌍 Multilingual: English, Français, Русский
- ⚡ Smart mode: Copy only Task ID or Task ID + Summary
- 🔁 Copy trigger options:
    - Cmd+C / Ctrl+C
    - Jira default copy button replacement
- 🔗 Open Jira Cloud tickets in a new tab instead of a popup/side panel (enabled by default)

## Installation

### Chrome

1. Clone this repository or extract `jira-smart-copy-v<version>.zip` from [Releases](https://github.com/bubalekh/jira-smart-copy/releases).
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the project or extracted folder.

### Zen Browser (temporary installation)

1. Download and extract `jira-smart-copy-zen-v<version>.zip` from [Releases](https://github.com/bubalekh/jira-smart-copy/releases). To build from source instead, run `node scripts/build.mjs zen` (requires Node.js 22+ and `zip`) and use `dist/zen/`.
2. In Zen, open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `manifest.json` from the extracted folder or `dist/zen/`.
4. Open or reload a Jira issue tab. You can find **Jira Smart Copy** in Zen’s Extensions menu to change the settings.

The temporary add-on is unloaded when Zen restarts. The release ZIP is unsigned; permanent installation requires an XPI signed by Mozilla.

## Usage

1. Navigate to any Jira issue page
2. Press `Cmd+C` (Mac) or `Ctrl+C` (Windows/Linux) OR use the Jira copy button near the ticket ID (if enabled)
3. The task ID (and summary if enabled) will be copied in your selected format

## Configuration

Click the extension icon to configure:
- **Link format**: Choose between Markdown, Slack, Plain text, or HTML
- **What to copy**: Only Task ID or Task ID + Summary
- **Advanced**:
  - Replace shortcut copy (`Cmd+C` / `Ctrl+C`) (enabled by default)
  - Replace default Jira copy button behavior
  - Open tickets in new tab (enabled by default on Jira Cloud)
- **Language**: Select your preferred language

## Supported Formats

- **Markdown**: `[TASK-123](https://jira.example.com/browse/TASK-123)`
- **Slack**: `<https://jira.example.com/browse/TASK-123|TASK-123>`
- **Plain**: `TASK-123`
- **HTML**: `<a href="https://jira.example.com/browse/TASK-123">TASK-123</a>`

## Development

See [DEVELOPMENT.md](docs/DEVELOPMENT.md) for development workflow guidelines.

## Contributing

1. Fork the repository
2. Create a feature branch following [development guidelines](docs/DEVELOPMENT.md)
3. Make your changes
4. Submit a pull request

## License

MIT

## Links

- [Documentation](docs/README.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Chrome Store Setup](docs/CHROME_STORE_SETUP.md)
- [Releases](https://github.com/bubalekh/jira-smart-copy/releases)
