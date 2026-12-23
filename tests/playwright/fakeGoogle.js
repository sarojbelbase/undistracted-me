/**
 * A Google that lives in the test: sign-in, profile and the app data folder of
 * Drive. Several browsers can share one, as several devices of one person do.
 */
import { createHash, randomUUID } from 'node:crypto';

const CORS = { 'access-control-allow-origin': '*' };

export function createFakeGoogle() {
  const drives = new Map(); // email -> Map(file id -> { name, text, at })
  const google = {
    /** The account picked in the next sign-in, per browser context. */
    next: new WeakMap(),
    offline: false,
    revoked: new Set(),
    drive(email) {
      if (!drives.has(email)) drives.set(email, new Map());
      return drives.get(email);
    },
    async attach(context) {
      await context.addInitScript(() => {
        if (!globalThis.chrome?.identity) return;
        chrome.identity.launchWebAuthFlow = (details, done) => {
          globalThis.__lastAuthUrl = details.url;
          done('https://fake.chromiumapp.org/?code=fake');
        };
      });
      await context.route(/^https?:\/\//, (route) => google.answer(context, route));
    },
    async answer(context, route) {
      const request = route.request();
      const url = new URL(request.url());
      const json = (body, status = 200) => route.fulfill({ status, headers: CORS, json: body });
      if (google.offline) return route.abort('internetdisconnected');
      if (url.pathname.endsWith('/auth/google/token')) {
        const body = request.postDataJSON();
        const email = body.refresh_token?.split(':')[1] ?? google.next.get(context);
        if (google.revoked.has(email)) return json({ error: 'Token has been expired or revoked.' }, 400);
        return json({ access_token: `a:${email}`, refresh_token: `r:${email}`, expires_in: 3600 });
      }
      const email = request.headers().authorization?.split('a:')[1];
      if (url.hostname !== 'www.googleapis.com') return route.abort();
      if (url.pathname.includes('userinfo')) return json({ email, name: email.split('@')[0], picture: null });
      if (!url.pathname.includes('/drive/v3/files')) return json({ items: [], connections: [] });
      if (google.revoked.has(email)) return json({ error: {} }, 401);
      const files = google.drive(email);
      const id = url.pathname.split('/files/')[1];
      const about = (fileId) => {
        const { name, text, at } = files.get(fileId);
        return { id: fileId, name, md5Checksum: createHash('md5').update(text).digest('hex'), modifiedTime: new Date(at).toISOString() };
      };
      if (request.method() === 'GET' && !id) return json({ files: [...files.keys()].map(about) });
      if (request.method() === 'POST') {
        const parts = request.postDataBuffer().toString('utf8').split(/\r\n\r\n/);
        const body = (n) => parts[n].slice(0, parts[n].lastIndexOf('\r\n--'));
        const newId = randomUUID();
        files.set(newId, { name: JSON.parse(body(1)).name, text: parts.slice(2).join('\r\n\r\n').replace(/\r\n--um[\w-]+--$/, ''), at: Date.now() });
        return json(about(newId));
      }
      if (!files.has(id)) return json({ error: {} }, 404);
      if (request.method() === 'GET') return route.fulfill({ headers: CORS, body: files.get(id).text });
      if (request.method() === 'DELETE') {
        files.delete(id);
        return route.fulfill({ status: 204, headers: CORS });
      }
      files.set(id, { ...files.get(id), text: request.postDataBuffer().toString('utf8'), at: Date.now() });
      return json(about(id));
    },
  };
  return google;
}
