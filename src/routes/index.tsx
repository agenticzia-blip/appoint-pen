import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { AnnotationTextBox } from "@/components/AnnotationTextBox";
import { PreviewTrayMenu } from "@/components/PreviewTrayMenu";
import { PenSettings } from "@/components/PenSettings";
import {
  INITIAL_STATE,
  addStroke,
  addTextAnnotation,
  clearAnnotations,
  enterTextMode,
  exitDrawingMode,
  removeTextAnnotation,
  strokeLength,
  toggleDrawingMode,
  undoLastAnnotation,
  updateTextAnnotation,
  type AnnotationState,
  type Point,
  type Stroke,
  type TextAnnotation,
} from "@/lib/annotations";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Inkveil — Minimalist Desktop Screen Pen" },
      {
        name: "description",
        content:
          "Zero-bar desktop screen annotation pen with Windows system tray controls, drawing mode, and movable text notes.",
      },
      { property: "og:title", content: "Inkveil — Minimalist Desktop Screen Pen" },
      {
        property: "og:description",
        content:
          "Zero-bar desktop screen annotation pen with Windows system tray controls, drawing mode, and movable text notes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function buildPenCursor(hex: string): string {
  const encoded = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M3 21l3.5-1L19.5 7a2.1 2.1 0 0 0-3-3L3.5 17 3 21z" fill="${hex}" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
  );
  return `url("data:image/svg+xml,${encoded}") 3 21, crosshair`;
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const { points, color, width } = stroke;
  if (points.length === 0) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  if (stroke.style === "highlighter") {
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(width * 3, 12);
  }
  if (stroke.style === "dashed") ctx.setLineDash([width * 2, width * 2]);

  if (stroke.shape && points.length > 1) {
    const start = points[0]!;
    const end = points[points.length - 1]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    ctx.beginPath();
    if (stroke.shape === "rectangle") ctx.rect(start.x, start.y, dx, dy);
    else if (stroke.shape === "ellipse") {
      ctx.ellipse(start.x + dx / 2, start.y + dy / 2, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      if (stroke.shape === "arrow") {
        const angle = Math.atan2(dy, dx);
        const size = Math.min(Math.hypot(dx, dy), Math.max(12, width * 3));
        ctx.moveTo(end.x - size * Math.cos(angle - Math.PI / 6), end.y - size * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(end.x, end.y);
        ctx.lineTo(end.x - size * Math.cos(angle + Math.PI / 6), end.y - size * Math.sin(angle + Math.PI / 6));
      }
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (points.length === 1) {
    const p = points[0]!;
    ctx.beginPath();
    ctx.arc(p.x, p.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i]!;
    const next = points[i + 1]!;
    ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
  }
  const last = points[points.length - 1]!;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function Index() {
  const [state, setState] = useState<AnnotationState>(INITIAL_STATE);
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);
  const [focusTextId, setFocusTextId] = useState<string | null>(null);
  const [isElectron, setIsElectron] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const heldShape = useRef<Stroke["shape"]>(undefined);
  const pointerPosition = useRef({ x: 100, y: 100 });
  const modeRef = useRef(state.mode);
  modeRef.current = state.mode;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const idCounter = useRef(0);

  const nextId = useCallback((prefix: string) => {
    idCounter.current += 1;
    return `${prefix}-${Date.now()}-${idCounter.current}`;
  }, []);

  // Detect Electron overlay bridge after hydration
  useEffect(() => {
    const bridge = window.electronOverlay;
    if (!bridge) return;
    setIsElectron(true);
    document.documentElement.classList.add("electron-overlay");

    const unsubscribe = bridge.onCommand((cmd) => {
      if (cmd.type === "undo" && document.activeElement instanceof HTMLTextAreaElement) {
        document.execCommand("undo");
        return;
      }
      if (cmd.type === "toggle-settings") {
        setSettingsOpen((open) => !open);
        return;
      }
      if (cmd.type === "enter-text") {
        const position = cmd.x !== undefined && cmd.y !== undefined ? { x: cmd.x, y: cmd.y } : pointerPosition.current;
        const id = nextId("text");
        setFocusTextId(id);
        setState((prev) => addTextAnnotation(enterTextMode(prev), position.x, position.y, id));
        return;
      }
      setState((prev) => {
        switch (cmd.type) {
          case "toggle-draw":
            return toggleDrawingMode(prev);
          case "undo":
            return undoLastAnnotation(prev);
          case "clear":
            return clearAnnotations(prev);
          case "set-color":
            return { ...prev, color: cmd.color };
          case "set-width":
            return { ...prev, strokeWidth: cmd.width };
        }
      });
    });

    // Tell Electron the React command listener is attached. Startup hotkeys can
    // otherwise race the first page load and disappear until the next press.
    bridge.ready();

    return () => {
      unsubscribe();
      document.documentElement.classList.remove("electron-overlay");
    };
  }, []);

  // Sync interactive click-through & tray state with Electron
  useEffect(() => {
    const bridge = window.electronOverlay;
    if (!bridge) return;
    bridge.setInteractive(state.mode !== "idle" || settingsOpen);
    bridge.syncState({
      mode: state.mode,
      color: state.color,
      strokeWidth: state.strokeWidth,
      hasItems: state.items.length > 0,
      settingsOpen,
    });
  }, [state.mode, state.color, state.strokeWidth, state.items.length, settingsOpen]);

  // Global keyboard shortcuts: Ctrl+Shift+P, Ctrl+T, Ctrl+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && modeRef.current === "draw" && !(target instanceof HTMLTextAreaElement) && !(target instanceof HTMLInputElement)) {
        const shapes: Record<string, NonNullable<Stroke["shape"]>> = { a: "arrow", r: "rectangle", e: "ellipse", l: "line" };
        if (shapes[e.key.toLowerCase()]) {
          heldShape.current = shapes[e.key.toLowerCase()];
          e.preventDefault();
          return;
        }
      }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (e.shiftKey && key === "p") {
        e.preventDefault();
        setState(toggleDrawingMode);
        return;
      }

      if (!e.shiftKey && key === "t") {
        e.preventDefault();
        const id = nextId("text");
        setFocusTextId(id);
        setState((prev) => addTextAnnotation(enterTextMode(prev), pointerPosition.current.x, pointerPosition.current.y, id));
        return;
      }

      if (!e.shiftKey && key === "z") {
        const active = document.activeElement;
        if (active instanceof HTMLTextAreaElement) {
          return;
        }
        e.preventDefault();
        setState(undoLastAnnotation);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (["a", "r", "e", "l"].includes(e.key.toLowerCase())) heldShape.current = undefined;
    };
    const onBlur = () => { heldShape.current = undefined; };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [nextId]);

  // Render strokes on HiDPI canvas
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const item of state.items) {
      if (item.kind === "stroke") drawStroke(ctx, item);
    }
    if (activeStroke) {
      drawStroke(ctx, activeStroke);
    }
  }, [state.items, activeStroke]);

  useEffect(() => {
    redraw();
    window.addEventListener("resize", redraw);
    return () => window.removeEventListener("resize", redraw);
  }, [redraw]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;

    if (state.mode === "text") {
      setState(exitDrawingMode);
      setFocusTextId(null);
      return;
    }

    if (state.mode !== "draw") return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const point: Point = { x: e.clientX, y: e.clientY };
    const stroke: Stroke = {
      id: nextId("stroke"),
      kind: "stroke",
      points: [point],
      color: state.color,
      width: state.strokeWidth,
      ...(heldShape.current ? { shape: heldShape.current } : {}),
      style: state.penStyle,
    };
    activeStrokeRef.current = stroke;
    setActiveStroke(stroke);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    pointerPosition.current = { x: e.clientX, y: e.clientY };
    const current = activeStrokeRef.current;
    if (!current || state.mode !== "draw") return;
    const next: Stroke = {
      ...current,
      points: [...current.points, { x: e.clientX, y: e.clientY }],
    };
    activeStrokeRef.current = next;
    setActiveStroke(next);
  };

  const finishStroke = () => {
    const current = activeStrokeRef.current;
    if (!current) return;
    activeStrokeRef.current = null;
    setActiveStroke(null);
    setState((prev) => addStroke(prev, current));
  };

  const handleDoubleClick = () => {
    if (state.mode !== "draw") return;
    activeStrokeRef.current = null;
    setActiveStroke(null);
    // Exit Drawing Mode (removes pen) while keeping drawn lines & text on screen.
    // Strip any accidental tiny tap-dot created by the double-click itself.
    setState((prev) => {
      let items = prev.items;
      for (let i = 0; i < 2; i++) {
        const tail = items[items.length - 1];
        if (tail && tail.kind === "stroke" && strokeLength(tail.points) < 6) {
          items = items.slice(0, -1);
        }
      }
      return exitDrawingMode({ ...prev, items });
    });
  };

  const textBoxes = state.items.filter((i): i is TextAnnotation => i.kind === "text");
  const interactive = state.mode !== "idle";
  const cursorStyle =
    state.mode === "draw"
      ? buildPenCursor(state.color)
      : state.mode === "text"
        ? "text"
        : "default";

  return (
    <main
      aria-label="Inkveil annotation overlay"
      style={{ cursor: cursorStyle }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      onDoubleClick={handleDoubleClick}
      className={`relative h-screen w-screen overflow-hidden select-none ${
        isElectron ? "bg-transparent" : "preview-backdrop"
      }`}
    >
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 h-full w-full" />

      {settingsOpen && (
        <PenSettings
          color={state.color} width={state.strokeWidth} style={state.penStyle}
          onColor={(color) => setState((prev) => ({ ...prev, color }))}
          onWidth={(strokeWidth) => setState((prev) => ({ ...prev, strokeWidth }))}
          onStyle={(penStyle) => setState((prev) => ({ ...prev, penStyle }))}
          onEditText={() => {
            setSettingsOpen(false);
            setFocusTextId(null);
            setState(enterTextMode);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {textBoxes.map((box) => (
        <AnnotationTextBox
          key={box.id}
          box={box}
          interactive={interactive}
          autoFocus={focusTextId === box.id}
          onChange={(id, patch) => setState((prev) => updateTextAnnotation(prev, id, patch))}
          onRemove={(id) => setState((prev) => removeTextAnnotation(prev, id))}
        />
      ))}

      {!isElectron && state.items.length === 0 && state.mode === "idle" && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center px-6">
          <div className="max-w-sm text-center">
            <h1 className="text-lg font-medium tracking-tight text-foreground">Inkveil</h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              <span className="kbd-key">Ctrl+Shift+P</span> draw ·{" "}
              <span className="kbd-key">Double-click</span> hide pen ·{" "}
              <span className="kbd-key">Ctrl+T</span> text ·{" "}
              <span className="kbd-key">Ctrl+Z</span> undo
            </p>
          </div>
        </div>
      )}

      {!isElectron && (
        <PreviewTrayMenu
          mode={state.mode}
          color={state.color}
          strokeWidth={state.strokeWidth}
          hasItems={state.items.length > 0}
          onToggleDraw={() => setState(toggleDrawingMode)}
          onEnterText={() => setState(enterTextMode)}
          onSelectColor={(color) => setState((prev) => ({ ...prev, color }))}
          onSelectWidth={(strokeWidth) => setState((prev) => ({ ...prev, strokeWidth }))}
          onUndo={() => setState(undoLastAnnotation)}
          onClear={() => setState(clearAnnotations)}
        />
      )}
    </main>
  );
}
