import type { ReactNode } from "react";
import ProfilePicture from "../profile/ProfilePicture";
import type { ReaderProfile } from "../profile/types";

type ServerSidebarProps = {
  name: string;
  description: string;
  children: ReactNode;
  profile: ReaderProfile;
  onEditProfile: () => void;
};

function ServerSidebar({
  name,
  description,
  children,
  profile,
  onEditProfile,
}: ServerSidebarProps) {
  return (
    <aside className="channel-sidebar" aria-label="Server navigation">
      <header className="server-heading">
        <h1>{name}</h1>
        <p>{description}</p>
      </header>

      {children}

      <button
        type="button"
        className="reader-profile reader-profile-button"
        onClick={onEditProfile}
        aria-label={`Edit profile for ${profile.displayName}`}
      >
        <ProfilePicture
          picture={profile.picture}
          size={40}
          label={`${profile.displayName}'s profile picture`}
        />

        <span className="reader-profile-details">
          <span className="reader-name">{profile.displayName}</span>
          <span className="reader-status">Edit your profile</span>
        </span>
      </button>
    </aside>
  );
}

export default ServerSidebar;