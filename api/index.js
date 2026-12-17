import { createApp } from '../server/app.js';

let appPromise = null;

function getApp() {
  if (!appPromise) {
    appPromise = createApp({ serveStatic: false }).catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req, res) {
  try {
    const { app } = await getApp();
    return app(req, res);
  } catch (err) {
    console.error('[vercel init error]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Server initialization failed.',
      })
    );
  }
}
