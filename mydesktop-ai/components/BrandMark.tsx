import React,{useEffect,useRef,useSyncExternalStore} from 'react';
import {subscribeBrandActivity,brandIsRunning} from '../services/brandActivity';

export default function BrandMark({size=44,running=false}:{size?:number;running?:boolean}){
  const active=useSyncExternalStore(subscribeBrandActivity,brandIsRunning,()=>false)||running;
  const host=useRef<HTMLSpanElement>(null);
  const star=useRef<HTMLSpanElement>(null);
  const spin=useRef<Animation|null>(null);
  const run=useRef(false);
  const twirl=()=>{
    if(!star.current||spin.current||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const a=star.current.animate([
      {transform:'rotate(0deg) scale(1)'},
      {transform:'rotate(-10deg) scale(1.04)',offset:.13},
      {transform:'rotate(370deg) scale(.97)',offset:.88},
      {transform:'rotate(360deg) scale(1)'}
    ],{duration:run.current?1450:880,easing:'cubic-bezier(.4,0,.3,1)'});
    spin.current=a;
    a.onfinish=()=>{spin.current=null;if(run.current)twirl();};
  };
  // Complete the last turn cleanly, including when a short AI operation has just finished.
  useEffect(()=>{run.current=active;if(active)twirl();},[active]);
  useEffect(()=>{
    let frame=0;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const look=(x:number,y:number)=>{
      const el=host.current;if(!el)return;
      el.style.setProperty('--gaze-x',(x*19).toFixed(2)+'%');
      el.style.setProperty('--gaze-y',(y*19).toFixed(2)+'%');
      el.style.setProperty('--tilt',(x*12).toFixed(2)+'deg');
    };
    const reset=()=>{cancelAnimationFrame(frame);look(0,0);};
    const onMove=(e:PointerEvent)=>{
      if(reduced.matches||e.pointerType==='touch')return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const el=host.current;if(!el)return;
        const rect=el.getBoundingClientRect();
        const dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2;
        const distance=Math.max(85,Math.hypot(dx,dy));
        look(dx/distance,dy/distance);
      });
    };
    const changed=()=>{if(reduced.matches){reset();spin.current?.cancel();spin.current=null;}else if(run.current)twirl();};
    reduced.addEventListener('change',changed);
    window.addEventListener('pointermove',onMove,{passive:true});
    window.addEventListener('blur',reset);
    document.documentElement.addEventListener('pointerleave',reset);
    return()=>{
      cancelAnimationFrame(frame);spin.current?.cancel();spin.current=null;
      window.removeEventListener('pointermove',onMove);window.removeEventListener('blur',reset);
      document.documentElement.removeEventListener('pointerleave',reset);reduced.removeEventListener('change',changed);
    };
  },[]);
  return <span ref={host} className="athelenena-mark" data-running={active}
    style={{'--brand-size':size+'px'} as React.CSSProperties} role="img"
    onPointerEnter={twirl} onPointerDown={twirl} aria-label={active?'athelenena · 处理中':'athelenena'}>
    <span className="ath-star-tilt"><span ref={star} className="ath-star-spin">
      <img src="/athelenena-star.svg?v=star2" alt="" draggable={false}/>
      <span className="ath-star-eye left"><span/></span>
      <span className="ath-star-eye right"><span/></span>
    </span></span>
  </span>;
}
