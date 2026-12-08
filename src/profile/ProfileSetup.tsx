import { useState } from "react";
import ProfilePicture from "./ProfilePicture";
import type {
  ProfilePicture as ProfilePictureData,
  ReaderProfile,
} from "./types";
import { MAX_DISPLAY_NAME_LENGTH } from "../persistence/saveProfile";
import type { SaveProfileResult } from "../persistence/saveProfile";

type ProfileSetupProps = {
  displayName: string;
  picture: ProfilePictureData | null;
  isFirstSetup: boolean;
  onNameChange: (name: string) => void;
  onEditAvatar: () => void;
  onSave: (profile: ReaderProfile) => SaveProfileResult;
  onCancel: () => void;
};

function ProfileSetup({
  displayName,
  picture,
  isFirstSetup,
  onNameChange,
  onEditAvatar,
  onSave,
  onCancel,
}: ProfileSetupProps) {
  const [error, setError] = useState("");

  const canSave =
    displayName.trim().length > 0 &&
    displayName.trim().length <= MAX_DISPLAY_NAME_LENGTH &&
    picture?.kind === "css";

  function submitProfile() {
    if (!picture || picture.kind !== "css" || !canSave) return;

    setError("");

    const result = onSave({
      version: 1,
      displayName: displayName.trim(),
      picture,
    });

    if (result.success === false) {
      setError(result.error);
    }
  }

  return (
    <main className="profile-setup-screen">
      <section
        className="profile-setup-card"
        aria-labelledby="profile-setup-title"
      >
        <header>
          <h1 id="profile-setup-title">
            {isFirstSetup ? "Set up your profile" : "Edit your profile"}
          </h1>

          <p>
            {isFirstSetup
              ? "Choose a name and create an avatar before entering The Quiet Room."
              : "Update the name and avatar used in your story."}
          </p>
        </header>

        <form
          className="profile-setup-form"
          onSubmit={(event) => {
            event.preventDefault();
            submitProfile();
          }}
        >
          <label className="profile-setup-field">
            Display name
            <input
              type="text"
              value={displayName}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              required
              autoComplete="nickname"
              onChange={(event) =>
                onNameChange(event.target.value)
              }
              aria-describedby="profile-name-help"
            />
          </label>

          <p id="profile-name-help" className="profile-setup-help">
            Use up to {MAX_DISPLAY_NAME_LENGTH} characters. This name
            appears beside your messages.
          </p>

          <fieldset className="profile-picture-options">
            <legend>Profile picture</legend>

            <div className="profile-picture-preview">
              {picture?.kind === "css" ? (
                <ProfilePicture
                  picture={picture}
                  size={128}
                  label="Preview of your profile picture"
                />
              ) : (
                <div className="profile-picture-placeholder">
                  Create your avatar
                </div>
              )}
            </div>

            <button type="button" onClick={onEditAvatar}>
              {picture?.kind === "css"
                ? "Edit your avatar"
                : "Create your avatar"}
            </button>

            <p className="profile-setup-help">
              Create your profile picture using the shape editor.
              Saving in the editor saves your avatar immediately.
            </p>
          </fieldset>

          <p className="profile-setup-error" role="alert">
            {error}
          </p>

          <div className="profile-setup-actions">
            <button type="submit" disabled={!canSave}>
              {isFirstSetup
                ? "Save profile and enter"
                : "Save profile"}
            </button>

            {!isFirstSetup && (
              <button type="button" onClick={onCancel}>
                Cancel
              </button>
            )}
          </div>

          {!isFirstSetup && (
            <p className="profile-setup-help">
              Cancel discards unsaved name changes. Avatars saved in
              the editor remain saved.
            </p>
          )}

          <p className="profile-setup-help">
            Your profile is saved in this browser. It is not uploaded
            to a server or synchronized across devices.
          </p>
        </form>
      </section>
    </main>
  );
}

export default ProfileSetup;