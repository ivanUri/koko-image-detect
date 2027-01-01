(() => {
  const MAX_FILE_SIZE = 25 * 1024 * 1024;
  const MAX_FILES = 100;
  const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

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

  const createLayer = () => ({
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

  const updateDownloadAll = () => {
    const count = readyOutputs().length;
    downloadAll.disabled = count === 0;
    downloadAll.textContent = count ? `Tải toàn bộ (${count})` : "Tải toàn bộ (.zip)";
  };

  const downloadAllOutputs = async () => {
    const ready = readyOutputs();
    if (!ready.length) return;
    const previousLabel = downloadAll.textContent;
    downloadAll.disabled = true;
    downloadAll.textContent = "Đang tạo ZIP…";
    try {
      const usedNames = new Set();
      const entries = ready.map((output) => ({
        name: outputFileName(output, usedNames),
        data: dataUrlBytes(output.url),
      }));
      const zipUrl = URL.createObjectURL(writeZip(entries));
      const link = document.createElement("a");
      link.href = zipUrl;
      link.download = `kokow-${mode === "clean" ? "localized" : "text"}-images.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(zipUrl), 1000);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Không thể tạo file ZIP", true);
    } finally {
      downloadAll.disabled = false;
      downloadAll.textContent = previousLabel;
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

  const editorSnapshot = () => JSON.stringify({ layers, frame });

  const updateHistoryButtons = () => {
    undoButton.disabled = history.length === 0;
    redoButton.disabled = redoHistory.length === 0;
  };

  const rememberHistory = () => {
    const snapshot = editorSnapshot();
    if (history[history.length - 1] !== snapshot) history.push(snapshot);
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
    layers = parsed.layers || [];
    frame = parsed.frame || { template: "none", x: null, y: null, width: null, height: null };
    selectedLayerId = layers[0]?.id || null;
    frameTemplate.value = frame.template;
    renderLayerControls();
    renderComposition();
  };

  const undo = () => {
    if (!history.length) return;
    const current = editorSnapshot();
    redoHistory.push(current);
    restoreSnapshot(history.pop());
    updateHistoryButtons();
  };

  const redo = () => {
    if (!redoHistory.length) return;
    const current = editorSnapshot();
    history.push(current);
    restoreSnapshot(redoHistory.pop());
    updateHistoryButtons();
  };

  const setComposerTool = (tool) => {
    composerTool = tool;
    const labels = {
      select: "Chọn lớp để di chuyển",
      text: "Click lên ảnh để thêm text",
      frame: "Click lên ảnh để thêm khung",
      pan: "Kéo để di chuyển khung nhìn",
    };
    composerTools.forEach((button) => button.classList.toggle("active", button.dataset.composerTool === tool));
    composerToolLabel.textContent = labels[tool] || labels.select;
    composerCanvasHint.textContent = labels[tool] || labels.select;
    editorStatusLabel.textContent = labels[tool] || labels.select;
    resultCanvas.style.cursor = tool === "pan" ? "grab" : "crosshair";
  };

  const setComposerZoom = (value) => {
    composerZoom = clamp(value, .5, 2.5);
    zoomValue.textContent = `${Math.round(composerZoom * 100)}%`;
    editorStatusZoom.textContent = `${Math.round(composerZoom * 100)}%`;
    resultCanvas.style.transform = `scale(${composerZoom})`;
  };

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

  const wrapText = (context, value, maxWidth) => {
    const lines = [];
    let line = "";
    for (const character of Array.from(value)) {
      if (character === "\n") {
        lines.push(line);
        line = "";
        continue;
      }
      const next = line + character;
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = character;
      } else line = next;
    }
    if (line || lines.length === 0) lines.push(line);
    return lines;
  };

  const layerLayout = (context, layer, width, height, index) => {
    const size = clamp(Number(layer.size) || 48, 12, 240);
    context.font = `600 ${size}px Arial, "Segoe UI", sans-serif`;
    const margin = Math.max(24, Math.round(Math.min(width, height) * .035));
    const lineHeight = Math.round(size * 1.2);
    const lines = wrapText(context, layer.text.trim(), width - margin * 2);
    const lineWidths = lines.map((line) => context.measureText(line).width);
    const blockHeight = lines.length * lineHeight;
    if (layer.x === null) layer.x = width / 2;
    if (layer.y === null) layer.y = height * .82 - index * lineHeight * 1.45;
    return {
      size,
      lines,
      lineHeight,
      top: layer.y - blockHeight / 2,
      left: layer.x - Math.max(...lineWidths, 1) / 2,
      right: layer.x + Math.max(...lineWidths, 1) / 2,
      bottom: layer.y + blockHeight / 2,
    };
  };

  const frameLayout = (width, height) => {
    if (frame.template === "none") return null;
    if (frame.x === null) {
      frame.x = width / 2;
      frame.y = frame.template === "outline" ? height / 2 : height * .78;
      frame.width = frame.template === "outline" ? width * .9 : width * .78;
      frame.height = frame.template === "outline" ? height * .9 : Math.max(150, height * .14);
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
    const { size, lines, lineHeight, top } = layout;
    context.save();
    context.font = `600 ${size}px Arial, "Segoe UI", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = Math.max(2, size * .065);
    context.strokeStyle = "rgba(0, 0, 0, .52)";
    context.fillStyle = layer.color;
    context.shadowColor = "rgba(0, 0, 0, .24)";
    context.shadowBlur = Math.max(2, size * .08);
    context.shadowOffsetY = Math.max(1, size * .03);
    lines.forEach((line, index) => {
      const y = top + lineHeight / 2 + index * lineHeight;
      context.strokeText(line, layer.x, y);
      context.fillText(line, layer.x, y);
    });
    context.restore();
  };

  const renderComposition = () => {
    if (!result.complete || !result.naturalWidth) return;
    const width = result.naturalWidth;
    const height = result.naturalHeight;
    editorImageSize.textContent = `${width} × ${height} px`;
    resultCanvas.width = width;
    resultCanvas.height = height;
    const context = resultCanvas.getContext("2d");
    context.clearRect(0, 0, width, height);
    context.drawImage(result, 0, 0, width, height);
    drawFrame(context, width, height);
    layers.forEach((layer, index) => {
      if (layer.visible !== false && layer.text.trim()) drawLayer(context, layer, layerLayout(context, layer, width, height, index));
    });
    try { download.href = resultCanvas.toDataURL("image/png"); } catch { download.href = result.src; }
  };

  const renderLayerControls = () => {
    layersContainer.replaceChildren();
    layerCount.textContent = `${layers.length} lớp`;
    layers.forEach((layer, index) => {
      const row = document.createElement("div");
      row.className = `text-layer-row${layer.id === selectedLayerId ? " active" : ""}`;
      row.addEventListener("click", () => {
        selectedLayerId = layer.id;
        renderLayerControls();
      });
      const handle = document.createElement("span");
      handle.className = "layer-drag-handle";
      handle.textContent = "⠿";
      handle.title = "Kéo dòng này trên ảnh";
      const text = document.createElement("input");
      text.className = "layer-input";
      text.type = "text";
      text.maxLength = 120;
      text.placeholder = `Dòng text ${index + 1}…`;
      text.value = layer.text;
      text.setAttribute("aria-label", `Nội dung dòng ${index + 1}`);
      const size = document.createElement("input");
      size.className = "layer-size";
      size.type = "number";
      size.min = "12";
      size.max = "240";
      size.value = String(layer.size);
      size.title = "Cỡ chữ";
      const color = document.createElement("input");
      color.className = "layer-color";
      color.type = "color";
      color.value = layer.color;
      color.title = "Màu chữ";
      const remove = document.createElement("button");
      remove.className = "layer-remove";
      remove.type = "button";
      remove.textContent = "×";
      remove.title = "Xóa dòng text";
      remove.disabled = layers.length === 1;
      text.addEventListener("input", () => { rememberHistory(); selectedLayerId = layer.id; layer.text = text.value; renderComposition(); });
      size.addEventListener("input", () => { rememberHistory(); selectedLayerId = layer.id; layer.size = clamp(Number.parseInt(size.value, 10) || 48, 12, 240); renderComposition(); });
      color.addEventListener("input", () => { rememberHistory(); selectedLayerId = layer.id; layer.color = color.value; renderComposition(); });
      remove.addEventListener("click", (event) => {
        event.stopPropagation();
        rememberHistory();
        layers = layers.filter((item) => item.id !== layer.id);
        selectedLayerId = layers.at(-1)?.id || null;
        renderLayerControls();
        renderComposition();
      });
      row.append(handle, text, size, color, remove);
      layersContainer.append(row);
    });
  };

  const resetEditor = () => {
    layers = [createLayer()];
    selectedLayerId = layers[0].id;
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
    if (mode === nextMode) return;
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
    fileQueue.hidden = selectedFiles.length === 0;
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
      if (output.url) {
        const actions = document.createElement("div");
        actions.className = "batch-result-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "Chỉnh text";
        edit.addEventListener("click", () => showOutput(index));
        const rawDownload = document.createElement("a");
        rawDownload.href = output.url;
        rawDownload.download = `kokow-${safeName(output.file)}.png`;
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
    if (!output?.url) return;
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
    result.src = output.url;
    download.href = output.url;
    download.download = outputFileName(output, new Set());
    resultSection.hidden = false;
    renderBatchResults();
    if (result.complete) renderComposition();
    if (shouldScroll) resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const canvasPoint = (event) => {
    const bounds = resultCanvas.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * resultCanvas.width / bounds.width, y: (event.clientY - bounds.top) * resultCanvas.height / bounds.height };
  };

  const findTarget = (point) => {
    const context = resultCanvas.getContext("2d");
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const layer = layers[index];
      if (layer.visible === false || !layer.text.trim()) continue;
      const layout = layerLayout(context, layer, resultCanvas.width, resultCanvas.height, index);
      if (point.x >= layout.left - 14 && point.x <= layout.right + 14 && point.y >= layout.top - 14 && point.y <= layout.bottom + 14) return { kind: "text", layer };
    }
    const bounds = frameLayout(resultCanvas.width, resultCanvas.height);
    if (bounds && point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom) return { kind: "frame" };
    return null;
  };

  const finishDrag = (event) => {
    if (panDrag) {
      if (resultCanvas.hasPointerCapture(event.pointerId)) resultCanvas.releasePointerCapture(event.pointerId);
      panDrag = null;
      resultCanvas.classList.remove("is-dragging");
      return;
    }
    if (!drag) return;
    if (resultCanvas.hasPointerCapture(event.pointerId)) resultCanvas.releasePointerCapture(event.pointerId);
    drag = null;
    resultCanvas.classList.remove("is-dragging");
  };

  resultCanvas.addEventListener("pointerdown", (event) => {
    if (!resultCanvas.width) return;
    const point = canvasPoint(event);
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
      selectedLayerId = layer.id;
      renderLayerControls();
      layersContainer.querySelector(".text-layer-row:last-child .layer-input")?.focus();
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
      renderComposition();
    }
    const target = findTarget(point);
    if (!target) return;
    selectedLayerId = target.kind === "text" ? target.layer.id : null;
    renderLayerControls();
    rememberHistory();
    drag = {
      kind: target.kind,
      layer: target.layer,
      offsetX: target.kind === "text" ? point.x - target.layer.x : point.x - frame.x,
      offsetY: target.kind === "text" ? point.y - target.layer.y : point.y - frame.y,
    };
    resultCanvas.setPointerCapture(event.pointerId);
    resultCanvas.classList.add("is-dragging");
    event.preventDefault();
  });

  resultCanvas.addEventListener("pointermove", (event) => {
    if (panDrag) {
      resultMedia.scrollLeft = panDrag.left - (event.clientX - panDrag.x);
      resultMedia.scrollTop = panDrag.top - (event.clientY - panDrag.y);
      event.preventDefault();
      return;
    }
    if (!drag) return;
    const point = canvasPoint(event);
    if (drag.kind === "text") {
      drag.layer.x = clamp(point.x - drag.offsetX, 0, resultCanvas.width);
      drag.layer.y = clamp(point.y - drag.offsetY, 0, resultCanvas.height);
    } else {
      frame.x = clamp(point.x - drag.offsetX, frame.width / 2, resultCanvas.width - frame.width / 2);
      frame.y = clamp(point.y - drag.offsetY, frame.height / 2, resultCanvas.height - frame.height / 2);
    }
    renderComposition();
    event.preventDefault();
  });
  resultCanvas.addEventListener("pointerup", finishDrag);
  resultCanvas.addEventListener("pointercancel", finishDrag);
  resultCanvas.addEventListener("lostpointercapture", () => { drag = null; resultCanvas.classList.remove("is-dragging"); });

  addLineButton.addEventListener("click", () => {
    rememberHistory();
    const layer = createLayer();
    layers.push(layer);
    selectedLayerId = layer.id;
    renderLayerControls();
    renderComposition();
    layersContainer.querySelector(".text-layer-row:last-child .layer-input")?.focus();
  });

  frameTemplate.addEventListener("change", () => {
    rememberHistory();
    frame.template = frameTemplate.value;
    frame.x = null;
    frame.y = null;
    frame.width = null;
    frame.height = null;
    renderComposition();
  });

  undoButton.addEventListener("click", undo);
  redoButton.addEventListener("click", redo);
  zoomOutButton.addEventListener("click", () => setComposerZoom(composerZoom - .1));
  zoomInButton.addEventListener("click", () => setComposerZoom(composerZoom + .1));
  fitButton.addEventListener("click", () => setComposerZoom(1));
  composerTools.forEach((button) => button.addEventListener("click", () => setComposerTool(button.dataset.composerTool)));

  const pickFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    const valid = incoming.filter((file) => ACCEPTED_TYPES.has(file.type) && file.size <= MAX_FILE_SIZE);
    if (!valid.length) {
      setStatus("Không tìm thấy ảnh hợp lệ. Chỉ nhận JPG, PNG hoặc WebP nhỏ hơn 25 MB.", true);
      return;
    }
    releaseQueuePreviewUrls();
    selectedFiles = valid.slice(0, MAX_FILES);
    outputs = [];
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
    const ignored = incoming.length - selectedFiles.length;
    setStatus(ignored > 0
      ? `Đã thêm ${selectedFiles.length} ảnh · bỏ qua ${ignored} file không hợp lệ.`
      : (mode === "clean" ? `Đã thêm ${selectedFiles.length} ảnh vào hàng đợi làm sạch.` : `Đã thêm ${selectedFiles.length} ảnh để ghép text.`));
  };

  const resetSelection = () => {
    releasePreviewUrl();
    releaseQueuePreviewUrls();
    selectedFiles = [];
    outputs = [];
    activeOutputIndex = -1;
    input.value = "";
    folderInput.value = "";
    label.textContent = mode === "clean" ? "Chọn ảnh hoặc cả folder" : "Chọn ảnh có sẵn hoặc cả folder";
    fileHint.textContent = mode === "clean" ? "Kéo thả hoặc chọn từ máy tính" : "Chọn ảnh để vào editor trực tiếp";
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
    if (!event.target.closest("button")) input.click();
  });
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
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

  button.addEventListener("click", async () => {
    if (!selectedFiles.length || processing) return;
    processing = true;
    button.disabled = true;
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
    renderQueue();
    renderBatchResults();
    const count = selectedFiles.length;
    resultCount.textContent = `0/${count} ảnh đang xử lý`;
    requestAnimationFrame(() => resultSection.scrollIntoView({ behavior: "smooth", block: "start" }));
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
      if (outputs[index].url) showOutput(index, false);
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
      setStatus("Không có ảnh nào được xử lý thành công.", true);
    }
    updateDownloadAll();
    processing = false;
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
})();
