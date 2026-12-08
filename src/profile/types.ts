import type { AvatarDocument } from "../avatar/types";

export type ProfilePicture =
  | {
      kind: "css";
      document: AvatarDocument;
    }
  | {
      kind: "upload";
      dataUrl: string;
    };

export type ReaderProfile = {
  version: 1;
  displayName: string;
  picture: ProfilePicture;
};