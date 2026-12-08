import AvatarPreview from "../avatar/AvatarPreview";
import type { ProfilePicture as ProfilePictureData } from "./types";

type ProfilePictureProps = {
  picture: ProfilePictureData;
  size?: number;
  label?: string;
};

function ProfilePicture({
  picture,
  size = 40,
  label = "Your profile picture",
}: ProfilePictureProps) {
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error("Profile picture size must be greater than zero.");
  }

  return (
    <div
      className="profile-picture"
      style={{
        width: size,
        height: size,
      }}
    >
      {picture.kind === "css" ? (
        <AvatarPreview
          document={picture.document}
          size={size}
          label={label}
        />
      ) : (
        <img
          src={picture.dataUrl}
          alt={label}
          width={size}
          height={size}
          draggable={false}
        />
      )}
    </div>
  );
}

export default ProfilePicture;