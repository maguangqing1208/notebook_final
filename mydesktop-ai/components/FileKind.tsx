import React from 'react';
import {Bot,Workflow,Puzzle,Code2,FileText,Share2,PenTool,Archive,ListChecks} from 'lucide-react';
import {fileKind} from '../services/projectFiles.mjs';
const marks:Record<string,[typeof Bot,string]>={'Agent':[Workflow,'#7951bd'],'Bot':[Bot,'#087e81'],'Skill':[Puzzle,'#aa6016'],'代码':[Code2,'#2463bd'],'文档':[FileText,'#566680'],'手写':[PenTool,'#b75476'],'归档':[Archive,'#976337'],'导图':[Share2,'#48774f'],'任务':[ListChecks,'#466191']};
export default function FileKind({path,kind='',size=16,label=false}:{path:string;kind?:string;size?:number;label?:boolean}){
 const type=fileKind(path,kind);
 const [Icon,color]=marks[type];
 return <span className="file-kind-mark" data-label={label} style={{color}} title={type} role="img" aria-label={type}><Icon size={size}/>{label&&type}</span>;
}
