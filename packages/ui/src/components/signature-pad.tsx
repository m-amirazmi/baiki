import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { EraserIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

export interface SignaturePadProps {
  /** Base64 PNG data URL after each stroke, or null after Clear. */
  onChange: (dataUrl: string | null) => void;
  clearLabel?: string;
  className?: string;
}

/** The exported PNG is always black ink on white paper so it prints correctly in any theme. */
const PAPER = "#ffffff";
const INK = "#000000";

export function SignaturePad({ onChange, clearLabel = "Clear", className }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [signed, setSigned] = useState(false);

  const paintPaper = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const { clientWidth, clientHeight } = canvas;
    canvas.width = Math.max(1, Math.floor(clientWidth * ratio));
    canvas.height = Math.max(1, Math.floor(clientHeight * ratio));
    ctx.scale(ratio, ratio);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, clientWidth, clientHeight);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  useEffect(() => {
    paintPaper();
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Resizing resets the bitmap, so only repaint while nothing has been drawn.
    const observer = new ResizeObserver(() => {
      if (!drawing.current && !canvas.dataset.signed) paintPaper();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paintPaper]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const { x, y } = point(event);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
    ctx.stroke();
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    const { x, y } = point(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const end = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current = false;
    event.currentTarget.dataset.signed = "1";
    setSigned(true);
    onChange(event.currentTarget.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (canvas) delete canvas.dataset.signed;
    paintPaper();
    setSigned(false);
    onChange(null);
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <canvas
        ref={canvasRef}
        aria-label="Signature"
        className="h-48 w-full touch-none border border-input"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <Button type="button" variant="outline" onClick={clear} disabled={!signed} className="self-end">
        <EraserIcon />
        {clearLabel}
      </Button>
    </div>
  );
}
