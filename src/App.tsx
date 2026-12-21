import { useState } from "react";
import ServerSidebar from "./components/ServerSidebar";
import ChannelList from "./components/ChannelList";
import MessageFeed from "./components/MessageFeed";
import ProfilePanel from "./components/ProfilePanel";
import { storyData } from "./story/storyData";
import { useStoryRuntime } from "./story/useStoryRuntime";
import type { StoryMessage } from "./story/types";
import {
  getActiveChannel,
} from "./story/storyEngine";
import AvatarEditor from "./avatar/AvatarEditor";
import { createEmptyAvatar } from "./avatar/types";
import type { AvatarDocument } from "./avatar/types";
import { generateAvatarCSS } from "./avatar/generateCSS";
import ProfileSetup from "./profile/ProfileSetup";
import type {
  ReaderProfile,
  ProfilePicture as ProfilePictureData,
} from "./profile/types";
import {
  loadProfile,
  saveProfile,
} from "./persistence/saveProfile";
import type { SaveProfileResult } from "./persistence/saveProfile";
import StoryAuthoringPanel from "./authoring/StoryAuthoringPanel";
import {
  THEME_OPTIONS,
  useTheme,
} from "./themes/useTheme";
import type { ThemeId } from "./themes/useTheme";
import "./AppV2.css";
import "./themes/minimal-editorial.css";
import "./themes/personal-desktop.css";
import "./themes/dark-gallery.css";

const AVATAR_STORAGE_KEY = "story-server:avatar:v1";

function loadSavedAvatar(): AvatarDocument | null {
  try {
    const stored = localStorage.getItem(AVATAR_STORAGE_KEY);

    if (!stored) return null;

    const parsed: unknown = JSON.parse(stored);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("version" in parsed) ||
      parsed.version !== 1 ||
      !("backgroundColor" in parsed) ||
      typeof parsed.backgroundColor !== "string" ||
      !("shapes" in parsed) ||
      !Array.isArray(parsed.shapes)
    ) {
      return null;
    }

    const validShapes = parsed.shapes.every(
      (shape: unknown) =>
        typeof shape === "object" &&
        shape !== null &&
        "id" in shape &&
        typeof shape.id === "string" &&
        "kind" in shape &&
        (shape.kind === "rectangle" || shape.kind === "ellipse") &&
        "x" in shape &&
        typeof shape.x === "number" &&
        "y" in shape &&
        typeof shape.y === "number" &&
        "width" in shape &&
        typeof shape.width === "number" &&
        "height" in shape &&
        typeof shape.height === "number" &&
        "rotation" in shape &&
        typeof shape.rotation === "number" &&
        "fill" in shape &&
        typeof shape.fill === "string",
    );

    if (!validShapes) return null;

    const avatar = parsed as AvatarDocument;

    // Shape IDs must be unique.
    const ids = new Set(avatar.shapes.map((shape) => shape.id));

    if (ids.size !== avatar.shapes.length) return null;

    // Check colors, finite numbers, and positive dimensions.
    generateAvatarCSS(avatar);

    return avatar;
  } catch {
    // Missing storage access or invalid saved data should not
    // prevent the story from opening.
    return null;
  }
}

function App() {
  const { theme, chooseTheme, themeSaveError } = useTheme();
  const [messageDraft, setMessageDraft] = useState("");

  const [profile, setProfile] =
  useState<ReaderProfile | null>(loadProfile);
  
  const [isProfileEditorOpen, setIsProfileEditorOpen] = useState(false);
  const [isAvatarEditorOpen, setIsAvatarEditorOpen] = useState(false);

  const [profileNameDraft, setProfileNameDraft] = useState(
    () => profile?.displayName ?? "",
  );

  const [profilePictureDraft, setProfilePictureDraft] =
    useState<ProfilePictureData | null>(() => {
      if (profile?.picture.kind === "css") {
        return profile.picture;
      }

      const previousAvatar = loadSavedAvatar();

      return previousAvatar
        ? {
            kind: "css",
            document: previousAvatar,
          }
        : null;
    });

  const [avatarDocument, setAvatarDocument] =
    useState<AvatarDocument>(() =>
      profilePictureDraft?.kind === "css"
        ? profilePictureDraft.document
        : createEmptyAvatar(),
    );

  const [isStoryAuthoringOpen, setIsStoryAuthoringOpen] =
    useState(false);
  
  const isReaderStoryActive =
    profile !== null &&
    profile.picture.kind === "css" &&
    !isProfileEditorOpen &&
    !isAvatarEditorOpen &&
    !isStoryAuthoringOpen;
  
  const savedAvatar =
    profile?.picture.kind === "css"
      ? profile.picture.document
      : null;
  
  const {
    runtime,
    saveError,
    openChannel,
    sendReaderMessage,
  } = useStoryRuntime(
    storyData,
    isReaderStoryActive,
    savedAvatar,
  );

  const messageTimestamps: Record<string, string> = {};

  for (const message of runtime.deliveredMessages) {
    messageTimestamps[message.id] = message.deliveredAt;
  }

  for (const message of runtime.readerMessages) {
    messageTimestamps[message.id] = message.createdAt;
  }

  const availableChannels = storyData.channels.filter((channel) =>
  runtime.unlockedChannelIds.includes(channel.id),
);

const activeChannel = getActiveChannel(
  availableChannels,
  runtime.activeChannelId,
);

// Characters shown in the member panel use their current
// runtime visibility and current avatar.
const visibleCharacters = storyData.characters
  .filter((character) =>
    runtime.characterStates.some(
      (state) =>
        state.characterId === character.id &&
        state.visible,
    ),
  )
  .map((character) => {
    const state = runtime.characterStates.find(
      (item) => item.characterId === character.id,
    );

    return {
      ...character,
      defaultAvatarId: state?.avatarId,
    };
  });

// All characters remain available for identifying message authors,
// even if they are currently hidden from the member panel.
const displayCharacters = [
  ...storyData.characters,
  {
    id: "you",
    name: profile?.displayName ?? "You",
    initials: "Y",
    role: "Reader",
  },
];

const feedEntries = [
  ...runtime.deliveredMessages
    .filter((message) => message.channelId === activeChannel.id)
    .map((message) => ({
      timestamp: message.deliveredAt,
      message: {
        id: message.id,
        channelId: message.channelId,
        authorId: message.authorId,
        text: message.text,

        // Empty string explicitly means initials at delivery.
        avatarId: message.avatarId ?? "",

        time: new Date(message.deliveredAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      } satisfies StoryMessage,
    })),

  ...runtime.readerMessages
    .filter((message) => message.channelId === activeChannel.id)
    .map((message) => ({
      timestamp: message.createdAt,
      message: {
        id: message.id,
        channelId: message.channelId,
        authorId: message.authorId,
        text: message.text,
        time: new Date(message.createdAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      } satisfies StoryMessage,
    })),
];

const visibleMessages: StoryMessage[] = feedEntries
  .sort(
    (a, b) =>
      Date.parse(a.timestamp) - Date.parse(b.timestamp),
  )
  .map((entry) => entry.message);
  

  function openProfileEditor() {
    if (!profile) return;
  
    // Start editing from the last saved profile.
    setProfileNameDraft(profile.displayName);
    setProfilePictureDraft(profile.picture);
    setIsProfileEditorOpen(true);
  }
  
  function openAvatarEditor() {
    setAvatarDocument(
      profilePictureDraft?.kind === "css"
        ? profilePictureDraft.document
        : createEmptyAvatar(),
    );
  
    setIsAvatarEditorOpen(true);
  }
  
  function saveEditedAvatar(): string {
    try {
      generateAvatarCSS(avatarDocument);
  
      // Save artwork independently of the name/profile form.
      localStorage.setItem(
        AVATAR_STORAGE_KEY,
        JSON.stringify(avatarDocument),
      );
  
      const picture: ProfilePictureData = {
        kind: "css",
        document: avatarDocument,
      };
  
      setProfilePictureDraft(picture);
  
      // For an existing reader, update the saved picture immediately.
      // Use the saved name, not an unsaved name draft.
      if (profile) {
        const updatedProfile: ReaderProfile = {
          ...profile,
          picture,
        };
  
        const result = saveProfile(updatedProfile);
  
        if (result.success === false) {
          return `Artwork saved, but your profile picture could not be updated: ${result.error}`;
        }
  
        setProfile(updatedProfile);
      }
  
      return profile
        ? "Avatar saved. Your profile picture has been updated."
        : "Avatar saved. Return to your profile and save your name to enter.";
    } catch (error) {
      return error instanceof Error
        ? `Could not save avatar: ${error.message}`
        : "Could not save avatar.";
    }
  }
  
  function commitProfile(
    nextProfile: ReaderProfile,
  ): SaveProfileResult {
    const normalizedProfile: ReaderProfile = {
      ...nextProfile,
      displayName: nextProfile.displayName.trim(),
    };
  
    const result = saveProfile(normalizedProfile);
  
    if (result.success === true) {
      setProfile(normalizedProfile);
      setProfileNameDraft(normalizedProfile.displayName);
      setProfilePictureDraft(normalizedProfile.picture);
      setIsProfileEditorOpen(false);
    }
  
    return result;
  }
  
  function cancelProfileEditing() {
    if (!profile) return;
  
    setProfileNameDraft(profile.displayName);
    setProfilePictureDraft(profile.picture);
    setIsProfileEditorOpen(false);
  }

  function selectChannel(channelId: string) {
    openChannel(channelId);
    setMessageDraft("");
  }
  
  function submitReaderMessage() {
    const sent = sendReaderMessage(messageDraft);
  
    if (sent) {
      setMessageDraft("");
    }
  }

  if (import.meta.env.DEV && isStoryAuthoringOpen) {
    return (
      <StoryAuthoringPanel
        onClose={() => setIsStoryAuthoringOpen(false)}
      />
    );
  }
  

  if (isAvatarEditorOpen) {
    return (
      <div className="avatar-editor-screen">
        <button
          type="button"
          className="avatar-editor-toggle"
          onClick={() => setIsAvatarEditorOpen(false)}
        >
          Back to profile
        </button>
  
        <AvatarEditor
          document={avatarDocument}
          onChange={setAvatarDocument}
          onSave={saveEditedAvatar}
        />
      </div>
    );
  }
  
  if (!profile || isProfileEditorOpen) {
    return (
      <ProfileSetup
        displayName={profileNameDraft}
        picture={profilePictureDraft}
        isFirstSetup={profile === null}
        onNameChange={setProfileNameDraft}
        onEditAvatar={openAvatarEditor}
        onSave={commitProfile}
        onCancel={cancelProfileEditing}
      />
    );
  }

  return (
    <div className="server-app">
      <nav className="server-rail" aria-label="Servers">
        <button
          className="server-icon"
          type="button"
          aria-label="The Quiet Room server"
          aria-current="true"
        >
          QR
        </button>

        <span className="rail-divider" aria-hidden="true" />
        <span className="rail-caption">A story</span>
      </nav>

      <ServerSidebar
        name="The Quiet Room"
        description="A place for unfinished conversations."
        profile={profile}
        onEditProfile={openProfileEditor}
      >
        <ChannelList
          channels={availableChannels}
          activeChannelId={activeChannel.id}
          onSelectChannel={selectChannel}
        />
      </ServerSidebar>

      <main className="conversation">
        <header className="conversation-header">
          <h2 id="channel-title">
            <span aria-hidden="true"># </span>
            {activeChannel.name}
          </h2>
          <p>{activeChannel.description}</p>
        </header>

        <MessageFeed
          key={activeChannel.id}
          channel={activeChannel}
          messages={visibleMessages}
          characters={displayCharacters}
          readerAvatar={savedAvatar}
          announcements={runtime.avatarAnnouncements}
          messageTimestamps={messageTimestamps}
        />

        <footer className="conversation-footer">
          <form
            className="message-composer"
            onSubmit={(event) => {
              event.preventDefault();
              submitReaderMessage();
            }}
          >
            <label htmlFor="reader-message">
              Message #{activeChannel.name}
            </label>

            <textarea
              id="reader-message"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              placeholder="Write a message as You..."
              rows={2}
              maxLength={2000}
              aria-describedby="reader-message-help"
            />

            <div className="message-composer-actions">
              <button
                type="submit"
                disabled={!messageDraft.trim()}
              >
                Send message
              </button>
            </div>

            <p id="reader-message-help" className="composer-help">
              Messages belong to your local story. Some conversations may
              respond through scripted events; replies are not interpreted
              as free-form dialogue. Changing channels clears an unsent draft.
            </p>
          </form>

          <div className="theme-picker">
            <label htmlFor="story-theme">Appearance</label>

            <select
              id="story-theme"
              value={theme}
              onChange={(event) =>
                chooseTheme(event.target.value as ThemeId)
              }
            >
              {THEME_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <p className="theme-picker-status" role="status">
              {themeSaveError}
            </p>
          </div>

          {import.meta.env.DEV && (
            <button
              type="button"
              className="avatar-editor-toggle"
              onClick={() => setIsStoryAuthoringOpen(true)}
            >
              Open authorship panel
            </button>
          )}

          <p className="progress-save-error" role="alert">
            {saveError}
          </p>
        </footer>

      </main>

      <ProfilePanel characters={visibleCharacters} />

    </div>
  );
}

export default App;