export type OverlayMode = "idle" | "draw" | "text";

export interface InkColor {
  id: string;
  label: string;
  hex: string;
}

export interface PenSize {
  id: string;
  label: string;
  width: number;
}

export const INK_COLORS: readonly InkColor[] = [
  { id: "crimson", label: "Crimson", hex: "#E53935" },
  { id: "cobalt", label: "Cobalt", hex: "#2563EB" },
  { id: "emerald", label: "Emerald", hex: "#10B981" },
  { id: "amber", label: "Amber", hex: "#F59E0B" },
  { id: "charcoal", label: "Charcoal", hex: "#1E293B" },
  { id: "white", label: "White", hex: "#FFFFFF" },
  { id: "orange", label: "Orange", hex: "#F97316" },
  { id: "yellow", label: "Yellow", hex: "#FACC15" },
  { id: "lime", label: "Lime", hex: "#84CC16" },
  { id: "teal", label: "Teal", hex: "#14B8A6" },
  { id: "sky", label: "Sky", hex: "#38BDF8" },
  { id: "violet", label: "Violet", hex: "#8B5CF6" },
  { id: "pink", label: "Pink", hex: "#EC4899" },
  { id: "black", label: "Black", hex: "#000000" },
] as const;

export const PEN_SIZES: readonly PenSize[] = [
  { id: "fine", label: "Fine", width: 2.5 },
  { id: "medium", label: "Medium", width: 4.5 },
  { id: "bold", label: "Bold", width: 8 },
] as const;

export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  id: string;
  kind: "stroke";
  points: Point[];
  color: string;
  width: number;
  shape?: "arrow" | "rectangle" | "ellipse" | "line";
  style?: "solid" | "highlighter" | "dashed";
}

export interface TextAnnotation {
  id: string;
  kind: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: string;
}

export type AnnotationItem = Stroke | TextAnnotation;

export interface AnnotationState {
  mode: OverlayMode;
  color: string;
  strokeWidth: number;
  penStyle: "solid" | "highlighter" | "dashed";
  items: AnnotationItem[];
}

export const INITIAL_STATE: AnnotationState = {
  mode: "idle",
  color: INK_COLORS[0]!.hex,
  strokeWidth: PEN_SIZES[1]!.width,
  penStyle: "solid",
  items: [],
};

export function toggleDrawingMode(state: AnnotationState): AnnotationState {
  return {
    ...state,
    mode: state.mode === "draw" ? "idle" : "draw",
  };
}

export function exitDrawingMode(state: AnnotationState): AnnotationState {
  if (state.mode === "idle") return state;
  return { ...state, mode: "idle" };
}

export function enterTextMode(state: AnnotationState): AnnotationState {
  return { ...state, mode: "text" };
}

export function undoLastAnnotation(state: AnnotationState): AnnotationState {
  if (state.items.length === 0) return state;
  return { ...state, items: state.items.slice(0, -1) };
}

export function clearAnnotations(state: AnnotationState): AnnotationState {
  return { ...state, items: [] };
}

export function addStroke(state: AnnotationState, stroke: Stroke): AnnotationState {
  return { ...state, items: [...state.items, stroke] };
}

export function addTextAnnotation(
  state: AnnotationState,
  x: number,
  y: number,
  id: string,
): AnnotationState {
  const box: TextAnnotation = {
    id,
    kind: "text",
    x,
    y,
    width: 220,
    height: 76,
    text: "",
    color: state.color,
  };
  return { ...state, items: [...state.items, box] };
}

export function updateTextAnnotation(
  state: AnnotationState,
  id: string,
  patch: Partial<Pick<TextAnnotation, "x" | "y" | "width" | "height" | "text">>,
): AnnotationState {
  return {
    ...state,
    items: state.items.map((item) =>
      item.kind === "text" && item.id === id ? { ...item, ...patch } : item,
    ),
  };
}

export function removeTextAnnotation(state: AnnotationState, id: string): AnnotationState {
  return {
    ...state,
    items: state.items.filter((item) => item.id !== id),
  };
}

export function strokeLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    total += Math.hypot(curr.x - prev.x, curr.y - prev.y);
  }
  return total;
}

export type ElectronCommand =
  | { type: "toggle-draw" }
  | { type: "enter-text"; x?: number; y?: number }
  | { type: "toggle-settings" }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "set-color"; color: string }
  | { type: "set-width"; width: number };

export interface ElectronOverlayBridge {
  isElectron: true;
  ready: () => void;
  setInteractive: (interactive: boolean) => void;
  syncState: (state: { mode: OverlayMode; color: string; strokeWidth: number; hasItems: boolean; settingsOpen: boolean }) => void;
  onCommand: (handler: (cmd: ElectronCommand) => void) => () => void;
}

declare global {
  interface Window {
    electronOverlay?: ElectronOverlayBridge;
  }
}
