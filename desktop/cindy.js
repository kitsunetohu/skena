// Only link a task tab to a canvas opened through a user-facing entry.
const channel = new BroadcastChannel('skena-cindy-v1');
const tabs = new Map(),
  waiters = new Map(),
  inflight = new Map();
const themes = ['auto', 'light', 'dark'];
async function settings() {
  const response = await fetch('/kv');
  if (!response.ok) throw Error('无法读取画布偏好');
  return response.json();
}
async function setTheme(theme) {
  if (!themes.includes(theme)) throw Error('无效的画布主题');
  const cfg = await settings();
  const saved = await fetch('/kv', { method: 'PUT', body: JSON.stringify({ ...cfg, canvasTheme: theme }) });
  if (!saved.ok) throw Error('主题未保存，请重试');
  channel.postMessage({ op: 'theme', theme });
  return { content: [{ type: 'text', text: '已保存画布主题' }], structuredContent: { canvasTheme: theme } };
}
async function worker(method, params, callId) {
  if (method === 'set_canvas_theme') return setTheme(params.theme);
  const r = await cindy.node.request({ method, params, ...(callId ? { callId } : {}) });
  if (!r.ok || !r.result) throw Error(r.message || '画布进程未连接');
  // Include the preference on unchanged refreshes too, without modifying the board or its revision.
  if (method === 'refresh_canvas' && r.result.structuredContent) {
    try {
      const { canvasTheme } = await settings();
      r.result.structuredContent.canvasTheme = themes.includes(canvasTheme) ? canvasTheme : 'auto';
    } catch { /* A settings outage must never block opening a file. */ }
  }
  return r.result;
}
function failure(e) {
  return { isError: true, content: [{ type: 'text', text: e.message || '画布打开失败' }] };
}
async function openTab(result, task) {
  const token = result._meta?.session;
  if (!token || result.isError) return { ok: false };
  const opened = await cindy.taskView(task ? { sessionId: task } : {});
  if (!opened.ok || !opened.sessionId || (task && opened.sessionId !== task))
    return { ok: false, message: opened.message || '当前没有可用的任务页' };
  task = opened.sessionId;
  const entry = { task, token, name: result.structuredContent.name };
  if (tabs.size >= 128) tabs.delete(tabs.keys().next().value);
  const previous = tabs.get(task);
  tabs.set(task, entry);
  return new Promise((resolve) => {
    const done = (status) => {
      if (status.state === 'busy' && previous && tabs.get(task) === entry) tabs.set(task, previous);
      clearTimeout(timer);
      waiters.delete(token);
      resolve({ ok: true, ...status });
    };
    const timer = setTimeout(() => done({ state: 'requested' }), 4500);
    waiters.set(token, done);
    channel.postMessage({ op: 'bind', ...entry });
  });
}
channel.onmessage = async ({ data: m }) => {
  if (!m?.task) return;
  const entry = tabs.get(m.task);
  if (m.op === 'hello') {
    if (entry) channel.postMessage({ op: 'bind', ...entry });
    return;
  }
  if (!entry || entry.token !== m.token) {
    if (m.op === 'rpc')
      channel.postMessage({ op: 'reply', id: m.id, result: failure(Error('画布会话已切换，请重新打开。')) });
    return;
  }
  if (m.op === 'mounted') {
    waiters.get(m.token)?.({ state: m.state, nodes: m.nodes, icons: m.icons, theme: m.theme });
    return;
  }
  if (m.op !== 'rpc' || !['refresh_canvas', 'save_canvas', 'set_canvas_theme'].includes(m.method)) return;
  let pending = inflight.get(m.id);
  if (!pending) {
    const params = { session: entry.token, revision: m.revision };
    if (m.method === 'set_canvas_theme') params.theme = m.theme;
    if (m.method === 'save_canvas') params.json = m.json;
    pending = worker(m.method, params).catch(failure);
    inflight.set(m.id, pending);
    pending.then(() => setTimeout(() => inflight.delete(m.id), 12000));
  }
  channel.postMessage({ op: 'reply', id: m.id, result: await pending });
};
cindy.onHostMessage(async (msg) => {
  if (msg.type === 'event' && msg.name === 'open-file') {
    let ok = false;
    try {
      if (/\.canvas$/i.test(msg.data?.path)) {
        const dest = await cindy.taskView({ peek: true });
        if (dest.ok && dest.sessionId) {
          const result = await worker('open_canvas', { path: msg.data.path });
          const tab = await openTab(result, dest.sessionId);
          ok = tab.ok && tab.state !== 'failed' && tab.state !== 'busy';
        }
      }
    } catch {}
    await cindy.send({ type: 'file-open-result', requestId: msg.requestId, ok });
    return;
  }
  if (msg.type !== 'tool-call') return;
  let result;
  try {
    const { session_context: ctx, ...args } = msg.args || {};
    if (ctx && ctx.workdir_is_local === false && args.path)
      throw Error('请在画布所在电脑的本机任务打开文件。');
    if (ctx?.workdir_is_read_only && ['save_canvas', 'reply_canvas'].includes(msg.tool))
      throw Error('当前任务只读。');
    result = await worker(msg.tool, args, msg.callId);
    if (msg.tool === 'open_canvas' && !result.isError) {
      if (ctx?.workdir_is_read_only) result._meta.readOnly = true;
      let sidebar;
      try {
        sidebar =
          ctx?.session_id && ctx.workdir_is_local && !ctx.workdir_is_read_only
            ? await openTab(result, ctx.session_id)
            : { ok: false, message: '当前任务没有可编辑的本机上下文' };
      } catch (e) {
        sidebar = { ok: false, message: e.message };
      }
      result.structuredContent.sidebar = sidebar;
    }
  } catch (e) {
    result = failure(e);
  }
  await cindy.send({ type: 'tool-result', callId: msg.callId, ok: true, result });
});
