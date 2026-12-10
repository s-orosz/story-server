import { useState } from "react";
import type { Channel, StoryDefinition } from "../story/types";

type ChannelEditorProps = {
  story: StoryDefinition;
  onChange: (story: StoryDefinition) => void;
};

function ChannelEditor({
  story,
  onChange,
}: ChannelEditorProps) {
  const [selectedChannelId, setSelectedChannelId] = useState(
    () => story.channels[0]?.id ?? "",
  );

  const [newChannelId, setNewChannelId] = useState("");
  const [error, setError] = useState("");

  // Fall back if a different story is imported.
  const selectedChannel =
    story.channels.find(
      (channel) => channel.id === selectedChannelId,
    ) ?? story.channels[0];

  function updateChannel(
    channelId: string,
    changes: Partial<Channel>,
  ) {
    setError("");

    onChange({
      ...story,
      channels: story.channels.map((channel) =>
        channel.id === channelId
          ? { ...channel, ...changes }
          : channel,
      ),
    });
  }

  function addChannel() {
    const id = newChannelId.trim();

    setError("");

    if (!/^[a-z][a-z0-9_-]*$/.test(id)) {
      setError(
        "Use a lowercase ID starting with a letter, such as general or old-archive.",
      );
      return;
    }

    if (story.channels.some((channel) => channel.id === id)) {
      setError("That channel ID already exists.");
      return;
    }

    const channel: Channel = {
      id,
      name: id,
      description: "",
      initiallyUnlocked: true,
    };

    onChange({
      ...story,
      channels: [...story.channels, channel],
    });

    setSelectedChannelId(id);
    setNewChannelId("");
  }

  function setInitiallyUnlocked(
    channelId: string,
    unlocked: boolean,
  ) {
    if (!unlocked) {
      const anotherUnlockedChannel = story.channels.some(
        (channel) =>
          channel.id !== channelId &&
          (channel.initiallyUnlocked ?? true),
      );

      if (!anotherUnlockedChannel) {
        setError(
          "At least one channel must be unlocked when the story starts.",
        );
        return;
      }
    }

    updateChannel(channelId, {
      initiallyUnlocked: unlocked,
    });
  }

  function deleteChannel() {
    if (!selectedChannel) return;

    setError("");

    if (story.channels.length <= 1) {
      setError("The story must contain at least one channel.");
      return;
    }

    const channelId = selectedChannel.id;

    const isReferenced = story.events.some((event) => {
      const triggerUsesChannel =
        (
          event.trigger.type === "channelOpened" ||
          event.trigger.type === "readerMessageSent"
        ) &&
        event.trigger.channelId === channelId;

      const actionUsesChannel = event.actions.some(({ action }) =>
        (
          action.type === "sendMessage" ||
          action.type === "unlockChannel"
        ) &&
        action.channelId === channelId,
      );

      return triggerUsesChannel || actionUsesChannel;
    });

    if (isReferenced) {
      setError(
        "This channel is used by event triggers or scheduled actions. Change those references before deleting it.",
      );
      return;
    }

    const remainingChannels = story.channels.filter(
      (channel) => channel.id !== channelId,
    );

    if (
      !remainingChannels.some(
        (channel) => channel.initiallyUnlocked ?? true,
      )
    ) {
      setError(
        "Unlock another channel initially before deleting this one.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Delete channel "#${selectedChannel.name}" from the authoring draft?`,
    );

    if (!confirmed) return;

    onChange({
      ...story,
      channels: remainingChannels,
    });

    setSelectedChannelId(remainingChannels[0].id);
  }

  return (
    <section
      className="story-authoring-card"
      aria-labelledby="channel-editor-title"
    >
      <h2 id="channel-editor-title">Channels</h2>

      <div className="channel-create-controls">
        <label>
          New channel ID
          <input
            type="text"
            maxLength={64}
            value={newChannelId}
            placeholder="general"
            onChange={(event) =>
              setNewChannelId(event.target.value)
            }
          />
        </label>

        <button type="button" onClick={addChannel}>
          Add channel
        </button>
      </div>

      <div className="channel-editor-layout">
        <nav aria-label="Channels to edit">
          <ul className="channel-editor-list">
            {story.channels.map((channel) => (
              <li key={channel.id}>
                <button
                  type="button"
                  aria-pressed={
                    channel.id === selectedChannel?.id
                  }
                  onClick={() => {
                    setSelectedChannelId(channel.id);
                    setError("");
                  }}
                >
                  #{channel.name || channel.id}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {selectedChannel ? (
          <div className="channel-editor-details">
            <p className="story-authoring-help">
              Channel ID: {selectedChannel.id}
            </p>

            <div className="story-authoring-fields">
              <label>
                Channel name
                <input
                  type="text"
                  value={selectedChannel.name}
                  onChange={(event) =>
                    updateChannel(selectedChannel.id, {
                      name: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Description
                <textarea
                  rows={3}
                  value={selectedChannel.description}
                  onChange={(event) =>
                    updateChannel(selectedChannel.id, {
                      description: event.target.value,
                    })
                  }
                />
              </label>
            </div>

            <label className="channel-unlocked-control">
              <input
                type="checkbox"
                checked={
                  selectedChannel.initiallyUnlocked ?? true
                }
                onChange={(event) =>
                  setInitiallyUnlocked(
                    selectedChannel.id,
                    event.target.checked,
                  )
                }
              />
              Unlocked when the story starts
            </label>

            <p className="story-authoring-help">
              Locked channels will become available when an
              “Unlock channel” action runs. The reader runtime
              will enforce this once scheduling is connected.
            </p>

            <button
              type="button"
              disabled={story.channels.length <= 1}
              onClick={deleteChannel}
            >
              Delete channel
            </button>
          </div>
        ) : (
          <p>Add a channel to begin.</p>
        )}
      </div>

      <p className="story-authoring-error" role="alert">
        {error}
      </p>
    </section>
  );
}

export default ChannelEditor;