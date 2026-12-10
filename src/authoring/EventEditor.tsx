import { useState } from "react";
import type {
  FirstAvatarConditions,
  StoryDefinition,
  StoryEventDefinition,
  StoryEventTrigger,
} from "../story/types";
import TimelineActionEditor from "./TimelineActionEditor";

type EventEditorProps = {
  story: StoryDefinition;
  onChange: (story: StoryDefinition) => void;
};

type TriggerType = StoryEventTrigger["type"];

function EventEditor({
  story,
  onChange,
}: EventEditorProps) {
  const [selectedEventId, setSelectedEventId] = useState(
    () => story.events[0]?.id ?? "",
  );

  const [newEventId, setNewEventId] = useState("");
  const [error, setError] = useState("");

  const selectedEvent =
    story.events.find((event) => event.id === selectedEventId) ??
    story.events[0];

  function updateEvent(
    eventId: string,
    changes: Partial<StoryEventDefinition>,
  ) {
    setError("");

    onChange({
      ...story,
      events: story.events.map((event) =>
        event.id === eventId
          ? { ...event, ...changes }
          : event,
      ),
    });
  }

  function addEvent() {
    const id = newEventId.trim();

    setError("");

    if (!/^[a-z][a-z0-9_-]*$/.test(id)) {
      setError(
        "Use a lowercase ID starting with a letter, such as first-visit.",
      );
      return;
    }

    if (story.events.some((event) => event.id === id)) {
      setError("That event ID already exists.");
      return;
    }

    const event: StoryEventDefinition = {
      id,
      name: id,
      trigger: { type: "manual" },
      actions: [],
    };

    onChange({
      ...story,
      events: [...story.events, event],
    });

    setSelectedEventId(id);
    setNewEventId("");
  }

  function changeTriggerType(type: TriggerType) {
    if (!selectedEvent) return;

    let trigger: StoryEventTrigger;

    switch (type) {
      case "storyStarted":
        trigger = { type: "storyStarted" };
        break;

      case "firstReaderAvatar":
        trigger = { type: "firstReaderAvatar" };
        break;

      case "manual":
        trigger = { type: "manual" };
        break;

      case "channelOpened":
      case "readerMessageSent": {
        const channel = story.channels[0];

        if (!channel) {
          setError("Create a channel before using this trigger.");
          return;
        }

        trigger = {
          type,
          channelId: channel.id,
        };

        break;
      }

      case "flagSet":
        trigger = {
          type: "flagSet",
          flag: "new-flag",
        };
        break;
    }

    updateEvent(selectedEvent.id, {
      trigger,
      firstAvatarConditions:
        type === "firstReaderAvatar"
          ? selectedEvent.firstAvatarConditions
          : undefined,
      branchGroup:
        type === "firstReaderAvatar"
          ? selectedEvent.branchGroup
          : undefined,
    });
  }

  function changeTriggerChannel(channelId: string) {
    if (!selectedEvent) return;

    const trigger = selectedEvent.trigger;

    if (
      trigger.type !== "channelOpened" &&
      trigger.type !== "readerMessageSent"
    ) {
      return;
    }

    updateEvent(selectedEvent.id, {
      trigger: {
        ...trigger,
        channelId,
      },
    });
  }

  function deleteEvent() {
    if (!selectedEvent) return;

    setError("");

    const isReferenced = story.events.some((event) =>
      event.actions.some(
        ({ action }) =>
          action.type === "startEvent" &&
          action.eventId === selectedEvent.id,
      ),
    );

    if (isReferenced) {
      setError(
        "Another scheduled action starts this event. Change that reference before deleting it.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Delete event "${selectedEvent.name}" and its ${selectedEvent.actions.length} scheduled actions?\n\nThis removes them from the authoring draft.`,
    );

    if (!confirmed) return;

    const events = story.events.filter(
      (event) => event.id !== selectedEvent.id,
    );

    onChange({
      ...story,
      events,
    });

    setSelectedEventId(events[0]?.id ?? "");
  }

  function updateAvatarConditions(
    changes: Partial<FirstAvatarConditions>,
  ) {
    if (
      !selectedEvent ||
      selectedEvent.trigger.type !== "firstReaderAvatar"
    ) {
      return;
    }
  
    updateEvent(selectedEvent.id, {
      firstAvatarConditions: {
        ...selectedEvent.firstAvatarConditions,
        ...changes,
      },
    });
  }
  
  function moveEvent(direction: -1 | 1) {
    if (!selectedEvent) return;
  
    const index = story.events.findIndex(
      (event) => event.id === selectedEvent.id,
    );
  
    const nextIndex = index + direction;
  
    if (nextIndex < 0 || nextIndex >= story.events.length) return;
  
    const events = [...story.events];
  
    [events[index], events[nextIndex]] = [
      events[nextIndex],
      events[index],
    ];
  
    onChange({
      ...story,
      events,
    });
  }

  return (
    <section
      className="story-authoring-card"
      aria-labelledby="event-editor-title"
    >
      <h2 id="event-editor-title">Events and timelines</h2>

      <p className="story-authoring-help">
        An event starts a timeline. Its actions will run at offsets
        measured from that event’s start. Each event starts at most
        once per playthrough.
      </p>

      <div className="event-create-controls">
        <label>
          New event ID
          <input
            type="text"
            maxLength={64}
            value={newEventId}
            placeholder="first-general-visit"
            onChange={(event) =>
              setNewEventId(event.target.value)
            }
          />
        </label>

        <button type="button" onClick={addEvent}>
          Add event
        </button>
      </div>

      <div className="event-editor-layout">
        <nav aria-label="Events to edit">
          <ul className="event-editor-list">
            {story.events.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  aria-pressed={event.id === selectedEvent?.id}
                  onClick={() => {
                    setSelectedEventId(event.id);
                    setError("");
                  }}
                >
                  {event.name || event.id}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {selectedEvent ? (
          <div className="event-editor-details">
            <p className="story-authoring-help">
              Event ID: {selectedEvent.id}
            </p>

            <div className="story-authoring-fields">
              <label>
                Event name
                <input
                  type="text"
                  value={selectedEvent.name}
                  onChange={(event) =>
                    updateEvent(selectedEvent.id, {
                      name: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Start this event when
                <select
                  value={selectedEvent.trigger.type}
                  onChange={(event) =>
                    changeTriggerType(
                      event.target.value as TriggerType,
                    )
                  }
                >
                  <option value="storyStarted">
                    The story starts
                  </option>

                  <option value="firstReaderAvatar">
                    The reader enters with their first avatar
                  </option>

                  <option value="channelOpened">
                    The reader opens a channel
                  </option>

                  <option value="readerMessageSent">
                    The reader sends a message in a channel
                  </option>

                  <option value="flagSet">
                    A story flag is set
                  </option>

                  <option value="manual">
                    Another action starts this event
                  </option>
                </select>
              </label>

              {(
                selectedEvent.trigger.type === "channelOpened" ||
                selectedEvent.trigger.type === "readerMessageSent"
              ) && (
                <label>
                  Trigger channel
                  <select
                    value={selectedEvent.trigger.channelId}
                    onChange={(event) =>
                      changeTriggerChannel(event.target.value)
                    }
                  >
                    {story.channels.map((channel) => (
                      <option key={channel.id} value={channel.id}>
                        #{channel.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {selectedEvent.trigger.type === "flagSet" && (
                <label>
                  Trigger flag
                  <input
                    type="text"
                    value={selectedEvent.trigger.flag}
                    placeholder="recording-opened"
                    onChange={(event) =>
                      updateEvent(selectedEvent.id, {
                        trigger: {
                          type: "flagSet",
                          flag: event.target.value,
                        },
                      })
                    }
                  />
                </label>
              )}
            </div>

            {selectedEvent.trigger.type === "firstReaderAvatar" && (
              <fieldset className="first-avatar-conditions">
                <legend>First-avatar conditions</legend>

                <p className="story-authoring-help">
                  All specified conditions must match. Leave a numeric field
                  empty or choose “Any” to ignore that condition.
                  Shape colors exclude the background.
                </p>

                <div className="first-avatar-condition-grid">
                  {(
                    [
                      ["minShapes", "Minimum shapes"],
                      ["maxShapes", "Maximum shapes"],
                      ["minColors", "Minimum shape colors"],
                      ["maxColors", "Maximum shape colors"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field}>
                      {label}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={selectedEvent.firstAvatarConditions?.[field] ?? ""}
                        onChange={(change) => {
                          if (change.target.value === "") {
                            updateAvatarConditions({ [field]: undefined });
                            return;
                          }

                          const value = change.target.valueAsNumber;

                          if (!Number.isSafeInteger(value) || value < 0) return;

                          updateAvatarConditions({ [field]: value });
                        }}
                      />
                    </label>
                  ))}

                  {(
                    [
                      ["usesDefaultShapeColor", "Uses default shape color"],
                      ["usesDefaultBackgroundColor", "Uses default background"],
                    ] as const
                  ).map(([field, label]) => {
                    const value = selectedEvent.firstAvatarConditions?.[field];

                    return (
                      <label key={field}>
                        {label}
                        <select
                          value={
                            value === undefined
                              ? "any"
                              : value
                                ? "yes"
                                : "no"
                          }
                          onChange={(change) =>
                            updateAvatarConditions({
                              [field]:
                                change.target.value === "any"
                                  ? undefined
                                  : change.target.value === "yes",
                            })
                          }
                        >
                          <option value="any">Any</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </label>
                    );
                  })}
                </div>

                <label className="first-avatar-branch-field">
                  Branch group
                  <input
                    type="text"
                    value={selectedEvent.branchGroup ?? ""}
                    placeholder="mara-first-avatar-reaction"
                    onChange={(change) =>
                      updateEvent(selectedEvent.id, {
                        branchGroup: change.target.value.trim() || undefined,
                      })
                    }
                  />
                </label>

                <p className="story-authoring-help">
                  Events with the same branch group are alternatives.
                  The first matching event in the event list wins.
                  Put specific conditions first and an unconditional
                  fallback last. Without a group, every matching event starts.
                </p>
              </fieldset>
            )}

            {selectedEvent.trigger.type === "readerMessageSent" && (
              <p className="story-authoring-help">
                This trigger responds to any reader message in the
                chosen channel. It does not interpret the message’s
                text.
              </p>
            )}

            {selectedEvent.trigger.type === "manual" && (
              <p className="story-authoring-help">
                Add a “Start event” action to another timeline to
                start this event, or trigger it in the future preview.
              </p>
            )}

            <TimelineActionEditor
                key={selectedEvent.id}
                story={story}
                event={selectedEvent}
                onChange={(actions) =>
                    updateEvent(selectedEvent.id, { actions })
            }
            />

            <div className="story-authoring-actions">
              <button
                type="button"
                disabled={story.events[0]?.id === selectedEvent.id}
                onClick={() => moveEvent(-1)}
              >
                Move event earlier
              </button>

              <button
                type="button"
                disabled={
                  story.events[story.events.length - 1]?.id === selectedEvent.id
                }
                onClick={() => moveEvent(1)}
              >
                Move event later
              </button>

              <button type="button" onClick={deleteEvent}>
                Delete event
              </button>
            </div>
          </div>
        ) : (
          <p>No events yet. Add one to begin.</p>
        )}
      </div>

      <p className="story-authoring-error" role="alert">
        {error}
      </p>
    </section>
  );
}

export default EventEditor;