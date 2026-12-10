import type { CSSProperties } from "react";
import { AVATAR_SIZE, getTrianglePoints } from "./types";
import type { AvatarDocument, AvatarShape } from "./types";



function validateColor(color: string): void {
  // Initially support #RGB and #RRGGBB colors only.
  const hexColorPattern = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  if (!hexColorPattern.test(color)) {
    throw new Error(
      `Invalid color "${color}". Use a hexadecimal color such as #6473c9.`,
    );
  }
}

function validateShape(shape: AvatarShape): void {
  const numericValues = [
    shape.x,
    shape.y,
    shape.width,
    shape.height,
    shape.rotation,
  ];

  if (!numericValues.every((value) => Number.isFinite(value))) {
    throw new Error("Shape position, size, and rotation must be finite numbers.");
  }

  if (shape.width <= 0 || shape.height <= 0) {
    throw new Error("Shape width and height must be greater than zero.");
  }

  if (
    shape.kind !== "rectangle" &&
    shape.kind !== "ellipse" &&
    shape.kind !== "triangle"
  ) {
    throw new Error("Unsupported shape type.");
  }

  if (shape.kind === "triangle") {
    const points = getTrianglePoints(shape);
  
    if (
      !Array.isArray(points) ||
      points.length !== 3 ||
      !points.every(
        (point) =>
          typeof point === "object" &&
          point !== null &&
          Number.isFinite(point.x) &&
          Number.isFinite(point.y) &&
          point.x >= 0 &&
          point.x <= 100 &&
          point.y >= 0 &&
          point.y <= 100,
      )
    ) {
      throw new Error(
        "A triangle must have three valid points within its bounding box.",
      );
    }
  
    const [a, b, c] = points;
  
    const twiceArea =
      (b.x - a.x) * (c.y - a.y) -
      (b.y - a.y) * (c.x - a.x);
  
    if (Math.abs(twiceArea) < 0.000001) {
      throw new Error(
        "The triangle's points must not lie on a single line.",
      );
    }
  }

  if (
    shape.opacity !== undefined &&
    (
      !Number.isFinite(shape.opacity) ||
      shape.opacity < 0 ||
      shape.opacity > 1
    )
  ) {
    throw new Error("Shape opacity must be between 0 and 1.");
  }

  if (
    shape.blur !== undefined &&
    (
      !Number.isFinite(shape.blur) ||
      shape.blur < 0 ||
      shape.blur > 32
    )
  ) {
    throw new Error("Shape blur must be between 0 and 32 pixels.");
  }

  validateColor(shape.fill);
}

function getShapeDeclarations(shape: AvatarShape) {
  validateShape(shape);

  const clipPath =
    shape.kind === "triangle"
      ? `polygon(${getTrianglePoints(shape)
          .map((point) => `${point.x}% ${point.y}%`)
          .join(", ")})`
      : "none";

  return {
    position: "absolute" as const,
    left: `${shape.x}px`,
    top: `${shape.y}px`,
    width: `${shape.width}px`,
    height: `${shape.height}px`,
    backgroundColor: shape.fill,
    opacity: shape.opacity ?? 1,
    filter:
      (shape.blur ?? 0) > 0
        ? `blur(${shape.blur}px)`
        : "none",
    borderRadius: shape.kind === "ellipse" ? "50%" : "0",
    clipPath,
    transform: `rotate(${shape.rotation}deg)`,
    transformOrigin: "center",
  };
}

export function getShapeStyle(shape: AvatarShape): CSSProperties {
  return getShapeDeclarations(shape);
}

export function generateAvatarCSS(document: AvatarDocument): string {
  validateColor(document.backgroundColor);

  const artboardCss = `.avatar-artboard {
  position: relative;
  width: ${AVATAR_SIZE}px;
  height: ${AVATAR_SIZE}px;
  overflow: hidden;
  background-color: ${document.backgroundColor};
}

.avatar-artboard,
.avatar-artboard * {
  box-sizing: border-box;
}`;

  const shapeCss = document.shapes.map((shape, index) => {
    const styles = getShapeDeclarations(shape);

    return `.avatar-artboard > .avatar-shape-${index + 1} {
  position: ${styles.position};
  left: ${styles.left};
  top: ${styles.top};
  width: ${styles.width};
  height: ${styles.height};
  background-color: ${styles.backgroundColor};
  opacity: ${styles.opacity};
  filter: ${styles.filter};
  border-radius: ${styles.borderRadius};
  clip-path: ${styles.clipPath};
  transform: ${styles.transform};
  transform-origin: ${styles.transformOrigin};
}`;
  });

  return [artboardCss, ...shapeCss].join("\n\n");
}

export function generateCompactAvatarCSS(
  document: AvatarDocument,
): string {
  // Reuse the existing validation.
  generateAvatarCSS(document);

  const selectorFor = (index: number) =>
    `.avatar-artboard > .avatar-shape-${index + 1}`;

  const rules: string[] = [
    `.avatar-artboard {
  position: relative;
  width: ${AVATAR_SIZE}px;
  height: ${AVATAR_SIZE}px;
  overflow: hidden;
  background: ${document.backgroundColor};
}`,
    `.avatar-artboard,
.avatar-artboard * {
  box-sizing: border-box;
}`,
  ];

  if (document.shapes.length === 0) {
    return rules.join("\n\n");
  }

  // All shapes share absolute positioning.
  rules.push(`.avatar-artboard > div {
  position: absolute;
}`);

  // Group shapes by color without changing their stacking order.
  const colorGroups = new Map<string, string[]>();

  document.shapes.forEach((shape, index) => {
    const color = shape.fill.toLowerCase();
    const selectors = colorGroups.get(color) ?? [];

    selectors.push(selectorFor(index));
    colorGroups.set(color, selectors);
  });

  colorGroups.forEach((selectors, color) => {
    rules.push(`${selectors.join(",\n")} {
  background: ${color};
}`);
  });

  // All ellipses share the same border radius.
  const ellipseSelectors = document.shapes
    .map((shape, index) =>
      shape.kind === "ellipse" ? selectorFor(index) : null,
    )
    .filter((selector): selector is string => selector !== null);

  if (ellipseSelectors.length > 0) {
    rules.push(`${ellipseSelectors.join(",\n")} {
  border-radius: 50%;
}`);
  }

  // Group non-default opacity values.
  const opacityGroups = new Map<number, string[]>();

  document.shapes.forEach((shape, index) => {
    const opacity = shape.opacity ?? 1;

    if (opacity === 1) return;

    const selectors = opacityGroups.get(opacity) ?? [];

    selectors.push(selectorFor(index));
    opacityGroups.set(opacity, selectors);
  });

  opacityGroups.forEach((selectors, opacity) => {
    rules.push(`${selectors.join(",\n")} {
  opacity: ${opacity};
}`);
  });

  // Keep each shape's unique geometry in its own rule.
  document.shapes.forEach((shape, index) => {
    const styles = getShapeDeclarations(shape);

    const declarations = [
      `left: ${styles.left};`,
      `top: ${styles.top};`,
      `width: ${styles.width};`,
      `height: ${styles.height};`,
    ];

    if (shape.kind === "triangle") {
      declarations.push(`clip-path: ${styles.clipPath};`);
    }

    // Full turns look the same as no rotation.
    const rotation = ((shape.rotation % 360) + 360) % 360;

    if (rotation !== 0) {
      declarations.push(`transform: rotate(${rotation}deg);`);
    }

    // Add blur only when it is greater than zero.
    if ((shape.blur ?? 0) > 0) {
      declarations.push(`filter: ${styles.filter};`);
    }

    rules.push(
      [
        `${selectorFor(index)} {`,
        ...declarations.map((declaration) => `  ${declaration}`),
        "}",
      ].join("\n"),
    );
  });

  return rules.join("\n\n");
}