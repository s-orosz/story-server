export const AVATAR_SIZE = 256;

export type AvatarShapeKind =
  | "rectangle"
  | "ellipse"
  | "triangle";

export type AvatarPoint = {
  x: number;
  y: number;
};

export type TrianglePoints = [
  AvatarPoint,
  AvatarPoint,
  AvatarPoint,
];

export type AvatarShape = {
  id: string;
  kind: AvatarShapeKind;
  labelNumber?: number;
  layerId?: string;

  x: number;
  y: number;

  width: number;
  height: number;

  rotation: number;
  fill: string;
  opacity?: number;
  blur?: number;

  // Triangle vertices expressed as percentages of its bounding box.
  // Other shape types do not use this property.
  points?: TrianglePoints;
};

export type AvatarLayer = {
  id: string;
  name: string;
};

export type AvatarDocument = {
  version: 1;
  backgroundColor: string;
  shapes: AvatarShape[];

  // Optional for compatibility with older saved avatars.
  layers?: AvatarLayer[];
};

export function createEmptyAvatar(): AvatarDocument {
  return {
    version: 1,
    backgroundColor: "#e6e9f2",
    layers: [
      {
        id: "1",
        name: "Layer 1",
      },
    ],
    shapes: [],
  };
}

export function getTrianglePoints(
  shape: AvatarShape,
): TrianglePoints {
  return (
    shape.points ?? [
      { x: 50, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]
  );
}

export function ensureAvatarLayers(
  document: AvatarDocument,
): AvatarDocument {
  const layers: AvatarLayer[] =
    document.layers && document.layers.length > 0
      ? document.layers
      : [
          {
            id: "1",
            name: "Layer 1",
          },
        ];

  const layerIds = new Set(layers.map((layer) => layer.id));
  const defaultLayerId = layers[0].id;

  let changed = layers !== document.layers;

  const shapes = document.shapes.map((shape) => {
    if (shape.layerId && layerIds.has(shape.layerId)) {
      return shape;
    }

    changed = true;

    return {
      ...shape,
      layerId: defaultLayerId,
    };
  });

  return changed
    ? {
        ...document,
        layers,
        shapes,
      }
    : document;
}

export function getNextLayerId(layers: AvatarLayer[]): string {
  const usedIds = new Set(layers.map((layer) => layer.id));

  let nextId = 1;

  while (usedIds.has(String(nextId))) {
    nextId += 1;
  }

  return String(nextId);
}

export type AvatarReferenceImage = {
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
};