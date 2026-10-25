// Local, isolated review only. No cloud credentials, login, AI calls or production writes.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.PREVIEW_PORT || 4174);
const seed = {
  semester: { name: 'Sample · AY 2026/27 Sem 2', start: '2027-01-11', end: '2027-05-07', recessStart: '2027-03-01', recessEnd: '2027-03-05' },
  items: [], appMeta: { dataVersion: 31, installation: 'legacy' },
  academic: { onboarding: { status: 'complete', completed: true }, catalogueId: '2026-s2-ntumods', catalogueSelections: { '2026-s2-ntumods': ['SC1001', 'SC1004', 'SC1005'] } }
};
const seedScript = `if(!localStorage.getItem('ntu-planner-v1'))localStorage.setItem('ntu-planner-v1',${JSON.stringify(JSON.stringify(seed))});localStorage.setItem('ntu-planner-guided-tour-v1','preview');document.addEventListener('DOMContentLoaded',()=>{document.querySelector('[data-view="planner"]')?.click();const notice=document.createElement('div');notice.textContent='LOCAL REVIEW · Sample modules and semester dates. AI is not connected here; manual timetable generation works. Nothing is published.';notice.style.cssText='padding:12px 18px;background:#fff2ce;color:#634800;font:13px/1.5 system-ui;text-align:center';document.body.prepend(notice);});`;
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname.startsWith('/api/')) { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'This local review has no AI or cloud connection. Use the editable preferences below.' })); return; }
  if (pathname.startsWith('/sw.js')) { res.writeHead(404); res.end(); return; }
  if (pathname === '/preview-seed.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(seedScript); return; }
  try {
    const relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname).slice(1);
    const file = path.resolve(root, relative);
    const allowed = /^[\w-]+\.(html|css|js|svg|webmanifest)$/.test(relative) || /^(data|assets)\/[\w.-]+\.(json|png|svg|jpg)$/.test(relative);
    if (!allowed || !file.startsWith(root + path.sep)) throw Error('Not a preview asset');
    let bytes = await fs.readFile(file);
    if (relative === 'index.html') bytes = Buffer.from(bytes.toString().replace('<head>', '<head><script src="/preview-seed.js"></script>'));
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg' };
    res.setHeader('Content-Type', types[path.extname(file)]); res.end(bytes);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Local planner review: http://127.0.0.1:${port}/ (manual planning; AI not connected)`));
