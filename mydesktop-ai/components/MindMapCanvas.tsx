import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Folder, Note, MindMapData, MindMapLink, MindMapNode } from '../types';

interface MindMapCanvasProps {
  noteId: string;
  initialData?: MindMapData;
  notes: Note[];
  folders: Folder[];
  onChange: (data: MindMapData) => void;
  onSelectionChange?: (selectedId: string | null) => void;
  onLinkModeChange?: (active: boolean) => void;
  enableTrackpadPinchZoom?: boolean;
}

export interface MindMapCanvasRef {
  addSiblingNode: () => void;
  addChildNode: () => void;
  deleteNode: () => void;
  toggleMarkNode: () => void;
  startNodeLink: () => void;
}

const NODE_W = 160;
const NODE_H = 44;
const LEVEL_GAP_X = 210;
const LEVEL_GAP_Y = 92;
const MIN_SCALE = 0.4;
const MAX_SCALE = 2.5;
const BRANCH_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#f59e0b', '#f472b6', '#fb7185', '#22d3ee', '#60a5fa'];
const createNodeId = () => `mm-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const createLinkId = () => `ln-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const clampScale = (value: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number(value.toFixed(2))));
const hexToRgba = (hex: string, alpha: number) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h;
  const num = Number.parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const alignNodesByLevel = (input: MindMapNode[]): MindMapNode[] => {
  if (!input.length) return input;
  const nodeMap = new Map(input.map((n) => [n.id, n]));
  const rootAnchorX = new Map<string, number>();
  const cache = new Map<string, { rootId: string; depth: number }>();

  const resolveDepth = (node: MindMapNode): { rootId: string; depth: number } => {
    const hit = cache.get(node.id);
    if (hit) return hit;

    const visited = new Set<string>();
    let current: MindMapNode | undefined = node;
    let depth = 0;

    while (current?.parentId) {
      if (visited.has(current.id)) break;
      visited.add(current.id);
      const parent = nodeMap.get(current.parentId);
      if (!parent) break;
      depth += 1;
      current = parent;
    }

    const rootId = current?.id ?? node.id;
    const result = { rootId, depth };
    cache.set(node.id, result);
    return result;
  };

  return input.map((node) => {
    const { rootId, depth } = resolveDepth(node);
    const anchor = rootAnchorX.get(rootId) ?? nodeMap.get(rootId)?.x ?? node.x;
    if (!rootAnchorX.has(rootId)) rootAnchorX.set(rootId, anchor);
    const alignedX = anchor + depth * LEVEL_GAP_X;
    return alignedX === node.x ? node : { ...node, x: alignedX };
  });
};

const createRoot = (): MindMapNode => ({
  id: createNodeId(),
  parentId: null,
  text: 'Central Topic',
  x: 300,
  y: 200,
  marked: false,
});

export const MindMapCanvas = forwardRef<MindMapCanvasRef, MindMapCanvasProps>(
  ({ noteId, initialData, notes, folders, onChange, onSelectionChange, onLinkModeChange, enableTrackpadPinchZoom = false }, ref) => {
    const [scale, setScale] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [nodes, setNodes] = useState<MindMapNode[]>([]);
    const [links, setLinks] = useState<MindMapLink[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
    const [notePickerNodeId, setNotePickerNodeId] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null);
    const dragRef = useRef<{
      id: string;
      offsetX: number;
      offsetY: number;
      startX: number;
      startY: number;
      moved: boolean;
    } | null>(null);
    const suppressClickUntilRef = useRef(0);
    const boardRef = useRef<HTMLDivElement>(null);
    const gestureStartScaleRef = useRef(1);
    const scaleRef = useRef(1);
    const offsetRef = useRef({ x: 0, y: 0 });
    const panRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

    useEffect(() => {
      const base = initialData?.nodes?.length ? initialData.nodes : [createRoot()];
      setNodes(alignNodesByLevel(base));
      setLinks(initialData?.links || []);
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setSelectedId(null);
      setEditingId(null);
      setContextMenu(null);
      setLinkSourceId(null);
      setNotePickerNodeId(null);
      onLinkModeChange?.(false);
    }, [noteId, onLinkModeChange]);

    useEffect(() => {
      if (nodes.length === 0) return;
      onChange({ nodes, links });
    }, [nodes, links, onChange]);

    useEffect(() => {
      onSelectionChange?.(selectedId);
    }, [selectedId, onSelectionChange]);

    useEffect(() => {
      scaleRef.current = scale;
    }, [scale]);

    useEffect(() => {
      offsetRef.current = offset;
    }, [offset]);

    useEffect(() => {
      const closeMenu = () => setContextMenu(null);
      document.addEventListener('click', closeMenu);
      return () => document.removeEventListener('click', closeMenu);
    }, []);

    useEffect(() => {
      if (!enableTrackpadPinchZoom) return;
      if (!boardRef.current) return;
      const board = boardRef.current;

      const handleGestureStart = (event: Event) => {
        const e = event as Event & { scale?: number; preventDefault: () => void };
        e.preventDefault();
        gestureStartScaleRef.current = scale;
      };

      const handleGestureChange = (event: Event) => {
        const e = event as Event & { scale?: number; preventDefault: () => void };
        e.preventDefault();
        const multiplier = typeof e.scale === 'number' ? e.scale : 1;
        const next = clampScale(gestureStartScaleRef.current * multiplier);
        if (!boardRef.current) return;
        applyScaleAt(next, boardRef.current.clientWidth / 2, boardRef.current.clientHeight / 2);
      };

      const handleGestureEnd = (event: Event) => {
        const e = event as Event & { preventDefault: () => void };
        e.preventDefault();
      };

      board.addEventListener('gesturestart', handleGestureStart as EventListener, { passive: false });
      board.addEventListener('gesturechange', handleGestureChange as EventListener, { passive: false });
      board.addEventListener('gestureend', handleGestureEnd as EventListener, { passive: false });

      return () => {
        board.removeEventListener('gesturestart', handleGestureStart as EventListener);
        board.removeEventListener('gesturechange', handleGestureChange as EventListener);
        board.removeEventListener('gestureend', handleGestureEnd as EventListener);
      };
    }, [scale, enableTrackpadPinchZoom]);

    const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
    const getChildren = (parentId: string | null) => nodes.filter((n) => n.parentId === parentId);
    const depthMap = useMemo(() => {
      const map = new Map<string, number>();
      const resolveDepth = (id: string): number => {
        const cached = map.get(id);
        if (typeof cached === 'number') return cached;

        let depth = 0;
        let currentId: string | null = id;
        const visited = new Set<string>();

        while (currentId) {
          if (visited.has(currentId)) {
            // Corrupted parent chain (cycle), treat as root depth to avoid recursion crash.
            depth = 0;
            break;
          }
          visited.add(currentId);
          const current = nodeMap.get(currentId);
          if (!current || !current.parentId) break;
          const parentCached = map.get(current.parentId);
          if (typeof parentCached === 'number') {
            depth += parentCached + 1;
            break;
          }
          depth += 1;
          currentId = current.parentId;
        }

        map.set(id, depth);
        return depth;
      };
      nodes.forEach((n) => {
        resolveDepth(n.id);
      });
      return map;
    }, [nodes, nodeMap]);
    const getDepth = (id: string) => depthMap.get(id) ?? 0;
    const branchRootMap = useMemo(() => {
      const map = new Map<string, string | null>();
      const resolveBranchRoot = (id: string): string | null => {
        const cached = map.get(id);
        if (cached !== undefined) return cached;

        const start = nodeMap.get(id);
        if (!start || !start.parentId) {
          map.set(id, null);
          return null;
        }

        let current = start;
        const visited = new Set<string>([id]);
        while (current.parentId) {
          const parent = nodeMap.get(current.parentId);
          if (!parent) break;
          if (!parent.parentId) {
            map.set(id, current.id);
            return current.id;
          }
          if (visited.has(parent.id)) break;
          visited.add(parent.id);
          current = parent;
        }

        map.set(id, start.id);
        return start.id;
      };

      nodes.forEach((n) => {
        resolveBranchRoot(n.id);
      });
      return map;
    }, [nodes, nodeMap]);
    const getBranchColor = (id: string) => {
      const branchRootId = branchRootMap.get(id);
      if (!branchRootId) return null;
      const hash = branchRootId.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
      return BRANCH_COLORS[hash % BRANCH_COLORS.length];
    };

    const toWorldPoint = (clientX: number, clientY: number) => {
      if (!boardRef.current) return { x: 0, y: 0 };
      const rect = boardRef.current.getBoundingClientRect();
      return {
        x: (clientX - rect.left - offsetRef.current.x) / scaleRef.current,
        y: (clientY - rect.top - offsetRef.current.y) / scaleRef.current,
      };
    };

    const applyScaleAt = (nextScale: number, pointX: number, pointY: number) => {
      const currentScale = scaleRef.current;
      const currentOffset = offsetRef.current;
      const worldX = (pointX - currentOffset.x) / currentScale;
      const worldY = (pointY - currentOffset.y) / currentScale;
      const nextOffset = {
        x: pointX - worldX * nextScale,
        y: pointY - worldY * nextScale,
      };
      setScale(nextScale);
      setOffset(nextOffset);
    };

    const finalizeInteractions = () => {
      if (panRef.current) {
        panRef.current = null;
        setIsPanning(false);
      }
      if (dragRef.current?.moved) {
        suppressClickUntilRef.current = Date.now() + 220;
      }
      dragRef.current = null;
    };

    useEffect(() => {
      const handleWindowMouseUp = () => finalizeInteractions();
      window.addEventListener('mouseup', handleWindowMouseUp);
      return () => window.removeEventListener('mouseup', handleWindowMouseUp);
    }, []);

    const zoomBy = (delta: number) => {
      if (!boardRef.current) return;
      const next = clampScale(scaleRef.current + delta);
      if (next === scaleRef.current) return;
      applyScaleAt(next, boardRef.current.clientWidth / 2, boardRef.current.clientHeight / 2);
    };

    const addNodeDirect = (node: MindMapNode) => {
      setNodes((prev) => alignNodesByLevel([...prev, node]));
      setSelectedId(node.id);
      setEditingId(node.id);
    };

    const addRootNode = (x = 300, y = 200) => {
      addNodeDirect({ id: createNodeId(), parentId: null, text: 'New Node', x, y, marked: false });
    };

    const addChildNode = (nodeId: string) => {
      const parent = nodeMap.get(nodeId);
      if (!parent) return;
      const children = getChildren(parent.id);
      const nextY = children.length ? Math.max(...children.map((c) => c.y)) + LEVEL_GAP_Y : parent.y;
      addNodeDirect({
        id: createNodeId(),
        parentId: parent.id,
        text: 'New Node',
        x: parent.x + LEVEL_GAP_X,
        y: nextY,
        marked: false,
      });
    };

    const addSiblingNode = (nodeId: string) => {
      const current = nodeMap.get(nodeId);
      if (!current) return;
      if (current.parentId === null) {
        const newParentId = createNodeId();
        const siblingId = createNodeId();
        const parentNode: MindMapNode = {
          id: newParentId,
          parentId: null,
          text: 'Parent',
          x: current.x - LEVEL_GAP_X,
          y: current.y,
          marked: false,
        };
        const siblingNode: MindMapNode = {
          id: siblingId,
          parentId: newParentId,
          text: 'New Node',
          x: current.x,
          y: current.y + LEVEL_GAP_Y,
          marked: false,
        };
        setNodes((prev) =>
          alignNodesByLevel(
            prev
              .map((n) => (n.id === current.id ? { ...n, parentId: newParentId } : n))
              .concat(parentNode, siblingNode)
          )
        );
        setSelectedId(siblingId);
        setEditingId(siblingId);
        return;
      }
      const siblings = getChildren(current.parentId);
      const nextY = siblings.length ? Math.max(...siblings.map((s) => s.y)) + LEVEL_GAP_Y : current.y + LEVEL_GAP_Y;
      addNodeDirect({
        id: createNodeId(),
        parentId: current.parentId,
        text: 'New Node',
        x: current.x,
        y: nextY,
        marked: false,
      });
    };

    const addParentNode = (nodeId: string) => {
      const current = nodeMap.get(nodeId);
      if (!current) return;
      const newParentId = createNodeId();
      const parentNode: MindMapNode = {
        id: newParentId,
        parentId: current.parentId,
        text: 'New Parent',
        x: current.x - LEVEL_GAP_X,
        y: current.y,
        marked: false,
      };
      setNodes((prev) =>
        alignNodesByLevel(prev.map((n) => (n.id === current.id ? { ...n, parentId: newParentId } : n)).concat(parentNode))
      );
      setSelectedId(newParentId);
      setEditingId(newParentId);
    };

    const deleteNodeById = (nodeId: string) => {
      const idsToRemove = new Set<string>([nodeId]);
      let changed = true;
      while (changed) {
        changed = false;
        nodes.forEach((n) => {
          if (n.parentId && idsToRemove.has(n.parentId) && !idsToRemove.has(n.id)) {
            idsToRemove.add(n.id);
            changed = true;
          }
        });
      }
      setNodes((prev) => alignNodesByLevel(prev.filter((n) => !idsToRemove.has(n.id))));
      setLinks((prev) => prev.filter((l) => !idsToRemove.has(l.sourceId) && !idsToRemove.has(l.targetId)));
      setSelectedId(null);
      setEditingId(null);
      if (linkSourceId && idsToRemove.has(linkSourceId)) {
        setLinkSourceId(null);
        onLinkModeChange?.(false);
      }
    };

    const toggleMarkById = (nodeId: string) => {
      setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, marked: !n.marked } : n)));
      setSelectedId(nodeId);
    };

    const startNodeLink = () => {
      if (!selectedId) return;
      if (linkSourceId === selectedId) {
        setLinkSourceId(null);
        onLinkModeChange?.(false);
        return;
      }
      setLinkSourceId(selectedId);
      suppressClickUntilRef.current = 0;
      onLinkModeChange?.(true);
    };

    const linkNodes = (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      const exist = links.some(
        (l) => (l.sourceId === sourceId && l.targetId === targetId) || (l.sourceId === targetId && l.targetId === sourceId)
      );
      if (exist) return;
      setLinks((prev) => [...prev, { id: createLinkId(), sourceId, targetId }]);
    };

    useImperativeHandle(ref, () => ({
      addSiblingNode: () => {
        if (!selectedId) return;
        addSiblingNode(selectedId);
      },
      addChildNode: () => {
        if (!selectedId) return;
        addChildNode(selectedId);
      },
      deleteNode: () => {
        if (!selectedId) return;
        deleteNodeById(selectedId);
      },
      toggleMarkNode: () => {
        if (!selectedId) return;
        toggleMarkById(selectedId);
      },
      startNodeLink,
    }));

    const handleBoardDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('.mindmap-node')) return;
      const point = toWorldPoint(e.clientX, e.clientY);
      addRootNode(point.x - NODE_W / 2, point.y - NODE_H / 2);
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      if (panRef.current) {
        const dx = e.clientX - panRef.current.startX;
        const dy = e.clientY - panRef.current.startY;
        setOffset({
          x: panRef.current.originX + dx,
          y: panRef.current.originY + dy,
        });
        return;
      }
      if (!dragRef.current || !boardRef.current) return;
      const point = toWorldPoint(e.clientX, e.clientY);
      const nextX = point.x - dragRef.current.offsetX;
      const nextY = point.y - dragRef.current.offsetY;
      const dx = Math.abs(e.clientX - dragRef.current.startX);
      const dy = Math.abs(e.clientY - dragRef.current.startY);
      if (dx > 3 || dy > 3) dragRef.current.moved = true;
      setNodes((prev) => prev.map((n) => (n.id === dragRef.current!.id ? { ...n, x: nextX, y: nextY } : n)));
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      const isNodeTarget = Boolean((e.target as HTMLElement).closest('.mindmap-node'));
      if (e.ctrlKey && enableTrackpadPinchZoom) e.preventDefault();
      if (isNodeTarget) return;

      // Touchpad pinch on Chromium browsers emits wheel with ctrlKey=true.
      if (e.ctrlKey && enableTrackpadPinchZoom) {
        if (!boardRef.current) return;
        const rect = boardRef.current.getBoundingClientRect();
        const pointX = e.clientX - rect.left;
        const pointY = e.clientY - rect.top;
        const delta = e.deltaY > 0 ? -0.06 : 0.06;
        const next = clampScale(scaleRef.current + delta);
        if (next !== scaleRef.current) applyScaleAt(next, pointX, pointY);
        return;
      }

      e.preventDefault();
      if (!boardRef.current) return;
      const rect = boardRef.current.getBoundingClientRect();
      const pointX = e.clientX - rect.left;
      const pointY = e.clientY - rect.top;
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const next = clampScale(scaleRef.current + delta);
      if (next !== scaleRef.current) applyScaleAt(next, pointX, pointY);
    };

    const buildRoundedOrthogonalPath = (
      sx: number,
      sy: number,
      tx: number,
      ty: number,
      preferredTrunkX: number,
      minStub = 34
    ) => {
      if (Math.abs(ty - sy) < 3) {
        return `M ${sx} ${sy} L ${tx} ${ty}`;
      }

      const left = Math.min(sx, tx);
      const right = Math.max(sx, tx);
      let trunkX = preferredTrunkX;
      if (sx <= tx) {
        trunkX = Math.max(sx + minStub, Math.min(tx - minStub, trunkX));
      } else {
        trunkX = Math.min(sx - minStub, Math.max(tx + minStub, trunkX));
      }
      trunkX = Math.min(right - 2, Math.max(left + 2, trunkX));
      const spanA = Math.abs(trunkX - sx);
      const spanB = Math.abs(tx - trunkX);
      const radius = Math.max(4, Math.min(16, spanA * 0.35, spanB * 0.35, Math.abs(ty - sy) * 0.3));
      const dirY = ty >= sy ? 1 : -1;
      const dirXIn = trunkX >= sx ? 1 : -1;
      const dirXOut = tx >= trunkX ? 1 : -1;

      const inTurnStartX = trunkX - dirXIn * radius;
      const outTurnEndX = trunkX + dirXOut * radius;
      const verticalEndY = ty - dirY * radius;

      return [
        `M ${sx} ${sy}`,
        `L ${inTurnStartX} ${sy}`,
        `Q ${trunkX} ${sy} ${trunkX} ${sy + dirY * radius}`,
        `L ${trunkX} ${verticalEndY}`,
        `Q ${trunkX} ${ty} ${outTurnEndX} ${ty}`,
        `L ${tx} ${ty}`,
      ].join(' ');
    };

    const buildHierarchyPath = (parent: MindMapNode, child: MindMapNode) => {
      const sx = parent.x + NODE_W;
      const sy = parent.y + NODE_H / 2;
      const tx = child.x;
      const ty = child.y + NODE_H / 2;
      const trunkX = sx + (tx >= sx ? Math.min(92, Math.max(38, Math.abs(tx - sx) * 0.45)) : -Math.min(92, Math.max(38, Math.abs(tx - sx) * 0.45)));
      return buildRoundedOrthogonalPath(sx, sy, tx, ty, trunkX);
    };

    const buildLinkPath = (source: MindMapNode, target: MindMapNode, id: string) => {
      const sx = source.x + NODE_W / 2;
      const sy = source.y + NODE_H / 2;
      const tx = target.x + NODE_W / 2;
      const ty = target.y + NODE_H / 2;
      const hash = Array.from(id).reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
      const direction = hash % 2 === 0 ? 1 : -1;
      const bend = direction * Math.min(96, Math.max(42, Math.abs(tx - sx) * 0.24));
      const trunkX = (sx + tx) / 2 + bend;
      return buildRoundedOrthogonalPath(sx, sy, tx, ty, trunkX, 48);
    };

    const renderFolderTree = (parentId: string | null, depth = 0) =>
      folders
        .filter((f) => f.parentId === parentId)
        .map((folder) => (
          <div key={folder.id}>
            <div className="text-[11px] text-slate-400 font-bold" style={{ paddingLeft: `${depth * 12}px` }}>
              {folder.name}
            </div>
            {notes
              .filter((n) => n.parentId === folder.id && n.type !== 'mindmap')
              .map((note) => (
                <button
                  key={note.id}
                  onClick={() => {
                    if (!notePickerNodeId) return;
                    setNodes((prev) =>
                      prev.map((n) => (n.id === notePickerNodeId ? { ...n, linkedNoteId: note.id, linkedNoteTitle: note.title } : n))
                    );
                    setNotePickerNodeId(null);
                  }}
                  className="w-full text-left text-xs text-slate-200 hover:bg-slate-800 rounded px-2 py-1"
                  style={{ paddingLeft: `${depth * 12 + 12}px` }}
                  type="button"
                >
                  {note.title || 'Untitled'}
                </button>
              ))}
            {renderFolderTree(folder.id, depth + 1)}
          </div>
        ));

    const getNodeClassName = (node: MindMapNode) => {
      const selected = selectedId === node.id;
      const depth = getDepth(node.id);
      const branchColor = getBranchColor(node.id);
      const isBranchColored = !node.marked && depth >= 1 && !!branchColor;

      if (node.marked) {
        return selected
          ? 'mindmap-node group absolute w-40 min-h-[44px] rounded-xl border px-2 py-1.5 shadow-lg transition-colors border-amber-400 bg-amber-500/10 text-amber-100'
          : 'mindmap-node group absolute w-40 min-h-[44px] rounded-xl border px-2 py-1.5 shadow-lg transition-colors border-amber-500/60 bg-slate-900 text-amber-200';
      }

      if (isBranchColored) {
        return 'mindmap-node group absolute w-40 min-h-[44px] rounded-xl border px-2 py-1.5 shadow-lg transition-colors bg-slate-900';
      }

      return selected
        ? 'mindmap-node group absolute w-40 min-h-[44px] rounded-xl border px-2 py-1.5 shadow-lg transition-colors border-indigo-500 bg-slate-800 text-white'
        : 'mindmap-node group absolute w-40 min-h-[44px] rounded-xl border px-2 py-1.5 shadow-lg transition-colors border-slate-700 bg-slate-900 text-slate-100';
    };

    const getNodeStyle = (node: MindMapNode): React.CSSProperties => {
      const selected = selectedId === node.id;
      const depth = getDepth(node.id);
      const branchColor = getBranchColor(node.id);
      const base: React.CSSProperties = { left: node.x, top: node.y };

      if (!node.marked && depth >= 1 && branchColor) {
        base.borderColor = selected ? branchColor : hexToRgba(branchColor, 0.68);
        base.backgroundColor = selected ? hexToRgba(branchColor, 0.24) : hexToRgba(branchColor, 0.14);
        base.color = selected ? '#f8fafc' : '#e2e8f0';
      }

      return base;
    };

    return (
      <div
        ref={boardRef}
        className={`w-full h-full rounded-2xl border border-slate-800/60 bg-slate-900/20 relative overflow-hidden ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
        onDoubleClick={handleBoardDoubleClick}
        onWheel={handleWheel}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest('.mindmap-node')) return;
          panRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            originX: offsetRef.current.x,
            originY: offsetRef.current.y,
          };
          setIsPanning(true);
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={finalizeInteractions}
        onMouseLeave={() => {
          // Keep refs until real mouseup for smoother cross-boundary dragging.
        }}
      >
        <div
          className="absolute inset-0 origin-top-left"
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transformOrigin: '0 0' }}
        >
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {nodes.map((n) => {
            if (!n.parentId) return null;
            const parent = nodeMap.get(n.parentId);
            if (!parent) return null;
            const childColor = getBranchColor(n.id);
            return (
              <path
                key={`${parent.id}-${n.id}`}
                d={buildHierarchyPath(parent, n)}
                stroke={n.marked ? '#f59e0b' : childColor || '#64748b'}
                strokeWidth="2"
                fill="none"
              />
            );
          })}
          {links.map((l) => {
            const source = nodeMap.get(l.sourceId);
            const target = nodeMap.get(l.targetId);
            if (!source || !target) return null;
            const linkColor = getBranchColor(l.sourceId) || getBranchColor(l.targetId) || '#64748b';
            return (
              <path
                key={l.id}
                d={buildLinkPath(source, target, l.id)}
                stroke={linkColor}
                strokeWidth="2"
                fill="none"
              />
            );
          })}
        </svg>

        {nodes.map((node) => (
          <div
            key={node.id}
            data-node-depth={getDepth(node.id)}
            className={getNodeClassName(node)}
            style={getNodeStyle(node)}
            onMouseDown={(e) => {
              if (linkSourceId) return;
              if (e.button !== 0) return;
              if (e.detail > 1) return;
              if (editingId === node.id) return;
              if (!boardRef.current) return;
              e.preventDefault();
              e.stopPropagation();
              const nodeRect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
              dragRef.current = {
                id: node.id,
                offsetX: (e.clientX - nodeRect.left) / scaleRef.current,
                offsetY: (e.clientY - nodeRect.top) / scaleRef.current,
                startX: e.clientX,
                startY: e.clientY,
                moved: false,
              };
              setSelectedId(node.id);
            }}
            onClick={(e) => {
              if (linkSourceId) {
                if (linkSourceId !== node.id) linkNodes(linkSourceId, node.id);
                setLinkSourceId(null);
                onLinkModeChange?.(false);
                return;
              }
              if (Date.now() < suppressClickUntilRef.current) {
                e.preventDefault();
                e.stopPropagation();
                return;
              }
              setSelectedId(node.id);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setSelectedId(node.id);
              setContextMenu({ x: e.clientX, y: e.clientY, nodeId: node.id });
            }}
            onDoubleClick={(e) => {
              if (Date.now() < suppressClickUntilRef.current) return;
              e.preventDefault();
              e.stopPropagation();
              dragRef.current = null;
              setSelectedId(node.id);
              setEditingId(node.id);
            }}
            onDragStart={(e) => e.preventDefault()}
          >
            {node.parentId && (
              <button
                className="absolute -left-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full border border-slate-600 bg-slate-900 text-slate-300 text-xs hidden group-hover:flex items-center justify-center hover:border-slate-400 hover:text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  addSiblingNode(node.id);
                }}
                type="button"
                title="Add sibling"
              >
                +
              </button>
            )}
            <button
              className="absolute -right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full border border-slate-600 bg-slate-900 text-slate-300 text-xs hidden group-hover:flex items-center justify-center hover:border-slate-400 hover:text-white"
              onClick={(e) => {
                e.stopPropagation();
                addChildNode(node.id);
              }}
              type="button"
              title="Add child"
            >
              +
            </button>
            {node.marked && (
              <span className="absolute -top-2 -right-2 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black">
                !
              </span>
            )}

            {editingId === node.id ? (
              <input
                autoFocus
                value={node.text}
                onChange={(e) =>
                  setNodes((prev) => prev.map((n) => (n.id === node.id ? { ...n, text: e.target.value } : n)))
                }
                onBlur={() => setEditingId(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') setEditingId(null);
                }}
                className="w-full bg-transparent text-xs font-semibold outline-none"
              />
            ) : (
              <div className="w-full text-xs font-semibold leading-5 select-none break-words">
                {node.text || 'New Node'}
              </div>
            )}

            {node.linkedNoteTitle && (
              <div className="mt-1 text-[10px] text-cyan-300 border-t border-slate-700/60 pt-1 truncate">
                笔记: {node.linkedNoteTitle}
              </div>
            )}
          </div>
        ))}
        </div>

        <div className="absolute right-3 bottom-3 z-[30] flex items-center gap-1 bg-slate-900/90 border border-slate-700 rounded-xl p-1">
          <button
            onClick={() => zoomBy(-0.1)}
            className="w-7 h-7 rounded-lg text-sm font-bold text-slate-200 hover:bg-slate-800"
            type="button"
          >
            -
          </button>
          <span className="text-[10px] text-slate-400 min-w-[38px] text-center">{Math.round(scale * 100)}%</span>
          <button
            onClick={() => zoomBy(0.1)}
            className="w-7 h-7 rounded-lg text-sm font-bold text-slate-200 hover:bg-slate-800"
            type="button"
          >
            +
          </button>
        </div>

        {contextMenu && (
          <div
            className="fixed z-[9999] bg-slate-900 border border-slate-700 rounded-lg shadow-2xl py-1 min-w-[160px]"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button onClick={() => { addParentNode(contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800" type="button">新增上级节点</button>
            <button onClick={() => { addChildNode(contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800" type="button">新增下级节点</button>
            <button onClick={() => { toggleMarkById(contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-2 text-xs text-amber-300 hover:bg-slate-800" type="button">标记节点</button>
            <button onClick={() => { setNotePickerNodeId(contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-2 text-xs text-cyan-300 hover:bg-slate-800" type="button">笔记关联</button>
            <button onClick={() => { deleteNodeById(contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-2 text-xs text-red-300 hover:bg-slate-800" type="button">删除节点</button>
          </div>
        )}

        {notePickerNodeId && (
          <div className="fixed inset-0 z-[9998] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md max-h-[70vh] overflow-y-auto custom-scrollbar bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-black text-white">选择关联笔记</h3>
                <button onClick={() => setNotePickerNodeId(null)} className="text-xs text-slate-400 hover:text-white" type="button">关闭</button>
              </div>
              <div className="space-y-1">{renderFolderTree(null)}</div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

MindMapCanvas.displayName = 'MindMapCanvas';
