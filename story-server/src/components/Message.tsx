import AvatarPreview from "../avatar/AvatarPreview";
import type { AvatarDocument } from "../avatar/types";
import type { Character, StoryMessage } from "../story/types";
import { getCharacterAvatar } from "../story/storyEngine";

type MessageProps = {
  message: StoryMessage;
  author: Character;
  readerAvatar: AvatarDocument | null;
};

function Message({
  message,
  author,
  readerAvatar,
}: MessageProps) {
  const isReader = author.id === "you";

  const avatar = isReader
    ? readerAvatar
    : getCharacterAvatar(author, message.avatarId);

  return (
    <li className="message">
      {avatar ? (
        <div className="story-avatar-picture">
          <AvatarPreview
            document={avatar}
            size={40}
            label={`${author.name}'s profile picture`}
          />
        </div>
      ) : (
        <div
          className={`avatar ${
            isReader ? "reader-avatar" : `avatar-${author.id}`
          }`}
          aria-hidden="true"
        >
          {author.initials}
        </div>
      )}

      <div className="message-body">
        <div className="message-heading">
          <span className="author-name">{author.name}</span>

          <span className="message-time">
            {message.time}
            {isReader ? " · Local time" : " · Story time"}
          </span>
        </div>

        <p className="message-text">{message.text}</p>
      </div>
    </li>
  );
}

export default Message;