import type { AvatarDocument } from "../avatar/types";
import type { AvatarMetrics } from "../avatar/avatarMetrics";

/* Channels */

export type Channel = {
  id: string;
  name: string;
  description: string;

  // Omitted means unlocked for compatibility with existing data.
  initiallyUnlocked?: boolean;
};

/* Characters */

export type Character = {
  id: string;
  name: string;
  initials: string;
  role: string;

  // Omitted means visible for compatibility with existing data.
  initiallyVisible?: boolean;

  // Examples: "mara" or "eli".
  // Omit when the character has no avatar yet.
  defaultAvatarId?: string;

  // Keys can be "mara", "mara-worried", etc.
  avatars?: Record<string, AvatarDocument>;
};

/* Current message and progress types.
   Keep these while we transition the reader app to scheduled events. */

export type StoryMessage = {
  id: string;
  channelId: string;
  authorId: string;
  time: string;
  text: string;
  avatarId?: string;
};

export type ReaderMessage = {
  id: string;
  channelId: string;
  authorId: "you";
  time: string;
  text: string;
  createdAt: string;
};

export type StoryProgress = {
  version: 1;
  storyId: string;
  activeChannelId: string;
  flags: string[];
  readerMessages: ReaderMessage[];
};

/* Event triggers */

export type StoryEventTrigger =
  | {
      type: "storyStarted";
    }
  | {
      type: "firstReaderAvatar";
    }
  | {
      type: "channelOpened";
      channelId: string;
    }
  | {
      type: "readerMessageSent";
      channelId: string;
    }
  | {
      type: "flagSet";
      flag: string;
    }
  | {
      // Started by another action or the authoring preview.
      type: "manual";
    };

/* Actions that can happen during an event */

export type StoryAction =
  | {
      type: "sendMessage";
      channelId: string;
      characterId: string;
      text: string;

      // Omit to use the character's current avatar at delivery.
      avatarId?: string;
    }
  | {
      type: "setCharacterAvatar";
      characterId: string;
      avatarId: string;
    }
  | {
      type: "setCharacterVisibility";
      characterId: string;
      visible: boolean;
    }
  | {
      type: "unlockChannel";
      channelId: string;
    }
  | {
      type: "setFlag";
      flag: string;
    }
  | {
      type: "startEvent";
      eventId: string;
    };

/* A scheduled action within an event */

export type ScheduledStoryAction = {
  id: string;

  // Milliseconds since the event started.
  // For example, 15000 means 15 seconds.
  offsetMs: number;

  action: StoryAction;
};

/* An event and its timeline */

export type StoryEventDefinition = {
  id: string;
  name: string;
  trigger: StoryEventTrigger;
  actions: ScheduledStoryAction[];

  firstAvatarConditions?: FirstAvatarConditions;

  // Events in the same branch group are alternatives.
  // The first matching event in story.events wins.
  branchGroup?: string;
};

/* The complete authored story. */

export type StoryDefinition = {
  schemaVersion: 1;
  id: string;
  revision: number;
  title: string;
  description: string;

  // Story time advances while the reader's page is active.
  timingMode: "activeSession";

  channels: Channel[];
  characters: Character[];
  events: StoryEventDefinition[];
};

/* A message that has actually appeared for this reader. */

export type DeliveredStoryMessage = {
  id: string;
  actionId: string;
  eventId: string;
  channelId: string;
  authorId: string;
  text: string;

  // The avatar variant used when this message appeared.
  // Omitted means the character used initials.
  avatarId?: string;

  // Actual delivery timestamp, saved as an ISO date string.
  deliveredAt: string;
};

/* A scheduled event that has started in this playthrough. */

export type ActiveStoryEvent = {
  eventId: string;

  // Actual time when the event started.
  startedAt: string;

  // Accumulated active-session time since the event started.
  elapsedMs: number;
};

/* The character's current state during this playthrough. */

export type RuntimeCharacterState = {
  characterId: string;
  visible: boolean;
  avatarId?: string;
};

/* Saved state for the event-driven reader runtime. */

export type StoryRuntimeState = {
  version: 1;
  storyId: string;
  storyRevision: number;

  activeChannelId: string;

  // Events only start once per playthrough.
  startedEventIds: string[];

  // Events still waiting for one or more scheduled actions.
  activeEvents: ActiveStoryEvent[];

  // Prevent actions being executed more than once.
  completedActionIds: string[];

  characterStates: RuntimeCharacterState[];
  unlockedChannelIds: string[];
  flags: string[];

  deliveredMessages: DeliveredStoryMessage[];

  // Keep reader-authored messages separate from authored content.
  readerMessages: ReaderMessage[];

  avatarAnnouncements: AvatarAnnouncement[];
  participantAvatarStates: ParticipantAvatarState[];

  firstReaderAvatar?: {
    avatar: AvatarDocument;
    metrics: AvatarMetrics;
    savedAt: string;
};
};

export type AvatarAnnouncement = {
  id: string;
  channelId: string;

  // "you" for the reader, otherwise a character ID.
  participantId: string;

  kind: "introduction" | "change";

  // The artwork at announcement time.
  // null means the character was introduced using initials.
  avatar: AvatarDocument | null;

  deliveredAt: string;
};

export type ParticipantAvatarState = {
  participantId: string;
  introduced: boolean;

  // A serialized artwork snapshot used to detect actual changes.
  // null means the participant has no artwork.
  lastAvatarSignature: string | null;
};

export type FirstAvatarConditions = {
  minShapes?: number;
  maxShapes?: number;

  minColors?: number;
  maxColors?: number;

  usesDefaultShapeColor?: boolean;
  usesDefaultBackgroundColor?: boolean;
};