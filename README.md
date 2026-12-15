# Story Server

A browser-based storytelling experience presented as a fictional social server.

Readers explore channels, encounter characters, create a custom CSS avatar, and participate in conversations that unfold through event-driven timelines.

This is a fictional, single-reader experience—not a live chat server. Reader messages and progress are stored locally in their browser.

## Features

### Reader experience

- Profile setup with a display name and custom avatar.
- Channel-based conversations.
- Scheduled messages with actual local delivery timestamps.
- Story events triggered by actions such as opening a channel or sending a message.
- Channels that unlock as the story progresses.
- Character visibility and avatar changes.
- Historical avatar announcements.
- Opening interactions that can branch based on the reader’s first avatar.
- Browser-local profile and story-progress saving.

### Avatar editor

Avatars are rendered using HTML elements and CSS. JavaScript powers the editing controls.

- Draw rectangles and ellipses by dragging.
- Create triangles by choosing three points.
- Edit triangle vertices.
- Move shapes by dragging, arrow keys, or W/A/S/D.
- Select individual shapes, ranges, or multiple shapes with a selection box.
- Organize shapes into named layers.
- Reorder shapes and layers.
- Edit color, opacity, rotation, and blur.
- Copy, cut, and paste selected shapes.
- Undo and redo up to five artwork actions.
- Upload an editor-only reference image.
- Generate readable and compact CSS.
- Import and export editable avatar JSON in development.

### Story authorship

A development-only authorship panel edits the same story format used by the reader app.

- Add and edit channels and characters.
- Create character avatar variants.
- Define events and their triggers.
- Schedule actions using minute-and-second offsets.
- Send messages, change avatars or visibility, unlock channels, set flags, and start events.
- Define reactions based on the reader’s first-avatar complexity.
- Save local authoring drafts.
- Import and export a self-contained story JSON file.

## Technology

- React
- TypeScript
- Vite
- CSS
- polygon-clipping for selection geometry
- GitHub Pages for static hosting

No backend is required for the current experience.

## Run locally

Install a Node.js version compatible with the project’s dependencies, then run:

```bash
npm ci
npm run dev
```

Open the local address printed by Vite.

To check the production build:

```bash
npm run build
npm run preview
```

The production build is generated in `dist/`.

Stop running development or preview servers before reinstalling dependencies. On Windows, a running server can lock native build-tool files and cause `npm ci` to fail.

## Author a story

1. Start the development server.
2. Complete reader profile setup if needed.
3. Open the authorship panel from the story interface.
4. Edit channels, characters, avatars, events, and scheduled actions.
5. Use **Save draft** to keep the authoring draft in this browser.
6. Use **Export story JSON** to download the story.
7. Replace:

   ```text
   src/story/storyDefinition.json
   ```

8. Build and test the reader experience.

Saving an authoring draft does not modify the bundled story file or publish the website.

The story’s character avatar documents are embedded in the exported JSON. Editing a separate avatar JSON file does not update the published story unless that artwork is incorporated into a new story export.

## Story timing

Events use offsets measured from their start, stored internally in milliseconds.

Story time advances while the reader’s page is visible and the server interface is active. It pauses while the page is hidden or the reader is using profile, avatar, or authorship screens.

Each event starts at most once per playthrough.

Actions with the same offset execute in their list order within an event. Browser timing is approximate; messages record when they are actually delivered, rather than a fictional scheduled timestamp.

## Avatar-based reactions

The reader’s first avatar is measured using:

- Number of shapes.
- Number of distinct shape colors.
- Whether any shape uses the default shape color.
- Whether the background uses the default background color.

Transparent and obscured shapes still count.

Events can specify conditions on these measurements. Events sharing a branch group are alternatives: the first matching event in the story’s event order wins. An unconditional fallback should come last.

The first-avatar snapshot does not change when the reader later edits their avatar.

## Avatar announcements

The story uses these channel IDs for avatar announcements:

- `welcome`: reader introductions and characters who appear later.
- `general`: avatar changes after introduction.

Characters marked initially visible are treated as already present and do not receive welcome introductions in a new playthrough.

Announcement cards preserve artwork snapshots, so later avatar edits do not replace those historical pictures.

## Keyboard controls

These shortcuts work while the avatar editor is focused, except when typing in a field.

| Shortcut | Action |
| --- | --- |
| Arrow keys or W/A/S/D | Move selected shapes by 1 pixel |
| Shift + movement keys | Move selected shapes by 10 pixels |
| Ctrl/Command + C | Copy selected shapes |
| Ctrl/Command + X | Cut selected shapes |
| Ctrl/Command + V | Paste into the active layer |
| Ctrl/Command + Z | Undo |
| Ctrl/Command + Shift + Z | Redo |
| Backspace or Delete | Delete selected shapes |
| Escape | Cancel drawing, or deselect in selection mode |
| Hold Alt | Temporarily hide selection outlines |
| F2 on a layer header | Rename the layer |

Ctrl/Command-click toggles individual shape selection. Shift-click in the shape list selects a range within the same layer.

Some browser or operating-system shortcuts may affect keyboard behavior.

## Local saving and limitations

Profiles, reader progress, and authoring drafts use browser storage.

- Saves are specific to the browser and site origin.
- Local development saves do not transfer to the GitHub Pages site.
- Saves are not synchronized across devices.
- Clearing site data can remove saves.
- Storage failures are reported by the interface.
- Runtime progress is saved periodically, so an abrupt browser termination can lose recent changes.
- Reference images and editor undo history are not included in the saved avatar.
- The shape clipboard exists only during the editor session.

Reader messages belong to the local playthrough. Fictional characters respond through authored events, not automatic interpretation of arbitrary text.

## Story revisions

Runtime saves are separated by story ID and revision.

Increasing the story revision starts a separate playthrough. Existing profiles remain saved, and older runtime saves remain stored.

Automatic migration between story revisions is not currently implemented.

## Deployment

The project deploys to GitHub Pages through:

```text
.github/workflows/deploy.yml
```

The workflow builds the app and publishes `dist/` after a push to `main`.

Vite’s base path is configured for the GitHub repository:

```ts
base: "/story-server/"
```

If the repository name or hosting path changes, update that setting.

Before publishing:

1. Export and replace the bundled story JSON.
2. Run `npm run build`.
3. Review and commit the changes.
4. Push to `main`.
5. Confirm the build and deployment jobs succeed in GitHub Actions.

## Project structure

```text
src/
  authoring/       Story and timeline editing
  avatar/          Avatar editor, CSS generation, and geometry
  components/      Server interface and conversation display
  persistence/     Browser-local saving and validation
  profile/         Reader profile setup
  story/           Shared types, bundled story, and runtime engine
```

## Important architectural note

This is a static application. The authored story and artwork are delivered to visitors’ browsers, including content that has not yet been revealed in the interface.

Development-only authoring controls are a convenience, not an authentication or secrecy boundary.