/* 回忆时间轴：内置文案只读，新增内容存入 IndexedDB；不可用时回退 localStorage。 */
(function () {
  "use strict";

  var DATA = window.HER_SITE_DATA;
  if (!DATA) return;

  var STORAGE = DATA.config.storage;
  var BUILT_IN = Array.isArray(DATA.initialMemories) ? DATA.initialMemories : [];
  var DB_STORE = "memories";
  var MAX_IMAGE_BYTES = 1024 * 1024;
  var MAX_IMPORT_BYTES = 20 * 1024 * 1024;

  var el = {
    grid: document.getElementById("memoryGrid"),
    months: document.getElementById("memoryMonths"),
    scroll: document.getElementById("memoryScroll"),
    add: document.getElementById("memoryAdd"),
    export: document.getElementById("memoryExport"),
    import: document.getElementById("memoryImport"),
    importInput: document.getElementById("memoryImportInput"),
    editor: document.getElementById("memoryEditor"),
    form: document.getElementById("memoryForm"),
    close: document.getElementById("memoryEditorClose"),
    date: document.getElementById("memoryDate"),
    title: document.getElementById("memoryTitle"),
    text: document.getElementById("memoryText"),
    image: document.getElementById("memoryImage"),
    imageStatus: document.getElementById("memoryImageStatus"),
    error: document.getElementById("memoryFormError"),
    save: document.getElementById("memorySave"),
    toast: document.getElementById("toast")
  };

  if (!el.grid || !el.form) return;

  var dbPromise = null;
  var fallbackMode = false;
  var customMemories = [];
  var selectedImage = null;
  var imageTask = 0;
  var toastTimer = 0;
  var lastFocused = null;

  function showToast(text) {
    el.toast.textContent = text;
    el.toast.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.toast.classList.remove("is-show");
    }, 2200);
  }

  function openDatabase() {
    if (dbPromise) return dbPromise;
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB unavailable"));

    dbPromise = new Promise(function (resolve, reject) {
      var request = window.indexedDB.open(STORAGE.memoriesDB, 1);
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE, { keyPath: "id" });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error("Database open failed")); };
      request.onblocked = function () { reject(new Error("Database blocked")); };
    });

    return dbPromise;
  }

  function readFallback() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(STORAGE.memoriesFallback) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function writeFallback(records) {
    /* 此处不吞掉容量异常，必须提醒用户导出备份。 */
    window.localStorage.setItem(STORAGE.memoriesFallback, JSON.stringify(records));
    customMemories = records;
  }

  function loadCustomMemories() {
    return openDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(DB_STORE, "readonly");
        var request = transaction.objectStore(DB_STORE).getAll();
        request.onsuccess = function () { resolve(request.result || []); };
        request.onerror = function () { reject(request.error || new Error("Database read failed")); };
      });
    }).then(function (records) {
      customMemories = records;
      return records;
    }).catch(function () {
      fallbackMode = true;
      customMemories = readFallback();
      return customMemories;
    });
  }

  function saveRecord(record) {
    if (fallbackMode) {
      var fallbackRecords = customMemories.filter(function (item) { return item.id !== record.id; });
      fallbackRecords.push(record);
      writeFallback(fallbackRecords);
      return Promise.resolve();
    }

    return openDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(DB_STORE, "readwrite");
        transaction.objectStore(DB_STORE).put(record);
        transaction.oncomplete = resolve;
        transaction.onerror = function () { reject(transaction.error || new Error("Database write failed")); };
        transaction.onabort = function () { reject(transaction.error || new Error("Database write aborted")); };
      });
    }).then(function () {
      customMemories = customMemories.filter(function (item) { return item.id !== record.id; });
      customMemories.push(record);
    }).catch(function (error) {
      if (!fallbackMode) {
        fallbackMode = true;
        var records = customMemories.filter(function (item) { return item.id !== record.id; });
        records.push(record);
        writeFallback(records);
        showToast("已改用本地备用存储，请记得导出备份");
        return;
      }
      throw error;
    });
  }

  function formatBytes(bytes) {
    return bytes >= 1024 * 1024
      ? (bytes / 1024 / 1024).toFixed(2) + "MB"
      : Math.max(1, Math.round(bytes / 1024)) + "KB";
  }

  function blobToDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error || new Error("Image read failed")); };
      reader.readAsDataURL(blob);
    });
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("Image compression failed"));
      }, type, quality);
    });
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("无法读取这张图片"));
      };
      image.src = url;
    });
  }

  async function compressImage(file) {
    if (!file || !/^image\//.test(file.type)) throw new Error("请选择图片文件");
    if (file.size > MAX_IMPORT_BYTES) throw new Error("原图不能超过 20MB");

    var source = await loadImage(file);
    var ratio = Math.min(1, 1600 / Math.max(source.naturalWidth, source.naturalHeight));
    var width = Math.max(1, Math.round(source.naturalWidth * ratio));
    var height = Math.max(1, Math.round(source.naturalHeight * ratio));
    var quality = 0.82;
    var blob = null;

    for (var attempt = 0; attempt < 8; attempt++) {
      var canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      var context = canvas.getContext("2d", { alpha: false });
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(source, 0, 0, width, height);

      blob = await canvasToBlob(canvas, "image/webp", quality);
      if (blob.type !== "image/webp") blob = await canvasToBlob(canvas, "image/jpeg", quality);
      if (blob.size <= MAX_IMAGE_BYTES) break;

      if (quality > 0.56) quality -= 0.09;
      else {
        width = Math.max(320, Math.round(width * 0.82));
        height = Math.max(1, Math.round(height * (width / canvas.width)));
      }
    }

    if (!blob || blob.size > MAX_IMAGE_BYTES) throw new Error("图片压缩后仍超过 1MB，请换一张试试");
    return {
      data: await blobToDataURL(blob),
      bytes: blob.size,
      width: width,
      height: height,
      mime: blob.type
    };
  }

  function sortMemories(items) {
    return items.slice().sort(function (a, b) {
      var byDate = String(b.date).localeCompare(String(a.date));
      if (byDate !== 0) return byDate;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function groupByMonth(items) {
    var groups = [];
    var lookup = Object.create(null);
    sortMemories(items).forEach(function (item) {
      var month = item.date.slice(0, 7);
      if (!lookup[month]) {
        lookup[month] = { month: month, items: [] };
        groups.push(lookup[month]);
      }
      lookup[month].items.push(item);
    });
    return groups;
  }

  function scrollToMonth(month) {
    var target = document.getElementById("memory-month-" + month);
    if (!target) return;
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  function makeMonthButton(month, nav) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = nav ? "memory-month-link" : "memory-month-title";
    button.textContent = month;
    button.setAttribute("aria-label", "跳转到 " + month);
    button.addEventListener("click", function () { scrollToMonth(month); });
    return button;
  }

  function makeMemoryEntry(item, index) {
    var article = document.createElement("article");
    article.className = "memory-entry " + (index % 2 === 0 ? "side-left" : "side-right");
    article.setAttribute("data-memory-id", item.id);

    var dot = document.createElement("span");
    dot.className = "memory-dot";
    dot.setAttribute("aria-hidden", "true");
    article.appendChild(dot);

    var card = document.createElement("div");
    card.className = "memory-entry-card";

    var date = document.createElement("time");
    date.className = "memory-date";
    date.dateTime = item.date;
    date.textContent = item.date.replace(/-/g, ".");
    card.appendChild(date);

    var title = document.createElement("h3");
    title.textContent = item.title;
    card.appendChild(title);

    var text = document.createElement("p");
    text.textContent = item.text;
    card.appendChild(text);

    if (item.image && item.image.data) {
      var image = document.createElement("img");
      image.className = "memory-photo";
      image.src = item.image.data;
      image.alt = item.title + "的回忆图片";
      image.loading = "lazy";
      image.decoding = "async";
      image.width = item.image.width || 1200;
      image.height = item.image.height || 900;
      card.appendChild(image);
    }

    article.appendChild(card);
    return article;
  }

  function renderTimeline() {
    var groups = groupByMonth(BUILT_IN.concat(customMemories));
    var monthFragment = document.createDocumentFragment();
    var timelineFragment = document.createDocumentFragment();

    groups.forEach(function (group) {
      monthFragment.appendChild(makeMonthButton(group.month, true));

      var section = document.createElement("section");
      section.className = "memory-month";
      section.id = "memory-month-" + group.month;
      section.setAttribute("aria-label", group.month + " 的回忆");
      section.appendChild(makeMonthButton(group.month, false));

      var entries = document.createElement("div");
      entries.className = "memory-month-entries";
      group.items.forEach(function (item, index) {
        entries.appendChild(makeMemoryEntry(item, index));
      });
      section.appendChild(entries);
      timelineFragment.appendChild(section);
    });

    el.months.replaceChildren(monthFragment);
    el.grid.replaceChildren(timelineFragment);
    el.grid.hidden = groups.length === 0;
  }

  function todayValue() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, "0");
    var day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
  }

  function openEditor() {
    lastFocused = document.activeElement;
    el.form.reset();
    el.date.value = todayValue();
    el.error.hidden = true;
    el.save.disabled = false;
    el.imageStatus.textContent = "还没有选择图片";
    selectedImage = null;
    imageTask++;
    el.editor.classList.add("is-open");
    el.editor.setAttribute("aria-hidden", "false");
    window.setTimeout(function () { el.title.focus(); }, 80);
  }

  function closeEditor() {
    el.editor.classList.remove("is-open");
    el.editor.setAttribute("aria-hidden", "true");
    imageTask++;
    selectedImage = null;
    if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
  }

  function showFormError(message) {
    el.error.textContent = message;
    el.error.hidden = false;
  }

  el.image.addEventListener("change", async function () {
    var file = el.image.files && el.image.files[0];
    var task = ++imageTask;
    selectedImage = null;
    el.error.hidden = true;
    if (!file) {
      el.imageStatus.textContent = "还没有选择图片";
      return;
    }

    el.imageStatus.textContent = "正在压缩图片…";
    try {
      var compressed = await compressImage(file);
      if (task !== imageTask) return;
      selectedImage = compressed;
      el.imageStatus.textContent = "已压缩至 " + formatBytes(compressed.bytes) + " · "
        + compressed.width + "×" + compressed.height;
    } catch (error) {
      if (task !== imageTask) return;
      el.image.value = "";
      el.imageStatus.textContent = "还没有选择图片";
      showFormError(error.message || "图片处理失败，请换一张试试");
    }
  });

  el.form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (el.save.disabled) return;
    el.error.hidden = true;

    var date = el.date.value;
    var title = el.title.value.trim();
    var text = el.text.value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title || !text) {
      showFormError("请把日期、标题和正文填完整");
      return;
    }
    if (el.image.files.length && !selectedImage) {
      showFormError("图片还在处理中，请稍等片刻");
      return;
    }

    var record = {
      id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      date: date,
      title: title,
      text: text,
      createdAt: Date.now()
    };
    if (selectedImage) record.image = selectedImage;

    el.save.disabled = true;
    el.save.textContent = "正在保存…";
    try {
      await saveRecord(record);
      closeEditor();
      renderTimeline();
      showToast("这一天已经好好记住啦");
    } catch (error) {
      showFormError("保存失败，浏览器存储空间可能不足。请先导出备份再重试。");
    } finally {
      el.save.disabled = false;
      el.save.textContent = "保存这段回忆";
    }
  });

  el.add.addEventListener("click", openEditor);
  el.close.addEventListener("click", closeEditor);
  el.editor.addEventListener("click", function (event) {
    if (event.target === el.editor) closeEditor();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && el.editor.classList.contains("is-open")) closeEditor();
  });

  function downloadJSON() {
    return ready.then(function () {
      var payload = {
        product: "liyanqi-birthday-site",
        kind: "memories",
        version: 1,
        exportedAt: new Date().toISOString(),
        memories: customMemories
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "回忆备份-" + todayValue() + ".json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast("备份已导出，请收好这个 JSON 文件");
    });
  }

  function sanitizeImportedMemory(item, index) {
    if (!item || !/^\d{4}-\d{2}-\d{2}$/.test(item.date || "")) return null;
    var title = String(item.title || "").trim().slice(0, 60);
    var text = String(item.text || "").trim().slice(0, 2000);
    if (!title || !text) return null;

    var id = typeof item.id === "string" && /^custom-[A-Za-z0-9-]+$/.test(item.id)
      ? item.id
      : "custom-import-" + Date.now() + "-" + index;
    var record = {
      id: id,
      date: item.date,
      title: title,
      text: text,
      createdAt: Number(item.createdAt) || Date.now()
    };

    if (item.image) {
      var image = item.image;
      if (
        typeof image.data !== "string"
        || !/^data:image\/(webp|jpeg|png);base64,/i.test(image.data)
        || image.data.length > 1500000
      ) {
        throw new Error("备份中包含不符合要求的图片");
      }
      record.image = {
        data: image.data,
        width: Math.max(1, Number(image.width) || 1200),
        height: Math.max(1, Number(image.height) || 900),
        mime: image.mime || "image/webp",
        bytes: Number(image.bytes) || 0
      };
    }
    return record;
  }

  async function importJSON(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) throw new Error("备份文件不能超过 20MB");
    var parsed = JSON.parse(await file.text());
    var list = Array.isArray(parsed) ? parsed : parsed.memories;
    if (!Array.isArray(list)) throw new Error("这不是可识别的回忆备份");

    var records = list.map(sanitizeImportedMemory).filter(Boolean);
    if (!records.length && list.length) throw new Error("备份里没有可导入的完整回忆");
    if (!records.length) throw new Error("备份里还没有新增回忆");

    await ready;
    for (var i = 0; i < records.length; i++) await saveRecord(records[i]);
    renderTimeline();
    showToast("已导入 " + records.length + " 段回忆");
  }

  el.export.addEventListener("click", function () {
    el.export.disabled = true;
    downloadJSON().catch(function () {
      showToast("导出失败，请稍后重试");
    }).finally(function () {
      el.export.disabled = false;
    });
  });
  el.import.addEventListener("click", function () { el.importInput.click(); });
  el.importInput.addEventListener("change", async function () {
    var file = el.importInput.files && el.importInput.files[0];
    el.import.disabled = true;
    try {
      await importJSON(file);
    } catch (error) {
      showToast(error.message || "导入失败，请检查备份文件");
    } finally {
      el.importInput.value = "";
      el.import.disabled = false;
    }
  });

  var ready = loadCustomMemories();
  ready.then(renderTimeline);

  window.herMemories = {
    render: function () { return ready.then(renderTimeline); },
    getCustomMemories: function () { return customMemories.slice(); }
  };
})();
