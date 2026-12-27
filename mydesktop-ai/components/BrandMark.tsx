import React,{useEffect,useRef,useSyncExternalStore} from 'react';
import {subscribeBrandActivity,brandIsRunning} from '../services/brandActivity';
export default function BrandMark({size=44,running=false}:{size?:number;running?:boolean}){
 const active=useSyncExternalStore(subscribeBrandActivity,brandIsRunning,()=>false)||running;
 const ref=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
   let frame=0;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
   const reset=()=>{const el=ref.current;if(!el)return;for(const p of ['rx','ry','rz'])el.style.setProperty('--brand-'+p,'0deg');};
   const onMove=(e:PointerEvent)=>{if(reduced.matches||e.pointerType==='touch')return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
      const el=ref.current;if(!el)return;const rect=el.getBoundingClientRect();
      const x=Math.max(-1,Math.min(1,(e.clientX-rect.left-rect.width/2)/Math.max(window.innerWidth*.65,150)));
      const y=Math.max(-1,Math.min(1,(e.clientY-rect.top-rect.height/2)/Math.max(window.innerHeight*.65,150)));
      el.style.setProperty('--brand-rx',(-y*24).toFixed(1)+'deg');el.style.setProperty('--brand-ry',(x*29).toFixed(1)+'deg');el.style.setProperty('--brand-rz',(x*10).toFixed(1)+'deg');
   });};
   window.addEventListener('pointermove',onMove,{passive:true});window.addEventListener('blur',reset);document.documentElement.addEventListener('pointerleave',reset);
   return()=>{cancelAnimationFrame(frame);window.removeEventListener('pointermove',onMove);window.removeEventListener('blur',reset);document.documentElement.removeEventListener('pointerleave',reset);};
 },[]);
 return <span ref={ref} className="athelenena-mark" data-running={active} style={{'--brand-size':size+'px'} as React.CSSProperties} role="img" aria-label={active?'athelenena · AI processing':'athelenena'}>
   <span className="athelenena-mark-tilt"><img className="athelenena-mark-art" src="/athelenena-star.svg" alt="" draggable={false}/></span>
 </span>;
}
