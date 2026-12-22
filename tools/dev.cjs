/** npm run dev: Vite with hot reload inside the desktop shell */
const { spawn } = require('child_process'), path = require('path');
(async () => { const { createServer } = await import('vite'); const s = await createServer(); await s.listen(); const p = spawn(require('electron'), [path.join(__dirname, '..')], { stdio: 'inherit', env: { ...process.env, AVATARLAB_DEV: 'http://localhost:5199/' } }); p.on('exit', async () => { await s.close(); process.exit(); }); })();
