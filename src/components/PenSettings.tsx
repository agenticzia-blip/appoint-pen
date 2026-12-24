import { INK_COLORS, PEN_SIZES, type AnnotationState } from "@/lib/annotations";

interface PenSettingsProps {
  color: string;
  width: number;
  style: AnnotationState["penStyle"];
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onStyle: (style: AnnotationState["penStyle"]) => void;
  onEditText: () => void;
  onClose: () => void;
}

export function PenSettings({ color, width, style, onColor, onWidth, onStyle, onEditText, onClose }: PenSettingsProps) {
  return (
    <section
      aria-label="Pen settings"
      className="fixed right-5 top-5 z-50 w-72 rounded-2xl border border-white/15 bg-slate-950/95 p-4 text-sm text-white shadow-2xl"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <header className="mb-4 flex items-center justify-between">
        <strong className="text-base">Inkveil pen</strong>
        <button type="button" aria-label="Close settings" onClick={onClose} className="rounded px-2 py-1 hover:bg-white/10">✕</button>
      </header>
      <p className="mb-2 text-xs text-slate-300">Color</p>
      <div className="mb-4 grid grid-cols-7 gap-2">
        {INK_COLORS.map((item) => (
          <button key={item.id} type="button" aria-label={item.label} aria-pressed={color === item.hex}
            onClick={() => onColor(item.hex)} style={{ backgroundColor: item.hex }}
            className={`h-7 w-7 rounded-full border border-white/30 ${color === item.hex ? "ring-2 ring-white ring-offset-2 ring-offset-slate-950" : ""}`} />
        ))}
      </div>
      <label className="mb-4 block text-xs text-slate-300">
        Custom color
        <input type="color" value={color} onChange={(event) => onColor(event.target.value)} className="ml-3 h-7 w-12 cursor-pointer" />
      </label>
      <p className="mb-2 text-xs text-slate-300">Width</p>
      <div className="mb-4 flex gap-1">
        {PEN_SIZES.map((size) => (
          <button key={size.id} type="button" onClick={() => onWidth(size.width)}
            className={`flex-1 rounded-lg px-2 py-2 ${width === size.width ? "bg-white/20" : "bg-white/5 hover:bg-white/10"}`}>{size.label}</button>
        ))}
      </div>
      <p className="mb-2 text-xs text-slate-300">Pen style</p>
      <div className="flex gap-1">
        {(["solid", "highlighter", "dashed"] as const).map((option) => (
          <button key={option} type="button" onClick={() => onStyle(option)}
            className={`flex-1 rounded-lg px-1 py-2 capitalize ${style === option ? "bg-white/20" : "bg-white/5 hover:bg-white/10"}`}>{option}</button>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-300">Hold A for an arrow, R for a rectangle, E for an ellipse or L for a line while drawing. Hold Ctrl to use the app beneath the pen.</p>
      <button type="button" onClick={onEditText} className="mt-3 w-full rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20">Move or edit text</button>
    </section>
  );
}
