import AvatarPreview from "../avatar/AvatarPreview";
import type {
  AvatarAnnouncement,
  Character,
} from "../story/types";

type AvatarAnnouncementCardProps = {
  announcement: AvatarAnnouncement;
  participant: Character;
};

function AvatarAnnouncementCard({
  announcement,
  participant,
}: AvatarAnnouncementCardProps) {
  const timestamp = new Date(announcement.deliveredAt);

  const displayTime = timestamp.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <li className="avatar-announcement-card">
      <div className="avatar-announcement-heading">
        <p>
          <strong>{participant.name}</strong>{" "}
          {announcement.kind === "introduction"
            ? "joined with this avatar."
            : "updated their avatar."}
        </p>

        <time dateTime={announcement.deliveredAt}>
          {displayTime} · Local time
        </time>
      </div>

      {announcement.avatar ? (
        <div className="avatar-announcement-picture">
          <AvatarPreview
            document={announcement.avatar}
            size={96}
            label={`${participant.name}'s ${
              announcement.kind === "introduction"
                ? "introductory"
                : "updated"
            } avatar`}
          />
        </div>
      ) : (
        <div
          className="avatar avatar-announcement-initials"
          aria-label={`${participant.name} has no avatar artwork yet`}
        >
          {participant.initials}
        </div>
      )}
    </li>
  );
}

export default AvatarAnnouncementCard;