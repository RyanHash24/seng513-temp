// A workspace link is deployment configuration. Bank requests still use the
// environment set on the destination server.
function workspaceOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.hostname.endsWith('.localhost');
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
    return url.origin;
  } catch { return null; }
}

function frontendOrigins(primary, demoTabs, production, environment, phoneOrigin) {
  if (!primary) return undefined;
  const origins = [primary];
  if (!production && environment === 'sandbox' && phoneOrigin) {
    const url = new URL(phoneOrigin);
    const privateAddress = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname)
      && require('node:net').isIPv4(url.hostname);
    if (!privateAddress || !['http:', 'https:'].includes(url.protocol) || url.origin !== phoneOrigin)
      throw new Error('SANDBOX_PHONE_ORIGIN must be an exact private LAN origin including the frontend port.');
    origins.push(url.origin);
  }
  if (demoTabs && !production && environment === 'sandbox' && workspaceOrigin(primary)) {
    const url = new URL(primary);
    if (['localhost','127.0.0.1'].includes(url.hostname)) {
      for (const role of ['free','trial','premium']) {
        url.hostname = role + '.localhost';
        origins.push(url.origin);
      }
    }
  }
  return origins;
}

module.exports = { workspaceOrigin, frontendOrigins };
