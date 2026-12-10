import { useState } from "react";
import { storyData } from "../story/storyData";
import { parseStoryDefinition } from "../story/validateStoryDefinition";
import type { StoryDefinition } from "../story/types";
import CharacterEditor from "./CharacterEditor";
import ChannelEditor from "./ChannelEditor";
import EventEditor from "./EventEditor";

type StoryAuthoringPanelProps = {
  onClose: () => void;
};

const DRAFT_STORAGE_KEY = "story-server:authoring-draft:v1";
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function cloneStory(story: StoryDefinition): StoryDefinition {
  return JSON.parse(JSON.stringify(story)) as StoryDefinition;
}

function loadAuthoringDraft(): StoryDefinition {
  try {
    const stored = localStorage.getItem(DRAFT_STORAGE_KEY);

    if (stored) {
      return parseStoryDefinition(JSON.parse(stored));
    }
  } catch (error) {
    console.warn("Could not load authoring draft:", error);
  }

  return cloneStory(storyData);
}

function StoryAuthoringPanel({
  onClose,
}: StoryAuthoringPanelProps) {
  const [draft, setDraft] =
    useState<StoryDefinition>(loadAuthoringDraft);

  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  function saveDraft() {
    setStatus("");
    setError("");

    try {
      const validated = parseStoryDefinition(draft);

      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify(validated),
      );

      setStatus("Authoring draft saved in this browser.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save the authoring draft.",
      );
    }
  }

  function exportStory() {
    setStatus("");
    setError("");

    try {
      const validated = parseStoryDefinition(draft);

      const blob = new Blob(
        [JSON.stringify(validated, null, 2)],
        { type: "application/json" },
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "storyDefinition.json";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      setStatus("Story JSON download requested.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Could not export the story.",
      );
    }
  }

  async function importStory(file: File) {
    setStatus("");
    setError("");
    setIsImporting(true);

    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error("Choose a story JSON file no larger than 5 MiB.");
      }

      const parsed: unknown = JSON.parse(await file.text());
      const importedStory = parseStoryDefinition(parsed);

      const confirmed = window.confirm(
        "Replace the current authoring draft with this story?\n\nUnsaved changes will be lost. Reader progress will not be changed.",
      );

      if (!confirmed) return;

      setDraft(importedStory);
      setStatus(
        "Story imported. Click Save draft to keep it in this browser.",
      );
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Could not import this story.",
      );
    } finally {
      setIsImporting(false);
    }
  }

  function resetToBundledStory() {
    const confirmed = window.confirm(
      "Replace the current authoring draft with the bundled story?\n\nUnsaved changes will be lost.",
    );

    if (!confirmed) return;

    setDraft(cloneStory(storyData));
    setError("");
    setStatus(
      "Bundled story loaded. Click Save draft to replace the local saved draft.",
    );
  }

  return (
    <main className="story-authoring-screen">
      <div className="story-authoring-container">
        <header className="story-authoring-header">
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
          >
            Back to story
          </button>

          <h1>Story authorship</h1>

          <p>
            Edit a separate story draft. These changes do not alter
            reader progress or publish the website automatically.
          </p>
        </header>

        <section
          className="story-authoring-card"
          aria-labelledby="story-settings-title"
        >
          <h2 id="story-settings-title">Story settings</h2>

          <div className="story-authoring-fields">
            <label>
              Story title
              <input
                type="text"
                value={draft.title}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
              />
            </label>

            <label>
              Description
              <textarea
                rows={3}
                value={draft.description}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </label>

            <label>
              Revision
              <input
                type="number"
                min="1"
                step="1"
                value={draft.revision}
                onChange={(event) => {
                  const revision = event.target.valueAsNumber;

                  if (!Number.isSafeInteger(revision) || revision < 1) {
                    return;
                  }

                  setDraft((current) => ({
                    ...current,
                    revision,
                  }));
                }}
              />
            </label>
          </div>

          <p className="story-authoring-help">
            Story ID: {draft.id}. Timing: active-session time.
            Increase the revision when publishing a changed story.
          </p>
        </section>

        <ChannelEditor
            story={draft}
            onChange={setDraft}
        />

        <CharacterEditor
            story={draft}
            onChange={setDraft}
        />

        <EventEditor
            story={draft}
            onChange={setDraft}
        />

        
        <section
          className="story-authoring-card"
          aria-labelledby="story-files-title"
        >
          <h2 id="story-files-title">Draft and export</h2>

          <div className="story-authoring-actions">
            <button
              type="button"
              onClick={saveDraft}
              disabled={isImporting}
            >
              Save draft
            </button>

            <button
              type="button"
              onClick={exportStory}
              disabled={isImporting}
            >
              Export story JSON
            </button>

            <button
              type="button"
              onClick={resetToBundledStory}
              disabled={isImporting}
            >
              Reload bundled story
            </button>
          </div>

          <label className="story-authoring-import">
            Import story JSON
            <input
              type="file"
              accept=".json,application/json"
              disabled={isImporting}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";

                if (file) {
                  void importStory(file);
                }
              }}
            />
          </label>

          <p className="story-authoring-help">
            Local drafts are browser-specific. Export JSON to keep
            a portable copy and eventually publish it with the app.
          </p>

          <p role="status">
            {isImporting ? "Reading story file…" : status}
          </p>

          <p className="story-authoring-error" role="alert">
            {error}
          </p>
        </section>
      </div>
    </main>
  );
}

export default StoryAuthoringPanel;