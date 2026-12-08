import AvatarPreview from "../avatar/AvatarPreview";
import type { Character } from "../story/types";
import { getCharacterAvatar } from "../story/storyEngine";

type ProfilePanelProps = {
  characters: Character[];
};

function ProfilePanel({ characters }: ProfilePanelProps) {
  return (
    <aside
      className="member-sidebar"
      aria-labelledby="members-title"
    >
      <h2 id="members-title" className="section-label">
        Characters — {characters.length}
      </h2>

      <ul className="member-list">
        {characters.map((character) => {
          const avatar = getCharacterAvatar(character);

          return (
            <li className="member" key={character.id}>
              {avatar ? (
                <div className="story-avatar-picture">
                  <AvatarPreview
                    document={avatar}
                    size={40}
                    label={`${character.name}'s profile picture`}
                  />
                </div>
              ) : (
                <div
                  className={`avatar avatar-${character.id}`}
                  aria-hidden="true"
                >
                  {character.initials}
                </div>
              )}

              <div>
                <p className="member-name">{character.name}</p>
                <p className="member-role">{character.role}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="fiction-note">
        A fictional server. All conversations are part of the story.
      </p>
    </aside>
  );
}

export default ProfilePanel;