(() => {
  const MAX_FILE_SIZE = 25 * 1024 * 1024;
  const MAX_FILES = 100;
  const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

  const eraserPanel = document.querySelector("#eraser-panel");
  const eraserMask = document.querySelector("#eraser-mask");
  const eraserCursor = document.querySelector("#eraser-cursor");
  const eraserSize = document.querySelector("#eraser-size");
  const eraserSizeValue = document.querySelector("#eraser-size-value");
  const eraserMode = document.querySelector("#eraser-mode");
  const eraserSubtract = document.querySelector("#eraser-subtract");
  const eraserApply = document.querySelector("#eraser-apply");
  const eraserClear = document.querySelector("#eraser-clear");
  const eraserMessage = document.querySelector("#eraser-message");
  let maskBounds = null, brushPointer = null, lastBrushPoint = null;
  const MAX_ERASE_PIXELS = 4 * 1024 * 1024;
  const MAX_RASTER_REVISIONS = 12;
  const templateSave = document.querySelector("#template-save");
  const templateLoad = document.querySelector("#template-load");
  const templateAll = document.querySelector("#template-all");
  const projectSave = document.querySelector("#project-save");
  const projectOpen = document.querySelector("#project-open");
  const projectInput = document.querySelector("#project-input");
  const templateName = document.querySelector("#template-name");
  const templateList = document.querySelector("#template-list");
  const templateDelete = document.querySelector("#template-delete");
  const replaceFrom = document.querySelector("#replace-from");
  const replaceTo = document.querySelector("#replace-to");
  const replaceAll = document.querySelector("#replace-all");
  const inlineText = document.querySelector("#inline-text");
  const TEMPLATE_KEY = "kokow.text.templates.v1";
  const MAX_PROJECT_BYTES = 128 * 1024 * 1024;

  const cleanModeButton = document.querySelector("#clean-mode-button");
  const textModeButton = document.querySelector("#text-mode-button");
  const modeNote = document.querySelector("#mode-note");
  const sourceTitle = document.querySelector("#source-title");
  const sourceDescription = document.querySelector("#source-description");
  const resultSummaryLabel = document.querySelector("#result-summary-label");
  const resultSummaryDetail = document.querySelector("#result-summary-detail");
  const input = document.querySelector("#image-input");
  const folderInput = document.querySelector("#folder-input");
  const browseFilesButton = document.querySelector("#browse-files-button");
  const browseFolderButton = document.querySelector("#browse-folder-button");
  const label = document.querySelector("#file-label");
  const fileHint = document.querySelector("#file-hint");
  const dropzone = document.querySelector("#dropzone");
  const fileQueue = document.querySelector("#file-queue");
  const preview = document.querySelector("#preview");
  const empty = document.querySelector("#preview-empty");
  const button = document.querySelector("#process-button");
  const processLabel = document.querySelector("#process-label");
  const clearButton = document.querySelector("#clear-button");
  const status = document.querySelector("#status");
  const state = document.querySelector("#preview-state");
  const fileMeta = document.querySelector("#file-meta");
  const fileName = document.querySelector("#file-name");
  const fileSize = document.querySelector("#file-size");
  const resultSection = document.querySelector("#result-section");
  const resultCount = document.querySelector("#result-count");
  const activeResultPlaceholder = document.querySelector("#active-result-placeholder");
  const textEditor = document.querySelector("#text-editor");
  const resultActions = document.querySelector("#result-actions");
  const activeResultName = document.querySelector("#active-result-name");
  const result = document.querySelector("#result");
  const resultCanvas = document.querySelector("#result-canvas");
  const resultMedia = document.querySelector(".result-media");
  const download = document.querySelector("#download");
  const downloadAll = document.querySelector("#download-all");
  const undoButton = document.querySelector("#undo-button");
  const redoButton = document.querySelector("#redo-button");
  const zoomOutButton = document.querySelector("#zoom-out-button");
  const zoomInButton = document.querySelector("#zoom-in-button");
  const fitButton = document.querySelector("#fit-button");
  const zoomValue = document.querySelector("#zoom-value");
  const composerToolLabel = document.querySelector("#composer-tool-label");
  const composerCanvasHint = document.querySelector("#composer-canvas-hint");
  const composerTools = Array.from(document.querySelectorAll("[data-composer-tool]"));
  const layerCount = document.querySelector("#layer-count");
  const pageCount = document.querySelector("#page-count");
  const editorProjectTitle = document.querySelector("#editor-project-title");
  const editorPageTitle = document.querySelector("#editor-page-title");
  const editorStatusLabel = document.querySelector("#editor-status-label");
  const editorStatusZoom = document.querySelector("#editor-status-zoom");
  const editorImageSize = document.querySelector("#editor-image-size");
  const editorRunButton = document.querySelector("#editor-run-button");
  const batchResults = document.querySelector("#batch-results");
  const layersContainer = document.querySelector("#text-layers");
  const addLineButton = document.querySelector("#add-line-button");
  const frameTemplate = document.querySelector("#frame-template");

  const canvasSheet = document.querySelector("#canvas-sheet");
  const selectionOutline = document.querySelector("#selection-outline");
  const properties = document.querySelector("#layer-properties");
  const inspectorEmpty = document.querySelector("#inspector-empty");
  const progress = document.querySelector("#batch-progress");
  const progressPercent = document.querySelector("#progress-percent");
  let previewIndex = 0;
  let mode = "clean";
  let selectedFiles = [];
  let outputs = [];
  let activeOutputIndex = -1;
  let previewUrl = null;
  const queuePreviewUrls = new Map();
  let processing = false;
  let layers = [];
  let selectedLayerId = null;
  let history = [];
  let redoHistory = [];
  let composerTool = "select";
  let composerZoom = 1;
  let frame = { template: "none", x: null, y: null, width: null, height: null };
  let drag = null;
  let panDrag = null;
  let placement = null;
  const placementPreview = document.querySelector("#placement-preview");
  const regionLayer = layer => layer.kind === "box" || layer.kind === "table";
  const selectableLayer = layer => regionLayer(layer) || layer.kind === "dimension" || layer.text.trim();
  const normal = angle => ({x:-Math.sin(angle*Math.PI/180),y:Math.cos(angle*Math.PI/180)});
  const tableCells = layer => {
    const total = layer.columnWeights.reduce((a,b)=>a+b,0);
    const height = layer.boxHeight / layer.rows;
    const cells = [];
    for(let r=0;r<layer.rows;r++){
      let left=-layer.boxWidth/2;
      for(let c=0;c<layer.cols;c++){
        const width=layer.boxWidth*layer.columnWeights[c]/total;
        cells.push({index:r*layer.cols+c,x:left+width/2,y:-layer.boxHeight/2+(r+.5)*height,width,height});
        left+=width;
      }
    }
    return cells;
  };
  const resizeTable = (layer, rows, cols) => {
    const cells=Array.from({length:rows*cols},(_,i)=>{
      const r=Math.floor(i/cols),c=i%cols;
      return r<layer.rows&&c<layer.cols ? layer.cells[r*layer.cols+c] : "";
    });
    layer.columnWeights=Array.from({length:cols},(_,i)=>layer.columnWeights[i]||1);
    Object.assign(layer,{rows,cols,cells});
  };
  let selectedIds = new Set();
  let layerClipboard = [];
  let batchEditing = false;
  const FONT_FAMILIES = ["Arial", "Segoe UI", "Verdana", "Tahoma", "Georgia", "Times New Roman", "Courier New", "sans-serif", "serif"];
  const textDefaults = {
    font: "Arial", weight: 600, italic: false, underline: false, align: "center",
    tracking: 0, leading: 1.2, angle: 0, opacity: 100, stroke: "#000000", strokeWidth: 2,
    shadow: true, shadowColor: "#000000", shadowBlur: 4, shadowX: 0, shadowY: 2,
    background: false, backgroundColor: "#000000", padding: 8, locked: false
  };
  const styleOf = layer => ({ ...textDefaults, ...layer });
  const clone = value => JSON.parse(JSON.stringify(value));
  const selectedText = () => layers.filter(layer => selectedIds.has(layer.id) || layer.id === selectedLayerId);
  const selectLayer = (id, additive = false) => {
    if (!additive || id === "frame") selectedIds.clear();
    if (id && id !== "frame") {
      if (additive && selectedIds.has(id)) selectedIds.delete(id);
      else selectedIds.add(id);
    }
    selectedLayerId = id === "frame" ? id : selectedIds.has(id) ? id : Array.from(selectedIds).at(-1) || null;
  };
  const rerenderEditor = () => { renderLayerControls(); renderComposition(); };
  const editSelected = (key, value) => {
    const targets = selectedText().filter(layer => !layer.locked);
    if (!targets.length || batchEditing) return;
    rememberHistory();
    targets.forEach(layer => {
      if (layer.kind === "dimension" && key === "dimOffset") {
        const n=normal(layer.dimAngle), delta=value-layer.dimOffset;
        layer.x+=n.x*delta; layer.y+=n.y*delta;
      }
      if (layer.kind === "dimension" && key === "dimFollow") layer.angle=value?layer.dimAngle:0;
      if (layer.kind === "dimension" && key === "angle") layer.dimFollow=false;
      if (["boxWidth","boxHeight","boxFit","verticalAlign"].includes(key) && !regionLayer(layer)) return;
      if (["dimOffset","dimFollow","dimLine"].includes(key) && layer.kind !== "dimension") return;
      layer[key] = value;
    });
    renderComposition();
  };

  const createLayer = () => ({
    ...textDefaults,
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    text: "",
    size: 48,
    color: "#ffffff",
    visible: true,
    x: null,
    y: null,
  });

  const displayName = (file) => file.webkitRelativePath || file.name;

  const safeName = (file) => file.name.replace(/\.[^/.]+$/, "").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "image";

  const outputFileName = (output, usedNames) => {
    const suffix = mode === "clean" ? "localized" : "text";
    const base = `kokow-${safeName(output.file)}-${suffix}`;
    let name = `${base}.png`;
    let number = 2;
    while (usedNames.has(name)) name = `${base}-${number++}.png`;
    usedNames.add(name);
    return name;
  };

  const dataUrlBytes = (dataUrl) => {
    const separator = dataUrl.indexOf(",");
    if (separator < 0) throw new Error("Kết quả ảnh không hợp lệ");
    const encoded = dataUrl.slice(separator + 1);
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  };

  const crc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const writeZip = (entries) => {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    let centralSize = 0;

    const write16 = (view, position, value) => view.setUint16(position, value, true);
    const write32 = (view, position, value) => view.setUint32(position, value, true);

    entries.forEach(({ name, data }) => {
      const nameBytes = encoder.encode(name);
      const checksum = crc32(data);
      const local = new Uint8Array(30 + nameBytes.length + data.length);
      const localView = new DataView(local.buffer);
      write32(localView, 0, 0x04034b50);
      write16(localView, 4, 20);
      write16(localView, 6, 0x800);
      write16(localView, 8, 0);
      write32(localView, 14, checksum);
      write32(localView, 18, data.length);
      write32(localView, 22, data.length);
      write16(localView, 26, nameBytes.length);
      local.set(nameBytes, 30);
      local.set(data, 30 + nameBytes.length);
      localParts.push(local);

      const central = new Uint8Array(46 + nameBytes.length);
      const centralView = new DataView(central.buffer);
      write32(centralView, 0, 0x02014b50);
      write16(centralView, 4, 20);
      write16(centralView, 6, 20);
      write16(centralView, 8, 0x800);
      write16(centralView, 10, 0);
      write32(centralView, 16, checksum);
      write32(centralView, 20, data.length);
      write32(centralView, 24, data.length);
      write16(centralView, 28, nameBytes.length);
      write32(centralView, 42, offset);
      central.set(nameBytes, 46);
      centralParts.push(central);
      offset += local.length;
      centralSize += central.length;
    });

    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    write32(endView, 0, 0x06054b50);
    write16(endView, 8, entries.length);
    write16(endView, 10, entries.length);
    write32(endView, 12, centralSize);
    write32(endView, 16, offset);
    return new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
  };

  const readyOutputs = () => outputs.filter((output) => output.url);

  const setProgress = (finished, total) => {
    const percent = total ? Math.round(finished * 100 / total) : 0;
    progress.value = percent;
    progressPercent.textContent = percent + "%";
  };

  const syncWorkspace = () => {
    const ready = activeOutputIndex >= 0 && Boolean(outputs[activeOutputIndex]?.url);
    inspectorEmpty.hidden = ready;
    properties.inert = batchEditing;
    layersContainer.inert = batchEditing;
    addLineButton.disabled = batchEditing;
    frameTemplate.disabled = batchEditing;
    undoButton.disabled = batchEditing || !history.length;
    redoButton.disabled = batchEditing || !redoHistory.length;
    canvasSheet.hidden = !ready;
    for (const control of [...composerTools, zoomOutButton, zoomInButton, fitButton, editorRunButton]) control.disabled = !ready || batchEditing;
    for (const control of [cleanModeButton, textModeButton, browseFilesButton, browseFolderButton, clearButton, projectOpen]) control.disabled = processing || batchEditing;
    projectSave.disabled = !ready || processing || batchEditing;
    templateSave.disabled = !ready || batchEditing;
    templateLoad.disabled = !ready || batchEditing || !templateList.value;
    templateDelete.disabled = batchEditing || !templateList.value;
    templateAll.disabled = !ready || processing || batchEditing || readyOutputs().length < 2;
    replaceAll.disabled = !ready || processing || batchEditing;
    if (batchEditing) button.disabled = true;
    else if (!processing) button.disabled = !selectedFiles.length;
    if (!ready) selectionOutline.hidden = true;
    syncEraser();
  };

  const updateDownloadAll = () => {
    const count = readyOutputs().length;
    downloadAll.disabled = count === 0;
    downloadAll.textContent = count ? `↓ Tải ZIP (${count})` : "↓ Tải ZIP";
  };

  const downloadAllOutputs = async () => {
    const ready = readyOutputs();
    if (!ready.length || batchEditing) return;
    
    downloadAll.disabled = true;
    downloadAll.textContent = "Đang tạo ZIP…";
    try {
      const usedNames = new Set();
      saveActiveEditor();
      const archiveMode = mode;
      const snapshots = ready.map(output => ({
        output: { url: output.url, editor: output.editor ? JSON.parse(JSON.stringify(output.editor)) : null },
        name: outputFileName(output, usedNames)
      }));
      const entries = [];
      for (const snapshot of snapshots) {
        const data = await exportOutput(snapshot.output);
        entries.push({ name: snapshot.name, data: dataUrlBytes(data) });
      }
      const zipUrl = URL.createObjectURL(writeZip(entries));
      const link = document.createElement("a");
      link.href = zipUrl;
      link.download = `kokow-${archiveMode === "clean" ? "localized" : "text"}-images.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(zipUrl), 1000);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Không thể tạo file ZIP", true);
    } finally {
      downloadAll.disabled = false;
      updateDownloadAll();
    }
  };

  const formatBytes = (bytes) => {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle("error", isError);
  };

  const setState = (message, active = false) => {
    state.textContent = message;
    state.classList.toggle("active", active);
  };

  const rasterId = output => output?.rasterId ?? 0;
  const editorSnapshot = () => JSON.stringify({ layers, frame, raster: rasterId(outputs[activeOutputIndex]) });
  const restoreRaster = (output, id) => {
    if (!output?.rasters || !output.rasters.has(id) || rasterId(output) === id) return;
    output.rasterId = id;
    output.url = output.rasters.get(id);
    clearEraserMask();
    result.src = output.url;
    renderBatchResults();
  };
  const commitRaster = (output, url) => {
    if (!output.rasters) { output.rasters = new Map([[0,output.url]]); output.rasterId = 0; output.nextRasterId = 1; }
    rememberHistory();
    const id = output.nextRasterId++;
    output.rasters.set(id,url);
    output.rasterId = id; output.url = url;
    // Limit full-resolution backups. Text-only snapshots contain small numeric revision ids.
    let bytes = Array.from(output.rasters.values()).reduce((sum,value)=>sum+value.length,0);
    while (output.rasters.size > MAX_RASTER_REVISIONS || (bytes > 128*1024*1024 && output.rasters.size > 2)) {
      const oldest = output.rasters.keys().next().value;
      if (oldest === id) break;
      bytes -= output.rasters.get(oldest).length;
      output.rasters.delete(oldest);
      const retained = snapshot => (JSON.parse(snapshot).raster ?? 0) !== oldest;
      history = history.filter(retained); redoHistory = redoHistory.filter(retained);
    }
    result.src = url;
    clearEraserMask(); renderBatchResults(); updateHistoryButtons(); saveActiveEditor();
  };

  const updateHistoryButtons = () => {
    undoButton.disabled = history.length === 0;
    redoButton.disabled = redoHistory.length === 0;
  };

  const rememberHistory = () => {
    const snapshot = editorSnapshot();
    if (history[history.length - 1] !== snapshot) history.push(snapshot);
    if (history.length > 100) history.shift();
    redoHistory = [];
    updateHistoryButtons();
  };

  const resetHistory = () => {
    history = [];
    redoHistory = [];
    updateHistoryButtons();
  };

  const restoreSnapshot = (snapshot) => {
    const parsed = JSON.parse(snapshot);
    clearEraserMask();
    restoreRaster(outputs[activeOutputIndex], parsed.raster ?? 0);
    layers = parsed.layers || [];
    frame = parsed.frame || { template: "none", x: null, y: null, width: null, height: null };
    selectLayer(selectedLayerId === "frame" && frame.template !== "none" ? "frame" : layers.find(layer => layer.id === selectedLayerId)?.id || layers[0]?.id || null);
    frameTemplate.value = frame.template;
    renderLayerControls();
    renderComposition();
  };

  const undo = () => {
    if (batchEditing || !history.length) return;
    const current = editorSnapshot();
    redoHistory.push(current);
    restoreSnapshot(history.pop());
    updateHistoryButtons();
  };

  const redo = () => {
    if (batchEditing || !redoHistory.length) return;
    const current = editorSnapshot();
    history.push(current);
    restoreSnapshot(redoHistory.pop());
    updateHistoryButtons();
  };

  const setComposerTool = (tool) => {
    placement = null; placementPreview.hidden = true;
    composerTool = tool;
    if (tool === "erase") { selectLayer(null); renderLayerControls(); }
    const labels = {
      select: "Chọn lớp để di chuyển",
      text: "Click lên ảnh để thêm text",
      box: "Kéo để tạo khung chữ · chữ tự co vừa khung",
      dimension: "Kéo từ đầu đến cuối đường kích thước · Shift để bắt góc 45°",
      table: "Kéo chọn vùng bảng có sẵn trên ảnh",
      frame: "Click lên ảnh để thêm khung",
      pan: "Kéo để di chuyển khung nhìn",
      erase: "Tô vùng cần xóa trên ảnh nền",
    };
    composerTools.forEach((button) => button.classList.toggle("active", button.dataset.composerTool === tool));
    composerToolLabel.textContent = labels[tool] || labels.select;
    composerCanvasHint.textContent = labels[tool] || labels.select;
    editorStatusLabel.textContent = labels[tool] || labels.select;
    resultCanvas.style.cursor = tool === "pan" ? "grab" : tool === "select" ? "default" : tool === "erase" ? "none" : "crosshair";
    syncEraser();
    if (tool === "erase" && activeOutputIndex >= 0) renderComposition();
    renderSelection();
  };

  const layoutCanvas = () => {
    if (!resultCanvas.width || !resultCanvas.height) return;
    const fit = Math.min((resultMedia.clientWidth - 36) / resultCanvas.width,
      (resultMedia.clientHeight - 36) / resultCanvas.height, 1);
    if (fit <= 0) return;
    const scale = fit * composerZoom;
    canvasSheet.style.width = Math.max(1, Math.round(resultCanvas.width * scale)) + "px";
    canvasSheet.style.height = Math.max(1, Math.round(resultCanvas.height * scale)) + "px";
    zoomValue.textContent = editorStatusZoom.textContent = Math.round(scale * 100) + "%";
  };
  const setComposerZoom = (value) => {
    composerZoom = clamp(value, .25, 5);
    layoutCanvas();
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(layoutCanvas).observe(resultMedia);

  const releasePreviewUrl = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  };

  const releaseQueuePreviewUrls = () => {
    queuePreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    queuePreviewUrls.clear();
  };

  const queuePreviewUrl = (file) => {
    if (!queuePreviewUrls.has(file)) queuePreviewUrls.set(file, URL.createObjectURL(file));
    return queuePreviewUrls.get(file);
  };

  const roundRect = (context, x, y, width, height, radius) => {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    if (typeof context.roundRect === "function") context.roundRect(x, y, width, height, r);
    else context.rect(x, y, width, height);
  };

  const fontFor = (style, size) => `${style.italic ? "italic " : ""}${style.weight} ${size}px "${FONT_FAMILIES.includes(style.font) ? style.font : "Arial"}", sans-serif`;
  const graphemes = value => typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value), item => item.segment)
    : Array.from(value);
  const trackedWidth = (context, value, tracking) => {
    if (!tracking) return context.measureText(value).width;
    const chars = graphemes(value);
    return Math.max(0, chars.reduce((total, char) => total + context.measureText(char).width, 0) + Math.max(0, chars.length - 1) * tracking);
  };
  const wrapText = (context, value, maxWidth, tracking = 0) => {
    const lines = [];
    for (const paragraph of value.split("\n")) {
      let line = "";
      for (const word of paragraph.match(/\S+|\s+/g) || []) {
        if (line && trackedWidth(context, line + word, tracking) > maxWidth) {
          lines.push(line.trimEnd());
          line = "";
        }
        for (const char of graphemes(line ? word : word.trimStart())) {
          if (line && trackedWidth(context, line + char, tracking) > maxWidth) { lines.push(line.trimEnd()); line = ""; }
          line += char;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines.length ? lines : [""];
  };
  const layerLayout = (context, layer, width, height, index) => {
    const style = styleOf(layer);
    const maxSize = clamp(Number(layer.size) || 48, 6, 2000);
    const margin = Math.max(2, Math.round(Math.min(width, height) * .025));
    const fixed = regionLayer(layer);
    const boxWidth = fixed ? Math.max(1,layer.boxWidth) : null, boxHeight = fixed ? Math.max(1,layer.boxHeight) : null;
    const rawPadding = style.background ? Number(style.padding) || 0 : 0;
    const padding = fixed ? Math.min(Math.max(0,rawPadding || 2),boxWidth/4,boxHeight/4) : rawPadding;
    const measure = size => {
      context.font = fontFor(style,size);
      const tracking = Math.max(-size*.3,Number(style.tracking)||0);
      const lineHeight = Math.max(1,size*clamp(Number(style.leading)||1.2,.7,4));
      const lines=wrapText(context,layer.kind==="table"?"":layer.text,fixed?Math.max(1,boxWidth-padding*2):Math.max(size,width-margin*2),tracking);
      const lineWidths=lines.map(line=>trackedWidth(context,line,tracking));
      return {size,tracking,lineHeight,lines,lineWidths};
    };
    let m = measure(maxSize);
    if(fixed && layer.kind !== "table" && layer.boxFit !== false){
      const fits = v => v.lines.length*v.lineHeight<=boxHeight-padding*2 && Math.max(0,...v.lineWidths)<=boxWidth-padding*2;
      if(!fits(m)){
        let lo=1,hi=maxSize;
        for(let i=0;i<12;i++){const mid=(lo+hi)/2;if(fits(measure(mid)))lo=mid;else hi=mid;}
        m=measure(lo);
      }
    }
    const {size,tracking,lineHeight,lines,lineWidths}=m;
    const blockHeight = fixed ? boxHeight : Math.max(size,lines.length*lineHeight)+padding*2;
    const blockWidth = fixed ? boxWidth : Math.max(size/2,...lineWidths)+padding*2;
    if (layer.x == null) layer.x = width / 2;
    if (layer.y == null) layer.y = clamp(height * .82 - index * lineHeight * 1.45, 0, height);
    return { size, style, tracking, lines, lineWidths, lineHeight, padding, blockWidth, blockHeight,
      top: layer.y - blockHeight / 2, left: layer.x - blockWidth / 2,
      right: layer.x + blockWidth / 2, bottom: layer.y + blockHeight / 2 };
  };
  const localPoint = (point, layer) => {
    const a = -(Number(layer.angle) || 0) * Math.PI / 180;
    const dx = point.x - layer.x, dy = point.y - layer.y;
    return { x: layer.x + dx * Math.cos(a) - dy * Math.sin(a), y: layer.y + dx * Math.sin(a) + dy * Math.cos(a) };
  };

  const frameLayout = (width, height) => {
    if (frame.template === "none") return null;
    if (frame.x === null || frame.y === null || frame.width === null || frame.height === null) {
      frame.x = width / 2;
      frame.y = frame.template === "outline" ? height / 2 : height * .78;
      frame.width = frame.template === "outline" ? width * .9 : width * .78;
      frame.height = frame.template === "outline" ? height * .9 : Math.min(height * .9, Math.max(150, height * .14));
    }
    return { left: frame.x - frame.width / 2, top: frame.y - frame.height / 2, right: frame.x + frame.width / 2, bottom: frame.y + frame.height / 2 };
  };

  const drawFrame = (context, width, height) => {
    const bounds = frameLayout(width, height);
    if (!bounds) return;
    const radius = Math.max(12, Math.round(Math.min(width, height) * .02));
    if (frame.template === "outline" || frame.template === "accent") {
      context.save();
      context.lineWidth = Math.max(4, Math.round(Math.min(width, height) * .006));
      context.strokeStyle = frame.template === "accent" ? "#69dfad" : "rgba(20, 28, 27, .72)";
      context.setLineDash(frame.template === "accent" ? [] : [12, 8]);
      roundRect(context, bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top, radius);
      context.stroke();
      context.restore();
      return;
    }
    context.save();
    context.shadowColor = "rgba(0, 0, 0, .22)";
    context.shadowBlur = Math.max(10, height * .015);
    context.shadowOffsetY = Math.max(3, height * .006);
    context.fillStyle = frame.template === "light-card" ? "rgba(255, 255, 255, .86)" :
      frame.template === "dark-card" ? "rgba(8, 13, 13, .82)" : "rgba(8, 13, 13, .72)";
    roundRect(context, bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top, radius);
    context.fill();
    context.restore();
  };

  const drawLayer = (context, layer, layout) => {
    const { size, style, tracking, lines, lineWidths, lineHeight, padding, blockWidth, blockHeight } = layout;
    if(layer.kind === "dimension" && layer.dimLine){
      const n=normal(layer.dimAngle), a=layer.dimAngle*Math.PI/180;
      const cx=layer.x-n.x*layer.dimOffset,cy=layer.y-n.y*layer.dimOffset;
      context.save();context.translate(cx,cy);context.rotate(a);
      context.globalAlpha=clamp(Number(style.opacity)/100,0,1);
      context.strokeStyle=layer.color;context.lineWidth=Math.max(1,size/16);
      const half=layer.dimLength/2,tick=Math.max(3,size/5);
      context.beginPath();context.moveTo(-half,0);context.lineTo(half,0);
      for(const x of [-half,half]){context.moveTo(x,-tick);context.lineTo(x,tick);}
      context.stroke();context.restore();
    }
    context.save();
    context.translate(layer.x, layer.y);
    context.rotate((Number(style.angle) || 0) * Math.PI / 180);
    context.globalAlpha = clamp(Number(style.opacity) / 100, 0, 1);
    if (style.background) {
      context.fillStyle = style.backgroundColor;
      context.fillRect(-blockWidth / 2, -blockHeight / 2, blockWidth, blockHeight);
    }
    if(layer.kind === "table"){
      for(const cell of tableCells(layer)){
        if(!layer.cells[cell.index]?.trim())continue;
        const child={...layer,kind:"box",text:layer.cells[cell.index],x:cell.x,y:cell.y,angle:0,
          boxWidth:cell.width,boxHeight:cell.height,background:false,boxFit:layer.boxFit};
        drawLayer(context,child,layerLayout(context,child,cell.width,cell.height,0));
      }
      context.restore();return;
    }
    if(regionLayer(layer)){context.beginPath();context.rect(-blockWidth/2,-blockHeight/2,blockWidth,blockHeight);context.clip();}
    context.font = fontFor(style, size);
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = Math.max(.01, Number(style.strokeWidth) || 0);
    context.strokeStyle = style.stroke;
    context.fillStyle = layer.color;
    if (style.shadow) {
      context.shadowColor = style.shadowColor;
      context.shadowBlur = style.shadowBlur;
      context.shadowOffsetX = style.shadowX;
      context.shadowOffsetY = style.shadowY;
    }
    lines.forEach((line, index) => {
      const lineWidth = lineWidths[index];
      const contentHeight=lines.length*lineHeight;
      const startY=regionLayer(layer)&&layer.verticalAlign!=="top" ?
        (layer.verticalAlign==="bottom"?blockHeight/2-padding-contentHeight:-contentHeight/2) : -blockHeight/2+padding;
      const y = startY + lineHeight / 2 + lineHeight * index;
      let x = style.align === "left" ? -blockWidth / 2 + padding : style.align === "right" ? blockWidth / 2 - padding - lineWidth : -lineWidth / 2;
      const start = x;
      const draw = value => {
        if (style.strokeWidth > 0) context.strokeText(value, x, y);
        context.fillText(value, x, y);
      };
      if (tracking) {
        for (const char of graphemes(line)) { draw(char); x += context.measureText(char).width + tracking; }
      } else draw(line);
      if (style.underline) context.fillRect(start, y + size * .5, lineWidth, Math.max(1, size / 18));
    });
    context.restore();
  };

  const outlineHandles = () => {
    if (selectionOutline.children.length) return;
    for (const name of ["nw", "n", "ne", "w", "e", "sw", "s", "se", "rotate"]) {
      const handle = document.createElement("span");
      handle.className = "transform-handle handle-" + name;
      handle.dataset.handle = name;
      handle.addEventListener("pointerdown", event => startTransform(event, name));
      selectionOutline.append(handle);
    }
  };
  const renderSelection = () => {
    if (["erase","box","dimension","table"].includes(composerTool)) { selectionOutline.hidden = true; return; }
    const layer = layers.find(item => item.id === selectedLayerId && item.visible !== false && selectableLayer(item));
    if (!resultCanvas.width || !resultCanvas.height) { selectionOutline.hidden = true; return; }
    const bounds = selectedLayerId === "frame" ? frameLayout(resultCanvas.width, resultCanvas.height) : layer
      ? layerLayout(resultCanvas.getContext("2d"), layer, resultCanvas.width, resultCanvas.height, layers.indexOf(layer)) : null;
    if (!bounds) { selectionOutline.hidden = true; return; }
    outlineHandles();
    const w = resultCanvas.width, h = resultCanvas.height;
    Object.assign(selectionOutline.style, {
      left: (bounds.left / w * 100) + "%", top: (bounds.top / h * 100) + "%",
      width: ((bounds.right - bounds.left) / w * 100) + "%", height: ((bounds.bottom - bounds.top) / h * 100) + "%",
      transform: `rotate(${layer?.angle || 0}deg)`
    });
    selectionOutline.classList.toggle("transformable", Boolean(layer && !layer.locked && selectedText().length === 1));
    let grid = selectionOutline.querySelector(".table-guide-grid");
    if(layer?.kind==="table"){
      if(!grid){grid=document.createElement("div");grid.className="table-guide-grid";selectionOutline.append(grid);}
      grid.hidden=false;grid.replaceChildren();
      for(const cell of tableCells(layer)){
        const el=document.createElement("div");
        Object.assign(el.style,{left:(cell.x-cell.width/2+layer.boxWidth/2)/layer.boxWidth*100+"%",
          top:(cell.y-cell.height/2+layer.boxHeight/2)/layer.boxHeight*100+"%",width:cell.width/layer.boxWidth*100+"%",height:cell.height/layer.boxHeight*100+"%"});
        grid.append(el);
      }
    }else if(grid)grid.hidden=true;
    selectionOutline.hidden = false;
  };
  const renderComposition = () => {
    if (!result.complete || !result.naturalWidth) return;
    const width = result.naturalWidth, height = result.naturalHeight;
    editorImageSize.textContent = `${width} × ${height} px`;
    if (resultCanvas.width !== width) resultCanvas.width = width;
    if (resultCanvas.height !== height) resultCanvas.height = height;
    if (composerTool === "erase" && width * height <= 32*1024*1024 && (eraserMask.width !== width || eraserMask.height !== height)) {
      eraserMask.width = width; eraserMask.height = height; clearEraserMask();
    }
    const context = resultCanvas.getContext("2d");
    context.clearRect(0, 0, width, height);
    context.drawImage(result, 0, 0, width, height);
    drawFrame(context, width, height);
    layers.forEach((layer, index) => {
      if (layer.visible !== false && (layer.text.trim() || layer.kind === "dimension" && layer.dimLine)) drawLayer(context, layer, layerLayout(context, layer, width, height, index));
    });
    layoutCanvas();
    renderSelection();
  };

  const saveActiveEditor = () => {
    const output = outputs[activeOutputIndex];
    if (!output?.url) return;
    output.editor = clone({ layers, frame, selectedLayerId, history, redoHistory, composerZoom });
    if (result.complete && result.naturalWidth) {
      output.width = result.naturalWidth; output.height = result.naturalHeight;
    }
  };

  const exportOutput = async (output) => {
    const image = new Image();
    image.src = output.url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const editor = output.editor;
    if (editor) {
      const previousFrame = frame;
      try {
        frame = { ...editor.frame };
        drawFrame(context, canvas.width, canvas.height);
        editor.layers.forEach((layer, index) => {
          if (layer.visible !== false && (layer.text.trim() || layer.kind === "dimension" && layer.dimLine)) {
            const copy = { ...layer };
            drawLayer(context, copy, layerLayout(context, copy, canvas.width, canvas.height, index));
          }
        });
      } finally { frame = previousFrame; }
    }
    return canvas.toDataURL("image/png");
  };

  const renderLayerControls = () => {
    layersContainer.replaceChildren();
    properties.replaceChildren();
    layerCount.textContent = `${layers.length + (frame.template !== "none" ? 1 : 0)} lớp`;
    layers.forEach((layer, index) => {
      const row = document.createElement("div");
      const selected = selectedIds.has(layer.id) || layer.id === selectedLayerId;
      row.className = `text-layer-row${selected ? " active" : ""}`;
      const select = document.createElement("button");
      select.type = "button";
      select.className = "layer-select";
      select.textContent = layer.kind === "table" ? `▦  Bảng ${layer.rows} × ${layer.cols}` : (layer.kind === "dimension" ? "↔  " : layer.kind === "box" ? "▣  " : "T  ") + (layer.text.trim() || `Dòng chữ ${index + 1}`);
      select.title = layer.text || "Chọn lớp chữ";
      select.setAttribute("aria-pressed", String(selected));
      select.addEventListener("click", event => { selectLayer(layer.id, event.shiftKey); renderLayerControls(); renderSelection(); });
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "layer-toggle";
      toggle.textContent = layer.visible === false ? "○" : "◉";
      toggle.title = layer.visible === false ? "Hiện chữ" : "Ẩn chữ";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.setAttribute("aria-pressed", String(layer.visible !== false));
      toggle.addEventListener("click", () => {
        rememberHistory(); layer.visible = layer.visible === false; renderLayerControls(); renderComposition();
      });
      const lock = document.createElement("button");
      lock.className = "layer-toggle"; lock.type = "button"; lock.textContent = layer.locked ? "🔒" : "🔓";
      lock.title = layer.locked ? "Mở khóa" : "Khóa lớp"; lock.setAttribute("aria-label", lock.title);
      lock.addEventListener("click", () => { rememberHistory(); layer.locked = !layer.locked; rerenderEditor(); });
      const remove = document.createElement("button");
      remove.className = "layer-remove";
      remove.type = "button";
      remove.textContent = "×";
      remove.title = "Xóa lớp chữ";
      remove.setAttribute("aria-label", "Xóa lớp chữ");
      remove.addEventListener("click", () => {
        if (layer.locked) return;
        rememberHistory();
        layers = layers.filter(item => item.id !== layer.id);
        selectedIds.delete(layer.id);
        if (selectedLayerId === layer.id) selectLayer(layers.at(-1)?.id || null);
        renderLayerControls(); renderComposition();
      });
      remove.disabled = Boolean(layer.locked);
      row.append(select, toggle, lock, remove);
      layersContainer.append(row);
    });
    if (frame.template !== "none") {
      const row = document.createElement("div");
      row.className = "text-layer-row" + (selectedLayerId === "frame" ? " active" : "");
      const select = document.createElement("button");
      select.type = "button"; select.className = "layer-select"; select.textContent = "□  Khung";
      select.setAttribute("aria-pressed", String(selectedLayerId === "frame"));
      select.addEventListener("click", () => { selectLayer("frame"); renderLayerControls(); renderSelection(); });
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = "layer-remove"; remove.textContent = "×"; remove.setAttribute("aria-label", "Xóa khung");
      remove.addEventListener("click", () => {
        rememberHistory(); frame.template = "none"; frameTemplate.value = "none";
        if (selectedLayerId === "frame") selectedLayerId = null;
        renderLayerControls(); renderComposition();
      });
      row.append(select, remove); layersContainer.append(row);
    }
    const layer = layers.find(item => item.id === selectedLayerId);
    properties.hidden = !layer;
    if (!layer) return;
    const style = styleOf(layer);
    const heading = document.createElement("h3");
    heading.textContent = selectedText().length > 1 ? `Chỉnh ${selectedText().length} lớp` : "Chỉnh sửa chữ";
    const text = document.createElement("textarea");
    text.className = "layer-input"; text.rows = 3; text.maxLength = 4000;
    text.placeholder = "Nhập nội dung chữ…"; text.value = layer.text;
    text.setAttribute("aria-label", "Nội dung chữ");
    text.disabled = layer.locked || selectedText().length > 1;
    text.addEventListener("input", () => {
      rememberHistory(); layer.text = text.value;
      const active = layersContainer.querySelector(".text-layer-row.active .layer-select");
      if (active) active.textContent = "T  " + (layer.text.trim() || "Dòng chữ");
      renderComposition();
    });
    const field = (name, input) => {
      const label = document.createElement("label"); label.append(name, input); return label;
    };
    const control = (key, type, options = {}) => {
      const input = document.createElement(type === "select" ? "select" : "input");
      if (type === "select") {
        options.values.forEach(([value, label]) => {
          const option = document.createElement("option"); option.value = String(value); option.textContent = label; input.append(option);
        });
      } else {
        input.type = type;
        if (type === "number") { input.min = options.min; input.max = options.max; input.step = options.step || 1; }
      }
      if (type === "checkbox") input.checked = Boolean(style[key]);
      else input.value = String(style[key] ?? "");
      input.disabled = selectedText().every(item => item.locked);
      input.addEventListener(type === "number" || type === "color" ? "input" : "change", () => {
        let value = type === "checkbox" ? input.checked : options.numeric ? Number(input.value) : input.value;
        if (type === "number") {
          if (!input.value || !Number.isFinite(Number(input.value))) return;
          value = clamp(Number(input.value), Number(options.min), Number(options.max));
        }
        editSelected(key, value);
      });
      return input;
    };
    const number = (key, label, min, max, step = 1) => field(label, control(key, "number", {min,max,step}));
    const color = (key, label) => field(label, control(key, "color"));
    const check = (key, label) => { const item = field(label, control(key, "checkbox")); item.className = "check-property"; return item; };
    const dropdown = (key, name, values, numeric = false) => field(name, control(key, "select", {values,numeric}));
    const grid = (...items) => { const div = document.createElement("div"); div.className = "property-grid"; div.append(...items); return div; };
    const section = (name, ...items) => { const details = document.createElement("details"); const summary = document.createElement("summary"); summary.textContent = name; details.append(summary, ...items); return details; };
    const actions = document.createElement("div"); actions.className = "layer-actions";
    for (const [label, action] of [["Nhân bản", duplicateSelected], ["↑ Lên", () => reorderSelected(1)], ["↓ Xuống", () => reorderSelected(-1)]]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.addEventListener("click", action); actions.append(b);
    }
    heading.textContent = selectedText().length>1 ? heading.textContent : ({box:"Khung chữ",dimension:"Chú thích kích thước",table:"Bảng thông số"}[layer.kind]||heading.textContent);
    properties.append(heading);
    if(layer.kind !== "table") properties.append(text);
    if(selectedText().length===1 && regionLayer(layer)){
      properties.append(grid(number("boxWidth","Rộng (px)",1,100000),number("boxHeight","Cao (px)",1,100000)),
        grid(check("boxFit","Tự co chữ"),dropdown("verticalAlign","Căn dọc",[["top","Trên"],["center","Giữa"],["bottom","Dưới"]])));
    }
    if(selectedText().length===1 && layer.kind==="dimension"){
      properties.append(number("dimOffset","Lệch khỏi đường (px)",-100000,100000),
        grid(check("dimFollow","Xoay theo đường"),check("dimLine","Vẽ đường đo")));
    }
    if(selectedText().length===1 && layer.kind==="table"){
      const count=(key,label,max)=>{
        const input=document.createElement("input");input.type="number";input.min=1;input.max=max;input.value=layer[key];input.disabled=layer.locked;
        input.addEventListener("change",()=>{
          const count=clamp(Math.round(Number(input.value)||1),1,max);
          rememberHistory();resizeTable(layer,key==="rows"?count:layer.rows,key==="cols"?count:layer.cols);rerenderEditor();
        });return field(label,input);
      };
      properties.append(grid(count("rows","Số hàng",12),count("cols","Số cột",10)));
      const widths=document.createElement("div");widths.className="table-widths";
      layer.columnWeights.forEach((weight,i)=>{
        const input=document.createElement("input");input.type="number";input.min=.1;input.max=100;input.step=.1;input.value=weight;input.disabled=layer.locked;
        input.addEventListener("change",()=>{rememberHistory();layer.columnWeights[i]=clamp(Number(input.value)||1,.1,100);input.value=layer.columnWeights[i];renderComposition();});
        widths.append(field("Cột "+(i+1),input));
      });
      const widthTitle=document.createElement("h3");widthTitle.textContent="Tỷ lệ rộng các cột";
      const cells=document.createElement("div");cells.className="table-inputs";cells.style.gridTemplateColumns=`repeat(${layer.cols}, minmax(90px, 1fr))`;
      layer.cells.forEach((value,i)=>{
        const input=document.createElement("textarea");input.className="table-cell-input";input.rows=2;input.maxLength=1000;input.value=value;input.disabled=layer.locked;
        input.placeholder=`${Math.floor(i/layer.cols)+1}:${i%layer.cols+1}`;
        input.setAttribute("aria-label",`Hàng ${Math.floor(i/layer.cols)+1}, cột ${i%layer.cols+1}`);
        input.addEventListener("input",()=>{rememberHistory();layer.cells[i]=input.value;renderComposition();});cells.append(input);
      });
      properties.append(widthTitle,widths,cells);
    }
    properties.append(actions,
      dropdown("font", "Font chữ", FONT_FAMILIES.map(name => [name, name])),
      grid(number("size","Cỡ chữ (px)",6,2000), color("color","Màu chữ")),
      grid(dropdown("weight","Độ đậm",[[400,"Thường"],[500,"Medium"],[600,"Semi-bold"],[700,"Bold"],[900,"Black"]],true),
        dropdown("align","Căn lề",[["left","Trái"],["center","Giữa"],["right","Phải"]])),
      grid(check("italic","Nghiêng"),check("underline","Gạch chân")),
      grid(number("tracking","Giãn ký tự",-30,300,.5),number("leading","Giãn dòng",.7,4,.1)),
      grid(number("angle","Góc xoay (°)",-180,180),number("opacity","Độ rõ (%)",0,100)),
      section("Viền chữ",grid(color("stroke","Màu viền"),number("strokeWidth","Độ dày",0,100,.5))),
      section("Đổ bóng",check("shadow","Bật bóng"),grid(color("shadowColor","Màu bóng"),number("shadowBlur","Độ mờ",0,100)),grid(number("shadowX","Dịch ngang",-200,200),number("shadowY","Dịch dọc",-200,200))),
      section("Nền chữ",check("background","Bật nền"),grid(color("backgroundColor","Màu nền"),number("padding","Khoảng đệm",0,300))));
  };

  const copySelected = () => { layerClipboard = clone(selectedText()); };
  const pasteSelected = () => {
    if (!layerClipboard.length) return;
    rememberHistory();
    const pasted = layerClipboard.map(item => ({ ...clone(item), id: createLayer().id, locked: false,
      x: clamp((item.x ?? resultCanvas.width / 2) + 12, 0, resultCanvas.width),
      y: clamp((item.y ?? resultCanvas.height / 2) + 12, 0, resultCanvas.height) }));
    layers.push(...pasted);
    selectLayer(pasted.at(-1).id);
    selectedIds = new Set(pasted.map(item => item.id));
    rerenderEditor();
  };
  const duplicateSelected = () => { copySelected(); pasteSelected(); };
  const reorderSelected = direction => {
    if (!selectedText().some(item => !item.locked)) return;
    rememberHistory();
    const ids = new Set(selectedText().filter(item => !item.locked).map(item => item.id));
    for (let i = direction > 0 ? layers.length - 2 : 1; direction > 0 ? i >= 0 : i < layers.length; i -= direction) {
      const other = i + direction;
      if (ids.has(layers[i].id) && !ids.has(layers[other].id)) [layers[i],layers[other]] = [layers[other],layers[i]];
    }
    rerenderEditor();
  };
  const deleteSelected = () => {
    if (selectedLayerId === "frame") { rememberHistory(); frame.template = "none"; frameTemplate.value = "none"; }
    else {
      const ids = new Set(selectedText().filter(item => !item.locked).map(item => item.id));
      if (!ids.size) return;
      rememberHistory(); layers = layers.filter(item => !ids.has(item.id));
    }
    selectLayer(layers.at(-1)?.id || null); rerenderEditor();
  };

  const resetEditor = () => {
    placement=null;placementPreview.hidden=true;
    layers = [createLayer()];
    selectLayer(layers[0].id);
    frame = { template: "none", x: null, y: null, width: null, height: null };
    frameTemplate.value = "none";
    renderLayerControls();
    resetHistory();
    setComposerZoom(1);
  };

  const updateModeUI = () => {
    const clean = mode === "clean";
    cleanModeButton.classList.toggle("active", clean);
    textModeButton.classList.toggle("active", !clean);
    cleanModeButton.setAttribute("aria-selected", String(clean));
    textModeButton.setAttribute("aria-selected", String(!clean));
    modeNote.textContent = clean ? "Ảnh sẽ được làm sạch bằng Zig + ONNX Runtime" : "Ảnh được giữ nguyên · chỉ ghép text trên trình duyệt";
    sourceTitle.textContent = clean ? "Ảnh cần làm sạch" : "Ảnh có sẵn";
    sourceDescription.textContent = clean ? "Tải lên ảnh cần xóa chữ/chi tiết cũ" : "Tải ảnh muốn thêm text, không chạy clean";
    processLabel.textContent = selectedFiles.length
      ? (clean ? `Làm sạch ${selectedFiles.length} ảnh` : `Mở editor với ${selectedFiles.length} ảnh`)
      : (clean ? "Phát hiện và xóa chữ" : "Mở trình ghép text");
  };

  const setMode = (nextMode) => {
    if (processing || batchEditing || mode === nextMode) return;
    mode = nextMode;
    updateModeUI();
    resetSelection();
  };

  const renderQueue = () => {
    fileQueue.replaceChildren();
    selectedFiles.forEach((file, index) => {
      const status = outputs[index]?.status || "queued";
      const item = document.createElement("li");
      item.className = `queue-item queue-${status}`;
      item.title = displayName(file);
      if (index === previewIndex) item.classList.add("active");
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      const select = () => {
        previewIndex = index;
        preview.src = queuePreviewUrl(file);
        activeResultName.textContent = displayName(file);
        renderQueue();
      };
      item.addEventListener("click", select);
      item.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(); } });

      const image = document.createElement("img");
      image.src = queuePreviewUrl(file);
      image.alt = "";
      const meta = document.createElement("div");
      meta.className = "queue-meta";
      const name = document.createElement("span");
      name.className = "queue-name";
      name.textContent = file.name;
      const state = document.createElement("span");
      state.className = "queue-status";
      state.textContent = status === "processing" ? "Đang xử lý" :
        status === "done" ? "Xong" : status === "error" ? "Lỗi" : "Chờ";
      meta.append(name, state);
      item.append(image, meta);
      fileQueue.append(item);
    });
    fileQueue.hidden = selectedFiles.length === 0 || outputs.length > 0;
  };

  const renderBatchResults = () => {
    batchResults.replaceChildren();
    pageCount.textContent = outputs.length;
    outputs.forEach((output, index) => {
      const card = document.createElement("article");
      const outputStatus = output.status || (output.url ? "done" : "queued");
      card.className = `batch-result page-card ${outputStatus}`;
      card.dataset.page = String(index + 1);
      if (index === activeOutputIndex) card.classList.add("active");
      if (output.url) {
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.addEventListener("click", event => { if (!event.target.closest("a,button")) showOutput(index); });
        card.addEventListener("keydown", event => { if (event.target === card && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); showOutput(index); } });
      }
      if (output.url) {
        const image = document.createElement("img");
        image.src = output.url;
        image.alt = output.file.name;
        card.append(image);
      } else if (outputStatus === "error") {
        const error = document.createElement("div");
        error.className = "batch-result-error";
        error.textContent = "Không xử lý được";
        card.append(error);
      } else {
        const placeholder = document.createElement("div");
        placeholder.className = "batch-result-placeholder";
        if (outputStatus === "processing") {
          const spinner = document.createElement("span");
          spinner.className = "batch-result-spinner";
          placeholder.append(spinner);
        }
        const state = document.createElement("small");
        state.textContent = outputStatus === "processing" ? "Đang xử lý…" : "Đang chờ…";
        placeholder.append(state);
        card.append(placeholder);
      }
      const body = document.createElement("div");
      body.className = "batch-result-body";
      const name = document.createElement("div");
      name.className = "batch-result-name";
      name.textContent = displayName(output.file);
      body.append(name);
      const detail = document.createElement("small");
      detail.className = "batch-result-status";
      detail.textContent = outputStatus === "done" ? "Hoàn tất" : outputStatus === "error" ? (output.error || "Lỗi") : outputStatus === "processing" ? "Đang xử lý" : "Đang chờ";
      body.append(detail);
      if (output.url) {
        const actions = document.createElement("div");
        actions.className = "batch-result-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "Chỉnh text";
        edit.addEventListener("click", () => showOutput(index));
        const rawDownload = document.createElement("a");
        rawDownload.href = output.url;
        const extension = output.url.startsWith("data:image/jpeg") ? "jpg" : output.url.startsWith("data:image/webp") ? "webp" : "png";
        rawDownload.download = `kokow-${safeName(output.file)}.${extension}`;
        rawDownload.textContent = mode === "clean" ? "Tải clean" : "Tải ảnh";
        actions.append(edit, rawDownload);
        body.append(actions);
      }
      card.append(body);
      batchResults.append(card);
    });
  };

  const showOutput = (index, shouldScroll = true) => {
    const output = outputs[index];
    if (!output?.url || batchEditing) return;
    if (activeOutputIndex === index) return;
    if (maskBounds && !window.confirm("Vùng tẩy chưa áp dụng sẽ bị bỏ qua. Chuyển ảnh?")) return;
    clearEraserMask();
    saveActiveEditor();
    document.body.classList.add("editor-active");
    activeOutputIndex = index;
    activeResultName.textContent = displayName(output.file);
    editorProjectTitle.textContent = output.file.webkitRelativePath?.split(/[\\/]/)[0] || "Local composition";
    editorPageTitle.textContent = `Page ${index + 1}`;
    editorStatusLabel.textContent = `Page ${index + 1} · ${displayName(output.file)}`;
    activeResultPlaceholder.hidden = true;
    textEditor.hidden = false;
    resultActions.hidden = false;
    resetEditor();
    if (output.editor) {
      ({layers, frame, selectedLayerId, history, redoHistory, composerZoom} = JSON.parse(JSON.stringify(output.editor)));
      selectLayer(selectedLayerId);
      frameTemplate.value = frame.template;
      renderLayerControls();
      updateHistoryButtons();
    }
    result.src = output.url;
    download.href = "#";
    download.download = outputFileName(output, new Set());
    resultSection.hidden = false;
    renderBatchResults();
    if (result.complete) renderComposition();
    syncWorkspace();
    if (shouldScroll && window.matchMedia("(max-width: 760px)").matches) resultSection.scrollIntoView({ block: "start" });
  };

  const canvasPoint = (event) => {
    const bounds = resultCanvas.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * resultCanvas.width / bounds.width, y: (event.clientY - bounds.top) * resultCanvas.height / bounds.height };
  };

  const findTarget = (point) => {
    const context = resultCanvas.getContext("2d");
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const layer = layers[index];
      if (layer.visible === false || !selectableLayer(layer)) continue;
      const layout = layerLayout(context, layer, resultCanvas.width, resultCanvas.height, index);
      const local = localPoint(point, layer);
      if (local.x >= layout.left - 8 && local.x <= layout.right + 8 && local.y >= layout.top - 8 && local.y <= layout.bottom + 8) return { kind: "text", layer };
    }
    const bounds = frameLayout(resultCanvas.width, resultCanvas.height);
    if (bounds && point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom) return { kind: "frame" };
    return null;
  };

  const startTransform = (event, handle) => {
    const layer = selectedText()[0];
    if (batchEditing || !layer || layer.locked || selectedText().length !== 1 || composerTool === "pan") return;
    event.preventDefault(); event.stopPropagation();
    rememberHistory();
    const point = canvasPoint(event);
    const initial = localPoint(point, layer);
    drag = { kind: handle === "rotate" ? "rotate" : "resize", layer, start: point, initial, handle,
      boxWidth:layer.boxWidth,boxHeight:layer.boxHeight,size: layer.size, angle: layer.angle || 0, center: {x:layer.x,y:layer.y},
      tracking: layer.tracking ?? 0, strokeWidth: layer.strokeWidth ?? 2, padding: layer.padding ?? 8,
      shadowBlur: layer.shadowBlur ?? 4, shadowX: layer.shadowX ?? 0, shadowY: layer.shadowY ?? 2 };
    resultCanvas.setPointerCapture(event.pointerId);
  };
  const guideX = document.querySelector("#guide-x"), guideY = document.querySelector("#guide-y");
  const clearGuides = () => { guideX.hidden = guideY.hidden = true; };
  const snap = (value, targets, tolerance) => {
    const closest = targets.reduce((best,target) => Math.abs(value-target) < Math.abs(value-best) ? target : best, Infinity);
    return Math.abs(value-closest) <= tolerance ? closest : value;
  };
  const boundedPoint = p => ({x:clamp(p.x,0,resultCanvas.width),y:clamp(p.y,0,resultCanvas.height)});
  const placementEnd = (start, point, straight) => {
    point=boundedPoint(point);
    if(!straight)return point;
    const dx=point.x-start.x,dy=point.y-start.y,a=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4,l=Math.hypot(dx,dy);
    const ux=Math.cos(a),uy=Math.sin(a);
    const cap=Math.min(l,ux>1e-8?(resultCanvas.width-start.x)/ux:ux< -1e-8?-start.x/ux:Infinity,uy>1e-8?(resultCanvas.height-start.y)/uy:uy< -1e-8?-start.y/uy:Infinity);
    return {x:start.x+ux*cap,y:start.y+uy*cap};
  };
  const createPlacedLayer = (tool,start,end) => {
    const dx=end.x-start.x,dy=end.y-start.y,w=Math.abs(dx),h=Math.abs(dy);
    const center={x:(start.x+end.x)/2,y:(start.y+end.y)/2};
    const layer={...createLayer(),kind:tool,...center,size:Math.max(6,Math.round(Math.min(resultCanvas.width,resultCanvas.height)*.045)),color:"#111111",weight:400,shadow:false,strokeWidth:0};
    if(tool==="dimension"){
      if(Math.hypot(dx,dy)<5)return null;
      let angle=Math.atan2(dy,dx)*180/Math.PI;
      if(angle>90)angle-=180;if(angle<=-90)angle+=180;
      const offset=-Math.max(10,layer.size*.8),n=normal(angle);
      return {...layer,x:center.x+n.x*offset,y:center.y+n.y*offset,angle,dimAngle:angle,dimLength:Math.hypot(dx,dy),dimOffset:offset,dimFollow:true,dimLine:false};
    }
    if(w<5||h<5)return null;
    Object.assign(layer,{boxWidth:w,boxHeight:h,boxFit:true,verticalAlign:"center"});
    if(tool==="table")Object.assign(layer,{text:"Bảng",rows:4,cols:2,columnWeights:[1,1],cells:Array(8).fill(""),color:"#ffffff"});
    return layer;
  };
  const finishDrag = (event) => {
    if(placement?.pointer===event.pointerId){
      const current=placement;placement=null;placementPreview.hidden=true;
      if(resultCanvas.hasPointerCapture(event.pointerId))resultCanvas.releasePointerCapture(event.pointerId);
      if(event.type==="pointercancel")return;
      const layer=createPlacedLayer(current.tool,current.start,placementEnd(current.start,canvasPoint(event),current.tool==="dimension"&&event.shiftKey));
      if(!layer)return;
      rememberHistory();layers.push(layer);selectLayer(layer.id);setComposerTool("select");rerenderEditor();
      if(layer.kind==="table")properties.querySelector(".table-cell-input")?.focus();else openInlineText(layer);
      return;
    }
    if (brushPointer === event.pointerId) {
      brushPointer = null; lastBrushPoint = null;
      if (resultCanvas.hasPointerCapture(event.pointerId)) resultCanvas.releasePointerCapture(event.pointerId);
      syncEraser(); return;
    }
    clearGuides();
    if (panDrag) {
      if (resultCanvas.hasPointerCapture(event.pointerId)) resultCanvas.releasePointerCapture(event.pointerId);
      panDrag = null;
      resultCanvas.classList.remove("is-dragging");
      return;
    }
    if (!drag) return;
    if (resultCanvas.hasPointerCapture(event.pointerId)) resultCanvas.releasePointerCapture(event.pointerId);
    const transformed = drag.kind === "resize" || drag.kind === "rotate";
    drag = null;
    resultCanvas.classList.remove("is-dragging");
    if (transformed) renderLayerControls();
  };

  // Mask is an independent display canvas: it is never included in PNG or ZIP exports.
  function syncEraser() {
    const active = composerTool === "erase" && activeOutputIndex >= 0;
    eraserPanel.hidden = !active;
    eraserMask.hidden = !active;
    if (!active || batchEditing) eraserCursor.hidden = true;
    eraserApply.disabled = !active || !maskBounds || processing || batchEditing || brushPointer !== null;
    eraserClear.disabled = !maskBounds || batchEditing;
    eraserSize.disabled = eraserMode.disabled = eraserSubtract.disabled = batchEditing;
    if (active) {
      selectionOutline.hidden = true;
      textEditor.hidden = true;
    } else if (activeOutputIndex >= 0) textEditor.hidden = false;
  }
  function clearEraserMask() {
    maskBounds = null; brushPointer = null; lastBrushPoint = null;
    eraserMask.getContext("2d").clearRect(0,0,eraserMask.width,eraserMask.height);
    eraserCursor.hidden = true;
    eraserMessage.textContent = "Tô lên chữ hoặc chi tiết cần xóa, rồi bấm Áp dụng.";
    syncEraser();
  }
  function positionEraserCursor(point) {
    const size = Number(eraserSize.value) || 40;
    const w = resultCanvas.width, h = resultCanvas.height;
    if (!w || !h || point.x < 0 || point.y < 0 || point.x > w || point.y > h) { eraserCursor.hidden=true; return; }
    Object.assign(eraserCursor.style,{left:point.x/w*100+"%",top:point.y/h*100+"%",width:size/w*100+"%",height:size/h*100+"%"});
    eraserCursor.hidden = false;
  }
  function paintEraser(from,to) {
    const size = Number(eraserSize.value) || 40;
    const radius = size/2, ctx = eraserMask.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = eraserSubtract.checked ? "destination-out" : "source-over";
    ctx.fillStyle = "#63ffc0"; ctx.strokeStyle = "#63ffc0"; ctx.lineWidth = size; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(from.x,from.y); ctx.lineTo(to.x,to.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(to.x,to.y,radius,0,2*Math.PI); ctx.fill(); ctx.restore();
    if (!eraserSubtract.checked) {
      const box = {x1:Math.max(0,Math.floor(Math.min(from.x,to.x)-radius-1)),y1:Math.max(0,Math.floor(Math.min(from.y,to.y)-radius-1)),
        x2:Math.min(eraserMask.width,Math.ceil(Math.max(from.x,to.x)+radius+1)),y2:Math.min(eraserMask.height,Math.ceil(Math.max(from.y,to.y)+radius+1))};
      maskBounds = maskBounds ? {x1:Math.min(maskBounds.x1,box.x1),y1:Math.min(maskBounds.y1,box.y1),x2:Math.max(maskBounds.x2,box.x2),y2:Math.max(maskBounds.y2,box.y2)} : box;
    }
    positionEraserCursor(to); syncEraser();
  }
  // Boundary statistics determine whether the region is sufficiently flat for cheap interpolation.
  function boundaryStats(pixels, mask, width, height) {
    const sums=[0,0,0], squares=[0,0,0]; let count=0, selected=0, maxGradient=0;
    for (let i=0;i<mask.length;i++) {
      if (!mask[i]) continue;
      selected++;
      const x=i%width,y=Math.floor(i/width);
      const neighbors=[x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1];
      for (const n of neighbors) {
        if (n<0 || mask[n]) continue;
        count++;
        for(let c=0;c<3;c++){ const v=pixels[n*4+c]; sums[c]+=v; squares[c]+=v*v; }
        // Compare the next known pixel away from the mask, not the unwanted content.
        const next=n+(n-i);
        if(next>=0 && next<mask.length && !mask[next] && (Math.abs(n-i)===width || Math.floor(next/width)===Math.floor(n/width))) {
          for(let c=0;c<3;c++) maxGradient=Math.max(maxGradient,Math.abs(pixels[n*4+c]-pixels[next*4+c]));
        }
      }
    }
    const mean=sums.map(v=>count?v/count:0);
    const deviation=Math.max(...squares.map((v,c)=>count?Math.sqrt(Math.max(0,v/count-mean[c]*mean[c])):Infinity));
    return {count,selected,mean,deviation,maxGradient};
  }
  // Interpolate between opposite known pixels, with the shorter span weighted more strongly.
  // All writes are to selected pixels only; source samples are never taken from the mask.
  function fastInpaint(pixels, mask, width, height, stats=boundaryStats(pixels,mask,width,height)) {
    if (!stats.selected || !stats.count) throw new Error("Cần giữ lại một phần nền xung quanh vùng tẩy.");
    const accum=new Float32Array(mask.length*4);
    const scan=(lines,length,stride,step)=>{
      for(let line=0;line<lines;line++){
        let start=0;
        while(start<length){
          const p=line*step+start*stride;
          if(!mask[p]){start++;continue;}
          let end=start+1;
          while(end<length && mask[line*step+end*stride])end++;
          const a=start>0?line*step+(start-1)*stride:-1;
          const b=end<length?line*step+end*stride:-1;
          if(a>=0||b>=0){
            const span=end-start+1,weight=1/(span+(a<0||b<0?32:0));
            for(let k=start;k<end;k++){
              const i=line*step+k*stride,t=(k-start+1)/span,offset=i*4;
              for(let c=0;c<3;c++){
                const v=a<0?pixels[b*4+c]:b<0?pixels[a*4+c]:pixels[a*4+c]*(1-t)+pixels[b*4+c]*t;
                accum[offset+c]+=v*weight;
              }
              accum[offset+3]+=weight;
            }
          }
          start=end;
        }
      }
    };
    scan(height,width,1,width); scan(width,height,width,1);
    const restored=new Uint8ClampedArray(pixels);
    for(let i=0;i<mask.length;i++)if(mask[i]){
      const off=i*4,w=accum[off+3];
      for(let c=0;c<3;c++)restored[off+c]=w?accum[off+c]/w:stats.mean[c];
    }
    return restored;
  }
  function chooseEraserMode(mode,stats) {
    return mode==="auto"?(stats.deviation<=18 && stats.maxGradient<=22?"fast":"ai"):mode;
  }
  // Blend only the innermost mask boundary against the local interpolation, never against the removed object.
  function compositeErased(source, generated, local, mask, width, height, ai) {
    const restored=new Uint8ClampedArray(source);
    for(let i=0;i<mask.length;i++)if(mask[i]){
      const x=i%width,y=Math.floor(i/width),off=i*4;
      const edge=ai && ((x>0&&!mask[i-1])||(x+1<width&&!mask[i+1])||(y>0&&!mask[i-width])||(y+1<height&&!mask[i+width]));
      for(let c=0;c<3;c++)restored[off+c]=edge?generated[off+c]*.65+local[off+c]*.35:generated[off+c];
    }
    return restored;
  }
  function byteBase64(bytes) {
    let raw="";
    for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(raw);
  }
  async function aiInpaint(crop, mask, width, height) {
    const response=await fetch("http://127.0.0.1:8788/inpaint",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({image_base64:crop.toDataURL("image/png").split(",")[1],mask_base64:byteBase64(mask),width,height})
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||payload.mime!=="image/png"||!payload.image_base64)throw new Error(payload.detail||payload.error||"Worker chưa hỗ trợ tẩy AI. Hãy build và khởi động lại worker.");
    const image=new Image();image.src="data:image/png;base64,"+payload.image_base64;await image.decode();
    if(image.naturalWidth!==width||image.naturalHeight!==height)throw new Error("Worker trả ảnh sai kích thước");
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,width,height).data;
  }
  async function applyEraser() {
    if(batchEditing||processing||brushPointer!==null||!maskBounds||!result.complete||!result.naturalWidth)return;
    const output=outputs[activeOutputIndex];if(!output?.url)return;
    batchEditing=true;syncWorkspace();
    eraserMessage.textContent="Đang tái tạo nền…";
    try {
      // Give the UI a chance to show progress before doing CPU work.
      await new Promise(resolve=>setTimeout(resolve,0));
      const width=result.naturalWidth,height=result.naturalHeight;
      const margin=80;
      const x=Math.max(0,maskBounds.x1-margin),y=Math.max(0,maskBounds.y1-margin);
      const w=Math.min(width,maskBounds.x2+margin)-x,h=Math.min(height,maskBounds.y2+margin)-y;
      if(w<1||h<1||w>4096||h>4096||w*h>MAX_ERASE_PIXELS)throw new Error("Vùng tẩy quá lớn. Hãy chia thành nhiều lượt nhỏ (tối đa 4 MP mỗi lượt).");
      const marked=eraserMask.getContext("2d").getImageData(x,y,w,h).data;
      const mask=new Uint8Array(w*h);
      for(let i=0;i<mask.length;i++)mask[i]=marked[i*4+3]>0?255:0;
      const crop=document.createElement("canvas");crop.width=w;crop.height=h;
      const ctx=crop.getContext("2d",{willReadFrequently:true});ctx.drawImage(result,x,y,w,h,0,0,w,h);
      const imageData=ctx.getImageData(0,0,w,h),stats=boundaryStats(imageData.data,mask,w,h);
      if(!stats.selected){clearEraserMask();return;}
      if(!stats.count)throw new Error("Cần để lại nền xung quanh vùng tẩy.");
      const chosen=chooseEraserMode(eraserMode.value||"auto",stats);
      const local=fastInpaint(imageData.data,mask,w,h,stats);
      const generated=chosen==="ai"?await aiInpaint(crop,mask,w,h):local;
      imageData.data.set(compositeErased(imageData.data,generated,local,mask,w,h,chosen==="ai"));
      // Recombine the edited crop with the original background, not the text/frame compositor.
      const full=document.createElement("canvas");full.width=width;full.height=height;
      const fullCtx=full.getContext("2d");fullCtx.drawImage(result,0,0);
      fullCtx.putImageData(imageData,x,y);
      const url=full.toDataURL("image/png");
      if(!url.startsWith("data:image/png;base64,"))throw new Error("Không thể xuất ảnh đã tẩy");
      commitRaster(output,url);
      eraserMessage.textContent=chosen==="ai"?"Đã tẩy bằng LaMa.":"Đã tẩy nhanh bằng nội suy nền.";
      setStatus(eraserMessage.textContent);
    }catch(error){
      eraserMessage.textContent=error.message||"Không thể tẩy vùng ảnh.";setStatus(eraserMessage.textContent,true);
    }finally{batchEditing=false;syncWorkspace();}
  }
  eraserSize.addEventListener("input",()=>{eraserSizeValue.textContent=eraserSize.value+" px";});
  eraserClear.addEventListener("click",clearEraserMask);
  eraserApply.addEventListener("click",applyEraser);

  resultCanvas.addEventListener("pointerdown", (event) => {
    if (batchEditing || !resultCanvas.width) return;
    const point = canvasPoint(event);
    if (["box","dimension","table"].includes(composerTool)) {
      if(event.button!==0 || placement || activeOutputIndex<0)return;
      placement={tool:composerTool,start:boundedPoint(point),pointer:event.pointerId};
      resultCanvas.setPointerCapture(event.pointerId);event.preventDefault();return;
    }
    if (composerTool === "erase") {
      if (processing || !result.complete || !result.naturalWidth || brushPointer !== null || event.button !== 0) return;
      if (resultCanvas.width * resultCanvas.height > 32*1024*1024) { eraserMessage.textContent = "Ảnh quá lớn để tẩy trực tiếp (giới hạn 32 MP)."; return; }
      brushPointer = event.pointerId; lastBrushPoint = point;
      paintEraser(point, point);
      resultCanvas.setPointerCapture(event.pointerId); event.preventDefault(); return;
    }
    if (composerTool === "pan") {
      panDrag = { x: event.clientX, y: event.clientY, left: resultMedia.scrollLeft, top: resultMedia.scrollTop };
      resultCanvas.setPointerCapture(event.pointerId);
      resultCanvas.classList.add("is-dragging");
      event.preventDefault();
      return;
    }
    if (composerTool === "text") {
      rememberHistory();
      const layer = createLayer();
      layer.x = point.x;
      layer.y = point.y;
      layers.push(layer);
      selectLayer(layer.id);
      renderLayerControls();
      properties.querySelector(".layer-input")?.focus();
      event.preventDefault();
      return;
    }
    if (composerTool === "frame" && frame.template === "none") {
      rememberHistory();
      frame.template = "light-card";
      frame.x = null;
      frame.y = null;
      frame.width = null;
      frame.height = null;
      frameTemplate.value = frame.template;
      frameLayout(resultCanvas.width, resultCanvas.height);
      frame.x = clamp(point.x, frame.width / 2, resultCanvas.width - frame.width / 2);
      frame.y = clamp(point.y, frame.height / 2, resultCanvas.height - frame.height / 2);
      renderComposition();
    }
    const target = composerTool === "frame" && frame.template !== "none" ? { kind: "frame" } : findTarget(point);
    if (!target) { selectLayer(null); renderLayerControls(); renderSelection(); return; }
    if (event.shiftKey && target.kind === "text") { selectLayer(target.layer.id, true); rerenderEditor(); return; }
    if (target.kind !== "text" || !selectedIds.has(target.layer.id)) selectLayer(target.kind === "text" ? target.layer.id : "frame");
    else selectedLayerId = target.layer.id;
    renderLayerControls();
    renderSelection();
    if (target.layer?.locked) return;
    rememberHistory();
    drag = {
      kind: target.kind,
      layer: target.layer,
      start: point,
      group: selectedText().filter(item => !item.locked).map(item => ({item, x:item.x ?? resultCanvas.width / 2, y:item.y ?? resultCanvas.height / 2})),
      offsetX: target.kind === "text" ? point.x - target.layer.x : point.x - frame.x,
      offsetY: target.kind === "text" ? point.y - target.layer.y : point.y - frame.y,
    };
    resultCanvas.setPointerCapture(event.pointerId);
    resultCanvas.classList.add("is-dragging");
    event.preventDefault();
  });

  resultCanvas.addEventListener("pointermove", (event) => {
    if(placement?.pointer===event.pointerId){
      const {start,tool}=placement,end=placementEnd(start,canvasPoint(event),tool==="dimension"&&event.shiftKey);
      const dx=end.x-start.x,dy=end.y-start.y, w=resultCanvas.width,h=resultCanvas.height;
      placementPreview.hidden=false;placementPreview.classList.toggle("dimension-preview",tool==="dimension");
      if(tool==="dimension"){
        // Display-space angle/length (canvas is scaled uniformly).
        const rect=resultCanvas.getBoundingClientRect(),sx=rect.width/w,sy=rect.height/h;
        Object.assign(placementPreview.style,{left:start.x/w*100+"%",top:start.y/h*100+"%",width:Math.hypot(dx*sx,dy*sy)+"px",height:"0px",transform:`rotate(${Math.atan2(dy*sy,dx*sx)}rad)`});
      }else Object.assign(placementPreview.style,{left:Math.min(start.x,end.x)/w*100+"%",top:Math.min(start.y,end.y)/h*100+"%",width:Math.abs(dx)/w*100+"%",height:Math.abs(dy)/h*100+"%",transform:"none"});
      event.preventDefault();return;
    }
    if (composerTool === "erase") {
      const point = canvasPoint(event); positionEraserCursor(point);
      if (brushPointer === event.pointerId && !batchEditing) { paintEraser(lastBrushPoint, point); lastBrushPoint = point; event.preventDefault(); }
      return;
    }
    if (panDrag) {
      resultMedia.scrollLeft = panDrag.left - (event.clientX - panDrag.x);
      resultMedia.scrollTop = panDrag.top - (event.clientY - panDrag.y);
      event.preventDefault();
      return;
    }
    if (!drag) return;
    const point = canvasPoint(event);
    if (drag.kind === "text") {
      const w = resultCanvas.width, h = resultCanvas.height;
      const dx = point.x - drag.start.x, dy = point.y - drag.start.y;
      const anchor = drag.group.find(item => item.item === drag.layer);
      const tolerance = w / Math.max(1, resultCanvas.getBoundingClientRect().width) * 7;
      const others = layers.filter(item => !drag.group.some(member => member.item === item) && item.visible !== false && selectableLayer(item));
      const xs = [0,w/2,w,...others.map(item=>item.x).filter(Number.isFinite)];
      const ys = [0,h/2,h,...others.map(item=>item.y).filter(Number.isFinite)];
      const sx = event.altKey ? dx : snap(anchor.x + dx,xs,tolerance) - anchor.x;
      const sy = event.altKey ? dy : snap(anchor.y + dy,ys,tolerance) - anchor.y;
      guideX.hidden = event.altKey || !xs.some(x=>Math.abs(x-anchor.x-sx)<.001);
      guideY.hidden = event.altKey || !ys.some(y=>Math.abs(y-anchor.y-sy)<.001);
      guideX.style.left = (anchor.x+sx)/w*100+"%";
      guideY.style.top = (anchor.y+sy)/h*100+"%";
      drag.group.forEach(({item,x,y}) => { item.x = clamp(x+sx,0,w); item.y = clamp(y+sy,0,h); });
    } else if (drag.kind === "rotate") {
      const angle = p => Math.atan2(p.y - drag.center.y, p.x - drag.center.x);
      let degrees = drag.angle + (angle(point)-angle(drag.start))*180/Math.PI;
      if (event.shiftKey) degrees = Math.round(degrees/15)*15;
      drag.layer.angle = ((degrees+540)%360)-180;
      if(drag.layer.kind==="dimension")drag.layer.dimFollow=false;
    } else if (drag.kind === "resize") {
      const local = localPoint(point, drag.layer);
      const horizontal = /e|w/.test(drag.handle), vertical = /n|s/.test(drag.handle);
      if(regionLayer(drag.layer)){
        if(horizontal)drag.layer.boxWidth=clamp(drag.boxWidth+2*(local.x-drag.initial.x)*(drag.handle.includes("e")?1:-1),1,100000);
        if(vertical)drag.layer.boxHeight=clamp(drag.boxHeight+2*(local.y-drag.initial.y)*(drag.handle.includes("s")?1:-1),1,100000);
        renderComposition();event.preventDefault();return;
      }
      const dist = p => Math.hypot(horizontal?p.x-drag.center.x:0,vertical?p.y-drag.center.y:0);
      const ratio = clamp(dist(local)/Math.max(1,dist(drag.initial)),6/drag.size,2000/drag.size);
      drag.layer.size = Math.round(drag.size * ratio);
      for (const key of ["tracking","strokeWidth","padding","shadowBlur","shadowX","shadowY"]) drag.layer[key] = Math.round(drag[key]*ratio*10)/10;
    } else {
      frame.x = clamp(point.x - drag.offsetX, frame.width / 2, resultCanvas.width - frame.width / 2);
      frame.y = clamp(point.y - drag.offsetY, frame.height / 2, resultCanvas.height - frame.height / 2);
    }
    renderComposition();
    event.preventDefault();
  });
  resultCanvas.addEventListener("pointerup", finishDrag);
  resultCanvas.addEventListener("pointercancel", finishDrag);
  resultCanvas.addEventListener("lostpointercapture", () => { placement=null; placementPreview.hidden=true; drag = null; panDrag = null; brushPointer = null; lastBrushPoint = null; clearGuides(); resultCanvas.classList.remove("is-dragging"); });
  resultCanvas.addEventListener("pointerleave", () => { eraserCursor.hidden = true; });
  resultCanvas.addEventListener("dblclick", event => {
    if (composerTool !== "select") return;
    const hit = findTarget(canvasPoint(event));
    if (hit?.kind !== "text" || hit.layer.locked) return;
    selectLayer(hit.layer.id);
    rerenderEditor();
    if(hit.layer.kind==="table"){
      const point=localPoint(canvasPoint(event),hit.layer),x=point.x-hit.layer.x,y=point.y-hit.layer.y;
      const cell=tableCells(hit.layer).find(c=>Math.abs(x-c.x)<=c.width/2&&Math.abs(y-c.y)<=c.height/2);
      if(cell)properties.querySelectorAll(".table-cell-input")[cell.index]?.focus();
      return;
    }
    openInlineText(hit.layer);
  });
  const openInlineText = layer => {
    inlineText.value = layer.text;
    inlineText.hidden = false;
    inlineText.style.left = clamp(layer.x / resultCanvas.width * 100, 15, 85) + "%";
    inlineText.style.top = clamp(layer.y / resultCanvas.height * 100, 10, 90) + "%";
    inlineText.focus(); inlineText.select();
    let cancelled = false;
    inlineText.onkeydown = event => {
      if (event.key === "Escape") { cancelled = true; inlineText.blur(); }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") inlineText.blur();
    };
    inlineText.onblur = () => {
      inlineText.hidden = true;
      if (!cancelled && layer.text !== inlineText.value) { rememberHistory(); layer.text = inlineText.value.slice(0,4000); rerenderEditor(); }
    };
  };
  document.addEventListener("keydown", event => {
    if (activeOutputIndex < 0 || batchEditing || event.target?.closest?.("input,textarea,select,[contenteditable]")) return;
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (!command && key === "e") { event.preventDefault(); setComposerTool("erase"); }
    else if (key === "escape" && composerTool === "erase") { event.preventDefault(); clearEraserMask(); }
    else if (command && key === "z") { event.preventDefault(); event.shiftKey ? redo() : undo(); }
    else if (command && key === "y") { event.preventDefault(); redo(); }
    else if (command && key === "c" && selectedText().length) { event.preventDefault(); copySelected(); }
    else if (command && key === "v" && layerClipboard.length) { event.preventDefault(); pasteSelected(); }
    else if (command && key === "d") { event.preventDefault(); duplicateSelected(); }
    else if (command && key === "a") { event.preventDefault(); selectedIds = new Set(layers.map(item => item.id)); selectedLayerId = layers.at(-1)?.id || null; rerenderEditor(); }
    else if (key === "delete" || key === "backspace") { event.preventDefault(); deleteSelected(); }
    else if (key === "escape") { setComposerTool("select"); selectLayer(null); rerenderEditor(); }
    else if (["arrowleft","arrowright","arrowup","arrowdown"].includes(key) && selectedText().some(item => !item.locked)) {
      event.preventDefault(); rememberHistory();
      const step = event.shiftKey ? 10 : 1;
      selectedText().filter(item => !item.locked).forEach(item => {
        item.x = clamp((item.x ?? resultCanvas.width/2) + (key === "arrowleft" ? -step : key === "arrowright" ? step : 0),0,resultCanvas.width);
        item.y = clamp((item.y ?? resultCanvas.height/2) + (key === "arrowup" ? -step : key === "arrowdown" ? step : 0),0,resultCanvas.height);
      }); renderComposition();
    }
  });

  addLineButton.addEventListener("click", () => {
    rememberHistory();
    const layer = createLayer();
    layers.push(layer);
    selectLayer(layer.id);
    renderLayerControls();
    renderComposition();
    properties.querySelector(".layer-input")?.focus();
  });

  frameTemplate.addEventListener("change", () => {
    rememberHistory();
    frame.template = frameTemplate.value;
    frame.x = null;
    frame.y = null;
    frame.width = null;
    frame.height = null;
    selectLayer(frame.template === "none" ? layers[0]?.id || null : "frame");
    renderLayerControls();
    renderComposition();
  });

  undoButton.addEventListener("click", undo);
  redoButton.addEventListener("click", redo);
  zoomOutButton.addEventListener("click", () => setComposerZoom(composerZoom - .1));
  zoomInButton.addEventListener("click", () => setComposerZoom(composerZoom + .1));
  fitButton.addEventListener("click", () => setComposerZoom(1));
  composerTools.forEach((button) => button.addEventListener("click", () => setComposerTool(button.dataset.composerTool)));

  const finite = (value, fallback, min, max) => typeof value === "number" && Number.isFinite(value) ? clamp(value,min,max) : fallback;
  const hexColor = (value, fallback) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const cleanLayer = value => {
    if (!value || typeof value !== "object" || typeof value.text !== "string") throw new Error("Lớp chữ không hợp lệ");
    const layer = { ...createLayer(), text: value.text.slice(0,4000) };
    for (const [key,min,max] of [["size",6,2000],["x",-1e7,1e7],["y",-1e7,1e7],["tracking",-600,1e4],["leading",.7,4],["angle",-180,180],["opacity",0,100],["strokeWidth",0,1e4],["shadowBlur",0,1e4],["shadowX",-1e4,1e4],["shadowY",-1e4,1e4],["padding",0,1e4]]) {
      layer[key] = finite(value[key],layer[key],min,max);
    }
    for (const key of ["color","stroke","shadowColor","backgroundColor"]) layer[key] = hexColor(value[key],layer[key]);
    for (const key of ["visible","locked","italic","underline","shadow","background"]) if (typeof value[key] === "boolean") layer[key] = value[key];
    if (FONT_FAMILIES.includes(value.font)) layer.font = value.font;
    if ([400,500,600,700,900].includes(value.weight)) layer.weight = value.weight;
    if (["left","center","right"].includes(value.align)) layer.align = value.align;
    if(["box","table","dimension"].includes(value.kind)){
      layer.kind=value.kind;
      if(regionLayer(layer)){
        layer.boxWidth=finite(value.boxWidth,100,1,100000);layer.boxHeight=finite(value.boxHeight,40,1,100000);
        layer.boxFit=value.boxFit!==false;layer.verticalAlign=["top","center","bottom"].includes(value.verticalAlign)?value.verticalAlign:"center";
      }
      if(layer.kind==="table"){
        layer.text="Bảng";layer.rows=Math.round(finite(value.rows,4,1,12));layer.cols=Math.round(finite(value.cols,2,1,10));
        layer.columnWeights=Array.from({length:layer.cols},(_,i)=>finite(value.columnWeights?.[i],1,.1,100));
        layer.cells=Array.from({length:layer.rows*layer.cols},(_,i)=>typeof value.cells?.[i]==="string"?value.cells[i].slice(0,1000):"");
      }
      if(layer.kind==="dimension"){
        layer.dimAngle=finite(value.dimAngle,0,-180,180);layer.dimLength=finite(value.dimLength,100,1,100000);
        layer.dimOffset=finite(value.dimOffset,-20,-100000,100000);layer.dimFollow=value.dimFollow!==false;layer.dimLine=value.dimLine===true;
      }
    }
    return layer;
  };
  const cleanFrame = value => {
    const fallback = {template:"none",x:null,y:null,width:null,height:null};
    if (!value || !["none","light-card","dark-card","banner","outline","accent"].includes(value.template)) return fallback;
    return {template:value.template,x:finite(value.x,null,-1e7,1e7), y:finite(value.y,null,-1e7,1e7),
      width:finite(value.width,null,1,1e7),height:finite(value.height,null,1,1e7)};
  };
  const validateTemplate = value => {
    if (value?.version !== 1 || !Array.isArray(value.layers) || value.layers.length > 500 ||
      !Number.isFinite(value.width) || !Number.isFinite(value.height) || value.width < 1 || value.height < 1 ||
      value.width > 100000 || value.height > 100000) throw new Error("Bố cục không hợp lệ");
    return {version:1,width:value.width,height:value.height,layers:value.layers.map(cleanLayer),frame:cleanFrame(value.frame)};
  };
  const currentTemplate = () => {
    if (!result.complete || !result.naturalWidth || activeOutputIndex < 0) throw new Error("Chờ ảnh tải xong");
    renderComposition();
    return validateTemplate({version:1,width:result.naturalWidth,height:result.naturalHeight,layers,frame});
  };
  const scaleTemplate = (template, width, height) => {
    const t = validateTemplate(template);
    const sx = width / t.width, sy = height / t.height, scale = Math.min(sx,sy);
    t.layers.forEach(layer => {
      if (layer.x != null) layer.x *= sx;
      if (layer.y != null) layer.y *= sy;
      layer.size = clamp(layer.size * scale,6,2000);
      if(regionLayer(layer)){layer.boxWidth*=sx;layer.boxHeight*=sy;}
      if(layer.kind==="dimension"){
        const a=layer.dimAngle*Math.PI/180,n=normal(layer.dimAngle);
        const vx=Math.cos(a)*sx,vy=Math.sin(a)*sy,newAngle=Math.atan2(vy,vx)*180/Math.PI,newNormal=normal(newAngle);
        const cx=(layer.x??width/2)-n.x*layer.dimOffset*sx,cy=(layer.y??height/2)-n.y*layer.dimOffset*sy;
        layer.dimLength*=Math.hypot(vx,vy);
        layer.dimOffset*=n.x*sx*newNormal.x+n.y*sy*newNormal.y;
        layer.dimAngle=newAngle;layer.x=cx+newNormal.x*layer.dimOffset;layer.y=cy+newNormal.y*layer.dimOffset;
        if(layer.dimFollow)layer.angle=newAngle;
      }
      for (const key of ["tracking","strokeWidth","shadowBlur","shadowX","shadowY","padding"]) layer[key] *= scale;
    });
    if (t.frame.x != null) t.frame.x *= sx;
    if (t.frame.y != null) t.frame.y *= sy;
    if (t.frame.width != null) t.frame.width *= sx;
    if (t.frame.height != null) t.frame.height *= sy;
    return { layers:t.layers,frame:t.frame,selectedLayerId:t.layers[0]?.id || null,history:[],redoHistory:[],composerZoom:1 };
  };
  const readTemplates = () => {
    try {
      const items = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || "[]");
      return Array.isArray(items) ? items.filter(item => typeof item?.name === "string" && item.template).slice(0,50) : [];
    } catch { return []; }
  };
  const refreshTemplates = (selected = "") => {
    templateList.replaceChildren();
    const empty = document.createElement("option"); empty.value = ""; empty.textContent = "Chọn bố cục đã lưu"; templateList.append(empty);
    readTemplates().forEach(item => {
      const option = document.createElement("option"); option.value = item.name; option.textContent = item.name; templateList.append(option);
    });
    templateList.value = selected;
    syncWorkspace();
  };
  const storeTemplates = items => localStorage.setItem(TEMPLATE_KEY, JSON.stringify(items.slice(0,50)));
  const saveTemplate = () => {
    const name = templateName.value.trim().slice(0,80);
    if (!name) { setStatus("Nhập tên bố cục",true); templateName.focus(); return; }
    try {
      const template = currentTemplate(), items = readTemplates();
      const index = items.findIndex(item => item.name === name);
      if (index >= 0) items[index] = {name,template};
      else { if (items.length >= 50) throw new Error("Đã có 50 bố cục"); items.push({name,template}); }
      storeTemplates(items); refreshTemplates(name); setStatus("Đã lưu bố cục " + name);
    } catch(error) { setStatus(error.message,true); }
  };
  const installEditor = editor => {
    layers = editor.layers; frame = editor.frame; selectLayer(editor.selectedLayerId);
    frameTemplate.value = frame.template; rerenderEditor(); updateHistoryButtons();
  };
  const loadTemplate = () => {
    try {
      const item = readTemplates().find(item => item.name === templateList.value);
      if (!item) return;
      const editor = scaleTemplate(item.template,result.naturalWidth,result.naturalHeight);
      rememberHistory(); installEditor(editor); saveActiveEditor(); setStatus("Đã áp dụng bố cục " + item.name);
    } catch(error) { setStatus(error.message,true); }
  };
  const imageDimensions = async output => {
    if (output.width && output.height) return {width:output.width,height:output.height};
    const image = new Image(); image.src = output.url; await image.decode();
    output.width = image.naturalWidth; output.height = image.naturalHeight;
    return {width:output.width,height:output.height};
  };
  const applyAll = async () => {
    if (batchEditing || processing || readyOutputs().length < 2) return;
    if (!window.confirm("Áp dụng bố cục ảnh hiện tại cho tất cả ảnh đã xử lý? Bố cục cũ của từng ảnh có thể hoàn tác.")) return;
    batchEditing = true; syncWorkspace();
    try {
      const template = currentTemplate(); saveActiveEditor();
      const staged = [];
      for (const output of readyOutputs()) {
        if (output === outputs[activeOutputIndex]) continue;
        const {width,height} = await imageDimensions(output);
        const editor = scaleTemplate(template,width,height);
        const previous = output.editor || {layers:[],frame:{template:"none",x:null,y:null,width:null,height:null}};
        editor.history = [...(previous.history || []),JSON.stringify({layers:previous.layers,frame:previous.frame,raster:rasterId(output)})].slice(-100);
        staged.push({output,editor});
      }
      staged.forEach(({output,editor}) => { output.editor = editor; });
      setStatus(`Đã sao chép bố cục sang ${staged.length} ảnh`);
    } catch(error) { setStatus(error.message,true); }
    finally { batchEditing = false; syncWorkspace(); }
  };
  const replaceBatch = () => {
    const from = replaceFrom.value, to = replaceTo.value;
    if (!from) { setStatus("Nhập chữ cần tìm",true); return; }
    if (!window.confirm("Thay nội dung trên tất cả lớp chữ không bị khóa?")) return;
    saveActiveEditor();
    let count = 0;
    for (const output of readyOutputs()) {
      const editor = output.editor;
      if (!editor) continue;
      const matches = editor.layers.filter(layer => !layer.locked && (layer.kind==="table"?layer.cells.some(cell=>cell.includes(from)):layer.text.includes(from)));
      if (!matches.length) continue;
      editor.history = [...(editor.history || []),JSON.stringify({layers:editor.layers,frame:editor.frame,raster:rasterId(output)})].slice(-100);
      editor.redoHistory = [];
      matches.forEach(layer => { if(layer.kind==="table")layer.cells=layer.cells.map(cell=>cell.split(from).join(to).slice(0,1000));else layer.text = layer.text.split(from).join(to).slice(0,4000); count++; });
    }
    const active = outputs[activeOutputIndex]?.editor;
    if (active) { history = active.history; redoHistory = active.redoHistory; installEditor(active); }
    setStatus(`Đã thay nội dung ${count} lớp chữ`);
  };
  const saveProject = () => {
    if (processing || batchEditing) return;
    try {
      saveActiveEditor();
      const project = {version:1,kind:"kokow-image-studio",mode,active:readyOutputs().indexOf(outputs[activeOutputIndex]),images:readyOutputs().map(output => ({
        name:output.file.name,url:output.url,editor:output.editor ? {layers:output.editor.layers,frame:output.editor.frame} : null
      }))};
      // Only image data and non-destructive layer state are stored, not history or filesystem paths.
      const total = project.images.reduce((sum,image)=>sum+image.url.length,0);
      if (total > MAX_PROJECT_BYTES - 1024*1024) throw new Error("Dự án quá lớn (giới hạn 128 MB)");
      const blob = new Blob([JSON.stringify(project)],{type:"application/json"});
      if (blob.size > MAX_PROJECT_BYTES) throw new Error("Dự án quá lớn (giới hạn 128 MB)");
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href=url; link.download="kokow-project.json"; document.body.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setStatus("Đã lưu dự án");
    } catch(error) { setStatus(error.message,true); }
  };
  const openProject = async file => {
    if (processing || batchEditing || !file) return;
    batchEditing = true; syncWorkspace();
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error("Dự án quá lớn (giới hạn 128 MB)");
      const project = JSON.parse(await file.text());
      if (project?.version !== 1 || project.kind !== "kokow-image-studio" || !Array.isArray(project.images) ||
          !project.images.length || project.images.length > MAX_FILES) throw new Error("Không đúng định dạng dự án KokoW");
      const staged = [];
      for (const item of project.images) {
        if (typeof item?.name !== "string" || typeof item.url !== "string" ||
            !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(item.url)) throw new Error("Ảnh dự án không hợp lệ");
        const output = {file:{name:item.name.slice(0,240),size:0},url:item.url,status:"done",error:null};
        // Decode before replacing the current project.
        await imageDimensions(output);
        if (item.editor) {
          if (!Array.isArray(item.editor.layers) || item.editor.layers.length > 500) throw new Error("Lớp dự án không hợp lệ");
          const ls = item.editor.layers.map(cleanLayer);
          output.editor = {layers:ls,frame:cleanFrame(item.editor.frame),selectedLayerId:ls[0]?.id||null,history:[],redoHistory:[],composerZoom:1};
        }
        staged.push(output);
      }
      if ((outputs.length || selectedFiles.length) && !window.confirm("Mở dự án sẽ thay danh sách và bố cục hiện tại. Tiếp tục?")) return;
      batchEditing = false;
      resetSelection();
      mode = project.mode === "clean" ? "clean" : "text";
      updateModeUI();
      outputs = staged; selectedFiles = []; activeOutputIndex = -1;
      document.body.classList.add("has-images","editor-active");
      fileMeta.hidden = false; fileName.textContent = `${outputs.length} ảnh trong dự án`; fileSize.textContent = file.name;
      resultCount.textContent = `${outputs.length}/${outputs.length} ảnh sẵn sàng`; setProgress(outputs.length,outputs.length);
      renderQueue(); renderBatchResults(); updateDownloadAll();
      showOutput(clamp(Number.isInteger(project.active)?project.active:0,0,outputs.length-1),false);
      setStatus("Đã mở dự án");
    } catch(error) { setStatus(error.message,true); }
    finally { batchEditing = false; projectInput.value = ""; syncWorkspace(); }
  };
  templateSave.addEventListener("click", saveTemplate);
  templateLoad.addEventListener("click", loadTemplate);
  templateAll.addEventListener("click", applyAll);
  templateList.addEventListener("change", syncWorkspace);
  templateDelete.addEventListener("click", () => {
    try { storeTemplates(readTemplates().filter(item=>item.name!==templateList.value)); refreshTemplates(); setStatus("Đã xóa bố cục"); }
    catch(error){setStatus(error.message,true);}
  });
  replaceAll.addEventListener("click",replaceBatch);
  projectSave.addEventListener("click",saveProject);
  projectOpen.addEventListener("click",()=>projectInput.click());
  projectInput.addEventListener("change",()=>openProject(projectInput.files[0]));

  const pickFiles = (fileList) => {
    if (processing || batchEditing) return;
    const incoming = Array.from(fileList || []);
    const valid = incoming.filter((file) => ACCEPTED_TYPES.has(file.type) && file.size <= MAX_FILE_SIZE);
    if (!valid.length) {
      setStatus("Không tìm thấy ảnh hợp lệ. Chỉ nhận JPG, PNG hoặc WebP nhỏ hơn 25 MB.", true);
      return;
    }
    releaseQueuePreviewUrls();
    clearEraserMask();
    selectedFiles = valid.slice(0, MAX_FILES);
    document.body.classList.add("has-images");
    previewIndex = 0;
    outputs = [];
    batchResults.replaceChildren();
    pageCount.textContent = selectedFiles.length;
    resultCount.textContent = `0/${selectedFiles.length} ảnh`;
    setProgress(0, selectedFiles.length);
    activeOutputIndex = -1;
    const totalBytes = selectedFiles.reduce((total, file) => total + file.size, 0);
    fileMeta.hidden = false;
    fileName.textContent = selectedFiles.length === 1 ? displayName(selectedFiles[0]) : `${selectedFiles.length} ảnh đã chọn`;
    fileSize.textContent = `${formatBytes(totalBytes)} tổng cộng`;
    fileHint.textContent = selectedFiles.length === 1 ? "Đã chọn · nhấn để đổi ảnh" : `${selectedFiles.length} ảnh trong hàng đợi`;
    renderQueue();
    releasePreviewUrl();
    previewUrl = URL.createObjectURL(selectedFiles[0]);
    preview.src = previewUrl;
    activeResultName.textContent = displayName(selectedFiles[0]);
    editorImageSize.textContent = "—";
    preview.hidden = false;
    empty.hidden = true;
    setState(selectedFiles.length === 1 ? "Đã chọn" : `${selectedFiles.length} ảnh`, true);
    button.disabled = false;
    processLabel.textContent = selectedFiles.length
      ? (mode === "clean" ? `Làm sạch ${selectedFiles.length} ảnh` : `Mở editor với ${selectedFiles.length} ảnh`)
      : (mode === "clean" ? "Phát hiện và xóa chữ" : "Mở trình ghép text");
    resultSection.hidden = true;
    document.body.classList.remove("editor-active");
    resetEditor();
    textEditor.hidden = true;
    resultActions.hidden = true;
    updateDownloadAll();
    syncWorkspace();
    const ignored = incoming.length - selectedFiles.length;
    setStatus(ignored > 0
      ? `Đã thêm ${selectedFiles.length} ảnh · bỏ qua ${ignored} file không hợp lệ.`
      : (mode === "clean" ? `Đã thêm ${selectedFiles.length} ảnh vào hàng đợi làm sạch.` : `Đã thêm ${selectedFiles.length} ảnh để ghép text.`));
  };

  const resetSelection = () => {
    if (processing || batchEditing) return;
    clearEraserMask();
    document.body.classList.remove("has-images");
    releasePreviewUrl();
    releaseQueuePreviewUrls();
    selectedFiles = [];
    outputs = [];
    batchResults.replaceChildren();
    pageCount.textContent = "0";
    resultCount.textContent = "Chưa có ảnh";
    setProgress(0, 0);
    activeResultName.textContent = "";
    editorImageSize.textContent = "—";
    activeOutputIndex = -1;
    input.value = "";
    folderInput.value = "";
    label.textContent = "Kéo thả ảnh vào đây";
    fileHint.textContent = "JPG · PNG · WEBP · tối đa 25 MB / ảnh";
    fileMeta.hidden = true;
    fileQueue.replaceChildren();
    fileQueue.hidden = true;
    dropzone.classList.remove("has-file");
    preview.removeAttribute("src");
    preview.hidden = true;
    empty.hidden = false;
    setState("Chưa có ảnh");
    button.disabled = true;
    processLabel.textContent = mode === "clean" ? "Phát hiện và xóa chữ" : "Mở trình ghép text";
    resultCanvas.width = 0;
    resultCanvas.height = 0;
    activeResultPlaceholder.hidden = false;
    textEditor.hidden = true;
    resultActions.hidden = true;
    resultSection.hidden = true;
    document.body.classList.remove("editor-active");
    resetEditor();
    updateDownloadAll();
    syncWorkspace();
    setStatus(mode === "clean" ? "Sẵn sàng · Chọn ảnh để tiếp tục." : "Sẵn sàng · Chọn ảnh để ghép text.");
  };

  const readAsDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Không thể đọc file ảnh"));
    reader.readAsDataURL(file);
  });

  const processFile = async (file) => {
    const dataUrl = await readAsDataUrl(file);
    const separator = dataUrl.indexOf(",");
    if (separator < 0) throw new Error("Không thể đọc ảnh đã chọn");
    const response = await fetch("http://127.0.0.1:8788/process", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename: file.name, image_base64: dataUrl.slice(separator + 1) }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.detail || payload.error || "Worker không thể xử lý ảnh");
    if (!payload.mime || !payload.image_base64) throw new Error("Worker trả về kết quả không hợp lệ");
    return "data:" + payload.mime + ";base64," + payload.image_base64;
  };

  const collectFolderFiles = async (directory, files = []) => {
    for await (const entry of directory.values()) {
      if (files.length >= MAX_FILES) break;
      if (entry.kind === "file") {
        const file = await entry.getFile();
        if (ACCEPTED_TYPES.has(file.type) && file.size <= MAX_FILE_SIZE) files.push(file);
      } else if (entry.kind === "directory") {
        await collectFolderFiles(entry, files);
      }
    }
    return files;
  };

  const chooseFolder = async (event) => {
    event.stopPropagation();
    if (processing) return;
    folderInput.value = "";
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const directory = await window.showDirectoryPicker({ mode: "read" });
        const files = await collectFolderFiles(directory);
        if (!files.length) {
          setStatus("Folder không có ảnh JPG, PNG hoặc WebP hợp lệ.", true);
          return;
        }
        pickFiles(files);
      } catch (error) {
        if (error?.name !== "AbortError") setStatus("Không thể đọc folder. Hãy kiểm tra quyền truy cập.", true);
      }
      return;
    }
    if ("webkitdirectory" in folderInput) {
      folderInput.click();
      return;
    }
    setStatus("Trình duyệt này chưa hỗ trợ chọn folder. Hãy dùng Chrome hoặc Edge.", true);
  };

  browseFilesButton.addEventListener("click", () => {
    input.value = "";
    input.click();
  });
  browseFolderButton.addEventListener("click", chooseFolder);
  input.addEventListener("change", () => pickFiles(input.files));
  folderInput.addEventListener("change", () => pickFiles(folderInput.files));
  dropzone.addEventListener("click", (event) => {
    if (!processing && !event.target.closest("button")) input.click();
  });
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!processing) input.click();
    }
  });
  ["dragenter", "dragover"].forEach((name) => dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  }));
  ["dragleave", "drop"].forEach((name) => dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  }));
  dropzone.addEventListener("drop", (event) => pickFiles(event.dataTransfer?.files));
  clearButton.addEventListener("click", resetSelection);
  downloadAll.addEventListener("click", downloadAllOutputs);
  editorRunButton.addEventListener("click", () => {
    renderComposition();
    setStatus("Preview đã cập nhật trên canvas · không chạy thêm model.");
  });
  result.addEventListener("load", renderComposition);
  preview.addEventListener("load", () => {
    if (!document.body.classList.contains("editor-active")) editorImageSize.textContent = `${preview.naturalWidth} × ${preview.naturalHeight} px`;
  });
  download.addEventListener("click", event => {
    if (batchEditing || !result.complete || !result.naturalWidth || activeOutputIndex < 0) { event.preventDefault(); return; }
    try {
      renderComposition();
      download.href = resultCanvas.toDataURL("image/png");
    } catch {
      event.preventDefault();
      setStatus("Không thể xuất ảnh PNG", true);
    }
  });

  button.addEventListener("click", async () => {
    if (!selectedFiles.length || processing || batchEditing) return;
    clearEraserMask();
    processing = true;
    button.disabled = true;
    processLabel.textContent = mode === "clean" ? "Đang làm sạch…" : "Đang mở ảnh…";
    clearButton.disabled = true;
    outputs = selectedFiles.map((file) => ({ file, url: null, error: null, status: "queued" }));
    activeOutputIndex = -1;
    updateDownloadAll();
    activeResultPlaceholder.hidden = false;
    textEditor.hidden = true;
    resultActions.hidden = true;
    resultCanvas.width = 0;
    resultCanvas.height = 0;
    resultSummaryLabel.textContent = mode === "clean" ? "PROCESSING" : "PREPARING";
    resultSummaryDetail.textContent = mode === "clean" ? "Đang làm sạch lần lượt từng ảnh" : "Đang mở ảnh để ghép text";
    resultSection.hidden = false;
    document.body.classList.add("editor-active");
    syncWorkspace();
    renderQueue();
    renderBatchResults();
    const count = selectedFiles.length;
    resultCount.textContent = `0/${count} ảnh đang xử lý`;
    setProgress(0, count);
    for (let index = 0; index < count; index += 1) {
      const file = selectedFiles[index];
      outputs[index].status = "processing";
      renderQueue();
      setState(`${index + 1}/${count}`, true);
      setStatus(mode === "clean"
        ? `Đang làm sạch ${index + 1}/${count} · ${displayName(file)}`
        : `Đang mở ảnh ${index + 1}/${count} · ${displayName(file)}`);
      try {
        const url = mode === "clean" ? await processFile(file) : await readAsDataUrl(file);
        outputs[index].url = url;
        outputs[index].status = "done";
      } catch (error) {
        outputs[index].error = error instanceof Error ? error.message : "Không thể xử lý";
        outputs[index].status = "error";
      }
      renderQueue();
      renderBatchResults();
      updateDownloadAll();
      const readyCount = outputs.filter((output) => output.url).length;
      const activeCount = outputs.filter((output) => output.status === "processing" || output.status === "queued").length;
      resultCount.textContent = activeCount
        ? `${readyCount}/${count} ảnh sẵn sàng · ${activeCount} đang xử lý`
        : `${readyCount}/${count} ảnh sẵn sàng`;
      setProgress(index + 1, count);
      if (outputs[index].url && activeOutputIndex < 0) showOutput(index, false);
    }
    const successCount = outputs.filter((output) => output.url).length;
    const failedCount = outputs.length - successCount;
    if (successCount) {
      resultSection.hidden = false;
      resultCount.textContent = `${successCount}/${count} ảnh đã sẵn sàng`;
      resultSummaryLabel.textContent = mode === "clean" ? "CLEAN COMPLETE" : "TEXT READY";
      resultSummaryDetail.textContent = mode === "clean"
        ? "Đã làm sạch bởi Zig + ONNX Runtime"
        : "Ảnh gốc được giữ nguyên để ghép text";
      if (activeOutputIndex < 0) showOutput(outputs.findIndex((output) => output.url));
      setState("Hoàn tất", true);
      setStatus(failedCount
        ? `Hoàn tất ${successCount} ảnh · ${failedCount} ảnh lỗi.`
        : (mode === "clean"
          ? `Hoàn tất · ${successCount} ảnh đã được clean.`
          : `Đã mở ${successCount} ảnh · sẵn sàng ghép text.`));
    } else {
      setState("Có lỗi");
      resultSection.hidden = true;
      document.body.classList.remove("editor-active");
      setStatus("Không có ảnh nào được xử lý thành công.", true);
    }
    updateDownloadAll();
    processing = false;
    syncWorkspace();
    clearButton.disabled = false;
    button.disabled = selectedFiles.length === 0;
    updateModeUI();
  });

  cleanModeButton.addEventListener("click", () => setMode("clean"));
  textModeButton.addEventListener("click", () => setMode("text"));
  updateModeUI();
  setComposerTool("select");
  updateHistoryButtons();
  resetEditor();
  refreshTemplates();
  syncWorkspace();
})();



