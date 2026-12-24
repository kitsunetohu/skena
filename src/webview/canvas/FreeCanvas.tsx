import { CanvasIcon } from './CanvasIcon';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ReactFlow, Background, Controls, MiniMap, SelectionMode, Handle, Position, NodeResizer, ConnectionMode,
  MarkerType, useNodesState, useEdgesState, type Node, type NodeProps, type Edge,
  type ReactFlowInstance,
} from '@xyflow/react';
import type { CanvasData, CanvasEdge, CanvasNode, NodeSide, MsgCanvasSaved } from '../../shared/types';
import { searchCards, noteExcerpt, cardColor, moveCards, alignSelection, duplicateSelection, expandSelection, groupSelection, ungroupSelection } from '../../shared/freeCanvas';
import { annotation, annotate, updateNote } from '../../shared/annotations';
import { mergeFree } from '../../shared/freeMerge';
import { useFileContent } from '../hooks/useFileContent';
import { MarkdownRenderer } from '../renderers/MarkdownRenderer';

type Point = { x: number; y: number };
type Add = 'text' | 'group' | 'file' | 'media' | 'link';
const blocks: [Add, string, string][] = [
  ['text', 'text-size', '文本卡片'], ['file', 'file-add', '笔记或文件'], ['media', 'file-media', '图片或媒体'],
  ['link', 'link', '网页链接'], ['group', 'group-by-ref-type', '分组'],
];
type Layout = Parameters<typeof alignSelection>[2];
const alignment: [Layout, string][] = [
  ['left', '靠左'], ['center', '左右居中'], ['right', '靠右'],
  ['top', '靠上'], ['middle', '上下居中'], ['bottom', '靠下'],
];
const arrangement: [Layout, string][] = [
  ['row', '横排'], ['column', '竖排'], ['grid', '网格'],
];
const spacing: [Layout, string][] = [
  ['horizontal', '水平等距'], ['vertical', '垂直等距'], ['width', '统一宽度'], ['height', '统一高度'],
];

// Each glyph shows the result of the command. Rotate the geometry, never the label.
function LayoutIcon({ mode }: { mode: Layout | 'group' | 'ungroup' }) {
  const vertical = ['top', 'middle', 'bottom', 'column', 'vertical', 'height'].includes(mode);
  const guide = ['left', 'top'].includes(mode) ? 3 : ['right', 'bottom'].includes(mode) ? 21 : 12;
  const rect = (x: number, y: number, w: number, h: number) =>
    <rect key={x + ',' + y} x={x} y={y} width={w} height={h} rx="1.2" />;
  let shapes: React.ReactNode;
  switch (mode) {
    case 'group': case 'ungroup':
      shapes = <><rect x="2" y="3" width="20" height="18" rx="3" fill="none" stroke="currentColor"
        strokeWidth="1.6" strokeDasharray={mode === 'group' ? '3 2' : '6 8'} />
        {rect(5, 7, 6, 8)}{rect(13, 10, 6, 7)}</>;
      break;
    case 'grid':
      shapes = [3, 13].flatMap(x => [3, 13].map(y => rect(x, y, 8, 8)));
      break;
    case 'row': case 'column':
      shapes = [2, 9.5, 17].map(x => rect(x, 6, 5, 12));
      break;
    case 'horizontal': case 'vertical':
      shapes = <>{rect(1, 5, 3, 14)}{rect(10, 5, 4, 14)}{rect(20, 5, 3, 14)}
        <path d="M5 12h4m6 0h4" stroke="var(--violet)" strokeWidth="2" /></>;
      break;
    case 'width': case 'height':
      shapes = <>{rect(3, 5, 18, 5)}{rect(3, 14, 18, 5)}</>;
      break;
    default:
      shapes = <>{[13, 8, 16].map((w, i) =>
        rect(guide === 3 ? 5 : guide === 21 ? 19 - w : 12 - w / 2, 3 + 7 * i, w, 4))}
        <path d={'M' + guide + ' 1v22'} stroke="var(--violet)" strokeWidth="1.8" /></>;
  }
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <g transform={vertical ? 'matrix(0 1 1 0 0 0)' : undefined}>{shapes}</g>
  </svg>;
}

function LayoutMenu({ align, count, apply }: { align: boolean; count: number; apply: (mode: Layout) => void }) {
  const button = ([mode, name]: [Layout, string]) =>
    <button key={mode} onClick={() => apply(mode)}><LayoutIcon mode={mode} />{name}</button>;
  return <div className="free-popup free-layout" role="group" aria-label={align ? '对齐' : '排列'}>
    <div className="free-diagrams">{(align ? alignment : arrangement).map(button)}</div>
    {!align && <details>
      <summary>{count > 2 ? '间距与尺寸' : '统一尺寸'}</summary>
      <div className="free-spacing">{spacing.slice(count > 2 ? 0 : 2).map(button)}</div>
    </details>}
  </div>;
}


const readonlyContext = React.createContext(false);
const shiftContext = React.createContext(false);
function Tool({ icon, title, run, active, disabled }: {
  icon: string; title: string; run: () => void; active?: boolean; disabled?: boolean;
}) {
  return <button type="button" title={title} aria-label={title} aria-pressed={active}
    disabled={disabled} onClick={run}><CanvasIcon name={icon} /></button>;
}

type Props = {
  themeControl?: React.ReactNode;
  canvas: CanvasData;
  localFiles?: boolean;
  readOnly?: boolean;
  version?: number;
  onSync?: (status: string) => void;
  documentMode?: boolean;
  send: (message: unknown) => void;
  onFocus: (id: string | null) => void;
};
type CardData = {
  card: CanvasNode;
  allowLinks: boolean;
  edit: (id: string, value: string) => void;
  resize: (id: string, box: { x: number; y: number; width: number; height: number }) => void;
  open: (uri: string) => void;
};
type FlowCard = Node<CardData>;
const sides = [Position.Left, Position.Top, Position.Right, Position.Bottom];
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)),
  byte => byte.toString(16).padStart(2, '0')).join('');

function Card({ data, selected }: NodeProps<FlowCard>) {
  const n = data.card;
  const locked = React.useContext(readonlyContext);
  const proportional = React.useContext(shiftContext);
  const group = n.type === 'group';
  const reference = n.type === 'file' ? n.file : group && typeof n.background === 'string' ? n.background : undefined;
  const file = useFileContent(reference, group || /\.(svg|png|jpe?g|gif|webp)$/i.test(reference ?? ''));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!selected || locked) return;
    const edit = () => n.type === 'file' && data.allowLinks ? data.open(n.file) : setEditing(true);
    window.addEventListener('free:edit', edit);
    return () => window.removeEventListener('free:edit', edit);
  }, [data, selected, locked, n]);
  const original = n.type === 'text' ? n.text : group ? n.label : n.type === 'link' ? n.url : n.type === 'file' ? n.file : '';
  const accent = cardColor(n.color);
  const pendingNote = n.color === '3' && annotation(n)?.resolved === false;
  const style = {
    '--accent': accent ?? 'var(--line)',
    backgroundImage: group && file.resourceUri ? 'url("' + file.resourceUri + '")' : undefined,
    backgroundSize: group && n.backgroundStyle === 'ratio' ? 'contain' : group && n.backgroundStyle === 'repeat' ? 'auto' : 'cover',
    backgroundRepeat: group && n.backgroundStyle === 'repeat' ? 'repeat' : 'no-repeat',
  } as React.CSSProperties;
  return <div className={'free-card' + (group ? ' free-group' : '') + (accent ? ' tinted' : '') + (pendingNote ? ' pending-note' : '')}
    style={style} onDoubleClick={e => {
      e.stopPropagation();
      if (n.type === 'file' && data.allowLinks) data.open(n.file);
      else if (!locked) setEditing(true);
    }}>
    <NodeResizer keepAspectRatio={proportional} isVisible={selected && !locked} minWidth={70} minHeight={40}
      onResizeEnd={(_, box) => data.resize(n.id, box)} />
    {sides.map(side => <Handle key={side} id={side} position={side} type="source"
      isConnectableStart={selected && !locked} />)}
    {editing ? <textarea className="nodrag nowheel" autoFocus onFocus={e => e.target.select()} defaultValue={original}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { e.currentTarget.dataset.cancel = '1'; e.currentTarget.blur(); }
        if (e.key === 'Enter' && (group || n.type === 'link' || n.type === 'file' || e.ctrlKey || e.metaKey)) e.currentTarget.blur();
      }}
      onBlur={e => {
        if (!e.target.dataset.cancel && e.target.value !== original) data.edit(n.id, e.target.value);
        setEditing(false);
      }} /> :
      group ? <span className="free-title">{n.label}</span> :
      <div className={selected ? 'free-body nowheel' : 'free-body'}>
        {n.type === 'text' && <MarkdownRenderer content={n.text} canvasImages />}
        {n.type === 'file' && (file.fileType === 'image' && file.resourceUri
          ? <img src={file.resourceUri} alt={n.file} draggable={false} />
          : <><div className="free-file"><CanvasIcon name="file-text" />{n.file}</div>
            {file.status === 'error' ? <small>无法读取文件</small> :
              file.fileType === 'video' ? <video src={file.resourceUri} controls className="nodrag" /> :
              file.fileType === 'audio' ? <audio src={file.resourceUri} controls className="nodrag" /> :
              file.fileType === 'markdown' && <MarkdownRenderer content={noteExcerpt(file.content, n.subpath)} baseUri={n.file} />}</>)}
        {n.type === 'link' && <div className="free-link"><CanvasIcon name="link" />
          {data.allowLinks && /^https?:\/\//i.test(n.url) ? <a className="nodrag" href={n.url}>{n.url}</a> : n.url}</div>}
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
export function FreeCanvas({ themeControl, canvas, version, send, onFocus, onSync, documentMode = false, localFiles = true, readOnly = false }: Props) {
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
  const [status, setStatus] = useState('已保存');
  const conflict = useRef(false);
  const waiting = useRef(false);
  const [confirmReload, setConfirmReload] = useState(false);
  function report(text: string) {
    setStatus(text);
    onSync?.(text);
  }
  const [failed, setFailed] = useState(false);
  const [label, setLabel] = useState<CanvasEdge>();

  const [browse, setLocked] = useState(false);
  const locked = readOnly || browse;
  const [snap, setSnap] = useState(false);
  const [shift, setShift] = useState(false);
  const [space, setSpace] = useState(false);
  const [map, setMap] = useState(false);
  const [menu, setMenu] = useState<Point>();
  const [panel, setPanel] = useState<'note' | 'align' | 'layout' | 'view' | 'color' | 'more' | 'search' | 'background' | 'help'>();
  const tools = localFiles ? blocks : blocks.filter(([type]) => type !== 'file' && type !== 'media');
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
  const note = annotation(single);
  const noteAction = single && (note
    ? <button onClick={() => commit(updateNote(current.current, note.id, !note.resolved))}>
      {note.resolved ? '重新打开' : '标记完成'}</button>
    : <button aria-expanded={panel === 'note'} title="给 Agent 留批注" onClick={() => toggle('note')}>
      <CanvasIcon name="comment" />批注</button>);
  const draft = useRef<HTMLTextAreaElement>(null);
  function addNote() {
    const body = draft.current?.value.trim();
    if (!single || !body || locked) return;
    const id = newId();
    commit(annotate(current.current, single, body, id, newId()), [id]);
    requestAnimationFrame(() => fit([single.id, id]));
  }
  const edge = !ids.length && wires.length === 1 ? current.current.edges.find(e => e.id === wires[0]) : undefined;
  const hasGroup = selected.some(n => n.data.card.type === 'group');

  function flush() {
    if (conflict.current || waiting.current || readOnly || pending.current || base.current === current.current) return;
    report('保存中…');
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
          card, allowLinks: localFiles, open: uri => send({ type: 'openFile', uri }),
          resize: (id, { x, y, width, height }) => patch(id, { x, y, width, height }),
          edit: (id, value) => patch(id, card.type === 'group' ? { label: value } :
            card.type === 'link' ? { url: value } : card.type === 'file' ? { file: value } : { text: value }),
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
    const accept = () => {
      waiting.current = false;
      const changed = base.current !== canvas;
      const next = base.current === current.current ? canvas : mergeFree(base.current, current.current, canvas);
      revision.current = version;
      pending.current = undefined;
      setFailed(false);
      if (!next) {
        conflict.current = true;
        report('存在冲突');
        return;
      }
      conflict.current = false;
      base.current = canvas;
      undo.current = [];
      redo.current = [];
      renderBoard(next);
      if (changed) report('其他应用已更新');
      flush();
    };
    // Keep the original base until the active text draft commits or is cancelled.
    const field = document.activeElement;
    if (base.current !== canvas && field?.matches('.free-canvas textarea, .free-label input, input.free-label')) {
      waiting.current = true;
      let timer: number | undefined;
      const leave = () => { timer = window.setTimeout(accept, 0); };
      field.addEventListener('blur', leave, { once: true });
      return () => { field.removeEventListener('blur', leave); window.clearTimeout(timer); };
    }
    accept();
  }, [canvas, version]);

  useEffect(() => {
    const saved = (e: Event) => {
      const msg = (e as CustomEvent<MsgCanvasSaved>).detail;
      if (!pending.current || msg.seq !== seq.current) return;
      revision.current = msg.version;
      base.current = pending.current;
      pending.current = undefined;
      report(documentMode && (msg as MsgCanvasSaved & { dirty?: boolean }).dirty ? '待保存 · Ctrl+S' : '已保存');
      flush();
    };
    const fail = (e: Event) => {
      if (pending.current && (e as CustomEvent<number>).detail === seq.current) {
        pending.current = undefined;
        setFailed(true);
      }
    };
    const persisted = () => {
      if (!conflict.current && !pending.current && current.current === base.current) report('已保存');
    };
    window.addEventListener('skena:persisted', persisted);
    window.addEventListener('skena:canvasSaveFailed', fail);
    window.addEventListener('skena:canvasSaved', saved);

    return () => {
      window.removeEventListener('skena:persisted', persisted);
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
      if (k === 'escape') {
        if (!panel && !menu) return select([]);
        setMenu(undefined);
        setPanel(undefined);
        return;
      }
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
  const [resultIndex, setResultIndex] = useState(0);
  const activeResult = useRef<HTMLButtonElement>(null);
  const matches = panel === 'search' ? searchCards(current.current.nodes, query) : [];
  const index = Math.min(resultIndex, matches.length - 1);
  useLayoutEffect(() => {
    activeResult.current?.scrollIntoView({ block: 'nearest' });
  }, [panel, query, index]);
  function locate(id: string) {
    select([id]);
    fit([id]);
  }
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
    {!onSync && !failed && <div className="free-sync" role="status" data-conflict={conflict.current}>
      {status}
      {conflict.current && <button onBlur={() => setConfirmReload(false)} onClick={() => {
        if (!confirmReload) { setConfirmReload(true); return; }
        setConfirmReload(false);
        conflict.current = false;
        base.current = canvas;
        undo.current = [];
        redo.current = [];
        renderBoard(canvas);
        report('已重新加载');
      }}>{confirmReload ? '放弃草稿并重载' : '重新加载'}</button>}
    </div>}
    {failed && <button className="free-label" onClick={flush}>未保存，点击重试</button>}
    <div className="free-nav">
      <Tool icon="search" title="查找卡片 · Ctrl+F" active={panel === 'search'} run={() => toggle('search')} />
      <Tool icon="undo" title="撤销 · Ctrl+Z" disabled={locked || !undo.current.length} run={() => history(true)} />
      <Tool icon="redo" title="重做 · Ctrl+Y" disabled={locked || !redo.current.length} run={() => history(false)} />
      <Tool icon="settings-gear" title="画布选项" active={panel === 'view'} run={() => toggle('view')} />
      {!readOnly && locked && <Tool icon="lock" title="恢复编辑" active run={() => setLocked(false)} />}
    </div>
    {panel === 'view' && <div className="free-popup free-view">
      {themeControl}
      <button disabled={!ids.length} onClick={() => { fit(ids); setPanel(undefined); }}>缩放至选区</button>
      <button onClick={() => { void flow.current?.zoomTo(1); setPanel(undefined); }}>恢复 100% 缩放</button>
      <button aria-pressed={map} onClick={() => setMap(!map)}>小地图{map && ' ✓'}</button>
      <button aria-pressed={snap} onClick={() => setSnap(!snap)}>网格吸附{snap && ' ✓'}</button>
      {!readOnly && <button onClick={() => { select([]); setLabel(undefined); setLocked(!locked); }}>{locked ? '恢复编辑' : '只读浏览'}</button>}
      <button onClick={() => toggle('help')}>操作帮助</button>
    </div>}

    {!locked && hasSelection && <div className="free-selection">
      <small>{ids.length || wires.length} {ids.length ? '项' : '条线'}</small>
      {(single || edge) && <Tool icon="edit" title={edge ? '编辑连线文字' : '编辑或打开 · Enter'} run={edit} />}
      {noteAction}
      {ids.length > 1 && <button title="创建分组 · Ctrl+G" onClick={group}><LayoutIcon mode="group" />打组</button>}
      {hasGroup && <button title="解组 · Ctrl+Shift+G" onClick={ungroup}><LayoutIcon mode="ungroup" />解组</button>}
      {localFiles && single?.type === 'group' && <Tool icon="file-media" title="分组背景" run={() => toggle('background')} />}
      {localFiles && single?.type === 'file' && <Tool icon="replace" title="更换文件" run={() => chooseFiles(at(), false, single.id)} />}
      {ids.length > 1 && <>
        <button aria-expanded={panel === 'align'} onClick={() => toggle('align')}><LayoutIcon mode="left" />对齐</button>
        <button aria-expanded={panel === 'layout'} onClick={() => toggle('layout')}><LayoutIcon mode="grid" />排列</button>
      </>}

      {!ids.length && <>
        <button title="切换连线方向" onClick={() => changeEdges(
          mode === '单向' ? { fromEnd: 'arrow', toEnd: 'arrow' } :
          mode === '双向' ? { fromEnd: 'none', toEnd: 'none' } :
          mode === '无向' ? { fromEnd: 'arrow', toEnd: 'none' } : { fromEnd: 'none', toEnd: 'arrow' }
        )}>{mode}</button>
        <Tool icon="clear-all" title="移除文字" run={() => changeEdges({ label: undefined })} />
      </>}
      <button title="颜色" aria-label="颜色" aria-expanded={panel === 'color'} onClick={() => toggle('color')}>
        <span className="free-swatch" style={{ background: cardColor((single ?? edge)?.color) }} />
      </button>
      <Tool icon="ellipsis" title="更多操作" active={panel === 'more'} run={() => toggle('more')} />
    </div>}
    {!locked && single && panel === 'note' && <div key={single.id} className="free-popup free-note">
      <textarea ref={draft} autoFocus aria-label="批注内容" placeholder="想让 Agent 关注什么？"
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') setPanel(undefined);
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') addNote();
        }} />
      <button onClick={addNote}>添加 @agent 批注 <small>Ctrl+Enter</small></button>
    </div>}
    {!locked && hasSelection && panel === 'more' && <div className="free-popup">
      {!!ids.length && <>
        <button onClick={() => duplicate()}>创建副本 <small>Ctrl+D</small></button>
        <button onClick={() => { fit(ids); setPanel(undefined); }}>缩放至选区</button>
      </>}
      <button onClick={() => remove()}>移除所选 <small>Delete</small></button>
    </div>}
    {!locked && hasSelection && panel === 'color' && <div className="free-popup free-colors">
      {['默认', '红', '橙', '黄', '绿', '蓝', '紫'].map((name, i) => {
        const color = i ? String(i) as CanvasNode['color'] : undefined;
        return <button key={name} title={name} aria-label={name} aria-pressed={!!(single || edge) && (single ?? edge)?.color === color}
          style={{ background: cardColor(color) ?? 'var(--line)' }} onClick={() => colorize(color)} />;
      })}
    </div>}
    {!locked && ids.length > 1 && (panel === 'layout' || panel === 'align') &&
      <LayoutMenu key={panel} align={panel === 'align'} count={ids.length}
        apply={mode => commit(alignSelection(current.current, ids, mode))} />}
    {panel === 'background' && single?.type === 'group' && <div className="free-popup">
      <button onClick={() => chooseFiles(at(), true, single.id)}>选择背景图片</button>
      {(['cover','ratio','repeat'] as const).map((v, i) => <button key={v}
        onClick={() => patch(single.id, { backgroundStyle: v })}>{['覆盖','保持比例','重复'][i]}</button>)}
      <button onClick={() => patch(single.id, { background: undefined })}>移除背景</button>
    </div>}
    {panel === 'search' && <div className="free-popup free-search">
      <input autoFocus role="combobox" aria-label="查找卡片" aria-expanded="true" aria-controls="card-results"
        aria-activedescendant={matches.length ? 'result-' + index : undefined}
        placeholder="查找文本、文件、分组或网址" value={query}
        onFocus={e => e.target.select()}
        onChange={e => { setQuery(e.target.value); setResultIndex(0); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') setPanel(undefined);
          if (!matches.length) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setResultIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
          }
          if (e.key === 'Enter') locate(matches[index].id);
        }} />
      {!matches.length && <small>没有匹配的卡片</small>}
      <div id="card-results" role="listbox" aria-label="匹配的卡片">
        {matches.map((n, i) => <button key={n.id} id={'result-' + i} role="option" aria-selected={i === index}
          ref={i === index ? activeResult : undefined} tabIndex={-1} onClick={() => locate(n.id)}>
          {n.before}{n.match && <mark>{n.match}</mark>}{n.after}</button>)}
      </div>
    </div>}
    {panel === 'help' && <div className="free-popup free-help">
      <strong>画布操作</strong>
      {['空白左拖框选 · Shift 点选增减','空格拖动平移 · Ctrl 滚轮缩放','Ctrl+G 打组 · Ctrl+Shift+G 解组',
        'Alt 拖动复制 · Shift 拖动锁轴','双击编辑 · 拖动连接点连线','拖线至空白处创建相连卡片',
        'Shift+1 查看全图 · Shift+2 查看选区','方向键微调 · Esc 取消选择', 'Ctrl+F 查找 · ↑↓ 选择 · 回车定位'].map(t => <span key={t}>{t}</span>)}
    </div>}
    {menu && <div className="free-popup free-menu" style={{
      left: Math.max(4, Math.min(menu.x, innerWidth - 205)), top: Math.max(4, Math.min(menu.y, innerHeight - 320)),
    }} onClick={() => setMenu(undefined)} onContextMenu={e => e.preventDefault()}>
      {!hasSelection && tools.map(([k,icon,name]) =>
        <button key={k} onClick={() => add(k, at(menu))}><CanvasIcon name={icon} />添加{name}</button>)}
      {(single || edge) && <button onClick={edit}>编辑或打开</button>}
      {noteAction}
      {!!ids.length && <>
        <button onClick={group}>创建分组 <small>Ctrl+G</small></button>
        {hasGroup && <button onClick={ungroup}>解组 <small>Ctrl+Shift+G</small></button>}
        {ids.length > 1 && <>
          <button onClick={() => toggle('align')}>对齐</button>
          <button onClick={() => toggle('layout')}>排列</button>
        </>}
        <button onClick={() => fit(ids)}>缩放至选区</button>
        <button onClick={() => copy()}>复制 <small>Ctrl+C</small></button>
        <button onClick={() => copy(true)}>剪切 <small>Ctrl+X</small></button>
        <button onClick={() => duplicate()}>创建副本 <small>Ctrl+D</small></button>
      </>}
      <button onClick={() => paste(at(menu))}>粘贴 <small>Ctrl+V</small></button>
      {hasSelection && <button onClick={() => remove()}>移除所选</button>}
    </div>}
    {!locked && <div className="free-tools">
      {tools.map(([type,icon,name]) =>
        <button key={type} title={'添加' + name + ' · 可拖出'} draggable
          onDragStart={e => { e.dataTransfer.setData('application/x-skena-card', type); e.dataTransfer.effectAllowed = 'copy'; }}
          onClick={() => type === 'group' && ids.length ? group() : add(type, at())}>
          {type === 'group' ? <LayoutIcon mode="group" /> : <CanvasIcon name={icon} />}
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
