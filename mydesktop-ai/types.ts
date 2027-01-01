
export interface NoteStyle {
  fontFamily: string;
  fontSize: string;
  color: string;
}

export interface Notebook {
  id: string;
  name: string;
  createdAt: number;
}

export interface Folder {
  id: string;
  notebookId: string;
  parentId: string | null;
  name: string;
  color: string;
}

export interface InlineBlock {
  id: string;
  type: 'excel' | 'mindmap';
  data: any;
}

export interface MindMapNode {
  id: string;
  parentId: string | null;
  text: string;
  x: number;
  y: number;
  marked?: boolean;
  linkedNoteId?: string;
  linkedNoteTitle?: string;
}

export interface MindMapLink {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface MindMapData {
  nodes: MindMapNode[];
  links?: MindMapLink[];
}

export interface Note {
  id: string;
  parentId: string;
  title: string;
  content: string;
  inkData?: string;
  mindMapData?: MindMapData;
  tags: string[];
  updatedAt: number;
  style?: NoteStyle;
  type: 'text' | 'handwriting' | 'mindmap';
  blocks?: InlineBlock[];
  isImportant?: boolean;
}

export interface ProjectTask {
  id: string;
  title: string;
  start?: string; // YYYY-MM-DD for calendar
  end?: string;   // YYYY-MM-DD for calendar
  status: 'todo' | 'done';
  type: 'calendar' | 'time';
  color?: string;
  content?: string; // Description
  createdAt: number;
}

export type ViewMode = 'notes' | 'canvas' | 'timeline' | 'graph' | 'settings' | 'vault';
