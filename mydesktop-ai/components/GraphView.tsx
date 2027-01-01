
import React, { useEffect, useRef, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { linkedIds } from './KnowledgeLibrary';
import { Note } from '../types';

interface GraphViewProps {
  notes: Note[];
  zh?: boolean;
  onNoteSelect: (id: string) => void;
}

export const GraphView: React.FC<GraphViewProps> = ({ notes, onNoteSelect, zh = true }) => {
  const svgRef = useRef<SVGSVGElement>(null);


  const [linkedOnly,setLinkedOnly] = useState(false);
  const open = useRef(onNoteSelect);
  useEffect(() => { open.current = onNoteSelect; }, [onNoteSelect]);
  const {edges,connected} = useMemo(() => {
    const edges: {source:string; target:string}[] = [];
    const connected = new Set<string>();
    for (const note of notes) {
      for (const target of linkedIds(note,notes)) {
        connected.add(note.id);
        connected.add(target);
        edges.push({source:note.id,target});
      }
    }
    return {edges,connected};
  }, [notes]);
  const shown = useMemo(() => linkedOnly ? notes.filter(n=>connected.has(n.id)) : notes, [notes,connected,linkedOnly]);

  useEffect(() => {
    if (!svgRef.current) return;

    let width = svgRef.current.parentElement?.clientWidth || 800;
    let height = svgRef.current.parentElement?.clientHeight || 600;

    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', [0, 0, width, height]);

    svg.selectAll("*").remove();
    if (!shown.length) return;
    let moved = false;

    // Container for zooming
    const gContainer = svg.append("g");

    // Enable zooming and panning
    const zoom = d3.zoom()
      .scaleExtent([0.1, 8])
      .on("zoom", (event) => {
        if (event.sourceEvent) moved = true;
        gContainer.attr("transform", event.transform);
      });

    svg.call(zoom as any);

    // D3 mutates the topology during layout. Keep the original edges immutable.
    const links = edges.map(e => ({...e}));
    const nodes = shown.map(n => ({id:n.id, title:n.title || (zh?'未命名笔记':'Untitled')}));

    const simulation = d3.forceSimulation(nodes as any)
      .force("link", d3.forceLink(links).id((d: any) => d.id).distance(150))
      .force("charge", d3.forceManyBody().strength(-220))
      .force("avoid", d3.forceCollide(55))
      .force("x", d3.forceX(width / 2).strength(0.09))
      .force("y", d3.forceY(height / 2).strength(0.09));

    const link = gContainer.append("g")
      .attr("stroke", "#8b80c6")
      .attr("stroke-opacity", 0.6)
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke-width", 1.5);

    const node = gContainer.append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("class", "cursor-pointer")
      .call(drag(simulation) as any)
      .attr("role","button")
      .attr("aria-label", d=>d.title)
      .attr("tabindex",0)
      .on("keydown",(event,d)=>{
        if (event.key==='Enter'||event.key===' ') { event.preventDefault(); open.current(d.id); }
      })
      .on("click", (event, d) => open.current(d.id));
    node.append("title").text(d=>d.title);
    node.append("circle")
      .attr("r", d=>connected.has(d.id)?8:6)
      .attr("fill", d=>connected.has(d.id)?'#6652c9':'#95a2bd')
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 2);
    node.append("text")
      .text(d => d.title.length>19?d.title.slice(0,18)+'…':d.title)
      .attr("text-anchor","middle")
      .attr("y", 27)
      .attr("fill", "#343859")
      .attr("stroke","#fff").attr("stroke-width",4).attr("paint-order","stroke")
      .style("font-size", "13px")
      .style("font-weight", "550");

    simulation.on("tick", () => {
      link
        .attr("x1", (d: any) => d.source.x)
        .attr("y1", (d: any) => d.source.y)
        .attr("x2", (d: any) => d.target.x)
        .attr("y2", (d: any) => d.target.y);

      node.attr("transform", (d: any) => `translate(${d.x},${d.y})`);
    });

    function drag(simulation: any) {
      return d3.drag()
        .on("start", (event: any) => {
          moved = true;
          if (!event.active) simulation.alphaTarget(0.3).restart();
          event.subject.fx = event.subject.x;
          event.subject.fy = event.subject.y;
        })
        .on("drag", (event: any) => {
          event.subject.fx = event.x;
          event.subject.fy = event.y;
        })
        .on("end", (event: any) => {
          if (!event.active) simulation.alphaTarget(0);
          event.subject.fx = null;
          event.subject.fy = null;
        });
    }

    const fit = () => {
      const box = gContainer.node()?.getBBox();
      if (!box || !box.width || !box.height) return;
      const scale = Math.max(.1,Math.min(1,(width-44)/box.width,(height-86)/box.height));
      const transform = d3.zoomIdentity.translate(width/2,height/2+16)
        .scale(scale).translate(-box.x-box.width/2,-box.y-box.height/2);
      svg.call(zoom.transform as any,transform);
    };
    simulation.on("end",()=>{ if (!moved) fit(); });
    svg.on("dblclick.zoom", fit);
    const observer = new ResizeObserver(()=>{
      const w=svgRef.current?.parentElement?.clientWidth, h=svgRef.current?.parentElement?.clientHeight;
      if(w&&h){
        svg.attr("viewBox",[0,0,w,h]).attr("width",w).attr("height",h);
        if(w===width&&h===height)return;
        width=w; height=h;
        if(!moved)fit();
      }
    });
    observer.observe(svgRef.current.parentElement!);
    return () => {
      observer.disconnect();
      simulation.stop();
      svg.on(".zoom",null);
    };
  }, [shown,edges,connected,zh]);

  return (
    <section aria-label={zh?'笔记关系图':'Note graph'} className="note-graph">
      <header>
        <label><input type="checkbox" checked={linkedOnly} onChange={e=>setLinkedOnly(e.target.checked)}/>
          {zh?'只看有关联的笔记':'Linked notes only'}</label>
        <span>{zh?'点击打开笔记 · 拖动平移 · 滚轮缩放 · 双击复位':'Click to open · Drag to pan · Scroll to zoom · Double click to fit'}</span>
      </header>
      {!shown.length&&<p>{zh?'在笔记中输入 [[已有笔记标题]] 即可建立链接。':'Use [[Note title]] to link an existing note.'}</p>}
      <svg ref={svgRef} className="cursor-grab active:cursor-grabbing"></svg>
    </section>
  );
};
