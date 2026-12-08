import type {
  ReaderMessage,
  StoryProgress,
} from "../story/types";

const STORY_ID = "quiet-room";
const STORAGE_KEY = `story-server:${STORY_ID}:progress:v1`;

export type SaveProgressResult =
  | { success: true }
  | { success: false; error: string };

export function createInitialProgress(): StoryProgress {
  return {
    version: 1,
    storyId: STORY_ID,
    activeChannelId: "welcome",
    flags: [],
    readerMessages: [],
  };
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isReaderMessage(value: unknown): value is ReaderMessage {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.channelId === "string" &&
    value.authorId === "you" &&
    typeof value.time === "string" &&
    typeof value.text === "string" &&
    value.text.trim().length > 0 &&
    typeof value.createdAt === "string" &&
    Number.isFinite(Date.parse(value.createdAt))
  );
}

function isStoryProgress(value: unknown): value is StoryProgress {
  if (!isRecord(value)) return false;

  if (
    value.version !== 1 ||
    value.storyId !== STORY_ID ||
    typeof value.activeChannelId !== "string" ||
    !Array.isArray(value.flags) ||
    !value.flags.every((flag) => typeof flag === "string") ||
    !Array.isArray(value.readerMessages) ||
    !value.readerMessages.every(isReaderMessage)
  ) {
    return false;
  }

  const messageIds = new Set(
    value.readerMessages.map((message) => message.id),
  );

  return messageIds.size === value.readerMessages.length;
}

export function loadProgress(): StoryProgress {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) {
      return createInitialProgress();
    }

    const parsed: unknown = JSON.parse(stored);

    if (!isStoryProgress(parsed)) {
      console.warn("Saved story progress is invalid or unsupported.");
      return createInitialProgress();
    }

    return parsed;
  } catch (error) {
    console.warn("Could not load story progress:", error);
    return createInitialProgress();
  }
}

export function saveProgress(
  progress: StoryProgress,
): SaveProgressResult {
  try {
    if (!isStoryProgress(progress)) {
      return {
        success: false,
        error: "The story progress contains invalid data.",
      };
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));

    return { success: true };
  } catch (error) {
    console.error("Could not save story progress:", error);

    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Browser storage is unavailable.",
    };
  }
}