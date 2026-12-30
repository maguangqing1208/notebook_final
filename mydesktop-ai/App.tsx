
import React, { useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react';
import { 
  Plus, 
  FileText, 
  PenTool, 
  Calendar, 
  ChevronRight, 
  ChevronDown,
  Wand2,
  Sigma,
  Book,
  Edit2,
  FolderPlus,
  FilePlus,
  Menu,
  X,
  Trash2,
  Download,
  Type as TypeIcon,
  Palette,
  Maximize2,
  FileCode,
  Share2,
  Settings2,
  ChevronUp,
  Circle,
  CheckCircle2,
  ListTodo,
  Folder,
  Image as ImageIcon,
  FileUp,
  Columns,
  Table as TableIcon,
  Heading1,
  List as ListIcon,
  Upload,
  FileDown,
  Printer,
  Check,
  File as FileGenericIcon,
  Paperclip,
  Star,
  Copy,
  Bold,
  Italic,
  Underline,
  ArrowUp,
  ArrowDown,
  MoreVertical,
  Filter,
  Languages,
  Globe,
  Search,
  Link as LinkIcon,
  Camera,
  Mic,
  Lock,
  Unlock
} from 'lucide-react';
import { Note, Notebook, Folder as FolderType, ProjectTask, ViewMode, NoteStyle, InlineBlock, MindMapData, MindMapNode } from './types';
import { HandwritingCanvas, HandwritingCanvasRef } from './components/HandwritingCanvas';
import { MindMapCanvas, MindMapCanvasRef } from './components/MindMapCanvas';
import { geminiService } from './services/geminiService';
const AgentVault = lazy(() => import('./components/AgentVault').then(m => ({ default: m.AgentVault })));
import ProjectBrowser from './components/ProjectBrowser';
import {useFileSync} from './components/useFileSync';
import {templateFolders,uniqueProjectTitle} from './services/projectFiles.mjs';
import {folderTrail} from './components/KnowledgeLibrary';
import FileKind from './components/FileKind';
import Sidebar from './components/Sidebar';
import WorkspaceChat, {type ChatRequest} from './components/WorkspaceChat';
import BrandMark from './components/BrandMark';
import WorkspaceDrawer, { SlidingDrawer, workspaceItems, type WorkspaceModule } from './components/WorkspaceDrawer';
import {useLiveModels} from './components/useLiveModels';
import ModelHub,{ModelQuotaStrip,loadHub,storeHub,type HubData} from './components/ModelHub';
import StorageUpgrade, { type StorageStatus, FREE_STORAGE_BYTES } from './components/StorageUpgrade';
import { apiGet } from './services/apiClient';
import { recognizeImage } from './services/imageRecognition';

const GraphView = lazy(() => import('./components/GraphView').then((m) => ({ default: m.GraphView })));
const ProjectTimeline = lazy(() => import('./components/ProjectTimeline').then((m) => ({ default: m.ProjectTimeline })));
const ExcelGrid = lazy(() => import('./components/ExcelGrid').then((m) => ({ default: m.ExcelGrid })));

let mathliveConvert: ((latex: string) => string) | null = null;
let mathlivePromise: Promise<(latex: string) => string> | null = null;

const ensureMathlive = async (): Promise<(latex: string) => string> => {
  if (mathliveConvert) return mathliveConvert;
  if (!mathlivePromise) {
    mathlivePromise = (async () => {
      await import('mathlive/static.css');
      const mod = await import('mathlive');
      return mod.convertLatexToMarkup as (latex: string) => string;
    })();
  }
  mathliveConvert = await mathlivePromise;
  return mathliveConvert;
};

// --- Translation Data ---
const BASE_TRANSLATION = {
  appTitle: 'athelenena',
  subtitle: 'AI Workspace',
  notes: 'Notes',
  mindmap: 'Mind Map',
  graph: 'Graph',
  aiWorkspace: 'AI workspace',
  aiWorkspaceUpgradePay: 'AI Workspace Upgrade Payment',
  aiWorkspaceFeatureLocked: 'AI Workspace features are available for free. Upgrade storage beyond 30 MB.',
  rootFolderName: 'My Notebook',
  aiWorkspacePersonalKb: 'Personal Knowledge Base',
  aiWorkspaceMagicSummary: 'Magic Summary Assistant',
  aiWorkspaceCollab: 'Collaboration Assistant',
  handwriting: 'Ink',
  timeline: 'Timeline',
  font: 'Font',
  size: 'Size',
  color: 'Color',
  hierarchy: 'Level',
  excelInsert: 'Insert Excel',
  keyPoints: 'Key Points',
  symbolInsert: 'Insert Symbol',
  formulaInsert: 'Insert Formula',
  md: 'MD',
  latex: 'LaTeX',
  importFile: 'Import File',
  importImage: 'Import Image',
  importAudio: 'Import Audio',
  recordMemo: 'Record Memo',
  recordingStop: 'Stop & Transcribe',
  recordingTranscribing: 'Transcribing...',
  recordingSecureHint: 'Recording requires HTTPS or localhost.',
  recordingPermissionDenied: 'Microphone permission denied. Please allow microphone access in browser settings.',
  recordingNoDevice: 'No microphone device detected.',
  recordingDeviceBusy: 'Microphone is busy or unavailable. Please close other apps using it and retry.',
  recordingUnsupported: 'Current browser does not support recording.',
  recordingUnknownWithDetail: 'Recording failed. Browser detail:',
  recordingFailed: 'Recording failed. Please check microphone permission.',
  recordingTranscribeFailed: 'Transcription failed. Please check AI service configuration or quota.',
  recordingTranscribeFailedWithDetail: 'Transcription failed:',
  recordingQuotaExceeded: 'AI transcription quota exhausted. Please update billing/quota and retry.',
  recordingAudioSaved: 'Transcription failed, but this recording was saved into your note.',
  recordingNoSpeech: 'No valid audio detected. Please try again.',
  handwritingMode: 'Ink Mode',
  on: 'ON',
  off: 'OFF',
  originalFile: 'Original',
  download: 'Download',
  formatFile: 'Formatted',
  newFolder: 'New Folder',
  newNote: 'New Note',
  newHandwriting: 'New Ink',
  newMindmap: 'New Mind Map',
  untitled: 'Untitled',
  untitledHandwriting: 'Untitled Ink',
  untitledMindmap: 'Untitled Mind Map',
  copyNote: 'Duplicate',
  addAbove: 'Add Above',
  addBelow: 'Add Below',
  markImportant: 'Mark Important',
  deleteNote: 'Delete',
  confirmDelete: 'Are you sure you want to delete this note?',
  deleteSelected: 'Delete Selected',
  clearSelection: 'Clear Selection',
  loading: 'AI Processing...',
  defaultFont: 'Default',
  h1: 'Heading 1 (H1)',
  h2: 'Heading 2 (H2)',
  h3: 'Heading 3 (H3)',
  list: 'Bullet List',
  linkNote: 'Link to Note',
  selectNoteToLink: 'Select note to link',
  white: 'White',
  gray: 'Gray',
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  cyan: 'Cyan',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
  planByCalendar: 'Plan by Calendar',
  planByTime: 'Plan by Time',
  calendarDesc: 'Manage projects with daily timeline views',
  timeDesc: 'Simple task list, strike through when done',
  back: 'Back',
  newTask: 'New',
  newCalendarTask: 'New Event',
  newTimeTask: 'New Task',
  taskTitle: 'Title',
  taskDesc: 'Description',
  startDate: 'Start Date',
  endDate: 'End Date',
  save: 'Save',
  cancel: 'Cancel',
  noTasks: 'No tasks yet'
  ,
  close: 'Close',
  hide: 'Hide',
  signOut: 'Sign out',
  notebookUsage: 'Notebook Usage',
  notebookFreeSpace70: 'Free space 30MB',
  storageLimitReached: 'Storage limit reached (30MB). You cannot save more data.',
  filterShowAllFiles: 'Show All Files',
  filterShowMarkedOnly: 'Show Marked Files Only',
  searchMatches: 'Matches',
  searchTypeKeyword: 'Type a keyword to search',
  searchNoMatches: 'No matches found',
  searchNoteLabel: 'Note',
  searchTitleHit: 'Title hit',
  searchContentHit: 'Content hit',
  symbolInsertTitle: 'Symbol Insert',
  formulaInsertTitle: 'Formula Insert',
  formulaFraction: 'Fraction',
  formulaRoot: 'Root',
  formulaSuperscript: 'Superscript',
  formulaSubscript: 'Subscript',
  formulaIntegralLimits: 'Integral Limits',
  formulaSummationLimits: 'Summation Limits',
  formulaProductLimits: 'Product Limits',
  formulaHandwritingOcr: 'Handwriting OCR',
  formulaPlaceholder: 'Type formula (supports LaTeX style), e.g. \\int_{a}^{b} f(x)dx',
  formulaConverting: 'Converting...',
  formulaInsertAction: 'Insert',
  formulaPrintPreview: 'Print Preview',
  formulaHandwriteHint: 'Handwrite formula, then click magic wand',
  noFormulaDetected: 'No formula detected from handwriting.',
  audioToText: 'Audio to Text',
  audioTranscript: 'Transcript',
  audioTranscribing: 'Transcribing...',
  audioTranscriptApply: 'Apply to Note',
  audioTranscriptPlaceholder: 'Transcribed text appears here. You can edit it directly.',
  audioDownload: 'Download',
  audioPlaybackSpeed: 'Playback Speed',
  audioRenameHint: 'Double-click name to rename',
  takePhoto: 'Take Photo',
  openCamera: 'Open Camera',
  cameraOpenFailed: 'Unable to access camera. Please check browser permissions.',
  cameraSecureHint: 'Camera requires HTTPS or localhost.',
  zoom: 'Zoom',
  ocr: 'OCR',
  crop: 'Crop',
  mark: 'Mark',
  unmark: 'Unmark',
  imageInfo: 'Image Info',
  photoOcrRunning: 'Recognizing...',
  photoOcrTitle: 'OCR Notes',
  photoOcrPlaceholder: 'OCR result appears here. You can edit it directly.',
  textFormatItalic: 'Italic',
  textFormatBold: 'Bold',
  textFormatUnderline: 'Underline',
  exportWord: 'Word (.doc)',
  exportText: 'Text (.txt)',
  exportPdf: 'PDF'
  ,
  symbolGroupCommon: 'Common',
  symbolGroupArrows: 'Arrows',
  symbolGroupMath: 'Math',
  symbolGroupGreek: 'Greek',
  mindMapBadge: 'MIND MAP',
  deleteBlock: 'Delete Block',
  mindMapDoubleClickEdit: 'Double-click to edit',
  mindMapDoubleClickEditTitle: 'Double-click to edit mind map',
  mindMapAddSibling: 'Add sibling node',
  mindMapAddChild: 'Add child node',
  mindMapDeleteNode: 'Delete node',
  mindMapMarkNode: 'Mark node',
  mindMapLinkNode: 'Link node',
  confirmDeleteFolder: 'Are you sure you want to delete this category?',
  confirmDeleteFolderWithNotes: 'This category contains notes. Delete this category and all related notes?'
};

const TRANSLATIONS = {
  'zh-CN': {
    ...BASE_TRANSLATION,
    appTitle: 'athelenena',
    notes: '笔记',
    mindmap: '思维导图',
    graph: '图谱',
    aiWorkspace: 'AI 工作台',
    aiWorkspaceUpgradePay: 'AI工作台升级付费',
    aiWorkspaceFeatureLocked: 'AI 工作台功能免费开放，空间超过30M需升级。',
    rootFolderName: '我的笔记本',
    aiWorkspacePersonalKb: '个人知识库',
    aiWorkspaceMagicSummary: '魔法总结助手',
    aiWorkspaceCollab: '协同助手',
    handwriting: '手写',
    timeline: '进度',
    font: '字体',
    size: '大小',
    color: '颜色',
    hierarchy: '层级',
    defaultFont: '默认字体',
    h1: '标题 1 (H1)',
    h2: '标题 2 (H2)',
    h3: '标题 3 (H3)',
    list: '无序列表',
    excelInsert: 'EXCEL插入',
    keyPoints: '要点',
    symbolInsert: '符号插入',
    formulaInsert: '公式插入',
    importFile: '导入文件',
    importImage: '导入图片',
    importAudio: '导入音频',
    recordMemo: '录音纪要',
    recordingStop: '停止并转写',
    recordingTranscribing: '转写中...',
    recordingSecureHint: '录音功能需要在 HTTPS 或 localhost 环境下使用。',
    recordingPermissionDenied: '麦克风权限被拒绝，请在浏览器设置中允许麦克风权限。',
    recordingNoDevice: '未检测到麦克风设备。',
    recordingDeviceBusy: '麦克风被占用或不可用，请关闭其他占用麦克风的应用后重试。',
    recordingUnsupported: '当前浏览器不支持录音功能。',
    recordingUnknownWithDetail: '录音失败，浏览器返回信息：',
    recordingFailed: '录音失败，请检查麦克风权限后重试。',
    recordingTranscribeFailed: '转写失败，请检查 AI 服务配置或配额。',
    recordingTranscribeFailedWithDetail: '转写失败：',
    recordingQuotaExceeded: 'AI 转写额度已用尽，请补充配额或更换可用的 API Key 后重试。',
    recordingAudioSaved: '转写失败，但本次录音已保存到笔记中。',
    recordingNoSpeech: '未检测到有效音频，请重试。',
    handwritingMode: '手写',
    on: '开',
    off: '关',
    originalFile: '源文件',
    download: '下载',
    formatFile: '格式文件',
    newFolder: '新建文件夹',
    newNote: '新建笔记',
    newHandwriting: '新建手写',
    newMindmap: '新建思维导图',
    untitled: '未命名笔记',
    untitledHandwriting: '未命名手写',
    untitledMindmap: '未命名思维导图',
    copyNote: '复制',
    addAbove: '向上添加',
    addBelow: '向下添加',
    markImportant: '标记重要',
    deleteNote: '删除',
    confirmDelete: '确定要删除这条笔记吗？',
    deleteSelected: '删除所选',
    clearSelection: '清除选择',
    loading: 'AI处理中...',
    linkNote: '关联笔记',
    selectNoteToLink: '选择要关联的笔记',
    planByCalendar: '按日历规划进度',
    planByTime: '按时间规划进度',
    calendarDesc: '按天管理项目安排',
    timeDesc: '任务清单模式，完成后划线',
    back: '返回',
    newTask: '新建',
    newCalendarTask: '新建日程',
    newTimeTask: '新建任务',
    taskTitle: '标题',
    taskDesc: '描述',
    startDate: '开始日期',
    endDate: '结束日期',
    save: '保存',
    cancel: '取消',
    noTasks: '暂无任务'
    ,
    close: '关闭',
    hide: '隐藏',
    signOut: '退出登录',
    notebookUsage: '笔记空间使用',
    notebookFreeSpace70: '免费使用空间30MB',
    storageLimitReached: '已达到 30MB 空间上限，无法继续存储。',
    filterShowAllFiles: '显示全部文件',
    filterShowMarkedOnly: '仅显示已标记',
    searchMatches: '匹配结果',
    searchTypeKeyword: '输入关键词开始搜索',
    searchNoMatches: '未找到匹配结果',
    searchNoteLabel: '笔记',
    searchTitleHit: '标题命中',
    searchContentHit: '内容命中',
    symbolInsertTitle: '符号插入',
    formulaInsertTitle: '公式插入',
    formulaFraction: '分式',
    formulaRoot: '根号',
    formulaSuperscript: '上标',
    formulaSubscript: '下标',
    formulaIntegralLimits: '积分上下限',
    formulaSummationLimits: '求和上下限',
    formulaProductLimits: '连乘上下限',
    formulaHandwritingOcr: '手写识别',
    formulaPlaceholder: '输入公式（支持 LaTeX），例如：\\int_{a}^{b} f(x)dx',
    formulaConverting: '转换中...',
    formulaInsertAction: '插入',
    formulaPrintPreview: '打印预览',
    formulaHandwriteHint: '先手写公式，再点击魔法棒识别',
    noFormulaDetected: '未识别到公式内容',
    audioToText: '音频转文字',
    audioTranscript: '文字笔记',
    audioTranscribing: '转写中...',
    audioTranscriptApply: '保存到笔记',
    audioTranscriptPlaceholder: '转写文字会显示在这里，可直接编辑（支持复制/粘贴/剪切）。',
    audioDownload: '下载',
    audioPlaybackSpeed: '播放速度',
    audioRenameHint: '双击名称可重命名',
    takePhoto: '拍照',
    openCamera: '打开相机',
    cameraOpenFailed: '无法访问相机，请检查浏览器权限设置。',
    cameraSecureHint: '相机功能需要在 HTTPS 或 localhost 环境下使用。',
    zoom: '缩放',
    ocr: '识别',
    crop: '裁剪',
    mark: '标记',
    unmark: '取消标记',
    imageInfo: '图片信息',
    photoOcrRunning: '识别中...',
    photoOcrTitle: 'OCR文字',
    photoOcrPlaceholder: 'OCR识别结果显示在这里，可直接编辑。',
    textFormatItalic: '斜体',
    textFormatBold: '加粗',
    textFormatUnderline: '下划线',
    exportWord: 'Word 文档 (.doc)',
    exportText: '文本文档 (.txt)',
    exportPdf: 'PDF'
    ,
    symbolGroupCommon: '常用',
    symbolGroupArrows: '箭头',
    symbolGroupMath: '数学',
    symbolGroupGreek: '希腊字母',
    mindMapBadge: '思维导图',
    deleteBlock: '删除区块',
    mindMapDoubleClickEdit: '双击编辑',
    mindMapDoubleClickEditTitle: '双击编辑思维导图',
    mindMapAddSibling: '添加同级节点',
    mindMapAddChild: '添加下级节点',
    mindMapDeleteNode: '删除节点',
    mindMapMarkNode: '节点标记',
    mindMapLinkNode: '节点关联',
    confirmDeleteFolder: '确定要删除该分类吗？',
    confirmDeleteFolderWithNotes: '该分类下有笔记，是否同时删除对应笔记？'
  },
  'zh-TW': {
    ...BASE_TRANSLATION,
    appTitle: 'athelenena',
    notes: '筆記',
    mindmap: '思維導圖',
    graph: '圖譜',
    aiWorkspace: 'AI 工作台',
    aiWorkspaceUpgradePay: 'AI工作台升級付費',
    aiWorkspaceFeatureLocked: 'AI 工作台功能免費開放，空間超過30M需升級。',
    rootFolderName: '我的筆記本',
    aiWorkspacePersonalKb: '個人知識庫',
    aiWorkspaceMagicSummary: '魔法總結助手',
    aiWorkspaceCollab: '協同助手',
    handwriting: '手寫',
    timeline: '進度',
    font: '字體',
    size: '大小',
    color: '顏色',
    hierarchy: '層級',
    defaultFont: '預設字體',
    h1: '標題 1 (H1)',
    h2: '標題 2 (H2)',
    h3: '標題 3 (H3)',
    list: '無序列表',
    excelInsert: 'EXCEL插入',
    keyPoints: '要點',
    symbolInsert: '符號插入',
    formulaInsert: '公式插入',
    importFile: '導入文件',
    importImage: '導入圖片',
    importAudio: '導入音頻',
    recordMemo: '錄音紀要',
    recordingStop: '停止並轉寫',
    recordingTranscribing: '轉寫中...',
    recordingSecureHint: '錄音功能需要在 HTTPS 或 localhost 環境下使用。',
    recordingPermissionDenied: '麥克風權限被拒絕，請在瀏覽器設定中允許麥克風權限。',
    recordingNoDevice: '未偵測到麥克風裝置。',
    recordingDeviceBusy: '麥克風被占用或不可用，請關閉其他占用麥克風的應用後重試。',
    recordingUnsupported: '目前瀏覽器不支援錄音功能。',
    recordingUnknownWithDetail: '錄音失敗，瀏覽器回傳資訊：',
    recordingFailed: '錄音失敗，請檢查麥克風權限後重試。',
    recordingTranscribeFailed: '轉寫失敗，請檢查 AI 服務設定或配額。',
    recordingTranscribeFailedWithDetail: '轉寫失敗：',
    recordingQuotaExceeded: 'AI 轉寫額度已用盡，請補充配額或更換可用 API Key 後重試。',
    recordingAudioSaved: '轉寫失敗，但本次錄音已儲存到筆記中。',
    recordingNoSpeech: '未偵測到有效音訊，請重試。',
    handwritingMode: '手寫',
    on: '開',
    off: '關',
    originalFile: '源文件',
    download: '下載',
    formatFile: '格式文件',
    newFolder: '新建資料夾',
    newNote: '新建筆記',
    newHandwriting: '新建手寫',
    newMindmap: '新建思維導圖',
    untitled: '未命名筆記',
    untitledHandwriting: '未命名手寫',
    untitledMindmap: '未命名思維導圖',
    copyNote: '複製',
    addAbove: '向上添加',
    addBelow: '向下添加',
    markImportant: '標記重要',
    deleteNote: '刪除',
    confirmDelete: '確定要刪除這條筆記嗎？',
    deleteSelected: '刪除所選',
    clearSelection: '清除選擇',
    loading: 'AI處理中...',
    linkNote: '關聯筆記',
    selectNoteToLink: '選擇要關聯的筆記',
    back: '返回',
    newTask: '新建',
    save: '保存',
    cancel: '取消',
    noTasks: '暫無任務'
    ,
    close: '關閉',
    hide: '隱藏',
    signOut: '登出',
    notebookUsage: '筆記空間使用',
    notebookFreeSpace70: '免費使用空間30MB',
    storageLimitReached: '已達到 30MB 空間上限，無法繼續儲存。',
    filterShowAllFiles: '顯示全部檔案',
    filterShowMarkedOnly: '僅顯示已標記',
    searchMatches: '匹配結果',
    searchTypeKeyword: '輸入關鍵詞開始搜尋',
    searchNoMatches: '未找到匹配結果',
    searchNoteLabel: '筆記',
    searchTitleHit: '標題命中',
    searchContentHit: '內容命中',
    symbolInsertTitle: '符號插入',
    formulaInsertTitle: '公式插入',
    formulaFraction: '分式',
    formulaRoot: '根號',
    formulaSuperscript: '上標',
    formulaSubscript: '下標',
    formulaIntegralLimits: '積分上下限',
    formulaSummationLimits: '求和上下限',
    formulaProductLimits: '連乘上下限',
    formulaHandwritingOcr: '手寫識別',
    formulaPlaceholder: '輸入公式（支援 LaTeX），例如：\\int_{a}^{b} f(x)dx',
    formulaConverting: '轉換中...',
    formulaInsertAction: '插入',
    formulaPrintPreview: '列印預覽',
    formulaHandwriteHint: '先手寫公式，再點擊魔法棒識別',
    noFormulaDetected: '未識別到公式內容',
    audioToText: '音訊轉文字',
    audioTranscript: '文字筆記',
    audioTranscribing: '轉寫中...',
    audioTranscriptApply: '儲存到筆記',
    audioTranscriptPlaceholder: '轉寫文字會顯示在這裡，可直接編輯（支援複製/貼上/剪下）。',
    audioDownload: '下載',
    audioPlaybackSpeed: '播放速度',
    audioRenameHint: '雙擊名稱可重新命名',
    takePhoto: '拍照',
    openCamera: '開啟相機',
    cameraOpenFailed: '無法存取相機，請檢查瀏覽器權限設定。',
    cameraSecureHint: '相機功能需要在 HTTPS 或 localhost 環境下使用。',
    zoom: '縮放',
    ocr: '辨識',
    crop: '裁剪',
    mark: '標記',
    unmark: '取消標記',
    imageInfo: '圖片資訊',
    photoOcrRunning: '辨識中...',
    photoOcrTitle: 'OCR文字',
    photoOcrPlaceholder: 'OCR辨識結果顯示在這裡，可直接編輯。',
    textFormatItalic: '斜體',
    textFormatBold: '粗體',
    textFormatUnderline: '底線',
    exportWord: 'Word 文件 (.doc)',
    exportText: '文字文件 (.txt)',
    exportPdf: 'PDF'
    ,
    symbolGroupCommon: '常用',
    symbolGroupArrows: '箭頭',
    symbolGroupMath: '數學',
    symbolGroupGreek: '希臘字母',
    mindMapBadge: '思維導圖',
    deleteBlock: '刪除區塊',
    mindMapDoubleClickEdit: '雙擊編輯',
    mindMapDoubleClickEditTitle: '雙擊編輯思維導圖',
    mindMapAddSibling: '添加同級節點',
    mindMapAddChild: '添加下級節點',
    mindMapDeleteNode: '刪除節點',
    mindMapMarkNode: '節點標記',
    mindMapLinkNode: '節點關聯',
    confirmDeleteFolder: '確定要刪除該分類嗎？',
    confirmDeleteFolderWithNotes: '該分類下有筆記，是否同時刪除對應筆記？'
  },
  en: {
    ...BASE_TRANSLATION,
  },
  fr: {
    ...BASE_TRANSLATION,
    appTitle: 'athelenena',
    notes: 'Notes',
    mindmap: 'Carte mentale',
    graph: 'Graphe',
    aiWorkspace: 'Espace IA',
    aiWorkspacePersonalKb: 'Base de connaissances personnelle',
    aiWorkspaceMagicSummary: 'Assistant de résumé magique',
    aiWorkspaceCollab: 'Assistant collaboratif',
    handwriting: 'Écriture',
    timeline: 'Planning',
    font: 'Police',
    size: 'Taille',
    color: 'Couleur',
    hierarchy: 'Niveau',
    excelInsert: 'Insérer Excel',
    keyPoints: 'Points clés',
    symbolInsert: 'Insérer symbole',
    formulaInsert: 'Insérer formule',
    importFile: 'Importer fichier',
    importImage: 'Importer image',
    importAudio: 'Importer audio',
    handwritingMode: 'Écriture',
    on: 'ON',
    off: 'OFF',
    defaultFont: 'Par défaut',
    h1: 'Titre 1 (H1)',
    h2: 'Titre 2 (H2)',
    h3: 'Titre 3 (H3)',
    list: 'Liste à puces',
    originalFile: 'Fichier source',
    download: 'Télécharger',
    formatFile: 'Formaté',
    newFolder: 'Nouveau dossier',
    newNote: 'Nouvelle note',
    deleteNote: 'Supprimer',
    symbolInsertTitle: 'Insertion de symbole',
    formulaInsertTitle: 'Insertion de formule',
    formulaFraction: 'Fraction',
    formulaRoot: 'Racine',
    formulaSuperscript: 'Exposant',
    formulaSubscript: 'Indice',
    formulaIntegralLimits: 'Bornes de l’intégrale',
    formulaSummationLimits: 'Bornes de la somme',
    formulaProductLimits: 'Bornes du produit',
    formulaHandwritingOcr: 'Reconnaissance manuscrite',
    formulaPlaceholder: 'Saisissez une formule (style LaTeX), ex. \\int_{a}^{b} f(x)dx',
    formulaConverting: 'Conversion...',
    formulaInsertAction: 'Insérer',
    formulaPrintPreview: 'Aperçu avant impression',
    formulaHandwriteHint: 'Écrivez la formule, puis cliquez sur la baguette magique',
    noFormulaDetected: 'Aucune formule détectée dans l’écriture manuscrite.',
    textFormatItalic: 'Italique',
    textFormatBold: 'Gras',
    textFormatUnderline: 'Souligné',
    symbolGroupCommon: 'Courant',
    symbolGroupArrows: 'Flèches',
    symbolGroupMath: 'Maths',
    symbolGroupGreek: 'Grec',
    mindMapBadge: 'CARTE MENTALE',
    mindMapDoubleClickEdit: 'Double-cliquez pour modifier',
    mindMapDoubleClickEditTitle: 'Double-cliquez pour modifier la carte mentale',
    mindMapAddSibling: 'Ajouter un nœud frère',
    mindMapAddChild: 'Ajouter un nœud enfant',
    mindMapDeleteNode: 'Supprimer le nœud',
    mindMapMarkNode: 'Marquer le nœud',
    mindMapLinkNode: 'Lier le nœud',
    confirmDeleteFolder: 'Supprimer cette catégorie ?',
    confirmDeleteFolderWithNotes: 'Cette catégorie contient des notes. Supprimer la catégorie et les notes associées ?',
    deleteSelected: 'Supprimer la sélection',
    clearSelection: 'Effacer la sélection',
    close: 'Fermer',
    hide: 'Masquer',
    notebookFreeSpace70: 'Espace gratuit 30MB',
    storageLimitReached: 'Limite de stockage atteinte (30MB). Impossible d’enregistrer davantage.',
    save: 'Enregistrer',
    cancel: 'Annuler',
    exportPdf: 'PDF'
  },
  ja: {
    ...BASE_TRANSLATION,
    appTitle: 'athelenena',
    notes: 'ノート',
    mindmap: 'マインドマップ',
    graph: 'グラフ',
    aiWorkspace: 'AI ワークスペース',
    aiWorkspacePersonalKb: '個人ナレッジベース',
    aiWorkspaceMagicSummary: 'マジック要約アシスタント',
    aiWorkspaceCollab: '協働アシスタント',
    handwriting: '手書き',
    timeline: '進捗',
    font: 'フォント',
    size: 'サイズ',
    color: '色',
    hierarchy: 'レベル',
    excelInsert: 'EXCEL挿入',
    keyPoints: '要点',
    symbolInsert: '記号挿入',
    formulaInsert: '数式挿入',
    importFile: 'ファイル追加',
    importImage: '画像追加',
    importAudio: '音声追加',
    handwritingMode: '手書き',
    on: 'オン',
    off: 'オフ',
    defaultFont: '標準',
    h1: '見出し 1 (H1)',
    h2: '見出し 2 (H2)',
    h3: '見出し 3 (H3)',
    list: '箇条書き',
    originalFile: '元ファイル',
    download: 'ダウンロード',
    formatFile: '整形ファイル',
    newFolder: '新規フォルダ',
    newNote: '新規ノート',
    deleteNote: '削除',
    symbolInsertTitle: '記号挿入',
    formulaInsertTitle: '数式挿入',
    formulaFraction: '分数',
    formulaRoot: 'ルート',
    formulaSuperscript: '上付き',
    formulaSubscript: '下付き',
    formulaIntegralLimits: '積分の上下限',
    formulaSummationLimits: '総和の上下限',
    formulaProductLimits: '総乗の上下限',
    formulaHandwritingOcr: '手書き認識',
    formulaPlaceholder: '数式を入力（LaTeX対応）例: \\int_{a}^{b} f(x)dx',
    formulaConverting: '変換中...',
    formulaInsertAction: '挿入',
    formulaPrintPreview: '印刷プレビュー',
    formulaHandwriteHint: '先に手書きし、魔法の杖ボタンを押してください',
    noFormulaDetected: '手書きから数式を検出できませんでした。',
    textFormatItalic: '斜体',
    textFormatBold: '太字',
    textFormatUnderline: '下線',
    symbolGroupCommon: 'よく使う',
    symbolGroupArrows: '矢印',
    symbolGroupMath: '数学',
    symbolGroupGreek: 'ギリシャ文字',
    mindMapBadge: 'マインドマップ',
    mindMapDoubleClickEdit: 'ダブルクリックで編集',
    mindMapDoubleClickEditTitle: 'ダブルクリックでマインドマップを編集',
    mindMapAddSibling: '兄弟ノードを追加',
    mindMapAddChild: '子ノードを追加',
    mindMapDeleteNode: 'ノード削除',
    mindMapMarkNode: 'ノードをマーク',
    mindMapLinkNode: 'ノードをリンク',
    confirmDeleteFolder: 'この分類を削除しますか？',
    confirmDeleteFolderWithNotes: 'この分類にはノートがあります。分類と関連ノートを削除しますか？',
    deleteSelected: '選択を削除',
    clearSelection: '選択を解除',
    close: '閉じる',
    hide: '非表示',
    notebookFreeSpace70: '無料利用枠 30MB',
    storageLimitReached: '容量上限（30MB）に達したため、これ以上保存できません。',
    save: '保存',
    cancel: 'キャンセル',
    exportPdf: 'PDF'
  },
};
export type LangKey = keyof typeof TRANSLATIONS;

export interface WorkspaceState {
  lang: LangKey;
  notebooks: Notebook[];
  folders: FolderType[];
  notes: Note[];
  tasks: ProjectTask[];
  activeNoteId: string | null;
  viewMode: ViewMode;
}

interface AppProps {
  initialWorkspace?: Partial<WorkspaceState> | null;
  onWorkspaceChange?: (workspace: WorkspaceState) => void;
  userDisplayName?: string;
  ownerId?: string;
  onSignOut?: () => void | Promise<void>;
}

interface SearchResultItem {
  id: string;
  noteId: string;
  noteTitle: string;
  field: 'title' | 'content';
  snippet: string;
}

const DEFAULT_LANG: LangKey = 'zh-CN';

export const createDefaultWorkspace = (lang: LangKey = DEFAULT_LANG): WorkspaceState => {
  const translation = TRANSLATIONS[lang];
  const now = Date.now();

  return {
    lang,
    notebooks: [{ id: 'nb1', name: translation.appTitle, createdAt: now }],
    folders: [{ id: 'f1', notebookId: 'nb1', parentId: null, name: 'Knowledge', color: '#3b82f6' }],
    notes: [
      {
        id: 'n1',
        parentId: 'f1',
        title: 'Welcome',
        content: '<div>Welcome to athelenena.</div>',
        tags: ['intro'],
        updatedAt: now,
        type: 'text',
        blocks: [],
      },
    ],
    tasks: [],
    activeNoteId: 'n1',
    viewMode: 'notes',
  };
};

const hydrateWorkspace = (workspace?: Partial<WorkspaceState> | null): WorkspaceState => {
  const seed = createDefaultWorkspace(workspace?.lang ?? DEFAULT_LANG);

  return {
    ...seed,
    ...workspace,
    notebooks: workspace?.notebooks?.length ? workspace.notebooks : seed.notebooks,
    folders: workspace?.folders?.length ? workspace.folders : seed.folders,
    notes: workspace?.notes?.length ? workspace.notes : seed.notes,
    tasks: workspace?.tasks ?? seed.tasks,
    activeNoteId: workspace?.activeNoteId ?? seed.activeNoteId,
    viewMode: workspace?.viewMode === 'vault' ? 'settings' : workspace?.viewMode ?? seed.viewMode,
    lang: workspace?.lang ?? seed.lang,
  };
};

const FONT_FAMILIES = (t: any) => [
  { name: t.defaultFont, value: 'inherit' },
  { name: 'Inter Sans', value: 'Inter, sans-serif' },
  { name: 'Merriweather', value: 'Merriweather, serif' },
  { name: 'Fira Code', value: 'Fira Code, monospace' },
  { name: 'Pacifico', value: 'Pacifico, cursive' },
  { name: 'Playfair', value: 'Playfair Display, serif' },
  { name: 'Roboto Mono', value: 'Roboto Mono, monospace' },
];

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '32px', '40px', '48px'].map(s => ({ name: s, value: s }));

const TEXT_COLORS = (t: any) => [
  { name: t.white, value: '#f1f5f9', hex: '#f1f5f9' },
  { name: t.gray, value: '#94a3b8', hex: '#94a3b8' },
  { name: t.red, value: '#f87171', hex: '#f87171' },
  { name: t.orange, value: '#fb923c', hex: '#fb923c' },
  { name: t.yellow, value: '#fde047', hex: '#fde047' },
  { name: t.green, value: '#4ade80', hex: '#4ade80' },
  { name: t.cyan, value: '#38bdf8', hex: '#38bdf8' },
  { name: t.blue, value: '#3b82f6', hex: '#3b82f6' },
  { name: t.purple, value: '#c084fc', hex: '#c084fc' },
  { name: t.pink, value: '#f472b6', hex: '#f472b6' },
];

const HIERARCHY_OPTIONS = (t: any) => [
  { name: t.h1, value: 'h1' },
  { name: t.h2, value: 'h2' },
  { name: t.h3, value: 'h3' },
  { name: t.list, value: 'list' },
];

const FOLDER_COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];
const SYMBOL_GROUPS = [
  { key: 'symbolGroupCommon', items: ['+', '-', '×', '÷', '=', '≠', '≈', '∞', '°', '%', '‰', '·', '•', '✓', '○', '△', '□'] },
  { key: 'symbolGroupArrows', items: ['→', '←', '↑', '↓', '↔', '⇒', '⇔', '↦', '↗', '↘'] },
  { key: 'symbolGroupMath', items: ['∑', '∏', '∫', '∂', '∇', '√', '∈', '∉', '∩', '∪', '⊂', '⊆', '⊥', '∥'] },
  { key: 'symbolGroupGreek', items: ['α', 'β', 'γ', 'δ', 'θ', 'λ', 'μ', 'π', 'σ', 'ω', 'Δ', 'Ω'] },
];

const estimateNoteSize = (note: Note) => {
  const chunks = [
    note.title || '',
    note.content || '',
    note.inkData || '',
    JSON.stringify(note.tags || []),
    JSON.stringify(note.blocks || []),
    JSON.stringify(note.mindMapData || {}),
  ];
  return new Blob(chunks).size;
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

// Storage is enforced by the authenticated server; old client-side AI paywall removed.
const DEFAULT_PHOTO_MARK_COLOR = '#f59e0b';
const PHOTO_MARK_COLORS = ['#f59e0b', '#ef4444', '#22c55e', '#38bdf8', '#a855f7', '#f472b6', '#ffffff', '#000000'];
type PhotoDrawTool = 'pencil' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'circle';

const estimateWorkspaceSize = (
  notes: Note[],
  folders: FolderType[],
  notebooks: Notebook[],
  tasks: ProjectTask[]
) => {
  const notesBytes = notes.reduce((sum, note) => sum + estimateNoteSize(note), 0);
  const metaBytes = new Blob([
    JSON.stringify(folders || []),
    JSON.stringify(notebooks || []),
    JSON.stringify(tasks || []),
  ]).size;
  return notesBytes + metaBytes;
};

const buildUniqueName = (rawName: string, existingNames: string[], fallback = 'Untitled') => {
  const base = rawName.trim() || fallback;
  const existing = new Set(existingNames.map((n) => n.trim().toLocaleLowerCase()).filter(Boolean));
  if (!existing.has(base.toLocaleLowerCase())) return base;

  let index = 2;
  let candidate = `${base} ${index}`;
  while (existing.has(candidate.toLocaleLowerCase())) {
    index += 1;
    candidate = `${base} ${index}`;
  }
  return candidate;
};

const MindMapEmbeddedPreview: React.FC<{ data?: MindMapData; onEdit: () => void; t: any }> = ({ data, onEdit, t }) => {
  const nodes = data?.nodes || [];
  const links = data?.links || [];
  const nodeMap = new Map<string, MindMapNode>(nodes.map((n): [string, MindMapNode] => [n.id, n]));

  return (
    <div
      className="h-[320px] rounded-xl overflow-hidden border border-slate-800/70 bg-slate-900/40 relative cursor-pointer"
      onDoubleClick={(e) => {
        e.stopPropagation();
        onEdit();
      }}
      title={t.mindMapDoubleClickEditTitle}
    >
      <div className="absolute top-2 right-2 z-10 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-1 rounded">
        {t.mindMapDoubleClickEdit}
      </div>
      <svg className="w-full h-full">
        {nodes.map((n) => {
          if (!n.parentId) return null;
          const p = nodeMap.get(n.parentId);
          if (!p) return null;
          return <line key={`p-${p.id}-${n.id}`} x1={p.x + 160} y1={p.y + 22} x2={n.x} y2={n.y + 22} stroke="#64748b" strokeWidth="2" />;
        })}
        {links.map((l) => {
          const s = nodeMap.get(l.sourceId);
          const t = nodeMap.get(l.targetId);
          if (!s || !t) return null;
          return <line key={l.id} x1={s.x + 80} y1={s.y + 22} x2={t.x + 80} y2={t.y + 22} stroke="#38bdf8" strokeWidth="2" />;
        })}
        {nodes.map((n) => (
          <g key={`n-${n.id}`} transform={`translate(${n.x},${n.y})`}>
            <rect width="160" height="44" rx="10" ry="10" fill={n.marked ? 'rgba(245,158,11,0.14)' : 'rgba(15,23,42,0.85)'} stroke={n.marked ? '#f59e0b' : '#475569'} strokeWidth="1.5" />
            <text x="8" y="26" fill="#e2e8f0" fontSize="12" fontWeight="700">
              {(n.text || 'New Node').slice(0, 22)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

const ScrollDropdown = ({ options, value, onChange, type, icon, label }: any) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative flex-shrink-0" ref={containerRef}>
      <button 
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-[11px] min-w-[80px] hover:bg-slate-800 transition-all text-slate-300 shadow-sm whitespace-nowrap"
      >
        <span className="truncate flex items-center gap-2">
          {icon}
          {label}
        </span>
        <ChevronDown size={12} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 w-48 max-h-64 overflow-y-auto bg-slate-900 border border-slate-800 rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-[200] custom-scrollbar animate-in fade-in slide-in-from-top-2">
          {options.map((opt: any) => (
            <button
              key={opt.value}
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-[11px] hover:bg-blue-600 hover:text-white transition-colors flex items-center gap-2 ${value === opt.value ? 'bg-blue-600/20 text-blue-400 font-bold' : 'text-slate-400'}`}
            >
              {type === 'color' && <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: opt.hex }} />}
              {opt.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const ContextMenu = ({ x, y, noteId, onClose, onAction, t }: { x: number, y: number, noteId: string, onClose: () => void, onAction: (action: string, id: string) => void, t: any }) => {
  useEffect(() => {
    const handleClick = () => onClose();
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [onClose]);

  return (
    <div className="fixed z-[9999] bg-slate-900 border border-slate-700 rounded-lg shadow-2xl py-1 min-w-[160px] animate-in fade-in zoom-in-95 duration-100" style={{ top: y, left: x }}>
       <button onClick={() => onAction('copy', noteId)} className="w-full text-left px-4 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2">
         <Copy size={12} /> {t.copyNote}
       </button>
       <button onClick={() => onAction('addAbove', noteId)} className="w-full text-left px-4 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2">
         <ArrowUp size={12} /> {t.addAbove}
       </button>
       <button onClick={() => onAction('addBelow', noteId)} className="w-full text-left px-4 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2">
         <ArrowDown size={12} /> {t.addBelow}
       </button>
       <button onClick={() => onAction('toggleImportant', noteId)} className="w-full text-left px-4 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2">
         <Star size={12} className="text-yellow-500" /> {t.markImportant}
       </button>
       <div className="h-px bg-slate-800 my-1"></div>
       <button onClick={() => onAction('delete', noteId)} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-900/20 flex items-center gap-2">
         <Trash2 size={12} /> {t.deleteNote}
       </button>
    </div>
  );
};

const LinkContextMenu = ({
  notes,
  folders,
  notebooks,
  onClose,
  onLink,
  t,
}: {
  x: number;
  y: number;
  notes: Note[];
  folders: FolderType[];
  notebooks: Notebook[];
  onClose: () => void;
  onLink: (note: Note) => void;
  t: any;
}) => {
  const noteIds = useMemo(() => new Set(notes.map((n) => n.id)), [notes]);
  const notesByFolder = useMemo(() => {
    const map = new Map<string, Note[]>();
    notes.forEach((n) => {
      const list = map.get(n.parentId) || [];
      list.push(n);
      map.set(n.parentId, list);
    });
    return map;
  }, [notes]);

  const folderHasCandidates = (folderId: string): boolean => {
    if ((notesByFolder.get(folderId) || []).length > 0) return true;
    const children = folders.filter((f) => f.parentId === folderId);
    return children.some((c) => folderHasCandidates(c.id));
  };

  const renderFolderTree = (folderId: string, depth = 0): React.ReactNode => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder || !folderHasCandidates(folderId)) return null;
    const subFolders = folders.filter((f) => f.parentId === folderId);
    const folderNotes = (notesByFolder.get(folderId) || []).filter((n) => noteIds.has(n.id));
    return (
      <div key={folder.id} className="mb-1">
        <div className="flex items-center gap-1.5 px-2 py-1" style={{ paddingLeft: `${8 + depth * 12}px` }}>
          <Folder size={12} fill={folder.color} stroke={folder.color} fillOpacity={0.2} />
          <span className="text-[11px] text-slate-300 truncate">{folder.name}</span>
        </div>
        {folderNotes.map((note) => (
          <button
            key={note.id}
            onClick={() => onLink(note)}
            className="w-full text-left px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2"
            style={{ paddingLeft: `${24 + depth * 12}px` }}
          >
            <FileKind path={folderTrail(folders,note.parentId).map(f=>f.name).join('/')+'/'+note.title} size={14} kind={note.type==='handwriting'?'手写':note.type==='mindmap'?'导图':''}/>
            <span className="truncate">{note.title || t.untitled}</span>
          </button>
        ))}
        {subFolders.map((sf) => renderFolderTree(sf.id, depth + 1))}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-950/45 backdrop-blur-[1px] flex items-center justify-center p-4" onMouseDown={onClose}>
      <div
        className="link-menu w-full max-w-md max-h-[72vh] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-100"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-2 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800 flex items-center justify-between">
          <span>{t.selectNoteToLink}</span>
          <button className="text-slate-500 hover:text-white text-xs" onClick={onClose} type="button">
            {t.close}
          </button>
        </div>
        <div className="overflow-y-auto custom-scrollbar p-2 flex-1">
          {notebooks.map((nb) => {
            const rootFolders = folders.filter((f) => f.notebookId === nb.id && f.parentId === null);
            const hasAny = rootFolders.some((rf) => folderHasCandidates(rf.id));
            if (!hasAny) return null;
            return (
              <div key={nb.id} className="mb-2 rounded-lg border border-slate-800 bg-slate-950/40">
                <div className="px-2 py-1.5 text-[11px] font-bold text-slate-400 border-b border-slate-800">{nb.name}</div>
                <div className="py-1 space-y-1">{rootFolders.map((rf) => renderFolderTree(rf.id, 0))}</div>
              </div>
            );
          })}
          {notes.length === 0 && <div className="px-2 py-3 text-xs text-slate-500">{t.noData || 'No notes'}</div>}
        </div>
      </div>
    </div>
  );
};

const TreeItem: React.FC<any> = ({ 
  folderId, depth, notebookId, folderById, childFoldersByParent, visibleNotesByFolder, expandedFolders, editingId, editValue, activeNoteId, toggleFolder, setEditValue, handleRenameSave, startEditing, createFolder, createNote, setActiveNoteId, setViewMode, editInputRef,
  onDragStart, onDragEnd, onDragOverNote, onDropOnNote, onDropOnFolder, onFolderDragStart, onFolderDragEnd, onFolderDragOver, onDropOnFolderItem, dropTarget, folderDropTarget, draggedFolderId, selectedNoteIds, onNoteRowClick, onContextMenu, deleteFolder, editingNoteId, editingNoteValue, setEditingNoteValue, startNoteEditing, saveNoteRename, t
}) => {
  const folder = folderById.get(folderId);
  const ancestors:string[]=[];
  const seenPaths=new Set();
  for(let f=folder;f&&!seenPaths.has(f.id);f=folderById.get(f.parentId)){seenPaths.add(f.id);ancestors.unshift(f.name);}
  const pathPrefix=ancestors.join('/')+'/';
  const [isDragOver, setIsDragOver] = useState(false);
  
  if (!folder) return null;
  const isExpanded = expandedFolders.has(folderId);
  const subFolders = childFoldersByParent.get(folderId) || [];
  const folderNotes = visibleNotesByFolder.get(folderId) || [];
  const folderNoteIds = folderNotes.map((n: any) => n.id);

  return (
    <div className="flex flex-col gap-0.5">
      <div 
        onClick={() => toggleFolder(folderId)} 
        onDragOver={(e) => {
          if (draggedFolderId) {
            onFolderDragOver(e, folderId);
          } else {
            e.preventDefault();
            e.stopPropagation();
            setIsDragOver(true);
            e.dataTransfer.dropEffect = 'move';
          }
        }}
        onDragLeave={(e) => { e.preventDefault(); setIsDragOver(false); }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragOver(false);
          if (draggedFolderId) {
            onDropOnFolderItem(e, folderId);
          } else {
            onDropOnFolder(folderId);
          }
        }}
        className={`group flex items-center gap-2 px-2 py-1.5 cursor-pointer transition-all rounded-md ${depth > 0 ? 'ml-5' : ''} ${isDragOver ? 'bg-indigo-900/40 ring-1 ring-indigo-500/50' : 'hover:bg-slate-800/40 border border-transparent'}`}
      >
        {isExpanded ? <ChevronDown size={14} className="text-slate-500" /> : <ChevronRight size={14} className="text-slate-500" />}
        <Folder size={14} fill={folder.color} stroke={folder.color} fillOpacity={0.2} />
        {editingId === folder.id ? (
          <input ref={editInputRef} value={editValue} onChange={(e) => setEditValue(e.target.value)} onBlur={handleRenameSave} onKeyDown={(e) => e.key === 'Enter' && handleRenameSave()} className="bg-slate-700 text-xs px-1 rounded border border-blue-500 focus:outline-none flex-1" onClick={(e) => e.stopPropagation()} />
        ) : (
          <span className="text-xs font-medium truncate flex-1 text-slate-300">{folder.name}</span>
        )}
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={(e) => { e.stopPropagation(); startEditing(folder.id, folder.name); }} className="p-0.5 hover:text-blue-400"><Edit2 size={12} /></button>
          <button onClick={(e) => { e.stopPropagation(); createFolder(notebookId, folderId); }} className="p-0.5 hover:text-blue-400"><FolderPlus size={12} /></button>
          <button onClick={(e) => { e.stopPropagation(); createNote(folderId, 'text'); }} className="p-0.5 hover:text-blue-400"><FilePlus size={12} /></button>
          <button onClick={(e) => { e.stopPropagation(); createNote(folderId, 'handwriting'); }} className="p-0.5 hover:text-indigo-400"><PenTool size={12} /></button>
          <button onClick={(e) => { e.stopPropagation(); createNote(folderId, 'mindmap'); }} className="p-0.5 hover:text-purple-400"><Share2 size={12} /></button>
          <button onClick={(e) => { e.stopPropagation(); deleteFolder(folder.id); }} className="p-0.5 hover:text-red-400"><Trash2 size={12} /></button>
        </div>
      </div>
      {isExpanded && (
          <div 
            className="ml-5 mt-1 border-l border-slate-800/50 pl-3 space-y-1"
            onDragOver={(e) => {
              if (draggedFolderId) return;
              e.preventDefault();
              e.stopPropagation();
              setIsDragOver(true);
              e.dataTransfer.dropEffect = 'move';
            }}
            onDragLeave={(e) => { e.preventDefault(); setIsDragOver(false); }}
            onDrop={(e) => {
              if (draggedFolderId) return;
              e.preventDefault();
              e.stopPropagation();
              setIsDragOver(false);
              onDropOnFolder(folderId);
            }}
        >
          {subFolders.map((sf: any) => (
            <TreeItem
              key={sf.id}
              folderId={sf.id}
              depth={depth + 1}
              notebookId={notebookId}
              folderById={folderById}
              childFoldersByParent={childFoldersByParent}
              visibleNotesByFolder={visibleNotesByFolder}
              expandedFolders={expandedFolders}
              editingId={editingId}
              editValue={editValue}
              activeNoteId={activeNoteId}
              toggleFolder={toggleFolder}
              setEditValue={setEditValue}
              handleRenameSave={handleRenameSave}
              startEditing={startEditing}
              createFolder={createFolder}
              createNote={createNote}
              setActiveNoteId={setActiveNoteId}
              setViewMode={setViewMode}
              editInputRef={editInputRef}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDragOverNote={onDragOverNote}
              onDropOnNote={onDropOnNote}
              onDropOnFolder={onDropOnFolder}
              onFolderDragStart={onFolderDragStart}
              onFolderDragEnd={onFolderDragEnd}
              onFolderDragOver={onFolderDragOver}
              onDropOnFolderItem={onDropOnFolderItem}
              dropTarget={dropTarget}
              folderDropTarget={folderDropTarget}
              draggedFolderId={draggedFolderId}
              selectedNoteIds={selectedNoteIds}
              onNoteRowClick={onNoteRowClick}
              onContextMenu={onContextMenu}
              deleteFolder={deleteFolder}
              editingNoteId={editingNoteId}
              editingNoteValue={editingNoteValue}
              setEditingNoteValue={setEditingNoteValue}
              startNoteEditing={startNoteEditing}
              saveNoteRename={saveNoteRename}
              t={t}
            />
          ))}
          {folderNotes.map((note: any) => (
            <div 
              key={note.id} 
              draggable
              onDragStart={(e) => onDragStart(e, note.id)}
              onDragEnd={onDragEnd}
              onDragOver={(e) => onDragOverNote(e, note.id)}
              onDrop={(e) => onDropOnNote(e, note.id)}
              onContextMenu={(e) => onContextMenu(e, note.id)}
              onClick={(e) => onNoteRowClick(e, note.id, folderNoteIds)} 
              className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-all ml-5 rounded-md border border-transparent ${
                dropTarget?.noteId === note.id && dropTarget.position === 'before'
                  ? 'border-t-2 border-t-indigo-400'
                  : dropTarget?.noteId === note.id && dropTarget.position === 'after'
                  ? 'border-b-2 border-b-indigo-400'
                  : ''
              } ${selectedNoteIds?.has(note.id) ? 'bg-slate-800/60 text-slate-100' : activeNoteId === note.id ? 'bg-blue-600/20 text-blue-100 font-bold' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/20'}`}
            >
              {note.type === 'text' ? <FileKind path={pathPrefix+note.title} size={15} /> : note.type === 'handwriting' ? <PenTool size={12} /> : <Share2 size={12} />}
              {editingNoteId === note.id ? (
                <input
                  value={editingNoteValue}
                  onChange={(e) => setEditingNoteValue(e.target.value)}
                  onBlur={saveNoteRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveNoteRename();
                    if (e.key === 'Escape') saveNoteRename(true);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  autoFocus
                  className="bg-slate-700 text-[11px] px-1.5 py-0.5 rounded border border-blue-500 focus:outline-none flex-1"
                />
              ) : (
                <span
                  className="text-[11px] truncate flex-1"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    startNoteEditing(note.id, note.title || (note.type === 'text' ? t.untitled : note.type === 'handwriting' ? t.untitledHandwriting : t.untitledMindmap));
                  }}
                >
                  {note.title || (note.type === 'text' ? t.untitled : note.type === 'handwriting' ? t.untitledHandwriting : t.untitledMindmap)}
                </span>
              )}
              {note.isImportant && <Star size={10} className="text-yellow-500 fill-yellow-500" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const App: React.FC<AppProps> = ({ initialWorkspace, onWorkspaceChange, userDisplayName, ownerId, onSignOut }) => {
  const seededWorkspace = useMemo(() => hydrateWorkspace(initialWorkspace), [initialWorkspace]);

  const [lang, setLang] = useState<LangKey>(seededWorkspace.lang);
  const t = TRANSLATIONS[lang];

  const [notebooks, setNotebooks] = useState<Notebook[]>(seededWorkspace.notebooks);
  
  const [folders, setFolders] = useState<FolderType[]>(seededWorkspace.folders);
  const [notes, setNotes] = useState<Note[]>(seededWorkspace.notes);
  const [tasks, setTasks] = useState<ProjectTask[]>(seededWorkspace.tasks); // New State for Tasks

  const [activeNoteId, setActiveNoteId] = useState<string | null>(seededWorkspace.activeNoteId);
  const [viewMode, setViewMode] = useState<ViewMode>(seededWorkspace.viewMode);
  const [aiWorkspaceModule, setAiWorkspaceModule] = useState<WorkspaceModule>('chat');
  const [chatRequest,setChatRequest]=useState<ChatRequest|null>(null);
  const chatActive=viewMode==='settings'&&aiWorkspaceModule==='chat';
  const [workspaceLinkRevision, setWorkspaceLinkRevision] = useState(0);
  const [assetFocus,setAssetFocus]=useState('');
  const liveModels=useLiveModels(ownerId);
  const [hubData,setHubData]=useState<HubData>(()=>loadHub(ownerId));
  const updateHub=(data:HubData)=>{setHubData(data);storeHub(ownerId,data);};
  const openWorkspace=(mode:WorkspaceModule)=>{setAssetFocus('');setAiWorkspaceModule(mode);setViewMode('settings');if(window.innerWidth<768)setSidebarOpen(false);};
  const askAbout=(ids:string[],prompt='',text='')=>{setChatRequest({ids,prompt,text});openWorkspace('chat');};
  const openAsset=(id:string)=>{setAssetFocus(id);setAiWorkspaceModule('assets');setWorkspaceLinkRevision(n=>n+1);setViewMode('settings');};

  useEffect(() => {
    const openWorkspaceLink = () => {
      const hash = window.location.hash;
      if(hash.startsWith('#project=')){openWorkspace('projects');setWorkspaceLinkRevision(n=>n+1);return;}
      if (!/^#md(clip|agent|import|asset)=/.test(hash)) return;
      setAiWorkspaceModule(hash.startsWith('#mdclip=') ? 'knowledge' : 'assets');
      if(hash.startsWith('#mdasset=')){try{setAssetFocus(decodeURIComponent(hash.slice(9)))}catch{setAssetFocus('')}}else setAssetFocus('');
      setWorkspaceLinkRevision(n => n + 1);
      setViewMode('settings');
      if (window.innerWidth < 768) setSidebarOpen(false);
    };
    openWorkspaceLink();
    window.addEventListener('hashchange', openWorkspaceLink);
    return () => window.removeEventListener('hashchange', openWorkspaceLink);
  }, []);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [sidebarOpen, setSidebarOpen] = useState(()=>window.innerWidth>=768);
  const [chatShelf,setChatShelf]=useState<HTMLDivElement|null>(null);
  const [threadName,setThreadName]=useState('');
  const finishSidebarAction=()=>{if(window.innerWidth<768)setSidebarOpen(false);};
  const lastMobileRef = useRef<boolean>(window.innerWidth < 768);
  const [isPenMode, setIsPenMode] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(['f1']));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteValue, setEditingNoteValue] = useState('');
  const [isSplitView, setIsSplitView] = useState(false);
  const [filterImportant, setFilterImportant] = useState(false);
  
  const [langOpen, setLangOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [mindMapSelectedId, setMindMapSelectedId] = useState<string | null>(null);
  const [mindMapLinkMode, setMindMapLinkMode] = useState(false);
  const [editingMindMapBlockId, setEditingMindMapBlockId] = useState<string | null>(null);
  
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [draggedFolderId, setDraggedFolderId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ noteId: string; position: 'before' | 'after' } | null>(null);
  const [folderDropTarget, setFolderDropTarget] = useState<{ folderId: string; position: 'before' | 'after' } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, noteId: string } | null>(null);
  const [pendingDeleteNoteId, setPendingDeleteNoteId] = useState<string | null>(null);
  const [pendingDeleteNoteIds, setPendingDeleteNoteIds] = useState<string[] | null>(null);
  const [pendingDeleteFolderId, setPendingDeleteFolderId] = useState<string | null>(null);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const [noteSelectionAnchorId, setNoteSelectionAnchorId] = useState<string | null>(null);

  const [linkMenu, setLinkMenu] = useState<{ x: number, y: number, text: string, range: Range } | null>(null);
  
  const [previewContent, setPreviewContent] = useState('');
  const [previewType, setPreviewType] = useState<'markdown' | 'latex' | null>(null);
  const [sourceDownloadOpen, setSourceDownloadOpen] = useState(false);
  const [symbolModalOpen, setSymbolModalOpen] = useState(false);
  const [formulaModalOpen, setFormulaModalOpen] = useState(false);
  const [formulaDraft, setFormulaDraft] = useState('E = mc^2');
  const [formulaInkOpen, setFormulaInkOpen] = useState(false);
  const [formulaInkData, setFormulaInkData] = useState('');
  const [formulaConverting, setFormulaConverting] = useState(false);
  const [formulaError, setFormulaError] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraZoom, setCameraZoom] = useState(1);
  const [isRecordingMemo, setIsRecordingMemo] = useState(false);
  const [isRecordingMemoProcessing, setIsRecordingMemoProcessing] = useState(false);
  const [storageStatus,setStorageStatus] = useState<StorageStatus|null>(null);
  const [storageStatusError,setStorageStatusError] = useState('');
  const [storageUpgradeOpen,setStorageUpgradeOpen] = useState(false);
  const [storageStatusLoading,setStorageStatusLoading] = useState(false);
  const refreshStorageStatus = async () => {
    setStorageStatusLoading(true);
    try { setStorageStatus(await apiGet<StorageStatus>('/api/billing/status',true));setStorageStatusError(''); }
    catch(e){setStorageStatusError(e instanceof Error?e.message:String(e));}
    finally{setStorageStatusLoading(false);}
  };
  useEffect(()=>{
    void refreshStorageStatus();
    const refresh=()=>void refreshStorageStatus();
    const quota=()=>{setStorageUpgradeOpen(true);void refreshStorageStatus();};
    window.addEventListener('focus',refresh);window.addEventListener('athelenena-storage-changed',refresh);window.addEventListener('athelenena-storage-quota',quota);
    return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('athelenena-storage-changed',refresh);window.removeEventListener('athelenena-storage-quota',quota);};
  },[]);
  const otherStorageBytes=(storageStatus?.archive_bytes||0)+(storageStatus?.agent_bytes||0);
  const storageCapacity=storageStatus?.limit_bytes||FREE_STORAGE_BYTES;
  const workspaceCapacity=Math.max(0,storageCapacity-otherStorageBytes);

  const [blockPortals, setBlockPortals] = useState<React.ReactNode[]>([]);

  const editorRef = useRef<HTMLDivElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const handwritingRef = useRef<HandwritingCanvasRef>(null);
  const mindMapRef = useRef<MindMapCanvasRef>(null);
  const formulaInkRef = useRef<HandwritingCanvasRef>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const formulaMathfieldRef = useRef<HTMLElement | null>(null);
  const formulaEditingTargetRef = useRef<HTMLElement | null>(null);
  const selectedEmbedRef = useRef<HTMLElement | null>(null);
  const storageLimitNotifyAtRef = useRef(0);
  const wasStorageOverLimitRef = useRef(false);
  const noteSizeCacheRef = useRef<Map<string, { updatedAt: number; size: number }>>(new Map());
  const workspaceSyncTimerRef = useRef<number | null>(null);
  const memoRecorderRef = useRef<MediaRecorder | null>(null);
  const memoStreamRef = useRef<MediaStream | null>(null);
  const memoChunksRef = useRef<BlobPart[]>([]);
  const memoNoteIdRef = useRef<string | null>(null);
  const photoDrawStateRef = useRef<{
    widget: HTMLElement;
    tool: PhotoDrawTool;
    color: string;
    draft:
      | { tool: 'pencil'; color: string; points: Array<{ x: number; y: number }> }
      | { tool: Exclude<PhotoDrawTool, 'pencil'>; color: string; start: { x: number; y: number }; end: { x: number; y: number } };
    onMove: ((event: MouseEvent) => void) | null;
    onUp: (() => void) | null;
  } | null>(null);

  const estimateWorkspaceSizeWithCache = (
    targetNotes: Note[],
    targetFolders: FolderType[],
    targetNotebooks: Notebook[],
    targetTasks: ProjectTask[]
  ) => {
    const cache = noteSizeCacheRef.current;
    const liveIds = new Set(targetNotes.map((n) => n.id));
    Array.from(cache.keys()).forEach((id: string) => {
      if (!liveIds.has(id)) cache.delete(id);
    });

    const notesBytes = targetNotes.reduce((sum, note) => {
      const cached = cache.get(note.id);
      if (cached && cached.updatedAt === note.updatedAt) {
        return sum + cached.size;
      }
      const size = estimateNoteSize(note);
      cache.set(note.id, { updatedAt: note.updatedAt, size });
      return sum + size;
    }, 0);

    const metaBytes = new Blob([
      JSON.stringify(targetFolders || []),
      JSON.stringify(targetNotebooks || []),
      JSON.stringify(targetTasks || []),
    ]).size;

    return notesBytes + metaBytes;
  };

  const activeNote = useMemo(() => notes.find(n => n.id === activeNoteId), [notes, activeNoteId]);
  const pendingDeleteNote = useMemo(() => notes.find((n) => n.id === pendingDeleteNoteId) || null, [notes, pendingDeleteNoteId]);
  const pendingDeleteNotes = useMemo(
    () => (pendingDeleteNoteIds ? notes.filter((n) => pendingDeleteNoteIds.includes(n.id)) : []),
    [notes, pendingDeleteNoteIds]
  );
  const pendingDeleteFolder = useMemo(() => folders.find((f) => f.id === pendingDeleteFolderId) || null, [folders, pendingDeleteFolderId]);
  const pendingDeleteFolderInfo = useMemo(() => {
    if (!pendingDeleteFolderId) return null;
    const ids = new Set<string>([pendingDeleteFolderId]);
    let changed = true;
    while (changed) {
      changed = false;
      folders.forEach((f) => {
        if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
          ids.add(f.id);
          changed = true;
        }
      });
    }
    const noteCount = notes.filter((n) => ids.has(n.parentId)).length;
    return { ids, noteCount };
  }, [pendingDeleteFolderId, folders, notes]);
  const folderById = useMemo(() => {
    const lookup = new Map<string, FolderType>();
    folders.forEach((f) => lookup.set(f.id, f));
    return lookup;
  }, [folders]);
  const childFoldersByParent = useMemo(() => {
    const grouped = new Map<string | null, FolderType[]>();
    folders.forEach((f) => {
      const key = f.parentId ?? null;
      const list = grouped.get(key);
      if (list) list.push(f);
      else grouped.set(key, [f]);
    });
    return grouped;
  }, [folders]);
  const visibleNotesByFolder = useMemo(() => {
    const grouped = new Map<string, Note[]>();
    notes.forEach((n) => {
      if (filterImportant && !n.isImportant) return;
      const list = grouped.get(n.parentId);
      if (list) list.push(n);
      else grouped.set(n.parentId, [n]);
    });
    return grouped;
  }, [notes, filterImportant]);
  const rootFoldersByNotebook = useMemo(() => {
    const grouped = new Map<string, FolderType[]>();
    const roots = childFoldersByParent.get(null) || [];
    roots.forEach((f) => {
      const list = grouped.get(f.notebookId);
      if (list) list.push(f);
      else grouped.set(f.notebookId, [f]);
    });
    return grouped;
  }, [childFoldersByParent]);
  const isTextNoteActive = viewMode === 'notes' && activeNote?.type === 'text';
  const isMindMapActive = viewMode === 'notes' && activeNote?.type === 'mindmap';
  const isHandwritingActive = viewMode === 'notes' && activeNote?.type === 'handwriting';
  const linkableNotes = useMemo(() => {
    if (!activeNote) return notes;

    const candidates = notes.filter((n) => n.id !== activeNote.id);
    const sameFolder = candidates.filter((n) => n.parentId === activeNote.parentId);
    if (sameFolder.length > 0) return sameFolder;

    const currentFolder = folders.find((f) => f.id === activeNote.parentId);
    if (!currentFolder) return candidates;

    const folderIdsInNotebook = new Set(
      folders.filter((f) => f.notebookId === currentFolder.notebookId).map((f) => f.id)
    );
    const sameNotebook = candidates.filter((n) => folderIdsInNotebook.has(n.parentId));
    if (sameNotebook.length > 0) return sameNotebook;

    return candidates;
  }, [activeNote, notes, folders]);
  const workspaceUsageBytes = useMemo(
    () => estimateWorkspaceSizeWithCache(notes, folders, notebooks, tasks),
    [notes, folders, notebooks, tasks]
  );
  const totalStorageBytes = workspaceUsageBytes + otherStorageBytes;
  const notebookUsage = formatBytes(totalStorageBytes);

  const handleStorageUpgrade = () => {setStorageUpgradeOpen(true);void refreshStorageStatus();};

  const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const getPlainTextFromHtml = (html: string) => {
    const div = document.createElement('div');
    div.innerHTML = html;
    return (div.textContent || div.innerText || '').replace(/\s+/g, ' ').trim();
  };

  const buildSnippet = (source: string, query: string) => {
    const normalizedSource = source.replace(/\s+/g, ' ').trim();
    const index = normalizedSource.toLowerCase().indexOf(query.toLowerCase());
    if (index < 0) return normalizedSource.slice(0, 90);
    const start = Math.max(0, index - 26);
    const end = Math.min(normalizedSource.length, index + query.length + 36);
    const prefix = start > 0 ? '...' : '';
    const suffix = end < normalizedSource.length ? '...' : '';
    return `${prefix}${normalizedSource.slice(start, end)}${suffix}`;
  };

  const highlightKeyword = (text: string, keyword: string) => {
    if (!keyword.trim()) return text;
    const lowerKeyword = keyword.toLowerCase();
    const regex = new RegExp(`(${escapeRegExp(keyword)})`, 'ig');
    return text.split(regex).map((part, idx) => (
      part.toLowerCase() === lowerKeyword ? <span key={`${part}-${idx}`} className="text-red-400 font-bold">{part}</span> : <React.Fragment key={`${part}-${idx}`}>{part}</React.Fragment>
    ));
  };

  const searchNotes = (rawKeyword: string) => {
    const keyword = rawKeyword.trim();
    if (!keyword) {
      return [];
    }

    const nextResults: SearchResultItem[] = [];
    notes.forEach((note) => {
      const normalizedTitle = (note.title || '').trim();
      const titleMatch = normalizedTitle.toLowerCase().includes(keyword.toLowerCase());
      if (titleMatch) {
        nextResults.push({
          id: `${note.id}-title`,
          noteId: note.id,
          noteTitle: normalizedTitle || t.untitled,
          field: 'title',
          snippet: normalizedTitle || t.untitled,
        });
      }

      const contentPieces: string[] = [];
      if (note.content) contentPieces.push(getPlainTextFromHtml(note.content));
      if (note.mindMapData?.nodes?.length) contentPieces.push(note.mindMapData.nodes.map(n => n.text || '').join(' '));
      if (note.blocks?.length) {
        note.blocks.forEach((block) => {
          if (block.type === 'mindmap' && block.data?.nodes?.length) {
            contentPieces.push(block.data.nodes.map((n: any) => n.text || '').join(' '));
          }
        });
      }
      const mergedContent = contentPieces.join(' ').replace(/\s+/g, ' ').trim();
      if (mergedContent.toLowerCase().includes(keyword.toLowerCase())) {
        nextResults.push({
          id: `${note.id}-content`,
          noteId: note.id,
          noteTitle: normalizedTitle || t.untitled,
          field: 'content',
          snippet: buildSnippet(mergedContent, keyword),
        });
      }
    });

    return nextResults;
  };

  useEffect(() => {
    if (!searchOpen) return;
    setSearchResults(searchNotes(searchKeyword));
  }, [searchKeyword, notes, searchOpen, t.untitled]);

  useEffect(() => {
    if (!searchOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [searchOpen]);

  useEffect(() => {
    if (!onWorkspaceChange) return;
    if (workspaceSyncTimerRef.current) {
      window.clearTimeout(workspaceSyncTimerRef.current);
    }
    workspaceSyncTimerRef.current = window.setTimeout(() => {
      onWorkspaceChange({
        lang,
        notebooks,
        folders,
        notes,
        tasks,
        activeNoteId,
        viewMode,
      });
      workspaceSyncTimerRef.current = null;
    }, 1200);
    return () => {
      if (workspaceSyncTimerRef.current) {
        window.clearTimeout(workspaceSyncTimerRef.current);
        workspaceSyncTimerRef.current = null;
      }
    };
  }, [lang, notebooks, folders, notes, tasks, activeNoteId, viewMode, onWorkspaceChange]);

  useEffect(() => {
    const syncViewport = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile !== lastMobileRef.current) {
        setSidebarOpen(!mobile);
        lastMobileRef.current = mobile;
      }
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  useEffect(() => {
    if (!cameraModalOpen || !cameraStream || !cameraVideoRef.current) return;
    cameraVideoRef.current.srcObject = cameraStream;
    cameraVideoRef.current.play().catch(() => {});
  }, [cameraModalOpen, cameraStream]);

  useEffect(() => {
    return () => {
      if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
    };
  }, [cameraStream]);

  // The contentEditable node is unmounted by other workspace views. Rehydrate on return,
  // even when the active note ID has not changed, without overwriting live edits on input.
  useEffect(() => {
    if (viewMode === 'notes' && editorRef.current && activeNote?.type === 'text') {
       editorRef.current.innerHTML = activeNote.content || '';
       hydrateAudioWidgetsInEditor();
    }
  }, [activeNoteId, viewMode, activeNote?.type]);

  useEffect(() => {
    setIsPenMode(false);
    setEditingMindMapBlockId(null);
  }, [activeNoteId]);

  useEffect(() => {
    if (activeNote?.type !== 'mindmap') {
      setMindMapSelectedId(null);
      setMindMapLinkMode(false);
    }
  }, [activeNote?.id, activeNote?.type]);

  useEffect(() => {
    return () => {
      const recorder = memoRecorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onerror = null;
        recorder.onstop = null;
        if (recorder.state !== 'inactive') recorder.stop();
      }
      memoStreamRef.current?.getTracks().forEach((track) => track.stop());
      memoStreamRef.current = null;
      memoRecorderRef.current = null;
      memoChunksRef.current = [];
      memoNoteIdRef.current = null;
    };
  }, []);

  const notifyStorageLimit = () => {
    const now = Date.now();
    if (now - storageLimitNotifyAtRef.current < 1200) return;
    storageLimitNotifyAtRef.current = now;
    setStorageUpgradeOpen(true);
  };

  const canStoreWorkspace = (
    nextNotes: Note[],
    nextFolders: FolderType[] = folders,
    nextNotebooks: Notebook[] = notebooks,
    nextTasks: ProjectTask[] = tasks,
    notify = true
  ) => {
    const nextBytes =
      nextNotes === notes && nextFolders === folders && nextNotebooks === notebooks && nextTasks === tasks
        ? workspaceUsageBytes
        : estimateWorkspaceSizeWithCache(nextNotes, nextFolders, nextNotebooks, nextTasks);
    if (nextBytes <= workspaceCapacity || nextBytes <= workspaceUsageBytes) return true;
    if (notify) notifyStorageLimit();
    return false;
  };

  const canStoreNotePatch = (note: Note, patch: Partial<Note>, notify = true) => {
    const currentSize = estimateNoteSize(note);
    const nextSize = estimateNoteSize({ ...note, ...patch });
    const nextBytes = workspaceUsageBytes - currentSize + nextSize;
    if (nextBytes <= workspaceCapacity) return true;
    if (workspaceUsageBytes > workspaceCapacity && nextSize <= currentSize) return true;
    if (notify) notifyStorageLimit();
    return false;
  };

  useEffect(() => {
    const isOverLimit = workspaceUsageBytes > workspaceCapacity;
    if (isOverLimit && !wasStorageOverLimitRef.current) {
      notifyStorageLimit();
    }
    wasStorageOverLimitRef.current = isOverLimit;
  }, [workspaceUsageBytes, workspaceCapacity]);

  const updateNote = (id: string, updates: Partial<Note>, options?: { skipStorageCheck?: boolean }) => {
    setNotes((prev) => {
      let found = false;
      const next = prev.map((n) => {
        if (n.id !== id) return n;
        found = true;
        return { ...n, ...updates, updatedAt: Date.now() };
      });
      if (!found) return prev;
      if (!options?.skipStorageCheck && !canStoreWorkspace(next)) return prev;
      return next;
    });
  };

  // Knowledge shelves use the same notebook/folder hierarchy, not a duplicate database.
  const createKnowledgeNotebook = (name:string):string|null => {
    const title=name.trim().slice(0,100);if(!title)return null;
    const id='nb'+crypto.randomUUID();
    const next=[...notebooks,{id,name:buildUniqueName(title,notebooks.map(n=>n.name),title),createdAt:Date.now()}];
    if(!canStoreWorkspace(notes,folders,next,tasks))return null;
    setNotebooks(next);return id;
  };
  const createKnowledgeCategory = (notebookId:string, parentId:string|null, name:string):string|null => {
    const title=name.trim().slice(0,100);
    if(!title||!notebooks.some(n=>n.id===notebookId)||(parentId&&!folders.some(f=>f.id===parentId&&f.notebookId===notebookId))) return null;
    const id='f'+crypto.randomUUID();
    const siblings=folders.filter(f=>f.notebookId===notebookId&&f.parentId===parentId).map(f=>f.name);
    const next=[...folders,{id,notebookId,parentId,name:buildUniqueName(title,siblings,title),color:FOLDER_COLORS[folders.length%FOLDER_COLORS.length]}];
    if(!canStoreWorkspace(notes,next,notebooks,tasks)) return null;
    setFolders(next);setExpandedFolders(prev=>new Set([...prev,...(parentId?[parentId]:[]),id]));return id;
  };
  const updateKnowledgeMeta = (id:string, patch:{parentId?:string;tags?:string[]}):boolean => {
    const note=notes.find(n=>n.id===id);if(!note)return false;
    if(patch.parentId&&!folders.some(f=>f.id===patch.parentId))return false;
    const parentId=patch.parentId||note.parentId;
    const tags=patch.tags?Array.from(new Set(patch.tags.map(t=>t.trim().slice(0,60)).filter(Boolean))).slice(0,30):note.tags;
    const title=parentId===note.parentId?note.title:buildUniqueName(note.title,notes.filter(n=>n.id!==id&&n.parentId===parentId).map(n=>n.title),t.newNote);
    const next=notes.map(n=>n.id===id?{...n,parentId,tags,title,updatedAt:Date.now()}:n);
    if(!canStoreWorkspace(next))return false;
    setNotes(next);setExpandedFolders(prev=>new Set([...prev,parentId]));return true;
  };

  const storeCapture=(draft:{title:string;body:string;folderId:string;source_url:string}) => {
                  if (!folders.some(f => f.id === draft.folderId)) return false;
                  const id = crypto.randomUUID();
                  const note: Note = { id, parentId: draft.folderId, title: uniqueProjectTitle(draft.title.trim().slice(0,200)||t.newNote, notes.filter(n => n.parentId === draft.folderId).map(n => n.title)), content: '<div>'+escapeHtml(draft.body).replace(/\n/g,'<br />')+'</div>'+(draft.source_url ? '<div>Source: '+escapeHtml(draft.source_url)+'</div>' : ''), tags: [], updatedAt: Date.now(), type: 'text', blocks: [] };
                  const nextNotes = [note, ...notes];
                  if (!canStoreWorkspace(nextNotes)) return false;
                  setNotes(nextNotes); setExpandedFolders(prev => new Set([...prev, draft.folderId]));
                  setActiveNoteId(id); return id;
                };

  const createRepo=(bookId:string,raw:string)=>{
    const name=raw.trim();
    if(!name||!notebooks.some(b=>b.id===bookId)||folders.some(f=>f.notebookId===bookId&&!f.parentId&&f.name.toLocaleLowerCase()===name.toLocaleLowerCase()))return '';
    const batch=templateFolders(bookId,name,null,()=>crypto.randomUUID()),next=[...folders,...batch];
    if(!canStoreWorkspace(notes,next))return '';
    setFolders(next);setExpandedFolders(prev=>new Set([...prev,batch[0].id]));return batch[0].id;
  };
  const importProject=(batch:{id:string;notes:Note[];folders:FolderType[]},commit:boolean)=>{
    const first=batch.folders[0];
    if(!notebooks.some(n=>n.id===first.notebookId)||folders.some(f=>!f.parentId&&f.notebookId===first.notebookId&&f.name.trim().toLowerCase()===first.name.trim().toLowerCase()))throw Error('该书柜中已有同名仓库，请修改名称。');
    const nextNotes=[...batch.notes,...notes],nextFolders=[...folders,...batch.folders];
    if(!canStoreWorkspace(nextNotes,nextFolders,notebooks,tasks,false))throw Error('空间不足，未写入文件。请先释放空间。');
    if(commit){setFolders(nextFolders);setNotes(nextNotes);setExpandedFolders(prev=>new Set([...prev,batch.id]));}
  };
  const syncMessage=useFileSync({notes,folders,notebooks,apply:(next,dirs)=>{
    if(!canStoreWorkspace(next,dirs,notebooks,tasks,false))return false;
    setFolders(dirs);setNotes(next);return true;
  },open:id=>{setActiveNoteId(id);setViewMode('notes');}});
  // Task Handlers
  const handleAddTask = (task: ProjectTask) => {
    const nextTasks = [...tasks, task];
    if (!canStoreWorkspace(notes, folders, notebooks, nextTasks)) return;
    setTasks(nextTasks);
  };
  const handleImportTasks = (generated: ProjectTask[]) => {
    const nextTasks = [...tasks, ...generated];
    if (!canStoreWorkspace(notes, folders, notebooks, nextTasks)) return false;
    setTasks(nextTasks); return true;
  };
  const handleUpdateTask = (updatedTask: ProjectTask) => {
    const nextTasks = tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t));
    if (!canStoreWorkspace(notes, folders, notebooks, nextTasks)) return;
    setTasks(nextTasks);
  };
  const handleDeleteTask = (taskId: string) => setTasks(tasks.filter(t => t.id !== taskId));
  
  const updateBlockData = (blockId: string, newData: any) => {
     if (!activeNote) return;
     const newBlocks = (activeNote.blocks || []).map(b => 
         b.id === blockId ? { ...b, data: newData } : b
     );
     updateNote(activeNote.id, { blocks: newBlocks });
  };
  
  const deleteBlock = (blockId: string) => {
      if(!activeNote || !editorRef.current) return;
      const el = editorRef.current.querySelector(`#${blockId}`);
      if(el) el.remove();
      const newBlocks = (activeNote.blocks || []).filter(b => b.id !== blockId);
      const cleanContent = getCleanContent();
      updateNote(activeNote.id, { content: cleanContent, blocks: newBlocks });
      if (editingMindMapBlockId === blockId) setEditingMindMapBlockId(null);
  };

  useEffect(() => {
    if (!activeNote || !editorRef.current) return;
    const widgets: HTMLElement[] = Array.from(editorRef.current.querySelectorAll<HTMLElement>('.excel-widget, .mindmap-widget'));
    const portals = widgets.map(widget => {
        const id = widget.id;
        const block = activeNote.blocks?.find(b => b.id === id);
        if (block && block.type === 'excel') {
            return ReactDOM.createPortal(
                <div className="relative group my-2" contentEditable={false} onMouseDown={(e) => { e.stopPropagation(); }}>
                    <div className="absolute -top-6 right-0 opacity-0 group-hover:opacity-100 transition-opacity z-50 flex gap-2">
                         <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded">EXCEL GRID</span>
                         <button onClick={() => deleteBlock(id)} className="p-0.5 bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white rounded transition-colors" title={t.deleteBlock}><Trash2 size={12}/></button>
                    </div>
                    <Suspense fallback={<div className="h-[120px] rounded-lg border border-slate-800 bg-slate-900/40" />}>
                      <ExcelGrid data={block.data} onChange={(d) => updateBlockData(id, d)} />
                    </Suspense>
                </div>,
                widget, id
            );
        }
        if (block && block.type === 'mindmap') {
            const isEditing = editingMindMapBlockId === id;
            return ReactDOM.createPortal(
                <div className="relative group my-2" contentEditable={false} onMouseDown={(e) => { e.stopPropagation(); }}>
                    <div className="absolute -top-6 right-0 opacity-0 group-hover:opacity-100 transition-opacity z-50 flex gap-2">
                         <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded">{t.mindMapBadge}</span>
                         <button onClick={() => deleteBlock(id)} className="p-0.5 bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white rounded transition-colors" title={t.deleteBlock}><Trash2 size={12}/></button>
                    </div>
                    {isEditing ? (
                      <div className="h-[320px] rounded-xl overflow-hidden border border-slate-800/70 relative">
                        <button
                          onClick={() => setEditingMindMapBlockId(null)}
                          className="absolute top-2 right-2 z-20 px-2.5 py-1 rounded-md bg-indigo-600/90 hover:bg-indigo-500 text-white text-[10px] font-bold"
                          type="button"
                        >
                          瀹屾垚
                        </button>
                        <MindMapCanvas
                          noteId={`${activeNote.id}-${id}`}
                          initialData={block.data}
                          notes={notes}
                          folders={folders}
                          onChange={(d) => updateBlockData(id, d)}
                        />
                      </div>
                    ) : (
                      <MindMapEmbeddedPreview
                        data={block.data}
                        t={t}
                        onEdit={() => setEditingMindMapBlockId(id)}
                      />
                    )}
                </div>,
                widget, id
            );
        }
        return null;
    }).filter(Boolean);
    setBlockPortals(portals);
  }, [activeNote?.blocks, activeNoteId, viewMode, editingMindMapBlockId, t.deleteBlock, t.mindMapBadge]); 

  const applyLocalStyle = (type: 'font' | 'size' | 'color', val: string) => {
    document.execCommand('styleWithCSS', false, 'true');
    if (type === 'font') document.execCommand('fontName', false, val);
    if (type === 'size') {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
            const span = document.createElement('span');
            span.style.fontSize = val;
            const range = selection.getRangeAt(0);
            range.surroundContents(span);
        }
    }
    if (type === 'color') document.execCommand('foreColor', false, val);
    handleInput();
  };

  const applyHierarchy = (type: 'h1' | 'h2' | 'h3' | 'list') => {
    document.execCommand('formatBlock', false, type === 'list' ? 'div' : type);
    if (type === 'list') document.execCommand('insertUnorderedList');
    handleInput();
  };

  const applyInlineFormat = (type: 'bold' | 'italic' | 'underline') => {
    document.execCommand(type, false);
    handleInput();
  };

  const insertExcelBlock = () => {
    if (!editorRef.current || !activeNote) return;
    editorRef.current.focus();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !editorRef.current.contains(selection.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }

    const blockId = `excel-${Date.now()}`;
    const initialData = [['', '', ''], ['', '', ''], ['', '', '']];
    const newBlock: InlineBlock = { id: blockId, type: 'excel', data: { cells: initialData, merges: [] } };
    const currentBlocks = activeNote?.blocks || [];
    const newBlocks = [...currentBlocks, newBlock];
    const html = `<div id="${blockId}" class="excel-widget select-none" contenteditable="false" style="min-height: 100px;"></div><div><br></div>`;
    document.execCommand('insertHTML', false, html);
    const cleanContent = getCleanContent();
    updateNote(activeNote.id, { content: cleanContent, blocks: newBlocks });
  };

  const insertMindMapBlock = () => {
    if (!activeNote || activeNote.type !== 'text' || !editorRef.current) return;
    editorRef.current.focus();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !editorRef.current.contains(selection.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }

    const blockId = `mindmap-${Date.now()}`;
    const newBlock: InlineBlock = {
      id: blockId,
      type: 'mindmap',
      data: {
        nodes: [{ id: `mm-${Date.now()}`, parentId: null, text: 'Central Topic', x: 300, y: 160, marked: false }],
        links: [],
      },
    };
    const currentBlocks = activeNote.blocks || [];
    const newBlocks = [...currentBlocks, newBlock];
    const html = `<div id="${blockId}" class="mindmap-widget select-none" contenteditable="false" style="min-height: 320px;"></div><div><br></div>`;
    document.execCommand('insertHTML', false, html);
    const cleanContent = getCleanContent();
    updateNote(activeNote.id, { content: cleanContent, blocks: newBlocks });
    setEditingMindMapBlockId(blockId);
  };

  const insertKeyPoint = () => {
    const marker = `<span class="todo-marker cursor-pointer select-none mr-2 text-slate-400 text-xl leading-none align-middle" contenteditable="false">\u25EF</span>`;
    document.execCommand('insertHTML', false, marker);
    handleInput();
  };

  const saveEditorSelection = () => {
    if (!editorRef.current) return;
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0 && editorRef.current.contains(selection.anchorNode)) {
      savedSelectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  };

  const restoreEditorSelection = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    if (savedSelectionRef.current) {
      selection.addRange(savedSelectionRef.current);
    } else {
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      selection.addRange(range);
    }
  };

  const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escapeAttribute = (value: string) => escapeHtml(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const blobToDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || '');
      reader.onerror = () => reject(new Error('Read blob failed'));
      reader.readAsDataURL(blob);
    });
  const getErrorNameAndMessage = (error: unknown): { name: string; message: string } => {
    const name =
      error && typeof error === 'object' && 'name' in error ? String((error as { name?: unknown }).name || '') : '';
    const message =
      error && typeof error === 'object' && 'message' in error ? String((error as { message?: unknown }).message || '') : '';
    return { name, message };
  };
  const getRecordingErrorMessage = (error: unknown): string => {
    const { name, message } = getErrorNameAndMessage(error);
    if (!window.isSecureContext) return t.recordingSecureHint;
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return t.recordingUnsupported;
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return t.recordingPermissionDenied;
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return t.recordingNoDevice;
    if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return t.recordingDeviceBusy;
    if (name === 'NotSupportedError' || name === 'TypeError') return t.recordingUnsupported;
    if (name || message) return `${t.recordingUnknownWithDetail} ${name || 'Error'}${message ? `: ${message}` : ''}`;
    return t.recordingFailed;
  };
  const getTranscriptionErrorMessage = (error: unknown): string => {
    const { message } = getErrorNameAndMessage(error);
    if (!message) return t.recordingTranscribeFailed;

    const extractMessage = (raw: string): string => {
      try {
        const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown; status?: unknown; code?: unknown };
        if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message.trim();
        if (typeof parsed.error === 'string' && parsed.error.trim()) return extractMessage(parsed.error.trim());
        if (parsed.error && typeof parsed.error === 'object') {
          const nested = parsed.error as { message?: unknown; status?: unknown; code?: unknown; error?: unknown };
          if (typeof nested.message === 'string' && nested.message.trim()) return nested.message.trim();
          if (
            nested.status === 'RESOURCE_EXHAUSTED' ||
            nested.code === 429 ||
            (typeof nested.message === 'string' && nested.message.includes('RESOURCE_EXHAUSTED'))
          ) {
            return t.recordingQuotaExceeded;
          }
        }
        if (
          parsed.status === 'RESOURCE_EXHAUSTED' ||
          parsed.code === 429 ||
          raw.includes('RESOURCE_EXHAUSTED') ||
          raw.includes('"code":429')
        ) {
          return t.recordingQuotaExceeded;
        }
      } catch {
        // keep raw message fallback
      }
      if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('"code":429')) return t.recordingQuotaExceeded;
      return raw;
    };

    const nice = extractMessage(message);
    if (!nice) return t.recordingTranscribeFailed;
    if (nice === t.recordingQuotaExceeded) return nice;
    return `${t.recordingTranscribeFailedWithDetail} ${nice}`;
  };

  const buildAudioWidgetHtml = (audioDataUrl: string, fileName: string, mimeType: string) => {
    const safeName = escapeHtml(fileName || 'audio');
    const safeData = escapeAttribute(audioDataUrl);
    const safeMime = escapeAttribute(mimeType || 'audio/mpeg');
    return `
      <div
        class="media-item audio-widget inline-block align-top my-2 w-[240px] max-w-[240px] rounded-lg border border-slate-700 bg-slate-900/70 p-1.5"
        contenteditable="false"
        data-audio-src="${safeData}"
        data-audio-mime="${safeMime}"
        data-audio-name="${escapeAttribute(safeName)}"
        data-playback-rate="1"
        data-transcript=""
        data-expanded="0"
      >
        <div class="mb-1.5 flex items-center justify-between gap-1 text-xs text-slate-300">
          <span class="audio-name inline-flex items-center rounded-md border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-200 max-w-[108px] truncate" title="${escapeAttribute(t.audioRenameHint)}">${safeName}</span>
          <button type="button" data-audio-action="transcribe-audio" class="rounded-md border border-indigo-500/40 bg-indigo-500/15 px-1.5 py-1 text-[10px] text-indigo-200 hover:bg-indigo-500/25">${escapeHtml(t.audioToText)}</button>
          <button type="button" data-audio-action="toggle-transcript" class="rounded-md border border-slate-600 bg-slate-800 px-1.5 py-1 text-[10px] text-slate-200 hover:bg-slate-700">▾</button>
          <button type="button" data-media-action="delete" class="inline-flex items-center justify-center w-5 h-5 rounded-full border border-red-500/50 bg-red-500/20 text-red-300 hover:bg-red-500/35 text-[12px] leading-none">×</button>
        </div>
        <audio controls class="my-1 w-full"><source src="${safeData}" type="${safeMime}"></audio>
        <div class="audio-transcript-panel hidden mt-1.5 border-t border-slate-700 pt-1.5">
          <textarea
            class="audio-transcript-input w-full min-h-[76px] rounded-md border border-slate-600 bg-slate-950/70 p-1.5 text-[11px] text-slate-100 outline-none"
            placeholder="${escapeAttribute(t.audioTranscriptPlaceholder)}"
          ></textarea>
          <div class="mt-1 flex items-center gap-2">
            <button type="button" data-audio-action="save-transcript" class="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1 text-[10px] text-emerald-200 hover:bg-emerald-500/25">${escapeHtml(t.audioTranscriptApply)}</button>
          </div>
        </div>
      </div>
      <div><br></div>
    `;
  };

  const appendAudioWidgetToNote = (noteId: string, audioDataUrl: string, mimeType: string, fileName: string) => {
    const html = buildAudioWidgetHtml(audioDataUrl, fileName, mimeType);
    if (activeNote?.id === noteId && activeNote.type === 'text' && editorRef.current) {
      restoreEditorSelection();
      document.execCommand('insertHTML', false, html);
      handleInput();
      saveEditorSelection();
      return;
    }
    const target = notes.find((note) => note.id === noteId);
    if (!target) return;
    const nextContent = `${target.content || ''}${html}`;
    if (!canStoreNotePatch(target, { content: nextContent, updatedAt: Date.now() })) return;
    updateNote(noteId, { content: nextContent }, { skipStorageCheck: true });
  };

  const appendRecordingTranscriptToNote = (noteId: string, transcript: string) => {
    const text = (transcript || '').trim();
    if (!text) {
      alert(t.recordingNoSpeech);
      return;
    }

    const nowLabel = new Date().toLocaleString();
    const transcriptHtml = `
      <div class="my-2 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-1.5">
        <div class="mb-1 text-[10px] font-bold uppercase tracking-wide text-indigo-300">${escapeHtml(t.recordMemo)} · ${escapeHtml(nowLabel)}</div>
        <div class="text-xs leading-relaxed text-slate-100">${escapeHtml(text).replace(/\n/g, '<br>')}</div>
      </div>
      <div><br></div>
    `;

    if (activeNote?.id === noteId && activeNote.type === 'text' && editorRef.current) {
      restoreEditorSelection();
      document.execCommand('insertHTML', false, transcriptHtml);
      handleInput();
      saveEditorSelection();
      return;
    }

    const target = notes.find((note) => note.id === noteId);
    if (!target) return;
    const nextContent = `${target.content || ''}${transcriptHtml}`;
    if (!canStoreNotePatch(target, { content: nextContent, updatedAt: Date.now() })) return;
    updateNote(noteId, { content: nextContent }, { skipStorageCheck: true });
  };

  const syncAudioWidgetTranscript = (widget: HTMLElement, raw: string, openPanel = false) => {
    const transcript = raw || '';
    widget.setAttribute('data-transcript', transcript);
    const panel = widget.querySelector<HTMLElement>('.audio-transcript-panel');
    const input = widget.querySelector<HTMLTextAreaElement>('.audio-transcript-input');
    if (input) {
      input.value = transcript;
      input.textContent = transcript;
    }
    if (openPanel && panel) panel.classList.remove('hidden');
  };

  const setAudioWidgetExpanded = (widget: HTMLElement, expanded: boolean) => {
    widget.setAttribute('data-expanded', expanded ? '1' : '0');
    const advanced = widget.querySelector<HTMLElement>('.audio-advanced');
    const panel = widget.querySelector<HTMLElement>('.audio-transcript-panel');
    if (advanced) advanced.classList.toggle('hidden', !expanded);
    if (!expanded && panel) panel.classList.add('hidden');
  };

  const setAudioPlaybackRate = (widget: HTMLElement, rate: number) => {
    const safeRate = Number.isFinite(rate) ? Math.min(2, Math.max(0.5, rate)) : 1;
    widget.setAttribute('data-playback-rate', String(safeRate));
    const audio = widget.querySelector<HTMLAudioElement>('audio');
    if (audio) audio.playbackRate = safeRate;
    const select = widget.querySelector<HTMLSelectElement>('.audio-speed-select');
    if (select) select.value = String(safeRate);
  };

  const formatPhotoOcrBadgeText = (confidence?: number | null) => {
    if (typeof confidence === 'number' && Number.isFinite(confidence) && confidence >= 0) {
      const clamped = Math.max(0, Math.min(100, confidence));
      return `${t.photoOcrTitle} ${clamped.toFixed(1)}%`;
    }
    return t.photoOcrTitle;
  };

  const readPhotoOcrConfidence = (widget: HTMLElement): number | null => {
    const raw = widget.getAttribute('data-photo-ocr-confidence');
    if (!raw || !raw.trim()) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };

  const syncPhotoWidgetOcr = (widget: HTMLElement, raw: string, confidence?: number | null) => {
    const text = raw || '';
    widget.setAttribute('data-photo-ocr', text);
    if (confidence === null) {
      widget.removeAttribute('data-photo-ocr-confidence');
    } else if (typeof confidence === 'number' && Number.isFinite(confidence)) {
      widget.setAttribute('data-photo-ocr-confidence', confidence.toFixed(2));
    }
    const textarea = widget.querySelector<HTMLTextAreaElement>('.photo-ocr-input');
    if (textarea) {
      textarea.value = text;
      textarea.textContent = text;
    }
    const badge = widget.querySelector<HTMLElement>('.photo-ocr-badge');
    if (badge) {
      badge.textContent = formatPhotoOcrBadgeText(readPhotoOcrConfidence(widget));
    }
  };

  const getPhotoTool = (widget: HTMLElement): PhotoDrawTool => {
    const value = (widget.getAttribute('data-photo-tool') || 'pencil') as PhotoDrawTool;
    return ['pencil', 'line', 'arrow', 'rect', 'ellipse', 'circle'].includes(value) ? value : 'pencil';
  };

  const getPhotoColor = (widget: HTMLElement): string => {
    const value = (widget.getAttribute('data-photo-color') || DEFAULT_PHOTO_MARK_COLOR).trim();
    return /^#[0-9a-fA-F]{6}$/.test(value) ? value : DEFAULT_PHOTO_MARK_COLOR;
  };

  const parsePhotoDrawings = (widget: HTMLElement): any[] => {
    const raw = widget.getAttribute('data-photo-drawings') || '[]';
    try {
      const items = JSON.parse(raw);
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  };

  const setPhotoDrawings = (widget: HTMLElement, drawings: any[]) => {
    widget.setAttribute('data-photo-drawings', JSON.stringify(drawings || []));
  };

  const ensurePhotoCanvasSize = (widget: HTMLElement) => {
    const frame = widget.querySelector<HTMLElement>('.photo-frame');
    const canvas = widget.querySelector<HTMLCanvasElement>('.photo-draw-canvas');
    if (!frame || !canvas) return null;
    const width = Math.max(1, Math.round(frame.clientWidth));
    const height = Math.max(1, Math.round(frame.clientHeight));
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const pixelW = Math.round(width * dpr);
    const pixelH = Math.round(height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height };
  };

  const renderPhotoDrawing = (
    ctx: CanvasRenderingContext2D,
    drawing: any,
    width: number,
    height: number
  ) => {
    const color = typeof drawing?.color === 'string' ? drawing.color : DEFAULT_PHOTO_MARK_COLOR;
    const tool = drawing?.tool as PhotoDrawTool;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const toPx = (p: { x: number; y: number }) => ({ x: (p?.x || 0) * width, y: (p?.y || 0) * height });

    if (tool === 'pencil') {
      const points = Array.isArray(drawing?.points) ? drawing.points : [];
      if (points.length < 2) return;
      const first = toPx(points[0]);
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      points.slice(1).forEach((point: any) => {
        const p = toPx(point);
        ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      return;
    }

    const start = toPx(drawing?.start || { x: 0, y: 0 });
    const end = toPx(drawing?.end || { x: 0, y: 0 });
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    if (tool === 'line' || tool === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      if (tool === 'arrow') {
        const angle = Math.atan2(dy, dx || 0.0001);
        const len = 12;
        const wing = Math.PI / 8;
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - len * Math.cos(angle - wing), end.y - len * Math.sin(angle - wing));
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - len * Math.cos(angle + wing), end.y - len * Math.sin(angle + wing));
        ctx.stroke();
      }
      return;
    }

    if (tool === 'rect') {
      const left = Math.min(start.x, end.x);
      const top = Math.min(start.y, end.y);
      const w = Math.abs(dx);
      const h = Math.abs(dy);
      ctx.strokeRect(left, top, w, h);
      return;
    }

    const cx = (start.x + end.x) / 2;
    const cy = (start.y + end.y) / 2;
    const rx = Math.abs(dx) / 2;
    const ry = Math.abs(dy) / 2;
    ctx.beginPath();
    if (tool === 'circle') {
      const r = Math.max(rx, ry);
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    } else {
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
  };

  const redrawPhotoDrawings = (widget: HTMLElement, draft?: any) => {
    const canvasInfo = ensurePhotoCanvasSize(widget);
    if (!canvasInfo) return;
    const { ctx, width, height } = canvasInfo;
    ctx.clearRect(0, 0, width, height);
    const drawings = parsePhotoDrawings(widget);
    drawings.forEach((drawing) => renderPhotoDrawing(ctx, drawing, width, height));
    if (draft) renderPhotoDrawing(ctx, draft, width, height);
  };

  const setPhotoTool = (widget: HTMLElement, tool: PhotoDrawTool) => {
    widget.setAttribute('data-photo-tool', tool);
    const buttons = widget.querySelectorAll<HTMLButtonElement>('button[data-photo-action="tool"]');
    buttons.forEach((btn) => {
      const isActive = btn.getAttribute('data-photo-tool') === tool;
      btn.classList.toggle('border-cyan-400', isActive);
      btn.classList.toggle('text-cyan-200', isActive);
      btn.classList.toggle('bg-cyan-500/20', isActive);
    });
  };

  const setPhotoColor = (widget: HTMLElement, color: string) => {
    const nextColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_PHOTO_MARK_COLOR;
    widget.setAttribute('data-photo-color', nextColor);
    const swatches = widget.querySelectorAll<HTMLButtonElement>('button[data-photo-action="set-color"]');
    swatches.forEach((btn) => {
      const isActive = btn.getAttribute('data-photo-color')?.toLowerCase() === nextColor.toLowerCase();
      btn.classList.toggle('ring-2', isActive);
      btn.classList.toggle('ring-white', isActive);
    });
  };

  const getPhotoCropRect = (widget: HTMLElement) => {
    const x = Number(widget.getAttribute('data-photo-crop-x') || '0.15');
    const y = Number(widget.getAttribute('data-photo-crop-y') || '0.15');
    const w = Number(widget.getAttribute('data-photo-crop-w') || '0.7');
    const h = Number(widget.getAttribute('data-photo-crop-h') || '0.7');
    return {
      x: Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0.15)),
      y: Math.max(0, Math.min(1, Number.isFinite(y) ? y : 0.15)),
      w: Math.max(0.05, Math.min(1, Number.isFinite(w) ? w : 0.7)),
      h: Math.max(0.05, Math.min(1, Number.isFinite(h) ? h : 0.7)),
    };
  };

  const setPhotoCropRect = (widget: HTMLElement, next: { x: number; y: number; w: number; h: number }) => {
    const minSize = 0.05;
    let x = Math.max(0, Math.min(1, next.x));
    let y = Math.max(0, Math.min(1, next.y));
    let w = Math.max(minSize, Math.min(1, next.w));
    let h = Math.max(minSize, Math.min(1, next.h));
    if (x + w > 1) x = 1 - w;
    if (y + h > 1) y = 1 - h;
    widget.setAttribute('data-photo-crop-x', String(x));
    widget.setAttribute('data-photo-crop-y', String(y));
    widget.setAttribute('data-photo-crop-w', String(w));
    widget.setAttribute('data-photo-crop-h', String(h));
    const box = widget.querySelector<HTMLElement>('.photo-crop-box');
    if (box) {
      box.style.left = `${x * 100}%`;
      box.style.top = `${y * 100}%`;
      box.style.width = `${w * 100}%`;
      box.style.height = `${h * 100}%`;
    }
  };

  const setPhotoCropMode = (widget: HTMLElement, enabled: boolean) => {
    widget.setAttribute('data-photo-crop-mode', enabled ? '1' : '0');
    const layer = widget.querySelector<HTMLElement>('.photo-crop-layer');
    if (layer) layer.classList.toggle('hidden', !enabled);
    const cropBtn = widget.querySelector<HTMLButtonElement>('button[data-photo-action="crop"]');
    if (cropBtn) {
      cropBtn.classList.toggle('border-cyan-400', enabled);
      cropBtn.classList.toggle('bg-cyan-500/20', enabled);
      cropBtn.classList.toggle('text-cyan-200', enabled);
    }
  };

  const applyPhotoCrop = (widget: HTMLElement) => {
    const img = widget.querySelector<HTMLImageElement>('.photo-image');
    const src = widget.getAttribute('data-photo-src') || img?.src || '';
    if (!img || !src) return;
    const rect = getPhotoCropRect(widget);
    const temp = new Image();
    temp.onload = () => {
      const sx = Math.max(0, Math.min(temp.width - 1, Math.round(rect.x * temp.width)));
      const sy = Math.max(0, Math.min(temp.height - 1, Math.round(rect.y * temp.height)));
      const sw = Math.max(1, Math.min(temp.width - sx, Math.round(rect.w * temp.width)));
      const sh = Math.max(1, Math.min(temp.height - sy, Math.round(rect.h * temp.height)));
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(temp, sx, sy, sw, sh, 0, 0, sw, sh);
      const data = canvas.toDataURL('image/jpeg', 0.92);
      widget.setAttribute('data-photo-src', data);
      img.src = data;
      setPhotoCropMode(widget, false);
      setPhotoCropRect(widget, { x: 0.15, y: 0.15, w: 0.7, h: 0.7 });
      setPhotoDrawings(widget, []);
      redrawPhotoDrawings(widget);
      handleInput();
    };
    temp.src = src;
  };

  const setPhotoWidgetExpanded = (widget: HTMLElement, expanded: boolean) => {
    widget.setAttribute('data-photo-expanded', expanded ? '1' : '0');
    const advanced = widget.querySelector<HTMLElement>('.photo-advanced');
    const moveZone = widget.querySelector<HTMLElement>('.photo-move-zone');
    const resizeHandle = widget.querySelector<HTMLElement>('.photo-resize-handle');
    const cropLayer = widget.querySelector<HTMLElement>('.photo-crop-layer');
    const marked = widget.getAttribute('data-photo-marked') === '1';
    if (advanced) advanced.classList.toggle('hidden', !expanded);
    if (moveZone) moveZone.classList.toggle('hidden', !expanded || marked);
    if (resizeHandle) resizeHandle.classList.toggle('hidden', !expanded || marked);
    if (cropLayer) {
      const cropMode = widget.getAttribute('data-photo-crop-mode') === '1';
      cropLayer.classList.toggle('hidden', !expanded || !cropMode);
    }
  };

  const setPhotoWidgetSize = (widget: HTMLElement, width: number) => {
    const w = Math.max(160, Math.min(1200, Number.isFinite(width) ? width : 360));
    widget.setAttribute('data-photo-width', String(Math.round(w)));
    widget.style.width = `${Math.round(w)}px`;
    redrawPhotoDrawings(widget);
  };

  const setPhotoWidgetPosition = (widget: HTMLElement, x: number, y: number) => {
    const nx = Number.isFinite(x) ? x : 0;
    const ny = Number.isFinite(y) ? y : 0;
    widget.setAttribute('data-photo-x', String(Math.round(nx)));
    widget.setAttribute('data-photo-y', String(Math.round(ny)));
    widget.style.transform = `translate(${Math.round(nx)}px, ${Math.round(ny)}px)`;
  };

  const setPhotoWidgetMarked = (widget: HTMLElement, marked: boolean) => {
    widget.setAttribute('data-photo-marked', marked ? '1' : '0');
    const img = widget.querySelector<HTMLImageElement>('.photo-image');
    const markTools = widget.querySelector<HTMLElement>('.photo-mark-tools');
    const drawCanvas = widget.querySelector<HTMLElement>('.photo-draw-canvas');
    if (img) {
      img.classList.toggle('ring-2', marked);
      img.classList.toggle('ring-amber-400', marked);
    }
    if (markTools) markTools.classList.toggle('hidden', !marked);
    if (drawCanvas) drawCanvas.classList.toggle('pointer-events-none', !marked);
    const markBtn = widget.querySelector<HTMLButtonElement>('button[data-photo-action="mark"]');
    if (markBtn) markBtn.textContent = marked ? t.unmark : t.mark;
    setPhotoWidgetExpanded(widget, widget.getAttribute('data-photo-expanded') === '1');
    if (marked && !widget.getAttribute('data-photo-tool')) setPhotoTool(widget, 'pencil');
    if (!widget.getAttribute('data-photo-color')) setPhotoColor(widget, DEFAULT_PHOTO_MARK_COLOR);
    redrawPhotoDrawings(widget);
  };

  const beginPhotoWidgetDrag = (
    widget: HTMLElement,
    mode: 'move' | 'resize',
    startClientX: number,
    startClientY: number
  ) => {
    const startLeft = Number(widget.getAttribute('data-photo-x') || '0');
    const startTop = Number(widget.getAttribute('data-photo-y') || '0');
    const startWidth = Number(widget.getAttribute('data-photo-width') || `${widget.clientWidth || 360}`);

    const onMove = (ev: MouseEvent) => {
      if (mode === 'move') {
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        setPhotoWidgetPosition(widget, startLeft + dx, startTop + dy);
      } else {
        const dx = ev.clientX - startClientX;
        setPhotoWidgetSize(widget, startWidth + dx);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      handleInput();
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const hydrateAudioWidgetsInEditor = () => {
    if (!editorRef.current) return;
    const widgets = editorRef.current.querySelectorAll('.audio-widget') as NodeListOf<HTMLElement>;
    widgets.forEach((widget: HTMLElement) => {
      const transcript = widget.getAttribute('data-transcript') || '';
      syncAudioWidgetTranscript(widget, transcript, false);
      const expanded = widget.getAttribute('data-expanded') === '1';
      setAudioWidgetExpanded(widget, expanded);
      const rate = Number(widget.getAttribute('data-playback-rate') || '1');
      setAudioPlaybackRate(widget, rate);
    });
    const photos = editorRef.current.querySelectorAll('.photo-widget') as NodeListOf<HTMLElement>;
    photos.forEach((photo: HTMLElement) => {
      photo.setAttribute('draggable', 'false');
      const img = photo.querySelector<HTMLImageElement>('.photo-image');
      if (img) img.draggable = false;
      const text = photo.getAttribute('data-photo-ocr') || '';
      syncPhotoWidgetOcr(photo, text, readPhotoOcrConfidence(photo));
      if (!photo.getAttribute('data-photo-tool')) photo.setAttribute('data-photo-tool', 'pencil');
      if (!photo.getAttribute('data-photo-color')) photo.setAttribute('data-photo-color', DEFAULT_PHOTO_MARK_COLOR);
      if (!photo.getAttribute('data-photo-drawings')) photo.setAttribute('data-photo-drawings', '[]');
      if (!photo.getAttribute('data-photo-crop-x')) photo.setAttribute('data-photo-crop-x', '0.15');
      if (!photo.getAttribute('data-photo-crop-y')) photo.setAttribute('data-photo-crop-y', '0.15');
      if (!photo.getAttribute('data-photo-crop-w')) photo.setAttribute('data-photo-crop-w', '0.7');
      if (!photo.getAttribute('data-photo-crop-h')) photo.setAttribute('data-photo-crop-h', '0.7');
      if (!photo.getAttribute('data-photo-crop-mode')) photo.setAttribute('data-photo-crop-mode', '0');
      setPhotoWidgetExpanded(photo, photo.getAttribute('data-photo-expanded') === '1');
      setPhotoWidgetSize(photo, Number(photo.getAttribute('data-photo-width') || '360'));
      setPhotoWidgetPosition(photo, Number(photo.getAttribute('data-photo-x') || '0'), Number(photo.getAttribute('data-photo-y') || '0'));
      setPhotoWidgetMarked(photo, photo.getAttribute('data-photo-marked') === '1');
      setPhotoTool(photo, getPhotoTool(photo));
      setPhotoColor(photo, getPhotoColor(photo));
      setPhotoCropRect(photo, getPhotoCropRect(photo));
      setPhotoCropMode(photo, photo.getAttribute('data-photo-crop-mode') === '1');
      redrawPhotoDrawings(photo);
    });
  };

  const handleAudioWidgetAction = async (button: HTMLButtonElement) => {
    const action = button.getAttribute('data-audio-action');
    if (!action) return;
    const widget = button.closest('.audio-widget') as HTMLElement | null;
    if (!widget) return;
    const panel = widget.querySelector<HTMLElement>('.audio-transcript-panel');
    const input = widget.querySelector<HTMLTextAreaElement>('.audio-transcript-input');
    if (action === 'toggle-transcript') {
      if (panel) panel.classList.toggle('hidden');
      if (panel && !panel.classList.contains('hidden') && input) input.focus();
      return;
    }
    if (action === 'save-transcript') {
      syncAudioWidgetTranscript(widget, input?.value || '', true);
      handleInput();
      return;
    }
    if (action === 'download-audio') return;

    if (action === 'transcribe-audio') {
      const src =
        widget.getAttribute('data-audio-src') ||
        widget.querySelector<HTMLSourceElement>('audio source')?.src ||
        widget.querySelector<HTMLAudioElement>('audio')?.currentSrc ||
        '';
      if (!src) return;

      const originalLabel = button.textContent || '';
      button.disabled = true;
      button.textContent = t.audioTranscribing;
      try {
        const transcript = await geminiService.transcribeAudio(src);
        syncAudioWidgetTranscript(widget, transcript || '', true);
        handleInput();
      } catch (error) {
        console.error('Audio transcription failed', error);
      } finally {
        button.disabled = false;
        button.textContent = originalLabel;
      }
    }
  };

  const handlePhotoWidgetOcr = async (photoWidget: HTMLElement) => {
    const src = photoWidget.getAttribute('data-photo-src') || photoWidget.querySelector<HTMLImageElement>('img')?.src || '';
    if (!src) return;
    if (photoWidget.getAttribute('data-photo-ocr-running') === '1') return;

    const badge = photoWidget.querySelector<HTMLElement>('.photo-ocr-badge');
    photoWidget.setAttribute('data-photo-ocr-running', '1');
    if (badge) badge.textContent = t.photoOcrRunning;
    try {
      const result = await recognizeImage(src, lang);
      syncPhotoWidgetOcr(photoWidget, result.text, result.confidence);
      handleInput();
    } catch (error) {
      console.error('Photo OCR failed', error);
      const message = error instanceof Error ? error.message : 'OCR failed';
      syncPhotoWidgetOcr(photoWidget, message, null);
      handleInput();
    } finally {
      photoWidget.setAttribute('data-photo-ocr-running', '0');
      if (badge) {
        badge.textContent = formatPhotoOcrBadgeText(readPhotoOcrConfidence(photoWidget));
      }
    }
  };

  const handlePhotoWidgetAction = async (button: HTMLButtonElement) => {
    const action = button.getAttribute('data-photo-action');
    if (!action) return;
    const widget = button.closest('.photo-widget') as HTMLElement | null;
    if (!widget) return;

    if (action === 'ocr') {
      await handlePhotoWidgetOcr(widget);
      return;
    }
    if (action === 'mark') {
      const marked = widget.getAttribute('data-photo-marked') === '1';
      setPhotoWidgetMarked(widget, !marked);
      handleInput();
      return;
    }
    if (action === 'tool') {
      const tool = (button.getAttribute('data-photo-tool') || 'pencil') as PhotoDrawTool;
      setPhotoTool(widget, tool);
      return;
    }
    if (action === 'set-color') {
      const color = button.getAttribute('data-photo-color') || DEFAULT_PHOTO_MARK_COLOR;
      setPhotoColor(widget, color);
      return;
    }
    if (action === 'clear-mark') {
      setPhotoDrawings(widget, []);
      redrawPhotoDrawings(widget);
      handleInput();
      return;
    }
    if (action === 'crop') {
      const enabled = widget.getAttribute('data-photo-crop-mode') === '1';
      if (!enabled && !widget.getAttribute('data-photo-crop-x')) {
        setPhotoCropRect(widget, { x: 0.15, y: 0.15, w: 0.7, h: 0.7 });
      }
      setPhotoCropMode(widget, !enabled);
      return;
    }
  };

  const insertInlineHtml = (html: string) => {
    restoreEditorSelection();
    document.execCommand('insertHTML', false, html);
    handleInput();
    saveEditorSelection();
  };

  const insertSymbol = () => {
    saveEditorSelection();
    setSymbolModalOpen(true);
  };

  const insertFormula = () => {
    saveEditorSelection();
    formulaEditingTargetRef.current = null;
    setFormulaModalOpen(true);
  };

  const clearSelectedEmbed = () => {
    if (selectedEmbedRef.current) {
      selectedEmbedRef.current.classList.remove('editor-embed-selected');
      selectedEmbedRef.current = null;
    }
  };

  const setSelectedEmbed = (node: HTMLElement | null) => {
    if (!node) {
      clearSelectedEmbed();
      return;
    }
    if (selectedEmbedRef.current === node) return;
    clearSelectedEmbed();
    node.classList.add('editor-embed-selected');
    selectedEmbedRef.current = node;
  };

  const extractLatexCandidate = (raw: string) => {
    const block = raw.match(/\$\$([\s\S]*?)\$\$/);
    if (block?.[1]?.trim()) return block[1].trim();
    const inline = raw.match(/\$([^$]+)\$/);
    if (inline?.[1]?.trim()) return inline[1].trim();
    return raw.trim();
  };

  const normalizeToLatex = async (raw: string) => {
    const plain = extractLatexCandidate(raw);
    if (!plain) return '';
    try {
      const response = await geminiService.convertToLatex(plain);
      return extractLatexCandidate(response || plain) || plain;
    } catch (error) {
      console.error('Formula LaTeX conversion failed, fallback to raw text.', error);
      return plain;
    }
  };

  useEffect(() => {
    if (!formulaModalOpen) return;
    const field = formulaMathfieldRef.current as (HTMLElement & { value?: string; getValue?: (format?: string) => string }) | null;
    if (!field) return;
    const current = typeof field.getValue === 'function' ? field.getValue('latex') : (field.value || '');
    if ((current || '') !== formulaDraft) {
      field.value = formulaDraft;
    }
    void ensureMathlive();
  }, [formulaModalOpen, formulaDraft]);

  useEffect(() => {
    clearSelectedEmbed();
  }, [activeNoteId, viewMode]);

  const renderFormulaMarkup = (latex: string): string => {
    const source = (latex || '').trim() || 'E = mc^2';
    try {
      if (mathliveConvert) return mathliveConvert(source);
      void ensureMathlive();
      return `<span class="text-slate-100">${escapeHtml(source)}</span>`;
    } catch (error) {
      console.error('Formula render failed, fallback to plain text.', error);
      return `<span class="text-slate-100">${escapeHtml(source)}</span>`;
    }
  };

  const buildFormulaHtml = (latex: string) => {
    const safeLatex = escapeHtml(latex);
    const rich = renderFormulaMarkup(latex);
    return `<span class="formula-print inline-flex px-2 py-1 rounded-md border border-violet-500/40 bg-violet-500/10 text-violet-100 mx-1" contenteditable="false" data-latex="${safeLatex}"><span class="formula-math leading-tight text-slate-100">${rich}</span></span>&nbsp;`;
  };

  const handleEditorDoubleClick = (e: React.MouseEvent) => {
     const target = e.target as HTMLElement;
     const formulaNode = target.closest('.formula-print') as HTMLElement | null;
     if (formulaNode) {
         const latex = (formulaNode.getAttribute('data-latex') || '').trim() || 'E = mc^2';
         formulaEditingTargetRef.current = formulaNode;
         setFormulaDraft(latex);
         setFormulaError(null);
         setFormulaModalOpen(true);
         return;
     }
     const photoWidget = target.closest('.photo-widget') as HTMLElement | null;
     if (photoWidget) {
         const inPhotoFrame = Boolean(target.closest('.photo-frame'));
         const cropMode = photoWidget.getAttribute('data-photo-crop-mode') === '1';
         if (cropMode && inPhotoFrame) {
             applyPhotoCrop(photoWidget);
             return;
         }
         const expanded = photoWidget.getAttribute('data-photo-expanded') === '1';
         setPhotoWidgetExpanded(photoWidget, !expanded);
         return;
     }
     const audioName = target.closest('.audio-name') as HTMLElement | null;
     if (audioName) {
         const widget = audioName.closest('.audio-widget') as HTMLElement | null;
         if (!widget) return;
         const oldName = audioName.textContent || '';
         const input = document.createElement('input');
         input.type = 'text';
         input.value = oldName;
         input.className = 'w-[180px] rounded border border-slate-600 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-100 outline-none';
         audioName.replaceWith(input);
         input.focus();
         input.select();
         const finish = (cancel = false) => {
           const nextName = cancel ? oldName : (input.value.trim() || oldName);
           const span = document.createElement('span');
           span.className = 'audio-name inline-flex items-center rounded-md border border-slate-700 px-2 py-0.5 text-[11px] text-slate-200';
           span.title = t.audioRenameHint;
           span.textContent = nextName;
           widget.setAttribute('data-audio-name', nextName);
           input.replaceWith(span);
           if (!cancel) handleInput();
         };
         input.addEventListener('keydown', (ev) => {
           if (ev.key === 'Enter') finish(false);
           if (ev.key === 'Escape') finish(true);
         });
         input.addEventListener('blur', () => finish(false));
         return;
     }
     const audioWidget = target.closest('.audio-widget') as HTMLElement | null;
     if (audioWidget) {
         const panel = audioWidget.querySelector<HTMLElement>('.audio-transcript-panel');
         if (panel) panel.classList.toggle('hidden');
         return;
     }
     const chip = target.closest('.file-chip');
     if (chip) {
         const url = chip.getAttribute('data-url');
         if (url) window.open(url, '_blank');
     }
  };

  const handlePdfWidgetExtract = async (button: HTMLButtonElement) => {
    const widget = button.closest('.media-item');
    const url = widget?.querySelector('.file-chip')?.getAttribute('data-url') || '';
    if (!url.startsWith('blob:')) { window.alert(lang.startsWith('zh') ? '请重新添加本地 PDF 后识别。' : 'Reattach the local PDF before extracting.'); return; }
    if (!window.confirm(lang.startsWith('zh') ? '将此 PDF 发送到配置的 AI 服务进行提取？原附件不变，识别文本会添加到当前笔记中供核对。' : 'Send this PDF to the configured AI service? The attachment stays unchanged and the extracted text is added for review.')) return;
    button.disabled = true;
    try {
      const response = await fetch(url);
      if (!response.ok) throw Error('Reattach the PDF before extracting');
      const blob = await response.blob();
      if (!blob.size || blob.size > 8000000) throw Error('PDF must be 8 MB or smaller');
      const data = await new Promise<string>((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error('Could not read PDF'));
        reader.readAsDataURL(new Blob([blob],{type:'application/pdf'}));
      });
      const result = await geminiService.extractDocument(data);
      // Do not insert a late result into a different note or deleted attachment.
      if (!widget || !editorRef.current?.contains(widget)) return;
      if (!result.trim()) throw Error('No text extracted');
      const paragraph = document.createElement('div');
      paragraph.textContent = result;
      paragraph.style.whiteSpace='pre-wrap';
      widget.insertAdjacentElement('afterend',paragraph);
      handleInput();
    } catch (error) { window.alert(error instanceof Error ? error.message : String(error)); }
    finally { button.disabled = false; }
  };

  const handleEditorClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const pdfExtract = target.closest<HTMLButtonElement>('button[data-media-action="extract-pdf"]');
    if (pdfExtract) { e.preventDefault(); e.stopPropagation(); void handlePdfWidgetExtract(pdfExtract); return; }

    const deleteButton = target.closest('[data-media-action="delete"]') as HTMLElement | null;
    if (deleteButton) {
      e.preventDefault();
      e.stopPropagation();
      const media = deleteButton.closest('.media-item') as HTMLElement | null;
      if (media) {
        media.remove();
        handleInput();
      }
      return;
    }

    const audioActionButton = target.closest('button[data-audio-action]') as HTMLButtonElement | null;
    if (audioActionButton) {
      e.preventDefault();
      e.stopPropagation();
      void handleAudioWidgetAction(audioActionButton);
      return;
    }

    const photoActionButton = target.closest('button[data-photo-action]') as HTMLButtonElement | null;
    if (photoActionButton) {
      e.preventDefault();
      e.stopPropagation();
      void handlePhotoWidgetAction(photoActionButton);
      return;
    }
    
    // Check for note link
    const noteLink = target.closest('.note-link');
    if (noteLink) {
        const title = noteLink.getAttribute('data-note-title');
        if (title) {
            const note = notes.find(n => n.title === title);
            if (note) {
                setActiveNoteId(note.id);
                return;
            }
        }
    }

    if (target.classList.contains('todo-marker')) {
      const isChecked = target.innerText.includes('\u2713');
      if (isChecked) {
        target.innerText = '\u25EF';
        target.classList.remove('text-green-400');
        target.classList.add('text-slate-400');
        const next = target.nextSibling;
        if (next && next.nodeName === 'SPAN' && (next as HTMLElement).style.textDecoration.includes('line-through')) {
          (next as HTMLElement).style.textDecoration = 'none';
          (next as HTMLElement).style.opacity = '1';
        }
      } else {
        target.innerText = '\u2713';
        target.classList.remove('text-slate-400');
        target.classList.add('text-green-400');
        const next = target.nextSibling;
        if (next) {
          if (next.nodeType === 3) {
            const span = document.createElement('span');
            span.style.textDecoration = 'line-through';
            span.style.opacity = '0.6';
            target.parentNode?.insertBefore(span, next);
            span.appendChild(next);
          } else if (next.nodeName === 'SPAN') {
            (next as HTMLElement).style.textDecoration = 'line-through';
            (next as HTMLElement).style.opacity = '0.6';
          }
        }
      }
      handleInput();
      return;
    }

    const selectable = target.closest('.formula-print, .media-item, .excel-widget, .mindmap-widget') as HTMLElement | null;
    setSelectedEmbed(selectable);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    const selected = selectedEmbedRef.current;
    if (!selected || !editorRef.current?.contains(selected)) return;

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;

    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
    if (active && active !== editorRef.current && active.isContentEditable) return;

    e.preventDefault();
    e.stopPropagation();
    selected.remove();
    clearSelectedEmbed();
    handleInput();
  };

  const handleEditorMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const cropDrag = target.closest('[data-photo-crop-drag]') as HTMLElement | null;
    if (cropDrag) {
      const widget = cropDrag.closest('.photo-widget') as HTMLElement | null;
      const frame = cropDrag.closest('.photo-frame') as HTMLElement | null;
      if (!widget || !frame || widget.getAttribute('data-photo-crop-mode') !== '1') return;
      e.preventDefault();
      e.stopPropagation();
      const mode = cropDrag.getAttribute('data-photo-crop-drag') || 'move';
      const start = getPhotoCropRect(widget);
      const frameRect = frame.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const min = 0.05;

      const onMove = (ev: MouseEvent) => {
        const dx = (ev.clientX - startX) / Math.max(1, frameRect.width);
        const dy = (ev.clientY - startY) / Math.max(1, frameRect.height);
        let next = { ...start };
        if (mode === 'move') {
          next.x = start.x + dx;
          next.y = start.y + dy;
        } else if (mode === 'nw') {
          next.x = start.x + dx;
          next.y = start.y + dy;
          next.w = start.w - dx;
          next.h = start.h - dy;
        } else if (mode === 'ne') {
          next.y = start.y + dy;
          next.w = start.w + dx;
          next.h = start.h - dy;
        } else if (mode === 'sw') {
          next.x = start.x + dx;
          next.w = start.w - dx;
          next.h = start.h + dy;
        } else if (mode === 'se') {
          next.w = start.w + dx;
          next.h = start.h + dy;
        }
        if (next.w < min) next.w = min;
        if (next.h < min) next.h = min;
        setPhotoCropRect(widget, next);
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      return;
    }

    const drawCanvas = target.closest('.photo-draw-canvas') as HTMLCanvasElement | null;
    if (drawCanvas) {
      const widget = drawCanvas.closest('.photo-widget') as HTMLElement | null;
      if (!widget || widget.getAttribute('data-photo-marked') !== '1') return;
      e.preventDefault();
      e.stopPropagation();

      const rect = drawCanvas.getBoundingClientRect();
      const toNorm = (clientX: number, clientY: number) => ({
        x: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
        y: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
      });
      const start = toNorm(e.clientX, e.clientY);
      const tool = getPhotoTool(widget);
      const color = getPhotoColor(widget);
      const draft =
        tool === 'pencil'
          ? { tool: 'pencil' as const, color, points: [start] }
          : { tool, color, start, end: start };

      const onMove = (ev: MouseEvent) => {
        const point = toNorm(ev.clientX, ev.clientY);
        const state = photoDrawStateRef.current;
        if (!state) return;
        if (state.draft.tool === 'pencil') {
          state.draft.points.push(point);
        } else {
          state.draft.end = point;
        }
        redrawPhotoDrawings(widget, state.draft);
      };

      const onUp = () => {
        const state = photoDrawStateRef.current;
        if (!state) return;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        const drawings = parsePhotoDrawings(widget);
        drawings.push(state.draft);
        setPhotoDrawings(widget, drawings);
        redrawPhotoDrawings(widget);
        photoDrawStateRef.current = null;
        handleInput();
      };

      photoDrawStateRef.current = { widget, tool, color, draft, onMove, onUp };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      redrawPhotoDrawings(widget, draft);
      return;
    }

    const dragHandle = target.closest('[data-photo-drag]') as HTMLElement | null;
    if (dragHandle) {
      const widget = dragHandle.closest('.photo-widget') as HTMLElement | null;
      if (!widget) return;
      const mode = dragHandle.getAttribute('data-photo-drag');
      if (!mode) return;
      e.preventDefault();
      e.stopPropagation();
      beginPhotoWidgetDrag(widget, mode === 'resize' ? 'resize' : 'move', e.clientX, e.clientY);
      return;
    }

    const frame = target.closest('.photo-frame') as HTMLElement | null;
    if (!frame) return;
    const widget = frame.closest('.photo-widget') as HTMLElement | null;
    if (!widget) return;
    const marked = widget.getAttribute('data-photo-marked') === '1';
    const cropMode = widget.getAttribute('data-photo-crop-mode') === '1';
    if (marked || cropMode) return;
    const rect = frame.getBoundingClientRect();
    const edgeGap = 14;
    const nearResizeEdge = rect.right - e.clientX <= edgeGap || rect.bottom - e.clientY <= edgeGap;
    e.preventDefault();
    e.stopPropagation();
    beginPhotoWidgetDrag(widget, nearResizeEdge ? 'resize' : 'move', e.clientX, e.clientY);
  };

  const handleEditorDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('.media-item') || target.closest('.photo-widget') || target.closest('.audio-widget')) {
      e.preventDefault();
    }
  };

  const handleEditorContextMenu = (e: React.MouseEvent) => {
      const selection = window.getSelection();
      const text = selection?.toString();
      if (text && text.trim().length > 0 && selection && selection.rangeCount > 0) {
          e.preventDefault();
          const range = selection.getRangeAt(0).cloneRange();
          setLinkMenu({
              x: e.clientX,
              y: e.clientY,
              text: text,
              range: range
          });
      }
  };

  const handleLinkNote = (targetNote: Note) => {
      if (!linkMenu) return;
      const { range, text } = linkMenu;
      
      // Restore selection
      const selection = window.getSelection();
      if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
          
          // Insert HTML span with dashed underline
          const html = `<span class="note-link text-indigo-300 border-b border-dashed border-indigo-400 cursor-pointer" contenteditable="false" data-note-title="${targetNote.title}">${text}</span>&nbsp;`;
          document.execCommand('insertHTML', false, html);
          
          handleInput();
      }
      setLinkMenu(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote) return;
    if (workspaceUsageBytes >= workspaceCapacity) {
      notifyStorageLimit();
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const url = URL.createObjectURL(file);
    const safeName = escapeHtml(file.name);
    const pdfAction = /\.pdf$/i.test(file.name) || file.type === 'application/pdf'
      ? '<button type="button" data-media-action="extract-pdf" class="ml-1 px-2 py-1 rounded border border-slate-700 text-xs text-cyan-300">'+(lang.startsWith('zh')?'提取文字':'Extract text')+'</button>' : '';
    const html = `&nbsp;<span class="media-item relative inline-flex items-center mr-2 my-1" contenteditable="false"><span class="file-chip inline-flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg cursor-pointer select-none" data-url="${url}" data-name="${safeName}"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-blue-400"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg><span class="text-xs font-medium text-slate-200">${safeName}</span></span>${pdfAction}<button type="button" data-media-action="delete" class="ml-1 inline-flex items-center justify-center w-5 h-5 rounded-full border border-red-500/50 bg-red-500/20 text-red-300 hover:bg-red-500/35 text-[12px] leading-none">×</button></span>&nbsp;`;
    if (editorRef.current) {
        document.execCommand('insertHTML', false, html);
        handleInput();
    }
    if(fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote) return;
    const estimatedAdded = Math.ceil(file.size * 1.4);
    if (workspaceUsageBytes + estimatedAdded > workspaceCapacity) {
      notifyStorageLimit();
      if(imageInputRef.current) imageInputRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      if (base64) {
        insertPhotoWidget(base64, file.name || 'photo.jpg');
      }
    };
    reader.readAsDataURL(file);
    if(imageInputRef.current) imageInputRef.current.value = '';
  };

  const insertPhotoWidget = (base64: string, filename = 'photo.jpg') => {
    if (!editorRef.current) return;
    restoreEditorSelection();
    if (!window.getSelection()?.rangeCount) {
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    editorRef.current.focus();
    const safeName = escapeHtml(filename || 'photo');
    const html = `
      <div class="media-item photo-widget relative inline-block align-top my-2 rounded-lg border border-slate-700 bg-slate-900/70 p-2" style="width: 360px;" contenteditable="false" draggable="false" data-photo-src="${escapeAttribute(base64)}" data-photo-name="${escapeAttribute(safeName)}" data-photo-ocr="" data-photo-ocr-confidence="" data-photo-ocr-running="0" data-photo-expanded="1" data-photo-width="360" data-photo-x="0" data-photo-y="0" data-photo-marked="0" data-photo-tool="pencil" data-photo-color="${DEFAULT_PHOTO_MARK_COLOR}" data-photo-drawings="[]" data-photo-crop-mode="0" data-photo-crop-x="0.15" data-photo-crop-y="0.15" data-photo-crop-w="0.7" data-photo-crop-h="0.7">
        <div class="photo-frame relative overflow-hidden rounded-lg border border-slate-800">
          <img src="${escapeAttribute(base64)}" alt="${safeName}" draggable="false" class="photo-image block w-full h-auto rounded-lg shadow-lg" />
          <canvas class="photo-draw-canvas pointer-events-none absolute inset-0 z-[1]"></canvas>
          <div class="photo-crop-layer hidden absolute inset-0 z-[3]">
            <div class="photo-crop-box absolute border-2 border-cyan-300 bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" data-photo-crop-drag="move">
              <div class="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-cyan-300 border border-white/70 cursor-nwse-resize" data-photo-crop-drag="nw"></div>
              <div class="absolute -right-1.5 -top-1.5 h-3 w-3 rounded-full bg-cyan-300 border border-white/70 cursor-nesw-resize" data-photo-crop-drag="ne"></div>
              <div class="absolute -left-1.5 -bottom-1.5 h-3 w-3 rounded-full bg-cyan-300 border border-white/70 cursor-nesw-resize" data-photo-crop-drag="sw"></div>
              <div class="absolute -right-1.5 -bottom-1.5 h-3 w-3 rounded-full bg-cyan-300 border border-white/70 cursor-nwse-resize" data-photo-crop-drag="se"></div>
            </div>
            <div class="absolute left-2 bottom-2 rounded bg-slate-950/75 px-2 py-1 text-[10px] text-cyan-200">双击图片应用裁剪</div>
          </div>
          <div class="photo-move-zone hidden absolute inset-0 cursor-move" data-photo-drag="move"></div>
          <div class="photo-resize-handle hidden absolute right-0 bottom-0 w-5 h-5 cursor-se-resize bg-cyan-400/60 border border-cyan-200/60 rounded-tl-sm" data-photo-drag="resize"></div>
        </div>
        <div class="photo-advanced hidden mt-2 border-t border-slate-700 pt-2">
          <div class="mb-2 flex items-center justify-between gap-2">
            <div class="text-[11px] text-slate-300">${escapeHtml(t.imageInfo)}: <span class="text-slate-100">${safeName}</span></div>
            <button type="button" data-media-action="delete" class="inline-flex items-center justify-center w-5 h-5 rounded-full border border-red-500/50 bg-red-500/20 text-red-300 hover:bg-red-500/35 text-[12px] leading-none">×</button>
          </div>
          <div class="mb-2 flex items-center flex-wrap gap-1.5">
            <button type="button" data-photo-action="ocr" class="rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2 py-1 text-[11px] text-indigo-200 hover:bg-indigo-500/25">${escapeHtml(t.ocr)}</button>
            <button type="button" data-photo-action="crop" class="rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700">${escapeHtml(t.crop)}</button>
            <button type="button" data-photo-action="mark" class="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/25">${escapeHtml(t.mark)}</button>
            <span class="text-[10px] text-slate-500">${escapeHtml(t.zoom)}: 拖动边框</span>
          </div>
          <div class="photo-mark-tools hidden mb-2 rounded-md border border-slate-700 bg-slate-950/60 p-2">
            <div class="mb-1.5 flex flex-wrap gap-1">
              <button title="铅笔" type="button" data-photo-action="tool" data-photo-tool="pencil" class="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[12px] text-slate-100">✎</button>
              <button title="直线" type="button" data-photo-action="tool" data-photo-tool="line" class="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[12px] text-slate-100">／</button>
              <button title="箭头" type="button" data-photo-action="tool" data-photo-tool="arrow" class="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[12px] text-slate-100">➤</button>
              <button title="方框" type="button" data-photo-action="tool" data-photo-tool="rect" class="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[12px] text-slate-100">▭</button>
              <button title="椭圆" type="button" data-photo-action="tool" data-photo-tool="ellipse" class="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[12px] text-slate-100">⬭</button>
              <button title="圆圈" type="button" data-photo-action="tool" data-photo-tool="circle" class="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[12px] text-slate-100">◯</button>
              <button title="清空" type="button" data-photo-action="clear-mark" class="rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] text-red-200">⌫</button>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${PHOTO_MARK_COLORS.map((color) => `<button type="button" data-photo-action="set-color" data-photo-color="${color}" class="h-5 w-5 rounded-full border border-slate-500" style="background:${color}"></button>`).join('')}
            </div>
          </div>
          <div class="photo-ocr-badge inline-flex items-center rounded-md border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300">${escapeHtml(t.photoOcrTitle)}</div>
          <textarea class="photo-ocr-input mt-2 w-full min-h-[88px] rounded-md border border-slate-600 bg-slate-950/70 p-2 text-xs text-slate-100 outline-none" placeholder="${escapeAttribute(t.photoOcrPlaceholder)}"></textarea>
        </div>
      </div>
      <div><br></div>
    `;
    document.execCommand('insertHTML', false, html);
    handleInput();
    saveEditorSelection();
  };

  const handleCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote) return;
    const estimatedAdded = Math.ceil(file.size * 1.4);
    if (workspaceUsageBytes + estimatedAdded > workspaceCapacity) {
      notifyStorageLimit();
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      if (base64) insertPhotoWidget(base64, file.name || 'photo.jpg');
    };
    reader.readAsDataURL(file);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const closeCameraModal = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
    }
    setCameraStream(null);
    setCameraModalOpen(false);
    setCameraZoom(1);
  };

  const openCameraModal = async () => {
    saveEditorSelection();
    if (!window.isSecureContext) {
      alert(t.cameraSecureHint);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      alert(t.cameraOpenFailed);
      return;
    }
    try {
      // Try multiple constraints for broader browser/device compatibility.
      const constraintsList: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
        { video: { facingMode: { ideal: 'user' } }, audio: false },
        { video: true, audio: false },
      ];
      let stream: MediaStream | null = null;
      for (const constraints of constraintsList) {
        try {
          // eslint-disable-next-line no-await-in-loop
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (stream) break;
        } catch {
          // Try next fallback constraint.
        }
      }
      if (!stream) {
        alert(t.cameraOpenFailed);
        return;
      }
      setCameraStream(stream);
      setCameraZoom(1);
      setCameraModalOpen(true);
    } catch (error) {
      console.error('Camera open failed', error);
      alert(t.cameraOpenFailed);
    }
  };

  const captureFromCamera = () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const z = Math.max(1, Math.min(4, cameraZoom));
    const srcW = video.videoWidth / z;
    const srcH = video.videoHeight / z;
    const srcX = (video.videoWidth - srcW) / 2;
    const srcY = (video.videoHeight - srcH) / 2;
    ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    insertPhotoWidget(dataUrl, `photo-${Date.now()}.jpg`);
    closeCameraModal();
  };

  const toggleRecordingMemo = async () => {
    if (!activeNote || activeNote.type !== 'text') return;
    if (isRecordingMemoProcessing) return;

    const recorder = memoRecorderRef.current;
    if (isRecordingMemo && recorder && recorder.state !== 'inactive') {
      recorder.stop();
      return;
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      alert(getRecordingErrorMessage(new Error('unsupported')));
      return;
    }

    saveEditorSelection();

    try {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasAudioInput = devices.some((device) => device.kind === 'audioinput');
        if (!hasAudioInput) {
          alert(t.recordingNoDevice);
          return;
        }
      } catch {
        // Continue; some browsers may block device enumeration before permission.
      }

      try {
        if (navigator.permissions?.query) {
          const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
          if (status.state === 'denied') {
            alert(t.recordingPermissionDenied);
            return;
          }
        }
      } catch {
        // Ignore unsupported Permissions API in some browsers.
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        stream.getTracks().forEach((track) => track.stop());
        alert(t.recordingNoDevice);
        return;
      }
      const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const mimeType = mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || '';
      let mediaRecorder: MediaRecorder;
      try {
        mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      } catch (error) {
        stream.getTracks().forEach((track) => track.stop());
        alert(getRecordingErrorMessage(error));
        return;
      }

      memoStreamRef.current = stream;
      memoRecorderRef.current = mediaRecorder;
      memoChunksRef.current = [];
      memoNoteIdRef.current = activeNote.id;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) memoChunksRef.current.push(event.data);
      };

      mediaRecorder.onerror = (event) => {
        console.error('Recording error', event);
        setIsRecordingMemo(false);
        setIsRecordingMemoProcessing(false);
        memoStreamRef.current?.getTracks().forEach((track) => track.stop());
        memoStreamRef.current = null;
        memoRecorderRef.current = null;
        memoChunksRef.current = [];
        const err = event && typeof event === 'object' && 'error' in event ? (event as { error?: unknown }).error : undefined;
        alert(getRecordingErrorMessage(err));
      };

      mediaRecorder.onstop = async () => {
        setIsRecordingMemo(false);
        setIsRecordingMemoProcessing(true);
        const targetNoteId = memoNoteIdRef.current;
        const chunks = memoChunksRef.current;
        const audioBlob = new Blob(chunks, { type: mediaRecorder.mimeType || mimeType || 'audio/webm' });

        memoStreamRef.current?.getTracks().forEach((track) => track.stop());
        memoStreamRef.current = null;
        memoRecorderRef.current = null;
        memoChunksRef.current = [];
        memoNoteIdRef.current = null;

        if (!targetNoteId || audioBlob.size === 0) {
          setIsRecordingMemoProcessing(false);
          alert(t.recordingNoSpeech);
          return;
        }

        try {
          const base64Audio = await blobToDataUrl(audioBlob);
          const transcript = await geminiService.transcribeAudio(base64Audio);
          appendRecordingTranscriptToNote(targetNoteId, transcript || '');
        } catch (error) {
          console.error('Recording transcription failed', error);
          const base64Audio = await blobToDataUrl(audioBlob);
          const fileName = `recording-${Date.now()}.webm`;
          appendAudioWidgetToNote(targetNoteId, base64Audio, audioBlob.type || 'audio/webm', fileName);
          const message = getTranscriptionErrorMessage(error);
          alert(`${message}\n${t.recordingAudioSaved}`);
        } finally {
          setIsRecordingMemoProcessing(false);
        }
      };

      mediaRecorder.start();
      setIsRecordingMemo(true);
    } catch (error) {
      console.error('Recording start failed', error);
      memoStreamRef.current?.getTracks().forEach((track) => track.stop());
      memoStreamRef.current = null;
      memoRecorderRef.current = null;
      memoChunksRef.current = [];
      alert(getRecordingErrorMessage(error));
    }
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote) return;
    const estimatedAdded = Math.ceil(file.size * 1.4);
    if (workspaceUsageBytes + estimatedAdded > workspaceCapacity) {
      notifyStorageLimit();
      if (audioInputRef.current) audioInputRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      const html = buildAudioWidgetHtml(base64, file.name || `audio-${Date.now()}.webm`, file.type || 'audio/mpeg');
      if (editorRef.current) {
        document.execCommand('insertHTML', false, html);
        handleInput();
      }
    };
    reader.readAsDataURL(file);
    if (audioInputRef.current) audioInputRef.current.value = '';
  };

  const downloadFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSourceDownload = (type: 'pdf' | 'word' | 'txt') => {
    if (!activeNote || !editorRef.current) return;
    const baseName = (activeNote.title || 'untitled').trim() || 'untitled';
    const safeBaseName = baseName.replace(/[\\/:*?"<>|]/g, '_');
    const rawText = editorRef.current.innerText; 
    const sanitizedContent = activeNote.content.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    const exportStyles = `
      body { font-family: sans-serif; padding: 40px; color: black; line-height: 1.6; }
      img { max-width: 100%; height: auto; }
      audio { display: none !important; }
      .todo-marker { margin-right: 8px; }
      .file-chip { display: inline-flex; border: 1px solid #ccc; padding: 4px; border-radius: 4px; font-size: 10px; }
      .note-link { border-bottom: none !important; text-decoration: none !important; color: inherit !important; }
      .formula-print { display: inline-flex; flex-direction: column; border: 1px solid #bbb; border-radius: 6px; padding: 4px 8px; margin: 0 4px; }
      .formula-math { font-family: "Times New Roman", "Cambria Math", Georgia, serif; line-height: 1.2; display: inline-flex; align-items: center; flex-wrap: wrap; gap: 1px; }
      .fx-group, .fx-plain, .fx-space { display: inline-block; }
      .fx-frac { display: inline-flex; flex-direction: column; align-items: stretch; vertical-align: middle; margin: 0 2px; min-width: 16px; }
      .fx-num, .fx-den { text-align: center; font-size: 0.86em; padding: 0 2px; }
      .fx-bar { border-top: 1px solid currentColor; margin: 1px 0; height: 0; }
      .fx-root { display: inline-flex; align-items: flex-start; margin: 0 2px; }
      .fx-root-sign { font-size: 1.1em; line-height: 1; margin-right: 1px; }
      .fx-root-body { border-top: 1px solid currentColor; padding: 1px 2px 0 2px; }
      .fx-script { display: inline-grid; grid-template-columns: auto auto; grid-template-rows: auto auto; align-items: start; margin: 0 1px; }
      .fx-base { grid-row: 1 / span 2; grid-column: 1; align-self: center; padding-right: 1px; }
      .fx-sup { grid-row: 1; grid-column: 2; font-size: 0.7em; transform: translateY(-0.12em); white-space: nowrap; }
      .fx-sub { grid-row: 2; grid-column: 2; font-size: 0.7em; transform: translateY(0.08em); white-space: nowrap; }
      .fx-op { font-size: 1.15em; display: inline-block; padding: 0 1px; }
    `;
    const exportHtml = `<!doctype html><html><head><meta charset="UTF-8" /><title>${escapeHtml(baseName)}</title><style>${exportStyles}</style></head><body><h1>${escapeHtml(baseName)}</h1>${sanitizedContent}</body></html>`;
    
    if (type === 'txt') {
        downloadFile(`${safeBaseName}.txt`, rawText, 'text/plain');
    } else if (type === 'word') {
        downloadFile(`${safeBaseName}.doc`, exportHtml, 'application/msword');
    } else if (type === 'pdf') {
        const frame = document.createElement('iframe');
        frame.style.position = 'fixed';
        frame.style.right = '0';
        frame.style.bottom = '0';
        frame.style.width = '0';
        frame.style.height = '0';
        frame.style.border = '0';
        frame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(frame);

        const cleanup = () => {
          setTimeout(() => {
            if (frame.parentNode) frame.parentNode.removeChild(frame);
          }, 100);
        };

        const frameDoc = frame.contentWindow?.document;
        if (!frameDoc || !frame.contentWindow) {
          cleanup();
          setSourceDownloadOpen(false);
          return;
        }
        frameDoc.open();
        frameDoc.write(exportHtml);
        frameDoc.close();

        frame.onload = () => {
          const imgs = Array.from(frameDoc.images || []);
          Promise.all(
            imgs.map(
              (img) =>
                new Promise<void>((resolve) => {
                  if (img.complete) resolve();
                  else {
                    img.onload = () => resolve();
                    img.onerror = () => resolve();
                  }
                })
            )
          ).then(() => {
            const w = frame.contentWindow;
            if (!w) {
              cleanup();
              return;
            }
            w.onafterprint = cleanup;
            w.focus();
            w.print();
          });
        };
    }
    setSourceDownloadOpen(false);
  };

  const handlePreviewDownload = () => {
    if (!activeNote) return;
    const baseName = activeNote.title || 'untitled';
    if (previewType === 'markdown') {
        downloadFile(`${baseName}.md`, previewContent, 'text/markdown');
    } else if (previewType === 'latex') {
        downloadFile(`${baseName}.tex`, previewContent, 'application/x-tex');
    }
  };

  const renderContentPreview = (content: string) => {
    const parts = content.split(/(\[BLOCK:.*?\])/g);
    return parts.map((part, i) => {
      const lines = part.split('\n').map((line, li) => <div key={li} dangerouslySetInnerHTML={{ __html: line || '&nbsp;' }} />);
      return <span key={i}>{lines}</span>;
    });
  };

  const escapeMarkdownText = (text: string) =>
    text.replace(/\\/g, '\\\\').replace(/([`*_{}\[\]()#+\-!.>])/g, '\\$1');
  const escapeLatexText = (text: string) =>
    text
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/&/g, '\\&')
      .replace(/%/g, '\\%')
      .replace(/\$/g, '\\$')
      .replace(/#/g, '\\#')
      .replace(/_/g, '\\_')
      .replace(/{/g, '\\{')
      .replace(/}/g, '\\}')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}');

  const convertHtmlToMarkdown = (html: string) => {
    const root = document.createElement('div');
    root.innerHTML = html || '';

    const inlineToMd = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return escapeMarkdownText(node.textContent || '');
      if (!(node instanceof HTMLElement)) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'br') return '\n';
      if (tag === 'strong' || tag === 'b') return `**${Array.from(node.childNodes).map(inlineToMd).join('')}**`;
      if (tag === 'em' || tag === 'i') return `*${Array.from(node.childNodes).map(inlineToMd).join('')}*`;
      if (tag === 'u') return `<u>${Array.from(node.childNodes).map(inlineToMd).join('')}</u>`;
      if (tag === 'code') return `\`${(node.textContent || '').replace(/`/g, '\\`')}\``;
      if (tag === 'a') {
        const href = node.getAttribute('href') || '#';
        const text = Array.from(node.childNodes).map(inlineToMd).join('') || href;
        return `[${text}](${href})`;
      }
      if (tag === 'span' && node.classList.contains('formula-print')) {
        const latex = (node.getAttribute('data-latex') || '').trim();
        return latex ? `$${latex}$` : '';
      }
      return Array.from(node.childNodes).map(inlineToMd).join('');
    };

    const blockToMd = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return escapeMarkdownText(node.textContent || '');
      if (!(node instanceof HTMLElement)) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'h1') return `# ${Array.from(node.childNodes).map(inlineToMd).join('').trim()}\n\n`;
      if (tag === 'h2') return `## ${Array.from(node.childNodes).map(inlineToMd).join('').trim()}\n\n`;
      if (tag === 'h3') return `### ${Array.from(node.childNodes).map(inlineToMd).join('').trim()}\n\n`;
      if (tag === 'ul') {
        const items = Array.from(node.children)
          .filter((c) => c.tagName.toLowerCase() === 'li')
          .map((li) => `- ${Array.from(li.childNodes).map(inlineToMd).join('').trim()}`);
        return `${items.join('\n')}\n\n`;
      }
      if (tag === 'ol') {
        const items = Array.from(node.children)
          .filter((c) => c.tagName.toLowerCase() === 'li')
          .map((li, i) => `${i + 1}. ${Array.from(li.childNodes).map(inlineToMd).join('').trim()}`);
        return `${items.join('\n')}\n\n`;
      }
      if (tag === 'pre') return `\`\`\`\n${node.textContent || ''}\n\`\`\`\n\n`;
      if (tag === 'div' || tag === 'p') {
        const line = Array.from(node.childNodes).map(inlineToMd).join('').trim();
        return line ? `${line}\n\n` : '\n';
      }
      return Array.from(node.childNodes).map(blockToMd).join('');
    };

    return Array.from(root.childNodes).map(blockToMd).join('').replace(/\n{3,}/g, '\n\n').trim();
  };

  const convertHtmlToLatex = (html: string) => {
    const root = document.createElement('div');
    root.innerHTML = html || '';

    const inlineToTex = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return escapeLatexText(node.textContent || '');
      if (!(node instanceof HTMLElement)) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'br') return '\\\\\n';
      if (tag === 'strong' || tag === 'b') return `\\textbf{${Array.from(node.childNodes).map(inlineToTex).join('')}}`;
      if (tag === 'em' || tag === 'i') return `\\textit{${Array.from(node.childNodes).map(inlineToTex).join('')}}`;
      if (tag === 'u') return `\\underline{${Array.from(node.childNodes).map(inlineToTex).join('')}}`;
      if (tag === 'code') return `\\texttt{${escapeLatexText(node.textContent || '')}}`;
      if (tag === 'a') {
        const href = node.getAttribute('href') || '';
        const text = Array.from(node.childNodes).map(inlineToTex).join('') || escapeLatexText(href);
        return href ? `\\href{${escapeLatexText(href)}}{${text}}` : text;
      }
      if (tag === 'span' && node.classList.contains('formula-print')) {
        const latex = (node.getAttribute('data-latex') || '').trim();
        return latex ? `$${latex}$` : '';
      }
      return Array.from(node.childNodes).map(inlineToTex).join('');
    };

    const blockToTex = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return escapeLatexText(node.textContent || '');
      if (!(node instanceof HTMLElement)) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'h1') return `\\section{${Array.from(node.childNodes).map(inlineToTex).join('').trim()}}\n\n`;
      if (tag === 'h2') return `\\subsection{${Array.from(node.childNodes).map(inlineToTex).join('').trim()}}\n\n`;
      if (tag === 'h3') return `\\subsubsection{${Array.from(node.childNodes).map(inlineToTex).join('').trim()}}\n\n`;
      if (tag === 'ul') {
        const items = Array.from(node.children)
          .filter((c) => c.tagName.toLowerCase() === 'li')
          .map((li) => `\\item ${Array.from(li.childNodes).map(inlineToTex).join('').trim()}`);
        return `\\begin{itemize}\n${items.join('\n')}\n\\end{itemize}\n\n`;
      }
      if (tag === 'ol') {
        const items = Array.from(node.children)
          .filter((c) => c.tagName.toLowerCase() === 'li')
          .map((li) => `\\item ${Array.from(li.childNodes).map(inlineToTex).join('').trim()}`);
        return `\\begin{enumerate}\n${items.join('\n')}\n\\end{enumerate}\n\n`;
      }
      if (tag === 'pre') return `\\begin{verbatim}\n${node.textContent || ''}\n\\end{verbatim}\n\n`;
      if (tag === 'div' || tag === 'p') {
        const line = Array.from(node.childNodes).map(inlineToTex).join('').trim();
        return line ? `${line}\n\n` : '\n';
      }
      return Array.from(node.childNodes).map(blockToTex).join('');
    };

    return Array.from(root.childNodes).map(blockToTex).join('').replace(/\n{3,}/g, '\n\n').trim();
  };

  const handleMDClick = async () => {
      if (!activeNote || !editorRef.current) return;
      if (isSplitView && previewType === 'markdown') { setIsSplitView(false); return; }
      setIsProcessing(true);
      try {
        const markdown = convertHtmlToMarkdown(getCleanContent());
        setPreviewContent(markdown); setPreviewType('markdown'); setIsSplitView(true);
      } finally {
        setIsProcessing(false);
      }
  };

  const handleRefineMarkdown = async () => {
    if (!previewContent.trim() || previewType !== 'markdown') return;
    if (!window.confirm(lang.startsWith('zh') ? '将当前 Markdown 预览发送到已配置的 AI 服务进行润色？原笔记不会被修改。' : 'Send this Markdown preview to the configured AI service? The original note will not change.')) return;
    setIsProcessing(true);
    try { setPreviewContent(await geminiService.refineMarkdown(previewContent)); }
    catch (error) { window.alert(error instanceof Error ? error.message : String(error)); }
    finally { setIsProcessing(false); }
  };

  const handleLatexClick = async () => {
      if (!activeNote || !editorRef.current) return;
      if (isSplitView && previewType === 'latex') { setIsSplitView(false); return; }
      setIsProcessing(true);
      try {
        const latex = convertHtmlToLatex(getCleanContent());
        setPreviewContent(latex); setPreviewType('latex'); setIsSplitView(true);
      } finally {
        setIsProcessing(false);
      }
  };

  const togglePenMode = () => {
      const newState = !isPenMode;
      setIsPenMode(newState);
      if (newState) setIsSplitView(false); 
  };
  
  const getCleanContent = () => {
      if(!editorRef.current) return '';
      const clone = editorRef.current.cloneNode(true) as HTMLElement;
      const widgets = clone.querySelectorAll('.excel-widget');
      widgets.forEach(w => w.innerHTML = '');
      return clone.innerHTML;
  };
  
  const handleInput = () => {
      if (!activeNote) return;
      const cleanContent = getCleanContent();
      if (cleanContent === activeNote.content) return;
      if (!canStoreNotePatch(activeNote, { content: cleanContent, updatedAt: Date.now() })) {
        if (editorRef.current) editorRef.current.innerHTML = activeNote.content || '';
        return;
      }
      updateNote(activeNote.id, { content: cleanContent }, { skipStorageCheck: true });
  };

  const handleEditorInput = (e: React.FormEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target instanceof HTMLTextAreaElement && target.classList.contains('audio-transcript-input')) {
      const widget = target.closest('.audio-widget') as HTMLElement | null;
      if (widget) syncAudioWidgetTranscript(widget, target.value, true);
    }
    if (target instanceof HTMLTextAreaElement && target.classList.contains('photo-ocr-input')) {
      const widget = target.closest('.photo-widget') as HTMLElement | null;
      if (widget) syncPhotoWidgetOcr(widget, target.value);
    }
    handleInput();
  };

  const handleDragStart = (e: React.DragEvent, noteId: string) => {
      e.stopPropagation();
      setDraggedNoteId(noteId);
      e.dataTransfer.setData('text/plain', noteId);
      e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
      setDraggedNoteId(null);
      setDropTarget(null);
  };

  const handleFolderDragStart = (e: React.DragEvent, folderId: string) => {
      e.stopPropagation();
      setDraggedFolderId(folderId);
      e.dataTransfer.setData('text/plain', folderId);
      e.dataTransfer.effectAllowed = 'move';
  };

  const handleFolderDragEnd = () => {
      setDraggedFolderId(null);
      setFolderDropTarget(null);
  };

  const isFolderDescendant = (parentId: string, candidateId: string) => {
      const lookup = new Map<string, FolderType>(folders.map((f): [string, FolderType] => [f.id, f]));
      let current = lookup.get(candidateId);
      while (current?.parentId) {
          if (current.parentId === parentId) return true;
          current = lookup.get(current.parentId);
      }
      return false;
  };

  const handleFolderDragOver = (e: React.DragEvent, folderId: string) => {
      if (!draggedFolderId || draggedFolderId === folderId) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const position: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setFolderDropTarget({ folderId, position });
      e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnFolderItem = (e: React.DragEvent, targetFolderId: string) => {
      e.preventDefault();
      e.stopPropagation();
      if (!draggedFolderId || draggedFolderId === targetFolderId || !folderDropTarget) return;
      if (isFolderDescendant(draggedFolderId, targetFolderId)) return;

      setFolders((prev) => {
          const list = [...prev];
          const draggedIndex = list.findIndex((f) => f.id === draggedFolderId);
          const targetIndexInitial = list.findIndex((f) => f.id === targetFolderId);
          if (draggedIndex === -1 || targetIndexInitial === -1) return prev;
          const [dragged] = list.splice(draggedIndex, 1);
          const targetIndex = draggedIndex < targetIndexInitial ? targetIndexInitial - 1 : targetIndexInitial;
          const target = list[targetIndex];
          const insertIndex = targetIndex + (folderDropTarget.position === 'after' ? 1 : 0);
          const moved = { ...dragged, parentId: target.parentId, notebookId: target.notebookId };
          list.splice(insertIndex, 0, moved);
          return list;
      });

      setDraggedFolderId(null);
      setFolderDropTarget(null);
  };

  const handleDragOverNote = (e: React.DragEvent, noteId: string) => {
      if (!draggedNoteId || draggedNoteId === noteId) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const position: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setDropTarget({ noteId, position });
      e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnNote = (e: React.DragEvent, targetNoteId: string) => {
      e.preventDefault();
      e.stopPropagation();
      if (!draggedNoteId || draggedNoteId === targetNoteId || !dropTarget) return;

      setNotes((prev) => {
          const list = [...prev];
          const draggedIndex = list.findIndex((n) => n.id === draggedNoteId);
          if (draggedIndex === -1) return prev;
          const [dragged] = list.splice(draggedIndex, 1);

          const targetIndex = list.findIndex((n) => n.id === targetNoteId);
          if (targetIndex === -1) return prev;
          const target = list[targetIndex];

          const movedNote = { ...dragged, parentId: target.parentId };
          const insertIndex = targetIndex + (dropTarget.position === 'after' ? 1 : 0);
          list.splice(insertIndex, 0, movedNote);
          return list;
      });

      setDraggedNoteId(null);
      setDropTarget(null);
  };

  const handleDropOnFolder = (folderId: string) => {
      if (draggedNoteId) {
          setNotes(prev => {
             const newNotes = [...prev];
             const idx = newNotes.findIndex(n => n.id === draggedNoteId);
             if (idx > -1) {
                 const [note] = newNotes.splice(idx, 1);
                 note.parentId = folderId;
                 newNotes.push(note);
                 return newNotes;
             }
             return prev;
          });
          setDraggedNoteId(null);
          setDropTarget(null);
          setExpandedFolders(prev => new Set([...prev, folderId]));
      }
  };

  const handleNoteRowClick = (e: React.MouseEvent, noteId: string, siblingNoteIds: string[]) => {
    setActiveNoteId(noteId);
    setViewMode('notes');
    if (window.innerWidth < 768) setSidebarOpen(false);

    const withCtrl = e.ctrlKey || e.metaKey;
    const withShift = e.shiftKey;

    if (withShift && siblingNoteIds.length > 0) {
      setSelectedNoteIds((prev) => {
        const next = withCtrl ? new Set(prev) : new Set<string>();
        const anchor = noteSelectionAnchorId && siblingNoteIds.includes(noteSelectionAnchorId)
          ? noteSelectionAnchorId
          : noteId;
        const anchorIndex = siblingNoteIds.indexOf(anchor);
        const currentIndex = siblingNoteIds.indexOf(noteId);
        if (anchorIndex === -1 || currentIndex === -1) {
          next.add(noteId);
          return next;
        }
        const start = Math.min(anchorIndex, currentIndex);
        const end = Math.max(anchorIndex, currentIndex);
        for (let i = start; i <= end; i += 1) next.add(siblingNoteIds[i]);
        return next;
      });
      return;
    }

    if (withCtrl) {
      setSelectedNoteIds((prev) => {
        const next = new Set(prev);
        if (next.has(noteId)) next.delete(noteId);
        else next.add(noteId);
        return next;
      });
      setNoteSelectionAnchorId(noteId);
      return;
    }

    setSelectedNoteIds(new Set([noteId]));
    setNoteSelectionAnchorId(noteId);
  };

  const clearSelectedNotes = () => {
    setSelectedNoteIds(new Set());
    setNoteSelectionAnchorId(null);
  };

  const handleContextMenu = (e: React.MouseEvent, noteId: string) => {
      e.preventDefault();
      setContextMenu({ x: e.clientX, y: e.clientY, noteId });
  };

  const handleContextAction = (action: string, noteId: string) => {
      const targetIndex = notes.findIndex(n => n.id === noteId);
      const targetNote = notes[targetIndex];
      if (!targetNote) return;
      const siblingNotes = notes.filter((n) => n.parentId === targetNote.parentId);

      if (action === 'delete') {
          setPendingDeleteNoteId(noteId);
      } else if (action === 'copy') {
          const baseTitle = `${targetNote.title || t.newNote} (Copy)`;
          const uniqueTitle = buildUniqueName(baseTitle, siblingNotes.map((n) => n.title || ''), t.newNote);
          const newNote = { ...targetNote, id: 'n' + Date.now(), title: uniqueTitle, updatedAt: Date.now() };
          const nextNotes = [...notes, newNote];
          if (!canStoreWorkspace(nextNotes)) return;
          setNotes(nextNotes);
      } else if (action === 'addAbove') {
          const uniqueTitle = buildUniqueName(t.newNote, siblingNotes.map((n) => n.title || ''), t.newNote);
          const newNote: Note = { id: 'n' + Date.now(), parentId: targetNote.parentId, title: uniqueTitle, content: '<div></div>', tags: [], updatedAt: Date.now(), type: 'text' };
          const newNotes = [...notes];
          newNotes.splice(targetIndex, 0, newNote);
          if (!canStoreWorkspace(newNotes)) return;
          setNotes(newNotes);
          setActiveNoteId(newNote.id);
      } else if (action === 'addBelow') {
          const uniqueTitle = buildUniqueName(t.newNote, siblingNotes.map((n) => n.title || ''), t.newNote);
          const newNote: Note = { id: 'n' + Date.now(), parentId: targetNote.parentId, title: uniqueTitle, content: '<div></div>', tags: [], updatedAt: Date.now(), type: 'text' };
          const newNotes = [...notes];
          newNotes.splice(targetIndex + 1, 0, newNote);
          if (!canStoreWorkspace(newNotes)) return;
          setNotes(newNotes);
          setActiveNoteId(newNote.id);
      } else if (action === 'toggleImportant') {
          updateNote(noteId, { isImportant: !targetNote.isImportant });
      }
      setContextMenu(null);
  };

  const confirmDeleteNote = () => {
    if (!pendingDeleteNoteId) return;
    const deletedId = pendingDeleteNoteId;
    setNotes((prev) => prev.filter((n) => n.id !== pendingDeleteNoteId));
    if (activeNoteId === pendingDeleteNoteId) setActiveNoteId(null);
    setPendingDeleteNoteId(null);
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      next.delete(pendingDeleteNoteId);
      return next;
    });
    if (noteSelectionAnchorId === deletedId) setNoteSelectionAnchorId(null);
  };

  const confirmDeleteSelectedNotes = () => {
    if (!pendingDeleteNoteIds || pendingDeleteNoteIds.length === 0) return;
    const ids = new Set(pendingDeleteNoteIds);
    setNotes((prev) => prev.filter((n) => !ids.has(n.id)));
    if (activeNoteId && ids.has(activeNoteId)) setActiveNoteId(null);
    setPendingDeleteNoteIds(null);
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    if (noteSelectionAnchorId && ids.has(noteSelectionAnchorId)) setNoteSelectionAnchorId(null);
  };

  const confirmDeleteFolder = () => {
    if (!pendingDeleteFolderId || !pendingDeleteFolderInfo) return;
    const deletedNoteIds = new Set(notes.filter((n) => pendingDeleteFolderInfo.ids.has(n.parentId)).map((n) => n.id));
    setFolders((prev) => prev.filter((f) => !pendingDeleteFolderInfo.ids.has(f.id)));
    setNotes((prev) => prev.filter((n) => !pendingDeleteFolderInfo.ids.has(n.parentId)));
    setExpandedFolders((prev) => {
      const remaining: string[] = [];
      prev.forEach((id) => {
        if (!pendingDeleteFolderInfo.ids.has(id)) remaining.push(id);
      });
      return new Set<string>(remaining);
    });
    if (activeNoteId && deletedNoteIds.has(activeNoteId)) {
      setActiveNoteId(null);
    }
    setPendingDeleteFolderId(null);
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      deletedNoteIds.forEach((id) => next.delete(id));
      return next;
    });
    if (noteSelectionAnchorId && deletedNoteIds.has(noteSelectionAnchorId)) setNoteSelectionAnchorId(null);
  };

  const startNoteEditing = (id: string, title: string) => {
    setEditingNoteId(id);
    setEditingNoteValue(title);
  };

  const saveNoteRename = (cancel = false) => {
    if (!editingNoteId) return;
    if (!cancel) {
      const trimmed = editingNoteValue.trim();
      if (trimmed) {
        setNotes((prev) => {
          const target = prev.find((n) => n.id === editingNoteId);
          if (!target) return prev;
          const siblingNames = prev
            .filter((n) => n.parentId === target.parentId && n.id !== editingNoteId)
            .map((n) => n.title || '');
          const uniqueTitle = buildUniqueName(trimmed, siblingNames, t.newNote);
          const next = prev.map((n) => (n.id === editingNoteId ? { ...n, title: uniqueTitle, updatedAt: Date.now() } : n));
          if (!canStoreWorkspace(next)) return prev;
          return next;
        });
      }
    }
    setEditingNoteId(null);
    setEditingNoteValue('');
  };

  const sharedTreeProps = {
    folders, notes, folderById, childFoldersByParent, visibleNotesByFolder, expandedFolders, editingId, editValue, activeNoteId,
    toggleFolder: (id: string) => { const n = new Set(expandedFolders); n.has(id) ? n.delete(id) : n.add(id); setExpandedFolders(n); },
    setEditValue, 
    handleRenameSave: () => {
      if (!editingId) return;
      if (editingId.startsWith('nb')) {
        setNotebooks((prev) => {
          const target = prev.find((nb) => nb.id === editingId);
          if (!target) return prev;
          const existingNames = prev.filter((nb) => nb.id !== editingId).map((nb) => nb.name || '');
          const uniqueName = buildUniqueName(editValue, existingNames, t.newFolder);
          const next = prev.map((nb) => (nb.id === editingId ? { ...nb, name: uniqueName } : nb));
          if (!canStoreWorkspace(notes, folders, next, tasks)) return prev;
          return next;
        });
      } else {
        setFolders((prev) => {
          const target = prev.find((f) => f.id === editingId);
          if (!target) return prev;
          const existingNames = prev
            .filter((f) => f.id !== editingId && f.notebookId === target.notebookId && f.parentId === target.parentId)
            .map((f) => f.name || '');
          const uniqueName = buildUniqueName(editValue, existingNames, t.newFolder);
          const next = prev.map((f) => (f.id === editingId ? { ...f, name: uniqueName } : f));
          if (!canStoreWorkspace(notes, next, notebooks, tasks)) return prev;
          return next;
        });
      }
      setEditingId(null);
    },
    startEditing: (id: string, name: string) => { setEditingId(id); setEditValue(name); setTimeout(() => editInputRef.current?.focus(), 50); },
    createFolder: (nbId: string, pId: string | null) => {
      const id = 'f' + Date.now();
      const randomColor = FOLDER_COLORS[Math.floor(Math.random() * FOLDER_COLORS.length)];
      const existingNames = folders
        .filter((f) => f.notebookId === nbId && f.parentId === pId)
        .map((f) => f.name || '');
      const baseName = pId ? t.newFolder : (t.rootFolderName || t.newFolder);
      const uniqueName = buildUniqueName(baseName, existingNames, baseName);
      const nextFolders = [...folders, { id, notebookId: nbId, parentId: pId, name: uniqueName, color: randomColor }];
      if (!canStoreWorkspace(notes, nextFolders, notebooks, tasks)) return;
      setFolders(nextFolders);
      setExpandedFolders(prev => new Set([...prev, pId || '', id]));
    },
    deleteFolder: (folderId: string) => {
      setPendingDeleteFolderId(folderId);
    },
    createNote: (pId: string, type: 'text' | 'handwriting' | 'mindmap') => {
      const id = 'n' + Date.now();
      const baseTitle = type === 'text' ? t.newNote : type === 'handwriting' ? t.newHandwriting : t.newMindmap;
      const notePayload: Note = {
        id,
        parentId: pId,
        title: baseTitle,
        content: '<div></div>',
        tags: [],
        updatedAt: Date.now(),
        type,
        blocks: [],
        mindMapData: type === 'mindmap' ? { nodes: [{ id: `mm-${Date.now()}`, parentId: null, text: 'Central Topic', x: 420, y: 220, marked: false }], links: [] } : undefined,
      };
      const existingNames = notes.filter((n) => n.parentId === pId).map((n) => n.title || '');
      const uniqueTitle = buildUniqueName(baseTitle, existingNames, baseTitle);
      const nextNotes = [{ ...notePayload, title: uniqueTitle }, ...notes];
      if (!canStoreWorkspace(nextNotes, folders, notebooks, tasks)) return;
      setNotes(nextNotes);
      setActiveNoteId(id); setViewMode('notes');
      if (window.innerWidth < 768) setSidebarOpen(false); // Auto close on mobile
    },
    setActiveNoteId: (id: string) => {
        setActiveNoteId(id);
        if (window.innerWidth < 768) setSidebarOpen(false); // Auto close sidebar on mobile
    },
    setViewMode, editInputRef,
    onDragStart: handleDragStart,
    onDragEnd: handleDragEnd,
    onFolderDragStart: handleFolderDragStart,
    onFolderDragEnd: handleFolderDragEnd,
    onDragOverNote: handleDragOverNote,
    onDropOnNote: handleDropOnNote,
    onDropOnFolder: handleDropOnFolder,
    onFolderDragOver: handleFolderDragOver,
    onDropOnFolderItem: handleDropOnFolderItem,
    dropTarget,
    folderDropTarget,
    draggedFolderId,
    selectedNoteIds,
    onNoteRowClick: handleNoteRowClick,
    onContextMenu: handleContextMenu,
    editingNoteId,
    editingNoteValue,
    setEditingNoteValue,
    startNoteEditing,
    saveNoteRename,
    filterImportant,
    t
  };

  return (
    <div className="ath-app flex h-[100dvh] athelenena-galaxy text-slate-200 overflow-hidden font-sans">
      <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileUpload} accept="*" />
      <input type="file" ref={imageInputRef} className="hidden" onChange={handleImageUpload} accept="image/*" />
      <input type="file" ref={audioInputRef} className="hidden" onChange={handleAudioUpload} accept="audio/*" />
      <input type="file" ref={cameraInputRef} className="hidden" onChange={handleCameraCapture} accept="image/*" capture="environment" />
      <style>{`
        math-field.formula-mathfield {
          width: 100%;
          min-height: 112px;
          border: 1px solid rgba(71, 85, 105, 0.85);
          border-radius: 12px;
          padding: 10px 12px;
          background: rgba(2, 6, 23, 0.95);
          color: rgb(226 232 240);
          caret-color: rgb(165 180 252);
          font-size: 18px;
          --selection-background-color: rgba(148, 163, 184, 0.2);
          --contains-highlight-background-color: rgba(99, 102, 241, 0.16);
          --primary-color: rgb(129 140 248);
        }
        math-field.formula-mathfield:focus-within {
          border-color: rgba(99, 102, 241, 0.9);
          box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
        }
        .formula-math .ML__mathlive {
          color: rgb(226 232 240);
        }
        .formula-mathfield::part(virtual-keyboard-toggle),
        .formula-mathfield .ML__virtual-keyboard-toggle,
        .formula-mathfield .ML__keyboard-toggle {
          display: none !important;
        }
        .editor-embed-selected {
          outline: 2px solid rgba(56, 189, 248, 0.9);
          outline-offset: 2px;
          border-radius: 8px;
        }
        .note-editor h1 {
          font-size: 1.95rem;
          line-height: 1.2;
          font-weight: 800;
          margin: 0.7em 0 0.35em;
        }
        .note-editor h2 {
          font-size: 1.55rem;
          line-height: 1.25;
          font-weight: 750;
          margin: 0.6em 0 0.3em;
        }
        .note-editor h3 {
          font-size: 1.25rem;
          line-height: 1.3;
          font-weight: 700;
          margin: 0.5em 0 0.25em;
        }
        .note-editor ul,
        .note-editor ol {
          margin: 0.3em 0 0.3em 1.2em;
        }
      `}</style>
      
      {contextMenu && <ContextMenu {...contextMenu} onClose={() => setContextMenu(null)} onAction={handleContextAction} t={t} />}
      {linkMenu && (
        <LinkContextMenu
          {...linkMenu}
          notes={linkableNotes}
          folders={folders}
          notebooks={notebooks}
          onClose={() => setLinkMenu(null)}
          onLink={handleLinkNote}
          t={t}
        />
      )}
      {pendingDeleteNoteId && (
        <div className="fixed inset-0 z-[270] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-red-500/50 rounded-2xl shadow-2xl p-4">
            <div className="text-red-300 text-sm font-black mb-2">{t.deleteNote}</div>
            <div className="text-xs text-slate-200 leading-5">{t.confirmDelete}</div>
            <div className="mt-2 text-xs text-red-200/90 break-all">
              {pendingDeleteNote?.title || t.untitled}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPendingDeleteNoteId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white"
                type="button"
              >
                {t.cancel}
              </button>
              <button
                onClick={confirmDeleteNote}
                className="px-3 py-1.5 rounded-lg border border-red-600 bg-red-600/20 text-xs text-red-200 hover:bg-red-600/35"
                type="button"
              >
                {t.deleteNote}
              </button>
            </div>
          </div>
        </div>
      )}
      {pendingDeleteNoteIds && (
        <div className="fixed inset-0 z-[270] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-red-500/50 rounded-2xl shadow-2xl p-4">
            <div className="text-red-300 text-sm font-black mb-2">{t.deleteSelected}</div>
            <div className="text-xs text-slate-200 leading-5">{t.confirmDelete}</div>
            <div className="mt-2 text-xs text-red-200/90">
              {pendingDeleteNoteIds.length} {t.notes}
            </div>
            {pendingDeleteNotes.length > 0 && (
              <div className="mt-2 max-h-24 overflow-y-auto text-[11px] text-slate-300 space-y-1">
                {pendingDeleteNotes.slice(0, 5).map((n) => (
                  <div key={n.id} className="truncate">{n.title || t.untitled}</div>
                ))}
                {pendingDeleteNotes.length > 5 && (
                  <div className="text-slate-500">...</div>
                )}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPendingDeleteNoteIds(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white"
                type="button"
              >
                {t.cancel}
              </button>
              <button
                onClick={confirmDeleteSelectedNotes}
                className="px-3 py-1.5 rounded-lg border border-red-600 bg-red-600/20 text-xs text-red-200 hover:bg-red-600/35"
                type="button"
              >
                {t.deleteSelected}
              </button>
            </div>
          </div>
        </div>
      )}
      {pendingDeleteFolderId && (
        <div className="fixed inset-0 z-[270] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/50 rounded-2xl shadow-2xl p-4">
            <div className="text-amber-300 text-sm font-black mb-2">{t.newFolder}</div>
            <div className="text-xs text-slate-200 leading-5">
              {pendingDeleteFolderInfo?.noteCount ? t.confirmDeleteFolderWithNotes : t.confirmDeleteFolder}
            </div>
            <div className="mt-2 text-xs text-amber-200/90 break-all">
              {pendingDeleteFolder?.name || t.newFolder}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPendingDeleteFolderId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white"
                type="button"
              >
                {t.cancel}
              </button>
              <button
                onClick={confirmDeleteFolder}
                className="px-3 py-1.5 rounded-lg border border-amber-600 bg-amber-600/20 text-xs text-amber-200 hover:bg-amber-600/35"
                type="button"
              >
                {t.deleteNote}
              </button>
            </div>
          </div>
        </div>
      )}
      {symbolModalOpen && (
        <div className="fixed inset-0 z-[260] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-black text-white">{t.symbolInsertTitle}</h3>
              <button onClick={() => setSymbolModalOpen(false)} className="text-xs text-slate-400 hover:text-white" type="button">{t.close}</button>
            </div>
            <div className="space-y-3 max-h-[52vh] overflow-y-auto custom-scrollbar pr-1">
              {SYMBOL_GROUPS.map((group) => (
                <div key={group.key}>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">{t[group.key as keyof typeof t]}</div>
                  <div className="grid grid-cols-8 gap-1.5">
                    {group.items.map((item) => (
                      <button
                        key={`${group.key}-${item}`}
                        onClick={() => {
                          insertInlineHtml(`<span class="mx-0.5">${escapeHtml(item)}</span>`);
                          setSymbolModalOpen(false);
                        }}
                        className="h-9 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 text-sm hover:border-cyan-400 hover:text-cyan-300"
                        type="button"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {formulaModalOpen && (
        <div className="fixed inset-0 z-[260] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-black text-white">{t.formulaInsertTitle}</h3>
              <button onClick={() => setFormulaModalOpen(false)} className="text-xs text-slate-400 hover:text-white" type="button">{t.close}</button>
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <button onClick={() => setFormulaInkOpen(true)} className="px-2 py-1 rounded-md border border-indigo-600/50 bg-indigo-600/10 text-[11px] text-indigo-300 hover:text-white hover:bg-indigo-600/30" type="button">
                <Wand2 size={12} className="inline mr-1" /> {t.formulaHandwritingOcr}
              </button>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2">
              {React.createElement('math-field', {
                ref: formulaMathfieldRef,
                onInput: (e: React.FormEvent<HTMLElement>) => {
                  const target = e.currentTarget as HTMLElement & { getValue?: (format?: string) => string; value?: string };
                  const value = typeof target.getValue === 'function' ? target.getValue('latex') : (target.value || '');
                  setFormulaDraft(value || '');
                },
                className: 'formula-mathfield',
                'virtual-keyboard-mode': 'off',
              })}
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => {
                  formulaEditingTargetRef.current = null;
                  setFormulaModalOpen(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white"
                type="button"
              >
                {t.cancel}
              </button>
              <button
                onClick={async () => {
                  const latex = (formulaDraft || '').trim() || 'E = mc^2';
                  try {
                    const target = formulaEditingTargetRef.current;
                    if (target && editorRef.current?.contains(target)) {
                      target.outerHTML = buildFormulaHtml(latex);
                      formulaEditingTargetRef.current = null;
                      handleInput();
                    } else {
                      insertInlineHtml(buildFormulaHtml(latex));
                    }
                    setFormulaModalOpen(false);
                    setFormulaInkOpen(false);
                  } catch (error) {
                    const message = error instanceof Error ? error.message : 'Formula insert failed';
                    setFormulaError(message);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-violet-600/80 hover:bg-violet-500 text-xs text-white"
                type="button"
              >
                {t.formulaInsertAction}
              </button>
            </div>
            {formulaError && <div className="mt-2 text-[10px] text-red-300">{formulaError}</div>}
            <div className="mt-3 rounded-xl border border-slate-700 bg-slate-950/60 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">{t.formulaPrintPreview}</div>
              <div
                className="text-sm text-slate-100"
                dangerouslySetInnerHTML={{ __html: `<span class="formula-math">${renderFormulaMarkup(formulaDraft || 'E = mc^2')}</span>` }}
              />
            </div>
            {formulaInkOpen && (
              <div className="mt-3 rounded-xl border border-slate-700 overflow-hidden bg-slate-950/70">
                <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-300">{t.formulaHandwriteHint}</span>
                  <button onClick={() => setFormulaInkOpen(false)} className="text-xs text-slate-400 hover:text-white" type="button">{t.hide}</button>
                </div>
                <div className="h-52">
                  <HandwritingCanvas
                    ref={formulaInkRef}
                    initialData={formulaInkData}
                    uiLang={lang}
                    onSave={setFormulaInkData}
                    onOCR={async (text) => {
                      setFormulaConverting(true);
                      setFormulaError(null);
                      try {
                        const latex = await normalizeToLatex(text);
                        if (latex) setFormulaDraft(latex);
                        else setFormulaError(t.noFormulaDetected);
                      } finally {
                        setFormulaConverting(false);
                      }
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {syncMessage&&<div role="status" className="ath-file-notice">{syncMessage}</div>}
      <Sidebar open={sidebarOpen} mobile={isMobile} toggle={setSidebarOpen} newChat={()=>askAbout([])}
        zh={lang.startsWith('zh')} running={isProcessing||isRecordingMemoProcessing||formulaConverting}>
          <div className="flex-1 overflow-y-auto px-3 py-3 custom-scrollbar ath-sidebar-scroll">
            <WorkspaceDrawer zh={lang.startsWith('zh')} active={viewMode==='settings'?aiWorkspaceModule:null} onSelect={mode=>openWorkspace(mode)}/>
            <SlidingDrawer title="My Desktop" storeKey={chatActive?"ath-chat-desktop-drawer":"athelenena-desktop-drawer"} kind="desktop" defaultOpen={!chatActive} key={chatActive?"chat":"desk"} zh={lang.startsWith('zh')}>
          <div className="ath-drawer-nav">
            <button
              onClick={() => {
                const target = notes.find((n) => n.type === 'text');
                if (target) {
                  setActiveNoteId(target.id);
                  setViewMode('notes');
                  if (window.innerWidth < 768) setSidebarOpen(false);
                  return;
                }
                setViewMode('notes');
                sharedTreeProps.createNote(folders[0]?.id || 'f1', 'text');
              }}
              onDoubleClick={() => { sharedTreeProps.createNote(folders[0]?.id || 'f1', 'text'); if(window.innerWidth < 768) setSidebarOpen(false); }}
              title="Double click to create text note"
              className="ath-drawer-item" data-active={isTextNoteActive}
            >
              <FileText size={16} />
              <span >{t.notes}</span>
            </button>
            <button
              onClick={() => {
                const target = notes.find((n) => n.type === 'mindmap');
                if (target) {
                  setActiveNoteId(target.id);
                  setViewMode('notes');
                  if (window.innerWidth < 768) setSidebarOpen(false);
                  return;
                }
                setViewMode('notes');
                sharedTreeProps.createNote(folders[0]?.id || 'f1', 'mindmap');
              }}
              className="ath-drawer-item" data-active={isMindMapActive}
            >
              <Share2 size={16} />
              <span >{t.mindmap}</span>
            </button>
            <button
              onClick={() => {
                const target = notes.find((n) => n.type === 'handwriting');
                if (target) {
                  setActiveNoteId(target.id);
                  setViewMode('notes');
                  if (window.innerWidth < 768) setSidebarOpen(false);
                  return;
                }
                setViewMode('notes');
                sharedTreeProps.createNote(folders[0]?.id || 'f1', 'handwriting');
              }}
              className="ath-drawer-item" data-active={isHandwritingActive}
            >
              <PenTool size={16} />
              <span >{t.handwriting}</span>
            </button>
            <button onClick={() => { setViewMode('timeline'); if(window.innerWidth < 768) setSidebarOpen(false); }} className="ath-drawer-item" data-active={viewMode === 'timeline'}><Calendar size={16} /><span >{t.timeline}</span></button>
            <button type="button" className="ath-drawer-item" data-active={viewMode==='graph'} onClick={()=>{setViewMode('graph');if(window.innerWidth<768)setSidebarOpen(false);}}><Share2 size={16}/><span>{t.graph}</span></button>
          </div>
              {viewMode==='notes'&&<div className="ath-desktop-tree">
            {selectedNoteIds.size > 0 && (
              <div className="mx-2 mb-3 rounded-lg border border-slate-800 bg-slate-900/40 px-2 py-2 flex items-center flex-wrap gap-1 justify-between">
                <button className="shelf-from-notes" type="button" onClick={()=>askAbout(Array.from(selectedNoteIds,id=>'note:'+id))}><FilePlus size={13}/>{lang.startsWith('zh')?'用所选笔记新建对话':'Chat with selected notes'}</button>
                <div className="text-[11px] text-slate-300 font-bold">{selectedNoteIds.size} {t.notes}</div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPendingDeleteNoteIds(Array.from(selectedNoteIds))}
                    className="px-2 py-1 rounded-md border border-red-500/40 text-[10px] text-red-300 hover:bg-red-500/10"
                    type="button"
                  >
                    {t.deleteSelected}
                  </button>
                  <button
                    onClick={clearSelectedNotes}
                    className="px-2 py-1 rounded-md border border-slate-700 text-[10px] text-slate-300 hover:bg-slate-800"
                    type="button"
                  >
                    {t.clearSelection}
                  </button>
                </div>
              </div>
            )}
            {notebooks.map(nb => {
              const rootFolders = rootFoldersByNotebook.get(nb.id) || [];
              return (
                <div key={nb.id} className="ath-notebook mb-6">
                  <div className="ath-notebook-title flex items-center justify-between px-3 mb-2 group">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-100 tracking-tight text-[13px] font-bold">{notebooks.length===1&&nb.name.toLowerCase()==='my desktop'?(lang.startsWith('zh')?'笔记分类':'Notebook folders'):nb.name}</span>
                    </div>
                    <button onClick={() => sharedTreeProps.createFolder(nb.id, null)} className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-500 hover:text-indigo-400"><FolderPlus size={12} /></button>
                  </div>

                  <div className="space-y-0.5">{rootFolders.map(folder => <TreeItem key={folder.id} folderId={folder.id} depth={0} notebookId={nb.id} {...sharedTreeProps} />)}</div>
                </div>
              );
            })}
              </div>}
            </SlidingDrawer>
            <div ref={setChatShelf} hidden={!chatActive} className="ath-chat-shelf-host"/>
          </div>
          <div className="ath-account border-t border-slate-900 p-3 bg-slate-950/90">
            <ModelQuotaStrip live={liveModels} onOpen={()=>openWorkspace('models')}/>
            {onSignOut && (
              <div className="mb-2 rounded-xl border border-slate-800/80 bg-slate-900/40 px-2 py-2">
                <div className="px-1 text-[10px] text-slate-500 flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-300 truncate">{userDisplayName || 'Unknown user'}</span>
                  <button
                    onClick={() => void onSignOut()}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:text-white hover:border-slate-500 transition-colors shrink-0"
                    type="button"
                  >
                    {t.signOut}
                  </button>
                </div>
              </div>
            )}
            <div className="px-1 space-y-2">
              <div className="text-[11px] text-slate-400 flex items-center justify-between"><span>{lang.startsWith('zh')?'存储空间':'Storage'}</span><span className="font-bold">{notebookUsage} / {storageStatus?.plan==='paid' ? (storageCapacity>=1e9?(storageCapacity/1e9).toFixed(1)+' GB':(storageCapacity/1e6).toFixed(0)+' MB') : '30 MB'}</span></div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className="h-full rounded-full bg-indigo-400 transition-all" style={{width:Math.min(100,totalStorageBytes/Math.max(1,storageCapacity)*100)+'%'}}/></div>
              <button type="button" onClick={handleStorageUpgrade} className="w-full rounded-lg border border-slate-700 py-2 px-2 text-xs text-indigo-200 hover:border-indigo-400 flex items-center justify-between"><span>{lang.startsWith('zh')?'空间超过30M':'Beyond 30 MB'}</span><span>{storageStatus?.plan==='paid'?(lang.startsWith('zh')?'管理订阅':'Manage'):(lang.startsWith('zh')?'付费升级':'Upgrade')}</span></button>
            </div>
          </div>
      </Sidebar>

      <main data-chat={chatActive} className="ath-main flex-1 flex flex-col overflow-hidden relative w-full">
        <header className="ath-topbar no-print h-14 border-b border-slate-900 flex items-center justify-between px-4 md:px-6 bg-slate-950/90 backdrop-blur-xl z-[45]">
          {isMobile&&<button aria-label="展开侧栏" className="ath-open-panel" aria-expanded={sidebarOpen} onClick={()=>setSidebarOpen(true)}><Menu size={20}/></button>}
          <div className="flex-1 min-w-0 ath-breadcrumb"><span>{chatActive&&threadName?threadName:viewMode==='settings'?(workspaceItems(lang.startsWith('zh')).find(x=>x.mode===(aiWorkspaceModule==='archives'?'knowledge':aiWorkspaceModule))?.label||t.aiWorkspace):viewMode==='timeline'?t.timeline:viewMode==='graph'?t.graph:(activeNote?.title||t.notes)}</span></div>

          <div className="flex items-center gap-2 pl-2 flex-shrink-0 bg-slate-950 shadow-[-10px_0_20px_#020617]">
            {chatActive&&<button className="ath-model-link" title="模型与额度" onClick={()=>openWorkspace('models')}><Settings2 size={15}/>{liveModels.dialog.models.length?'管理模型':'连接模型'}</button>}
            {!chatActive&&<button className="chat-shortcut" type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{
              if(viewMode==='notes'&&activeNote){
                const sel=window.getSelection();
                const text=sel&&editorRef.current?.contains(sel.anchorNode)&&editorRef.current?.contains(sel.focusNode)?sel.toString().trim():'';
                askAbout(text?[]:['note:'+activeNote.id],'',text);
              }else if(viewMode==='timeline'&&tasks.length)askAbout(tasks.map(t=>'task:'+t.id));
              else openWorkspace('chat');
            }}>{lang.startsWith('zh')?'问 AI':'Ask AI'}</button>}
            <div ref={searchRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  if (!searchOpen) setSearchResults(searchNotes(searchKeyword));
                }}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-800 hover:text-white transition-all flex items-center gap-1"
                title={lang.startsWith('zh')?'搜索':'Search'}
              >
                <Search size={18} />
              </button>
              {searchOpen && (
                <div className="absolute top-full right-0 mt-2 w-[320px] max-w-[86vw] bg-slate-900 border border-slate-700 rounded-xl shadow-xl z-[210]">
                  <div className="p-2 border-b border-slate-800">
                    <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-950">
                      <Search size={14} className="text-slate-500" />
                      <input
                        type="text"
                        value={searchKeyword}
                        onChange={(e) => setSearchKeyword(e.target.value)}
                        placeholder={t.searchTypeKeyword}
                        className="bg-transparent w-full text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                        autoFocus
                      />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-2 px-1">
                      {t.searchMatches}: <span className="text-red-400 font-bold">{searchResults.length}</span>
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto custom-scrollbar p-2 space-y-1">
                    {!searchKeyword.trim() ? (
                      <div className="text-xs text-slate-500 px-2 py-3">{t.searchTypeKeyword}</div>
                    ) : searchResults.length === 0 ? (
                      <div className="text-xs text-slate-500 px-2 py-3">{t.searchNoMatches}</div>
                    ) : (
                      searchResults.map((item) => (
                        <div
                          key={item.id}
                          onDoubleClick={() => {
                            setActiveNoteId(item.noteId);
                            setViewMode('notes');
                            setSearchOpen(false);
                            if (item.field === 'content') {
                              setTimeout(() => editorRef.current?.focus(), 80);
                            }
                          }}
                          className="p-2 rounded-lg border border-slate-800 bg-slate-950/70 hover:bg-slate-800/70 transition-colors cursor-default"
                        >
                          <div className="text-[11px] text-slate-400 mb-1">
                            {t.searchNoteLabel}: <span className="text-slate-200 font-bold">{highlightKeyword(item.noteTitle, searchKeyword)}</span>
                            <span className="mx-1.5 text-slate-600">|</span>
                            <span className="text-rose-300">{item.field === 'title' ? t.searchTitleHit : t.searchContentHit}</span>
                          </div>
                          <div className="text-xs text-slate-200 leading-relaxed">{highlightKeyword(item.snippet, searchKeyword)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            {/* Language Switcher */}
            <div className="relative">
                <button onClick={() => setLangOpen(!langOpen)} className="p-2 rounded-xl text-slate-500 hover:bg-slate-800 transition-all flex items-center gap-1">
                    <Globe size={18}/>
                    <span className="text-[10px] font-bold uppercase">{lang}</span>
                </button>
                {langOpen && (
                    <div className="absolute top-full right-0 mt-2 w-32 bg-slate-900 border border-slate-700 rounded-lg shadow-xl z-[200] flex flex-col py-1">
                        <button onClick={() => { setLang('zh-CN'); setLangOpen(false); }} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800">简体中文</button>
                        <button onClick={() => { setLang('zh-TW'); setLangOpen(false); }} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800">繁體中文</button>
                        <button onClick={() => { setLang('en'); setLangOpen(false); }} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800">English</button>
                        <button onClick={() => { setLang('fr'); setLangOpen(false); }} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800">Français</button>
                        <button onClick={() => { setLang('ja'); setLangOpen(false); }} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800">Japanese</button>
                    </div>
                )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-hidden p-2 md:p-6 relative">
          <WorkspaceChat key={ownerId} active={chatActive} shelf={chatShelf} onTitle={setThreadName} onReturn={finishSidebarAction} request={chatRequest} live={liveModels} notes={notes} tasks={tasks}
            folders={folders} notebooks={notebooks} current={activeNoteId} onModels={()=>openWorkspace('models')}
            onCapture={storeCapture} onOpenNote={id=>{setActiveNoteId(id);setViewMode('notes');}} onOpenAsset={openAsset}/>
          {viewMode === 'notes' && activeNote ? (
            <div className="h-full flex flex-col gap-4 relative">
              <div className={`flex-1 flex flex-col bg-slate-950 rounded-[20px] md:rounded-[32px] border border-slate-900 overflow-hidden shadow-2xl relative`}>
                <div className="p-4 border-b border-slate-900 bg-slate-900/10 flex items-center justify-between">
                  <FileKind path={folderTrail(folders,activeNote.parentId).map(f=>f.name).join('/')+'/'+activeNote.title} kind={activeNote.type==='handwriting'?'手写':activeNote.type==='mindmap'?'导图':''} size={20}/>
                  <input type="text" value={activeNote.title} onChange={(e) => updateNote(activeNote.id, { title: e.target.value })} className="bg-transparent text-lg md:text-xl font-black focus:outline-none w-full text-white placeholder:text-slate-800" placeholder={t.untitled} />
                </div>

                {activeNote.type === 'text' && (
                  <div className="px-4 py-3 border-b border-slate-900 bg-slate-900/20 flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ScrollDropdown icon={<TypeIcon size={14}/>} type="font" options={FONT_FAMILIES(t)} onChange={(val: string) => applyLocalStyle('font', val)} label={t.font} />
                      <ScrollDropdown icon={<Maximize2 size={14}/>} type="size" options={FONT_SIZES} onChange={(val: string) => applyLocalStyle('size', val)} label={t.size} />
                      <button onClick={() => applyInlineFormat('italic')} className="h-9 w-9 rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors grid place-items-center" title={t.textFormatItalic} type="button">
                        <Italic size={14} />
                      </button>
                      <button onClick={() => applyInlineFormat('bold')} className="h-9 w-9 rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors grid place-items-center" title={t.textFormatBold} type="button">
                        <Bold size={14} />
                      </button>
                      <button onClick={() => applyInlineFormat('underline')} className="h-9 w-9 rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors grid place-items-center" title={t.textFormatUnderline} type="button">
                        <Underline size={14} />
                      </button>
                      <ScrollDropdown icon={<Palette size={14}/>} type="color" options={TEXT_COLORS(t)} onChange={(val: string) => applyLocalStyle('color', val)} label={t.color} />
                      <ScrollDropdown icon={<Heading1 size={14}/>} type="hierarchy" options={HIERARCHY_OPTIONS(t)} onChange={(val: string) => applyHierarchy(val as any)} label={t.hierarchy} />
                      <button onClick={insertExcelBlock} className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-[11px] text-emerald-400 hover:bg-slate-800 transition-all shadow-sm">
                        <TableIcon size={14} /> <span>{t.excelInsert}</span>
                      </button>
                      <button onClick={insertKeyPoint} className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-[11px] text-blue-400 hover:bg-slate-800 transition-all shadow-sm">
                        <ListTodo size={14} /> <span>{t.keyPoints}</span>
                      </button>
                      <button onClick={insertSymbol} className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-[11px] text-cyan-400 hover:bg-slate-800 transition-all shadow-sm">
                        <Circle size={14} /> <span>{t.symbolInsert}</span>
                      </button>
                      <button onClick={insertFormula} className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-[11px] text-violet-400 hover:bg-slate-800 transition-all shadow-sm">
                        <Sigma size={14} /> <span>{t.formulaInsert}</span>
                      </button>
                    </div>
                  </div>
                )}

                {activeNote.type === 'mindmap' && (
                  <div className="px-4 py-3 border-b border-slate-900 bg-slate-900/20 flex items-center gap-2">
                    <button
                      onClick={() => mindMapRef.current?.addSiblingNode()}
                      disabled={!mindMapSelectedId}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      type="button"
                    >
                      {t.mindMapAddSibling}
                    </button>
                    <button
                      onClick={() => mindMapRef.current?.addChildNode()}
                      disabled={!mindMapSelectedId}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-sky-600/20 text-sky-300 border border-sky-500/30 hover:bg-sky-600/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      type="button"
                    >
                      {t.mindMapAddChild}
                    </button>
                    <button
                      onClick={() => mindMapRef.current?.deleteNode()}
                      disabled={!mindMapSelectedId}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      type="button"
                    >
                      {t.mindMapDeleteNode}
                    </button>
                    <button
                      onClick={() => mindMapRef.current?.toggleMarkNode()}
                      disabled={!mindMapSelectedId}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      type="button"
                    >
                      {t.mindMapMarkNode}
                    </button>
                    <button
                      onClick={() => mindMapRef.current?.startNodeLink()}
                      disabled={!mindMapSelectedId}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        mindMapLinkMode
                          ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
                          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/25'
                      }`}
                      type="button"
                    >
                      {t.mindMapLinkNode}
                    </button>
                  </div>
                )}
                
                <div className="flex-1 relative overflow-hidden flex flex-col md:flex-row gap-4 p-2 md:p-4">
                  {activeNote.type === 'mindmap' ? (
                    <div className="flex-1 bg-slate-900/20 rounded-2xl overflow-hidden border border-slate-800/50 relative">
                      <MindMapCanvas
                        ref={mindMapRef}
                        noteId={activeNote.id}
                        initialData={activeNote.mindMapData}
                        notes={notes}
                        folders={folders}
                        onChange={(data) => updateNote(activeNote.id, { mindMapData: data })}
                        onSelectionChange={setMindMapSelectedId}
                        onLinkModeChange={setMindMapLinkMode}
                        enableTrackpadPinchZoom
                      />
                    </div>
                  ) : activeNote.type === 'handwriting' ? (
                    <div className="flex-1 bg-slate-900/20 rounded-2xl overflow-hidden border border-slate-800/50 relative">
                      <HandwritingCanvas
                        initialData={activeNote.inkData}
                        uiLang={lang}
                        onSave={(data) => updateNote(activeNote.id, { inkData: data })}
                        onOCR={(text) => {
                          const value = (text || '').trim();
                          if (!value) return;
                          const html = `<div>${escapeHtml(value).replace(/\n/g, '<br>')}</div>`;
                          updateNote(activeNote.id, { content: html });
                        }}
                      />
                    </div>
                  ) : (
                    <>
                      <div className={`relative flex flex-col bg-slate-900/10 rounded-2xl overflow-hidden border border-slate-800/50 ${isSplitView ? 'flex-1' : 'flex-1'}`}>
                        <div className="absolute top-0 left-0 right-0 h-8 bg-slate-900/80 backdrop-blur border-b border-slate-800 flex items-center justify-between px-3 z-20">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.originalFile}</span>
                            <div className="relative">
                                <button onClick={() => setSourceDownloadOpen(!sourceDownloadOpen)} className="flex items-center gap-1 text-[10px] text-blue-400 font-bold hover:text-blue-300">
                                    <Download size={12} /> {t.download}
                                </button>
                                {sourceDownloadOpen && (
                                    <div className="absolute top-full right-0 mt-1 w-32 bg-slate-900 border border-slate-700 rounded-lg shadow-xl z-50 flex flex-col py-1">
                                        <button onClick={() => handleSourceDownload('pdf')} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800 flex items-center gap-2"><Printer size={12}/> {t.exportPdf}</button>
                                        <button onClick={() => handleSourceDownload('word')} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800 flex items-center gap-2"><FileText size={12}/> {t.exportWord}</button>
                                        <button onClick={() => handleSourceDownload('txt')} className="px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800 flex items-center gap-2"><FileDown size={12}/> {t.exportText}</button>
                                    </div>
                                )}
                            </div>
                        </div>
                        
                        <div className="relative flex-1 flex flex-col overflow-hidden pt-8">
                              <div
                                ref={editorRef}
                                contentEditable
                                onInput={handleEditorInput}
                                onKeyDown={handleEditorKeyDown}
                                onMouseDown={handleEditorMouseDown}
                                onDragStart={handleEditorDragStart}
                                onClick={handleEditorClick}
                                onDoubleClick={handleEditorDoubleClick}
                                onContextMenu={handleEditorContextMenu}
                                className={`note-editor flex-1 p-4 md:p-8 bg-transparent outline-none leading-relaxed custom-scrollbar text-slate-100 font-sans text-sm ${isPenMode ? 'overflow-hidden' : 'overflow-y-auto'}`}
                                style={{ minHeight: '100px' }}
                            />
                            
                            <div
                              className={`border-t border-slate-800 bg-slate-900/50 flex items-center relative z-[110] px-3 ${
                                isMobile
                                  ? 'min-h-[92px] py-2 flex-wrap justify-start gap-x-3 gap-y-2'
                                  : 'h-11 justify-center gap-3 overflow-x-auto no-scrollbar whitespace-nowrap'
                              }`}
                            >
                                <button onClick={() => fileInputRef.current?.click()} className="flex-shrink-0 flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors">
                                    <Paperclip size={14} /> <span>{t.importFile}</span>
                                </button>
                                {!isMobile && <div className="w-px h-4 bg-slate-700"></div>}
                                <button onClick={() => imageInputRef.current?.click()} className="flex-shrink-0 flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors">
                                    <ImageIcon size={14} /> <span>{t.importImage}</span>
                                </button>
                                {!isMobile && <div className="w-px h-4 bg-slate-700"></div>}
                                <button onClick={() => audioInputRef.current?.click()} className="flex-shrink-0 flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors">
                                    <Upload size={14} /> <span>{t.importAudio}</span>
                                </button>
                                <button
                                  onClick={() => { void toggleRecordingMemo(); }}
                                  disabled={!isTextNoteActive || isRecordingMemoProcessing}
                                  className={`flex-shrink-0 flex items-center gap-2 text-xs transition-colors ${
                                    isRecordingMemo
                                      ? 'text-red-300'
                                      : isRecordingMemoProcessing
                                        ? 'text-amber-300'
                                        : 'text-slate-400 hover:text-white'
                                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                  <Mic size={14} />
                                  <span>
                                    {isRecordingMemo ? t.recordingStop : isRecordingMemoProcessing ? t.recordingTranscribing : t.recordMemo}
                                  </span>
                                </button>
                                {!isMobile && <div className="w-px h-4 bg-slate-700"></div>}
                                <button onClick={() => { void openCameraModal(); }} className="flex-shrink-0 flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors">
                                    <Camera size={14} /> <span>{t.takePhoto}</span>
                                </button>
                                {!isMobile && <div className="w-px h-4 bg-slate-700"></div>}
                                <button onClick={togglePenMode} className={`flex-shrink-0 flex items-center gap-2 text-xs transition-colors ${isPenMode ? 'text-indigo-400 font-bold' : 'text-slate-400 hover:text-white'}`}>
                                    <PenTool size={14} /> {t.handwritingMode}: {isPenMode ? t.on : t.off}
                                </button>
                                {!isMobile && <div className="w-px h-4 bg-slate-700"></div>}
                                <button
                                  onClick={() => {
                                    insertMindMapBlock();
                                  }}
                                  className="flex-shrink-0 flex items-center gap-2 text-xs text-purple-400 hover:text-purple-300 transition-colors font-bold"
                                >
                                  <Share2 size={14} /> {t.mindmap}
                                </button>
                                {!isMobile && <div className="w-px h-4 bg-slate-700"></div>}
                                <button
                                  onClick={handleMDClick}
                                  className={`flex-shrink-0 flex items-center gap-2 text-xs font-bold transition-colors ${isSplitView && previewType === 'markdown' ? 'text-indigo-300' : 'text-indigo-400 hover:text-indigo-300'}`}
                                  title="Convert to Markdown"
                                >
                                  <FileCode size={14} /> {t.md}
                                </button>
                                <button
                                  onClick={handleLatexClick}
                                  className={`flex-shrink-0 flex items-center gap-2 text-xs font-bold transition-colors ${isSplitView && previewType === 'latex' ? 'text-violet-300' : 'text-violet-400 hover:text-violet-300'}`}
                                  title="Convert to LaTeX"
                                >
                                  <Sigma size={14} /> {t.latex}
                                </button>
                            </div>
                        </div>

                        {/* Persistent Handwriting Overlay */}
                        <div className={`absolute inset-0 z-[100] rounded-3xl overflow-hidden ${isPenMode ? 'pointer-events-auto bg-transparent' : 'pointer-events-none'}`}>
                          <HandwritingCanvas 
                            ref={handwritingRef}
                            initialData={activeNote.inkData} 
                            uiLang={lang}
                            onSave={(data) => updateNote(activeNote.id, { inkData: data })} 
                            onOCR={(text) => {
                              const value = (text || '').trim();
                              if (!value) return;
                              insertInlineHtml(`<div>${escapeHtml(value).replace(/\n/g, '<br>')}</div><div><br></div>`);
                            }}
                            onClose={() => setIsPenMode(false)}
                            hideToolbar={!isPenMode} 
                          />
                        </div>
                      </div>

                      {isSplitView && (
                        <div className="flex-1 flex flex-col bg-slate-900/40 rounded-2xl border border-slate-800/60 overflow-hidden no-print relative animate-in fade-in slide-in-from-right-4">
                          <div className="absolute top-0 left-0 right-0 h-8 bg-slate-900/80 backdrop-blur border-b border-slate-800 flex items-center justify-between px-3 z-20">
                             <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">{t.formatFile} ({previewType === 'markdown' ? 'Markdown' : 'LaTeX'})</span>
                             <div className="flex items-center gap-2">
                                <button onClick={() => setIsSplitView(false)} className="md:hidden text-slate-500"><X size={14}/></button>
                                {previewType === 'markdown' && <button type="button" onClick={() => void handleRefineMarkdown()} className="text-[10px] text-indigo-300 font-bold hover:text-white">{lang.startsWith('zh') ? 'AI 润色' : 'AI refine'}</button>}
                                 <button onClick={handlePreviewDownload} className="flex items-center gap-1 text-[10px] text-green-400 font-bold hover:text-green-300">
                                    <Download size={12} /> {t.download} {previewType === 'markdown' ? '.md' : '.tex'}
                                </button>
                             </div>
                          </div>
                          <div className="flex-1 overflow-y-auto p-4 md:p-10 pt-12 custom-scrollbar shadow-inner">
                            <div className="prose prose-invert prose-indigo max-w-none leading-relaxed text-sm md:text-base">
                              {renderContentPreview(previewContent)}
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
                {cameraModalOpen && (
                  <div className="absolute inset-0 z-[220] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-950/95 overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                        <div className="text-sm font-bold text-slate-200">{t.openCamera}</div>
                        <button onClick={closeCameraModal} className="text-slate-400 hover:text-white" type="button">
                          <X size={16} />
                        </button>
                      </div>
                      <div className="p-3">
                        <div className="relative w-full overflow-hidden rounded-xl border border-slate-800 bg-black">
                          <video
                            ref={cameraVideoRef}
                            autoPlay
                            muted
                            playsInline
                            className="w-full h-auto"
                            style={{ transform: `scale(${cameraZoom})`, transformOrigin: 'center center' }}
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-end gap-2 text-xs">
                          <span className="text-slate-400">{t.zoom}</span>
                          <button
                            onClick={() => setCameraZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))}
                            className="w-7 h-7 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800"
                            type="button"
                          >
                            -
                          </button>
                          <span className="w-12 text-center text-slate-300">{Math.round(cameraZoom * 100)}%</span>
                          <button
                            onClick={() => setCameraZoom((z) => Math.min(4, Number((z + 0.2).toFixed(2))))}
                            className="w-7 h-7 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800"
                            type="button"
                          >
                            +
                          </button>
                        </div>
                        <div className="mt-3 flex items-center justify-end gap-2">
                          <button onClick={closeCameraModal} className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800" type="button">
                            {t.cancel}
                          </button>
                          <button onClick={captureFromCamera} className="px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-xs text-cyan-200 hover:bg-cyan-500/25" type="button">
                            {t.takePhoto}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : viewMode === 'graph' ? (
            <Suspense fallback={<div className="h-full flex items-center justify-center text-slate-500">Loading graph...</div>}>
              <GraphView notes={notes} onNoteSelect={(id) => { setActiveNoteId(id); setViewMode('notes'); }} />
            </Suspense>
          ) : viewMode === 'timeline' ? (
            <Suspense fallback={<div className="h-full flex items-center justify-center text-slate-500">Loading timeline...</div>}>
              <ProjectTimeline tasks={tasks} onAddTask={handleAddTask} onUpdateTask={handleUpdateTask} onDeleteTask={handleDeleteTask} onImportTasks={handleImportTasks} notes={notes} lang={lang} t={t} />
            </Suspense>
          ) : viewMode === 'settings' ? (
              <Suspense fallback={<div className="h-full flex items-center justify-center text-slate-500">{t.loading}</div>}>
                {aiWorkspaceModule==='chat'?null:aiWorkspaceModule==='projects'?<ProjectBrowser key={workspaceLinkRevision} notes={notes} folders={folders} notebooks={notebooks} onCreate={createRepo} onImport={importProject} onAdd={storeCapture} onAsk={askAbout} onOpen={id=>{setActiveNoteId(id);setViewMode('notes');}} onAsset={openAsset} onFolder={createKnowledgeCategory}/>:aiWorkspaceModule==='models'?<ModelHub live={liveModels} data={hubData} onChange={updateHub}/>:<AgentVault key={aiWorkspaceModule + ':' + workspaceLinkRevision} initialMode={aiWorkspaceModule} initialAssetId={assetFocus} onWorkspaceMode={openWorkspace} onOpenAsset={openAsset} knowledgeTitle={t.aiWorkspacePersonalKb} notes={notes} folders={folders} notebooks={notebooks} onCreateNotebook={createKnowledgeNotebook} onCreateCategory={createKnowledgeCategory} onUpdateNoteMeta={updateKnowledgeMeta} onOpenNote={(id) => { setActiveNoteId(id); setViewMode('notes'); }} onCapture={storeCapture} onAsk={askAbout} />}
              </Suspense>
          ) : <div className="h-full flex items-center justify-center text-slate-800"><Book size={120} className="opacity-10 animate-pulse" /></div>}
        </div>
      </main>
      
      {/* Portals for Excel Blocks */}
      {blockPortals}

      {storageUpgradeOpen && <StorageUpgrade lang={lang} status={storageStatus} loading={storageStatusLoading} statusError={storageStatusError} localUsedBytes={totalStorageBytes} onRefresh={refreshStorageStatus} onClose={()=>setStorageUpgradeOpen(false)}/>}
      {isProcessing && <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-2xl z-[200] flex items-center justify-center"><div className="bg-slate-900 p-12 rounded-[40px] border border-slate-800 flex flex-col items-center gap-6"><BrandMark size={84} running/><p className="text-white font-black tracking-widest text-[10px] uppercase animate-pulse">{t.loading}</p></div></div>}
    </div>
  );
};

export default App;



