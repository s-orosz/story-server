import { generateAvatarCSS } from "../avatar/generateCSS";
import type { AvatarDocument } from "../avatar/types";
import type { ReaderProfile } from "../profile/types";

const PROFILE_STORAGE_KEY = "story-server:reader-profile:v1";

export const MAX_DISPLAY_NAME_LENGTH = 32;

// Applies to the original uploaded file.
export const MAX_UPLOAD_BYTES = 100 * 1024;

// A separate limit for the encoded, resized image in storage.
export const MAX_STORED_IMAGE_CHARACTERS = 200_000;

export type SaveProfileResult =
  | { success: true }
  | { success: false; error: string };

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAvatarDocument(
  value: unknown,
): value is AvatarDocument {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.backgroundColor !== "string" ||
    !Array.isArray(value.shapes)
  ) {
    return false;
  }

  const validShapes = value.shapes.every((shape: unknown) => {
    return (
      isRecord(shape) &&
      typeof shape.id === "string" &&
      shape.id.length > 0 &&
      (
        shape.kind === "rectangle" ||
        shape.kind === "ellipse" ||
        shape.kind === "triangle"
      ) &&
      typeof shape.x === "number" &&
      typeof shape.y === "number" &&
      typeof shape.width === "number" &&
      typeof shape.height === "number" &&
      typeof shape.rotation === "number" &&
      typeof shape.fill === "string"
    );
  });

  if (!validShapes) return false;

  const validPointData = value.shapes.every((shape: unknown) => {
    if (!isRecord(shape)) return false;
  
    // Older triangles have no points and use default geometry.
    if (shape.points === undefined) return true;
  
    // Custom points are only supported on triangles.
    if (shape.kind !== "triangle") return false;
  
    return (
      Array.isArray(shape.points) &&
      shape.points.length === 3 &&
      shape.points.every(
        (point: unknown) =>
          isRecord(point) &&
          typeof point.x === "number" &&
          typeof point.y === "number",
      )
    );
  });
  
  if (!validPointData) return false;

  if (value.layers !== undefined) {
    if (
      !Array.isArray(value.layers) ||
      value.layers.length === 0 ||
      !value.layers.every(
        (layer: unknown) =>
          isRecord(layer) &&
          typeof layer.id === "string" &&
          layer.id.length > 0 &&
          typeof layer.name === "string" &&
          layer.name.trim().length > 0 &&
          layer.name.length <= 40,
      )
    ) {
      return false;
    }
  
    const ids = value.layers.map(
      (layer) => (layer as { id: string }).id,
    );
  
    if (new Set(ids).size !== ids.length) {
      return false;
    }
  }
  
  if (
    !value.shapes.every(
      (shape: unknown) =>
        isRecord(shape) &&
        (
          shape.layerId === undefined ||
          typeof shape.layerId === "string"
        ),
    )
  ) {
    return false;
  }

  const avatar = value as AvatarDocument;

  const ids = new Set(avatar.shapes.map((shape) => shape.id));

  if (ids.size !== avatar.shapes.length) return false;

  try {
    // Checks colors, finite numbers, and positive dimensions.
    generateAvatarCSS(avatar);
    return true;
  } catch {
    return false;
  }
}

function isReaderProfile(value: unknown): value is ReaderProfile {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.displayName !== "string" ||
    !isRecord(value.picture)
  ) {
    return false;
  }

  const name = value.displayName.trim();

  if (
    name.length === 0 ||
    name.length > MAX_DISPLAY_NAME_LENGTH
  ) {
    return false;
  }

  if (value.picture.kind === "css") {
    return isAvatarDocument(value.picture.document);
  }

  if (value.picture.kind === "upload") {
    const dataUrl = value.picture.dataUrl;

    return (
      typeof dataUrl === "string" &&
      dataUrl.length <= MAX_STORED_IMAGE_CHARACTERS &&
      /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
        dataUrl,
      )
    );
  }

  return false;
}

export function loadProfile(): ReaderProfile | null {
  try {
    const stored = localStorage.getItem(PROFILE_STORAGE_KEY);

    if (!stored) return null;

    const parsed: unknown = JSON.parse(stored);

    return isReaderProfile(parsed) ? parsed : null;
  } catch (error) {
    console.warn("Could not load reader profile:", error);
    return null;
  }
}

export function saveProfile(
  profile: ReaderProfile,
): SaveProfileResult {
  const normalizedProfile: ReaderProfile = {
    ...profile,
    displayName: profile.displayName.trim(),
  };

  if (!isReaderProfile(normalizedProfile)) {
    return {
      success: false,
      error: "Enter a valid name and choose a valid profile picture.",
    };
  }

  try {
    localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify(normalizedProfile),
    );

    return { success: true };
  } catch (error) {
    console.error("Could not save reader profile:", error);

    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Browser storage is unavailable.",
    };
  }
}