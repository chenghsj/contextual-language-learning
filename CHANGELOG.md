# Changelog

Notable user-facing changes to AI-powered Contextual Language Learning are recorded here. Version tags and the matching GitHub Release assets are the source of truth for published versions.

## [Unreleased]

- Ask AI about a sentence or a whole scene while reading a saved lesson in the extension, and follow up on the answer. Questions use the AI service selected in Settings and may use your quota. Conversations are not saved. Update the extension and local service together.
- Add a web reader for lessons, custom content and favorites stored in Google Drive. It works in the browser without the extension or local service, can add and remove favorites, keeps recently opened items for offline reading and can be installed as an app.
- Add an iPhone and iPad reader (iOS / iPadOS 17 or later). Import lesson files or download from Google Drive, read with system speech, play YouTube segments, open linked Netflix Moments clips and keep a local review list. It must currently be built from source.
- Add favorites for lesson scenes and custom content. Favorites are independent copies, so deleting the original lesson keeps them. Optional Google Drive sync shares them with the web and iOS readers.
- Add custom content: write your own prompt to create summaries, vocabulary lists or other Markdown notes from subtitles. Interrupted tasks can resume, and results can be renamed, exported, regenerated, deleted and backed up.
- Add system speech for sentences, expressions and examples, with voice and speed settings. It uses installed high-quality voices on macOS 13 or later, with Siri voice downloads on Apple silicon Macs running macOS 26 or later. Windows support is experimental and needs a separately installed voice adapter; Linux is not supported.
- Add Traditional and Simplified Chinese as learning languages.
- Choose which part of timed subtitles to analyze, and see an estimate of the input size before generating.
- Edit subtitles before creating a lesson, correct subtitle timing on YouTube videos, and keep a separate draft for each video and language. Subtitles now load automatically when the side panel is open on a supported video.
- Queue several tasks, read finished scenes while a sufficiently large model is still creating the rest of a lesson, and delete local lessons from the library.
- Connect AI providers with an account or API key through the bundled Pi SDK, or use a compatible local or custom model server. This replaces the earlier CLI agents and their account Profiles.
- Update model lists when you open the model menu, at most every few hours unless you refresh manually, and keep the last list for offline use. Models the public directory marks as retired can no longer be selected or used, including saved and manually entered IDs. This now also contacts `pi.dev`; see `PRIVACY.md`.
- Shorten the OpenAI model menu to the newest general models. Older, specialized and manually added models appear when you search.
- Store AI credentials in macOS Keychain, Windows DPAPI or Linux Secret Service instead of a plaintext file. Existing credentials are moved on first use. Linux needs `secret-tool` and an unlocked keyring.
- Add graphical setup packages that install, update and remove the local service on macOS, Windows and Linux.
- Use a new lesson format. Lessons saved by earlier development versions stay on disk in their original folders but do not appear in the library.
- Clearing an ended custom task from history now deletes its prompt, source and generated results from disk instead of only hiding it, and keeps a small record so backups of a completed document continue. Custom tasks cleared in earlier versions are deleted the next time the task list loads.
- Review generated lessons against the source subtitles with every sufficiently large model and reasoning setting, not only automatic Gemini 3.8 Flash. Generation takes longer and uses more tokens. Small models and very long transcripts still use the unreviewed pipeline.
- Finish lessons whose review still reports errors and mark the affected sentences in the reader, scene favorites, the iOS app and Markdown, instead of failing the whole lesson. Resuming a lesson that previously stopped at this check completes it.
- On iPhone and iPad, scale all reading text with the text-size setting, show every learning language by name, show saved readings for examples, put sentence controls in one row of larger targets, open the next scene from the end of the current one, and remember the translation and pronunciation choices.
- Apply the existing Korean, Indonesian, Thai and Portuguese accuracy rules while writing explanations.
- Fix Netflix subtitles that lost their later lines when a line break inside one subtitle left a blank line.
- Keep automatic Google Drive backup on when a Drive check fails. The lesson being created is not backed up and is not uploaded automatically later.
- Use the selected interface language in task completion and error messages. They previously followed the browser language.
- Show favorite previews of custom content as plain text instead of Markdown source.
- In the web reader, collapse an idle video when you start reading on a small phone, confirm before signing out clears the offline copies on the device, and align the search field on phones.
- Show readable lessons and custom content when a saved file is damaged, with a notice about the items that could not be read. Previously one damaged file hid the whole library. Update the extension and local service together to see the notice.
- Rewrite the privacy and security documents to match the current extension, local service, web reader and iOS app.
- Rename the product to AI-powered Contextual Language Learning and update its video-based, contextual-learning descriptions across extension metadata, UI and documentation.
- Use Contextual Language Learning in Drive sign-in pages, Native Host descriptions, release titles and download filenames; migrate local data to the new folders while retaining recovery copies, read legacy Drive metadata and copy existing Keychain credentials on use. Reinstall the local service for the new Native Host registration.

- Add user-triggered YouTube subtitle acquisition from the current watch player's available caption tracks and keep the Side Panel source in sync as active tabs change; preserve manual import as a fallback.

- Route user-initiated Netflix subtitle document requests through the extension worker with restricted Netflix delivery-domain permissions, bounded responses and explicit network/permission errors. Existing playback-session and subtitle-track checks still apply.

- Add a one-click Netflix caption action for readable subtitle tracks in the active watch session, retaining original timestamps and treating manual imports as a fallback. Netflix compatibility remains experimental and requires live account testing.

- Add OS-specific Native Messaging installers, native folder pickers and Windows binary launcher; distribute macOS, Windows and Linux Host ZIPs with checksums.
- Show actionable Native Host registration instructions using the current extension ID.

- Prepared MIT licensing, contribution and security/privacy documentation, issue and pull-request templates.
- Completed five-language Side Panel localization and localized Chrome extension metadata; added working system/light/dark appearance selection and regression tests.
- Added capability-based playback-speed controls for existing YouTube and experimental Netflix video adapters.
- Added validated Chromium/Host release packaging with SHA-256 checksums.
- Added opt-in local folder / experimental Google Drive destination selection, duplicate preflight and explicit regeneration confirmation.
- Added checkpointed generation, saved job recovery and independent document-publishing retry.
- In the web reader, use 44px controls on touch screens, darken small orange text, separate custom content subheadings and keep the refresh button in the same place in both lists.
- In the extension, use the same text size for the create button as for the other steps, separate the video and content settings on the confirmation page and scroll an expanded AI service fully into view.

## [0.1.0] — planned

Initial pre-release. Do not treat this version as published until its Git tag and matching GitHub Release exist.

The project is not affiliated with Google, YouTube, Netflix, Apple, Max/HBO or the CLI Agent providers.
