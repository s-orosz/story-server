import { generateAvatarCSS } from "./generateCSS";
import { ensureAvatarLayers } from "./types";
import type { AvatarDocument } from "./types";

const MAX_IMPORT_BYTES = 1024 * 1024;

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseAvatarDocument(
  value: unknown,
): AvatarDocument {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.backgroundColor !== "string" ||
    !Array.isArray(value.shapes)
  ) {
    throw new Error("This file is not a supported avatar document.");
  }

  const validShapes = value.shapes.every((shape: unknown) => {
    if (!isRecord(shape)) return false;

    const validBasicFields =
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
      typeof shape.fill === "string";

    if (!validBasicFields) return false;

    if (
      shape.layerId !== undefined &&
      typeof shape.layerId !== "string"
    ) {
      return false;
    }

    if (
      shape.labelNumber !== undefined &&
      (
        typeof shape.labelNumber !== "number" ||
        !Number.isInteger(shape.labelNumber) ||
        shape.labelNumber < 1
      )
    ) {
      return false;
    }

    if (
      shape.opacity !== undefined &&
      typeof shape.opacity !== "number"
    ) {
      return false;
    }

    if (
      shape.blur !== undefined &&
      typeof shape.blur !== "number"
    ) {
      return false;
    }

    if (shape.points !== undefined) {
      if (
        shape.kind !== "triangle" ||
        !Array.isArray(shape.points) ||
        shape.points.length !== 3 ||
        !shape.points.every(
          (point: unknown) =>
            isRecord(point) &&
            typeof point.x === "number" &&
            typeof point.y === "number",
        )
      ) {
        return false;
      }
    }

    return true;
  });

  if (!validShapes) {
    throw new Error("The file contains invalid shape data.");
  }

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
      throw new Error("The file contains invalid layer data.");
    }

    const layerIds = value.layers.map(
      (layer) => (layer as { id: string }).id,
    );

    if (new Set(layerIds).size !== layerIds.length) {
      throw new Error("Layer IDs must be unique.");
    }
  }

  const avatar = value as AvatarDocument;

  const shapeIds = avatar.shapes.map((shape) => shape.id);

  if (new Set(shapeIds).size !== shapeIds.length) {
    throw new Error("Shape IDs must be unique.");
  }

  // Validates dimensions, colors, opacity, and triangle geometry.
  generateAvatarCSS(avatar);

  return ensureAvatarLayers(avatar);
}

export async function importAvatarFile(
  file: File,
): Promise<AvatarDocument> {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error("Choose an avatar JSON file smaller than 1 MiB.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("This file does not contain valid JSON.");
  }

  return parseAvatarDocument(parsed);
}

export function downloadAvatarDocument(
  document: AvatarDocument,
  filename: string,
): void {
  const validatedDocument = parseAvatarDocument(document);

  const safeName =
    filename
      .trim()
      .replace(/\.json$/i, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "avatar";

  const blob = new Blob(
    [JSON.stringify(validatedDocument, null, 2)],
    { type: "application/json" },
  );

  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");

  link.href = url;
  link.download = `${safeName}.json`;

  window.document.body.appendChild(link);
  link.click();
  link.remove();

  // Allow the browser to start the download before releasing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}