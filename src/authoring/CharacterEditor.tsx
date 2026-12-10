import { useState } from "react";
import AvatarEditor from "../avatar/AvatarEditor";
import AvatarPreview from "../avatar/AvatarPreview";
import { createEmptyAvatar } from "../avatar/types";
import type { AvatarDocument } from "../avatar/types";
import type { Character, StoryDefinition } from "../story/types";

type CharacterEditorProps = {
  story: StoryDefinition;
  onChange: (story: StoryDefinition) => void;
};

type AvatarEditingSession = {
  characterId: string;
  avatarId: string;
  document: AvatarDocument;
};

function CharacterEditor({
  story,
  onChange,
}: CharacterEditorProps) {
  const [selectedCharacterId, setSelectedCharacterId] = useState(
    () => story.characters[0]?.id ?? "",
  );

  const [newCharacterId, setNewCharacterId] = useState("");
  const [newAvatarId, setNewAvatarId] = useState("");
  const [error, setError] = useState("");

  const [avatarSession, setAvatarSession] =
    useState<AvatarEditingSession | null>(null);

  const selectedCharacter = story.characters.find(
    (character) => character.id === selectedCharacterId,
  );

  function updateCharacter(
    characterId: string,
    changes: Partial<Character>,
  ) {
    onChange({
      ...story,
      characters: story.characters.map((character) =>
        character.id === characterId
          ? { ...character, ...changes }
          : character,
      ),
    });
  }

  function addCharacter() {
    const id = newCharacterId.trim();

    setError("");

    if (!/^[a-z][a-z0-9_-]*$/.test(id)) {
      setError(
        "Use a lowercase ID starting with a letter, such as mara or new-character.",
      );
      return;
    }

    if (
      id === "you" ||
      story.characters.some((character) => character.id === id)
    ) {
      setError('Choose a unique character ID. "you" is reserved.');
      return;
    }

    const character: Character = {
      id,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      initials: id.slice(0, 2).toUpperCase(),
      role: "",
      initiallyVisible: true,
      avatars: {},
    };

    onChange({
      ...story,
      characters: [...story.characters, character],
    });

    setSelectedCharacterId(id);
    setNewCharacterId("");
    setNewAvatarId("");
  }

  function deleteCharacter() {
    if (!selectedCharacter) return;

    setError("");

    const isReferenced = story.events.some((event) =>
      event.actions.some(({ action }) =>
        "characterId" in action &&
        action.characterId === selectedCharacter.id,
      ),
    );

    if (isReferenced) {
      setError(
        "This character is used by scheduled actions. Remove or change those actions before deleting the character.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Delete "${selectedCharacter.name}" and all their avatar variants from the authoring draft?`,
    );

    if (!confirmed) return;

    const characters = story.characters.filter(
      (character) => character.id !== selectedCharacter.id,
    );

    onChange({ ...story, characters });

    setSelectedCharacterId(characters[0]?.id ?? "");
    setNewAvatarId("");
  }

  function createAvatarVariant() {
    if (!selectedCharacter) return;

    const avatarId = newAvatarId.trim();

    setError("");

    if (!/^[a-z][a-z0-9_-]*$/.test(avatarId)) {
      setError(
        "Use a lowercase avatar ID, such as mara or mara-worried.",
      );
      return;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        selectedCharacter.avatars ?? {},
        avatarId,
      )
    ) {
      setError("That avatar ID already exists for this character.");
      return;
    }

    setAvatarSession({
      characterId: selectedCharacter.id,
      avatarId,
      document: createEmptyAvatar(),
    });
  }

  function editAvatar(avatarId: string) {
    if (!selectedCharacter) return;

    const document = selectedCharacter.avatars?.[avatarId];

    if (!document) return;

    setAvatarSession({
      characterId: selectedCharacter.id,
      avatarId,
      document: JSON.parse(JSON.stringify(document)) as AvatarDocument,
    });
  }

  function saveAvatarVariant(): string {
    if (!avatarSession) return "No avatar is being edited.";

    const character = story.characters.find(
      (item) => item.id === avatarSession.characterId,
    );

    if (!character) return "The character no longer exists.";

    updateCharacter(character.id, {
      avatars: {
        ...character.avatars,
        [avatarSession.avatarId]: avatarSession.document,
      },
      defaultAvatarId:
        character.defaultAvatarId ?? avatarSession.avatarId,
    });

    return `Avatar "${avatarSession.avatarId}" updated in the authoring draft. Save or export the story to preserve it.`;
  }

  function deleteAvatar(avatarId: string) {
    if (!selectedCharacter) return;

    setError("");

    const isReferenced = story.events.some((event) =>
      event.actions.some(({ action }) =>
        (
          action.type === "sendMessage" ||
          action.type === "setCharacterAvatar"
        ) &&
        action.characterId === selectedCharacter.id &&
        action.avatarId === avatarId,
      ),
    );

    if (isReferenced) {
      setError(
        "This avatar is used by scheduled actions. Change those references before deleting it.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Delete avatar "${avatarId}" from the authoring draft?`,
    );

    if (!confirmed) return;

    const avatars = { ...selectedCharacter.avatars };
    delete avatars[avatarId];

    updateCharacter(selectedCharacter.id, {
      avatars,
      defaultAvatarId:
        selectedCharacter.defaultAvatarId === avatarId
          ? undefined
          : selectedCharacter.defaultAvatarId,
    });
  }

  if (avatarSession) {
    return (
      <section
        className="character-avatar-editor"
        aria-labelledby="character-avatar-editor-title"
      >
        <div className="story-authoring-actions">
          <button
            type="button"
            onClick={() => {
              setAvatarSession(null);
              setNewAvatarId("");
            }}
          >
            Back to characters
          </button>
        </div>

        <h2 id="character-avatar-editor-title">
          Avatar: {avatarSession.avatarId}
        </h2>

        <p className="story-authoring-help">
          Save the avatar before returning. Unsaved artwork changes
          are discarded when this editor closes.
        </p>

        <AvatarEditor
          key={`${avatarSession.characterId}:${avatarSession.avatarId}`}
          document={avatarSession.document}
          onChange={(document) =>
            setAvatarSession((current) =>
              current ? { ...current, document } : current,
            )
          }
          onSave={saveAvatarVariant}
        />
      </section>
    );
  }

  return (
    <section
      className="story-authoring-card"
      aria-labelledby="character-editor-title"
    >
      <h2 id="character-editor-title">Characters</h2>

      <div className="character-create-controls">
        <label>
          New character ID
          <input
            type="text"
            value={newCharacterId}
            maxLength={64}
            placeholder="mara"
            onChange={(event) =>
              setNewCharacterId(event.target.value)
            }
          />
        </label>

        <button type="button" onClick={addCharacter}>
          Add character
        </button>
      </div>

      <div className="character-editor-layout">
        <nav aria-label="Characters to edit">
          <ul className="character-editor-list">
            {story.characters.map((character) => (
              <li key={character.id}>
                <button
                  type="button"
                  aria-pressed={
                    character.id === selectedCharacterId
                  }
                  onClick={() => {
                    setSelectedCharacterId(character.id);
                    setNewAvatarId("");
                    setError("");
                  }}
                >
                  {character.name || character.id}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {selectedCharacter ? (
          <div className="character-editor-details">
            <p className="story-authoring-help">
              Character ID: {selectedCharacter.id}
            </p>

            <div className="story-authoring-fields">
              <label>
                Name
                <input
                  type="text"
                  value={selectedCharacter.name}
                  onChange={(event) =>
                    updateCharacter(selectedCharacter.id, {
                      name: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Avatar initials
                <input
                  type="text"
                  maxLength={4}
                  value={selectedCharacter.initials}
                  onChange={(event) =>
                    updateCharacter(selectedCharacter.id, {
                      initials: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Role
                <input
                  type="text"
                  value={selectedCharacter.role}
                  onChange={(event) =>
                    updateCharacter(selectedCharacter.id, {
                      role: event.target.value,
                    })
                  }
                />
              </label>
            </div>

            <label className="character-visibility-control">
              <input
                type="checkbox"
                checked={
                  selectedCharacter.initiallyVisible ?? true
                }
                onChange={(event) =>
                  updateCharacter(selectedCharacter.id, {
                    initiallyVisible: event.target.checked,
                  })
                }
              />
              Visible when the story starts
            </label>

            <section aria-labelledby="character-avatars-title">
              <h3 id="character-avatars-title">Avatar variants</h3>

              <label className="character-default-avatar">
                Default avatar
                <select
                  value={selectedCharacter.defaultAvatarId ?? ""}
                  onChange={(event) =>
                    updateCharacter(selectedCharacter.id, {
                      defaultAvatarId:
                        event.target.value || undefined,
                    })
                  }
                >
                  <option value="">Use initials</option>

                  {Object.keys(
                    selectedCharacter.avatars ?? {},
                  ).map((avatarId) => (
                    <option key={avatarId} value={avatarId}>
                      {avatarId}
                    </option>
                  ))}
                </select>
              </label>

              <ul className="character-avatar-list">
                {Object.entries(
                  selectedCharacter.avatars ?? {},
                ).map(([avatarId, document]) => (
                  <li key={avatarId}>
                    <div className="story-avatar-picture">
                      <AvatarPreview
                        document={document}
                        size={40}
                        label={`Avatar ${avatarId}`}
                      />
                    </div>

                    <span className="character-avatar-name">
                      {avatarId}
                    </span>

                    <button
                      type="button"
                      onClick={() => editAvatar(avatarId)}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteAvatar(avatarId)}
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>

              {Object.keys(
                selectedCharacter.avatars ?? {},
              ).length === 0 && (
                <p className="story-authoring-help">
                  No artwork yet. This character uses initials.
                </p>
              )}

              <div className="character-create-controls">
                <label>
                  New avatar ID
                  <input
                    type="text"
                    maxLength={64}
                    value={newAvatarId}
                    placeholder={selectedCharacter.id}
                    onChange={(event) =>
                      setNewAvatarId(event.target.value)
                    }
                  />
                </label>

                <button
                  type="button"
                  onClick={createAvatarVariant}
                >
                  Create avatar
                </button>
              </div>
            </section>

            <button type="button" onClick={deleteCharacter}>
              Delete character
            </button>
          </div>
        ) : (
          <p>Select a character or add one to begin.</p>
        )}
      </div>

      <p className="story-authoring-error" role="alert">
        {error}
      </p>
    </section>
  );
}

export default CharacterEditor;