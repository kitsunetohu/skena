export function connectSidebar({ bind, refresh, show, getSession, hostTheme, receiveTheme }) {
  const task = new URLSearchParams(location.search).get('session');
  const channel = new BroadcastChannel('skena-cindy-v1');
  const requests = new Map();
  function report(token, state) {
    const nodes = document.querySelectorAll('.react-flow__node').length;
    const icons = [...document.querySelectorAll('svg[data-icon]')].filter(
      (s) => s.getBoundingClientRect().width && s.querySelector('path')?.getTotalLength() > 0,
    ).length;
    channel.postMessage({ op: 'mounted', task, token, state, nodes, icons, theme: document.body.dataset.canvasTheme });
  }
  function sideRpc(method, args) {
    const id = crypto.randomUUID();
    const req = { op: 'rpc', task, token: getSession(), id, method, ...args };
    return new Promise((resolve, reject) => {
      const send = () => channel.postMessage(req);
      const interval = setInterval(send, 1200);
      const stop = () => {
        clearInterval(interval);
        clearTimeout(timeout);
        requests.delete(id);
      };
      const timeout = setTimeout(() => {
        stop();
        reject(Error('连接中断，请用 Skena 重新打开画布'));
      }, 9500);
      requests.set(id, (r) => {
        stop();
        resolve(r);
      });
      send();
    });
  }
  function theme() {
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    const light =
      scheme === 'light' || (scheme !== 'dark' && !matchMedia('(prefers-color-scheme: dark)').matches);
    hostTheme(light ? 'light' : 'dark');
  }
  theme();
  channel.onmessage = async ({ data: m }) => {
    if (m.op === 'theme') return receiveTheme(m.theme);
    if (m.op === 'reply') return requests.get(m.id)?.(m.result);
    if (m.op !== 'bind' || m.task !== task || m.token === getSession()) return;
    const state = await bind(m);
    if (state === 'reading') {
      setTimeout(hello, 350);
      return;
    }
    if (state === 'busy') {
      report(m.token, state);
      return;
    }
    for (let i = 0; i < 25 && !document.querySelector('.free-canvas'); i++)
      await new Promise((r) => setTimeout(r, 60));
    if (m.token === getSession())
      report(m.token, document.querySelector('.free-canvas') ? 'rendered' : 'failed');
  };
  function hello() {
    channel.postMessage({ op: 'hello', task });
  }
  fetch('/wake')
    .catch(() => {})
    .finally(hello);
  hello();
  const opening = setInterval(() => {
    if (getSession()) return clearInterval(opening);
    hello();
  }, 450);
  setTimeout(() => {
    clearInterval(opening);
    if (!getSession()) show('请在对话中让 Skena 打开本机 .canvas 文件');
  }, 7500);
  setInterval(() => {
    theme();
    void refresh();
  }, 3500);
  return sideRpc;
}
