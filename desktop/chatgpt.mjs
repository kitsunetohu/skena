import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListResourcesRequestSchema, ListResourceTemplatesRequestSchema, ReadResourceRequestSchema, ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tools, call, uri } from './service.mjs';

const server = new Server({ name: 'skena-canvas', version: SKENA_VERSION },
  { capabilities: { tools: {}, resources: {} } });
const resource = { uri, name: 'Skena Canvas', mimeType: 'text/html;profile=mcp-app' };
// Desktop invokes the file entrypoint when a local link is opened in the thread side panel.
// The URI is opaque. Only the host resource API may resolve or write it.
const viewer = {
  name: 'canvas_file', title: 'Skena Canvas', description: '在右侧打开 .canvas 文件',
  inputSchema: { type: 'object', required: ['file'], properties: {
    file: { type: 'object', required: ['name', 'resourceUri'], properties: {
      name: { type: 'string' }, resourceUri: { type: 'string' },
    } },
  } },
  annotations: { readOnlyHint: true, openWorldHint: false },
  _meta: { ui: { resourceUri: uri, visibility: ['app'] },
    'openai/ui': { entrypoints: [{ type: 'file', extensions: ['.canvas'] }] } },
};
server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: [...tools, viewer] }));
server.setRequestHandler(CallToolRequestSchema, ({ params }) => {
  if (params.name !== viewer.name) return call(params.name, params.arguments);
  return { content: [], structuredContent: { file: params.arguments?.file } };
});
server.setRequestHandler(ListResourcesRequestSchema, () => ({ resources: [resource] }));
server.setRequestHandler(ListResourceTemplatesRequestSchema, () => ({ resourceTemplates: [] }));
server.setRequestHandler(ReadResourceRequestSchema, ({ params }) => {
  if (params.uri !== uri) throw Error('Unknown resource');
  return { contents: [{ ...resource, text: readFileSync(join(__dirname, 'canvas.html'), 'utf8'),
    _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } } }] };
});
server.connect(new StdioServerTransport()).catch(err => { console.error(err); process.exitCode = 1; });
