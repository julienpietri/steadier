// Makes the server's push key pair (VAPID). Run once by the deploy workflow; the output goes straight
// into a Cloudflare secret and is never printed or saved in the repo.
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', k.privateKey);
process.stdout.write(JSON.stringify({ kty, crv, x, y, d }));
