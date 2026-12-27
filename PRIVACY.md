# Privacy and Data Handling

This policy describes what the current open-source applications do: the browser extension, its local Host, the web reader and the iPhone/iPad reader. It does not cover the privacy practices of Google, YouTube, Netflix, Apple, Microsoft, Cloudflare or your AI model provider, and it is not a promise about future versions. See [the source](apps/) and [scope and limitations](docs/scope.md).

In short:

- The project runs no server that receives your lessons, and its own code contains no analytics, advertising or telemetry.
- Subtitles and lessons are stored on your devices. They leave them when you generate content or ask about a lesson with a hosted AI provider, or use Google Drive.
- Deleting something in one place does not delete every copy. See [Retention and deletion](#retention-and-deletion).

## What is stored, and where

### Browser extension

- **Preferences and progress** are in `chrome.storage.local`: learning settings, chosen provider and model, playback, notification and backup settings, reading positions and speech-download status.
- **Drafts** are in the extension's IndexedDB database (`cll-drafts`): subtitles you import, paste or load from a video, your edits and timing changes, video titles and URLs, and custom prompts. Drafts do not expire.
- API keys entered during login are passed to the Host and are not saved in browser storage.

### Local Host

- **Standard lessons and tasks** are in `Documents/Contextual Language Learning/data-v7/`. A saved task includes the original subtitles, video title and URL, generation settings and partial results.
- **Custom content and tasks** are in `custom-v1/` in the same folder, including your prompt and the source material.
- **Favorites** are independent copies in `user-data/favorites-v1/` in the same folder.
- **Exports** are saved to folders you choose. The Host remembers which folders you approved.
- **AI provider credentials** are in the operating system's credential storage: the login Keychain on macOS, a file encrypted for your Windows account with DPAPI, or a Secret Service keyring on Linux. There is no plaintext fallback. Older versions used a plaintext `pi/auth.json`; the Host moves it to secure storage and deletes that file only after reading the credentials back successfully. Backups or disk snapshots of the old file are not erased. See [AI credential storage](docs/ai-credential-storage.md).
- **Google account details** (account ID and email) are in the Host's settings folder. The Google refresh token is in macOS Keychain. Connecting Google Drive through the Host currently requires macOS.
- **Other settings**, such as a local model's address, a model list cache and a random installation ID used for ChatGPT sign-in, are in the Host's settings folder.

If your operating system syncs or backs up your Documents folder, for example with iCloud Drive or OneDrive, that service may also copy these files.

### Web reader

The web reader stores data in your browser for its own site:

- IndexedDB: the Drive lesson and favorite lists, up to 20 downloaded items per account for offline reading, and favorite changes waiting to upload.
- Local storage: account ID and email, reading positions, and appearance and layout choices.
- Session storage: a short-lived Google access token for the current tab. The web reader does not receive a refresh token.

A service worker caches the site's own files, not Google responses or tokens.

### iPhone and iPad reader

- Imported and downloaded lessons, reading positions, review entries and the last Drive listing are in a SQLite database in the app's private storage. Your device backups may include them.
- App settings hold the last Google account ID and email, appearance choices and any Netflix Moments links you paste.
- Google's sign-in SDK stores its own tokens.

## Reading YouTube and Netflix

Extension scripts run on YouTube and Netflix pages to show lesson controls and control playback for the features you use.

**The extension reads subtitles automatically.** While the side panel is open on a supported video and there is no draft for it, the extension looks up its title and available subtitle tracks and loads subtitles in your learning language. You do not need to click a button. Loaded subtitles are saved as a draft in your browser. They go to the Host, which runs on the same computer, when you continue to the generation settings in the create flow. The Host then estimates the input size without sending the subtitles to an AI provider.

Subtitle requests go to YouTube or Netflix using your existing browser session. On Netflix, the extension may briefly select another subtitle track and then tries to restore the previous one. Its background worker accepts subtitle files only from Netflix-owned domains and rejects redirects and oversized files. The extension does not extract video or audio or bypass playback protection.

## When information leaves your device

**AI generation.** When you start generation, the Host sends the subtitle text, video title and generation instructions to your selected provider. For custom content, it sends your prompt and the parts of the source you chose to include. Later steps also send earlier results back to the provider. Requests identify the client as the Pi SDK, including its version and your operating system type. If you configure a local model, requests go to the address you enter; that address can also be a remote server. The provider's own terms govern collection, logging and retention, so review them before submitting confidential material.

**Questions about a lesson.** When you ask the AI about a sentence or scene, the Host sends your question to the provider selected in Settings, together with the video title, that scene's subtitles, translations and related explanations, up to ten subtitles before and after it, and your recent questions and answers about the same sentence or scene. The conversation is kept only in the side panel's memory. It is not saved or added to exports or Drive backups, and it is cleared when you change scene, leave the lesson or close the panel. The provider may keep its own copy under its terms.

**Sign-in and model lists.** Connecting a provider contacts that provider's sign-in service. ChatGPT sign-in includes the random installation ID. When you view, open or refresh a model list, the Host may download public lists from `models.dev` and `pi.dev`, the Pi SDK's site, or ask the connected provider. Requests to these two sites contain no subtitles or credentials, but both sites can see your IP address. The `models.dev` request does not reveal your provider choice. The `pi.dev` request names the provider whose list is being updated and includes the Pi SDK version and your operating system type.

**Google Drive.** Drive is optional. The apps request access to your account ID and email and the limited `drive.file` scope, which covers files created with or opened through this project's Google app rather than your whole Drive.

- The Host uploads lessons and custom content when you turn on automatic backup or start a backup yourself. These files can contain the complete transcript.
- If you turn on favorites sync, the Host uploads a full copy of each favorite, including those you saved before turning it on.
- The web reader downloads lessons and favorites and can upload favorite changes. Its requests go directly from your browser to Google.
- The iPhone and iPad app only reads from Drive.

**Web reader hosting and video.** The site is hosted on Cloudflare, which receives normal web request data such as your IP address. The page loads Google's sign-in script when it opens, before you connect an account. Opening a YouTube lesson online loads YouTube's embedded player, which tells YouTube the video ID and this site's origin.

**iPhone and iPad video.** Playing a YouTube segment loads YouTube's embedded player inside the app. Netflix links open the Netflix app or site.

**Speech.** Text is read aloud by the operating system, not by a speech service run by this project. On macOS, Siri voices you request are downloaded by the operating system. The experimental Windows option relies on a separately installed voice adapter, which may contact online voice services while listing voices unless you disable them in its settings. This app selects only its local voices.

## Browser permissions

| Permission                            | Use                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| `sidePanel`                           | Show the reader                                                                     |
| `nativeMessaging`                     | Communicate with the local Host                                                     |
| `storage`                             | Save preferences and progress                                                       |
| `tabs`                                | Read tab addresses and titles to find a matching video, and open or switch to tabs  |
| `notifications`                       | Report completed, interrupted or failed tasks; notifications can show lesson titles |
| YouTube sites                         | Control playback and read titles and subtitles                                      |
| Netflix sites and its content domains | Control playback, read titles and subtitles, and download subtitle files            |

The Netflix content domains are `nflxvideo.net`, `nflximg.net` and `nflxext.com`. You can turn off task notifications in Settings.

## Retention and deletion

Data stays until you delete it. There is no single action that removes every copy.

| Action                                    | Removed                                                                      | Not removed                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Delete a standard lesson in the extension | The lesson's files in the local library                                      | Its saved task, including the original subtitles; exports, Drive files and favorites            |
| Clear a standard task from history        | The task, including its subtitles and partial results                        | The lesson, if completed, and a small record with details such as its title and backup settings |
| Delete custom content                     | The saved document                                                           | Its saved task, including your prompt and source material; exports, Drive files and favorites   |
| Clear a custom task from history          | The task, including your prompt, source material and generated results       | A completed document, with its prompt and source; a small record of its ID, status and backup   |
| Remove a favorite                         | The item from your favorites                                                 | Earlier saved copies, on this computer and in Drive if linked                                   |
| Disconnect an AI provider                 | This product's saved credential                                              | Authorization and data held by the provider                                                     |
| Disconnect Google in the extension        | The saved token and account details on this computer                         | Drive files and Google's authorization                                                          |
| Sign out of the web reader                | The tab's token, account details, offline copies and unsent favorite changes | Reading positions and appearance choices in the browser, Drive files and Google's authorization |
| Disconnect Google on iPhone or iPad       | That account's downloads, Drive listing and sign-in                          | Lessons you imported yourself, Drive files and Google's authorization                           |
| Remove a lesson on iPhone or iPad         | The local copy, reading position and review entries                          | The original file and Drive files                                                               |
| Remove the extension                      | Its browser storage, including drafts                                        | The Host, lessons, credentials and Drive files                                                  |
| Uninstall the Host                        | The program                                                                  | Lessons, settings and credentials                                                               |

Only ended tasks can be cleared. Earlier versions only hid cleared custom tasks; their files are now removed the next time the extension loads the task list.

To remove what remains:

- **Local files:** delete `Documents/Contextual Language Learning/` and any exports. Installations upgraded from the former name may also have an `Immersive Learning` folder; its files are kept after copying.
- **Drive files:** delete them in Google Drive. The apps do not delete Drive files.
- **Google access:** remove the app under third-party connections in your Google Account. Disconnecting in the app does not revoke it.
- **AI provider access:** revoke the key or authorization with the provider.
- **Web reader data:** clear the site's data in your browser.

Contact AI providers and Google directly about data they hold.

## Sharing reports and test data

Before publishing a bug report or contributing a test, replace real transcripts, account emails, tokens and private source URLs with synthetic data. See [SECURITY.md](SECURITY.md) for reporting vulnerabilities privately.
