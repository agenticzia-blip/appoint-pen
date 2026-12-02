'use strict';

(() => {
  const api = window.appointPen;

  // DOM Elements
  const canvas = document.getElementById('draw-canvas');
  const ctx = canvas.getContext('2d');
  const committedCanvas = document.createElement('canvas');
  const committedCtx = committedCanvas.getContext('2d');

  const textLayer = document.getElementById('text-layer');
  const toolbar = document.getElementById('toolbar');
  const toolbarDragHandle = document.getElementById('toolbar-drag-handle');
  const brushCursor = document.getElementById('brush-cursor');
  const toastEl = document.getElementById('toast');
  const srStatus = document.getElementById('sr-status');

  const btnPen = document.getElementById('btn-pen');
  const btnHighlighter = document.getElementById('btn-highlighter');
  const btnText = document.getElementById('btn-text');
  const btnUndo = document.getElementById('btn-undo');
  const btnClear = document.getElementById('btn-clear');
  const btnCopy = document.getElementById('btn-copy');
  const btnPassthrough = document.getElementById('btn-passthrough');

  const colorDots = Array.from(document.querySelectorAll('.color-dot'));
  const colorPicker = document.getElementById('color-picker');
  const hexInput = document.getElementById('hex-input');
  const sizeSlider = document.getElementById('size-slider');
  const sizeValueEl = document.getElementById('size-value');
  const sizePreviewDot = document.getElementById('size-preview-dot');

  // Application State
  const state = {
    isDrawingMode: true,
    tool: 'pen', // 'pen' | 'highlighter' | 'text'
    color: '#EF4444',
    strokeSize: 6,
    strokes: [],
    textBoxes: new Map(), // id -> { id, el, editor, x, y, fontSize, color }
    history: [], // unified undo stack
    selectedTextId: null,
    activeStroke: null,
    isPointerDrawing: false,
    nextId: 1
  };

  let toastTimer = null;

  // ---------------------------------------------------------------------------
  // Utilities & Feedback
  // ---------------------------------------------------------------------------
  function showToast(message) {
    toastEl.textContent = message;
    srStatus.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 1800);
  }

  function normalizeHex(val) {
    const cleaned = String(val || '').trim();
    const withHash = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    if (/^#[0-9A-Fa-f]{6}$/.test(withHash)) {
      return withHash.toUpperCase();
    }
    if (/^#[0-9A-Fa-f]{3}$/.test(withHash)) {
      const r = withHash[1];
      const g = withHash[2];
      const b = withHash[3];
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return null;
  }

  function hexToRgba(hex, alpha) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function isTextEditingActive() {
    const active = document.activeElement;
    return Boolean(active && active.classList && active.classList.contains('text-box-editor'));
  }

  // ---------------------------------------------------------------------------
  // Suppress OS selection & drag ghosts outside text editors
  // ---------------------------------------------------------------------------
  document.addEventListener('dragstart', (e) => {
    e.preventDefault();
  });

  document.addEventListener('selectstart', (e) => {
    const target = e.target;
    const isEditor =
      target instanceof Element &&
      (target.closest('.text-box-editor') || target.matches('.hex-input'));
    if (!isEditor || state.isPointerDrawing) {
      e.preventDefault();
    }
  });

  document.addEventListener('contextmenu', (e) => {
    const target = e.target;
    if (!(target instanceof Element && target.closest('.text-box-editor'))) {
      e.preventDefault();
    }
  });

  // ---------------------------------------------------------------------------
  // Canvas Sizing & Rendering
  // ---------------------------------------------------------------------------
  function resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    committedCanvas.width = canvas.width;
    committedCanvas.height = canvas.height;
    committedCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    redrawCommitted();
    renderFrame();
  }

  function drawStrokePath(targetCtx, stroke) {
    const { points, color, size, mode } = stroke;
    if (!points || points.length === 0) return;

    targetCtx.save();
    targetCtx.globalAlpha = mode === 'highlighter' ? 0.35 : 1.0;
    targetCtx.strokeStyle = color;
    targetCtx.fillStyle = color;
    targetCtx.lineWidth = size;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';

    if (points.length === 1) {
      targetCtx.beginPath();
      targetCtx.arc(points[0].x, points[0].y, size / 2, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();
      return;
    }

    targetCtx.beginPath();
    targetCtx.moveTo(points[0].x, points[0].y);

    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      targetCtx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }

    const last = points[points.length - 1];
    targetCtx.lineTo(last.x, last.y);
    targetCtx.stroke();
    targetCtx.restore();
  }

  function redrawCommitted() {
    committedCtx.save();
    committedCtx.setTransform(1, 0, 0, 1, 0, 0);
    committedCtx.clearRect(0, 0, committedCanvas.width, committedCanvas.height);
    committedCtx.restore();

    for (const stroke of state.strokes) {
      drawStrokePath(committedCtx, stroke);
    }
  }

  function renderFrame() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(committedCanvas, 0, 0);
    ctx.restore();

    if (state.activeStroke) {
      drawStrokePath(ctx, state.activeStroke);
    }
  }

  // ---------------------------------------------------------------------------
  // Brush Cursor Preview
  // ---------------------------------------------------------------------------
  function updateBrushCursorAppearance() {
    const displaySize = Math.max(4, state.strokeSize);
    brushCursor.style.width = `${displaySize}px`;
    brushCursor.style.height = `${displaySize}px`;

    if (state.tool === 'highlighter') {
      brushCursor.style.background = hexToRgba(state.color, 0.35);
      brushCursor.style.borderColor = hexToRgba(state.color, 0.9);
    } else {
      brushCursor.style.background = 'transparent';
      brushCursor.style.borderColor = state.color === '#FFFFFF' ? '#FFFFFF' : state.color;
    }
  }

  function setBrushCursorVisible(visible) {
    const canShow =
      visible &&
      state.isDrawingMode &&
      (state.tool === 'pen' || state.tool === 'highlighter');
    brushCursor.classList.toggle('is-visible', canShow);
  }

  function moveBrushCursor(x, y) {
    brushCursor.style.left = `${x}px`;
    brushCursor.style.top = `${y}px`;
  }

  // ---------------------------------------------------------------------------
  // Tool, Color, & Stroke Size Management
  // ---------------------------------------------------------------------------
  function setTool(tool) {
    state.tool = tool;

    btnPen.setAttribute('aria-pressed', String(tool === 'pen'));
    btnHighlighter.setAttribute('aria-pressed', String(tool === 'highlighter'));
    btnText.setAttribute('aria-pressed', String(tool === 'text'));

    document.body.classList.remove('tool-pen', 'tool-highlighter', 'tool-text');
    document.body.classList.add(`tool-${tool}`);

    if (tool === 'text') {
      setBrushCursorVisible(false);
    } else {
      deselectAllTextBoxes();
      updateBrushCursorAppearance();
    }

    api?.notifyToolChanged(tool);
  }

  function setColor(hex) {
    const normalized = normalizeHex(hex);
    if (!normalized) return;

    state.color = normalized;
    colorPicker.value = normalized.toLowerCase();
    hexInput.value = normalized;

    for (const dot of colorDots) {
      const dotHex = normalizeHex(dot.dataset.color);
      dot.setAttribute('aria-pressed', String(dotHex === normalized));
    }

    const previewPx = Math.max(4, Math.min(20, Math.round(state.strokeSize * 0.5)));
    sizePreviewDot.style.background = normalized;
    sizePreviewDot.style.width = `${previewPx}px`;
    sizePreviewDot.style.height = `${previewPx}px`;

    // Sync selected text box color if one is currently active
    if (state.selectedTextId && state.textBoxes.has(state.selectedTextId)) {
      const box = state.textBoxes.get(state.selectedTextId);
      box.color = normalized;
      box.editor.style.color = normalized;
    }

    updateBrushCursorAppearance();
  }

  function setStrokeSize(nextSize) {
    const clamped = Math.max(2, Math.min(40, Math.round(Number(nextSize) || 6)));
    state.strokeSize = clamped;
    sizeSlider.value = String(clamped);
    sizeSlider.style.setProperty('--control-value', String(clamped));
    sizeSlider.setAttribute('aria-valuetext', `${clamped} pixels`);
    sizeValueEl.textContent = `${clamped}px`;

    const previewPx = Math.max(4, Math.min(20, Math.round(clamped * 0.5)));
    sizePreviewDot.style.width = `${previewPx}px`;
    sizePreviewDot.style.height = `${previewPx}px`;

    updateBrushCursorAppearance();
  }

  // ---------------------------------------------------------------------------
  // Text Tool Feature (T / Ctrl+T)
  // ---------------------------------------------------------------------------
  function deselectAllTextBoxes() {
    state.selectedTextId = null;
    for (const box of state.textBoxes.values()) {
      box.el.classList.remove('is-selected');
    }
  }

  function selectTextBox(id) {
    deselectAllTextBoxes();
    const box = state.textBoxes.get(id);
    if (!box) return;
    state.selectedTextId = id;
    box.el.classList.add('is-selected');
  }

  function isTextBoxEmpty(box) {
    return box.editor.innerText.replace(/\u200B/g, '').trim() === '';
  }

  function createTextBoxElement(snapshot, recordHistory = true) {
    const id = snapshot.id || `txt-${state.nextId++}`;
    const x = snapshot.x;
    const y = snapshot.y;
    const fontSize = snapshot.fontSize || 26;
    const color = snapshot.color || state.color;
    const text = snapshot.text || '';

    const boxEl = document.createElement('div');
    boxEl.className = 'text-box';
    boxEl.dataset.id = id;
    boxEl.style.left = `${x}px`;
    boxEl.style.top = `${y}px`;

    const dragBtn = document.createElement('button');
    dragBtn.type = 'button';
    dragBtn.className = 'text-box-drag text-box-chrome';
    dragBtn.title = 'Drag to move text';
    dragBtn.setAttribute('aria-label', 'Move text box');
    dragBtn.textContent = '⋮⋮ Move';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-box-delete text-box-chrome';
    delBtn.title = 'Delete text box';
    delBtn.setAttribute('aria-label', 'Delete text box');
    delBtn.textContent = '✕';

    const scaleBtn = document.createElement('button');
    scaleBtn.type = 'button';
    scaleBtn.className = 'text-box-scale text-box-chrome';
    scaleBtn.title = 'Drag corner to resize text';
    scaleBtn.setAttribute('aria-label', 'Resize text font size');
    scaleBtn.textContent = '↘';

    const editor = document.createElement('div');
    editor.className = 'text-box-editor';
    editor.contentEditable = 'true';
    editor.spellcheck = false;
    editor.style.fontSize = `${fontSize}px`;
    editor.style.color = color;
    if (text) {
      editor.textContent = text;
    }

    boxEl.append(dragBtn, delBtn, editor, scaleBtn);
    textLayer.appendChild(boxEl);

    const boxData = {
      id,
      el: boxEl,
      editor,
      x,
      y,
      fontSize,
      color
    };
    state.textBoxes.set(id, boxData);

    // Select on pointer interaction & isolate from canvas drawing
    boxEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      selectTextBox(id);
      setBrushCursorVisible(false);
    });

    editor.addEventListener('focus', () => {
      selectTextBox(id);
    });

    // Delete / Backspace on empty selected text box removes it immediately
    editor.addEventListener('keydown', (e) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && isTextBoxEmpty(boxData)) {
        e.preventDefault();
        e.stopPropagation();
        removeTextBox(id, true);
      }
    });

    // Delete button "✕"
    delBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeTextBox(id, true);
    });

    // Drag Handle: Move text box anywhere on screen
    let dragState = null;
    dragBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectTextBox(id);
      document.body.classList.add('is-dragging-box');
      window.getSelection()?.removeAllRanges();
      dragBtn.setPointerCapture(e.pointerId);
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: boxData.x,
        origY: boxData.y
      };
    });

    dragBtn.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      boxData.x = Math.max(0, Math.min(window.innerWidth - 60, dragState.origX + dx));
      boxData.y = Math.max(16, Math.min(window.innerHeight - 36, dragState.origY + dy));
      boxEl.style.left = `${boxData.x}px`;
      boxEl.style.top = `${boxData.y}px`;
    });

    const endDrag = (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      dragState = null;
      document.body.classList.remove('is-dragging-box');
    };
    dragBtn.addEventListener('pointerup', endDrag);
    dragBtn.addEventListener('pointercancel', endDrag);

    // Resize / Font Size Scale Handle
    let scaleState = null;
    scaleBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectTextBox(id);
      document.body.classList.add('is-dragging-box');
      window.getSelection()?.removeAllRanges();
      scaleBtn.setPointerCapture(e.pointerId);
      scaleState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origSize: boxData.fontSize
      };
    });

    scaleBtn.addEventListener('pointermove', (e) => {
      if (!scaleState || e.pointerId !== scaleState.pointerId) return;
      const delta = (e.clientX - scaleState.startX + (e.clientY - scaleState.startY)) * 0.35;
      const nextSize = Math.max(12, Math.min(140, Math.round(scaleState.origSize + delta)));
      boxData.fontSize = nextSize;
      editor.style.fontSize = `${nextSize}px`;
    });

    const endScale = (e) => {
      if (!scaleState || e.pointerId !== scaleState.pointerId) return;
      scaleState = null;
      document.body.classList.remove('is-dragging-box');
    };
    scaleBtn.addEventListener('pointerup', endScale);
    scaleBtn.addEventListener('pointercancel', endScale);

    if (recordHistory) {
      state.history.push({ kind: 'text-add', id });
    }

    return boxData;
  }

  function snapshotTextBox(box) {
    return {
      id: box.id,
      x: box.x,
      y: box.y,
      fontSize: box.fontSize,
      color: box.color,
      text: box.editor.innerText
    };
  }

  function removeTextBox(id, recordHistory = true) {
    const box = state.textBoxes.get(id);
    if (!box) return;

    if (recordHistory) {
      state.history.push({ kind: 'text-remove', snapshot: snapshotTextBox(box) });
    }

    box.el.remove();
    state.textBoxes.delete(id);
    if (state.selectedTextId === id) {
      state.selectedTextId = null;
    }
  }

  function spawnTextBoxAt(x, y) {
    const clampedX = Math.max(8, Math.min(window.innerWidth - 110, x));
    const clampedY = Math.max(20, Math.min(window.innerHeight - 48, y));
    const defaultFontSize = Math.max(20, Math.min(44, 18 + Math.round(state.strokeSize * 0.6)));
    const box = createTextBoxElement(
      {
        x: clampedX,
        y: clampedY,
        fontSize: defaultFontSize,
        color: state.color,
        text: ''
      },
      true
    );
    selectTextBox(box.id);
    requestAnimationFrame(() => {
      box.editor.focus();
    });
  }

  // ---------------------------------------------------------------------------
  // Undo & Clear Screen
  // ---------------------------------------------------------------------------
  function undoLastAction() {
    const entry = state.history.pop();
    if (!entry) {
      showToast('Nothing to undo');
      return;
    }

    if (entry.kind === 'stroke-add') {
      const idx = state.strokes.lastIndexOf(entry.stroke);
      if (idx !== -1) {
        state.strokes.splice(idx, 1);
      }
      redrawCommitted();
      renderFrame();
    } else if (entry.kind === 'text-add') {
      removeTextBox(entry.id, false);
    } else if (entry.kind === 'text-remove') {
      const restored = createTextBoxElement(entry.snapshot, false);
      selectTextBox(restored.id);
    } else if (entry.kind === 'clear-all') {
      state.strokes = entry.strokes.slice();
      redrawCommitted();
      renderFrame();
      for (const snap of entry.textSnapshots) {
        createTextBoxElement(snap, false);
      }
    }
  }

  function clearScreen() {
    if (state.strokes.length === 0 && state.textBoxes.size === 0) {
      showToast('Screen is already clear');
      return;
    }

    const textSnapshots = Array.from(state.textBoxes.values()).map(snapshotTextBox);
    state.history.push({
      kind: 'clear-all',
      strokes: state.strokes.slice(),
      textSnapshots
    });

    state.strokes = [];
    state.activeStroke = null;
    redrawCommitted();
    renderFrame();

    for (const box of Array.from(state.textBoxes.values())) {
      box.el.remove();
    }
    state.textBoxes.clear();
    state.selectedTextId = null;

    showToast('Screen cleared');
  }

  // ---------------------------------------------------------------------------
  // Screenshot Copy to OS Clipboard
  // ---------------------------------------------------------------------------
  async function copyScreenshotToClipboard() {
    if (!api) return;

    deselectAllTextBoxes();
    document.body.classList.add('is-capturing');

    // Wait two animation frames so Chromium composites without toolbar or chrome
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );

    const result = await api.captureAnnotatedScreen();
    document.body.classList.remove('is-capturing');

    if (result && result.ok) {
      showToast('Screenshot copied to clipboard');
    } else {
      showToast('Failed to capture screenshot');
    }
  }

  // ---------------------------------------------------------------------------
  // Canvas Pointer Events (Live Pen / Highlighter / Text Spawn)
  // ---------------------------------------------------------------------------
  canvas.addEventListener('pointerenter', (e) => {
    moveBrushCursor(e.clientX, e.clientY);
    setBrushCursorVisible(true);
  });

  canvas.addEventListener('pointerleave', () => {
    setBrushCursorVisible(false);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.isDrawingMode || e.button !== 0) return;

    // Clicking empty canvas deselects any active text box
    if (state.tool !== 'text') {
      deselectAllTextBoxes();
    }

    if (state.tool === 'text') {
      if (state.selectedTextId) {
        const current = state.textBoxes.get(state.selectedTextId);
        // If user clicked canvas outside an existing box while editing, spawn a new box at click
        if (current && document.activeElement === current.editor) {
          current.editor.blur();
        }
      }
      spawnTextBoxAt(e.clientX, e.clientY);
      return;
    }

    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    document.body.classList.add('is-drawing-stroke');
    canvas.setPointerCapture(e.pointerId);

    state.isPointerDrawing = true;
    state.activeStroke = {
      mode: state.tool,
      color: state.color,
      size: state.strokeSize,
      points: [{ x: e.clientX, y: e.clientY }]
    };

    renderFrame();
  });

  canvas.addEventListener('pointermove', (e) => {
    moveBrushCursor(e.clientX, e.clientY);
    setBrushCursorVisible(true);

    if (!state.isPointerDrawing || !state.activeStroke) return;

    const pts = state.activeStroke.points;
    const prev = pts[pts.length - 1];
    const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
    if (dist >= 1.5) {
      pts.push({ x: e.clientX, y: e.clientY });
      renderFrame();
    }
  });

  function finishStroke(e) {
    if (!state.isPointerDrawing || !state.activeStroke) return;
    if (e && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const finished = state.activeStroke;
    state.activeStroke = null;
    state.isPointerDrawing = false;
    document.body.classList.remove('is-drawing-stroke');

    state.strokes.push(finished);
    state.history.push({ kind: 'stroke-add', stroke: finished });

    drawStrokePath(committedCtx, finished);
    renderFrame();
  }

  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);

  // Double-click while using Pen/Highlighter closes Drawing Mode (lines remain on screen)
  canvas.addEventListener('dblclick', (e) => {
    if (!state.isDrawingMode || state.tool === 'text') return;
    e.preventDefault();
    // Remove tiny 1-point tap dots created by the double-click itself
    for (let i = 0; i < 2; i++) {
      const last = state.history[state.history.length - 1];
      if (last && last.kind === 'stroke-add' && last.stroke.points.length <= 2) {
        undoLastAction();
      }
    }
    api?.setDrawingMode(false);
  });

  // Mouse wheel adjusts stroke thickness smoothly (2px..40px)
  window.addEventListener(
    'wheel',
    (e) => {
      if (!state.isDrawingMode) return;
      const target = e.target;
      if (target instanceof Element && target.closest('.text-box-editor')) {
        return;
      }
      e.preventDefault();
      const step = e.deltaY < 0 ? 2 : -2;
      setStrokeSize(state.strokeSize + step);
    },
    { passive: false }
  );

  // ---------------------------------------------------------------------------
  // Draggable Pill Toolbar
  // ---------------------------------------------------------------------------
  let toolbarDrag = null;

  toolbar.addEventListener('pointerenter', () => {
    setBrushCursorVisible(false);
  });

  toolbarDragHandle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('is-dragging-toolbar');
    toolbarDragHandle.setPointerCapture(e.pointerId);

    const rect = toolbar.getBoundingClientRect();
    toolbar.classList.add('is-custom-pos');
    toolbar.style.left = `${rect.left}px`;
    toolbar.style.top = `${rect.top}px`;

    toolbarDrag = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
  });

  toolbarDragHandle.addEventListener('pointermove', (e) => {
    if (!toolbarDrag || e.pointerId !== toolbarDrag.pointerId) return;
    const rect = toolbar.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 8);
    const maxY = Math.max(8, window.innerHeight - rect.height - 8);
    const nextX = Math.max(8, Math.min(maxX, e.clientX - toolbarDrag.offsetX));
    const nextY = Math.max(8, Math.min(maxY, e.clientY - toolbarDrag.offsetY));
    toolbar.style.left = `${nextX}px`;
    toolbar.style.top = `${nextY}px`;
  });

  const endToolbarDrag = (e) => {
    if (!toolbarDrag || e.pointerId !== toolbarDrag.pointerId) return;
    toolbarDrag = null;
    document.body.classList.remove('is-dragging-toolbar');
  };
  toolbarDragHandle.addEventListener('pointerup', endToolbarDrag);
  toolbarDragHandle.addEventListener('pointercancel', endToolbarDrag);

  // ---------------------------------------------------------------------------
  // Toolbar Control Bindings & Roving Tabindex Fallback
  // ---------------------------------------------------------------------------
  btnPen.addEventListener('click', () => setTool('pen'));
  btnHighlighter.addEventListener('click', () => setTool('highlighter'));
  btnText.addEventListener('click', () => setTool(state.tool === 'text' ? 'pen' : 'text'));

  btnUndo.addEventListener('click', undoLastAction);
  btnClear.addEventListener('click', clearScreen);
  btnCopy.addEventListener('click', copyScreenshotToClipboard);
  btnPassthrough.addEventListener('click', () => {
    api?.setDrawingMode(false);
  });

  for (const dot of colorDots) {
    dot.addEventListener('click', () => {
      setColor(dot.dataset.color);
    });
  }

  colorPicker.addEventListener('input', (e) => {
    setColor(e.target.value);
  });

  hexInput.addEventListener('input', (e) => {
    const normalized = normalizeHex(e.target.value);
    if (normalized) {
      setColor(normalized);
    }
  });

  hexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const normalized = normalizeHex(hexInput.value);
      if (normalized) {
        setColor(normalized);
      } else {
        hexInput.value = state.color;
      }
      hexInput.blur();
    }
  });

  hexInput.addEventListener('blur', () => {
    hexInput.value = state.color;
  });

  sizeSlider.addEventListener('input', (e) => {
    setStrokeSize(e.target.value);
  });

  // Toolbar keyboard navigation fallback when native focusgroup is unavailable
  if (!('focusGroup' in HTMLElement.prototype)) {
    const items = Array.from(
      toolbar.querySelectorAll('button, input[type="range"], input[type="color"], input[type="text"]')
    );
    items.forEach((el, idx) => {
      el.tabIndex = idx === 0 ? 0 : -1;
    });
    toolbar.addEventListener('focusin', ({ target }) => {
      if (items.includes(target)) {
        items.forEach((el) => {
          el.tabIndex = el === target ? 0 : -1;
        });
      }
    });
    toolbar.addEventListener('keydown', (e) => {
      const activeEl = document.activeElement;
      if (activeEl === hexInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        return;
      }
      if (activeEl === sizeSlider && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        return;
      }
      const idx = items.indexOf(activeEl);
      if (idx === -1) return;

      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % items.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + items.length) % items.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = items.length - 1;

      if (nextIdx !== -1) {
        e.preventDefault();
        items[nextIdx].focus();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Keyboard Shortcuts
  // ---------------------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (!state.isDrawingMode) return;

    const editingText = isTextEditingActive();
    const editingHex = document.activeElement === hexInput;
    const ctrlOrCmd = e.ctrlKey || e.metaKey;

    // Ctrl+Shift+X: Clear entire screen
    if (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      clearScreen();
      return;
    }

    // Ctrl+Shift+C: Copy annotated screenshot
    if (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copyScreenshotToClipboard();
      return;
    }

    // Ctrl+T: Toggle / Enter Text Mode
    if (ctrlOrCmd && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 't') {
      e.preventDefault();
      if (editingText) {
        document.activeElement.blur();
      }
      setTool('text');
      showToast('Text Mode — Click anywhere to add text');
      return;
    }

    // Ctrl+Z: Undo last canvas/annotation action (when not typing inside a text/hex input)
    if (ctrlOrCmd && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
      if (!editingText && !editingHex) {
        e.preventDefault();
        undoLastAction();
      }
      return;
    }

    // Delete / Backspace when an empty text box is selected
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedTextId && !editingHex) {
      const box = state.textBoxes.get(state.selectedTextId);
      if (box && isTextBoxEmpty(box)) {
        e.preventDefault();
        removeTextBox(box.id, true);
        return;
      }
    }

    // Single-key shortcuts only when not typing in text box or hex field
    if (editingText || editingHex || ctrlOrCmd || e.altKey) {
      if (e.key === 'Escape' && editingText) {
        document.activeElement.blur();
      }
      return;
    }

    const key = e.key.toLowerCase();
    if (key === 't') {
      e.preventDefault();
      setTool('text');
      showToast('Text Mode — Click anywhere to add text');
    } else if (key === 'p') {
      e.preventDefault();
      setTool('pen');
    } else if (key === 'h') {
      e.preventDefault();
      setTool('highlighter');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      deselectAllTextBoxes();
      api?.setDrawingMode(false);
    }
  });

  // ---------------------------------------------------------------------------
  // Electron Main Process IPC Listeners
  // ---------------------------------------------------------------------------
  if (api) {
    api.onDrawingModeChanged((isDrawing) => {
      state.isDrawingMode = Boolean(isDrawing);
      document.body.classList.toggle('mode-passthrough', !state.isDrawingMode);

      if (!state.isDrawingMode) {
        finishStroke(null);
        deselectAllTextBoxes();
        setBrushCursorVisible(false);
        showToast('Pass-Through Mode (Ctrl+Shift+P to draw)');
      } else {
        showToast('Drawing Mode ON');
      }
    });

    api.onTrayAction((action) => {
      if (action === 'toggle-pen') {
        setTool('pen');
      } else if (action === 'toggle-text') {
        setTool('text');
        showToast('Text Mode — Click anywhere to add text');
      } else if (action === 'clear-screen') {
        clearScreen();
      }
    });

    api.onDisplayResized(() => {
      resizeCanvases();
    });
  }

  // Initialize
  window.addEventListener('resize', resizeCanvases);
  resizeCanvases();
  setColor('#EF4444');
  setStrokeSize(6);
  setTool('pen');
})();
