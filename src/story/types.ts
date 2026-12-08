import type { AvatarDocument } from "../avatar/types";

export type Channel = {
  id: string;
  name: string;
  description: string;
};
  
export type Character = {
  id: string;
  name: string;
  initials: string;
  role: string;

  defaultAvatarId?: string;
  avatars?: Record<string, AvatarDocument>;
};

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