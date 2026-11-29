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

function frontendOrigins(primary, demoTabs, production, environment) {
  if (!primary) return undefined;
  const origins = [primary];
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
