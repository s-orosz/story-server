import type {
  Channel,
  Character,
  StoryMessage,
  StoryDefinition,
  StoryRuntimeState,
  StoryEventTrigger,
  ScheduledStoryAction,
} from "./types";
import type { AvatarDocument } from "../avatar/types";
import { getAvatarMetrics } from "../avatar/avatarMetrics";
import type { AvatarMetrics } from "../avatar/avatarMetrics";
import type { FirstAvatarConditions } from "./types";

export function getActiveChannel(
  channels: Channel[],
  activeChannelId: string,
): Channel {
  const selectedChannel = channels.find(
    (channel) => channel.id === activeChannelId,
  );

  if (selectedChannel) {
    return selectedChannel;
  }

  const firstChannel = channels[0];

  if (!firstChannel) {
    throw new Error("The story must contain at least one channel.");
  }

  return firstChannel;
}

export function getChannelMessages(
  messages: StoryMessage[],
  channelId: string,
): StoryMessage[] {
  return messages.filter(
    (message) => message.channelId === channelId,
  );
}

export function getCharacterAvatar(
  character: Character,
  requestedAvatarId?: string,
): AvatarDocument | null {
  if (requestedAvatarId === "") return null;
  
  if (!character.avatars) return null;

  if (requestedAvatarId) {
    const requestedAvatar = character.avatars[requestedAvatarId];

    if (requestedAvatar) return requestedAvatar;
  }

  if (character.defaultAvatarId) {
    return character.avatars[character.defaultAvatarId] ?? null;
  }

  return null;
}

type ReaderStorySignal =
  | { type: "storyStarted" }
  | { type: "channelOpened"; channelId: string }
  | { type: "readerMessageSent"; channelId: string };

function cloneRuntime(
  state: StoryRuntimeState,
): StoryRuntimeState {
  return JSON.parse(JSON.stringify(state)) as StoryRuntimeState;
}

function triggerMatchesSignal(
  trigger: StoryEventTrigger,
  signal: ReaderStorySignal,
): boolean {
  switch (signal.type) {
    case "storyStarted":
      return trigger.type === "storyStarted";

    case "channelOpened":
      return (
        trigger.type === "channelOpened" &&
        trigger.channelId === signal.channelId
      );

    case "readerMessageSent":
      return (
        trigger.type === "readerMessageSent" &&
        trigger.channelId === signal.channelId
      );
  }
}

/*
 * Internal helper: mutates only the engine's cloned working state.
 * An event can start at most once per playthrough.
 */
function startEventInState(
  story: StoryDefinition,
  state: StoryRuntimeState,
  eventId: string,
  nowIso: string,
): void {
  if (state.startedEventIds.includes(eventId)) return;

  const event = story.events.find((item) => item.id === eventId);

  if (!event) {
    throw new Error(`Cannot start missing event "${eventId}".`);
  }

  state.startedEventIds.push(eventId);

  state.activeEvents.push({
    eventId,
    startedAt: nowIso,
    elapsedMs: 0,
  });
}

export function getAvatarSignature(
  avatar: AvatarDocument | null,
): string | null {
  if (!avatar) return null;

  // Compare rendered artwork, not layer names or shape labels.
  return JSON.stringify({
    backgroundColor: avatar.backgroundColor,
    shapes: avatar.shapes.map((shape) => ({
      kind: shape.kind,
      x: shape.x,
      y: shape.y,
      width: shape.width,
      height: shape.height,
      rotation: shape.rotation,
      fill: shape.fill.toLowerCase(),
      opacity: shape.opacity ?? 1,
      blur: shape.blur ?? 0,
      points: shape.points ?? null,
    })),
  });
}

function announceParticipantAvatar(
  story: StoryDefinition,
  state: StoryRuntimeState,
  participantId: string,
  avatar: AvatarDocument | null,
  nowIso: string,
): void {
  const participant = state.participantAvatarStates.find(
    (item) => item.participantId === participantId,
  );

  if (!participant) {
    throw new Error(
      `Missing avatar state for participant "${participantId}".`,
    );
  }

  const signature = getAvatarSignature(avatar);

  // No new announcement when the artwork hasn't changed.
  if (
    participant.introduced &&
    participant.lastAvatarSignature === signature
  ) {
    return;
  }

  const kind = participant.introduced
    ? "change"
    : "introduction";

  const channelId = kind === "introduction"
    ? "welcome"
    : "general";

  if (!story.channels.some((channel) => channel.id === channelId)) {
    throw new Error(
      `Avatar announcements require a channel with ID "${channelId}".`,
    );
  }

  state.avatarAnnouncements.push({
    id: `avatar-announcement-${state.avatarAnnouncements.length + 1}`,
    channelId,
    participantId,
    kind,
    avatar: avatar
      ? JSON.parse(JSON.stringify(avatar)) as AvatarDocument
      : null,
    deliveredAt: nowIso,
  });

  participant.introduced = true;
  participant.lastAvatarSignature = signature;
}

function announceVisibleCharacterAvatars(
  story: StoryDefinition,
  state: StoryRuntimeState,
  nowIso: string,
): void {
  for (const characterState of state.characterStates) {
    if (!characterState.visible) continue;

    const character = story.characters.find(
      (item) => item.id === characterState.characterId,
    );

    if (!character) continue;

    const avatar = characterState.avatarId
      ? character.avatars?.[characterState.avatarId] ?? null
      : null;

    announceParticipantAvatar(
      story,
      state,
      character.id,
      avatar,
      nowIso,
    );
  }
}

function executeAction(
  story: StoryDefinition,
  state: StoryRuntimeState,
  eventId: string,
  scheduled: ScheduledStoryAction,
  nowIso: string,
): void {
  const action = scheduled.action;

  switch (action.type) {
    case "sendMessage": {
      const characterState = state.characterStates.find(
        (item) => item.characterId === action.characterId,
      );

      state.deliveredMessages.push({
        id: `message-${scheduled.id}`,
        actionId: scheduled.id,
        eventId,
        channelId: action.channelId,
        authorId: action.characterId,
        text: action.text,
        avatarId: action.avatarId ?? characterState?.avatarId,
        deliveredAt: nowIso,
      });

      break;
    }

    case "setCharacterAvatar": {
      const characterState = state.characterStates.find(
        (item) => item.characterId === action.characterId,
      );
    
      if (characterState) {
        characterState.avatarId = action.avatarId;
      }
    
      announceVisibleCharacterAvatars(story, state, nowIso);
      break;
    }

    case "setCharacterVisibility": {
      const characterState = state.characterStates.find(
        (item) => item.characterId === action.characterId,
      );
    
      if (characterState) {
        characterState.visible = action.visible;
      }
    
      announceVisibleCharacterAvatars(story, state, nowIso);
      break;
    }

    case "unlockChannel":
      if (!state.unlockedChannelIds.includes(action.channelId)) {
        state.unlockedChannelIds.push(action.channelId);
      }
      break;

    case "setFlag":
      if (!state.flags.includes(action.flag)) {
        state.flags.push(action.flag);

        for (const event of story.events) {
          if (
            event.trigger.type === "flagSet" &&
            event.trigger.flag === action.flag
          ) {
            startEventInState(story, state, event.id, nowIso);
          }
        }
      }
      break;

    case "startEvent":
      startEventInState(story, state, action.eventId, nowIso);
      break;
  }

  state.completedActionIds.push(scheduled.id);
}

/*
 * Executes due actions, including zero-offset actions in events
 * that are started by another action during this update.
 */
function processDueActions(
  story: StoryDefinition,
  state: StoryRuntimeState,
  nowIso: string,
): void {
  const completed = new Set(state.completedActionIds);

  while (true) {
    const dueActions: {
      eventId: string;
      scheduled: ScheduledStoryAction;
      relativeDueTime: number;
      eventOrder: number;
      actionOrder: number;
    }[] = [];

    story.events.forEach((event, eventOrder) => {
      const activeEvent = state.activeEvents.find(
        (item) => item.eventId === event.id,
      );

      if (!activeEvent) return;

      event.actions.forEach((scheduled, actionOrder) => {
        if (
          !completed.has(scheduled.id) &&
          scheduled.offsetMs <= activeEvent.elapsedMs
        ) {
          dueActions.push({
            eventId: event.id,
            scheduled,
            relativeDueTime:
              scheduled.offsetMs - activeEvent.elapsedMs,
            eventOrder,
            actionOrder,
          });
        }
      });
    });

    if (dueActions.length === 0) break;

    // Execute overdue actions in their intended time order.
    // Ties use event order, then action order.
    dueActions.sort(
      (a, b) =>
        a.relativeDueTime - b.relativeDueTime ||
        a.eventOrder - b.eventOrder ||
        a.actionOrder - b.actionOrder,
    );

    // Process one action, then recalculate because it may start
    // another event with actions due immediately.
    const next = dueActions[0];

    executeAction(
      story,
      state,
      next.eventId,
      next.scheduled,
      nowIso,
    );

    completed.add(next.scheduled.id);
  }

  // Remove finished timelines, but retain their started IDs.
  state.activeEvents = state.activeEvents.filter((activeEvent) => {
    const event = story.events.find(
      (item) => item.id === activeEvent.eventId,
    );

    return (
      event !== undefined &&
      event.actions.some(
        (scheduled) => !completed.has(scheduled.id),
      )
    );
  });
}

function requireTimestamp(now: Date): string {
  if (!Number.isFinite(now.getTime())) {
    throw new Error("The runtime needs a valid current timestamp.");
  }

  return now.toISOString();
}

/*
 * Advances events already running by active-session milliseconds.
 * Newly started child events begin at zero when their starting
 * action is actually processed.
 */
export function advanceStory(
  story: StoryDefinition,
  currentState: StoryRuntimeState,
  elapsedMs: number,
  now: Date,
): StoryRuntimeState {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new Error("Elapsed story time must be nonnegative.");
  }

  const nowIso = requireTimestamp(now);
  const state = cloneRuntime(currentState);

  for (const event of state.activeEvents) {
    event.elapsedMs += elapsedMs;
  }

  processDueActions(story, state, nowIso);

  return state;
}

/*
 * Handles reader actions that can start events.
 * Sending a reader message itself will be handled by the app.
 */
export function applyStorySignal(
  story: StoryDefinition,
  currentState: StoryRuntimeState,
  signal: ReaderStorySignal,
  now: Date,
): StoryRuntimeState {
  const nowIso = requireTimestamp(now);
  const state = cloneRuntime(currentState);

  if (signal.type === "storyStarted") {
    announceVisibleCharacterAvatars(story, state, nowIso);
  }

  if (signal.type === "channelOpened") {
    if (!state.unlockedChannelIds.includes(signal.channelId)) {
      return state;
    }

    state.activeChannelId = signal.channelId;
  }

  if (
    signal.type === "readerMessageSent" &&
    !state.unlockedChannelIds.includes(signal.channelId)
  ) {
    return state;
  }

  for (const event of story.events) {
    if (triggerMatchesSignal(event.trigger, signal)) {
      startEventInState(story, state, event.id, nowIso);
    }
  }

  processDueActions(story, state, nowIso);

  return state;
}

/*
 * Used by the future authoring preview to start an event manually.
 */
export function startStoryEvent(
  story: StoryDefinition,
  currentState: StoryRuntimeState,
  eventId: string,
  now: Date,
): StoryRuntimeState {
  const nowIso = requireTimestamp(now);
  const state = cloneRuntime(currentState);

  startEventInState(story, state, eventId, nowIso);
  processDueActions(story, state, nowIso);

  return state;
}

function matchesFirstAvatarConditions(
  metrics: AvatarMetrics,
  conditions?: FirstAvatarConditions,
): boolean {
  if (!conditions) return true;

  return (
    (
      conditions.minShapes === undefined ||
      metrics.shapeCount >= conditions.minShapes
    ) &&
    (
      conditions.maxShapes === undefined ||
      metrics.shapeCount <= conditions.maxShapes
    ) &&
    (
      conditions.minColors === undefined ||
      metrics.uniqueShapeColorCount >= conditions.minColors
    ) &&
    (
      conditions.maxColors === undefined ||
      metrics.uniqueShapeColorCount <= conditions.maxColors
    ) &&
    (
      conditions.usesDefaultShapeColor === undefined ||
      metrics.usesDefaultShapeColor ===
        conditions.usesDefaultShapeColor
    ) &&
    (
      conditions.usesDefaultBackgroundColor === undefined ||
      metrics.usesDefaultBackgroundColor ===
        conditions.usesDefaultBackgroundColor
    )
  );
}

export function applyReaderAvatar(
  story: StoryDefinition,
  currentState: StoryRuntimeState,
  avatar: AvatarDocument,
  now: Date,
): StoryRuntimeState {
  const nowIso = requireTimestamp(now);
  const state = cloneRuntime(currentState);

  const isFirstAvatar = state.firstReaderAvatar === undefined;

  if (isFirstAvatar) {
    state.firstReaderAvatar = {
      avatar: JSON.parse(JSON.stringify(avatar)) as AvatarDocument,
      metrics: getAvatarMetrics(avatar),
      savedAt: nowIso,
    };
  }

  announceParticipantAvatar(
    story,
    state,
    "you",
    avatar,
    nowIso,
  );

  if (isFirstAvatar && state.firstReaderAvatar) {
    const chosenGroups = new Set<string>();

    for (const event of story.events) {
      if (event.trigger.type !== "firstReaderAvatar") continue;

      if (
        event.branchGroup &&
        chosenGroups.has(event.branchGroup)
      ) {
        continue;
      }

      if (
        !matchesFirstAvatarConditions(
          state.firstReaderAvatar.metrics,
          event.firstAvatarConditions,
        )
      ) {
        continue;
      }

      startEventInState(story, state, event.id, nowIso);

      if (event.branchGroup) {
        chosenGroups.add(event.branchGroup);
      }
    }

    processDueActions(story, state, nowIso);
  }

  return state;
}