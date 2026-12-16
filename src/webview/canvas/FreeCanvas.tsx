import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ReactFlow, Background, Controls, MiniMap, SelectionMode, Handle, Position, NodeResizer, ConnectionMode,
  MarkerType, useNodesState, useEdgesState, type Node, type NodeProps, type Edge,
  type ReactFlowInstance,
} from '@xyflow/react';
import type { CanvasData, CanvasEdge, CanvasNode, NodeSide, MsgCanvasSaved } from '../../shared/types';
import { noteExcerpt, cardColor, moveCards, alignSelection, duplicateSelection, expandSelection, groupSelection, ungroupSelection } from '../../shared/freeCanvas';
import { merge3 } from '../../shared/canvasMerge';
import { useFileContent } from '../hooks/useFileContent';
import { MarkdownRenderer } from '../renderers/MarkdownRenderer';

type Point = { x: number; y: number };
type Add = 'text' | 'group' | 'file' | 'media' | 'link';
const blocks: [Add, string, string][] = [
  ['text', 'text-size', '文本卡片'], ['file', 'file-add', '笔记或文件'], ['media', 'file-media', '图片或媒体'],
  ['link', 'link', '网页链接'], ['group', 'group-by-ref-type', '分组'],
];
const layouts: [Parameters<typeof alignSelection>[2], string][] = [
  ['left','左对齐'], ['center','水平居中'], ['right','右对齐'], ['top','顶对齐'], ['middle','垂直居中'], ['bottom','底对齐'],
  ['row','排成一行'], ['column','排成一列'], ['grid','网格排列'], ['horizontal','水平等距'], ['vertical','垂直等距'],
  ['width','统一宽度'], ['height','统一高度'],
];
const readonlyContext = React.createContext(false);
const shiftContext = React.createContext(false);
function Tool({ icon, title, run, active, disabled }: {
  icon: string; title: string; run: () => void; active?: boolean; disabled?: boolean;
}) {
  return <button type="button" title={title} aria-label={title} aria-pressed={active}
    disabled={disabled} onClick={run}><i className={'codicon codicon-' + icon} /></button>;
}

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
  const locked = React.useContext(readonlyContext);
  const proportional = React.useContext(shiftContext);
  const group = n.type === 'group';
  const file = useFileContent(n.type === 'file' ? n.file : group ? n.background : undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!selected || locked) return;
    const edit = () => n.type === 'file' ? data.open(n.file) : setEditing(true);
    window.addEventListener('free:edit', edit);
    return () => window.removeEventListener('free:edit', edit);
  }, [data, selected, locked, n]);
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
      else if (!locked) setEditing(true);
    }}>
    <NodeResizer keepAspectRatio={proportional} isVisible={selected && !locked} minWidth={70} minHeight={40}
      onResizeEnd={(_, box) => data.resize(n.id, box)} />
    {sides.map(side => <Handle key={side} id={side} position={side} type="source" />)}
    {editing ? <textarea className="nodrag nowheel" autoFocus onFocus={e => e.target.select()} defaultValue={original}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { e.currentTarget.dataset.cancel = '1'; e.currentTarget.blur(); }
        if (e.key === 'Enter' && (group || n.type === 'link' || e.ctrlKey || e.metaKey)) e.currentTarget.blur();
      }}
      onBlur={e => {
        if (!e.target.dataset.cancel && e.target.value !== original) data.edit(n.id, e.target.value);
        setEditing(false);
      }} /> :
      group ? <span className="free-title">{n.label}</span> :
      <div className={selected ? 'free-body nowheel' : 'free-body'}>
        {n.type === 'text' && <MarkdownRenderer content={n.text} />}
        {n.type === 'file' && (file.fileType === 'image' && file.resourceUri
          ? <img src={file.resourceUri} alt={n.file} draggable={false} />
          : <><div className="free-file"><i className="codicon codicon-file-text" />{n.file}</div>
            {file.status === 'error' ? <small>无法读取文件</small> :
              file.fileType === 'video' ? <video src={file.resourceUri} controls className="nodrag" /> :
              file.fileType === 'audio' ? <audio src={file.resourceUri} controls className="nodrag" /> :
              file.fileType === 'markdown' && <MarkdownRenderer content={noteExcerpt(file.content, n.subpath)} baseUri={n.file} />}</>)}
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

  const [locked, setLocked] = useState(false);
  const [snap, setSnap] = useState(false);
  const [shift, setShift] = useState(false);
  const [space, setSpace] = useState(false);
  const [map, setMap] = useState(false);
  const [menu, setMenu] = useState<Point>();
  const [panel, setPanel] = useState<'layout' | 'search' | 'background' | 'help'>();
  const [query, setQuery] = useState('');
  const picking = useRef<{ id: string; background: boolean }>();
  const copied = useRef<{ text: string; data: CanvasData }>();
  const pasting = useRef<Point>();
  const cloning = useRef(false);
  const selected = nodes.filter(n => n.selected);
  const ids = selected.map(n => n.id);
  const selectedEdges = edges.filter(e => e.selected);
  const wires = selectedEdges.map(e => e.id);
  const single = selected.length === 1 ? selected[0].data.card : undefined;
  const edge = !ids.length && wires.length === 1 ? current.current.edges.find(e => e.id === wires[0]) : undefined;
  const hasGroup = selected.some(n => n.data.card.type === 'group');

  function flush() {
    if (pending.current || base.current === current.current) return;
    setFailed(false);
    pending.current = current.current;
    send({ type: 'saveCanvas', canvas: current.current, baseVersion: revision.current, seq: ++seq.current });
  }
  function renderBoard(c: CanvasData, selection?: string[]) {
    current.current = c;
    setNodes(old => {
      const selected = new Set(selection ?? old.filter(n => n.selected).map(n => n.id));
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
    setEdges(old => {
      const kept = new Set(selection ? [] : old.filter(e => e.selected).map(e => e.id));
      return c.edges.map(e => ({ ...flowEdge(e), selected: kept.has(e.id) }));
    });
  }
  function commit(next: CanvasData, selection?: string[]) {
    if (next === current.current) return;
    setPanel(undefined);
    setMenu(undefined);
    undo.current = [...undo.current.slice(-49), current.current];
    redo.current = [];
    renderBoard(next, selection);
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
    const fail = (e: Event) => {
      if (pending.current && (e as CustomEvent<number>).detail === seq.current) {
        pending.current = undefined;
        setFailed(true);
      }
    };
    window.addEventListener('skena:canvasSaveFailed', fail);
    window.addEventListener('skena:canvasSaved', saved);

    return () => {
      window.removeEventListener('skena:canvasSaveFailed', fail);
      window.removeEventListener('skena:canvasSaved', saved);

    };
  }, []);
  function select(next: string[], lines: string[] = []) {
    setNodes(old => old.map(n => ({ ...n, selected: next.includes(n.id) })));
    setEdges(old => old.map(e => ({ ...e, selected: lines.includes(e.id) })));
    onFocus(next[0] ?? null);
    setPanel(undefined);
    setMenu(undefined);
  }
  function history(back: boolean) {
    const next = (back ? undo : redo).current.pop();
    if (!next) return;
    (back ? redo : undo).current.push(current.current);
    renderBoard(next, []);
    flush();
  }
  function at(p?: Point) {
    return flow.current!.screenToFlowPosition(p ?? { x: innerWidth / 2, y: innerHeight / 2 });
  }
  function fit(which?: string[]) {
    void flow.current?.fitView({ nodes: which?.map(id => ({ id })), padding: 0.22, maxZoom: 2, duration: 200 });
  }
  function group() {
    const id = newId();
    commit(groupSelection(current.current, ids, id, '新分组'), [id]);
  }
  function ungroup() {
    const c = current.current;
    const next = ungroupSelection(c, ids);
    const inside = new Set(expandSelection(c, ids));
    commit(next, next.nodes.filter(n => inside.has(n.id)).map(n => n.id));
  }
  function duplicate(dx = 36, dy = 36, chosen = ids) {
    const result = duplicateSelection(current.current, chosen, newId, dx, dy);
    commit(result.canvas, result.ids);
  }
  function remove(chosen = ids) {
    const c = ungroupSelection(current.current, chosen);
    const gone = new Set(chosen);
    commit({ ...c, nodes: c.nodes.filter(n => !gone.has(n.id)), edges: c.edges.filter(e =>
      !gone.has(e.fromNode) && !gone.has(e.toNode) && (chosen.length || !wires.includes(e.id))) }, []);
  }
  function copy(cut = false) {
    const c = current.current;
    const all = expandSelection(c, ids);
    const data = { nodes: c.nodes.filter(n => all.includes(n.id)),
      edges: c.edges.filter(e => all.includes(e.fromNode) && all.includes(e.toNode)) };
    const text = JSON.stringify(data);
    copied.current = { data, text };
    send({ type: 'writeClipboard', text });
    if (cut) remove(all);
  }
  function paste(p: Point) {
    pasting.current = p;
    send({ type: 'requestClipboardRead' });
  }
  function chooseFiles(p: Point, media: boolean, replace?: string) {
    picking.current = replace ? { id: replace, background: single?.type === 'group' } : undefined;
    send({ type: 'freePickFiles', ...p, media });
  }
  function add(type: Add, p: Point, content?: string, source?: { id: string; side: NodeSide }) {
    if (locked) return;
    if (type === 'file' || type === 'media') return chooseFiles(p, type === 'media');
    const c = current.current;
    const body = type === 'group' ? { type, label: '新分组', width: 540, height: 320 } :
      type === 'link' ? { type, url: content ?? 'https://', width: 280, height: 110 } :
        { type, text: content ?? '双击编辑', width: 270, height: 160 };
    const id = newId();
    const node = { ...body, id, x: Math.round(p.x - body.width / 2), y: Math.round(p.y - body.height / 2) };
    const opposite = { left: 'right', right: 'left', bottom: 'top', top: 'bottom' } as const;
    if (source) {
      if (source.side === 'left') node.x -= body.width / 2;
      if (source.side === 'right') node.x += body.width / 2;
      if (source.side === 'top') node.y -= body.height / 2;
      if (source.side === 'bottom') node.y += body.height / 2;
    }
    const edges = source ? [...c.edges, { id: newId(), fromNode: source.id, fromSide: source.side,
      toNode: id, toSide: opposite[source.side] }] : c.edges;
    commit({ ...c, edges, nodes: type === 'group' ? [node, ...c.nodes] : [...c.nodes, node] }, [id]);
    if (type !== 'group' && content === undefined) {
      requestAnimationFrame(() => requestAnimationFrame(() => window.dispatchEvent(new Event('free:edit'))));
    }
  }
  function textAt(text: string, p: Point) {
    if (text.trim()) add(/^https?:\/\/\S+$/i.test(text.trim()) ? 'link' : 'text', p, text);
  }
  function changeEdges(fields: Partial<CanvasEdge>) {
    const c = current.current;
    commit({ ...c, edges: c.edges.map(e => wires.includes(e.id) ? { ...e, ...fields } : e) });
  }
  function colorize(color?: CanvasNode['color']) {
    const c = current.current;
    if (!ids.length) return changeEdges({ color });
    commit({ ...c, nodes: c.nodes.map(n => ids.includes(n.id) ? { ...n, color } : n) });
  }
  function edit() {
    if (single) window.dispatchEvent(new Event('free:edit'));
    if (edge) setLabel(edge);
  }
  function dragPositions(axis: boolean, moved: FlowCard[]) {
    const result = new Map<string, Point>();
    if (!moved.length) return result;
    const first = moved[0].data.card;
    let dx = Math.round(moved[0].position.x - first.x);
    let dy = Math.round(moved[0].position.y - first.y);
    if (axis) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const members = new Set(expandSelection(current.current, moved.map(n => n.id)));
    for (const n of current.current.nodes) {
      if (members.has(n.id)) result.set(n.id, { x: n.x + dx, y: n.y + dy });
    }
    return result;
  }
  function dragStop(event: MouseEvent | React.MouseEvent | TouchEvent, moved: FlowCard[]) {
    if (locked || !moved.length) return;
    const c = current.current;
    const positions = dragPositions(event.shiftKey, moved);
    const first = moved[0].data.card;
    const p = positions.get(first.id);
    if (!p || (p.x === first.x && p.y === first.y)) {
      renderBoard(c);
      return;
    }
    if (cloning.current || event.altKey) return duplicate(p.x - first.x, p.y - first.y, moved.map(n => n.id));
    commit({ ...c, nodes: moveCards(c.nodes, positions) });
  }

  useEffect(() => {
    function files(e: Event) {
      const { files, x, y } = (e as CustomEvent<Point & { files: string[] }>).detail;
      const target = picking.current;
      picking.current = undefined;
      if (locked || !files.length) return;
      if (target) return patch(target.id, target.background ? { background: files[0] } : { file: files[0], subpath: undefined });
      const next = files.map((file, i) => ({
        id: newId(), type: 'file' as const, file, width: 320, height: 240,
        x: Math.round(x - 160 + (i % 3) * 350), y: Math.round(y - 120 + Math.floor(i / 3) * 270),
      }));
      const c = current.current;
      commit({ ...c, nodes: [...c.nodes, ...next] }, next.map(n => n.id));
    }
    function clipboard(e: Event) {
      const p = pasting.current;
      pasting.current = undefined;
      if (!p || locked) return;
      const text = (e as CustomEvent<string>).detail;
      const clip = copied.current;
      if (!clip || clip.text !== text) return textAt(text, p);
      const { nodes } = clip.data;
      const x = (Math.min(...nodes.map(n => n.x)) + Math.max(...nodes.map(n => n.x + n.width))) / 2;
      const y = (Math.min(...nodes.map(n => n.y)) + Math.max(...nodes.map(n => n.y + n.height))) / 2;
      const result = duplicateSelection(clip.data, nodes.map(n => n.id), newId, Math.round(p.x - x), Math.round(p.y - y));
      const c = current.current;
      commit({ ...c, nodes: [...c.nodes, ...result.canvas.nodes.slice(nodes.length)],
        edges: [...c.edges, ...result.canvas.edges.slice(clip.data.edges.length)] }, result.ids);
    }
    function down(e: KeyboardEvent) {
      if (e.isComposing || (e.target as HTMLElement)?.closest?.('textarea,input,[contenteditable=true],.monaco-editor')) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const all = current.current;
      if (e.altKey && k.startsWith('arrow') && single) {
        const side = k.slice(5).replace('up', 'top').replace('down', 'bottom');
        const link = all.edges.find(w => (w.fromNode === single.id && (w.fromSide ?? 'right') === side)
          || (w.toNode === single.id && (w.toSide ?? 'left') === side));
        if (link) {
          const id = link.fromNode === single.id ? link.toNode : link.fromNode;
          select([id]);
          fit([id]);
          e.preventDefault();
        }
        return;
      }
      if (k === 'shift') setShift(true);
      if (k === ' ') setSpace(true);
      if (k === 'escape') return select([]);
      if (ctrl && k === 'a') select(all.nodes.map(n => n.id));
      else if (ctrl && k === 'f') setPanel('search');
      else if (e.shiftKey && (e.code === 'Digit1' || e.code === 'Numpad1' || k === '!')) fit();
      else if (e.shiftKey && (e.code === 'Digit2' || e.code === 'Numpad2' || k === '@') && ids.length) fit(ids);
      else if (ctrl && k === 'c' && ids.length && !window.getSelection()?.toString()) copy();
      else if (locked) return;
      else if (ctrl && k === 'g' && ids.length) e.shiftKey ? ungroup() : group();
      else if (ctrl && k === 'd' && ids.length) duplicate();
      else if (ctrl && k === 'x' && ids.length) copy(true);
      else if (ctrl && k === 'v') paste(at());
      else if (ctrl && (k === 'y' || k === 'z')) history(k === 'z' && !e.shiftKey);
      else if (k === 'enter' && (single || edge)) edit();
      else if (['delete','backspace'].includes(k) && (ids.length || wires.length)) remove();
      else if (k.startsWith('arrow') && ids.length) {
        const step = e.shiftKey ? 10 : 1;
        const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0;
        const dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0;
        const pos = new Map(all.nodes.filter(n => ids.includes(n.id)).map(n => [n.id, { x: n.x + dx, y: n.y + dy }]));
        commit({ ...all, nodes: moveCards(all.nodes, pos) });
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShift(false);
      if (e.key === ' ') setSpace(false);
    };
    const reset = () => { setShift(false); setSpace(false); };
    const create = () => { if (!locked) chooseFiles(at(), false); };
    function adjacent(e: Event) {
      if (locked) return;
      if (!single) return add('text', at());
      const { direction } = (e as CustomEvent<{ direction: 'H' | 'J' | 'K' | 'L' }>).detail;
      const side = ({ H: 'left', J: 'bottom', K: 'top', L: 'right' } as const)[direction];
      const { x, y, width, height } = single;
      add('text', {
        x: side === 'left' ? x - 96 : side === 'right' ? x + width + 96 : x + width / 2,
        y: side === 'top' ? y - 96 : side === 'bottom' ? y + height + 96 : y + height / 2,
      }, undefined, { id: single.id, side });
    }
    window.addEventListener('skena:addTextNodeTrigger', adjacent);
    window.addEventListener('skena:freeFiles', files);
    window.addEventListener('skena:clipboardContent', clipboard);
    window.addEventListener('skena:addNodeTrigger', create);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('skena:addTextNodeTrigger', adjacent);
      window.removeEventListener('skena:freeFiles', files);
      window.removeEventListener('skena:clipboardContent', clipboard);
      window.removeEventListener('skena:addNodeTrigger', create);
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', reset);
    };
  });

  function context(e: React.MouseEvent | MouseEvent, node?: string, line?: string) {
    e.preventDefault();
    if (locked) return;
    if (node && !ids.includes(node)) select([node]);
    if (line && !wires.includes(line)) select([], [line]);
    setPanel(undefined);
    setMenu({ x: e.clientX, y: e.clientY });
  }
  function toggle(name: typeof panel) {
    setMenu(undefined);
    setPanel(panel === name ? undefined : name);
  }
  function searchText(n: CanvasNode) {
    return n.type === 'text' ? n.text : n.type === 'file' ? n.file : n.type === 'group' ? n.label ?? '' : n.type === 'link' ? n.url : '';
  }
  const matches = panel === 'search' ? current.current.nodes.filter(n =>
    searchText(n).toLowerCase().includes(query.toLowerCase())) : [];
  const hasSelection = ids.length + wires.length > 0;
  const mode = edge?.fromEnd === 'arrow' ? edge.toEnd === 'none' ? '反向' : '双向' : edge?.toEnd === 'none' ? '无向' : '单向';

  return <readonlyContext.Provider value={locked}><shiftContext.Provider value={shift}>
    <div className="free-canvas" onDoubleClick={e => {
      if ((e.target as HTMLElement).classList.contains('react-flow__pane')) add('text', at({ x: e.clientX, y: e.clientY }));
    }} onPointerDownCapture={e => {
      if ((e.target as HTMLElement).closest('.react-flow')) { setMenu(undefined); setPanel(undefined); }
    }} onDragOver={e => {
      if (!locked) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
    }} onDrop={e => {
      if (locked) return;
      e.preventDefault();
      const p = at({ x: e.clientX, y: e.clientY });
      const type = blocks.find(([k]) => k === e.dataTransfer.getData('application/x-skena-card'));
      if (type) return add(type[0], p);
      const uris = e.dataTransfer.getData('text/uri-list').split(/\r?\n/).filter(s => s && !s.startsWith('#'));
      if (uris.some(u => u.startsWith('file:'))) {
        picking.current = undefined;
        send({ type: 'freeDropFiles', ...p, uris });
      } else textAt(uris[0] || e.dataTransfer.getData('text/plain'), p);
    }}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={api => { flow.current = api; }}
      onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
      fitView fitViewOptions={{ padding: 0.2, maxZoom: 1.65 }} minZoom={0.03} maxZoom={4}
      elevateNodesOnSelect={false} deleteKeyCode={null} zoomOnDoubleClick={false}
      nodesDraggable={!locked} nodesConnectable={!locked} edgesReconnectable={!locked}
      nodesFocusable={false} edgesFocusable={false}
      selectionOnDrag={!locked} selectionMode={SelectionMode.Full} panOnDrag={locked ? true : [1]}
      multiSelectionKeyCode={['Shift', 'Meta', 'Control']} selectionKeyCode={null}
      panActivationKeyCode="Space" panOnScroll zoomOnScroll={false} zoomActivationKeyCode={['Control','Meta','Space']}
      snapToGrid={snap && !space} snapGrid={[22,22]}
      connectionMode={ConnectionMode.Loose} nodeDragThreshold={0}
      onNodeClick={(_, n) => onFocus(n.id)} onPaneClick={() => onFocus(null)}
      onNodeContextMenu={(e,n) => context(e, n.id)}
      onSelectionContextMenu={e => context(e)}
      onEdgeContextMenu={(e,w) => context(e, undefined, w.id)}
      onPaneContextMenu={e => { select([]); context(e); }}
      onNodeDragStart={e => { cloning.current = e.altKey; }}
      onNodeDrag={(e, _, moved) => {
        // Preview the same spatial containment as the saved board. React Flow has
        // no parent IDs here, so group children do not otherwise follow a drag.
        if (!e.shiftKey && !moved.some(n => n.data.card.type === 'group')) return;
        const preview = dragPositions(e.shiftKey, moved);
        setNodes(old => old.map(n => {
          const p = preview.get(n.id);
          return p ? { ...n, position: p } : n;
        }));
      }}
      onNodeDragStop={(e,n,moved) => dragStop(e, moved.length ? moved : [n])}
      onConnect={link => {
        if (locked) return;
        const c = current.current;
        commit({ ...c, edges: [...c.edges, { id: newId(), fromNode: link.source, toNode: link.target,
          fromSide: link.sourceHandle as NodeSide, toSide: link.targetHandle as NodeSide }] });
      }}
      onConnectEnd={(e, state) => {
        if (locked || state.toNode || !state.fromNode || !state.fromHandle ||
          !(e.target as HTMLElement)?.classList.contains('react-flow__pane')) return;
        const pointer = 'changedTouches' in e ? e.changedTouches[0] : e;
        add('text', at({ x: pointer.clientX, y: pointer.clientY }), undefined,
          { id: state.fromNode.id, side: state.fromHandle.position });
      }}
      onReconnect={(old, link) => {
        if (locked) return;
        const c = current.current;
        commit({ ...c, edges: c.edges.map(w => w.id !== old.id ? w : { ...w,
          fromNode: link.source, toNode: link.target, fromSide: link.sourceHandle as NodeSide,
          toSide: link.targetHandle as NodeSide }) });
      }}
      onEdgeDoubleClick={(_, w) => { if (!locked) setLabel(current.current.edges.find(e => e.id === w.id)); }}>
      <Background gap={22} size={1.05} color="var(--dot)" />
      {map && <MiniMap pannable zoomable nodeColor="var(--muted)" maskColor="#807b922e" />}
      <Controls showInteractive={false} />
    </ReactFlow>
    {failed && <button className="free-label" onClick={flush}>未保存，点击重试</button>}
    <div className="free-nav">
      <Tool icon="search" title="查找卡片 · Ctrl+F" active={panel === 'search'} run={() => toggle('search')} />
      <Tool icon="undo" title="撤销 · Ctrl+Z" disabled={locked || !undo.current.length} run={() => history(true)} />
      <Tool icon="redo" title="重做 · Ctrl+Y" disabled={locked || !redo.current.length} run={() => history(false)} />
      <Tool icon="symbol-array" title="缩放至选区 · Shift+2" disabled={!ids.length} run={() => fit(ids)} />
      <Tool icon="screen-normal" title="恢复 100% 缩放" run={() => void flow.current?.zoomTo(1)} />
      <Tool icon="map" title="小地图" active={map} run={() => setMap(!map)} />
      <Tool icon="table" title="网格吸附" active={snap} run={() => setSnap(!snap)} />
      <Tool icon={locked ? 'lock' : 'unlock'} title={locked ? '恢复编辑' : '只读浏览'} active={locked}
        run={() => { select([]); setLabel(undefined); setLocked(!locked); }} />
      <Tool icon="question" title="操作帮助" active={panel === 'help'} run={() => toggle('help')} />
    </div>
    {!locked && hasSelection && <div className="free-selection">
      <small>{ids.length || wires.length} {ids.length ? '项' : '条线'}</small>
      {(single || edge) && <Tool icon="edit" title={edge ? '编辑连线文字' : '编辑或打开 · Enter'} run={edit} />}
      {!!ids.length && <Tool icon="group-by-ref-type" title="创建分组 · Ctrl+G" run={group} />}
      {hasGroup && <Tool icon="ungroup-by-ref-type" title="解组 · Ctrl+Shift+G" run={ungroup} />}
      {single?.type === 'group' && <Tool icon="file-media" title="分组背景" run={() => toggle('background')} />}
      {single?.type === 'file' && <Tool icon="replace" title="更换文件" run={() => chooseFiles(at(), false, single.id)} />}
      {ids.length > 1 && <Tool icon="layout" title="对齐与排列" active={panel === 'layout'} run={() => toggle('layout')} />}
      {!!ids.length && <Tool icon="copy" title="创建副本 · Ctrl+D" run={() => duplicate()} />}
      {!ids.length && <>
        <button title="切换连线方向" onClick={() => changeEdges(
          mode === '单向' ? { fromEnd: 'arrow', toEnd: 'arrow' } :
          mode === '双向' ? { fromEnd: 'none', toEnd: 'none' } :
          mode === '无向' ? { fromEnd: 'arrow', toEnd: 'none' } : { fromEnd: 'none', toEnd: 'arrow' }
        )}>{mode}</button>
        <Tool icon="clear-all" title="移除文字" run={() => changeEdges({ label: undefined })} />
      </>}
      <div className="free-colors">
        {['默认', '红', '橙', '黄', '绿', '蓝', '紫'].map((name, i) => {
          const color = i ? String(i) as CanvasNode['color'] : undefined;
          return <button key={name} title={name} aria-pressed={!!(single || edge) && (single ?? edge)?.color === color}
            style={{ background: cardColor(color) ?? 'var(--line)' }} onClick={() => colorize(color)} />;
        })}
      </div>
      <Tool icon="trash" title="移除所选 · Delete" run={() => remove()} />
    </div>}
    {panel === 'layout' && ids.length > 1 && <div className="free-popup free-layout">
      {layouts.map(([mode, name]) => <button key={mode} disabled={ids.length < 3 && ['horizontal','vertical'].includes(mode)}
        onClick={() => commit(alignSelection(current.current, ids, mode))}>{name}</button>)}
    </div>}
    {panel === 'background' && single?.type === 'group' && <div className="free-popup">
      <button onClick={() => chooseFiles(at(), true, single.id)}>选择背景图片</button>
      {(['cover','ratio','repeat'] as const).map((v, i) => <button key={v}
        onClick={() => patch(single.id, { backgroundStyle: v })}>{['覆盖','保持比例','重复'][i]}</button>)}
      <button onClick={() => patch(single.id, { background: undefined })}>移除背景</button>
    </div>}
    {panel === 'search' && <div className="free-popup free-search">
      <input autoFocus placeholder="查找文本、文件、分组或网址" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape') setPanel(undefined);
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && matches.length) {
            select([matches[0].id]); fit([matches[0].id]);
          }
        }} />
      {!matches.length && <small>没有匹配的卡片</small>}
      {matches.map(n => <button key={n.id} onClick={() => { select([n.id]); fit([n.id]); }}>
        {searchText(n).slice(0, 80) || '未命名'}</button>)}
    </div>}
    {panel === 'help' && <div className="free-popup free-help">
      <strong>画布操作</strong>
      {['空白左拖框选 · Shift 点选增减','空格拖动平移 · Ctrl 滚轮缩放','Ctrl+G 打组 · Ctrl+Shift+G 解组',
        'Alt 拖动复制 · Shift 拖动锁轴','双击编辑 · 拖动连接点连线','拖线至空白处创建相连卡片',
        'Shift+1 查看全图 · Shift+2 查看选区','方向键微调 · Esc 取消选择'].map(t => <span key={t}>{t}</span>)}
    </div>}
    {menu && <div className="free-popup free-menu" style={{
      left: Math.max(4, Math.min(menu.x, innerWidth - 205)), top: Math.max(4, Math.min(menu.y, innerHeight - 320)),
    }} onClick={() => setMenu(undefined)} onContextMenu={e => e.preventDefault()}>
      {!hasSelection && blocks.map(([k,icon,name]) =>
        <button key={k} onClick={() => add(k, at(menu))}><i className={'codicon codicon-' + icon} />添加{name}</button>)}
      {(single || edge) && <button onClick={edit}>编辑或打开</button>}
      {!!ids.length && <>
        <button onClick={group}>创建分组 <small>Ctrl+G</small></button>
        {hasGroup && <button onClick={ungroup}>解组 <small>Ctrl+Shift+G</small></button>}
        {ids.length > 1 && <button onClick={() => toggle('layout')}>对齐与排列</button>}
        <button onClick={() => fit(ids)}>缩放至选区</button>
        <button onClick={() => copy()}>复制 <small>Ctrl+C</small></button>
        <button onClick={() => copy(true)}>剪切 <small>Ctrl+X</small></button>
        <button onClick={() => duplicate()}>创建副本 <small>Ctrl+D</small></button>
      </>}
      <button onClick={() => paste(at(menu))}>粘贴 <small>Ctrl+V</small></button>
      {hasSelection && <button onClick={() => remove()}>移除所选</button>}
    </div>}
    {!locked && <div className="free-tools">
      {blocks.map(([type,icon,name]) =>
        <button key={type} title={'添加' + name + ' · 可拖出'} draggable
          onDragStart={e => { e.dataTransfer.setData('application/x-skena-card', type); e.dataTransfer.effectAllowed = 'copy'; }}
          onClick={() => type === 'group' && ids.length ? group() : add(type, at())}>
          <i className={'codicon codicon-' + icon} />
        </button>)}
    </div>}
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
  </div></shiftContext.Provider></readonlyContext.Provider>;
}
