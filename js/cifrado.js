export async function derivarClave(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

export async function serializar(obj, clave, salt) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (!clave) return { cifrado: false, datos: obj };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, bytes);
  return { cifrado: true, salt: Array.from(salt), iv: Array.from(iv), datos: Array.from(new Uint8Array(cifrado)) };
}

export async function deserializar(reg, clave) {
  if (!reg) return null;
  if (!reg.cifrado) return reg.datos;
  if (!clave) throw new Error('BLOQUEADO');
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(reg.iv) }, clave, new Uint8Array(reg.datos));
  return JSON.parse(new TextDecoder().decode(clear));
}
