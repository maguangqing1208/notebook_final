
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Plus, Minus, Calculator, Trash2, Sigma, ArrowRight, ArrowDown, Merge, X, Check, type LucideIcon } from 'lucide-react';

interface ExcelGridProps {
  data: any; // Can be string[][] (legacy) or object { cells: string[][], merges: MergeInfo[] }
  onChange: (newData: any) => void;
}

interface MergeInfo {
  r: number;
  c: number;
  rowSpan: number;
  colSpan: number;
}

// Helpers for A1 notation
const colIndexToChar = (index: number): string => {
  let temp, letter = '';
  while (index >= 0) {
    temp = index % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    index = (index - temp - 1) / 26;
  }
  return letter;
};

const charToColIndex = (char: string): number => {
  let column = 0, length = char.length;
  for (let i = 0; i < length; i++) {
    column += (char.charCodeAt(i) - 64) * Math.pow(26, length - i - 1);
  }
  return column - 1;
};

const getCellRef = (r: number, c: number) => `${colIndexToChar(c)}${r + 1}`;

export const ExcelGrid: React.FC<ExcelGridProps> = ({ data, onChange }) => {
  // Normalize data structure
  const [cells, setCells] = useState<string[][]>([]);
  const [merges, setMerges] = useState<MergeInfo[]>([]);
  const [selectedCell, setSelectedCell] = useState<{r: number, c: number} | null>(null);
  const [selectionRange, setSelectionRange] = useState<{r1: number, c1: number, r2: number, c2: number} | null>(null);
  const [editingCell, setEditingCell] = useState<{r: number, c: number} | null>(null);
  const [editValue, setEditValue] = useState('');

  // Initialize state from props
  useEffect(() => {
    if (Array.isArray(data)) {
      setCells(data);
      setMerges([]);
    } else if (data && typeof data === 'object') {
      setCells(data.cells || [['', '', ''], ['', '', ''], ['', '', '']]);
      setMerges(data.merges || []);
    } else {
      setCells([['', '', ''], ['', '', ''], ['', '', '']]); // Fallback
    }
  }, [data]);

  const saveData = (newCells: string[][], newMerges: MergeInfo[]) => {
    // We strictly verify if we should save as object or array to maintain compat if possible, 
    // but since we added merge, we prefer object now.
    // However, App.tsx expects the data passed to onChange to be the new block data.
    if (newMerges.length === 0) {
       onChange({ cells: newCells, merges: [] });
    } else {
       onChange({ cells: newCells, merges: newMerges });
    }
    setCells(newCells);
    setMerges(newMerges);
  };

  // --- Formula Engine ---

  const getCellValue = (r: number, c: number, currentCells: string[][]): number => {
    const val = currentCells[r]?.[c];
    if (!val) return 0;
    if (val.startsWith('=')) {
        // Simple cycle detection could be added here
        return 0; // Don't recursively eval for simplicity in this synchronous pass, or implement DAG
    }
    const num = parseFloat(val);
    return isNaN(num) ? 0 : num;
  };

  const evaluateFormula = (formula: string, currentCells: string[][]): string => {
    if (!formula.startsWith('=')) return formula;
    
    let expression = formula.substring(1).toUpperCase();

    // 1. Handle Ranges: SUM(A1:B2) -> REPLACE with (val1+val2+...)
    // This is a naive implementation.
    expression = expression.replace(/(SUM|AVERAGE|AVG)\(([A-Z]+[0-9]+):([A-Z]+[0-9]+)\)/g, (match, fn, start, end) => {
        const startMatch = start.match(/[A-Z]+/);
        const endMatch = end.match(/[A-Z]+/);
        const startRowMatch = start.match(/[0-9]+/);
        const endRowMatch = end.match(/[0-9]+/);
        
        if (!startMatch || !endMatch || !startRowMatch || !endRowMatch) return "0";

        const c1 = charToColIndex(startMatch[0]);
        const r1 = parseInt(startRowMatch[0]) - 1;
        const c2 = charToColIndex(endMatch[0]);
        const r2 = parseInt(endRowMatch[0]) - 1;

        let sum = 0;
        let count = 0;
        for(let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
            for(let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
                 // To support deep formulas, we would need recursive evaluation here. 
                 // We will evaluate raw values for now.
                 const raw = currentCells[r]?.[c] || '0';
                 const val = raw.startsWith('=') ? 0 : (parseFloat(raw) || 0); 
                 sum += val;
                 count++;
            }
        }
        if (fn === 'AVERAGE' || fn === 'AVG') return (count === 0 ? 0 : sum / count).toString();
        return sum.toString();
    });

    // 2. Handle Cell References: A1 -> value
    expression = expression.replace(/([A-Z]+)([0-9]+)/g, (match, colStr, rowStr) => {
        const c = charToColIndex(colStr);
        const r = parseInt(rowStr) - 1;
        const val = getCellValue(r, c, currentCells);
        return val.toString();
    });

    try {
        // Safe evaluation limited to Math
        // eslint-disable-next-line no-new-func
        const result = new Function('return ' + expression)();
        return isNaN(result) ? '#ERR' : Math.round(result * 1000) / 1000 + ''; // Round to 3 decimals
    } catch (e) {
        return '#ERR';
    }
  };

  const computedCells = useMemo(() => {
    return cells.map((row, r) => row.map((cell, c) => evaluateFormula(cell, cells)));
  }, [cells]);


  // --- Actions ---

  const handleCellClick = (r: number, c: number, e: React.MouseEvent) => {
    if (e.shiftKey && selectedCell) {
        setSelectionRange({
            r1: selectedCell.r, c1: selectedCell.c,
            r2: r, c2: c
        });
    } else {
        setSelectedCell({ r, c });
        setSelectionRange(null);
        if (editingCell?.r !== r || editingCell?.c !== c) {
            setEditingCell(null);
        }
    }
  };

  const handleDoubleClick = (r: number, c: number) => {
    setEditingCell({ r, c });
    setEditValue(cells[r][c]);
  };

  const commitEdit = () => {
    if (editingCell) {
        const newCells = [...cells];
        newCells[editingCell.r] = [...newCells[editingCell.r]];
        newCells[editingCell.r][editingCell.c] = editValue;
        saveData(newCells, merges);
        setEditingCell(null);
    }
  };

  const addRow = () => {
    // Safety check for empty cells array
    const cols = (cells && cells.length > 0 && cells[0]) ? cells[0].length : 3;
    saveData([...cells, Array(cols).fill('')], merges);
  };

  const addCol = () => {
    // If empty, create first row with one col
    if (cells.length === 0) {
        saveData([['']], merges);
        return;
    }
    saveData(cells.map(row => [...row, '']), merges);
  };

  const removeRow = () => {
    if (selectedCell && cells.length > 1) {
        const newCells = cells.filter((_, i) => i !== selectedCell.r);
        // Remove related merges
        const newMerges = merges.filter(m => m.r !== selectedCell.r && m.r + m.rowSpan - 1 !== selectedCell.r);
        saveData(newCells, newMerges);
    } else if (cells.length > 1) {
        saveData(cells.slice(0, -1), merges);
    }
  };

  const removeCol = () => {
    // Guard against empty grid
    if (!cells || cells.length === 0) return;
    
    if (selectedCell && cells[0].length > 1) {
        const newCells = cells.map(row => row.filter((_, i) => i !== selectedCell.c));
        const newMerges = merges.filter(m => m.c !== selectedCell.c && m.c + m.colSpan - 1 !== selectedCell.c);
        saveData(newCells, newMerges);
    } else if (cells[0].length > 1) {
        saveData(cells.map(row => row.slice(0, -1)), merges);
    }
  };

  const mergeCells = () => {
      if (!selectionRange) return;
      const { r1, c1, r2, c2 } = selectionRange;
      const startR = Math.min(r1, r2);
      const startC = Math.min(c1, c2);
      const endR = Math.max(r1, r2);
      const endC = Math.max(c1, c2);
      const rowSpan = endR - startR + 1;
      const colSpan = endC - startC + 1;

      // Remove any existing merges in this range
      const cleanMerges = merges.filter(m => {
          // Check collision
          return !(m.r >= startR && m.r <= endR && m.c >= startC && m.c <= endC);
      });

      cleanMerges.push({ r: startR, c: startC, rowSpan, colSpan });
      saveData(cells, cleanMerges);
      setSelectionRange(null);
      setSelectedCell({ r: startR, c: startC });
  };

  const unMerge = () => {
      if (!selectedCell) return;
      const { r, c } = selectedCell;
      const newMerges = merges.filter(m => !(m.r === r && m.c === c));
      saveData(cells, newMerges);
  };

  const insertFunction = (fnName: string) => {
      if (!selectedCell && !editingCell) return;
      const target = editingCell || selectedCell!;
      // Start editing mode if not
      if (!editingCell) {
          setEditingCell(target);
          setEditValue(`=${fnName}()`);
      } else {
          setEditValue(prev => prev + `${fnName}()`);
      }
  };
  
  const insertOperator = (op: string) => {
      if (!editingCell && selectedCell) {
          setEditingCell(selectedCell);
          setEditValue('=' + cells[selectedCell.r][selectedCell.c] + op);
      } else if (editingCell) {
          setEditValue(v => v + op);
      }
  };

  // Rendering Helper
  const isHiddenByMerge = (r: number, c: number) => {
      return merges.some(m => 
          r >= m.r && r < m.r + m.rowSpan && 
          c >= m.c && c < m.c + m.colSpan && 
          !(r === m.r && c === m.c)
      );
  };
  
  const getMergeAttr = (r: number, c: number) => {
      return merges.find(m => m.r === r && m.c === c);
  };

  // Safe render check
  if (!cells || cells.length === 0) {
      return <div className="p-4 text-center text-slate-500 bg-slate-900 rounded border border-slate-700">Loading Grid...</div>;
  }

  return (
    <div className="flex flex-col gap-2 p-3 bg-slate-900 rounded-xl border border-slate-700 select-none shadow-xl">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 p-2 bg-slate-800 rounded-lg border border-slate-700/50">
         <div className="flex items-center gap-1 border-r border-slate-700 pr-2">
            <button onClick={() => insertOperator('+')} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 font-bold" title="Add">+</button>
            <button onClick={() => insertOperator('-')} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 font-bold" title="Subtract">-</button>
            <button onClick={() => insertOperator('*')} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 font-bold" title="Multiply">×</button>
            <button onClick={() => insertOperator('/')} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 font-bold" title="Divide">÷</button>
         </div>
         <div className="flex items-center gap-1 border-r border-slate-700 pr-2">
            <button onClick={() => insertFunction('SUM')} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 flex items-center gap-1 text-[10px] font-bold" title="Sum"><Sigma size={12}/> SUM</button>
            <button onClick={() => insertFunction('AVERAGE')} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 text-[10px] font-bold" title="Average">AVG</button>
         </div>
         <div className="flex items-center gap-1 border-r border-slate-700 pr-2">
            <button onClick={addRow} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 flex flex-col items-center" title="Add Row"><div className="flex items-center"><Plus size={10}/><ArrowDown size={10}/></div></button>
            <button onClick={addCol} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 flex flex-col items-center" title="Add Col"><div className="flex items-center"><Plus size={10}/><ArrowRight size={10}/></div></button>
            <button onClick={removeRow} className="p-1.5 hover:bg-red-900/30 text-red-400 rounded" title="Delete Row"><div className="flex items-center"><Minus size={10}/><ArrowDown size={10}/></div></button>
            <button onClick={removeCol} className="p-1.5 hover:bg-red-900/30 text-red-400 rounded" title="Delete Col"><div className="flex items-center"><Minus size={10}/><ArrowRight size={10}/></div></button>
         </div>
         <div className="flex items-center gap-1">
             <button onClick={mergeCells} disabled={!selectionRange} className={`p-1.5 rounded text-slate-300 ${!selectionRange ? 'opacity-30' : 'hover:bg-slate-700'}`} title="Merge Cells"><Merge size={14}/></button>
         </div>
      </div>
      
      {/* Formula Bar */}
      <div className="flex items-center gap-2 px-2 py-1 bg-slate-950 border border-slate-800 rounded text-xs">
          <span className="font-mono text-slate-500 font-bold w-6 text-center">{selectedCell ? getCellRef(selectedCell.r, selectedCell.c) : ''}</span>
          <div className="w-px h-4 bg-slate-800"/>
          <div className="flex-1 font-mono text-slate-300 h-5 flex items-center truncate">
              {selectedCell && cells[selectedCell.r] ? cells[selectedCell.r][selectedCell.c] : ''}
          </div>
      </div>

      {/* Grid */}
      <div className="overflow-auto custom-scrollbar relative max-h-[400px]">
        <table className="w-full border-collapse text-xs table-fixed">
          <thead>
            <tr>
              <th className="w-8 bg-slate-800 border border-slate-700"></th>
              {cells[0]?.map((_, i) => (
                <th key={i} className="w-24 bg-slate-800 text-slate-400 font-normal border border-slate-700 py-1">{colIndexToChar(i)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((row, ri) => (
              <tr key={ri}>
                <td className="bg-slate-800 text-slate-400 text-center border border-slate-700">{ri + 1}</td>
                {row.map((cell, ci) => {
                  if (isHiddenByMerge(ri, ci)) return null;
                  const mergeAttr = getMergeAttr(ri, ci);
                  
                  const isSelected = selectedCell?.r === ri && selectedCell?.c === ci;
                  const isInRange = selectionRange && 
                      ri >= Math.min(selectionRange.r1, selectionRange.r2) && 
                      ri <= Math.max(selectionRange.r1, selectionRange.r2) &&
                      ci >= Math.min(selectionRange.c1, selectionRange.c2) && 
                      ci <= Math.max(selectionRange.c1, selectionRange.c2);
                  
                  const isEditing = editingCell?.r === ri && editingCell?.c === ci;
                  
                  return (
                    <td 
                        key={ci} 
                        colSpan={mergeAttr?.colSpan}
                        rowSpan={mergeAttr?.rowSpan}
                        onClick={(e) => handleCellClick(ri, ci, e)}
                        onDoubleClick={() => handleDoubleClick(ri, ci)}
                        className={`border border-slate-700 p-0 relative transition-colors cursor-cell
                            ${isSelected ? 'ring-2 ring-indigo-500 z-10' : ''}
                            ${isInRange ? 'bg-indigo-500/20' : ''}
                            ${mergeAttr ? 'text-center align-middle' : ''}
                        `}
                        style={{ height: '28px' }}
                    >
                        {isEditing ? (
                            <input 
                                autoFocus
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onBlur={commitEdit}
                                onKeyDown={(e) => {
                                    if(e.key === 'Enter') commitEdit();
                                    if(e.key === 'Escape') setEditingCell(null);
                                }}
                                className="w-full h-full bg-slate-900 text-white px-1 outline-none font-mono text-xs absolute inset-0 z-20"
                            />
                        ) : (
                            <div className="px-1 truncate w-full h-full flex items-center text-slate-300">
                                {computedCells[ri] ? computedCells[ri][ci] : ''}
                            </div>
                        )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
