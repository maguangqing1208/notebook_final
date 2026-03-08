import React, { useRef, useState, useEffect, useImperativeHandle, forwardRef } from 'react';
import { Eraser, Pencil, Trash2, Wand2, Minus, Plus, Undo, Redo, Highlighter, X, Shapes } from 'lucide-react';
import { tesseractService } from '../services/tesseractService';
import { geminiService } from '../services/geminiService';

export interface HandwritingCanvasRef {
  getImage: () => string;
  clear: () => void;
  undo: () => void;
  redo: () => void;
}

interface HandwritingCanvasProps {
  initialData?: string;
  onSave: (dataUrl: string) => void;
  onClose?: () => void;
  onOCR?: (text: string) => void;
  hideToolbar?: boolean;
  uiLang?: 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'fr';
}

type InsertTool =
  | 'none'
  | 'text'
  | 'symbol'
  | 'line'
  | 'elbow'
  | 'arrow'
  | 'doubleArrow'
  | 'curve'
  | 'rect'
  | 'roundRect'
  | 'parallelogram'
  | 'trapezoid'
  | 'circle'
  | 'diamond'
  | 'triangle'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'cloud'
  | 'flowProcess'
  | 'flowTerminator'
  | 'flowDecision'
  | 'flowData'
  | 'flowDocument'
  | 'flowDatabase'
  | 'callout';

type ShapeCategory = 'lines' | 'rectangles' | 'basic' | 'arrows' | 'flow' | 'callouts';
type SymbolCategory = 'math' | 'arrows' | 'logic' | 'marks';

const SHAPE_GROUPS: Array<{ title: string; category: ShapeCategory; items: Array<{ key: InsertTool; label: string; title: string }> }> = [
  {
    title: '线条',
    category: 'lines',
    items: [
      { key: 'line', label: '／', title: '直线' },
      { key: 'elbow', label: '└', title: '折线' },
      { key: 'curve', label: '⌒', title: '曲线' },
    ],
  },
  {
    title: '矩形',
    category: 'rectangles',
    items: [
      { key: 'rect', label: '□', title: '矩形' },
      { key: 'roundRect', label: '▢', title: '圆角矩形' },
      { key: 'parallelogram', label: '▱', title: '平行四边形' },
      { key: 'trapezoid', label: '⏢', title: '梯形' },
    ],
  },
  {
    title: '基本形状',
    category: 'basic',
    items: [
      { key: 'circle', label: '◯', title: '圆形' },
      { key: 'diamond', label: '◇', title: '菱形' },
      { key: 'triangle', label: '△', title: '三角形' },
      { key: 'pentagon', label: '⬟', title: '五边形' },
      { key: 'hexagon', label: '⬡', title: '六边形' },
      { key: 'octagon', label: '⯃', title: '八边形' },
      { key: 'star', label: '★', title: '五角星' },
      { key: 'cloud', label: '☁', title: '云形' },
    ],
  },
  {
    title: '箭头',
    category: 'arrows',
    items: [
      { key: 'arrow', label: '→', title: '单向箭头' },
      { key: 'doubleArrow', label: '↔', title: '双向箭头' },
    ],
  },
  {
    title: '流程图',
    category: 'flow',
    items: [
      { key: 'flowProcess', label: '▭', title: '流程-处理(矩形)' },
      { key: 'flowTerminator', label: '⬭', title: '流程-开始/结束(圆角)' },
      { key: 'flowDecision', label: '◇', title: '流程-判定(菱形)' },
      { key: 'flowData', label: '▱', title: '流程-数据(平行四边形)' },
      { key: 'flowDocument', label: '⌁', title: '流程-文档(波浪底)' },
      { key: 'flowDatabase', label: '◍', title: '流程-数据库(圆柱)' },
    ],
  },
  {
    title: '标注',
    category: 'callouts',
    items: [{ key: 'callout', label: '◜', title: '气泡标注' }],
  },
];

const SYMBOL_GROUPS: Array<{ title: string; category: SymbolCategory; items: string[] }> = [
  { title: '数学', category: 'math', items: ['+', '-', '×', '÷', '=', '≠', '≈', '±', '√', '∞', '∑', '∫'] },
  { title: '箭头', category: 'arrows', items: ['→', '←', '↑', '↓', '↔', '↕', '⇒', '⇐', '⇑', '⇓'] },
  { title: '逻辑', category: 'logic', items: ['∧', '∨', '¬', '∀', '∃', '∈', '∉', '⊂', '⊆', '∩', '∪'] },
  { title: '标记', category: 'marks', items: ['●', '○', '■', '□', '▲', '△', '◆', '◇', '★', '☆', '✓', '✕'] },
];

const UI_TEXT = {
  'zh-CN': {
    shapeCategory: {
      lines: '线条',
      rectangles: '矩形',
      basic: '基本形状',
      arrows: '箭头',
      flow: '流程图',
      callouts: '标注',
    } as Record<ShapeCategory, string>,
    symbolCategory: {
      math: '数学',
      arrows: '箭头',
      logic: '逻辑',
      marks: '标记',
    } as Record<SymbolCategory, string>,
    insertText: '插入文本',
    insertShapes: '插入图形',
    insertSymbol: '插入符号',
    highlighter: '荧光笔',
    shapeTitle: {
      line: '直线',
      elbow: '折线',
      arrow: '单向箭头',
      doubleArrow: '双向箭头',
      curve: '曲线',
      rect: '矩形',
      roundRect: '圆角矩形',
      parallelogram: '平行四边形',
      trapezoid: '梯形',
      circle: '圆形',
      diamond: '菱形',
      triangle: '三角形',
      pentagon: '五边形',
      hexagon: '六边形',
      octagon: '八边形',
      star: '五角星',
      cloud: '云形',
      flowProcess: '流程-处理',
      flowTerminator: '流程-开始/结束',
      flowDecision: '流程-判定',
      flowData: '流程-数据',
      flowDocument: '流程-文档',
      flowDatabase: '流程-数据库',
      callout: '气泡标注',
      symbol: '插入符号',
      text: '插入文本',
      none: '无',
    } as Record<InsertTool, string>,
  },
  'zh-TW': {
    shapeCategory: {
      lines: '線條',
      rectangles: '矩形',
      basic: '基本形狀',
      arrows: '箭頭',
      flow: '流程圖',
      callouts: '標註',
    } as Record<ShapeCategory, string>,
    symbolCategory: {
      math: '數學',
      arrows: '箭頭',
      logic: '邏輯',
      marks: '標記',
    } as Record<SymbolCategory, string>,
    insertText: '插入文字',
    insertShapes: '插入圖形',
    insertSymbol: '插入符號',
    highlighter: '螢光筆',
    shapeTitle: {
      line: '直線',
      elbow: '折線',
      arrow: '單向箭頭',
      doubleArrow: '雙向箭頭',
      curve: '曲線',
      rect: '矩形',
      roundRect: '圓角矩形',
      parallelogram: '平行四邊形',
      trapezoid: '梯形',
      circle: '圓形',
      diamond: '菱形',
      triangle: '三角形',
      pentagon: '五邊形',
      hexagon: '六邊形',
      octagon: '八邊形',
      star: '五角星',
      cloud: '雲形',
      flowProcess: '流程-處理',
      flowTerminator: '流程-開始/結束',
      flowDecision: '流程-判定',
      flowData: '流程-資料',
      flowDocument: '流程-文件',
      flowDatabase: '流程-資料庫',
      callout: '氣泡標註',
      symbol: '插入符號',
      text: '插入文字',
      none: '無',
    } as Record<InsertTool, string>,
  },
  en: {
    shapeCategory: {
      lines: 'Lines',
      rectangles: 'Rectangles',
      basic: 'Basic',
      arrows: 'Arrows',
      flow: 'Flowchart',
      callouts: 'Callouts',
    } as Record<ShapeCategory, string>,
    symbolCategory: {
      math: 'Math',
      arrows: 'Arrows',
      logic: 'Logic',
      marks: 'Marks',
    } as Record<SymbolCategory, string>,
    insertText: 'Insert Text',
    insertShapes: 'Insert Shapes',
    insertSymbol: 'Insert Symbol',
    highlighter: 'Highlighter',
    shapeTitle: {
      line: 'Line',
      elbow: 'Elbow Line',
      arrow: 'Arrow',
      doubleArrow: 'Double Arrow',
      curve: 'Curve',
      rect: 'Rectangle',
      roundRect: 'Rounded Rectangle',
      parallelogram: 'Parallelogram',
      trapezoid: 'Trapezoid',
      circle: 'Circle',
      diamond: 'Diamond',
      triangle: 'Triangle',
      pentagon: 'Pentagon',
      hexagon: 'Hexagon',
      octagon: 'Octagon',
      star: 'Star',
      cloud: 'Cloud',
      flowProcess: 'Flow: Process',
      flowTerminator: 'Flow: Terminator',
      flowDecision: 'Flow: Decision',
      flowData: 'Flow: Data',
      flowDocument: 'Flow: Document',
      flowDatabase: 'Flow: Database',
      callout: 'Callout',
      symbol: 'Insert Symbol',
      text: 'Insert Text',
      none: 'None',
    } as Record<InsertTool, string>,
  },
} as const;

export const HandwritingCanvas = forwardRef<HandwritingCanvasRef, HandwritingCanvasProps>(
  ({ initialData, onSave, onClose, onOCR, hideToolbar = false, uiLang = 'zh-CN' }, ref) => {
    const ui = UI_TEXT[uiLang] ?? UI_TEXT['zh-CN'];
    const MIN_ZOOM = 0.5;
    const MAX_ZOOM = 3;
    const clampZoom = (value: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(value.toFixed(2))));

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);

    const [isDrawing, setIsDrawing] = useState(false);
    const [isPanning, setIsPanning] = useState(false);
    const [color, setColor] = useState('#3b82f6');
    const [tool, setTool] = useState<'pencil' | 'marker' | 'eraser' | 'highlighter'>('pencil');
    const [highlighterAlpha, setHighlighterAlpha] = useState(0.28);
    const [highlighterPickerOpen, setHighlighterPickerOpen] = useState(false);
    const [lineWidth, setLineWidth] = useState(3);
    const [loading, setLoading] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [insertTool, setInsertTool] = useState<InsertTool>('none');
    const [shapePickerOpen, setShapePickerOpen] = useState(false);
    const [symbolPickerOpen, setSymbolPickerOpen] = useState(false);
    const [selectedSymbol, setSelectedSymbol] = useState('✓');
    const [textEditor, setTextEditor] = useState<{ x: number; y: number; html: string } | null>(null);
    const [textEditorColor, setTextEditorColor] = useState('#ffffff');
    const [textEditorFont, setTextEditorFont] = useState('Inter');
    const isApp =
      typeof window !== 'undefined' &&
      (Boolean((window as any).Capacitor) ||
        Boolean((window as any).cordova) ||
        /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));

    const historyRef = useRef<ImageData[]>([]);
    const historyStepRef = useRef<number>(-1);
    const zoomRef = useRef(1);
    const offsetRef = useRef({ x: 0, y: 0 });
    const highlighterAlphaRef = useRef(0.28);
    const strokeHighlighterAlphaRef = useRef(0.28);
    const panStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
    const shapeStartRef = useRef<{ x: number; y: number } | null>(null);
    const shapeBaseRef = useRef<ImageData | null>(null);
    const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
    const strokeStartedRef = useRef(false);
    const textInputRef = useRef<HTMLDivElement>(null);
    const textEditorWrapRef = useRef<HTMLDivElement>(null);
    const textSelectionRef = useRef<Range | null>(null);

    useImperativeHandle(ref, () => ({
      getImage: () => canvasRef.current?.toDataURL() || '',
      clear: () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          saveState();
          onSave('');
        }
      },
      undo,
      redo,
    }));

    const saveState = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        if (historyStepRef.current < historyRef.current.length - 1) {
          historyRef.current = historyRef.current.slice(0, historyStepRef.current + 1);
        }
        historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
        historyStepRef.current++;
      }
    };

    const commitCanvas = () => {
      if (!canvasRef.current) return;
      saveState();
      onSave(canvasRef.current.toDataURL());
    };

    const undo = () => {
      if (historyStepRef.current > 0) {
        historyStepRef.current--;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          ctx.putImageData(historyRef.current[historyStepRef.current], 0, 0);
          onSave(canvas.toDataURL());
        }
      } else if (historyStepRef.current === 0) {
        historyStepRef.current = -1;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          onSave('');
        }
      }
    };

    const redo = () => {
      if (historyStepRef.current < historyRef.current.length - 1) {
        historyStepRef.current++;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          ctx.putImageData(historyRef.current[historyStepRef.current], 0, 0);
          onSave(canvas.toDataURL());
        }
      }
    };

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const resize = () => {
        const viewport = viewportRef.current;
        if (!viewport) return;

        const temp = canvas.toDataURL();
        canvas.width = viewport.clientWidth;
        canvas.height = viewport.clientHeight;

        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0);
          saveState();
        };

        if (initialData && initialData !== 'data:,') img.src = initialData;
        else if (temp && temp !== 'data:,') img.src = temp;
        else saveState();

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      };

      window.addEventListener('resize', resize);
      const t = setTimeout(resize, 100);
      return () => {
        window.removeEventListener('resize', resize);
        clearTimeout(t);
      };
    }, []);

    useEffect(() => {
      zoomRef.current = zoom;
    }, [zoom]);

    useEffect(() => {
      offsetRef.current = offset;
    }, [offset]);

    useEffect(() => {
      highlighterAlphaRef.current = highlighterAlpha;
    }, [highlighterAlpha]);

    useEffect(() => {
      if (!textEditor) return;
      const t = window.setTimeout(() => {
        if (!textInputRef.current) return;
        if (!textInputRef.current.innerHTML.trim()) {
          textInputRef.current.innerHTML = textEditor.html || '';
        }
        textInputRef.current.focus();
      }, 20);
      return () => window.clearTimeout(t);
    }, [textEditor]);

    const saveTextSelection = () => {
      const editor = textInputRef.current;
      const sel = window.getSelection();
      if (!editor || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!editor.contains(range.commonAncestorContainer)) return;
      textSelectionRef.current = range.cloneRange();
    };

    const restoreTextSelection = () => {
      const sel = window.getSelection();
      const range = textSelectionRef.current;
      const editor = textInputRef.current;
      if (!sel || !range || !editor) return;
      if (!editor.contains(range.commonAncestorContainer)) return;
      sel.removeAllRanges();
      sel.addRange(range);
    };

    const hasSelectedTextInEditor = () => {
      const editor = textInputRef.current;
      const sel = window.getSelection();
      if (!editor || !sel || sel.rangeCount === 0) return false;
      const range = sel.getRangeAt(0);
      if (!editor.contains(range.commonAncestorContainer)) return false;
      return !range.collapsed;
    };

    const ensureSelectionForFormatting = () => {
      const editor = textInputRef.current;
      const sel = window.getSelection();
      if (!editor || !sel) return false;
      if (hasSelectedTextInEditor()) return true;
      const range = document.createRange();
      range.selectNodeContents(editor);
      sel.removeAllRanges();
      sel.addRange(range);
      textSelectionRef.current = range.cloneRange();
      return true;
    };

    const applyZoomAtPoint = (nextZoom: number, pointX: number, pointY: number) => {
      const currentZoom = zoomRef.current;
      const currentOffset = offsetRef.current;
      const worldX = (pointX - currentOffset.x) / currentZoom;
      const worldY = (pointY - currentOffset.y) / currentZoom;
      setZoom(nextZoom);
      setOffset({
        x: pointX - worldX * nextZoom,
        y: pointY - worldY * nextZoom,
      });
    };

    const changeZoom = (delta: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const nextZoom = clampZoom(zoomRef.current + delta);
      if (nextZoom === zoomRef.current) return;
      applyZoomAtPoint(nextZoom, viewport.clientWidth / 2, viewport.clientHeight / 2);
    };

    const resetZoom = () => {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };

    const getCanvasPoint = (e: React.MouseEvent | React.TouchEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width ? canvas.width / rect.width : 1;
      const scaleY = rect.height ? canvas.height / rect.height : 1;

      let x = 0;
      let y = 0;
      if ('touches' in e) {
        const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
        if (!touch) return null;
        x = (touch.clientX - rect.left) * scaleX;
        y = (touch.clientY - rect.top) * scaleY;
      } else {
        x = (e.clientX - rect.left) * scaleX;
        y = (e.clientY - rect.top) * scaleY;
      }

      const point = { x, y };
      lastPointerRef.current = point;
      return point;
    };

    const drawArrowHead = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(8, lineWidth * 3);
      const ax1 = x2 - headLen * Math.cos(angle - Math.PI / 7);
      const ay1 = y2 - headLen * Math.sin(angle - Math.PI / 7);
      const ax2 = x2 - headLen * Math.cos(angle + Math.PI / 7);
      const ay2 = y2 - headLen * Math.sin(angle + Math.PI / 7);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(ax1, ay1);
      ctx.moveTo(x2, y2);
      ctx.lineTo(ax2, ay2);
      ctx.stroke();
    };

    const getBounds = (start: { x: number; y: number }, end: { x: number; y: number }) => {
      const x = Math.min(start.x, end.x);
      const y = Math.min(start.y, end.y);
      const w = Math.max(1, Math.abs(end.x - start.x));
      const h = Math.max(1, Math.abs(end.y - start.y));
      return { x, y, w, h };
    };

    const drawPolygon = (ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, sides: number, rotate = -Math.PI / 2) => {
      if (sides < 3) return;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = rotate + (Math.PI * 2 * i) / sides;
        const px = cx + Math.cos(a) * rx;
        const py = cy + Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    };

    const drawStar = (ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 5;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    };

    const drawRoundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
      ctx.stroke();
    };

    const drawCloud = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
      const bumps = 7;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      ctx.beginPath();
      for (let i = 0; i <= bumps; i++) {
        const t = (Math.PI * 2 * i) / bumps;
        const k = 1 + 0.12 * Math.sin(t * 3);
        const px = cx + Math.cos(t) * rx * k;
        const py = cy + Math.sin(t) * ry * k;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    };

    const drawInsertShape = (
      ctx: CanvasRenderingContext2D,
      shape: Exclude<InsertTool, 'none' | 'text' | 'symbol'>,
      start: { x: number; y: number },
      end: { x: number; y: number }
    ) => {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const { x, y, w, h } = getBounds(start, end);
      const cx = x + w / 2;
      const cy = y + h / 2;

      if (shape === 'line') {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      } else if (shape === 'elbow') {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      } else if (shape === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        drawArrowHead(ctx, start.x, start.y, end.x, end.y);
      } else if (shape === 'doubleArrow') {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        drawArrowHead(ctx, start.x, start.y, end.x, end.y);
        drawArrowHead(ctx, end.x, end.y, start.x, start.y);
      } else if (shape === 'curve') {
        const controlX = (start.x + end.x) / 2;
        const controlY = Math.min(start.y, end.y) - Math.max(24, Math.abs(end.x - start.x) * 0.2);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.quadraticCurveTo(controlX, controlY, end.x, end.y);
        ctx.stroke();
      } else if (shape === 'rect') {
        ctx.strokeRect(x, y, w, h);
      } else if (shape === 'roundRect') {
        drawRoundRect(ctx, x, y, w, h, Math.min(w, h) * 0.18);
      } else if (shape === 'parallelogram') {
        const skew = Math.min(w * 0.25, 40);
        ctx.beginPath();
        ctx.moveTo(x + skew, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w - skew, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.stroke();
      } else if (shape === 'trapezoid') {
        const inset = Math.min(w * 0.2, 35);
        ctx.beginPath();
        ctx.moveTo(x + inset, y);
        ctx.lineTo(x + w - inset, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.stroke();
      } else if (shape === 'circle') {
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (shape === 'diamond' || shape === 'flowDecision') {
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(x + w, cy);
        ctx.lineTo(cx, y + h);
        ctx.lineTo(x, cy);
        ctx.closePath();
        ctx.stroke();
      } else if (shape === 'triangle') {
        drawPolygon(ctx, cx, cy, w / 2, h / 2, 3);
      } else if (shape === 'pentagon') {
        drawPolygon(ctx, cx, cy, w / 2, h / 2, 5);
      } else if (shape === 'hexagon') {
        drawPolygon(ctx, cx, cy, w / 2, h / 2, 6);
      } else if (shape === 'octagon') {
        drawPolygon(ctx, cx, cy, w / 2, h / 2, 8);
      } else if (shape === 'star') {
        drawStar(ctx, cx, cy, Math.min(w, h) / 2, Math.min(w, h) / 4.2);
      } else if (shape === 'cloud') {
        drawCloud(ctx, x, y, w, h);
      } else if (shape === 'flowProcess') {
        ctx.strokeRect(x, y, w, h);
      } else if (shape === 'flowTerminator') {
        drawRoundRect(ctx, x, y, w, h, h / 2);
      } else if (shape === 'flowData') {
        const skew = Math.min(w * 0.2, 28);
        ctx.beginPath();
        ctx.moveTo(x + skew, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w - skew, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.stroke();
      } else if (shape === 'flowDocument') {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h - Math.max(8, h * 0.2));
        ctx.quadraticCurveTo(x + w * 0.75, y + h + Math.max(6, h * 0.12), x + w * 0.5, y + h - Math.max(4, h * 0.08));
        ctx.quadraticCurveTo(x + w * 0.25, y + h - Math.max(12, h * 0.24), x, y + h);
        ctx.closePath();
        ctx.stroke();
      } else if (shape === 'flowDatabase') {
        const ey = Math.max(8, h * 0.18);
        ctx.beginPath();
        ctx.ellipse(cx, y + ey, w / 2, ey, 0, 0, Math.PI * 2);
        ctx.moveTo(x, y + ey);
        ctx.lineTo(x, y + h - ey);
        ctx.moveTo(x + w, y + ey);
        ctx.lineTo(x + w, y + h - ey);
        ctx.ellipse(cx, y + h - ey, w / 2, ey, 0, 0, Math.PI);
        ctx.stroke();
      } else if (shape === 'callout') {
        const r = Math.min(w, h) * 0.12;
        drawRoundRect(ctx, x, y, w, h * 0.8, r);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.32, y + h * 0.8);
        ctx.lineTo(x + w * 0.22, y + h);
        ctx.lineTo(x + w * 0.48, y + h * 0.8);
        ctx.stroke();
      }
      ctx.restore();
    };

    const applyTextCommand = (command: string, value?: string) => {
      if (!textInputRef.current) return;
      textInputRef.current.focus();
      restoreTextSelection();
      if (!ensureSelectionForFormatting()) return;
      document.execCommand(command, false, value);
      saveTextSelection();
    };

    const changeSelectedFontSize = (delta: number) => {
      if (!ensureSelectionForFormatting()) return;
      const sel = window.getSelection();
      const editor = textInputRef.current;
      if (!sel || !editor || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!editor.contains(range.commonAncestorContainer) || range.collapsed) return;

      const fragment = range.extractContents();
      const span = document.createElement('span');
      const base = Number.parseFloat(window.getComputedStyle(editor).fontSize || '22');
      const next = Math.max(10, Math.min(96, base + delta));
      span.style.fontSize = `${next}px`;
      span.appendChild(fragment);
      range.insertNode(span);
      sel.removeAllRanges();
      const nextRange = document.createRange();
      nextRange.selectNodeContents(span);
      sel.addRange(nextRange);
    };

    const commitTextEditor = (save = true) => {
      if (!textEditor || !save) {
        setTextEditor(null);
        return;
      }

      const editorHtml = (textInputRef.current?.innerHTML || textEditor.html || '').trim();
      const plain = editorHtml.replace(/<[^>]+>/g, '').trim();
      if (!plain) {
        setTextEditor(null);
        return;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        setTextEditor(null);
        return;
      }

      const width = Math.max(160, Math.min(520, (textInputRef.current?.scrollWidth || 220) + 10));
      const height = Math.max(48, (textInputRef.current?.scrollHeight || 64) + 10);
      const html = `<div xmlns=\"http://www.w3.org/1999/xhtml\" style=\"font-family: ${textEditorFont}, sans-serif; font-size: ${Math.max(16, lineWidth * 6)}px; color: ${textEditorColor}; line-height: 1.35; white-space: pre-wrap; word-break: break-word;\">${editorHtml}</div>`;
      const svg = `<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"${width}\" height=\"${height}\"><foreignObject width=\"100%\" height=\"100%\">${html}</foreignObject></svg>`;
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(img, textEditor.x, textEditor.y);
        ctx.restore();
        setTextEditor(null);
        commitCanvas();
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    };

    const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
      if (hideToolbar) return;
      if (shapePickerOpen) setShapePickerOpen(false);
      if (symbolPickerOpen) setSymbolPickerOpen(false);
      if (highlighterPickerOpen) setHighlighterPickerOpen(false);

      if (textEditor) {
        commitTextEditor(true);
        return;
      }

      if (!('touches' in e) && e.shiftKey) {
        setIsPanning(true);
        panStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          originX: offsetRef.current.x,
          originY: offsetRef.current.y,
        };
        return;
      }

      const point = getCanvasPoint(e);
      if (!point) return;

      if (insertTool === 'text') {
        setTextEditorColor(color);
        setTextEditorFont('Inter');
        setTextEditor({ x: point.x, y: point.y, html: '' });
        return;
      }

      if (insertTool === 'symbol') {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = color;
        ctx.font = `${Math.max(14, lineWidth * 6)}px Inter, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(selectedSymbol, point.x, point.y);
        ctx.restore();
        commitCanvas();
        return;
      }

      if (insertTool !== 'none') {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;
        shapeStartRef.current = point;
        shapeBaseRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
        setIsDrawing(true);
        return;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      if (tool === 'highlighter') {
        // Lock alpha for the whole stroke so transparency stays stable while drawing.
        strokeHighlighterAlphaRef.current = highlighterAlphaRef.current;
      }
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      strokeStartedRef.current = true;
      setIsDrawing(true);
    };

    const stopDrawing = (e?: React.MouseEvent | React.TouchEvent) => {
      if (isPanning) {
        setIsPanning(false);
        panStartRef.current = null;
        return;
      }
      if (!isDrawing) return;

      if (insertTool !== 'none' && insertTool !== 'text' && insertTool !== 'symbol') {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        const start = shapeStartRef.current;
        if (!canvas || !ctx || !start) {
          setIsDrawing(false);
          return;
        }
        const end = e ? getCanvasPoint(e) || start : lastPointerRef.current || start;
        const base = shapeBaseRef.current;
        if (base) ctx.putImageData(base, 0, 0);
        drawInsertShape(ctx, insertTool, start, end);
        shapeStartRef.current = null;
        shapeBaseRef.current = null;
        setIsDrawing(false);
        commitCanvas();
        return;
      }

      setIsDrawing(false);
      const ctx = canvasRef.current?.getContext('2d');
      ctx?.beginPath();
      strokeStartedRef.current = false;
      commitCanvas();
    };

    const draw = (e: React.MouseEvent | React.TouchEvent) => {
      if (isPanning && !('touches' in e)) {
        if (!panStartRef.current) return;
        const dx = e.clientX - panStartRef.current.x;
        const dy = e.clientY - panStartRef.current.y;
        setOffset({
          x: panStartRef.current.originX + dx,
          y: panStartRef.current.originY + dy,
        });
        return;
      }

      if (insertTool !== 'none' && insertTool !== 'text' && insertTool !== 'symbol') {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        const start = shapeStartRef.current;
        const base = shapeBaseRef.current;
        if (!canvas || !ctx || !isDrawing || !start || !base) return;
        const end = getCanvasPoint(e);
        if (!end) return;
        ctx.putImageData(base, 0, 0);
        drawInsertShape(ctx, insertTool, start, end);
        return;
      }

      if (!isDrawing || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const point = getCanvasPoint(e);
      if (!point) return;

      const currentLineWidth =
        tool === 'highlighter'
          ? lineWidth * 4
          : tool === 'marker'
            ? lineWidth * 5
            : tool === 'eraser'
              ? lineWidth * 10
                : lineWidth;

      ctx.lineWidth = currentLineWidth;
      ctx.strokeStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : color;
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      ctx.globalAlpha = tool === 'highlighter' ? strokeHighlighterAlphaRef.current : tool === 'marker' ? 0.9 : 1;
      ctx.lineCap = tool === 'highlighter' || tool === 'marker' ? 'butt' : 'round';
      ctx.lineJoin = 'round';

      if (!strokeStartedRef.current) {
        ctx.beginPath();
        ctx.moveTo(point.x, point.y);
        strokeStartedRef.current = true;
      }
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    };

    return (
      <div className="flex flex-col h-full bg-transparent overflow-hidden relative">
        {!hideToolbar && (
          <div className="no-print flex flex-col md:flex-row md:items-center md:justify-between p-1.5 bg-slate-900/95 border-b border-slate-700/50 backdrop-blur-md z-[110] gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <div className="relative flex bg-slate-800 p-1 rounded-2xl border border-slate-700">
                <button onClick={() => { setTool('pencil'); setInsertTool('none'); setShapePickerOpen(false); setSymbolPickerOpen(false); setHighlighterPickerOpen(false); }} className={`p-2 rounded-xl transition-all ${tool === 'pencil' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-indigo-400'}`} title="Pencil" type="button"><Pencil size={16} /></button>
                <button onClick={() => { setTool('marker'); setInsertTool('none'); setShapePickerOpen(false); setSymbolPickerOpen(false); setHighlighterPickerOpen(false); }} className={`p-2 rounded-xl transition-all ${tool === 'marker' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-500 hover:text-emerald-400'}`} title="Marker" type="button"><span className="text-sm font-bold leading-none">▮</span></button>
                <button
                  onClick={() => {
                    setTool('highlighter');
                    setInsertTool('none');
                    setShapePickerOpen(false);
                    setSymbolPickerOpen(false);
                    setHighlighterPickerOpen((prev) => !prev);
                  }}
                  className={`p-2 rounded-xl transition-all ${tool === 'highlighter' ? 'bg-yellow-500/80 text-white shadow-lg' : 'text-slate-500 hover:text-yellow-400'}`}
                  title={ui.highlighter}
                  type="button"
                >
                  <Highlighter size={16} />
                </button>
                <button onClick={() => { setTool('eraser'); setInsertTool('none'); setShapePickerOpen(false); setSymbolPickerOpen(false); setHighlighterPickerOpen(false); }} className={`p-2 rounded-xl transition-all ${tool === 'eraser' ? 'bg-red-500/80 text-white shadow-lg' : 'text-slate-500 hover:text-red-400'}`} title="Eraser" type="button"><Eraser size={16} /></button>
                {highlighterPickerOpen && (
                  <div className="absolute left-20 top-[calc(100%+6px)] z-[185] rounded-lg border border-slate-700 bg-slate-950 p-1.5 shadow-xl">
                    <select
                      value={String(highlighterAlpha)}
                      onChange={(e) => {
                        setHighlighterAlpha(Number(e.target.value));
                        setHighlighterPickerOpen(false);
                        setTool('highlighter');
                      }}
                      className="h-7 text-[11px] bg-slate-900 text-slate-100 border border-slate-700 rounded px-1.5"
                    >
                      <option value="0.15">15%</option>
                      <option value="0.25">25%</option>
                      <option value="0.35">35%</option>
                      <option value="0.45">45%</option>
                      <option value="0.6">60%</option>
                      <option value="0.75">75%</option>
                      <option value="0.9">90%</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="relative flex items-center gap-0.5 bg-slate-800 p-1 rounded-2xl border border-slate-700">
                <button
                  onClick={() => {
                    setInsertTool('text');
                    setShapePickerOpen(false);
                    setSymbolPickerOpen(false);
                    setHighlighterPickerOpen(false);
                  }}
                  className={`w-7 h-7 text-lg leading-none rounded-md transition-colors ${insertTool === 'text' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                  title={ui.insertText}
                  type="button"
                >
                  T
                </button>
                <button
                  onClick={() => {
                    setShapePickerOpen((prev) => !prev);
                    setSymbolPickerOpen(false);
                    setHighlighterPickerOpen(false);
                  }}
                  className={`w-8 h-8 rounded-md transition-colors flex items-center justify-center ${insertTool !== 'none' && insertTool !== 'text' && insertTool !== 'symbol' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                  title={ui.insertShapes}
                  type="button"
                >
                  <Shapes size={19} />
                </button>
                <button
                  onClick={() => {
                    setInsertTool('symbol');
                    setShapePickerOpen(false);
                    setSymbolPickerOpen((prev) => !prev);
                    setHighlighterPickerOpen(false);
                  }}
                  className={`w-8 h-8 text-[22px] leading-none rounded-md transition-colors ${insertTool === 'symbol' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                  title={ui.insertSymbol}
                  type="button"
                >
                  Ω
                </button>
                {shapePickerOpen && (
                  <div className="absolute left-0 top-[calc(100%+6px)] z-[180] w-[300px] max-w-[74vw] max-h-[42vh] overflow-auto rounded-lg border border-slate-700 bg-slate-950 p-1.5 shadow-xl">
                    {SHAPE_GROUPS.map((group) => (
                      <div key={group.category} className="mb-2 last:mb-0">
                        <div className="text-[11px] text-slate-300 mb-1">{ui.shapeCategory[group.category]}</div>
                        <div className="flex flex-wrap gap-1">
                          {group.items.map((item) => (
                            <button
                              key={item.key}
                              onClick={() => {
                                setInsertTool(item.key);
                                setShapePickerOpen(false);
                              }}
                              className={`w-6 h-6 rounded-md leading-none transition-colors flex items-center justify-center ${group.category === 'flow' ? 'text-[11px]' : item.key === 'circle' ? 'text-[14px]' : 'text-[11px]'} ${insertTool === item.key ? 'bg-indigo-600 text-white' : 'text-slate-100 hover:bg-slate-700'}`}
                              title={ui.shapeTitle[item.key]}
                              type="button"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {symbolPickerOpen && (
                  <div className="absolute left-0 top-[calc(100%+6px)] z-[181] w-[260px] max-w-[70vw] max-h-[38vh] overflow-auto rounded-lg border border-slate-700 bg-slate-950 p-1.5 shadow-xl">
                    {SYMBOL_GROUPS.map((group) => (
                      <div key={group.category} className="mb-2 last:mb-0">
                        <div className="text-[11px] text-slate-300 mb-1">{ui.symbolCategory[group.category]}</div>
                        <div className="flex flex-wrap gap-1">
                          {group.items.map((sym) => (
                            <button
                              key={`${group.category}-${sym}`}
                              onClick={() => {
                                setSelectedSymbol(sym);
                                setInsertTool('symbol');
                                setSymbolPickerOpen(false);
                              }}
                              className={`w-6 h-6 rounded-md text-[10px] leading-none transition-colors flex items-center justify-center ${selectedSymbol === sym && insertTool === 'symbol' ? 'bg-indigo-600 text-white' : 'text-slate-100 hover:bg-slate-700'}`}
                              title={`${ui.insertSymbol} ${sym}`}
                              type="button"
                            >
                              {sym}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex bg-slate-800 p-1 rounded-2xl border border-slate-700">
                <button onClick={undo} className="p-2 text-slate-400 hover:text-white transition-colors" title="Undo" type="button"><Undo size={16} /></button>
                <button onClick={redo} className="p-2 text-slate-400 hover:text-white transition-colors" title="Redo" type="button"><Redo size={16} /></button>
              </div>
              {!isApp && (
                <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-2xl border border-slate-700 px-2">
                  <button onClick={() => setLineWidth(Math.max(1, lineWidth - 1))} className="p-1 text-slate-500 hover:text-white" type="button"><Minus size={14} /></button>
                  <span className="text-[10px] font-black w-4 text-center text-slate-300">{lineWidth}</span>
                  <button onClick={() => setLineWidth(Math.min(30, lineWidth + 1))} className="p-1 text-slate-500 hover:text-white" type="button"><Plus size={14} /></button>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-1 w-full md:w-auto">
              {isApp && (
                <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-2xl border border-slate-700 px-2">
                  <button onClick={() => setLineWidth(Math.max(1, lineWidth - 1))} className="p-1 text-slate-500 hover:text-white" type="button"><Minus size={14} /></button>
                  <span className="text-[10px] font-black w-4 text-center text-slate-300">{lineWidth}</span>
                  <button onClick={() => setLineWidth(Math.min(30, lineWidth + 1))} className="p-1 text-slate-500 hover:text-white" type="button"><Plus size={14} /></button>
                </div>
              )}
              <div className="flex gap-1 overflow-x-auto max-w-[56vw] md:max-w-[150px] custom-scrollbar pb-1 px-1">
                {['#000000', '#ffffff', '#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'].map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setColor(c);
                      if (tool === 'eraser') setTool('pencil');
                    }}
                    className={`flex-shrink-0 w-5 h-5 rounded-full transition-all border ${color === c ? 'border-white scale-110 shadow ring-1 ring-white/50' : 'border-slate-600 opacity-80'}`}
                    style={{ backgroundColor: c }}
                    type="button"
                  />
                ))}
              </div>
              {onOCR && (
                <button
                  onClick={async () => {
                    if (!canvasRef.current) return;
                    setLoading(true);
                    try {
                      const src = canvasRef.current.toDataURL();
                      const { text, confidence } = await tesseractService.recognizeWithConfidence(src, uiLang);
                      let finalText = text || '';
                      let finalConfidence = confidence;

                      const denseLen = finalText.replace(/\s+/g, '').length;
                      const lowConfidence = !Number.isFinite(finalConfidence) || finalConfidence < 66;
                      const lowSignal = denseLen < 4;
                      if (!finalText.trim() || lowConfidence || lowSignal) {
                        try {
                          const aiText = (await geminiService.ocrHandwriting(src)).trim();
                          if (aiText) {
                            finalText = aiText;
                            const aiDenseLen = aiText.replace(/\s+/g, '').length;
                            const aiConfidenceFloor = aiDenseLen >= 20 ? 94 : aiDenseLen >= 10 ? 90 : 86;
                            finalConfidence = Math.max(
                              aiConfidenceFloor,
                              Number.isFinite(finalConfidence) ? finalConfidence : 0
                            );
                          }
                        } catch (fallbackError) {
                          console.warn('Handwriting OCR AI fallback unavailable', fallbackError);
                        }
                      }

                      onOCR(finalText);
                    } catch (error) {
                      const message = error instanceof Error ? error.message : 'OCR failed';
                      console.error('Handwriting OCR failed', error);
                      window.alert(message);
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading}
                  className="p-2 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white rounded-xl transition-all"
                  type="button"
                >
                  {loading ? <div className="animate-spin w-4 h-4 border-2 border-current border-t-transparent rounded-full" /> : <Wand2 size={16} />}
                </button>
              )}
              <button
                onClick={() => {
                  const canvas = canvasRef.current;
                  const ctx = canvas?.getContext('2d');
                  if (canvas && ctx) {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    saveState();
                    onSave('');
                  }
                }}
                className="p-2 bg-red-600/10 text-red-400 rounded-xl hover:bg-red-600/30 transition-colors"
                type="button"
              >
                <Trash2 size={16} />
              </button>
              {onClose && (
                <button onClick={onClose} className="p-2 bg-slate-800 text-slate-400 rounded-xl hover:bg-slate-700 hover:text-white transition-colors" title="Close Handwriting Mode" type="button">
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        <div
          ref={viewportRef}
          className="flex-1 overflow-hidden relative"
          onWheel={(e) => {
            e.preventDefault();
            const viewport = viewportRef.current;
            if (!viewport) return;
            const rect = viewport.getBoundingClientRect();
            const pointX = e.clientX - rect.left;
            const pointY = e.clientY - rect.top;
            const nextZoom = clampZoom(zoomRef.current + (e.deltaY > 0 ? -0.1 : 0.1));
            if (nextZoom === zoomRef.current) return;
            applyZoomAtPoint(nextZoom, pointX, pointY);
          }}
        >
          <div
            className="absolute inset-0 origin-top-left"
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
          >
            {textEditor && (
              <div ref={textEditorWrapRef} className="absolute z-[130]" style={{ left: textEditor.x, top: textEditor.y }}>
                <div
                  className="flex items-center gap-1 mb-1 px-1 py-0.5 rounded-md bg-slate-900/95 border border-slate-700"
                >
                  <button onMouseDown={(ev) => ev.preventDefault()} onClick={() => changeSelectedFontSize(-2)} className="w-5 h-5 rounded text-[10px] text-slate-300 hover:bg-slate-700" type="button">A-</button>
                  <button onMouseDown={(ev) => ev.preventDefault()} onClick={() => changeSelectedFontSize(2)} className="w-5 h-5 rounded text-[10px] text-slate-300 hover:bg-slate-700" type="button">A+</button>
                  <input
                    type="color"
                    value={textEditorColor}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onChange={(ev) => {
                      setTextEditorColor(ev.target.value);
                      applyTextCommand('foreColor', ev.target.value);
                    }}
                    className="w-5 h-5 p-0 border-0 bg-transparent"
                  />
                  <select
                    value={textEditorFont}
                    onChange={(ev) => {
                      setTextEditorFont(ev.target.value);
                      applyTextCommand('fontName', ev.target.value);
                    }}
                    className="h-5 text-[10px] bg-slate-800 text-slate-200 border border-slate-700 rounded px-1"
                  >
                    <option value="Inter">Inter</option>
                    <option value="Merriweather">Merriweather</option>
                    <option value="Fira Code">Fira Code</option>
                    <option value="Times New Roman">Times</option>
                  </select>
                </div>
                <div
                  ref={textInputRef}
                  contentEditable
                  suppressContentEditableWarning
                  onKeyDown={(ev) => {
                    if (ev.key === 'Escape') {
                      ev.preventDefault();
                      commitTextEditor(false);
                    }
                    if (ev.key === 'Enter' && !ev.shiftKey) {
                      ev.preventDefault();
                      commitTextEditor(true);
                    }
                  }}
                  onMouseUp={saveTextSelection}
                  onKeyUp={saveTextSelection}
                  onInput={saveTextSelection}
                  onMouseDown={(ev) => ev.stopPropagation()}
                  className="min-w-[160px] min-h-[56px] max-w-[420px] bg-slate-900/90 text-white border border-indigo-400 rounded-md p-2 text-[22px] leading-[1.35] outline-none"
                />
              </div>
            )}
            <canvas
              ref={canvasRef}
              onMouseDown={startDrawing}
              onMouseUp={stopDrawing}
              onMouseMove={draw}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchEnd={stopDrawing}
              onTouchMove={draw}
              className={`h-full w-full ${hideToolbar ? 'cursor-default' : isPanning ? 'cursor-grabbing' : 'cursor-crosshair'} touch-none bg-transparent`}
            />
          </div>
        </div>

        {!hideToolbar && (
          <div className="absolute right-3 bottom-3 z-[120] flex items-center gap-1 bg-slate-900/90 border border-slate-700 rounded-xl p-1">
            <button onClick={() => changeZoom(-0.1)} className="w-7 h-7 rounded-lg text-sm font-bold text-slate-200 hover:bg-slate-800" title="Zoom Out" type="button">-</button>
            <button onClick={resetZoom} className="px-2 h-7 rounded-lg text-[11px] font-bold text-slate-300 hover:bg-slate-800" title="Reset Zoom" type="button">{Math.round(zoom * 100)}%</button>
            <button onClick={() => changeZoom(0.1)} className="w-7 h-7 rounded-lg text-sm font-bold text-slate-200 hover:bg-slate-800" title="Zoom In" type="button">+</button>
          </div>
        )}
      </div>
    );
  }
);
