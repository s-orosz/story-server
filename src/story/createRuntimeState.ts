import type {
    StoryDefinition,
    StoryRuntimeState,
  } from "./types";
import { getAvatarSignature } from "./storyEngine";
  
  export function createRuntimeState(
    story: StoryDefinition,
  ): StoryRuntimeState {
    const unlockedChannels = story.channels.filter(
      (channel) => channel.initiallyUnlocked ?? true,
    );
  
    const firstChannel = unlockedChannels[0];
  
    if (!firstChannel) {
      throw new Error(
        "The story must contain at least one initially unlocked channel.",
      );
    }
  
    return {
      version: 1,
      storyId: story.id,
      storyRevision: story.revision,
  
      activeChannelId: firstChannel.id,
  
      startedEventIds: [],
      activeEvents: [],
      completedActionIds: [],
  
      characterStates: story.characters.map((character) => ({
        characterId: character.id,
        visible: character.initiallyVisible ?? true,
        avatarId: character.defaultAvatarId,
      })),
  
      unlockedChannelIds: unlockedChannels.map(
        (channel) => channel.id,
      ),
  
      flags: [],
      deliveredMessages: [],
      readerMessages: [],

      avatarAnnouncements: [],

      participantAvatarStates: [
        {
          participantId: "you",
          introduced: false,
          lastAvatarSignature: null,
        },
      
        ...story.characters.map((character) => {
          const initiallyVisible = character.initiallyVisible ?? true;
      
          const avatar = character.defaultAvatarId
            ? character.avatars?.[character.defaultAvatarId] ?? null
            : null;
      
          return {
            participantId: character.id,
      
            // Characters already present don't need an introduction.
            introduced: initiallyVisible,
      
            lastAvatarSignature: initiallyVisible
              ? getAvatarSignature(avatar)
              : null,
          };
        }),
      ],
    };
  }