/**
 * Drag-to-resize for images.
 *
 * Click an image to select it; four corner handles appear and dragging any of
 * them sets the image's width in px (height stays auto, so the aspect ratio is
 * kept). The overlay lives in the editor surface, OUTSIDE the contenteditable
 * root, so the handles are never part of the saved HTML. A resize is committed
 * once on pointer-up, giving a single undo step.
 */
const MIN_W = 24;

export function imageResizePlugin(editor) {
  const root = editor.root;
  const surface = root.parentElement;
  if (!surface) return;

  const overlay = document.createElement('div');
  overlay.className = 'sv-imgresize';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.contentEditable = 'false';
  for (const pos of ['nw', 'ne', 'sw', 'se']) {
    const h = document.createElement('div');
    h.className = `sv-imgresize__h ${pos}`;
    h.dataset.pos = pos;
    overlay.appendChild(h);
  }
  surface.appendChild(overlay);

  let target = null; // the selected <img>

  function reposition() {
    if (!target || !target.isConnected) return hide();
    const i = target.getBoundingClientRect();
    const s = surface.getBoundingClientRect();
    overlay.style.left = `${i.left - s.left}px`;
    overlay.style.top = `${i.top - s.top}px`;
    overlay.style.width = `${i.width}px`;
    overlay.style.height = `${i.height}px`;
  }

  function show(img) {
    target = img;
    overlay.classList.add('is-active');
    reposition();
  }

  function hide() {
    target = null;
    overlay.classList.remove('is-active');
  }

  function onClick(e) {
    if (e.target && e.target.tagName === 'IMG' && root.contains(e.target)) show(e.target);
    else if (!overlay.contains(e.target)) hide();
  }

  // Dragging a handle.
  let drag = null;
  function onHandleDown(e) {
    const pos = e.target?.dataset?.pos;
    if (!pos || !target) return;
    e.preventDefault();
    const grows = pos === 'ne' || pos === 'se' ? 1 : -1; // right handles grow with +dx
    drag = { startX: e.clientX, startW: target.getBoundingClientRect().width, grows };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragUp, { once: true });
  }

  function onDragMove(e) {
    if (!drag || !target) return;
    const dx = (e.clientX - drag.startX) * drag.grows;
    const max = root.clientWidth; // never wider than the writing column
    const w = Math.max(MIN_W, Math.min(max, Math.round(drag.startW + dx)));
    target.style.width = `${w}px`;
    reposition();
  }

  function onDragUp() {
    window.removeEventListener('pointermove', onDragMove);
    if (target) {
      if (!target.getAttribute('style')) target.removeAttribute('style');
      editor.commit(); // one undo step, and the new width is saved
    }
    drag = null;
  }

  root.addEventListener('click', onClick);
  overlay.addEventListener('pointerdown', onHandleDown);
  root.addEventListener('input', hide);
  root.addEventListener('scroll', reposition, true);
  window.addEventListener('resize', reposition);

  editor.events.on('destroy', () => {
    root.removeEventListener('click', onClick);
    overlay.removeEventListener('pointerdown', onHandleDown);
    root.removeEventListener('input', hide);
    root.removeEventListener('scroll', reposition, true);
    window.removeEventListener('resize', reposition);
    overlay.remove();
  });
}
imageResizePlugin.pluginName = 'imageResize';
