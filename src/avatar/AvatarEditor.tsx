import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import AvatarPreview from "./AvatarPreview";
import {
  generateAvatarCSS,
  generateCompactAvatarCSS,
  getShapeStyle,
} from "./generateCSS";
import {
  AVATAR_SIZE,
  ensureAvatarLayers,
  getNextLayerId,
  getTrianglePoints,
} from "./types";
import type {
  AvatarReferenceImage,
  AvatarDocument,
  AvatarPoint,
  AvatarShape,
  AvatarShapeKind,
  TrianglePoints,
} from "./types";
import {
  getSelectionOutlinePath,
  getShapesInSelectionRectangle,
} from "./selectionGeometry";
import type { SelectionRectangle } from "./selectionGeometry";
import {
  downloadAvatarDocument,
  importAvatarFile,
} from "./avatarFiles";


type AvatarEditorProps = {
  document: AvatarDocument;
  onChange: (document: AvatarDocument) => void;
  onSave: () => string;
};

type DragState = {
  pointerId: number;
  startPointerX: number;
  startPointerY: number;
  shapes: {
    id: string;
    x: number;
    y: number;
  }[];
  hasRecordedUndo?: boolean;
};

type NumericField = "x" | "y" | "width" | "height" | "rotation";

type DrawingTool = "select" | AvatarShapeKind;

type DrawingGesture = {
  pointerId: number;
  kind: "rectangle" | "ellipse";
  start: AvatarPoint;
};

type NativeEyeDropper = {
  open: () => Promise<{ sRGBHex: string }>;
};

type NativeEyeDropperConstructor = new () => NativeEyeDropper;

function getEyeDropperConstructor():
  | NativeEyeDropperConstructor
  | undefined {
  return (
    window as Window & {
      EyeDropper?: NativeEyeDropperConstructor;
    }
  ).EyeDropper;
}

function AvatarEditor({
  document,
  onChange,
  onSave,
}: AvatarEditorProps) {
  const [selectedShapeIds, setSelectedShapeIds] = useState<string[]>([]);
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);
  const [draggedGroupId, setDraggedGroupId] =
    useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");

  const dragRef = useRef<DragState | null>(null);

  const selectedShapes = document.shapes.filter((shape) =>
    selectedShapeIds.includes(shape.id),
  );

  // Show individual property fields only for a single selection.
  const selectedShape =
    selectedShapes.length === 1 ? selectedShapes[0] : undefined;

  const [activeTool, setActiveTool] =
    useState<DrawingTool>("select");

  const [drawingPreview, setDrawingPreview] =
    useState<AvatarShape | null>(null);

  const [triangleClicks, setTriangleClicks] =
    useState<AvatarPoint[]>([]);

  const [drawingMessage, setDrawingMessage] = useState("");

  const selectionPath =
    activeTool === "select"
      ? getSelectionOutlinePath(selectedShapes)
      : "";

  const drawingGestureRef = useRef<DrawingGesture | null>(null);

  const [isSelectionOutlineHidden, setIsSelectionOutlineHidden] =
    useState(false);

  const [activeLayerId, setActiveLayerId] = useState(
    () => ensureAvatarLayers(document).layers![0].id,
  );

  const [renamingLayerId, setRenamingLayerId] =
    useState<string | null>(null);

  const [layerNameDraft, setLayerNameDraft] = useState("");

  const layers = ensureAvatarLayers(document).layers!;

  const resolvedActiveLayerId = layers.some(
    (layer) => layer.id === activeLayerId,
  )
    ? activeLayerId
    : layers[0].id;

  const [referenceImage, setReferenceImage] =
    useState<AvatarReferenceImage | null>(null);

  const [referenceError, setReferenceError] = useState("");
  const [isLoadingReference, setIsLoadingReference] = useState(false);

  const [propertyError, setPropertyError] = useState("");

  const selectionAnchorRef = useRef<string | null>(null);

  const [exportName, setExportName] = useState("avatar");
  const [avatarFileMessage, setAvatarFileMessage] = useState("");
  const [isImportingAvatar, setIsImportingAvatar] = useState(false);

  const shapeClipboardRef = useRef<AvatarShape[]>([]);

  const undoHistoryRef = useRef<AvatarDocument[]>([]);
  const redoHistoryRef = useRef<AvatarDocument[]>([]);

  const [drawingColor, setDrawingColor] = useState(() => {
    // labelNumber cannot establish creation order across shape types.
    // The last shape in the document is a reasonable starting fallback.
    return document.shapes[document.shapes.length - 1]?.fill ?? "#6473c9";
  });
  
  const [eyedropperMessage, setEyedropperMessage] = useState("");
  const [isPickingColor, setIsPickingColor] = useState(false);

  const [selectionRectangle, setSelectionRectangle] =
    useState<SelectionRectangle | null>(null);

  const marqueeRef = useRef<{
    pointerId: number;
    start: AvatarPoint;
    initialSelection: string[];
    hasMoved: boolean;
  } | null>(null);

  useEffect(() => {
    function handleAltDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Alt") return;

      const target = event.target;

      // Preserve Alt behavior while editing fields.
      if (
        target instanceof HTMLElement &&
        target.closest(
          "input, textarea, select, [contenteditable]:not([contenteditable='false'])",
        )
      ) {
        return;
      }

      // Try to prevent Alt from activating the browser menu.
      event.preventDefault();
      setIsSelectionOutlineHidden(true);
    }

    function handleAltUp(event: globalThis.KeyboardEvent) {
      if (event.key !== "Alt") return;

      event.preventDefault();
      setIsSelectionOutlineHidden(false);
    }

    function restoreOutline() {
      setIsSelectionOutlineHidden(false);
    }

    window.addEventListener("keydown", handleAltDown, true);
    window.addEventListener("keyup", handleAltUp, true);
    window.addEventListener("blur", restoreOutline);

    return () => {
      window.removeEventListener("keydown", handleAltDown, true);
      window.removeEventListener("keyup", handleAltUp, true);
      window.removeEventListener("blur", restoreOutline);
    };
  }, []);

  useEffect(() => {
    const needsNumbering = document.shapes.some(
      (shape) =>
        !Number.isInteger(shape.labelNumber) ||
        (shape.labelNumber ?? 0) < 1,
    );

    if (!needsNumbering) return;

    const counters: Record<AvatarShapeKind, number> = {
      rectangle: 0,
      ellipse: 0,
      triangle: 0,
    };

    // Preserve existing numbers and start new ones above them.
    for (const shape of document.shapes) {
      if (
        Number.isInteger(shape.labelNumber) &&
        (shape.labelNumber ?? 0) > 0
      ) {
        counters[shape.kind] = Math.max(
          counters[shape.kind],
          shape.labelNumber!,
        );
      }
    }

    const shapes = document.shapes.map((shape) => {
      if (
        Number.isInteger(shape.labelNumber) &&
        (shape.labelNumber ?? 0) > 0
      ) {
        return shape;
      }

      counters[shape.kind] += 1;

      return {
        ...shape,
        labelNumber: counters[shape.kind],
      };
    });

    onChange({ ...document, shapes });
  }, [document, onChange]);

  useEffect(() => {
    const migratedDocument = ensureAvatarLayers(document);

    if (migratedDocument !== document) {
      onChange(migratedDocument);
    }
  }, [document, onChange]);

  useEffect(() => {
    setPropertyError("");
  }, [selectedShape?.id]);

  function selectShape(
    shapeId: string,
    additive: boolean,
    rangeSelection = false,
  ) {
    const clickedShape = document.shapes.find(
      (shape) => shape.id === shapeId,
    );
  
    if (!clickedShape) return;
  
    const anchorShape = document.shapes.find(
      (shape) => shape.id === selectionAnchorRef.current,
    );
  
    if (
      rangeSelection &&
      anchorShape &&
      anchorShape.layerId === clickedShape.layerId
    ) {
      const layerShapes = document.shapes.filter(
        (shape) => shape.layerId === clickedShape.layerId,
      );
  
      const anchorIndex = layerShapes.findIndex(
        (shape) => shape.id === anchorShape.id,
      );
  
      const clickedIndex = layerShapes.findIndex(
        (shape) => shape.id === clickedShape.id,
      );
  
      const firstIndex = Math.min(anchorIndex, clickedIndex);
      const lastIndex = Math.max(anchorIndex, clickedIndex);
  
      const rangeIds = layerShapes
        .slice(firstIndex, lastIndex + 1)
        .map((shape) => shape.id);
  
      // Add the whole range without removing existing selections.
      setSelectedShapeIds((current) =>
        Array.from(new Set([...current, ...rangeIds])),
      );
  
      // Preserve the anchor for subsequent Shift-clicks.
      return;
    }
  
    // No valid same-layer anchor: select/toggle this shape normally.
    selectionAnchorRef.current = shapeId;
  
    setSelectedShapeIds((current) => {
      if (!additive) return [shapeId];
  
      return current.includes(shapeId)
        ? current.filter((id) => id !== shapeId)
        : [...current, shapeId];
    });
  }


  function updateShape(
    shapeId: string,
    changes: Partial<AvatarShape>,
  ) {
    commitDocument({
      ...document,
      shapes: document.shapes.map((shape) =>
        shape.id === shapeId ? { ...shape, ...changes } : shape,
      ),
    });
  }

  function cancelDrawing() {
    drawingGestureRef.current = null;
    setDrawingPreview(null);
    setTriangleClicks([]);
    setDrawingMessage("");
    setActiveTool("select");
  }

  function chooseTool(tool: DrawingTool) {
    drawingGestureRef.current = null;
    setDrawingPreview(null);
    setTriangleClicks([]);
    setDrawingMessage("");
    setActiveTool(tool);
  }

  function getArtboardPoint(
    event: PointerEvent<HTMLDivElement>,
  ): AvatarPoint {
    const bounds = event.currentTarget.getBoundingClientRect();

    // Convert displayed coordinates to logical artboard coordinates.
    return {
      x: Math.round(
        Math.max(
          0,
          Math.min(
            AVATAR_SIZE,
            ((event.clientX - bounds.left) / bounds.width) * AVATAR_SIZE,
          ),
        ),
      ),
      y: Math.round(
        Math.max(
          0,
          Math.min(
            AVATAR_SIZE,
            ((event.clientY - bounds.top) / bounds.height) * AVATAR_SIZE,
          ),
        ),
      ),
    };
  }

  function createDraggedShape(
    kind: "rectangle" | "ellipse",
    start: AvatarPoint,
    end: AvatarPoint,
  ): AvatarShape {
    return {
      id: "drawing-preview",
      kind,
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.max(1, Math.abs(end.x - start.x)),
      height: Math.max(1, Math.abs(end.y - start.y)),
      rotation: 0,
      fill: drawingColor,
    };
  }

  function finishShape(shape: AvatarShape) {
    const nextNumber =
      Math.max(
        0,
        ...document.shapes
          .filter((item) => item.kind === shape.kind)
          .map((item) => item.labelNumber ?? 0),
      ) + 1;

    const completedShape: AvatarShape = {
      ...shape,
      id: crypto.randomUUID(),
      labelNumber: nextNumber,
      layerId: resolvedActiveLayerId,
    };

    setDrawingColor(completedShape.fill);

    const normalizedDocument = ensureAvatarLayers(document);

    const shapes = [...normalizedDocument.shapes];

    // Insert after the last shape in the active layer.
    const lastShapeIndex = shapes.reduce(
      (lastIndex, item, index) =>
        item.layerId === resolvedActiveLayerId ? index : lastIndex,
      -1,
    );

    if (lastShapeIndex >= 0) {
      shapes.splice(lastShapeIndex + 1, 0, completedShape);
    } else {
      // For an empty layer, insert before shapes in later layers.
      const activeLayerIndex = layers.findIndex(
        (layer) => layer.id === resolvedActiveLayerId,
      );

      const insertionIndex = shapes.findIndex((item) => {
        const layerIndex = layers.findIndex(
          (layer) => layer.id === item.layerId,
        );

        return layerIndex > activeLayerIndex;
      });

      shapes.splice(
        insertionIndex === -1 ? shapes.length : insertionIndex,
        0,
        completedShape,
      );
    }

    commitDocument({
      ...normalizedDocument,
      shapes,
    });

    setSelectedShapeIds([completedShape.id]);
    selectionAnchorRef.current = completedShape.id;
    cancelDrawing();
  }

  function handleDrawingPointerDown(
    event: PointerEvent<HTMLDivElement>,
  ) {
    if (!event.isPrimary || event.button !== 0) return;

    event.preventDefault();

    event.currentTarget
      .closest<HTMLElement>(".avatar-editor")
      ?.focus({ preventScroll: true });

    const point = getArtboardPoint(event);

    if (activeTool === "triangle") {
      const nextPoints = [...triangleClicks, point];

      if (nextPoints.length < 3) {
        setTriangleClicks(nextPoints);
        return;
      }

      const [a, b, c] = nextPoints;

      const twiceArea =
        (b.x - a.x) * (c.y - a.y) -
        (b.y - a.y) * (c.x - a.x);

      if (Math.abs(twiceArea) < 1) {
        setDrawingMessage(
          "These points form a line. Choose a different third point.",
        );
        return;
      }

      const x = Math.min(a.x, b.x, c.x);
      const y = Math.min(a.y, b.y, c.y);
      const width = Math.max(a.x, b.x, c.x) - x;
      const height = Math.max(a.y, b.y, c.y) - y;

      const points: TrianglePoints = [
        {
          x: ((a.x - x) / width) * 100,
          y: ((a.y - y) / height) * 100,
        },
        {
          x: ((b.x - x) / width) * 100,
          y: ((b.y - y) / height) * 100,
        },
        {
          x: ((c.x - x) / width) * 100,
          y: ((c.y - y) / height) * 100,
        },
      ];

      finishShape({
        id: "drawing-preview",
        kind: "triangle",
        x,
        y,
        width,
        height,
        rotation: 0,
        fill: drawingColor,
        points,
      });

      return;
    }

    if (activeTool === "rectangle" || activeTool === "ellipse") {
      event.currentTarget.setPointerCapture(event.pointerId);

      drawingGestureRef.current = {
        pointerId: event.pointerId,
        kind: activeTool,
        start: point,
      };

      setDrawingPreview(
        createDraggedShape(activeTool, point, point),
      );
    }
  }

  function handleDrawingPointerMove(
    event: PointerEvent<HTMLDivElement>,
  ) {
    const gesture = drawingGestureRef.current;

    if (!gesture || gesture.pointerId !== event.pointerId) return;

    setDrawingPreview(
      createDraggedShape(
        gesture.kind,
        gesture.start,
        getArtboardPoint(event),
      ),
    );
  }

  function handleDrawingPointerUp(
    event: PointerEvent<HTMLDivElement>,
  ) {
    const gesture = drawingGestureRef.current;

    if (!gesture || gesture.pointerId !== event.pointerId) return;

    const end = getArtboardPoint(event);

    // Ignore a click or an almost-zero-size drag.
    if (
      Math.abs(end.x - gesture.start.x) < 2 ||
      Math.abs(end.y - gesture.start.y) < 2
    ) {
      drawingGestureRef.current = null;
      setDrawingPreview(null);
      setDrawingMessage("Drag to give the shape a width and height.");
      return;
    }

    finishShape(
      createDraggedShape(gesture.kind, gesture.start, end),
    );
  }

  function updateSelectedColor(fill: string) {
    commitDocument({
      ...document,
      shapes: document.shapes.map((shape) =>
        selectedShapeIds.includes(shape.id)
          ? { ...shape, fill }
          : shape,
      ),
    });
  }

  function updateSelectedOpacity(percent: number) {
    if (!Number.isFinite(percent)) return;
  
    const opacity = Math.max(0, Math.min(100, percent)) / 100;
  
    commitDocument({
      ...document,
      shapes: document.shapes.map((shape) =>
        selectedShapeIds.includes(shape.id)
          ? { ...shape, opacity }
          : shape,
      ),
    });
  }

  function updateSelectedBlur(value: number) {
    if (!Number.isFinite(value)) return;
  
    const blur = Math.max(0, Math.min(32, value));
  
    commitDocument({
      ...document,
      shapes: document.shapes.map((shape) =>
        selectedShapeIds.includes(shape.id)
          ? { ...shape, blur }
          : shape,
      ),
    });
  }

  function deleteSelectedShape() {
    if (selectedShapeIds.length === 0) return;

    commitDocument({
      ...document,
      shapes: document.shapes.filter(
        (shape) => !selectedShapeIds.includes(shape.id),
      ),
    });

    setSelectedShapeIds([]);
    selectionAnchorRef.current = null;
  }

  function deleteLayerGroup(layerId: string) {
    const normalizedDocument = ensureAvatarLayers(document);
    const currentLayers = normalizedDocument.layers!;

    // Never delete the last remaining layer.
    if (currentLayers.length <= 1) return;

    const layer = currentLayers.find((item) => item.id === layerId);

    if (!layer) return;

    const containedShapes = normalizedDocument.shapes.filter(
      (shape) => shape.layerId === layerId,
    );

    if (containedShapes.length > 0) {
      const confirmed = window.confirm(
        `Delete "${layer.name}" and its ${containedShapes.length} ${containedShapes.length === 1 ? "shape" : "shapes"
        }?\n\nThis cannot be undone.`,
      );

      if (!confirmed) return;
    }

    const remainingLayers = currentLayers.filter(
      (item) => item.id !== layerId,
    );

    const deletedShapeIds = new Set(
      containedShapes.map((shape) => shape.id),
    );

    commitDocument({
      ...normalizedDocument,
      layers: remainingLayers,
      shapes: normalizedDocument.shapes.filter(
        (shape) => shape.layerId !== layerId,
      ),
    });

    setSelectedShapeIds((current) =>
      current.filter((id) => !deletedShapeIds.has(id)),
    );

    if (resolvedActiveLayerId === layerId) {
      setActiveLayerId(remainingLayers[0].id);
    }

    if (renamingLayerId === layerId) {
      setRenamingLayerId(null);
    }

    if (draggedGroupId === layerId) {
      setDraggedGroupId(null);
    }

    if (draggedLayerId && deletedShapeIds.has(draggedLayerId)) {
      setDraggedLayerId(null);
    }

    // Cancel any unfinished drawing aimed at the deleted layer.
    if (resolvedActiveLayerId === layerId) {
      cancelDrawing();
    }
  }

  function reorderLayers(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;

    const sourceShape = document.shapes.find(
      (shape) => shape.id === sourceId,
    );

    const targetShape = document.shapes.find(
      (shape) => shape.id === targetId,
    );

    if (
      !sourceShape ||
      !targetShape ||
      sourceShape.layerId !== targetShape.layerId
    ) {
      return;
    }

    // Dragging a selected layer moves the whole selected group.
    // Dragging an unselected layer moves only that layer.
    const movingIds = new Set(
      selectedShapeIds.includes(sourceId)
        ? document.shapes
          .filter(
            (shape) =>
              selectedShapeIds.includes(shape.id) &&
              shape.layerId === sourceShape.layerId,
          )
          .map((shape) => shape.id)
        : [sourceId],
    );

    if (movingIds.has(targetId)) return;

    const sourceIndex = document.shapes.findIndex(
      (shape) => shape.id === sourceId,
    );
    const targetIndex = document.shapes.findIndex(
      (shape) => shape.id === targetId,
    );

    if (sourceIndex < 0 || targetIndex < 0) return;

    const movingShapes = document.shapes.filter((shape) =>
      movingIds.has(shape.id),
    );

    const remainingShapes = document.shapes.filter(
      (shape) => !movingIds.has(shape.id),
    );

    const targetPosition = remainingShapes.findIndex(
      (shape) => shape.id === targetId,
    );

    // Drop after the target when moving toward the front,
    // and before it when moving toward the back.
    const insertionIndex =
      sourceIndex < targetIndex ? targetPosition + 1 : targetPosition;

    remainingShapes.splice(insertionIndex, 0, ...movingShapes);

    commitDocument({ ...document, shapes: remainingShapes });
    setSelectedShapeIds(movingShapes.map((shape) => shape.id));
  }

  function reorderLayerGroups(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;

    const normalizedDocument = ensureAvatarLayers(document);
    const currentLayers = [...normalizedDocument.layers!];

    const sourceIndex = currentLayers.findIndex(
      (layer) => layer.id === sourceId,
    );

    const targetIndex = currentLayers.findIndex(
      (layer) => layer.id === targetId,
    );

    if (sourceIndex < 0 || targetIndex < 0) return;

    const [movingLayer] = currentLayers.splice(sourceIndex, 1);

    // Moving down places it after the target.
    // Moving up places it before the target.
    currentLayers.splice(targetIndex, 0, movingLayer);

    // Match the artwork's stacking order to the new layer order,
    // preserving the order of shapes within each layer.
    const shapes = currentLayers.flatMap((layer) =>
      normalizedDocument.shapes.filter(
        (shape) => shape.layerId === layer.id,
      ),
    );

    commitDocument({
      ...normalizedDocument,
      layers: currentLayers,
      shapes,
    });
  }

  function updateNumber(field: NumericField, value: number) {
    if (!selectedShape || !Number.isFinite(value)) return;

    const nextValue =
      field === "width" || field === "height"
        ? Math.max(1, value)
        : value;

    updateShape(selectedShape.id, { [field]: nextValue });
  }

  function startDrag(
    event: PointerEvent<HTMLButtonElement>,
    shape: AvatarShape,
  ) {
    if (!event.isPrimary || event.button !== 0) return;

    event.preventDefault();

    event.currentTarget
      .closest<HTMLElement>(".avatar-editor")
      ?.focus({ preventScroll: true });

    const additive = event.ctrlKey || event.metaKey || event.shiftKey;

    // Modifier-click changes selection without starting a drag.
    if (additive) {
      selectShape(shape.id, true);
      return;
    }

    const movingIds = selectedShapeIds.includes(shape.id)
      ? selectedShapeIds
      : [shape.id];

    setSelectedShapeIds(movingIds);
    selectionAnchorRef.current = shape.id;

    event.currentTarget.setPointerCapture(event.pointerId);

    dragRef.current = {
      pointerId: event.pointerId,
      startPointerX: event.clientX,
      startPointerY: event.clientY,
      shapes: document.shapes
        .filter((item) => movingIds.includes(item.id))
        .map((item) => ({
          id: item.id,
          x: item.x,
          y: item.y,
        })),
    };
  }

  function continueDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;

    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = Math.round(event.clientX - drag.startPointerX);
    const deltaY = Math.round(event.clientY - drag.startPointerY);

    if (deltaX === 0 && deltaY === 0 && !drag.hasRecordedUndo) {
      return;
    }
    
    if (!drag.hasRecordedUndo) {
      recordUndoSnapshot();
      drag.hasRecordedUndo = true;
    }

    const startingPositions = new Map(
      drag.shapes.map((shape) => [shape.id, shape]),
    );

    onChange({
      ...document,
      shapes: document.shapes.map((shape) => {
        const start = startingPositions.get(shape.id);

        return start
          ? {
            ...shape,
            x: start.x + deltaX,
            y: start.y + deltaY,
          }
          : shape;
      }),
    });
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  }

  function handleEditorKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target;

    // Preserve normal typing and input behavior.
    if (
      target instanceof HTMLElement &&
      target.closest(
        "input, textarea, select, [contenteditable]:not([contenteditable='false'])",
      )
    ) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setIsSelectionOutlineHidden(false);

      if (activeTool !== "select") {
        cancelDrawing();
      } else {
        setSelectedShapeIds([]);
        selectionAnchorRef.current = null;
      }

      return;
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLowerCase() === "z"
    ) {
      event.preventDefault();
    
      if (event.shiftKey) {
        redoArtwork();
      } else {
        undoArtwork();
      }
    
      return;
    }

    if (activeTool !== "select") return;

    // Shape clipboard shortcuts.
    // The input-field protection above this block preserves normal
    // text copy, cut, and paste.
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      switch (event.key.toLowerCase()) {
        case "c":
          if (selectedShapes.length === 0) return;

          event.preventDefault();
          copySelectedShapes();
          return;

        case "x":
          if (selectedShapes.length === 0) return;

          event.preventDefault();
          copySelectedShapes();
          deleteSelectedShape();
          selectionAnchorRef.current = null;
          return;

        case "v":
          if (shapeClipboardRef.current.length === 0) return;

          event.preventDefault();
          pasteShapes();
          return;
      }
    }

    // Preserve other browser and operating-system shortcuts.
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (selectedShapes.length === 0) return;

    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      deleteSelectedShape();
      return;
    }

    const distance = event.shiftKey ? 10 : 1;

    let deltaX = 0;
    let deltaY = 0;

    switch (event.key.toLowerCase()) {
      case "arrowleft":
      case "a":
        deltaX = -distance;
        break;

      case "arrowright":
      case "d":
        deltaX = distance;
        break;

      case "arrowup":
      case "w":
        deltaY = -distance;
        break;

      case "arrowdown":
      case "s":
        deltaY = distance;
        break;

      default:
        return;
    }

    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });

    commitDocument({
      ...document,
      shapes: document.shapes.map((shape) =>
        selectedShapeIds.includes(shape.id)
          ? {
            ...shape,
            x: shape.x + deltaX,
            y: shape.y + deltaY,
          }
          : shape,
      ),
    });
  }

  function addLayer() {
    const normalizedDocument = ensureAvatarLayers(document);
    const currentLayers = normalizedDocument.layers!;
    const id = getNextLayerId(currentLayers);

    commitDocument({
      ...normalizedDocument,
      layers: [
        ...currentLayers,
        {
          id,
          name: `Layer ${id}`,
        },
      ],
    });

    setActiveLayerId(id);
  }

  function startRenamingLayer(layerId: string) {
    const layer = layers.find((item) => item.id === layerId);

    if (!layer) return;

    setLayerNameDraft(layer.name);
    setRenamingLayerId(layer.id);
  }

  function finishRenamingLayer() {
    if (!renamingLayerId) return;

    const name = layerNameDraft.trim();

    if (name) {
      commitDocument({
        ...document,
        layers: layers.map((layer) =>
          layer.id === renamingLayerId
            ? { ...layer, name }
            : layer,
        ),
      });
    }

    // A blank name cancels the rename.
    setRenamingLayerId(null);
  }

  async function uploadReference(file: File) {
    setReferenceError("");

    if (file.size > 5 * 1024 * 1024) {
      setReferenceError("Choose a reference image no larger than 5 MiB.");
      return;
    }

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setReferenceError("Choose a PNG, JPEG, or WebP image.");
      return;
    }

    setIsLoadingReference(true);

    const objectUrl = URL.createObjectURL(file);

    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();

      const width = image.naturalWidth;
      const height = image.naturalHeight;

      if (
        width === 0 ||
        height === 0 ||
        width > 4096 ||
        height > 4096 ||
        width * height > 16_000_000
      ) {
        throw new Error(
          "Choose an image no larger than 4096 pixels on either side and 16 million pixels in total.",
        );
      }

      // Re-encode a small version for use in the editor.
      const scale = Math.min(1, 512 / Math.max(width, height));

      const canvas = window.document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("Your browser could not process this image.");
      }

      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const displayScale = AVATAR_SIZE / Math.max(width, height);
      const displayWidth = width * displayScale;
      const displayHeight = height * displayScale;

      setReferenceImage({
        dataUrl: canvas.toDataURL("image/png"),
        x: Math.round((AVATAR_SIZE - displayWidth) / 2),
        y: Math.round((AVATAR_SIZE - displayHeight) / 2),
        width: displayWidth,
        height: displayHeight,
        opacity: 0.4,
      });
    } catch (error) {
      setReferenceError(
        error instanceof Error
          ? error.message
          : "The reference image could not be loaded.",
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setIsLoadingReference(false);
    }
  }

  function updateReference(
    changes: Partial<AvatarReferenceImage>,
  ) {
    setReferenceImage((current) =>
      current ? { ...current, ...changes } : current,
    );
  }

  function updateTrianglePoint(
    pointIndex: number,
    axis: "x" | "y",
    value: number,
  ) {
    if (
      !selectedShape ||
      selectedShape.kind !== "triangle" ||
      !Number.isFinite(value)
    ) {
      return;
    }
  
    // Convert the stored percentages into artboard coordinates.
    const points = getTrianglePoints(selectedShape).map((point) => ({
      x: selectedShape.x + (point.x / 100) * selectedShape.width,
      y: selectedShape.y + (point.y / 100) * selectedShape.height,
    }));
  
    points[pointIndex] = {
      ...points[pointIndex],
      [axis]: value,
    };
  
    const [a, b, c] = points;
  
    const twiceArea =
      (b.x - a.x) * (c.y - a.y) -
      (b.y - a.y) * (c.x - a.x);
  
    if (Math.abs(twiceArea) < 0.000001) {
      setPropertyError(
        "The three points must form a triangle, not a straight line.",
      );
      return;
    }
  
    const x = Math.min(a.x, b.x, c.x);
    const y = Math.min(a.y, b.y, c.y);
    const width = Math.max(a.x, b.x, c.x) - x;
    const height = Math.max(a.y, b.y, c.y) - y;
  
    function toLocalPoint(point: AvatarPoint): AvatarPoint {
      return {
        x: ((point.x - x) / width) * 100,
        y: ((point.y - y) / height) * 100,
      };
    }
  
    const localPoints: TrianglePoints = [
      toLocalPoint(a),
      toLocalPoint(b),
      toLocalPoint(c),
    ];
  
    setPropertyError("");
  
    updateShape(selectedShape.id, {
      x,
      y,
      width,
      height,
      points: localPoints,
    });
  }

  function exportAvatar() {
    try {
      downloadAvatarDocument(document, exportName);
      setAvatarFileMessage("Avatar download requested.");
    } catch (error) {
      setAvatarFileMessage(
        error instanceof Error
          ? `Could not export avatar: ${error.message}`
          : "Could not export avatar.",
      );
    }
  }
  
  async function importAvatar(file: File) {
    setAvatarFileMessage("");
    setIsImportingAvatar(true);
  
    try {
      const importedDocument = await importAvatarFile(file);
  
      const confirmed = window.confirm(
        "Replace the current avatar draft with this file?\n\nUnsaved draft changes will be lost. Your saved profile will not change until you save the avatar.",
      );
  
      if (!confirmed) return;
  
      cancelDrawing();
  
      dragRef.current = null;
      selectionAnchorRef.current = null;
  
      setSelectedShapeIds([]);
      setDraggedLayerId(null);
      setDraggedGroupId(null);
      setRenamingLayerId(null);
      setPropertyError("");
      setSaveMessage("");
  
      setActiveLayerId(importedDocument.layers![0].id);
  
      onChange(importedDocument);
  
      setExportName(file.name.replace(/\.json$/i, ""));
      setAvatarFileMessage(
        "Avatar imported into the editor draft. It has not been saved to your profile.",
      );
    } catch (error) {
      setAvatarFileMessage(
        error instanceof Error
          ? `Could not import avatar: ${error.message}`
          : "Could not import avatar.",
      );
    } finally {
      setIsImportingAvatar(false);
    }
  }

  function copySelectedShapes() {
    if (selectedShapes.length === 0) return;
  
    // Copy the data, including triangle points, rather than
    // keeping references to the current document's shapes.
    shapeClipboardRef.current = JSON.parse(
      JSON.stringify(selectedShapes),
    ) as AvatarShape[];
  }
  
  function pasteShapes() {
    if (shapeClipboardRef.current.length === 0) return;
  
    const normalizedDocument = ensureAvatarLayers(document);
  
    const counters: Record<AvatarShapeKind, number> = {
      rectangle: 0,
      ellipse: 0,
      triangle: 0,
    };
  
    for (const shape of normalizedDocument.shapes) {
      counters[shape.kind] = Math.max(
        counters[shape.kind],
        shape.labelNumber ?? 0,
      );
    }
  
    const pastedShapes = shapeClipboardRef.current.map((shape) => {
      counters[shape.kind] += 1;
  
      return {
        ...shape,
        id: crypto.randomUUID(),
        layerId: resolvedActiveLayerId,
        labelNumber: counters[shape.kind],
        x: shape.x + 10,
        y: shape.y + 10,
        points: shape.points
          ? shape.points.map((point) => ({ ...point })) as TrianglePoints
          : undefined,
      };
    });
  
    // Append within the active layer, preserving layer stacking.
    const shapes = normalizedDocument.layers!.flatMap((layer) => {
      const existingShapes = normalizedDocument.shapes.filter(
        (shape) => shape.layerId === layer.id,
      );
  
      return layer.id === resolvedActiveLayerId
        ? [...existingShapes, ...pastedShapes]
        : existingShapes;
    });
  
    commitDocument({
      ...normalizedDocument,
      shapes,
    });
  
    setSelectedShapeIds(pastedShapes.map((shape) => shape.id));
    selectionAnchorRef.current = pastedShapes[0].id;
  
    // Offset each subsequent paste another 10 pixels.
    shapeClipboardRef.current = shapeClipboardRef.current.map(
      (shape) => ({
        ...shape,
        x: shape.x + 10,
        y: shape.y + 10,
      }),
    );
  }

  function cloneDocument(value: AvatarDocument): AvatarDocument {
    return JSON.parse(JSON.stringify(value)) as AvatarDocument;
  }
  
  function recordUndoSnapshot() {
    undoHistoryRef.current = [
      ...undoHistoryRef.current,
      cloneDocument(document),
    ].slice(-5);
  
    redoHistoryRef.current = [];
  }
  
  function commitDocument(nextDocument: AvatarDocument) {
    // Don't create an action if nothing actually changed.
    if (JSON.stringify(nextDocument) === JSON.stringify(document)) {
      return;
    }
  
    recordUndoSnapshot();
    onChange(nextDocument);
  }
  
  function undoArtwork() {
    const previousDocument = undoHistoryRef.current.pop();
  
    if (!previousDocument) return;
  
    redoHistoryRef.current = [
      ...redoHistoryRef.current,
      cloneDocument(document),
    ].slice(-5);
  
    cancelDrawing();
    dragRef.current = null;
    setSelectedShapeIds([]);
    selectionAnchorRef.current = null;
    setRenamingLayerId(null);
  
    onChange(previousDocument);
  }
  
  function redoArtwork() {
    const nextDocument = redoHistoryRef.current.pop();
  
    if (!nextDocument) return;
  
    undoHistoryRef.current = [
      ...undoHistoryRef.current,
      cloneDocument(document),
    ].slice(-5);
  
    cancelDrawing();
    dragRef.current = null;
    setSelectedShapeIds([]);
    selectionAnchorRef.current = null;
    setRenamingLayerId(null);
  
    onChange(nextDocument);
  }

  async function pickDrawingColor() {
    const EyeDropperConstructor = getEyeDropperConstructor();
  
    if (!EyeDropperConstructor) {
      setEyedropperMessage(
        "Screen color sampling is unavailable in this browser. Use the color swatch instead.",
      );
      return;
    }
  
    setIsPickingColor(true);
    setEyedropperMessage("Choose a color from the canvas. Escape cancels.");
  
    try {
      const result = await new EyeDropperConstructor().open();
  
      setDrawingColor(result.sRGBHex);
      setEyedropperMessage(``);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setEyedropperMessage("");
      } else {
        setEyedropperMessage(
          "Could not sample a color. Use the color swatch instead.",
        );
      }
    } finally {
      setIsPickingColor(false);
    }
  }

  function startMarquee(event: PointerEvent<HTMLDivElement>) {
    if (
      activeTool !== "select" ||
      !event.isPrimary ||
      event.button !== 0
    ) {
      return;
    }
  
    const target = event.target;
  
    // Preserve dragging directly on existing shapes.
    if (
      target instanceof Element &&
      target.closest(".avatar-shape-target")
    ) {
      return;
    }
  
    event.preventDefault();
  
    event.currentTarget
      .closest<HTMLElement>(".avatar-editor")
      ?.focus({ preventScroll: true });
  
    event.currentTarget.setPointerCapture(event.pointerId);
  
    const additive =
      event.shiftKey || event.ctrlKey || event.metaKey;
  
    const initialSelection = additive ? [...selectedShapeIds] : [];
    const start = getArtboardPoint(event);
  
    marqueeRef.current = {
      pointerId: event.pointerId,
      start,
      initialSelection,
      hasMoved: false,
    };
  
    setSelectedShapeIds(initialSelection);
  
    if (!additive) {
      selectionAnchorRef.current = null;
    }
  
    setSelectionRectangle({
      x: start.x,
      y: start.y,
      width: 0,
      height: 0,
    });
  }
  
  function updateMarquee(event: PointerEvent<HTMLDivElement>) {
    const marquee = marqueeRef.current;
  
    if (!marquee || marquee.pointerId !== event.pointerId) return;
  
    const end = getArtboardPoint(event);
  
    if (
      Math.abs(end.x - marquee.start.x) >= 2 ||
      Math.abs(end.y - marquee.start.y) >= 2
    ) {
      marquee.hasMoved = true;
    }
  
    if (!marquee.hasMoved) return;
  
    const rectangle: SelectionRectangle = {
      x: Math.min(marquee.start.x, end.x),
      y: Math.min(marquee.start.y, end.y),
      width: Math.abs(end.x - marquee.start.x),
      height: Math.abs(end.y - marquee.start.y),
    };
  
    const intersectingIds = getShapesInSelectionRectangle(
      document.shapes,
      rectangle,
    );
  
    setSelectionRectangle(rectangle);
  
    setSelectedShapeIds(
      Array.from(
        new Set([...marquee.initialSelection, ...intersectingIds]),
      ),
    );
  }
  
  function finishMarquee(event: PointerEvent<HTMLDivElement>) {
    if (marqueeRef.current?.pointerId !== event.pointerId) return;
  
    // Include the final pointer position.
    updateMarquee(event);
  
    marqueeRef.current = null;
    setSelectionRectangle(null);
  }
  
  function cancelMarquee(event: PointerEvent<HTMLDivElement>) {
    const marquee = marqueeRef.current;
  
    if (!marquee || marquee.pointerId !== event.pointerId) return;
  
    setSelectedShapeIds(marquee.initialSelection);
    marqueeRef.current = null;
    setSelectionRectangle(null);
  }

  return (
    <section
      className="avatar-editor"
      aria-labelledby="avatar-editor-title"
      tabIndex={0}
      onKeyDown={handleEditorKeyDown}
    >
      <header>
        <h2 id="avatar-editor-title">Create your avatar</h2>
        <p>
          Add a shape, then select it to edit. Drag to move, or use
          the position fields for precise control.
        </p>
      </header>

      <div className="avatar-editor-layout">
        <div className="avatar-canvas-panel">
          <div className="avatar-toolbar avatar-add-shapes">
            <button
              type="button"
              className="avatar-add-shape"
              aria-label="Select and move shapes"
              title="Select and move shapes"
              aria-pressed={activeTool === "select"}
              onClick={(event) => {
                chooseTool("select");

                event.currentTarget
                  .closest<HTMLElement>(".avatar-editor")
                  ?.focus({ preventScroll: true });
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M5 3v17l5-5 4 7 3-2-4-7h7z" />
              </svg>
            </button>

            {(["rectangle", "ellipse", "triangle"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className="avatar-add-shape"
                aria-label={`Draw ${kind}`}
                title={`Draw ${kind}`}
                aria-pressed={activeTool === kind}
                onClick={(event) => {
                  chooseTool(kind);

                  event.currentTarget
                    .closest<HTMLElement>(".avatar-editor")
                    ?.focus({ preventScroll: true });
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  {kind === "rectangle" && (
                    <rect x="4" y="5" width="16" height="14" rx="1" />
                  )}

                  {kind === "ellipse" && (
                    <ellipse cx="12" cy="12" rx="9" ry="7" />
                  )}

                  {kind === "triangle" && (
                    <polygon points="12,3 22,21 2,21" />
                  )}
                </svg>

                <span className="avatar-draw-badge" aria-hidden="true">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    focusable="false"
                  >
                    <path d="m16 3 5 5-12 12-6 1 1-6z" />
                    <path d="m14 5 5 5" />
                  </svg>
                </span>
              </button>
            ))}
            <div className="avatar-drawing-color-tools">
            <label className="avatar-drawing-color-label">
              <span className="avatar-visually-hidden">
                Color for new shapes
              </span>

              <input
                type="color"
                className="avatar-drawing-color-input"
                value={drawingColor}
                title="Color for new shapes"
                disabled={isPickingColor}
                onChange={(event) => {
                  setDrawingColor(event.target.value);
                  setEyedropperMessage("");
                }}
              />
            </label>

            <button
              type="button"
              className="avatar-add-shape"
              aria-label="Sample drawing color from the screen"
              title="Eyedropper: choose a color from the canvas"
              disabled={isPickingColor}
              onClick={() => {
                void pickDrawingColor();
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="m15 6 3 3" />
                <path d="m13 8-9 9v3h3l9-9" />
                <path d="m12 7 5 5" />
                <path d="m15 6 3-3a2.1 2.1 0 0 1 3 3l-3 3" />
              </svg>
            </button>
            <p className="avatar-eyedropper-status" role="status">
              {eyedropperMessage}
            </p>
          </div>
          </div>

          <div
            className="avatar-editing-canvas"
            style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
            onPointerDown={startMarquee}
            onPointerMove={updateMarquee}
            onPointerUp={finishMarquee}
            onPointerCancel={cancelMarquee}
            onLostPointerCapture={cancelMarquee}
          >
            <AvatarPreview
              document={{
                ...document,
                shapes: drawingPreview
                  ? [...document.shapes, drawingPreview]
                  : document.shapes,
              }}
              label="Preview of your custom avatar"
            />

            {referenceImage && (
              <img
                className="avatar-reference-image"
                src={referenceImage.dataUrl}
                alt=""
                draggable={false}
                style={{
                  left: referenceImage.x,
                  top: referenceImage.y,
                  width: referenceImage.width,
                  height: referenceImage.height,
                  opacity: referenceImage.opacity,
                }}
              />
            )}

            <div className="avatar-interaction-layer">
              {document.shapes.map((shape, index) => (
                <button
                  key={shape.id}
                  type="button"
                  tabIndex={-1}
                  className="avatar-shape-target"
                  aria-label={`Select ${shape.kind}, layer ${index + 1}`}
                  aria-pressed={selectedShapeIds.includes(shape.id)}
                  style={{
                    ...getShapeStyle(shape),
                    backgroundColor: "transparent",
                    opacity: 1,
                    filter: "none",
                    outline: "none",
                  }}
                  onClick={(event) => {
                    // Keyboard-generated clicks don't run the pointer handler.
                    event.currentTarget
                      .closest<HTMLElement>(".avatar-editor")
                      ?.focus({ preventScroll: true });
                    if (event.detail === 0) {
                      selectShape(
                        shape.id,
                        event.ctrlKey || event.metaKey || event.shiftKey,
                      );
                    }
                  }}
                  onPointerDown={(event) => startDrag(event, shape)}
                  onPointerMove={continueDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onLostPointerCapture={endDrag}
                />
              ))}
            </div>

            {activeTool === "select" && selectionPath !== "" && (
              <svg
                className="avatar-selection-overlay"
                viewBox={`0 0 ${AVATAR_SIZE} ${AVATAR_SIZE}`}
                aria-hidden="true"
                focusable="false"
                style={{
                  opacity: isSelectionOutlineHidden ? 0 : 0.5,
                }}
              >
                <path
                  d={selectionPath}
                  className="avatar-selection-edge-background"
                />

                <path
                  d={selectionPath}
                  className="avatar-selection-edge"
                />
              </svg>
            )}

            {activeTool !== "select" && (
              <div
                className="avatar-drawing-surface"
                onPointerDown={handleDrawingPointerDown}
                onPointerMove={handleDrawingPointerMove}
                onPointerUp={handleDrawingPointerUp}
                onPointerCancel={() => {
                  drawingGestureRef.current = null;
                  setDrawingPreview(null);
                }}
                onLostPointerCapture={() => {
                  drawingGestureRef.current = null;
                  setDrawingPreview(null);
                }}
              >
                {triangleClicks.map((point, index) => (
                  <span
                    key={index}
                    className="avatar-triangle-point"
                    style={{
                      left: `${(point.x / AVATAR_SIZE) * 100}%`,
                      top: `${(point.y / AVATAR_SIZE) * 100}%`,
                    }}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                ))}
              </div>
            )}
            {activeTool === "select" && selectionRectangle && (
              <div
                className="avatar-marquee"
                aria-hidden="true"
                style={{
                  left: selectionRectangle.x,
                  top: selectionRectangle.y,
                  width: selectionRectangle.width,
                  height: selectionRectangle.height,
                }}
              />
            )}
          </div>
          <p className="avatar-selection-help" role="status">
            {drawingMessage ||
              (activeTool === "triangle"
                ? `Click triangle point ${triangleClicks.length + 1} of 3. Press Escape to cancel.`
                : activeTool === "select"
                  ? "Select a shape to move or edit it."
                  : `Drag on the artboard to draw a ${activeTool}. Press Escape to cancel.`)}
          </p>

          <label className="avatar-field">
            Background color
            <input
              type="color"
              value={document.backgroundColor}
              onChange={(event) =>
                commitDocument({
                  ...document,
                  backgroundColor: event.target.value,
                })
              }
            />
          </label>

          <div className="avatar-toolbar">
            <button
              type="button"
              onClick={() => setSaveMessage(onSave())}
            >
              Save and use avatar
            </button>
          </div>

          <p role="status">{saveMessage}</p>
        </div>

        <section
          className="avatar-properties-panel"
          aria-labelledby="avatar-properties-title"
        >
          <h3 id="avatar-properties-title">Properties</h3>

          {selectedShapes.length === 0 ? (
            <p className="avatar-selection-help">
              Select one or more shapes to edit their properties.
            </p>
          ) : (
            <>
              {selectedShapes.length > 1 && (
                <p className="avatar-selection-help">
                  {selectedShapes.length} shapes selected. Color changes
                  apply to all selected shapes. Select one shape to edit
                  its position, dimensions, and rotation.
                </p>
              )}

              {selectedShape && (
                <fieldset className="avatar-properties">
                  <legend>
                    {selectedShape.kind === "triangle"
                      ? "Triangle points"
                      : "Shape geometry"}
                  </legend>

                  {selectedShape.kind === "triangle" ? (
                    <>
                      <p className="avatar-selection-help">
                        Coordinates are artboard pixels before rotation.
                      </p>

                      <div className="avatar-property-grid">
                        {getTrianglePoints(selectedShape).map((point, index) => (
                          <div className="avatar-triangle-point-fields" key={index}>
                            <h4>Point {index + 1}</h4>

                            <div className="avatar-property-grid">
                              {(["x", "y"] as const).map((axis) => {
                                const coordinate =
                                  axis === "x"
                                    ? selectedShape.x +
                                      (point.x / 100) * selectedShape.width
                                    : selectedShape.y +
                                      (point.y / 100) * selectedShape.height;

                                return (
                                  <label className="avatar-field" key={axis}>
                                    {axis.toUpperCase()}
                                    <input
                                      type="number"
                                      step="1"
                                      aria-label={`Point ${index + 1} ${axis.toUpperCase()}`}
                                      value={Number(coordinate.toFixed(2))}
                                      onChange={(event) =>
                                        updateTrianglePoint(
                                          index,
                                          axis,
                                          event.target.valueAsNumber,
                                        )
                                      }
                                    />
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>

                      <label className="avatar-field">
                        Rotation (degrees)
                        <input
                          type="number"
                          step="1"
                          value={selectedShape.rotation}
                          onChange={(event) =>
                            updateNumber("rotation", event.target.valueAsNumber)
                          }
                        />
                      </label>

                      <p className="avatar-property-error" role="alert">
                        {propertyError}
                      </p>
                    </>
                  ) : (
                    <div className="avatar-property-grid">
                      {(
                        [
                          ["x", "Horizontal position"],
                          ["y", "Vertical position"],
                          ["width", "Width"],
                          ["height", "Height"],
                          ["rotation", "Rotation (degrees)"],
                        ] as const
                      ).map(([field, label]) => (
                        <label className="avatar-field" key={field}>
                          {label}
                          <input
                            type="number"
                            step="1"
                            min={
                              field === "width" || field === "height"
                                ? 1
                                : undefined
                            }
                            value={selectedShape[field]}
                            onChange={(event) =>
                              updateNumber(field, event.target.valueAsNumber)
                            }
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
              )}

              <div className="avatar-appearance-fields">
                <label className="avatar-field avatar-color-field">
                  Shape color
                  <input
                    type="color"
                    value={selectedShapes[0].fill}
                    onChange={(event) =>
                      updateSelectedColor(event.target.value)
                    }
                  />
                </label>

                <label className="avatar-field">
                  Opacity (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={Math.round((selectedShapes[0].opacity ?? 1) * 100)}
                    onChange={(event) =>
                      updateSelectedOpacity(event.target.valueAsNumber)
                    }
                  />
                </label>
                <label className="avatar-field">
                  Edge blur (px)
                  <input
                    type="number"
                    min="0"
                    max="32"
                    step="0.5"
                    value={selectedShapes[0].blur ?? 0}
                    onChange={(event) =>
                      updateSelectedBlur(event.target.valueAsNumber)
                    }
                  />
                </label>

                {selectedShapes.some(
                  (shape) =>
                    (shape.blur ?? 0) !== (selectedShapes[0].blur ?? 0),
                ) && (
                  <p className="avatar-selection-help">
                    Selected shapes have different blur values. Changing this
                    field applies the value to all selected shapes.
                  </p>
                )}
              </div>

              {selectedShapes.some(
                (shape) =>
                  (shape.opacity ?? 1) !== (selectedShapes[0].opacity ?? 1),
              ) && (
                <p className="avatar-selection-help">
                  Selected shapes have different opacities. The field shows the
                  first selected shape’s opacity; changing it applies the value
                  to all selected shapes.
                </p>
              )}

              {selectedShapes.some(
                (shape) => shape.fill !== selectedShapes[0].fill,
              ) && (
                  <p className="avatar-selection-help">
                    Selected shapes have different colors. Choosing a color
                    applies it to all selected shapes.
                  </p>
                )}

              <div className="avatar-toolbar avatar-properties-actions">
                <button
                  type="button"
                  onClick={deleteSelectedShape}
                >
                  Delete selected
                </button>
              </div>
            </>
          )}
        </section>

        <div className="avatar-controls">
          <div className="avatar-layers-heading">
            <h3>Layers</h3>

            <button type="button" onClick={addLayer}>
              Add layer
            </button>
          </div>

          <p>
            New shapes are added to the active layer. Later layers appear
            in front of earlier layers.
          </p>

          <div className="avatar-reference-controls">
            <label className="avatar-field">
              {referenceImage ? "Replace reference image" : "Upload reference image"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={isLoadingReference}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";

                  if (file) {
                    void uploadReference(file);
                  }
                }}
              />
            </label>

            <p className="avatar-selection-help">
              Maximum 5 MiB. References are editor-only and are not included
              in your saved avatar.
            </p>

            <p role="status">
              {isLoadingReference ? "Loading reference image…" : ""}
            </p>

            <p className="avatar-reference-error" role="alert">
              {referenceError}
            </p>

            {referenceImage && (
              <section
                className="avatar-layer-group avatar-reference-layer"
                aria-labelledby="reference-layer-title"
              >
                <div className="avatar-layer-header">
                  <h4 id="reference-layer-title">Reference image</h4>

                  <button
                    type="button"
                    onClick={() => setReferenceImage(null)}
                  >
                    Delete reference
                  </button>
                </div>

                <label className="avatar-field">
                  Opacity: {Math.round(referenceImage.opacity * 100)}%
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={Math.round(referenceImage.opacity * 100)}
                    onChange={(event) =>
                      updateReference({
                        opacity: Number(event.target.value) / 100,
                      })
                    }
                  />
                </label>

                <div className="avatar-property-grid">
                  {(
                    [
                      ["x", "Horizontal position"],
                      ["y", "Vertical position"],
                      ["width", "Width"],
                      ["height", "Height"],
                    ] as const
                  ).map(([field, label]) => (
                    <label className="avatar-field" key={field}>
                      {label}
                      <input
                        type="number"
                        step="1"
                        min={
                          field === "width" || field === "height"
                            ? 1
                            : undefined
                        }
                        value={Math.round(referenceImage[field])}
                        onChange={(event) => {
                          const value = event.target.valueAsNumber;

                          if (!Number.isFinite(value)) return;

                          updateReference({
                            [field]:
                              field === "width" || field === "height"
                                ? Math.max(1, value)
                                : value,
                          });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="avatar-layer-groups">
            {layers.map((layer) => {
              const layerShapes = document.shapes.filter(
                (shape) => shape.layerId === layer.id,
              );

              return (
                <section
                  key={layer.id}
                  className={`avatar-layer-group ${layer.id === resolvedActiveLayerId ? "is-active" : ""
                    } ${draggedGroupId && draggedGroupId !== layer.id
                      ? "is-layer-drop-target"
                      : ""
                    }`}
                  aria-label={layer.name}
                  onDragOver={(event) => {
                    if (!draggedGroupId) return;

                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                  }}
                  onDrop={(event) => {
                    if (!draggedGroupId) return;

                    event.preventDefault();
                    event.stopPropagation();

                    reorderLayerGroups(draggedGroupId, layer.id);
                    setDraggedGroupId(null);
                  }}
                >
                  <div className="avatar-layer-header">
                    {renamingLayerId === layer.id ? (
                      <input
                        className="avatar-layer-name-input"
                        type="text"
                        aria-label="Layer name"
                        value={layerNameDraft}
                        maxLength={40}
                        autoFocus
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) =>
                          setLayerNameDraft(event.target.value)
                        }
                        onBlur={finishRenamingLayer}
                        onKeyDown={(event) => {
                          // Don't trigger editor shortcuts while renaming.
                          event.stopPropagation();

                          if (event.key === "Enter") {
                            event.preventDefault();
                            finishRenamingLayer();
                          }

                          if (event.key === "Escape") {
                            event.preventDefault();
                            setRenamingLayerId(null);
                          }
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        className="avatar-layer-name"
                        draggable
                        aria-pressed={layer.id === resolvedActiveLayerId}
                        onClick={() => setActiveLayerId(layer.id)}
                        onDoubleClick={() => startRenamingLayer(layer.id)}
                        onDragStart={(event) => {
                          setDraggedGroupId(layer.id);
                          setDraggedLayerId(null);

                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", layer.id);
                        }}
                        onDragEnd={() => setDraggedGroupId(null)}
                        onKeyDown={(event) => {
                          if (event.key === "F2") {
                            event.preventDefault();
                            event.stopPropagation();
                            startRenamingLayer(layer.id);
                          }
                        }}
                      >
                        {layer.name}
                      </button>
                    )}

                    {layers.length > 1 && (
                      <button
                        type="button"
                        className="avatar-layer-delete-button"
                        aria-label={`Delete ${layer.name}`}
                        title={`Delete ${layer.name}`}
                        onClick={() => deleteLayerGroup(layer.id)}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path d="M3 6h18" />
                          <path d="M9 6V4h6v2" />
                          <path d="M5 6l1 14h12l1-14" />
                          <path d="M10 10v6M14 10v6" />
                        </svg>
                      </button>
                    )}
                  </div>

                  {layerShapes.length === 0 ? (
                    <p className="avatar-empty-layer">No shapes in this layer.</p>
                  ) : (
                    <ul className="avatar-layer-list">
                      {layerShapes.map((shape, index) => (
                        <li
                          key={shape.id}
                          className={
                            draggedLayerId && draggedLayerId !== shape.id
                              ? "avatar-layer-drop-target"
                              : undefined
                          }
                          onDragOver={(event) => {
                            if (!draggedLayerId) return;

                            event.preventDefault();
                            event.dataTransfer.dropEffect = "move";
                          }}
                          onDrop={(event) => {
                            // Let whole-layer drops bubble up to the layer section.
                            if (!draggedLayerId) return;

                            event.preventDefault();
                            event.stopPropagation();

                            reorderLayers(draggedLayerId, shape.id);
                            setDraggedLayerId(null);
                          }}
                        >
                          <button
                            type="button"
                            className="avatar-layer-select"
                            draggable
                            aria-pressed={selectedShapeIds.includes(shape.id)}
                            onClick={(event) => {
                              setActiveLayerId(layer.id);
                            
                              selectShape(
                                shape.id,
                                event.ctrlKey || event.metaKey || event.shiftKey,
                                event.shiftKey,
                              );
                            }}
                            onDragStart={(event) => {
                              setDraggedGroupId(null);
                              setDraggedLayerId(shape.id);
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", shape.id);
                            }}
                            onDragEnd={() => setDraggedLayerId(null)}
                          >
                            {shape.kind.charAt(0).toUpperCase() +
                              shape.kind.slice(1)}{" "}
                            {shape.labelNumber ?? index + 1}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          <p className="avatar-selection-help">
            Ctrl-click, Command-click, or Shift-click to toggle shape
            selection. Drag shapes within a layer to reorder them.
            Drag layer headers to reorder whole layers. Double-click a
            layer name, or focus it and press F2, to rename it.
          </p>

          <div className="avatar-toolbar">
            <button
              type="button"
              disabled={document.shapes.length === 0}
              onClick={() =>
                setSelectedShapeIds(document.shapes.map((shape) => shape.id))
              }
            >
              Select all
            </button>

            <button
              type="button"
              disabled={selectedShapeIds.length === 0}
              onClick={() => setSelectedShapeIds([])}
            >
              Deselect all
            </button>
          </div>

        </div>
      </div>
      {import.meta.env.DEV && (
        <details className="avatar-file-panel">
          <summary>Import and export editable artwork</summary>

          <div className="avatar-file-controls">
            <label className="avatar-field">
              Export filename
              <input
                type="text"
                value={exportName}
                maxLength={80}
                onChange={(event) => setExportName(event.target.value)}
                placeholder="mara-default"
              />
            </label>

            <div className="avatar-toolbar">
              <button
                type="button"
                onClick={exportAvatar}
                disabled={isImportingAvatar}
              >
                Export avatar JSON
              </button>
            </div>

            <label className="avatar-field">
              Import avatar JSON
              <input
                type="file"
                accept=".json,application/json"
                disabled={isImportingAvatar}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";

                  if (file) {
                    void importAvatar(file);
                  }
                }}
              />
            </label>

            <p className="avatar-selection-help">
              JSON preserves editable shapes and layers. Reference images
              are excluded. Importing replaces the draft, not your saved profile.
            </p>

            <p role="status">
              {isImportingAvatar ? "Reading avatar file…" : avatarFileMessage}
            </p>
          </div>
        </details>
      )}

      <details className="avatar-css-panel">
        <summary>Generated CSS — read-only</summary>
        <label className="avatar-field">
          Stylesheet for the current artwork
          <textarea
            readOnly
            spellCheck={false}
            value={generateAvatarCSS(document)}
          />
        </label>
      </details>
      <details className="avatar-css-panel">
        <summary>Compact CSS — read-only</summary>

        <label className="avatar-field">
          Compact stylesheet
          <textarea
            className="avatar-compact-css"
            readOnly
            spellCheck={false}
            value={generateCompactAvatarCSS(document)}
          />
        </label>
      </details>
    </section>
  );
}

export default AvatarEditor;