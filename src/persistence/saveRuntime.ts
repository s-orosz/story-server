import { createRuntimeState } from "../story/createRuntimeState";
import type {
  StoryDefinition,
  StoryRuntimeState,
} from "../story/types";
import { parseAvatarDocument } from "../avatar/avatarFiles";
import { getAvatarMetrics } from "../avatar/avatarMetrics";

export type SaveRuntimeResult =
  | { success: true }
  | { success: false; error: string };

function storageKey(story: StoryDefinition): string {
  return `story-server:${story.id}:runtime:v1:revision-${story.revision}`;
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === "string")
  );
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Number.isFinite(Date.parse(value))
  );
}

function hasUniqueIds(
  items: { id: string }[],
): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function isValidAvatar(value: unknown): boolean {
  try {
    parseAvatarDocument(value);
    return true;
  } catch {
    return false;
  }
}

function isRuntimeState(
  value: unknown,
  story: StoryDefinition,
): value is StoryRuntimeState {
  if (!isRecord(value)) return false;

  if (
    value.version !== 1 ||
    value.storyId !== story.id ||
    value.storyRevision !== story.revision ||
    typeof value.activeChannelId !== "string"
  ) {
    return false;
  }

  const channelIds = new Set(
    story.channels.map((channel) => channel.id),
  );

  const characterIds = new Set(
    story.characters.map((character) => character.id),
  );

  const eventIds = new Set(
    story.events.map((event) => event.id),
  );

  const actionIds = new Set(
    story.events.flatMap((event) =>
      event.actions.map((action) => action.id),
    ),
  );

  if (
    !isStringArray(value.startedEventIds) ||
    !value.startedEventIds.every((id) => eventIds.has(id)) ||
    !isStringArray(value.completedActionIds) ||
    !value.completedActionIds.every((id) => actionIds.has(id)) ||
    !isStringArray(value.unlockedChannelIds) ||
    !value.unlockedChannelIds.every((id) => channelIds.has(id)) ||
    !value.unlockedChannelIds.includes(value.activeChannelId) ||
    !isStringArray(value.flags)
  ) {
    return false;
  }

  const startedEventIds = value.startedEventIds;

  if (
    !Array.isArray(value.activeEvents) ||
    !value.activeEvents.every(
      (event: unknown) =>
        isRecord(event) &&
        typeof event.eventId === "string" &&
        eventIds.has(event.eventId) &&
        startedEventIds.includes(event.eventId) &&
        isTimestamp(event.startedAt) &&
        typeof event.elapsedMs === "number" &&
        Number.isFinite(event.elapsedMs) &&
        event.elapsedMs >= 0,
    )
  ) {
    return false;
  }

  if (
    !Array.isArray(value.characterStates) ||
    value.characterStates.length !== story.characters.length ||
    !value.characterStates.every((state: unknown) => {
      if (
        !isRecord(state) ||
        typeof state.characterId !== "string" ||
        !characterIds.has(state.characterId) ||
        typeof state.visible !== "boolean"
      ) {
        return false;
      }

      if (state.avatarId === undefined) return true;

      const character = story.characters.find(
        (item) => item.id === state.characterId,
      );

      return (
        typeof state.avatarId === "string" &&
        Object.prototype.hasOwnProperty.call(
          character?.avatars ?? {},
          state.avatarId,
        )
      );
    })
  ) {
    return false;
  }

  if (
    !Array.isArray(value.deliveredMessages) ||
    !value.deliveredMessages.every((message: unknown) => {
      if (
        !isRecord(message) ||
        typeof message.id !== "string" ||
        typeof message.actionId !== "string" ||
        !actionIds.has(message.actionId) ||
        typeof message.eventId !== "string" ||
        !eventIds.has(message.eventId) ||
        typeof message.channelId !== "string" ||
        !channelIds.has(message.channelId) ||
        typeof message.authorId !== "string" ||
        !characterIds.has(message.authorId) ||
        typeof message.text !== "string" ||
        !isTimestamp(message.deliveredAt)
      ) {
        return false;
      }

      if (message.avatarId === undefined) return true;

      const character = story.characters.find(
        (item) => item.id === message.authorId,
      );

      return (
        typeof message.avatarId === "string" &&
        Object.prototype.hasOwnProperty.call(
          character?.avatars ?? {},
          message.avatarId,
        )
      );
    })
  ) {
    return false;
  }

  if (
    !Array.isArray(value.readerMessages) ||
    !value.readerMessages.every(
      (message: unknown) =>
        isRecord(message) &&
        typeof message.id === "string" &&
        typeof message.channelId === "string" &&
        channelIds.has(message.channelId) &&
        message.authorId === "you" &&
        typeof message.time === "string" &&
        typeof message.text === "string" &&
        isTimestamp(message.createdAt),
    )
  ) {
    return false;
  }

  const participantIds = new Set([
    "you",
    ...story.characters.map((character) => character.id),
  ]);
  
  if (
    !Array.isArray(value.avatarAnnouncements) ||
    !value.avatarAnnouncements.every(
      (announcement: unknown) =>
        isRecord(announcement) &&
        typeof announcement.id === "string" &&
        announcement.id.length > 0 &&
        typeof announcement.channelId === "string" &&
        channelIds.has(announcement.channelId) &&
        typeof announcement.participantId === "string" &&
        participantIds.has(announcement.participantId) &&
        (
          announcement.kind === "introduction" ||
          announcement.kind === "change"
        ) &&
        (
          announcement.avatar === null ||
          isValidAvatar(announcement.avatar)
        ) &&
        isTimestamp(announcement.deliveredAt),
    )
  ) {
    return false;
  }
  
  if (
    !Array.isArray(value.participantAvatarStates) ||
    value.participantAvatarStates.length !== participantIds.size ||
    !value.participantAvatarStates.every(
      (participant: unknown) =>
        isRecord(participant) &&
        typeof participant.participantId === "string" &&
        participantIds.has(participant.participantId) &&
        typeof participant.introduced === "boolean" &&
        (
          participant.lastAvatarSignature === null ||
          typeof participant.lastAvatarSignature === "string"
        ),
    )
  ) {
    return false;
  }
  
  const savedParticipantIds = value.participantAvatarStates.map(
    (participant) => participant.participantId,
  );
  
  if (
    new Set(savedParticipantIds).size !== savedParticipantIds.length
  ) {
    return false;
  }
  
  if (value.firstReaderAvatar !== undefined) {
    const firstAvatar = value.firstReaderAvatar;
  
    if (
      !isRecord(firstAvatar) ||
      !isTimestamp(firstAvatar.savedAt) ||
      !isRecord(firstAvatar.metrics)
    ) {
      return false;
    }
  
    try {
      const avatar = parseAvatarDocument(firstAvatar.avatar);
      const expectedMetrics = getAvatarMetrics(avatar);
      const metrics = firstAvatar.metrics;
  
      if (
        metrics.shapeCount !== expectedMetrics.shapeCount ||
        metrics.uniqueShapeColorCount !==
          expectedMetrics.uniqueShapeColorCount ||
        metrics.usesDefaultShapeColor !==
          expectedMetrics.usesDefaultShapeColor ||
        metrics.usesDefaultBackgroundColor !==
          expectedMetrics.usesDefaultBackgroundColor
      ) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const state = value as StoryRuntimeState;

  // Check uniqueness so restoration cannot introduce duplicate records.
  return (
    new Set(state.startedEventIds).size ===
      state.startedEventIds.length &&
    new Set(state.completedActionIds).size ===
      state.completedActionIds.length &&
    new Set(state.unlockedChannelIds).size ===
      state.unlockedChannelIds.length &&
    new Set(
      state.activeEvents.map((event) => event.eventId),
    ).size === state.activeEvents.length &&
    new Set(
      state.characterStates.map((character) => character.characterId),
    ).size === state.characterStates.length &&
    hasUniqueIds([
      ...state.deliveredMessages,
      ...state.readerMessages,
      ...state.avatarAnnouncements,
    ])
  );
}

export function loadRuntime(
  story: StoryDefinition,
): StoryRuntimeState {
  try {
    const stored = localStorage.getItem(storageKey(story));

    if (!stored) {
      return createRuntimeState(story);
    }

    const parsed: unknown = JSON.parse(stored);
    const initialState = createRuntimeState(story);

    const candidate: unknown = isRecord(parsed)
      ? {
          ...parsed,
          avatarAnnouncements: parsed.avatarAnnouncements ?? [],
          participantAvatarStates:
            parsed.participantAvatarStates ??
            initialState.participantAvatarStates,
        }
      : parsed;

    if (!isRuntimeState(candidate, story)) {
      console.warn(
        "Saved runtime is invalid or incompatible. Starting a fresh session.",
      );

      return createRuntimeState(story);
    }

    return candidate;
  } catch (error) {
    console.warn("Could not load story runtime:", error);

    return createRuntimeState(story);
  }
}

export function saveRuntime(
  story: StoryDefinition,
  state: StoryRuntimeState,
): SaveRuntimeResult {
  try {
    if (!isRuntimeState(state, story)) {
      return {
        success: false,
        error: "The runtime contains invalid or incompatible data.",
      };
    }

    localStorage.setItem(
      storageKey(story),
      JSON.stringify(state),
    );

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Browser storage is unavailable.",
    };
  }
}