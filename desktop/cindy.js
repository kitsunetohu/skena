cindy.onHostMessage(async msg => {
  if (msg.type !== 'tool-call') return;
  let result;
  try {
    const reply = await cindy.node.request({ method: msg.tool, callId: msg.callId, params: msg.args || {} });
    if (!reply.ok || !reply.result) throw Error(reply.message || '无法连接画布进程。');
    result = reply.result;
  } catch (e) {
    result = { isError: true, content: [{ type: 'text', text: e.message }] };
  }
  await cindy.send({ type: 'tool-result', callId: msg.callId, ok: true, result });
});
