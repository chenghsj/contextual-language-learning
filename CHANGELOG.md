# Changelog

Notable user-facing changes to AI-powered Contextual Language Learning are recorded here. Version tags and the matching GitHub Release assets are the source of truth for published versions.

## [Unreleased]

- Review generated lessons against the source subtitles with every sufficiently large model and reasoning setting, not only automatic Gemini 3.8 Flash. Generation takes longer and uses more tokens. Small models and very long transcripts still use the unreviewed pipeline.
- Finish lessons whose review still reports errors and mark the affected sentences in the reader, scene favorites, the iOS app and Markdown, instead of failing the whole lesson. Resuming a lesson that previously stopped at this check completes it.
- On iPhone and iPad, scale all reading text with the text-size setting, show every learning language by name, show saved readings for examples, put sentence controls in one row of larger targets, open the next scene from the end of the current one, and remember the translation and pronunciation choices.
- Apply the existing Korean, Indonesian, Thai and Portuguese accuracy rules while writing explanations.
- Fix Netflix subtitles that lost their later lines when a line break inside one subtitle left a blank line.
- Keep automatic Google Drive backup on when a Drive check fails. The lesson being created is not backed up and is not uploaded automatically later.
- Show readable lessons and custom content when a saved file is damaged, with a notice about the items that could not be read. Previously one damaged file hid the whole library. Update the extension and local service together to see the notice.
- Rewrite the privacy and security documents to match the current extension, local service, web reader and iOS app.
- Rename the product to AI-powered Contextual Language Learning and update its video-based, contextual-learning descriptions across extension metadata, UI and documentation.
- Use Contextual Language Learning in Drive sign-in pages, Native Host descriptions, release titles and download filenames; migrate local data to the new folders while retaining recovery copies, read legacy Drive metadata and copy existing Keychain credentials on use. Reinstall the local service for the new Native Host registration.

- Add user-triggered YouTube subtitle acquisition from the current watch player's available caption tracks and keep the Side Panel source in sync as active tabs change; preserve manual import as a fallback.

- Route user-initiated Netflix subtitle document requests through the extension worker with restricted Netflix delivery-domain permissions, bounded responses and explicit network/permission errors. Existing playback-session and subtitle-track checks still apply.

- Add a one-click Netflix caption action for readable subtitle tracks in the active watch session, retaining original timestamps and treating manual imports as a fallback. Netflix compatibility remains experimental and requires live account testing.

- Fix AGY 1.2.11 model discovery when its model table is emitted on stderr or uses nonbreaking-space columns; keep the CLI model IDs for generation.

- Add OS-specific Native Messaging installers, native folder pickers and Windows binary launcher; distribute macOS, Windows and Linux Host ZIPs with checksums.
- Add fixed-command CLI model discovery and named Claude/Codex account Profiles; keep CLI default and custom model fallbacks without copying credentials.
- Show actionable Native Host registration instructions using the current extension ID.

- Prepared MIT licensing, contribution and security/privacy documentation, issue and pull-request templates.
- Completed five-language Side Panel localization and localized Chrome extension metadata; added working system/light/dark appearance selection and regression tests.
- Added capability-based playback-speed controls for existing YouTube and experimental Netflix video adapters.
- Added validated Chromium/Host release packaging with SHA-256 checksums.
- Added opt-in local folder / experimental Google Drive destination selection, duplicate preflight and explicit regeneration confirmation.
- Added checkpointed generation, saved job recovery and independent document-publishing retry.

## [0.1.0] — planned

Initial pre-release. Do not treat this version as published until its Git tag and matching GitHub Release exist.

The project is not affiliated with Google, YouTube, Netflix, Apple, Max/HBO or the CLI Agent providers.
