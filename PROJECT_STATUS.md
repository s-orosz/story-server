# Project status

This project is an unfinished prototype and is currently paused.

## Last working state

- Date: 12/21/2026
- Local production build: `npm run build` succeeds.
- Deployment: GitHub Pages has deployed successfully.
- Appearance settings: Selectable themes have been tested and work.
- Last tested commit: Not recorded.

## What works

### Reader experience

- Profile setup with a display name and a CSS avatar.
- Browser-local profile and story-progress saving.
- Channel-based conversations driven by scheduled story events.
- Messages display actual delivery timestamps in the reader’s local time.
- Reader-authored messages are added to the local playthrough.
- Character avatar variants, visibility changes, and channel unlocking.
- Avatar introduction and change announcements with artwork snapshots.
- First-avatar reactions based on shape count, distinct colors,
  and default-color usage.
- Selectable interface themes.

### Avatar editor

- Draw rectangles and ellipses by dragging.
- Create triangles from three points and edit their vertices.
- Move shapes by dragging or keyboard.
- Individual, multiple, range, and marquee selection.
- Named layers containing shapes, with reordering and deletion.
- Shape color, opacity, rotation, and blur controls.
- Copy, cut, and paste selected shapes.
- Undo and redo with up to five actions.
- Editor-only reference images with position, size, and opacity controls.
- Readable and compact CSS generation.
- Development-only avatar JSON import and export.

### Story authorship

- Development-only panel for editing channels, characters, and events.
- Character avatar creation and editing using the avatar editor.
- Scheduled actions with minute-and-second offsets.
- First-avatar conditions and branch groups.
- Browser-local authoring drafts.
- Story JSON import and export.
- Exported story JSON is loaded directly by the reader app.

## Known issues and limitations

- Truly responsive character responses to user created art seems impossible without AI which is a central problem with this idea
- The authorship for events and chaining should probably be reviewed if this idea is picked back up.

## Important data

- Published story: `src/story/storyDefinition.json`
- Story authorship drafts are stored separately in browser storage.
- Exporting a draft does not publish it.
- Reader saves are browser- and origin-specific.
- Increasing the story revision starts a separate playthrough.

## Useful next steps

The project is paused. These are optional improvements, not
commitments or a planned release schedule.

### 1. Add repeatable story-playthrough tests

Create a small test story that exercises:

- First-avatar branching and fallback reactions.
- Channel unlocking.
- Character introductions and avatar changes.
- Events triggered by reader messages.
- Pausing, refreshing, and restoring progress.
- Actions with identical scheduled offsets.

Use it to check that events run once, messages retain their
delivery timestamps, and saved progress restores correctly.

### 2. Improve mobile and keyboard interactions

- Test all themes on narrow screens and at increased browser zoom.
- Replace native layer drag-and-drop with a touch-compatible approach.
- Provide keyboard alternatives for creating shapes and reordering layers.
- Review focus visibility and control labels.

### 3. Add isolated authoring preview and reset controls

Allow authors to test the current draft without exporting it or
changing their normal reader progress.

Include controls to restart the preview and manually trigger events.

### 4. Improve save recovery and portability

- Add reader-progress export and import.
- Provide a clearly labeled reset-progress option with confirmation.
- Define how progress should behave when a story revision changes.
- Make save failures and incompatible saves easier to diagnose.

### 5. Simplify the implementation

- Split AvatarEditor into smaller components and hooks.
- Consolidate repeated document-validation logic.
- Remove obsolete compatibility code after checking references.
- Keep theme overrides scoped and document their layout differences.

## Notes for resuming

- Run `npm ci`, then `npm run dev`.
- Run `npm run build` before publishing.
- Review the README for authoring and deployment instructions.