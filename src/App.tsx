import { useState } from "react";
import ServerSidebar from "./components/ServerSidebar";
import ChannelList from "./components/ChannelList";
import MessageFeed from "./components/MessageFeed";
import ProfilePanel from "./components/ProfilePanel";
import {
  channels,
  characters,
  messages,
} from "./story/storyData";
import {
  getActiveChannel,
  getChannelMessages,
} from "./story/storyEngine";
import AvatarEditor from "./avatar/AvatarEditor";
import { createEmptyAvatar } from "./avatar/types";
import type { AvatarDocument } from "./avatar/types";
import { generateAvatarCSS } from "./avatar/generateCSS";
import {
  loadProgress,
  saveProgress,
} from "./persistence/saveProgress";
import type { ReaderMessage, StoryProgress } from "./story/types";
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
import "./App.css";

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
  const [progress, setProgress] = useState<StoryProgress>(loadProgress);
  const [messageDraft, setMessageDraft] = useState("");
  const [progressSaveError, setProgressSaveError] = useState("");

  const activeChannel = getActiveChannel(
    channels,
    progress.activeChannelId,
  );
  
  const scriptedMessages = getChannelMessages(
    messages,
    activeChannel.id,
  );
  
  const readerMessages = progress.readerMessages.filter(
    (message) => message.channelId === activeChannel.id,
  );
  
  const visibleMessages = [
    ...scriptedMessages,
    ...readerMessages,
  ];

  const [profile, setProfile] =
  useState<ReaderProfile | null>(loadProfile);
  
  const displayCharacters = [
    ...characters,
    {
      id: "you",
      name: profile?.displayName ?? "You",
      initials: "Y",
      role: "Reader",
    },
  ];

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

  const savedAvatar =
  profile?.picture.kind === "css"
    ? profile.picture.document
    : null;

  function updateProgress(nextProgress: StoryProgress) {
    // Keep changes usable this session even if saving fails.
    setProgress(nextProgress);
  
    const result = saveProgress(nextProgress);
  
    if (result.success === false) {
      setProgressSaveError(
        `Changes could not be saved to this browser: ${result.error}`,
      );
    } else {
      setProgressSaveError("");
    }
  }
  
  function selectChannel(channelId: string) {
    updateProgress({
      ...progress,
      activeChannelId: channelId,
    });
  
    // This first version uses one draft rather than per-channel drafts.
    setMessageDraft("");
  }
  
  function submitReaderMessage() {
  
    const text = messageDraft.trim();
  
    if (!text) return;
  
    const now = new Date();
  
    const message: ReaderMessage = {
      id: crypto.randomUUID(),
      channelId: activeChannel.id,
      authorId: "you",
      time: now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      text,
      createdAt: now.toISOString(),
    };
  
    updateProgress({
      ...progress,
      activeChannelId: activeChannel.id,
      readerMessages: [...progress.readerMessages, message],
    });
  
    setMessageDraft("");
  }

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
          channels={channels}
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
              Messages are added to your local story only. Fictional
              characters do not respond automatically. Changing channels
              clears an unsent draft.
            </p>
          </form>

          <p className="progress-save-error" role="alert">
            {progressSaveError}
          </p>
        </footer>

      </main>

      <ProfilePanel characters={characters} />

    </div>
  );
}

export default App;