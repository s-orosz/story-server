import type { AvatarDocument } from "./types";

export type AvatarMetrics = {
  shapeCount: number;
  uniqueShapeColorCount: number;
  usesDefaultShapeColor: boolean;
  usesDefaultBackgroundColor: boolean;
};

const DEFAULT_SHAPE_COLOR = "#6473c9";
const DEFAULT_BACKGROUND_COLOR = "#e6e9f2";

function normalizeColor(color: string): string {
    const normalized = color.trim().toLowerCase();
  
    // Treat #abc and #aabbcc as the same color.
    if (/^#[0-9a-f]{3}$/.test(normalized)) {
      const r = normalized[1];
      const g = normalized[2];
      const b = normalized[3];
  
      return `#${r}${r}${g}${g}${b}${b}`;
    }
  
    return normalized;
  }

export function getAvatarMetrics(
  avatar: AvatarDocument,
): AvatarMetrics {
  const shapeColors = avatar.shapes.map((shape) =>
    normalizeColor(shape.fill),
  );

  return {
    shapeCount: avatar.shapes.length,

    uniqueShapeColorCount: new Set(shapeColors).size,

    // True when at least one shape retains the default color.
    usesDefaultShapeColor: shapeColors.some(
      (color) => color === normalizeColor(DEFAULT_SHAPE_COLOR),
    ),

    usesDefaultBackgroundColor:
      normalizeColor(avatar.backgroundColor) ===
      normalizeColor(DEFAULT_BACKGROUND_COLOR),
  };
}