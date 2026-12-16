import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ReactFlow, Background, Controls, Handle, Position, NodeResizer, ConnectionMode,
  MarkerType, useNodesState, useEdgesState, type Node, type NodeProps, type Edge,
  type ReactFlowInstance,
} from '@xyflow/react';
import type { CanvasData, CanvasEdge, CanvasNode, NodeSide, MsgCanvasSaved } from '../../shared/types';
import { cardColor, moveCards } from '../../shared/freeCanvas';
import { merge3 } from '../../shared/canvasMerge';
import { useFileContent } from '../hooks/useFileContent';
import { MarkdownRenderer } from '../renderers/MarkdownRenderer';

type Props = {
  canvas: CanvasData;
  version?: number;
  send: (message: unknown) => void;
  onFocus: (id: string | null) => void;
};
type CardData = {
  card: CanvasNode;
  edit: (id: string, value: string) => void;
  resize: (id: string, box: { x: number; y: number; width: number; height: number }) => void;
  open: (uri: string) => void;
};
type FlowCard = Node<CardData>;
const sides = [Position.Left, Position.Top, Position.Right, Position.Bottom];
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

function Card({ data, selected }: NodeProps<FlowCard>) {
  const n = data.card;
  const group = n.type === 'group';
  const file = useFileContent(n.type === 'file' ? n.file : group ? n.background : undefined);
  const [editing, setEditing] = useState(false);
  const original = n.type === 'text' ? n.text : group ? n.label : n.type === 'link' ? n.url : '';
  const accent = cardColor(n.color);
  const style = {
    '--accent': accent ?? 'var(--line)',
    backgroundImage: group && file.resourceUri ? 'url("' + file.resourceUri + '")' : undefined,
    backgroundSize: group && n.backgroundStyle === 'ratio' ? 'contain' : group && n.backgroundStyle === 'repeat' ? 'auto' : 'cover',
    backgroundRepeat: group && n.backgroundStyle === 'repeat' ? 'repeat' : 'no-repeat',
  } as React.CSSProperties;
  return <div className={'free-card' + (group ? ' free-group' : '') + (accent ? ' tinted' : '')}
    style={style} onDoubleClick={e => {
      e.stopPropagation();
      if (n.type === 'file') data.open(n.file);
      else setEditing(true);
    }}>
    <NodeResizer isVisible={selected} minWidth={70} minHeight={40}
      onResizeEnd={(_, box) => data.resize(n.id, box)} />
    {sides.map(side => <Handle key={side} id={side} position={side} type="source" />)}
    {editing ? <textarea className="nodrag nowheel" autoFocus defaultValue={original}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { e.currentTarget.dataset.cancel = '1'; e.currentTarget.blur(); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.blur();
      }}
      onBlur={e => {
        if (!e.target.dataset.cancel && e.target.value !== original) data.edit(n.id, e.target.value);
        setEditing(false);
      }} /> :
      group ? <span className="free-title">{n.label}</span> :
      <div className="free-body nowheel">
        {n.type === 'text' && <MarkdownRenderer content={n.text} />}
        {n.type === 'file' && (file.fileType === 'image' && file.resourceUri
          ? <img src={file.resourceUri} alt={n.file} draggable={false} />
          : <><div className="free-file"><i className="codicon codicon-file-text" />{n.file}</div>
            {file.status === 'error' ? <small>无法读取文件</small> :
              file.fileType === 'markdown' && <MarkdownRenderer content={file.content} baseUri={n.file} />}</>)}
        {n.type === 'link' && <div className="free-link"><i className="codicon codicon-link" />
          {/^https?:\/\//i.test(n.url) ? <a className="nodrag" href={n.url}>{n.url}</a> : n.url}</div>}
      </div>}
  </div>;
}
const nodeTypes = { card: Card };

function flowEdge(e: CanvasEdge): Edge {
  const color = cardColor(e.color) ?? 'var(--wire)';
  const arrow = { type: MarkerType.ArrowClosed, color, width: 15, height: 15 };
  return {
    id: e.id, source: e.fromNode, target: e.toNode,
    sourceHandle: e.fromSide ?? 'right', targetHandle: e.toSide ?? 'left',
    markerStart: e.fromEnd === 'arrow' ? arrow : undefined,
    markerEnd: e.toEnd === 'none' ? undefined : arrow,
    style: { stroke: color, strokeWidth: 1.8 },
    label: e.label, labelStyle: { fill: 'var(--ink)', fontSize: 13 },
    labelBgStyle: { fill: 'var(--paper)' }, labelBgPadding: [7, 4], labelBgBorderRadius: 5,
  };
}

// Keep transient selection, zoom and React Flow measurements out of JSON.
// Only one save may be in flight; edits made meanwhile use its acknowledged version.
export function FreeCanvas({ canvas, version, send, onFocus }: Props) {
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowCard>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const flow = useRef<ReactFlowInstance<FlowCard, Edge>>();
  const current = useRef(canvas);
  const base = useRef(canvas);
  const revision = useRef(version);
  const seq = useRef(0);
  const pending = useRef<CanvasData>();
  const undo = useRef<CanvasData[]>([]);
  const redo = useRef<CanvasData[]>([]);
  const [failed, setFailed] = useState(false);
  const [label, setLabel] = useState<CanvasEdge>();

  function flush() {
    if (pending.current || base.current === current.current) return;
    setFailed(false);
    pending.current = current.current;
    send({ type: 'saveCanvas', canvas: current.current, baseVersion: revision.current, seq: ++seq.current });
  }
  function renderBoard(c: CanvasData) {
    current.current = c;
    setNodes(old => {
      const selected = new Set(old.filter(n => n.selected).map(n => n.id));
      return c.nodes.map(card => ({
        id: card.id, type: 'card', position: { x: card.x, y: card.y },
        selected: selected.has(card.id), width: card.width, height: card.height,
        zIndex: card.type === 'group' ? -1 : 1,
        data: {
          card, open: uri => send({ type: 'openFile', uri }),
          resize: (id, { x, y, width, height }) => patch(id, { x, y, width, height }),
          edit: (id, value) => patch(id, card.type === 'group' ? { label: value } :
            card.type === 'link' ? { url: value } : { text: value }),
        },
      }));
    });
    setEdges(c.edges.map(flowEdge));
  }
  function commit(next: CanvasData) {
    undo.current = [...undo.current.slice(-49), current.current];
    redo.current = [];
    renderBoard(next);
    flush();
  }
  function patch(id: string, fields: Partial<CanvasNode>) {
    const c = current.current;
    commit({ ...c, nodes: c.nodes.map(n => n.id === id ? { ...n, ...fields } as CanvasNode : n) });
  }
  useLayoutEffect(() => {
    const next = base.current === current.current ? canvas : merge3(base.current, current.current, canvas).canvas;
    revision.current = version;
    pending.current = undefined;
    base.current = canvas;
    undo.current = [];
    redo.current = [];
    renderBoard(next);
    flush();
  }, [canvas, version]);

  useEffect(() => {
    const saved = (e: Event) => {
      const msg = (e as CustomEvent<MsgCanvasSaved>).detail;
      if (!pending.current || msg.seq !== seq.current) return;
      revision.current = msg.version;
      base.current = pending.current;
      pending.current = undefined;
      flush();
    };
    const history = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !['z', 'y'].includes(e.key.toLowerCase()) ||
        (e.target as HTMLElement).closest('textarea,input,[contenteditable=true]')) return;
      e.preventDefault();
      const back = !e.shiftKey && e.key.toLowerCase() === 'z';
      const next = (back ? undo : redo).current.pop();
      if (next) {
        (back ? redo : undo).current.push(current.current);
        renderBoard(next);
        flush();
      }
    };
    const fail = (e: Event) => {
      if (pending.current && (e as CustomEvent<number>).detail === seq.current) {
        pending.current = undefined;
        setFailed(true);
      }
    };
    window.addEventListener('skena:canvasSaveFailed', fail);
    window.addEventListener('skena:canvasSaved', saved);
    window.addEventListener('keydown', history);
    return () => {
      window.removeEventListener('skena:canvasSaveFailed', fail);
      window.removeEventListener('skena:canvasSaved', saved);
      window.removeEventListener('keydown', history);
    };
  }, []);

  function add(type: 'text' | 'group' | 'link', x: number, y: number) {
    const p = flow.current?.screenToFlowPosition({ x, y });
    if (!p) return;
    const c = current.current;
    const body = type === 'group' ? { type, label: '新分组', width: 540, height: 320 } :
      type === 'link' ? { type, url: 'https://', width: 280, height: 110 } :
        { type, text: '双击编辑', width: 270, height: 160 };
    const node = { ...body, id: newId(), x: Math.round(p.x - body.width / 2), y: Math.round(p.y - body.height / 2) };
    commit({ ...c, nodes: type === 'group' ? [node, ...c.nodes] : [...c.nodes, node] });
  }
  const selected = nodes.filter(n => n.selected);
  const selectedEdges = edges.filter(e => e.selected);
  const target = selected.length === 1 && !selectedEdges.length ? selected[0].data.card :
    !selected.length && selectedEdges.length === 1 ? current.current.edges.find(e => e.id === selectedEdges[0].id) : undefined;
  return <div className="free-canvas" onDoubleClick={e => {
    if ((e.target as HTMLElement).classList.contains('react-flow__pane')) add('text', e.clientX, e.clientY);
  }}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={api => { flow.current = api; }}
      onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
      fitView fitViewOptions={{ padding: 0.18, maxZoom: 1.65 }} minZoom={0.1} maxZoom={4}
      elevateNodesOnSelect={false} deleteKeyCode={['Backspace', 'Delete']} zoomOnDoubleClick={false}
      connectionMode={ConnectionMode.Loose} nodeDragThreshold={0}
      onNodeClick={(_, n) => onFocus(n.id)} onPaneClick={() => onFocus(null)}
      onNodeDragStop={(_, n, moved) => {
        const c = current.current;
        const positions = new Map([...moved, n].map(item => [item.id, item.position]));
        commit({ ...c, nodes: moveCards(c.nodes, positions) });
      }}
      onConnect={link => {
        const c = current.current;
        commit({ ...c, edges: [...c.edges, { id: newId(), fromNode: link.source, toNode: link.target,
          fromSide: link.sourceHandle as NodeSide, toSide: link.targetHandle as NodeSide }] });
      }}
      onEdgeDoubleClick={(_, edge) => setLabel(current.current.edges.find(e => e.id === edge.id))}
      onDelete={removed => {
        const c = current.current;
        const ids = new Set(removed.nodes.map(n => n.id));
        const wires = new Set(removed.edges.map(e => e.id));
        commit({ ...c, nodes: c.nodes.filter(n => !ids.has(n.id)),
          edges: c.edges.filter(e => !ids.has(e.fromNode) && !ids.has(e.toNode) && !wires.has(e.id)) });
      }}>
      <Background gap={22} size={1.05} color="var(--dot)" />
      <Controls showInteractive={false} />
    </ReactFlow>
    {failed && <button className="free-label" onClick={flush}>未保存，点击重试</button>}
    {target && <div className="free-colors">
      {(['默认', '红', '橙', '黄', '绿', '蓝', '紫']).map((name, index) => {
        const color = index ? String(index) as CanvasNode['color'] : undefined;
        return <button key={name} title={name} aria-pressed={target.color === color}
          style={{ background: cardColor(color) ?? 'var(--line)' }}
          onClick={() => {
            const c = current.current;
            if ('fromNode' in target) commit({ ...c, edges: c.edges.map(e => e.id === target.id ? { ...e, color } : e) });
            else patch(target.id, { color });
          }} />;
      })}
    </div>}
    <div className="free-tools">
      {(['text', 'group', 'link'] as const).map((type, i) =>
        <button key={type} title={['添加文本卡片', '添加分组', '添加链接'][i]}
          onClick={() => add(type, innerWidth / 2, innerHeight / 2)}>
          <i className={'codicon codicon-' + ['text-size', 'group-by-ref-type', 'link'][i]} />
        </button>)}
    </div>
    {label && <input className="free-label" aria-label="连线文字" autoFocus defaultValue={label.label}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { e.currentTarget.dataset.cancel = '1'; e.currentTarget.blur(); }
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={e => {
        if (e.target.dataset.cancel || e.target.value === (label.label ?? '')) { setLabel(undefined); return; }
        const c = current.current;
        commit({ ...c, edges: c.edges.map(w => w.id === label.id ? { ...w, label: e.target.value } : w) });
        setLabel(undefined);
      }} />}
  </div>;
}
