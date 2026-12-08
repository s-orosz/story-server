import type {
  Channel,
  Character,
  StoryMessage,
} from "./types";
import type { AvatarDocument } from "../avatar/types";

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