import React,{useEffect,useRef,useState} from 'react';
import {PanelLeftClose,PanelLeftOpen,SquarePen} from 'lucide-react';
import {panelWidth} from '../services/chatThreads.mjs';
import BrandMark from './BrandMark';
const key='ath-sidebar-size-v1';
function readWidth(){try{return panelWidth(localStorage.getItem(key))}catch{return 298}}
type Props={rail?:React.ReactNode;open:boolean;mobile:boolean;toggle:(value:boolean)=>void;newChat:()=>void;children:React.ReactNode;zh:boolean;running:boolean};
export default function Sidebar({rail,open,mobile,toggle,newChat,children,zh,running}:Props){
 const [width,setWidth]=useState(readWidth),[dragging,setDragging]=useState(false);
 const start=useRef<{x:number;size:number;previous:number}|null>(null),pane=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(open)pane.current?.removeAttribute('inert');else pane.current?.setAttribute('inert','');
  if(!open||!mobile)return;
  const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))toggle(false);};
  window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc);
 },[open,mobile,toggle]);
 const commit=(value:number)=>{
  const size=panelWidth(value);
  if(value<185)toggle(false);
  else{setWidth(size);toggle(true);try{localStorage.setItem(key,String(size));}catch{}}
 };
 const label=zh?'展开侧栏':'Expand sidebar',close=zh?'收起侧栏':'Collapse sidebar';
 return <div className="no-print ath-sidebar-shell" data-open={open} data-drag={dragging}
  style={{'--panel-width':width+'px'} as React.CSSProperties}>
  {mobile&&open&&<button className="panel-scrim" type="button" aria-label="关闭菜单" onClick={()=>toggle(false)}/>}
  {!open&&!mobile&&<div className="ath-rail">
   <button title={label} aria-label={label} onClick={()=>toggle(true)}><PanelLeftOpen size={19}/></button>
   <button aria-label={zh?'新对话':'New chat'} title={zh?'新对话':'New chat'} onClick={newChat}><SquarePen size={19}/></button>
   {rail}
  </div>}
  <aside ref={pane} id="ath-navigation" aria-hidden={!open} aria-label={zh?'侧栏':'Sidebar'} className="ath-sidebar flex flex-col">
   <div className="ath-brand-header">
    <BrandMark size={36} running={running}/><h1>athelenena</h1>
    <button title={close} aria-label={close} onClick={()=>toggle(false)}><PanelLeftClose size={18}/></button>
   </div>
   <button className="ath-create-chat" type="button" onClick={newChat}><SquarePen size={16}/>{zh?'新对话':'New chat'}</button>
   {children}
  </aside>
  {!mobile&&<div className="ath-slide-edge" role="separator" tabIndex={0} aria-label="拖动调整侧栏宽度" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={422} aria-valuenow={open?width:0}
   title="左右拖动调整宽度，双击收起或展开"
   onDoubleClick={()=>toggle(!open)}
   onKeyDown={e=>{
    if(e.key==='Home'||e.key==='Enter'){toggle(e.key==='Enter'?!open:false);e.preventDefault();}
    if(e.key==='End'||e.key==='ArrowRight'||e.key==='ArrowLeft'){
     e.preventDefault();commit(e.key==='End'?422:e.key==='ArrowLeft'?(!open||width<=262?0:width-22):open?width+22:width);
    }
   }}
   onPointerDown={e=>{
    if(e.button!==0)return;
    start.current={x:e.clientX,size:open?width:56,previous:width};e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);
   }}
   onPointerMove={e=>{
    if(!start.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const x=start.current.size+e.clientX-start.current.x;
    if(x<185){setWidth(start.current.previous);if(open)toggle(false);return;}
    if(!open)toggle(true);setWidth(panelWidth(x));
   }}
   onPointerUp={e=>{
    const s=start.current;start.current=null;setDragging(false);
    if(s&&Math.abs(e.clientX-s.x)>3){
     const next=s.size+e.clientX-s.x;
     if(next<185)setWidth(s.previous);
     commit(next);
    }
   }}
   onLostPointerCapture={()=>{start.current=null;setDragging(false);}}/>}
 </div>;
}
