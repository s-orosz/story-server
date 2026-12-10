import { useState } from "react";
import type {
  ScheduledStoryAction,
  StoryAction,
  StoryDefinition,
  StoryEventDefinition,
} from "../story/types";

type TimelineActionEditorProps = {
  story: StoryDefinition;
  event: StoryEventDefinition;
  onChange: (actions: ScheduledStoryAction[]) => void;
};

type ActionType = StoryAction["type"];

const ACTION_LABELS: Record<ActionType, string> = {
  sendMessage: "Send message",
  setCharacterAvatar: "Change character avatar",
  setCharacterVisibility: "Change character visibility",
  unlockChannel: "Unlock channel",
  setFlag: "Set flag",
  startEvent: "Start another event",
};

function TimelineActionEditor({
  story,
  event,
  onChange,
}: TimelineActionEditorProps) {
  const [selectedActionId, setSelectedActionId] = useState("");
  const [newActionType, setNewActionType] =
    useState<ActionType>("sendMessage");
  const [error, setError] = useState("");

  const selectedAction =
    event.actions.find((item) => item.id === selectedActionId) ??
    event.actions[0];

  function createAction(type: ActionType): StoryAction | null {
    const channel = story.channels[0];
    const character = story.characters[0];

    switch (type) {
      case "sendMessage":
        if (!channel || !character) {
          setError("Create a channel and character first.");
          return null;
        }

        return {
          type,
          channelId: channel.id,
          characterId: character.id,
          text: "New message",
        };

      case "setCharacterAvatar": {
        const characterWithAvatar = story.characters.find(
          (item) => Object.keys(item.avatars ?? {}).length > 0,
        );

        if (!characterWithAvatar) {
          setError("Create a character avatar before adding this action.");
          return null;
        }

        return {
          type,
          characterId: characterWithAvatar.id,
          avatarId:
            characterWithAvatar.defaultAvatarId ??
            Object.keys(characterWithAvatar.avatars ?? {})[0],
        };
      }

      case "setCharacterVisibility":
        if (!character) {
          setError("Create a character first.");
          return null;
        }

        return {
          type,
          characterId: character.id,
          visible: true,
        };

      case "unlockChannel":
        if (!channel) {
          setError("Create a channel first.");
          return null;
        }

        return {
          type,
          channelId: channel.id,
        };

      case "setFlag":
        return {
          type,
          flag: "new-flag",
        };

      case "startEvent": {
        const otherEvent = story.events.find(
          (item) => item.id !== event.id,
        );

        if (!otherEvent) {
          setError("Create another event first.");
          return null;
        }

        return {
          type,
          eventId: otherEvent.id,
        };
      }
    }
  }

  function addAction() {
    setError("");

    const action = createAction(newActionType);

    if (!action) return;

    const scheduled: ScheduledStoryAction = {
      id: crypto.randomUUID(),
      offsetMs: Math.max(
        0,
        ...event.actions.map((item) => item.offsetMs),
      ),
      action,
    };

    onChange([...event.actions, scheduled]);
    setSelectedActionId(scheduled.id);
  }

  function updateSelected(
    changes: Partial<ScheduledStoryAction>,
  ) {
    if (!selectedAction) return;

    setError("");

    onChange(
      event.actions.map((item) =>
        item.id === selectedAction.id
          ? { ...item, ...changes }
          : item,
      ),
    );
  }

  function updateAction(action: StoryAction) {
    updateSelected({ action });
  }

  function updateOffset(minutes: number, seconds: number) {
    if (
      !Number.isSafeInteger(minutes) ||
      minutes < 0 ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds >= 60
    ) {
      return;
    }

    const offsetMs = minutes * 60_000 + Math.round(seconds * 1000);

    if (!Number.isSafeInteger(offsetMs)) return;

    updateSelected({ offsetMs });
  }

  function moveAction(direction: -1 | 1) {
    if (!selectedAction) return;

    const index = event.actions.findIndex(
      (item) => item.id === selectedAction.id,
    );

    const nextIndex = index + direction;

    if (nextIndex < 0 || nextIndex >= event.actions.length) return;

    const actions = [...event.actions];

    [actions[index], actions[nextIndex]] = [
      actions[nextIndex],
      actions[index],
    ];

    onChange(actions);
  }

  function deleteAction() {
    if (!selectedAction) return;

    const confirmed = window.confirm(
      "Delete this scheduled action from the authoring draft?",
    );

    if (!confirmed) return;

    onChange(
      event.actions.filter((item) => item.id !== selectedAction.id),
    );

    setSelectedActionId("");
  }

  function renderActionFields(action: StoryAction) {
    switch (action.type) {
      case "sendMessage": {
        const character = story.characters.find(
          (item) => item.id === action.characterId,
        );

        return (
          <>
            <label>
              Channel
              <select
                value={action.channelId}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    channelId: change.target.value,
                  })
                }
              >
                {story.channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    #{channel.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Author
              <select
                value={action.characterId}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    characterId: change.target.value,
                    avatarId: undefined,
                  })
                }
              >
                {story.characters.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Message text
              <textarea
                rows={4}
                value={action.text}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    text: change.target.value,
                  })
                }
              />
            </label>

            <label>
              Message avatar
              <select
                value={action.avatarId ?? ""}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    avatarId: change.target.value || undefined,
                  })
                }
              >
                <option value="">
                  Use current avatar at delivery
                </option>

                {Object.keys(character?.avatars ?? {}).map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </label>

            <p className="story-authoring-help">
              The runtime will record the actual delivery time.
              No fictional timestamp needs to be entered here.
            </p>
          </>
        );
      }

      case "setCharacterAvatar": {
        const charactersWithAvatars = story.characters.filter(
          (item) => Object.keys(item.avatars ?? {}).length > 0,
        );

        const character = story.characters.find(
          (item) => item.id === action.characterId,
        );

        return (
          <>
            <label>
              Character
              <select
                value={action.characterId}
                onChange={(change) => {
                  const nextCharacter = story.characters.find(
                    (item) => item.id === change.target.value,
                  );

                  if (!nextCharacter) return;

                  updateAction({
                    ...action,
                    characterId: nextCharacter.id,
                    avatarId:
                      nextCharacter.defaultAvatarId ??
                      Object.keys(nextCharacter.avatars ?? {})[0],
                  });
                }}
              >
                {charactersWithAvatars.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Avatar variant
              <select
                value={action.avatarId}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    avatarId: change.target.value,
                  })
                }
              >
                {Object.keys(character?.avatars ?? {}).map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </label>
          </>
        );
      }

      case "setCharacterVisibility":
        return (
          <>
            <label>
              Character
              <select
                value={action.characterId}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    characterId: change.target.value,
                  })
                }
              >
                {story.characters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Visibility
              <select
                value={action.visible ? "visible" : "hidden"}
                onChange={(change) =>
                  updateAction({
                    ...action,
                    visible: change.target.value === "visible",
                  })
                }
              >
                <option value="visible">Visible</option>
                <option value="hidden">Hidden</option>
              </select>
            </label>
          </>
        );

      case "unlockChannel":
        return (
          <label>
            Channel to unlock
            <select
              value={action.channelId}
              onChange={(change) =>
                updateAction({
                  ...action,
                  channelId: change.target.value,
                })
              }
            >
              {story.channels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  #{channel.name}
                </option>
              ))}
            </select>
          </label>
        );

      case "setFlag":
        return (
          <label>
            Flag name
            <input
              type="text"
              value={action.flag}
              placeholder="recording-opened"
              onChange={(change) =>
                updateAction({
                  ...action,
                  flag: change.target.value,
                })
              }
            />
          </label>
        );

      case "startEvent":
        return (
          <label>
            Event to start
            <select
              value={action.eventId}
              onChange={(change) =>
                updateAction({
                  ...action,
                  eventId: change.target.value,
                })
              }
            >
              {story.events
                .filter((item) => item.id !== event.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
        );
    }
  }

  const selectedIndex = event.actions.findIndex(
    (item) => item.id === selectedAction?.id,
  );

  return (
    <section
      className="timeline-action-editor"
      aria-labelledby="timeline-actions-title"
    >
      <h3 id="timeline-actions-title">Scheduled actions</h3>

      <div className="timeline-add-controls">
        <label>
          New action type
          <select
            value={newActionType}
            onChange={(change) =>
              setNewActionType(change.target.value as ActionType)
            }
          >
            {(Object.keys(ACTION_LABELS) as ActionType[]).map((type) => (
              <option key={type} value={type}>
                {ACTION_LABELS[type]}
              </option>
            ))}
          </select>
        </label>

        <button type="button" onClick={addAction}>
          Add action
        </button>
      </div>

      <ol className="timeline-action-list">
        {event.actions.map((item) => {
          const minutes = Math.floor(item.offsetMs / 60_000);
          const seconds = (item.offsetMs % 60_000) / 1000;

          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={item.id === selectedAction?.id}
                onClick={() => {
                  setSelectedActionId(item.id);
                  setError("");
                }}
              >
                <span className="timeline-action-time">
                  {String(minutes).padStart(2, "0")}:
                  {seconds.toFixed(3).padStart(6, "0")}
                </span>
                {" — "}
                {ACTION_LABELS[item.action.type]}
                {item.action.type === "sendMessage" &&
                  `: ${item.action.text.slice(0, 60)}`}
              </button>
            </li>
          );
        })}
      </ol>

      {selectedAction ? (
        <div className="timeline-action-details">
          <p className="story-authoring-help">
            Action ID: {selectedAction.id}
          </p>

          <fieldset className="timeline-offset-fields">
            <legend>Time after this event starts</legend>

            <label>
              Minutes
              <input
                type="number"
                min="0"
                step="1"
                value={Math.floor(selectedAction.offsetMs / 60_000)}
                onChange={(change) =>
                  updateOffset(
                    change.target.valueAsNumber,
                    (selectedAction.offsetMs % 60_000) / 1000,
                  )
                }
              />
            </label>

            <label>
              Seconds
              <input
                type="number"
                min="0"
                max="59.999"
                step="0.1"
                value={(selectedAction.offsetMs % 60_000) / 1000}
                onChange={(change) =>
                  updateOffset(
                    Math.floor(selectedAction.offsetMs / 60_000),
                    change.target.valueAsNumber,
                  )
                }
              />
            </label>
          </fieldset>

          <div className="story-authoring-fields">
            {renderActionFields(selectedAction.action)}
          </div>

          <div className="story-authoring-actions">
            <button
              type="button"
              disabled={selectedIndex <= 0}
              onClick={() => moveAction(-1)}
            >
              Move earlier in list
            </button>

            <button
              type="button"
              disabled={selectedIndex >= event.actions.length - 1}
              onClick={() => moveAction(1)}
            >
              Move later in list
            </button>

            <button type="button" onClick={deleteAction}>
              Delete action
            </button>
          </div>
        </div>
      ) : (
        <p>No actions yet. Choose an action type and add one.</p>
      )}

      <p className="story-authoring-help">
        Offsets determine execution time. List order determines
        execution order only when actions have the same offset.
      </p>

      <p className="story-authoring-error" role="alert">
        {error}
      </p>
    </section>
  );
}

export default TimelineActionEditor;