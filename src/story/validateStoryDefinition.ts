import { parseAvatarDocument } from "../avatar/avatarFiles";
import type {
  Character,
  StoryDefinition,
} from "./types";

type RecordValue = Record<string, unknown>;

function requireRecord(
  value: unknown,
  label: string,
): RecordValue {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new Error(`${label} must be an object.`);
  }

  return value as RecordValue;
}

function requireArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }

  return value;
}

function requireString(
  value: unknown,
  label: string,
  allowEmpty = false,
): string {
  if (
    typeof value !== "string" ||
    (!allowEmpty && value.trim().length === 0)
  ) {
    throw new Error(`${label} must be a ${allowEmpty ? "" : "nonempty "}string.`);
  }

  return value;
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be true or false.`);
  }

  return value;
}

function requireUniqueIds(
  records: RecordValue[],
  label: string,
): Set<string> {
  const ids = new Set<string>();

  for (const record of records) {
    const id = requireString(record.id, `${label} ID`);

    if (ids.has(id)) {
      throw new Error(`Duplicate ${label} ID: "${id}".`);
    }

    ids.add(id);
  }

  return ids;
}

function requireReference(
  value: unknown,
  ids: Set<string>,
  label: string,
): string {
  const id = requireString(value, label);

  if (!ids.has(id)) {
    throw new Error(`${label} references a missing ID: "${id}".`);
  }

  return id;
}

export function parseStoryDefinition(
  value: unknown,
): StoryDefinition {
  const root = requireRecord(value, "Story");

  if (root.schemaVersion !== 1) {
    throw new Error("Unsupported story schema version.");
  }

  requireString(root.id, "Story ID");
  requireString(root.title, "Story title");
  requireString(root.description, "Story description", true);

  if (
    typeof root.revision !== "number" ||
    !Number.isInteger(root.revision) ||
    root.revision < 1
  ) {
    throw new Error("Story revision must be a positive integer.");
  }

  if (root.timingMode !== "activeSession") {
    throw new Error('Story timing mode must be "activeSession".');
  }

  const channelRecords = requireArray(root.channels, "Channels").map(
    (item) => requireRecord(item, "Channel"),
  );

  const characterRecords = requireArray(
    root.characters,
    "Characters",
  ).map((item) => requireRecord(item, "Character"));

  const eventRecords = requireArray(root.events, "Events").map(
    (item) => requireRecord(item, "Event"),
  );

  if (channelRecords.length === 0) {
    throw new Error("The story must contain at least one channel.");
  }

  const channelIds = requireUniqueIds(channelRecords, "channel");
  const characterIds = requireUniqueIds(characterRecords, "character");
  const eventIds = requireUniqueIds(eventRecords, "event");

  // "you" is reserved for the reader.
  if (characterIds.has("you")) {
    throw new Error('Character ID "you" is reserved for the reader.');
  }

  const channels = channelRecords.map((channel) => ({
    id: requireString(channel.id, "Channel ID"),
    name: requireString(channel.name, "Channel name"),
    description: requireString(
      channel.description,
      "Channel description",
      true,
    ),
    initiallyUnlocked:
      channel.initiallyUnlocked === undefined
        ? true
        : requireBoolean(
            channel.initiallyUnlocked,
            "Channel initiallyUnlocked",
          ),
  }));

  if (!channels.some((channel) => channel.initiallyUnlocked)) {
    throw new Error("At least one channel must initially be unlocked.");
  }

  const characters: Character[] = characterRecords.map((character) => {
    const id = requireString(character.id, "Character ID");

    const avatarRecords =
      character.avatars === undefined
        ? {}
        : requireRecord(character.avatars, `Avatars for "${id}"`);

    const avatars: NonNullable<Character["avatars"]> =
      Object.create(null);

    for (const avatarId of Object.keys(avatarRecords)) {
      requireString(avatarId, `Avatar ID for "${id}"`);

      try {
        avatars[avatarId] = parseAvatarDocument(avatarRecords[avatarId]);
      } catch (error) {
        throw new Error(
          `Invalid avatar "${avatarId}" for "${id}": ${
            error instanceof Error ? error.message : "Invalid artwork."
          }`,
        );
      }
    }

    const defaultAvatarId =
      character.defaultAvatarId === undefined
        ? undefined
        : requireString(
            character.defaultAvatarId,
            `Default avatar for "${id}"`,
          );

    if (
      defaultAvatarId !== undefined &&
      !Object.prototype.hasOwnProperty.call(avatars, defaultAvatarId)
    ) {
      throw new Error(
        `Character "${id}" has a missing default avatar: "${defaultAvatarId}".`,
      );
    }

    return {
      id,
      name: requireString(character.name, "Character name"),
      initials: requireString(character.initials, "Character initials"),
      role: requireString(character.role, "Character role", true),
      initiallyVisible:
        character.initiallyVisible === undefined
          ? true
          : requireBoolean(
              character.initiallyVisible,
              "Character initiallyVisible",
            ),
      defaultAvatarId,
      avatars,
    };
  });

  const charactersById = new Map(
    characters.map((character) => [character.id, character]),
  );

  function validateAvatarReference(
    characterId: string,
    avatarValue: unknown,
  ) {
    const avatarId = requireString(avatarValue, "Avatar ID");
    const character = charactersById.get(characterId);

    if (
      !character?.avatars ||
      !Object.prototype.hasOwnProperty.call(character.avatars, avatarId)
    ) {
      throw new Error(
        `Avatar "${avatarId}" does not exist for character "${characterId}".`,
      );
    }
  }

  const actionIds = new Set<string>();
  const eventLinks = new Map<string, string[]>();

  for (const event of eventRecords) {
    const eventId = requireString(event.id, "Event ID");
    requireString(event.name, `Name of event "${eventId}"`);

    if (event.branchGroup !== undefined) {
      requireString(event.branchGroup, "Branch group");
    
      const trigger = requireRecord(event.trigger, "Event trigger");
    
      if (trigger.type !== "firstReaderAvatar") {
        throw new Error(
          "Branch groups currently apply only to first-reader-avatar events.",
        );
      }
    }
    
    if (event.firstAvatarConditions !== undefined) {
      const trigger = requireRecord(event.trigger, "Event trigger");
    
      if (trigger.type !== "firstReaderAvatar") {
        throw new Error(
          "Avatar conditions require a first-reader-avatar trigger.",
        );
      }
    
      const conditions = requireRecord(
        event.firstAvatarConditions,
        "First-avatar conditions",
      );
    
      for (const field of [
        "minShapes",
        "maxShapes",
        "minColors",
        "maxColors",
      ]) {
        const value = conditions[field];
    
        if (
          value !== undefined &&
          (
            typeof value !== "number" ||
            !Number.isSafeInteger(value) ||
            value < 0
          )
        ) {
          throw new Error(`${field} must be a nonnegative integer.`);
        }
      }
    
      for (const field of [
        "usesDefaultShapeColor",
        "usesDefaultBackgroundColor",
      ]) {
        if (conditions[field] !== undefined) {
          requireBoolean(conditions[field], field);
        }
      }
    
      if (
        typeof conditions.minShapes === "number" &&
        typeof conditions.maxShapes === "number" &&
        conditions.minShapes > conditions.maxShapes
      ) {
        throw new Error("Minimum shapes cannot exceed maximum shapes.");
      }
    
      if (
        typeof conditions.minColors === "number" &&
        typeof conditions.maxColors === "number" &&
        conditions.minColors > conditions.maxColors
      ) {
        throw new Error("Minimum colors cannot exceed maximum colors.");
      }
    }

    const trigger = requireRecord(event.trigger, "Event trigger");

    switch (trigger.type) {
      case "storyStarted":
      case "firstReaderAvatar":
      case "manual":
        break;

      case "channelOpened":
      case "readerMessageSent":
        requireReference(
          trigger.channelId,
          channelIds,
          "Trigger channel",
        );
        break;

      case "flagSet":
        requireString(trigger.flag, "Trigger flag");
        break;

      default:
        throw new Error(`Unknown trigger type in event "${eventId}".`);
    }

    const linkedEvents: string[] = [];

    const scheduledActions = requireArray(
      event.actions,
      `Actions in "${eventId}"`,
    );

    for (const item of scheduledActions) {
      const scheduled = requireRecord(item, "Scheduled action");
      const actionId = requireString(scheduled.id, "Action ID");

      if (actionIds.has(actionId)) {
        throw new Error(`Duplicate action ID: "${actionId}".`);
      }

      actionIds.add(actionId);

      if (
        typeof scheduled.offsetMs !== "number" ||
        !Number.isSafeInteger(scheduled.offsetMs) ||
        scheduled.offsetMs < 0
      ) {
        throw new Error(
          `Action "${actionId}" needs a nonnegative integer offsetMs.`,
        );
      }

      const action = requireRecord(scheduled.action, "Action");

      switch (action.type) {
        case "sendMessage": {
          requireReference(action.channelId, channelIds, "Message channel");

          const characterId = requireReference(
            action.characterId,
            characterIds,
            "Message character",
          );

          requireString(action.text, "Message text");

          if (action.avatarId !== undefined) {
            validateAvatarReference(characterId, action.avatarId);
          }

          break;
        }

        case "setCharacterAvatar": {
          const characterId = requireReference(
            action.characterId,
            characterIds,
            "Avatar-change character",
          );

          validateAvatarReference(characterId, action.avatarId);
          break;
        }

        case "setCharacterVisibility":
          requireReference(
            action.characterId,
            characterIds,
            "Visibility-change character",
          );
          requireBoolean(action.visible, "Character visibility");
          break;

        case "unlockChannel":
          requireReference(action.channelId, channelIds, "Unlocked channel");
          break;

        case "setFlag":
          requireString(action.flag, "Action flag");
          break;

        case "startEvent":
          linkedEvents.push(
            requireReference(action.eventId, eventIds, "Started event"),
          );
          break;

        default:
          throw new Error(`Unknown action type in "${actionId}".`);
      }
    }

    eventLinks.set(eventId, linkedEvents);
  }

  // Reject direct startEvent cycles in this initial authoring format.
  const visiting = new Set<string>();
  const visited = new Set<string>();

  function visitEvent(eventId: string) {
    if (visiting.has(eventId)) {
      throw new Error(
        `Event-start cycle detected involving "${eventId}".`,
      );
    }

    if (visited.has(eventId)) return;

    visiting.add(eventId);

    for (const linkedEventId of eventLinks.get(eventId) ?? []) {
      visitEvent(linkedEventId);
    }

    visiting.delete(eventId);
    visited.add(eventId);
  }

  for (const eventId of Array.from(eventIds)) {
    visitEvent(eventId);
  }

  // All fields required by the shared types have been checked above.
  // Replace characters/channels with their normalized versions.
  return {
    schemaVersion: 1,
    id: root.id as string,
    revision: root.revision as number,
    title: root.title as string,
    description: root.description as string,
    timingMode: "activeSession",
    channels,
    characters,
    events: eventRecords as unknown as StoryDefinition["events"],
  };
}