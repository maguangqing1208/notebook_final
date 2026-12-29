import React,{useEffect,useRef,useSyncExternalStore} from 'react';
import {subscribeBrandActivity,brandIsRunning} from '../services/brandActivity';

export default function BrandMark({size=44,running=false}:{size?:number;running?:boolean}){
  const active=useSyncExternalStore(subscribeBrandActivity,brandIsRunning,()=>false)||running;
  const star=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0;
    const reset=()=>{cancelAnimationFrame(frame);star.current?.style.setProperty('--glance','0%');};
    const move=(e:PointerEvent)=>{
      if(reduce.matches||e.pointerType==='touch')return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const el=star.current;if(!el)return;
        const rect=el.getBoundingClientRect();
        const x=(e.clientX-rect.left-rect.width/2)/300;
        el.style.setProperty('--glance',(Math.max(-1,Math.min(1,x))*8).toFixed(1)+'%');
      });
    };
    reduce.addEventListener('change',reset);window.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('blur',reset);document.documentElement.addEventListener('pointerleave',reset);
    return()=>{reset();reduce.removeEventListener('change',reset);window.removeEventListener('pointermove',move);
      window.removeEventListener('blur',reset);document.documentElement.removeEventListener('pointerleave',reset);};
  },[]);
  return <span ref={star} className="athelenena-mark" data-running={active}
    style={{'--brand-size':size+'px'} as React.CSSProperties} role="img" aria-label={active?'athelenena · 处理中':'athelenena'}>
    <span className="ath-plush-star">
      <img src="/athelenena-star.svg?v=oval1" alt="" draggable={false}/>
      <span className="ath-dot-eye left"/><span className="ath-dot-eye right"/>
    </span>
  </span>;
}
