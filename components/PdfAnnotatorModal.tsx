"use client";

import React, { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { PDFDocument, rgb } from "pdf-lib";
import {
  X, Save, Pen, Highlighter, Type, Eraser, Undo2, ChevronLeft, ChevronRight, Download
} from "lucide-react";
import { getAttachmentBlob, saveAttachmentBlob } from "@/lib/db";

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

type Stroke = {
  tool: "pen" | "highlighter" | "text";
  color: string;
  size: number;
  points?: { x: number; y: number }[];
  text?: string;
  x?: number;
  y?: number;
};

interface PdfAnnotatorModalProps {
  attachmentId: string;
  fileName: string;
  onClose: () => void;
  onSaved: (newBlobUrl: string) => void;
}

export default function PdfAnnotatorModal({
  attachmentId,
  fileName,
  onClose,
  onSaved,
}: PdfAnnotatorModalProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [rawBytes, setRawBytes] = useState<ArrayBuffer | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [tool, setTool] = useState<"pen" | "highlighter" | "text" | "eraser">("pen");
  const [color, setColor] = useState("#ef4444");
  const [strokesByPage, setStrokesByPage] = useState<Record<number, Stroke[]>>({});
  const [isDrawing, setIsDrawing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load PDF blob from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      const blob = await getAttachmentBlob(attachmentId);
      if (!blob || !mounted) return;
      const buffer = await blob.arrayBuffer();
      setRawBytes(buffer);
      const loaded = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
      if (!mounted) return;
      setPdfDoc(loaded);
      setNumPages(loaded.numPages);
    })();
    return () => {
      mounted = false;
    };
  }, [attachmentId]);

  // Render current PDF page + redraw strokes
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;

    (async () => {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });
      const pdfCanvas = pdfCanvasRef.current;
      const drawCanvas = drawCanvasRef.current;
      if (!pdfCanvas || !drawCanvas || cancelled) return;

      pdfCanvas.width = viewport.width;
      pdfCanvas.height = viewport.height;
      drawCanvas.width = viewport.width;
      drawCanvas.height = viewport.height;

      const ctx = pdfCanvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, canvas: pdfCanvas, viewport }).promise;
      redrawStrokes(drawCanvas, strokesByPage[pageNum] || []);
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, strokesByPage]);

  const redrawStrokes = (canvas: HTMLCanvasElement, strokes: Stroke[]) => {
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const s of strokes) {
      ctx.save();
      if (s.tool === "text" && s.text && s.x !== undefined && s.y !== undefined) {
        ctx.fillStyle = s.color;
        ctx.font = "bold 18px sans-serif";
        ctx.fillText(s.text, s.x, s.y);
      } else if (s.points && s.points.length > 0) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.globalAlpha = s.tool === "highlighter" ? 0.35 : 1;
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCoords(e);
    const current = strokesByPage[pageNum] || [];

    if (tool === "eraser") {
      const filtered = current.filter((s) => {
        if (s.x !== undefined && s.y !== undefined) {
          return Math.hypot(s.x - pt.x, s.y - pt.y) > 25;
        }
        return !s.points?.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 18);
      });
      setStrokesByPage({ ...strokesByPage, [pageNum]: filtered });
      return;
    }

    if (tool === "text") {
      const label = window.prompt("Enter annotation text:");
      if (!label?.trim()) return;
      const next: Stroke = { tool: "text", color, size: 18, text: label.trim(), x: pt.x, y: pt.y };
      setStrokesByPage({ ...strokesByPage, [pageNum]: [...current, next] });
      return;
    }

    setIsDrawing(true);
    const nextStroke: Stroke = {
      tool,
      color: tool === "highlighter" ? "#facc15" : color,
      size: tool === "highlighter" ? 18 : 3,
      points: [pt],
    };
    setStrokesByPage({ ...strokesByPage, [pageNum]: [...current, nextStroke] });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getCoords(e);
    const current = [...(strokesByPage[pageNum] || [])];
    const last = current[current.length - 1];
    if (!last || !last.points) return;
    last.points = [...last.points, pt];
    setStrokesByPage({ ...strokesByPage, [pageNum]: current });
  };

  const handlePointerUp = () => setIsDrawing(false);

  const handleUndo = () => {
    const current = strokesByPage[pageNum] || [];
    if (current.length === 0) return;
    setStrokesByPage({ ...strokesByPage, [pageNum]: current.slice(0, -1) });
  };

  // Burn annotations into the PDF and overwrite IndexedDB blob
  const buildAnnotatedPdfBytes = async () => {
    if (!rawBytes || !pdfDoc) return null;
    const outDoc = await PDFDocument.load(rawBytes);
    const pages = outDoc.getPages();

    for (const [pStr, strokes] of Object.entries(strokesByPage)) {
      const pIdx = Number(pStr) - 1;
      if (!strokes.length || !pages[pIdx]) continue;

      const pdfPage = pages[pIdx];
      const { width: pdfW, height: pdfH } = pdfPage.getSize();
      const renderPage = await pdfDoc.getPage(Number(pStr));
      const vp = renderPage.getViewport({ scale: 1.5 });

      const offscreen = document.createElement("canvas");
      offscreen.width = vp.width;
      offscreen.height = vp.height;
      redrawStrokes(offscreen, strokes);

      const pngBytes = await fetch(offscreen.toDataURL("image/png")).then((r) => r.arrayBuffer());
      const pngImage = await outDoc.embedPng(pngBytes);
      pdfPage.drawImage(pngImage, { x: 0, y: 0, width: pdfW, height: pdfH });
    }

    return await outDoc.save();
  };

  const handleSaveToNote = async () => {
    setIsSaving(true);
    try {
      const savedBytes = await buildAnnotatedPdfBytes();
      if (!savedBytes) return;
      const updatedBlob = new Blob([new Uint8Array(savedBytes)], { type: "application/pdf" });
      await saveAttachmentBlob(attachmentId, updatedBlob);
      onSaved(URL.createObjectURL(updatedBlob));
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownload = async () => {
    const savedBytes = await buildAnnotatedPdfBytes();
    if (!savedBytes) return;
    const url = URL.createObjectURL(new Blob([new Uint8Array(savedBytes)], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `annotated-${fileName}`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex flex-col">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800 dark:text-white text-sm truncate max-w-[180px]">
            {fileName}
          </span>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
            <button
              onClick={() => setPageNum((p) => Math.max(1, p - 1))}
              disabled={pageNum <= 1}
              className="p-1.5 rounded-lg disabled:opacity-40 text-slate-700 dark:text-slate-200"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-semibold px-2 text-slate-700 dark:text-slate-200">
              {pageNum} / {numPages}
            </span>
            <button
              onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
              disabled={pageNum >= numPages}
              className="p-1.5 rounded-lg disabled:opacity-40 text-slate-700 dark:text-slate-200"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Drawing Tools */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            { id: "pen", icon: Pen, label: "Pen" },
            { id: "highlighter", icon: Highlighter, label: "Highlight" },
            { id: "text", icon: Type, label: "Text" },
            { id: "eraser", icon: Eraser, label: "Eraser" },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTool(item.id as typeof tool)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  tool === item.id
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                <Icon size={14} />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent ml-1"
            title="Pen / Text Color"
          />
          <button
            onClick={handleUndo}
            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
            title="Undo"
          >
            <Undo2 size={16} />
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
          >
            <Download size={14} /> Export
          </button>
          <button
            onClick={handleSaveToNote}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Save size={14} /> {isSaving ? "Saving..." : "Save to Note"}
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-500 bg-slate-100 dark:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="flex-1 overflow-auto flex justify-center items-start p-4 sm:p-8">
        <div className="relative shadow-2xl rounded-lg overflow-hidden bg-white">
          <canvas ref={pdfCanvasRef} className="block max-w-full h-auto" />
          <canvas
            ref={drawCanvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
          />
        </div>
      </div>
    </div>
  );
}