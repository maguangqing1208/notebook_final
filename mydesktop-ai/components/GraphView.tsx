
import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { Note } from '../types';

interface GraphViewProps {
  notes: Note[];
  onNoteSelect: (id: string) => void;
}

export const GraphView: React.FC<GraphViewProps> = ({ notes, onNoteSelect }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || notes.length === 0) return;

    const width = svgRef.current.parentElement?.clientWidth || 800;
    const height = svgRef.current.parentElement?.clientHeight || 600;

    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', [0, 0, width, height]);

    svg.selectAll("*").remove();

    // Container for zooming
    const gContainer = svg.append("g");

    // Enable zooming and panning
    const zoom = d3.zoom()
      .scaleExtent([0.1, 8])
      .on("zoom", (event) => {
        gContainer.attr("transform", event.transform);
      });

    svg.call(zoom as any);

    // Prepare links based on [[Note Title]] or data-note-title="..." syntax
    const links: any[] = [];
    const nodes = notes.map(n => ({ id: n.id, title: n.title }));

    notes.forEach(note => {
      // 1. Regex to match new HTML link format: data-note-title="Target Title"
      const htmlRegex = /data-note-title="([^"]+)"/g;
      let match;
      while ((match = htmlRegex.exec(note.content)) !== null) {
          const targetTitle = match[1];
          const targetNote = notes.find(n => n.title === targetTitle);
          if (targetNote && !links.find(l => l.source === note.id && l.target === targetNote.id)) {
            links.push({ source: note.id, target: targetNote.id });
          }
      }

      // 2. Regex to match legacy wiki link format: [[Target Title]] or [[Target|Alias]]
      const wikiRegex = /\[\[(.*?)\]\]/g;
      while ((match = wikiRegex.exec(note.content)) !== null) {
          // Remove [[ and ]]
          const content = match[1];
          // Split by | to handle aliases (Target|Alias) -> Take Target
          const targetTitle = content.split('|')[0];
          
          const targetNote = notes.find(n => n.title === targetTitle);
          if (targetNote && !links.find(l => l.source === note.id && l.target === targetNote.id)) {
            links.push({ source: note.id, target: targetNote.id });
          }
      }
    });

    const simulation = d3.forceSimulation(nodes as any)
      .force("link", d3.forceLink(links).id((d: any) => d.id).distance(150))
      .force("charge", d3.forceManyBody().strength(-400))
      .force("center", d3.forceCenter(width / 2, height / 2));

    const link = gContainer.append("g")
      .attr("stroke", "#475569")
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
      .on("click", (event, d: any) => onNoteSelect(d.id));

    node.append("circle")
      .attr("r", 10)
      .attr("fill", "#6366f1")
      .attr("stroke", "#1e293b")
      .attr("stroke-width", 2)
      .attr("filter", "drop-shadow(0 2px 4px rgba(0,0,0,0.5))");

    node.append("text")
      .text((d: any) => d.title)
      .attr("x", 16)
      .attr("y", 5)
      .attr("fill", "#f8fafc")
      .style("font-size", "11px")
      .style("font-weight", "600")
      .style("pointer-events", "none")
      .style("text-shadow", "0 2px 4px rgba(0,0,0,0.8)");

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

    // Centering shortcut
    svg.on("dblclick.zoom", () => {
      svg.transition().duration(750).call(zoom.transform as any, d3.zoomIdentity);
    });

  }, [notes, onNoteSelect]);

  return (
    <div className="w-full h-full bg-slate-950 rounded-3xl border border-slate-900 overflow-hidden relative group">
      <div className="absolute top-4 left-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800 text-[10px] text-slate-400 font-bold">
          Scroll to Zoom • Drag to Pan • Double-click to Reset
        </span>
      </div>
      <svg ref={svgRef} className="cursor-grab active:cursor-grabbing"></svg>
    </div>
  );
};
