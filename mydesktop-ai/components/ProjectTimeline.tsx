
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon, Clock, ArrowLeft, Trash2, Check, X, CheckCircle2, Circle, ListTodo, Save } from 'lucide-react';
import { Note, ProjectTask } from '../types';
import { geminiService } from '../services/geminiService';
import { readLocalImport, LOCAL_IMPORT_ACCEPT } from '../services/localImport';

interface ProjectTimelineProps {
  tasks: ProjectTask[];
  onAddTask: (task: ProjectTask) => void;
  onUpdateTask: (task: ProjectTask) => void;
  onDeleteTask: (id: string) => void;
  notes: Note[];
  lang: string;
  onImportTasks: (tasks: ProjectTask[]) => boolean;
  t: any; // Translations
}

type ModuleMode = 'selection' | 'calendar' | 'time';

const COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

export const ProjectTimeline: React.FC<ProjectTimelineProps> = ({ tasks, onAddTask, onUpdateTask, onDeleteTask, notes, lang, onImportTasks, t }) => {
  const [mode, setMode] = useState<ModuleMode>('selection');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [aiNote,setAiNote] = useState('');
  const [aiLocal,setAiLocal] = useState<{title:string;body:string}|null>(null);
  const [aiBusy,setAiBusy] = useState(false);
  const [aiError,setAiError] = useState('');
  const [aiDraft,setAiDraft] = useState<ProjectTask[]>([]);
  const zh = lang.startsWith('zh');
  const validDate = (value:string) => {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value+'T00:00:00Z');
    return Number.isFinite(d.valueOf()) && d.toISOString().slice(0,10)===value;
  };
  const generateTasks = async () => {
    const note=notes.find(n=>n.id===aiNote); if(!note&&!aiLocal) return;
    const content=aiLocal?.body??(new DOMParser().parseFromString(note!.content,'text/html').body.textContent||'');
    if(!content.trim()) {setAiError(zh?'笔记没有可提取的文本':'This note has no text');return;}
    if(!confirm(zh?'将选定的笔记文本发送给配置的 AI 服务？仅生成待确认的任务，不会自动添加。':'Send the selected note text to the configured AI? Tasks are drafts only.')) return;
    setAiBusy(true);setAiError('');setAiDraft([]);
    try{
      const items=await geminiService.generateTimelineFromNote((aiLocal?.title||note!.title)+'\n'+content.slice(0,179000));
      const drafts:ProjectTask[]=items.filter(x=>x.title.trim()&&validDate(x.start)&&validDate(x.end)&&x.start<=x.end).slice(0,50).map(x=>({id:crypto.randomUUID(),title:x.title.trim().slice(0,200),start:x.start,end:x.end,status:x.status==='done'?'done':'todo',type:'calendar',color:COLORS[0],createdAt:Date.now()}));
      setAiDraft(drafts);if(!drafts.length)setAiError(zh?'没有识别到明确且有效的日期任务。':'No tasks with explicit valid dates found.');
    }catch(e){setAiError(e instanceof Error?e.message:String(e));}finally{setAiBusy(false);}
  };
  
  // Time Mode State
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const activeTask = useMemo(() => tasks.find(t => t.id === activeTaskId), [tasks, activeTaskId]);
  
  // Editor State for Time Mode
  const editorRef = useRef<HTMLDivElement>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskStart, setNewTaskStart] = useState('');
  const [newTaskEnd, setNewTaskEnd] = useState('');
  const [newTaskColor, setNewTaskColor] = useState(COLORS[0]);

  // --- Calendar Helpers ---
  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const handlePrevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const handleNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

  const calendarTasks = useMemo(() => tasks.filter(t => t.type === 'calendar'), [tasks]);
  const timeTasks = useMemo(() => tasks.filter(t => t.type === 'time').sort((a, b) => b.createdAt - a.createdAt), [tasks]);

  // Effect to sync editor content when active task changes
  useEffect(() => {
    if (activeTask && editorRef.current) {
        if (editorRef.current.innerHTML !== activeTask.content) {
            editorRef.current.innerHTML = activeTask.content || '';
        }
    }
  }, [activeTaskId]);

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;

    const task: ProjectTask = {
      id: 't' + Date.now(),
      title: newTaskTitle,
      content: newTaskDesc, // Initial content
      status: 'todo',
      type: mode === 'calendar' ? 'calendar' : 'time',
      createdAt: Date.now(),
      color: newTaskColor,
      start: mode === 'calendar' ? newTaskStart : undefined,
      end: mode === 'calendar' ? (newTaskEnd || newTaskStart) : undefined,
    };

    onAddTask(task);
    setIsModalOpen(false);
    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskStart('');
    setNewTaskEnd('');
  };

  // --- Progress Logic ---
  const calculateProgress = (content: string) => {
    const total = (content.match(/todo-marker/g) || []).length;
    if (total === 0) return 0;
    // Count markers that have the checkmark or green class
    const checked = (content.match(/todo-marker[^>]*>✓/g) || []).length;
    return Math.round((checked / total) * 100);
  };

  const getProgressColor = (percent: number) => {
      if (percent >= 100) return '#10b981'; // Green
      if (percent >= 50) return '#3b82f6'; // Blue
      return '#f59e0b'; // Orange
  };

  const handleEditorInput = () => {
      if (editorRef.current && activeTask) {
          const newContent = editorRef.current.innerHTML;
          // Only update if changed to avoid cursor jumping issues if we were doing full controlled input
          // Since we use onInput for contentEditable, we just save.
          onUpdateTask({ ...activeTask, content: newContent });
      }
  };

  const handleEditorClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains('todo-marker')) {
        const isChecked = target.innerText.includes('✓');
        if (isChecked) {
            target.innerText = '○';
            target.classList.remove('text-green-400');
            target.classList.add('text-slate-400');
            let next = target.nextSibling;
            if (next && next.nodeName === 'SPAN' && (next as HTMLElement).style.textDecoration.includes('line-through')) {
                 (next as HTMLElement).style.textDecoration = 'none';
                 (next as HTMLElement).style.opacity = '1';
            }
        } else {
            target.innerText = '✓';
            target.classList.remove('text-slate-400');
            target.classList.add('text-green-400');
            let next = target.nextSibling;
            if (next) {
                if (next.nodeType === 3) { // Text node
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
        handleEditorInput(); // Save changes
    }
  };

  const insertSegment = () => {
      if (!editorRef.current) return;
      editorRef.current.focus();
      const marker = `<div class="my-2"><span class="todo-marker cursor-pointer select-none mr-2 text-slate-400 text-lg font-bold" contenteditable="false">○</span><span class="text-slate-200">New Segment</span></div>`;
      document.execCommand('insertHTML', false, marker);
      handleEditorInput();
  };

  // --- Render Selection Screen ---
  if (mode === 'selection') {
    return (
      <div className="w-full h-full overflow-y-auto flex flex-col items-center gap-6 p-6 animate-in fade-in zoom-in-95">
        <h2 className="text-2xl font-bold text-white mb-4">{t.timeline}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
          <button 
            onClick={() => setMode('calendar')}
            className="group flex flex-col items-center justify-center gap-4 p-8 bg-slate-900 border border-slate-800 hover:border-indigo-500 rounded-3xl transition-all hover:bg-slate-800/50 hover:scale-105"
          >
            <div className="w-20 h-20 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <CalendarIcon size={40} />
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold text-slate-200">{t.planByCalendar}</h3>
              <p className="text-sm text-slate-500 mt-2">{t.calendarDesc}</p>
            </div>
          </button>

          <button 
            onClick={() => setMode('time')}
            className="group flex flex-col items-center justify-center gap-4 p-8 bg-slate-900 border border-slate-800 hover:border-emerald-500 rounded-3xl transition-all hover:bg-slate-800/50 hover:scale-105"
          >
            <div className="w-20 h-20 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Clock size={40} />
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold text-slate-200">{t.planByTime}</h3>
              <p className="text-sm text-slate-500 mt-2">{t.timeDesc}</p>
            </div>
          </button>
        </div>
        <section className="w-full max-w-2xl border border-slate-800 bg-slate-900 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-indigo-300">{zh?'从已有笔记提取日程（可选）':'Generate calendar tasks from a note (optional)'}</h3>
          <div className="flex flex-wrap gap-2">
            <select className="flex-1 min-w-0 bg-slate-950 rounded-lg border border-slate-700 p-2 text-sm" disabled={aiBusy} value={aiNote} onChange={e=>{setAiNote(e.target.value);setAiLocal(null);setAiDraft([]);setAiError('');}}><option value="">{zh?'选择笔记':'Select a note'}</option>{notes.filter(n=>n.type==='text').map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select>
            <button type="button" disabled={(!aiNote&&!aiLocal)||aiBusy} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-50" onClick={()=>void generateTasks()}>{aiBusy?(zh?'提取中…':'Generating…'):(zh?'AI 提取':'AI extract')}</button>
          </div>
          <label className="block text-xs text-slate-400">{zh?'本地上传日程资料':'Upload local schedule material'}<input type="file" accept={LOCAL_IMPORT_ACCEPT} disabled={aiBusy} className="block w-full py-2" onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;setAiBusy(true);setAiError('');setAiDraft([]);try{const body=await readLocalImport(file,lang);setAiLocal({title:file.name,body});setAiNote('');}catch(error){setAiError(error instanceof Error?error.message:String(error));}finally{setAiBusy(false);}}}/></label>{aiLocal&&<div className="text-sm text-slate-300">{aiLocal.title} <button type="button" className="text-cyan-300" onClick={()=>setAiLocal(null)}>{zh?'移除':'Remove'}</button></div>}
          {aiError&&<p role="alert" className="text-red-300 text-xs">{aiError}</p>}
          {aiDraft.length>0&&<><p className="text-xs text-slate-400">{zh?'检查任务和日期，删除不需要的任务，再确认添加。':'Review tasks and dates, remove unwanted tasks, then confirm.'}</p><div className="max-h-40 overflow-y-auto space-y-2">{aiDraft.map(task=><div key={task.id} className="flex items-center gap-2 text-sm"><span className="flex-1">{task.title} · {task.start} – {task.end}</span><button type="button" className="text-slate-400 hover:text-red-300" aria-label={zh?'移除':'Remove'} onClick={()=>setAiDraft(prev=>prev.filter(x=>x.id!==task.id))}><X size={14}/></button></div>)}</div><button type="button" className="bg-indigo-600 text-white rounded-lg p-2 text-sm" onClick={()=>{if(onImportTasks(aiDraft)){setAiDraft([]);setMode('calendar');}}}>{zh?'确认添加到日程':'Confirm and add to calendar'}</button></>}
        </section>
      </div>
    );
  }

  // --- Render Calendar View ---
  if (mode === 'calendar') {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });

    // Generate grid cells
    const cells = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push(<div key={`empty-${i}`} className="min-h-[100px] bg-slate-900/30 border border-slate-800/50"></div>);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayTasks = calendarTasks.filter(t => {
        if (!t.start) return false;
        return t.start <= dateStr && (t.end || t.start) >= dateStr;
      });

      cells.push(
        <div key={day} className="min-h-[100px] bg-slate-900/50 border border-slate-800 hover:bg-slate-800/50 transition-colors p-1 relative flex flex-col gap-1 overflow-hidden group">
          <span className={`text-xs font-bold ${dayTasks.length > 0 ? 'text-indigo-400' : 'text-slate-500'} ml-1`}>{day}</span>
          <div className="flex flex-col gap-1 overflow-y-auto custom-scrollbar flex-1 max-h-[80px]">
            {dayTasks.map(task => (
              <div 
                key={task.id} 
                className="text-[9px] px-1.5 py-0.5 rounded truncate font-medium text-white shadow-sm flex items-center justify-between group/item"
                style={{ backgroundColor: task.color || '#3b82f6' }}
              >
                <span className="truncate">{task.title}</span>
                <button onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }} className="opacity-0 group-hover/item:opacity-100 hover:text-red-200">
                    <Trash2 size={8} />
                </button>
              </div>
            ))}
          </div>
          <button 
            onClick={() => {
                setNewTaskStart(dateStr);
                setNewTaskEnd(dateStr);
                setIsModalOpen(true);
            }} 
            className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-white bg-slate-900/80 rounded"
          >
            <Plus size={10} />
          </button>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full bg-slate-950">
        <div className="h-14 border-b border-slate-900 flex items-center justify-between px-6 bg-slate-900/50">
          <button onClick={() => setMode('selection')} className="flex items-center gap-2 text-slate-400 hover:text-white text-xs font-bold uppercase tracking-wider">
            <ArrowLeft size={14} /> {t.back}
          </button>
          <div className="flex items-center gap-4">
            <button onClick={handlePrevMonth} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400"><ChevronLeft size={18} /></button>
            <span className="text-base font-bold text-white min-w-[150px] text-center">{monthName}</span>
            <button onClick={handleNextMonth} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400"><ChevronRight size={18} /></button>
          </div>
          <button onClick={() => setIsModalOpen(true)} className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-2">
            <Plus size={14} /> {t.newTask}
          </button>
        </div>
        
        <div className="grid grid-cols-7 gap-px bg-slate-900 border-b border-slate-800">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                <div key={d} className="py-2 text-center text-[10px] font-bold text-slate-500 uppercase">{d}</div>
            ))}
        </div>
        <div className="flex-1 overflow-y-auto bg-slate-950 grid grid-cols-7 auto-rows-fr gap-px border-l border-slate-800">
            {cells}
        </div>

        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
              <h3 className="text-lg font-bold text-white mb-4">{t.newCalendarTask}</h3>
              <div className="space-y-3">
                <input 
                  type="text" 
                  placeholder={t.taskTitle}
                  value={newTaskTitle} 
                  onChange={(e) => setNewTaskTitle(e.target.value)} 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
                <textarea 
                  placeholder={t.taskDesc}
                  value={newTaskDesc} 
                  onChange={(e) => setNewTaskDesc(e.target.value)} 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 h-20 resize-none"
                />
                <div className="grid grid-cols-2 gap-2">
                    <div>
                        <label className="text-[10px] text-slate-500 uppercase font-bold block mb-1">{t.startDate}</label>
                        <input type="date" value={newTaskStart} onChange={(e) => setNewTaskStart(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-1.5 text-xs text-white" />
                    </div>
                    <div>
                        <label className="text-[10px] text-slate-500 uppercase font-bold block mb-1">{t.endDate}</label>
                        <input type="date" value={newTaskEnd} onChange={(e) => setNewTaskEnd(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-1.5 text-xs text-white" />
                    </div>
                </div>
                <div className="flex gap-2 mt-2">
                    {COLORS.map(c => (
                        <button 
                            key={c}
                            onClick={() => setNewTaskColor(c)}
                            className={`w-6 h-6 rounded-full border-2 ${newTaskColor === c ? 'border-white' : 'border-transparent'}`}
                            style={{ backgroundColor: c }}
                        />
                    ))}
                </div>
              </div>
              <div className="flex gap-2 mt-6">
                <button onClick={() => setIsModalOpen(false)} className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-bold">{t.cancel}</button>
                <button onClick={handleAddTask} className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold">{t.save}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- Render Time View (List or Detail) ---
  if (mode === 'time') {
    if (activeTask) {
        // Detail View
        const progress = calculateProgress(activeTask.content || '');
        const progressColor = getProgressColor(progress);

        return (
            <div className="flex flex-col h-full bg-slate-950">
                <div className="h-14 border-b border-slate-900 flex items-center justify-between px-6 bg-slate-900/50 flex-shrink-0">
                    <button onClick={() => setActiveTaskId(null)} className="flex items-center gap-2 text-slate-400 hover:text-white text-xs font-bold uppercase tracking-wider">
                        <ArrowLeft size={14} /> {t.back}
                    </button>
                    <span className="text-base font-bold text-white truncate max-w-[200px]">{activeTask.title}</span>
                    <button onClick={insertSegment} className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-2">
                        <ListTodo size={14} /> <span className="hidden sm:inline">Add Segment</span>
                    </button>
                </div>

                {/* Sticky Progress Bar */}
                <div className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex flex-col gap-2 sticky top-0 z-10 shadow-xl">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                        <span className="uppercase tracking-wider">Progress</span>
                        <span style={{ color: progressColor }}>{progress}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div 
                            className="h-full transition-all duration-500 ease-out rounded-full shadow-[0_0_10px_rgba(0,0,0,0.5)]"
                            style={{ width: `${progress}%`, backgroundColor: progressColor }}
                        />
                    </div>
                </div>

                {/* Content Editor */}
                <div className="flex-1 overflow-hidden relative">
                    <div 
                        ref={editorRef}
                        contentEditable
                        onInput={handleEditorInput}
                        onClick={handleEditorClick}
                        className="w-full h-full p-6 md:p-8 outline-none text-slate-200 text-sm leading-relaxed overflow-y-auto custom-scrollbar"
                        style={{ minHeight: '200px' }}
                    />
                </div>
            </div>
        );
    }

    // List View
    return (
      <div className="flex flex-col h-full bg-slate-950">
        <div className="h-14 border-b border-slate-900 flex items-center justify-between px-6 bg-slate-900/50">
          <button onClick={() => setMode('selection')} className="flex items-center gap-2 text-slate-400 hover:text-white text-xs font-bold uppercase tracking-wider">
            <ArrowLeft size={14} /> {t.back}
          </button>
          <span className="text-base font-bold text-white">{t.planByTime}</span>
          <button onClick={() => setIsModalOpen(true)} className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-2">
            <Plus size={14} /> {t.newTask}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-3xl mx-auto w-full space-y-3">
          {timeTasks.length === 0 ? (
             <div className="text-center text-slate-600 py-10 italic">{t.noTasks}</div>
          ) : (
             timeTasks.map(task => {
                 const progress = calculateProgress(task.content || '');
                 const progressColor = getProgressColor(progress);

                 return (
                     <div 
                        key={task.id} 
                        onClick={() => setActiveTaskId(task.id)}
                        className="group flex flex-col gap-3 p-4 bg-slate-900/50 border border-slate-800 rounded-2xl cursor-pointer hover:bg-slate-800 transition-all hover:border-slate-700 hover:shadow-lg relative overflow-hidden"
                     >
                        <div className="flex items-start justify-between z-10">
                            <div>
                                <h4 className="text-base font-bold text-slate-200 group-hover:text-white transition-colors">{task.title}</h4>
                                <p className="text-xs text-slate-500 mt-1">{new Date(task.createdAt).toLocaleDateString()}</p>
                            </div>
                            <button onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }} className="p-2 text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Trash2 size={16} />
                            </button>
                        </div>
                        
                        <div className="flex items-center gap-3 mt-2 z-10">
                             <div className="flex-1 h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800/50">
                                 <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, backgroundColor: progressColor }} />
                             </div>
                             <span className="text-[10px] font-bold w-8 text-right" style={{ color: progressColor }}>{progress}%</span>
                        </div>
                     </div>
                 );
             })
          )}
        </div>

        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
              <h3 className="text-lg font-bold text-white mb-4">{t.newTimeTask}</h3>
              <div className="space-y-3">
                <input 
                  type="text" 
                  placeholder={t.taskTitle}
                  value={newTaskTitle} 
                  onChange={(e) => setNewTaskTitle(e.target.value)} 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
                <textarea 
                  placeholder={t.taskDesc}
                  value={newTaskDesc} 
                  onChange={(e) => setNewTaskDesc(e.target.value)} 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 h-24 resize-none"
                />
              </div>
              <div className="flex gap-2 mt-6">
                <button onClick={() => setIsModalOpen(false)} className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-bold">{t.cancel}</button>
                <button onClick={handleAddTask} className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-bold">{t.save}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
  
  return null;
};
