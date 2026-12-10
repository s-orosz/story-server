import { useEffect, useRef, useState } from "react";
import {
  advanceStory,
  applyStorySignal,
  applyReaderAvatar,
} from "./storyEngine";
import type { AvatarDocument } from "../avatar/types";
import { loadRuntime, saveRuntime } from "../persistence/saveRuntime";
import type {
  ReaderMessage,
  StoryDefinition,
  StoryRuntimeState,
} from "./types";

const TICK_INTERVAL_MS = 250;
const SAVE_INTERVAL_MS = 2000;

export function useStoryRuntime(
  story: StoryDefinition,
  enabled: boolean,
  readerAvatar: AvatarDocument | null,
) {
  const [runtime, setRuntime] = useState<StoryRuntimeState>(
    () => loadRuntime(story),
  );

  const [saveError, setSaveError] = useState("");

  // Refs let timers and reader actions use the latest state.
  const runtimeRef = useRef(runtime);
  const lastTickRef = useRef<number | null>(null);
  const lastSaveRef = useRef(0);

  function publish(next: StoryRuntimeState) {
    runtimeRef.current = next;
    setRuntime(next);
  }

  function persistCurrent() {
    const result = saveRuntime(story, runtimeRef.current);

    setSaveError(
      result.success === false
        ? `Progress could not be saved: ${result.error}`
        : "",
    );

    lastSaveRef.current = performance.now();
  }

  function advanceToNow() {
    if (
      !enabled ||
      document.visibilityState !== "visible"
    ) {
      return;
    }

    const now = performance.now();
    const previousTick = lastTickRef.current;

    lastTickRef.current = now;

    if (previousTick === null) return;

    const elapsedMs = Math.max(0, now - previousTick);

    if (runtimeRef.current.activeEvents.length === 0) return;

    publish(
      advanceStory(
        story,
        runtimeRef.current,
        elapsedMs,
        new Date(),
      ),
    );
  }

  function openChannel(channelId: string) {
    if (!enabled) return;

    // First account for elapsed time in existing events.
    advanceToNow();

    publish(
      applyStorySignal(
        story,
        runtimeRef.current,
        { type: "channelOpened", channelId },
        new Date(),
      ),
    );

    persistCurrent();
  }

  function sendReaderMessage(text: string): boolean {
    if (!enabled) return false;

    const trimmed = text.trim();

    if (!trimmed) return false;

    advanceToNow();

    const current = runtimeRef.current;
    const channelId = current.activeChannelId;

    if (!current.unlockedChannelIds.includes(channelId)) {
      return false;
    }

    const now = new Date();

    const message: ReaderMessage = {
      id: crypto.randomUUID(),
      channelId,
      authorId: "you",
      text: trimmed,
      time: now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      createdAt: now.toISOString(),
    };

    const withMessage: StoryRuntimeState = {
      ...current,
      readerMessages: [...current.readerMessages, message],
    };

    publish(
      applyStorySignal(
        story,
        withMessage,
        { type: "readerMessageSent", channelId },
        now,
      ),
    );

    persistCurrent();

    return true;
  }

  useEffect(() => {
    if (!enabled || !readerAvatar) return;
  
    const previous = runtimeRef.current;
  
    const next = applyReaderAvatar(
      story,
      previous,
      readerAvatar,
      new Date(),
    );
  
    // applyReaderAvatar skips identical artwork.
    const changed =
      JSON.stringify(next) !== JSON.stringify(previous);
  
    if (!changed) return;
  
    runtimeRef.current = next;
    setRuntime(next);
  
    const result = saveRuntime(story, next);
  
    setSaveError(
      result.success === false
        ? `Progress could not be saved: ${result.error}`
        : "",
    );
  }, [story, enabled, readerAvatar]);

  useEffect(() => {
    if (!enabled) {
      lastTickRef.current = null;
      return;
    }

    function publishFromEffect(next: StoryRuntimeState) {
      runtimeRef.current = next;
      setRuntime(next);
    }

    function saveFromEffect() {
      const result = saveRuntime(story, runtimeRef.current);

      setSaveError(
        result.success === false
          ? `Progress could not be saved: ${result.error}`
          : "",
      );

      lastSaveRef.current = performance.now();
    }

    function tick() {
      if (document.visibilityState !== "visible") return;

      const now = performance.now();
      const previousTick = lastTickRef.current;

      lastTickRef.current = now;

      if (
        previousTick !== null &&
        runtimeRef.current.activeEvents.length > 0
      ) {
        publishFromEffect(
          advanceStory(
            story,
            runtimeRef.current,
            Math.max(0, now - previousTick),
            new Date(),
          ),
        );
      }

      if (now - lastSaveRef.current >= SAVE_INTERVAL_MS) {
        saveFromEffect();
      }
    }

    function handleVisibilityChange() {
      // Reset the baseline so hidden time is never added.
      lastTickRef.current =
        document.visibilityState === "visible"
          ? performance.now()
          : null;

      saveFromEffect();
    }

    function handlePageHide() {
      lastTickRef.current = null;
      saveFromEffect();
    }

    const now = new Date();

    // Repeated signals are safe: events only start once.
    let next = applyStorySignal(
      story,
      runtimeRef.current,
      { type: "storyStarted" },
      now,
    );

    // The initial selected channel counts as an opened channel.
    next = applyStorySignal(
      story,
      next,
      {
        type: "channelOpened",
        channelId: next.activeChannelId,
      },
      now,
    );

    publishFromEffect(next);

    lastTickRef.current =
      document.visibilityState === "visible"
        ? performance.now()
        : null;

    saveFromEffect();

    const intervalId = window.setInterval(
      tick,
      TICK_INTERVAL_MS,
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange,
    );

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      window.clearInterval(intervalId);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );

      window.removeEventListener("pagehide", handlePageHide);

      lastTickRef.current = null;

      // Preserve the latest state when pausing or leaving.
      saveRuntime(story, runtimeRef.current);
    };
  }, [story, enabled]);

  return {
    runtime,
    saveError,
    openChannel,
    sendReaderMessage,
  };
}