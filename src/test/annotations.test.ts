import { describe, expect, it } from "vitest";
import {
  INITIAL_STATE,
  addStroke,
  addTextAnnotation,
  enterTextMode,
  exitDrawingMode,
  removeTextAnnotation,
  toggleDrawingMode,
  undoLastAnnotation,
  updateTextAnnotation,
  type Stroke,
} from "@/lib/annotations";

const sampleStroke: Stroke = {
  id: "s-1",
  kind: "stroke",
  points: [
    { x: 10, y: 10 },
    { x: 60, y: 40 },
  ],
  color: "#E53935",
  width: 4.5,
};

describe("Inkveil annotation commands", () => {
  it("toggles drawing mode ON and OFF (Ctrl+Shift+P)", () => {
    const on = toggleDrawingMode(INITIAL_STATE);
    expect(on.mode).toBe("draw");
    const off = toggleDrawingMode(on);
    expect(off.mode).toBe("idle");
  });

  it("exits drawing mode on double-click while keeping drawn strokes and text", () => {
    let state = toggleDrawingMode(INITIAL_STATE);
    state = addStroke(state, sampleStroke);
    state = addTextAnnotation(state, 100, 120, "t-1");
    const exited = exitDrawingMode(state);
    expect(exited.mode).toBe("idle");
    expect(exited.items).toHaveLength(2);
  });

  it("enters text mode (Ctrl+T), moves, resizes, and removes text boxes", () => {
    let state = enterTextMode(INITIAL_STATE);
    expect(state.mode).toBe("text");
    state = addTextAnnotation(state, 50, 80, "t-1");
    state = updateTextAnnotation(state, "t-1", { x: 200, y: 240, width: 320, height: 110, text: "Check this" });
    expect(state.items[0]).toMatchObject({ x: 200, y: 240, width: 320, height: 110, text: "Check this" });
    state = removeTextAnnotation(state, "t-1");
    expect(state.items).toHaveLength(0);
  });

  it("undoes the last stroke or text box (Ctrl+Z) even after exiting drawing mode", () => {
    let state = toggleDrawingMode(INITIAL_STATE);
    state = addStroke(state, sampleStroke);
    state = addTextAnnotation(state, 90, 90, "t-1");
    state = exitDrawingMode(state);
    expect(state.mode).toBe("idle");

    state = undoLastAnnotation(state);
    expect(state.items).toHaveLength(1);
    expect(state.items[0]?.kind).toBe("stroke");

    state = undoLastAnnotation(state);
    expect(state.items).toHaveLength(0);
  });
});