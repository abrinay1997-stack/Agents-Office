// Versión móvil — el tema (claro, oscuro, automático): se recuerda en este teléfono, con la misma clave que el escritorio.
export function ponerTema(pref) {
  try { localStorage.setItem('ao.theme', pref); } catch {}
  const oscuro = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (window.CC && window.CC.setDark) window.CC.setDark(oscuro); else document.body.classList.toggle('dark', oscuro);
}
