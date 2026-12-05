import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { EraserIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { useT } from "../providers/i18n-provider";
import { Button } from "./ui/button";

export interface SignaturePadProps {
  /** Base64 PNG data URL after each stroke, or null after Clear. */
  onChange: (dataUrl: string | null) => void;
  clearLabel?: string;
  ariaLabel?: string;
  className?: string;
}

/** Strokes are stored normalised (0..1) so a resize redraws the signature instead of losing or stretching it. */
type Point = { x: number; y: number };

/** The exported PNG is black ink on a transparent background: it prints on white paper and can be inverted for dark UIs. */
const EXPORT_INK = "#000000";

/** Paints normalised strokes onto a context already scaled to CSS pixels. */
function paint(ctx: CanvasRenderingContext2D, width: number, height: number, strokes: Point[][], ink: string) {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of strokes) {
    const [first, ...rest] = stroke;
    if (!first) continue;
    if (rest.length === 0) {
      ctx.beginPath();
      ctx.arc(first.x * width, first.y * height, 1.25, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(first.x * width, first.y * height);
    for (const p of rest) ctx.lineTo(p.x * width, p.y * height);
    ctx.stroke();
  }
}

/** On screen the pad follows the theme (field surface, foreground ink); the export is theme-independent. */
export function SignaturePad({ onChange, clearLabel, ariaLabel, className }: SignaturePadProps) {
  const { t } = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const drawing = useRef(false);
  const [signed, setSigned] = useState(false);

  /** Sizes the bitmap to CSS size x devicePixelRatio and replays every stroke in the current theme's ink. */
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint(ctx, width, height, strokes.current, getComputedStyle(canvas).color);
  }, []);

  /** Renders the strokes off-screen as black ink on transparent, independent of the theme. */
  const exportPng = (canvas: HTMLCanvasElement): string => {
    const { width, height } = canvas.getBoundingClientRect();
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return canvas.toDataURL("image/png");
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    paint(ctx, width, height, strokes.current, EXPORT_INK);
    return out.toDataURL("image/png");
  };

  // Repaint the ink when the theme class on <html> changes.
  useEffect(() => {
    const observer = new MutationObserver(redraw);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);
    redraw();
    return () => observer.disconnect();
  }, [redraw]);

  const point = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    strokes.current.push([point(event)]);
    redraw();
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const stroke = strokes.current.at(-1);
    if (!drawing.current || !stroke) return;
    const next = point(event);
    stroke.push(next);
    // Draw only the new segment; a full redraw per move would lag on large canvases.
    const ctx = event.currentTarget.getContext("2d");
    const { width, height } = event.currentTarget.getBoundingClientRect();
    const prev = stroke.at(-2);
    if (!ctx || !prev) return;
    ctx.beginPath();
    ctx.moveTo(prev.x * width, prev.y * height);
    ctx.lineTo(next.x * width, next.y * height);
    ctx.stroke();
  };

  const end = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setSigned(true);
    onChange(exportPng(event.currentTarget));
  };

  const clear = () => {
    strokes.current = [];
    drawing.current = false;
    redraw();
    setSigned(false);
    onChange(null);
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <canvas
        ref={canvasRef}
        aria-label={ariaLabel ?? t("signature.label")}
        data-signed={signed ? "true" : "false"}
        className="h-48 w-full touch-none border border-dashed border-input bg-field text-field-foreground"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <Button type="button" variant="outline" onClick={clear} disabled={!signed} className="self-end">
        <EraserIcon />
        {clearLabel ?? t("signature.clear")}
      </Button>
    </div>
  );
}
