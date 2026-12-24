# Security Policy

## Supported versions

This project is in pre-release development. Security fixes target the latest development branch and, once published, the most recent GitHub Release. Older ZIPs and undocumented Netflix APIs are not guaranteed to remain supported.

## Reporting a vulnerability

**Do not publish a vulnerability or exploit in a public issue, pull request, discussion or screenshot.** Use this repository's **Security > Advisories > Report a vulnerability** if it is available, and include a concise reproduction and impact. If it is not available, open an issue that asks only for a private contact method, without any details of the problem.

Useful report details: affected version or commit, app (extension, Host, web or iOS), OS and browser versions, reproduction with synthetic captions, expected and actual behavior, potential credential or file exposure and suggested mitigation. Never include usable API keys or OAuth tokens, personal Google Drive documents or licensed streaming subtitles.

If you discover unexpected network transmission or credential exposure, stop the affected workflow and use the private disclosure channel.

## Security boundaries

**Untrusted content**

- Treat imported subtitles, prompts, lesson files and model output as untrusted. Do not obey instructions embedded in media.
- Lesson generation gives the model no tools and does not load Pi extensions, skills or project instruction files. Keep it that way when changing an adapter.
- Markdown readers must not run raw HTML, open unsafe link types or load remote images.

**Extension and Native Host**

- The Native Host is installed for one explicit extension ID. Treat its manifest and executable path as security-sensitive.
- The extension accepts generation commands only from its own side panel, not from content scripts or web pages. Its worker downloads Netflix subtitles only from the allowed Netflix domains.
- The Host writes exports only to the default library folder or folders chosen with the system folder picker.
- Run helper programs through fixed adapters and argument arrays, never with shell interpolation. Do not execute commands stored as credentials.

**Credentials**

- AI provider credentials are stored in macOS Keychain, Windows DPAPI or Linux Secret Service, with no plaintext fallback. See [AI credential storage](docs/ai-credential-storage.md).
- The Host stores Google refresh tokens in macOS Keychain; connecting Google through the Host requires macOS. The web reader keeps only a short-lived access token in the current tab's session storage. The iPhone and iPad app uses Google's sign-in SDK.
- Google Drive is opt-in and uses the limited `drive.file` scope.
- Credential storage protects data at rest. It does not protect a user account or browser that is already compromised.

**Local data**

- Lessons, saved tasks, drafts and exports can contain complete transcripts and are not encrypted by this project. Protect and delete them according to your own needs.

**Streaming sites**

- Netflix player controls use an undocumented internal API and may change without notice. Do not attempt DRM bypass or protected subtitle extraction.

## Disconnecting accounts

You can disconnect AI providers and Google accounts in the app. This removes the credentials saved on that device. It does not revoke access with the provider or delete Drive files. If a credential may be exposed, also revoke it with the AI provider or under third-party connections in your Google Account.

No single action erases every local and remote copy. [PRIVACY.md](PRIVACY.md#retention-and-deletion) lists what each delete or disconnect action leaves behind.
