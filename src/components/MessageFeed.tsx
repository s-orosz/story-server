import Message from "./Message";
import AvatarAnnouncementCard from "./AvatarAnnouncementCard";
import type { AvatarDocument } from "../avatar/types";
import type {
  AvatarAnnouncement,
  Channel,
  Character,
  StoryMessage,
} from "../story/types";

type MessageFeedProps = {
  channel: Channel;
  messages: StoryMessage[];
  characters: Character[];
  readerAvatar: AvatarDocument | null;

  announcements: AvatarAnnouncement[];

  // Maps each message ID to its actual delivery/send timestamp.
  messageTimestamps: Record<string, string>;
};

type FeedEntry =
  | {
      kind: "message";
      timestamp: string;
      message: StoryMessage;
    }
  | {
      kind: "announcement";
      timestamp: string;
      announcement: AvatarAnnouncement;
    };

function MessageFeed({
  channel,
  messages,
  characters,
  readerAvatar,
  announcements,
  messageTimestamps,
}: MessageFeedProps) {
  const entries: FeedEntry[] = [
    ...messages.map(
      (message): FeedEntry => ({
        kind: "message",
        timestamp: messageTimestamps[message.id],
        message,
      }),
    ),

    ...announcements
      .filter(
        (announcement) => announcement.channelId === channel.id,
      )
      .map(
        (announcement): FeedEntry => ({
          kind: "announcement",
          timestamp: announcement.deliveredAt,
          announcement,
        }),
      ),
  ];

  entries.sort((a, b) => {
    const timeDifference =
      Date.parse(a.timestamp) - Date.parse(b.timestamp);

    if (timeDifference !== 0) return timeDifference;

    // Show avatar announcements before messages at the same time.
    if (a.kind === b.kind) return 0;

    return a.kind === "announcement" ? -1 : 1;
  });

  return (
    <section
      className="message-feed"
      aria-labelledby="channel-title"
      tabIndex={0}
    >
      <div className="channel-introduction">
        <div className="intro-symbol" aria-hidden="true">
          #
        </div>

        <h3>Welcome to #{channel.name}</h3>
        <p>This is the beginning of this conversation.</p>
      </div>

      <div className="story-divider">
        <span>Conversation</span>
      </div>

      <ol className="message-list">
        {entries.map((entry) => {
          if (entry.kind === "announcement") {
            const participant = characters.find(
              (character) =>
                character.id === entry.announcement.participantId,
            );

            if (!participant) return null;

            return (
              <AvatarAnnouncementCard
                key={entry.announcement.id}
                announcement={entry.announcement}
                participant={participant}
              />
            );
          }

          const author = characters.find(
            (character) => character.id === entry.message.authorId,
          );

          if (!author) return null;

          return (
            <Message
              key={entry.message.id}
              message={entry.message}
              author={author}
              readerAvatar={readerAvatar}
            />
          );
        })}
      </ol>
    </section>
  );
}

export default MessageFeed;