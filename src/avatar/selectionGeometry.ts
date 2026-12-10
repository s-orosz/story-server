import { union, intersection } from "polygon-clipping";
import type { Polygon } from "polygon-clipping";
import { getTrianglePoints } from "./types";
import type { AvatarShape } from "./types";

type Point = [number, number];

const ELLIPSE_SEGMENTS = 64;

function rotatePoint(
  point: Point,
  center: Point,
  rotation: number,
): Point {
  const radians = (rotation * Math.PI) / 180;

  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  const offsetX = point[0] - center[0];
  const offsetY = point[1] - center[1];

  return [
    center[0] + offsetX * cosine - offsetY * sine,
    center[1] + offsetX * sine + offsetY * cosine,
  ];
}

function getShapePoints(shape: AvatarShape): Point[] {
  if (shape.kind === "triangle") {
    return getTrianglePoints(shape).map(
      (point): Point => [
        shape.x + (point.x / 100) * shape.width,
        shape.y + (point.y / 100) * shape.height,
      ],
    );
  }

  if (shape.kind === "ellipse") {
    const centerX = shape.x + shape.width / 2;
    const centerY = shape.y + shape.height / 2;

    return Array.from(
      { length: ELLIPSE_SEGMENTS },
      (_, index): Point => {
        const angle =
          (index / ELLIPSE_SEGMENTS) * Math.PI * 2;

        return [
          centerX + Math.cos(angle) * (shape.width / 2),
          centerY + Math.sin(angle) * (shape.height / 2),
        ];
      },
    );
  }

  return [
    [shape.x, shape.y],
    [shape.x + shape.width, shape.y],
    [shape.x + shape.width, shape.y + shape.height],
    [shape.x, shape.y + shape.height],
  ];
}

function shapeToPolygon(shape: AvatarShape): Polygon {
  const center: Point = [
    shape.x + shape.width / 2,
    shape.y + shape.height / 2,
  ];

  const points = getShapePoints(shape).map((point) =>
    rotatePoint(point, center, shape.rotation),
  );

  // Explicitly close the polygon ring.
  const firstPoint = points[0];

  const ring: Point[] = [
    ...points,
    [firstPoint[0], firstPoint[1]],
  ];

  // A polygon contains an exterior ring and optional hole rings.
  return [ring];
}

export function getSelectionOutlinePath(
  shapes: AvatarShape[],
): string {
  if (shapes.length === 0) return "";

  const polygons = shapes.map(shapeToPolygon);

  const [firstPolygon, ...remainingPolygons] = polygons;

  const combined = union(
    firstPolygon,
    ...remainingPolygons,
  );

  return combined
    .flatMap((polygon) =>
      polygon.map((ring) => {
        if (ring.length === 0) return "";

        const [firstPoint, ...remainingPoints] = ring;

        const commands = [
          `M ${firstPoint[0]} ${firstPoint[1]}`,
          ...remainingPoints.map(
            (point) => `L ${point[0]} ${point[1]}`,
          ),
          "Z",
        ];

        return commands.join(" ");
      }),
    )
    .filter(Boolean)
    .join(" ");
}

export type SelectionRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function getShapesInSelectionRectangle(
  shapes: AvatarShape[],
  rectangle: SelectionRectangle,
): string[] {
  if (rectangle.width <= 0 || rectangle.height <= 0) {
    return [];
  }

  // A small tolerance includes shapes that just touch the box.
  const tolerance = 0.1;

  const left = rectangle.x - tolerance;
  const top = rectangle.y - tolerance;
  const right = rectangle.x + rectangle.width + tolerance;
  const bottom = rectangle.y + rectangle.height + tolerance;

  const selectionPolygon: Polygon = [
    [
      [left, top],
      [right, top],
      [right, bottom],
      [left, bottom],
      [left, top],
    ],
  ];

  return shapes
    .filter(
      (shape) =>
        intersection(shapeToPolygon(shape), selectionPolygon).length > 0,
    )
    .map((shape) => shape.id);
}