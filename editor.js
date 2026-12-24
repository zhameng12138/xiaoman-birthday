(function () {
  "use strict";

  const STORAGE_KEY = "birthdaySurpriseConfig";
  const DEFAULT_CONFIG = window.BIRTHDAY_CONFIG || {};

  function isPlainObject(value) {
    return Boolean(value) && Object.prototype.toString.call(value) === "[object Object]";
  }

  function cloneDeep(value) {
    if (Array.isArray(value)) return value.map(cloneDeep);
    if (isPlainObject(value)) {
      const output = {};
      Object.keys(value).forEach(function (key) {
        output[key] = cloneDeep(value[key]);
      });
      return output;
    }
    return value;
  }

  function deepMerge(base, override) {
    if (!isPlainObject(base) || !isPlainObject(override)) return cloneDeep(override);
    const output = cloneDeep(base);
    Object.keys(override).forEach(function (key) {
      if (isPlainObject(output[key]) && isPlainObject(override[key])) {
        output[key] = deepMerge(output[key], override[key]);
      } else {
        output[key] = cloneDeep(override[key]);
      }
    });
    return output;
  }

  function readSavedConfig() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  const config = deepMerge(DEFAULT_CONFIG, readSavedConfig() || {});
  let previewScene = 1;
  let saveTimer = 0;
  let previewTimer = 0;
  let statusTimer = 0;

  const container = document.getElementById("editor-sections");
  const statusElement = document.getElementById("editor-status");
  const previewFrame = document.getElementById("preview-frame");
  const previewCaption = document.getElementById("preview-caption");
  const previewTabs = Array.prototype.slice.call(document.querySelectorAll("#preview-tabs button"));

  const sceneNames = {
    1: "01 信封取卡",
    2: "02 打开的贺卡",
    3: "03 挂着的祝福卡",
    4: "04 年龄与拍立得",
    5: "05 撕历倒计时"
  };

  function getPath(path) {
    return String(path)
      .split(".")
      .reduce(function (value, key) {
        return value && value[key] !== undefined ? value[key] : undefined;
      }, config);
  }

  function setPath(path, value) {
    const parts = String(path).split(".");
    let target = config;
    for (let index = 0; index < parts.length - 1; index += 1) {
      const key = parts[index];
      if (!isPlainObject(target[key]) && !Array.isArray(target[key])) target[key] = {};
      target = target[key];
    }
    target[parts[parts.length - 1]] = value;
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function showStatus(message, duration) {
    if (!statusElement) return;
    window.clearTimeout(statusTimer);
    statusElement.textContent = message;
    statusElement.classList.add("is-visible");
    statusTimer = window.setTimeout(function () {
      statusElement.classList.remove("is-visible");
    }, duration || 2200);
  }

  function saveToStorage(silent) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      if (!silent) showStatus("已保存到当前浏览器");
      return true;
    } catch (error) {
      showStatus("保存失败：图片可能过大，请换一张更小的照片", 4200);
      return false;
    }
  }

  function refreshPreview() {
    if (!previewFrame) return;
    previewFrame.src = "./index.html?scene=" + previewScene + "&preview=1&t=" + Date.now();
  }

  function scheduleCommit() {
    window.clearTimeout(saveTimer);
    window.clearTimeout(previewTimer);
    saveTimer = window.setTimeout(function () {
      saveToStorage(true);
    }, 260);
    previewTimer = window.setTimeout(function () {
      refreshPreview();
      showStatus("已更新预览");
    }, 620);
  }

  function fieldId(path) {
    return "field-" + path.replace(/[^a-zA-Z0-9_-]/g, "-");
  }

  function createLabel(path, label, suffix) {
    const wrapper = makeElement("label", "field-label");
    const text = makeElement("span", null, label || path);
    wrapper.append(text);
    if (suffix) wrapper.append(makeElement("code", null, suffix));
    return wrapper;
  }

  function createTextField(field) {
    const wrapper = makeElement("div", "editor-field" + (field.full ? " editor-field--full" : ""));
    const id = fieldId(field.path);
    const label = createLabel(field.path, field.label, field.path);
    label.setAttribute("for", id);
    const input = field.type === "textarea" ? makeElement("textarea", "field-textarea") : makeElement("input", "field-input");
    input.id = id;
    if (field.type !== "textarea") input.type = field.type === "datetime" ? "datetime-local" : "text";
    let value = getPath(field.path);
    if (field.type === "datetime") value = String(value || "").slice(0, 16);
    input.value = value === undefined || value === null ? "" : String(value);
    input.addEventListener("input", function () {
      const nextValue = field.type === "datetime" && input.value ? input.value + ":00" : input.value;
      setPath(field.path, nextValue);
      scheduleCommit();
    });
    wrapper.append(label, input);
    return wrapper;
  }

  function createTextareaField(field) {
    return createTextField(Object.assign({}, field, { type: "textarea", full: true }));
  }

  function createRangeField(field) {
    const wrapper = makeElement("div", "editor-field" + (field.full ? " editor-field--full" : ""));
    const id = fieldId(field.path);
    const label = createLabel(field.path, field.label, field.path);
    label.setAttribute("for", id);
    const rangeWrap = makeElement("div", "range-wrap");
    const input = makeElement("input");
    input.id = id;
    input.type = "range";
    input.min = String(field.min);
    input.max = String(field.max);
    input.step = String(field.step || 1);
    input.value = String(Number(getPath(field.path)) || 0);
    const output = makeElement("output", "range-value");

    function updateOutput() {
      output.textContent = input.value + (field.suffix || "");
    }
    updateOutput();
    input.addEventListener("input", function () {
      updateOutput();
      setPath(field.path, Number(input.value));
      scheduleCommit();
    });
    rangeWrap.append(input, output);
    wrapper.append(label, rangeWrap);
    return wrapper;
  }

  function createNumberField(field) {
    const wrapper = makeElement("div", "editor-field" + (field.full ? " editor-field--full" : ""));
    const id = fieldId(field.path);
    const label = createLabel(field.path, field.label, field.path);
    label.setAttribute("for", id);
    const input = makeElement("input", "field-input");
    input.id = id;
    input.type = "number";
    input.min = field.min !== undefined ? String(field.min) : "";
    input.max = field.max !== undefined ? String(field.max) : "";
    input.step = String(field.step || 1);
    const initial = Number(getPath(field.path));
    input.value = Number.isFinite(initial) ? String(initial) : "";
    input.addEventListener("input", function () {
      const value = Number(input.value);
      if (Number.isFinite(value)) {
        setPath(field.path, value);
        scheduleCommit();
      }
    });
    wrapper.append(label, input);
    return wrapper;
  }

  function createCheckboxField(field) {
    const wrapper = makeElement("div", "editor-field" + (field.full ? " editor-field--full" : ""));
    const label = createLabel(field.path, field.label, field.path);
    const toggle = makeElement("label", "toggle-wrap");
    const state = makeElement("span", null, Boolean(getPath(field.path)) ? "已开启" : "未开启");
    const input = makeElement("input");
    input.type = "checkbox";
    input.checked = Boolean(getPath(field.path));
    input.addEventListener("change", function () {
      setPath(field.path, input.checked);
      state.textContent = input.checked ? "已开启" : "未开启";
      scheduleCommit();
    });
    toggle.append(state, input);
    wrapper.append(label, toggle);
    return wrapper;
  }

  function createLinesField(field) {
    const wrapper = makeElement("div", "editor-field editor-field--full");
    const id = fieldId(field.path);
    const label = createLabel(field.path, field.label || "每行一项", field.path);
    label.setAttribute("for", id);
    const textarea = makeElement("textarea", "field-textarea");
    textarea.id = id;
    const value = getPath(field.path);
    textarea.value = Array.isArray(value) ? value.join("\n") : "";
    textarea.placeholder = "每行填写一个短句";
    textarea.addEventListener("input", function () {
      const lines = textarea.value
        .split(/\r?\n/)
        .map(function (line) {
          return line.trim();
        })
        .filter(Boolean);
      setPath(field.path, lines);
      scheduleCommit();
    });
    wrapper.append(label, textarea);
    return wrapper;
  }

  function compressImageFile(file, preserveAlpha) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("读取图片失败"));
      };
      reader.onload = function () {
        const image = new Image();
        image.onload = function () {
          const maxSide = 1280;
          const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext("2d");
        if (!preserveAlpha) {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(preserveAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.84));
        };
        image.onerror = function () {
          reject(new Error("图片格式无法读取"));
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function createImageField(field) {
    const wrapper = makeElement("div", "editor-field editor-field--full");
    const id = fieldId(field.path);
    const label = createLabel(field.path, field.label, field.path);
    label.setAttribute("for", id);
    wrapper.append(label);
    const editor = makeElement("div", "image-editor");
    const thumb = makeElement("div", "image-thumb");
    const controls = makeElement("div", "image-controls");
    const fileInput = makeElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    const pathInput = makeElement("input", "field-input");
    pathInput.id = id;
    pathInput.type = "text";
    const hint = makeElement(
      "p",
      null,
      field.hint || "上传图片会压缩并保存在当前浏览器中；也可以直接填写 assets/photos/ 下的相对路径。"
    );

    function currentSource() {
      return String(getPath(field.path) || "");
    }

    function renderThumb() {
      thumb.textContent = "";
      const source = currentSource();
      if (!source) {
        thumb.textContent = "未设置图片";
        return;
      }
      const image = makeElement("img");
      image.alt = "照片预览";
      image.src = source;
      image.addEventListener("error", function () {
        thumb.textContent = "图片待放入";
      });
      thumb.append(image);
    }

    function syncPathInput() {
      const source = currentSource();
      pathInput.value = source.indexOf("data:image/") === 0 ? "已上传图片（保存在浏览器本地）" : source;
    }

    fileInput.addEventListener("change", function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      showStatus("正在压缩图片…", 1200);
      compressImageFile(file, Boolean(field.preserveAlpha)).then(
        function (dataUrl) {
          setPath(field.path, dataUrl);
          renderThumb();
          syncPathInput();
          saveToStorage(true);
          scheduleCommit();
          showStatus("图片已更新");
        },
        function () {
          showStatus("图片处理失败，请换一张图片", 3000);
        }
      );
    });

    pathInput.addEventListener("change", function () {
      const next = pathInput.value.trim();
      if (!next || next.indexOf("已上传图片") === 0) return;
      setPath(field.path, next);
      renderThumb();
      scheduleCommit();
    });

    controls.append(fileInput, pathInput, hint);
    editor.append(thumb, controls);
    wrapper.append(editor);
    renderThumb();
    syncPathInput();
    return wrapper;
  }

  function createWishListField(field) {
    const wrapper = makeElement("div", "editor-field editor-field--full");
    wrapper.append(createLabel(field.path, field.label, field.path));
    const list = makeElement("div", "wish-list");
    const addButton = makeElement("button", "wish-add", "＋ 添加一张祝福卡");
    addButton.type = "button";
    let items = Array.isArray(getPath(field.path)) ? getPath(field.path).map(cloneDeep) : [];

    function sync() {
      setPath(field.path, items.map(cloneDeep));
      scheduleCommit();
    }

    function renderRows() {
      list.textContent = "";
      items.forEach(function (item, index) {
        const row = makeElement("div", "wish-row");
        const textInput = makeElement("input", "field-input");
        textInput.type = "text";
        textInput.value = String(item.text || "");
        textInput.placeholder = "写一句生日祝福";
        textInput.setAttribute("aria-label", "第 " + (index + 1) + " 张祝福卡文字");
        textInput.addEventListener("input", function () {
          item.text = textInput.value;
          sync();
        });

        const accentSelect = makeElement("select", "field-select");
        accentSelect.setAttribute("aria-label", "第 " + (index + 1) + " 张祝福卡颜色");
        [
          ["peach", "珊瑚红"],
          ["mint", "薄荷绿"],
          ["blue", "雾蓝"],
          ["gold", "暖橙"],
          ["rose", "樱粉"]
        ].forEach(function (optionData) {
          const option = makeElement("option", null, optionData[1]);
          option.value = optionData[0];
          accentSelect.append(option);
        });
        accentSelect.value = item.accent || "blue";
        accentSelect.addEventListener("change", function () {
          item.accent = accentSelect.value;
          sync();
        });

        const removeButton = makeElement("button", "wish-remove", "×");
        removeButton.type = "button";
        removeButton.setAttribute("aria-label", "删除第 " + (index + 1) + " 张祝福卡");
        removeButton.addEventListener("click", function () {
          if (items.length <= 1) {
            showStatus("至少保留一张祝福卡");
            return;
          }
          items.splice(index, 1);
          renderRows();
          sync();
        });

        row.append(textInput, accentSelect, removeButton);
        list.append(row);
      });
    }

    addButton.addEventListener("click", function () {
      items.push({ text: "新的生日祝福", accent: "blue" });
      renderRows();
      sync();
    });

    renderRows();
    wrapper.append(list, addButton);
    return wrapper;
  }

  const sections = [
    {
      title: "基础信息",
      description: "寿星姓名、年龄和生日日期",
      open: true,
      fields: [
        { path: "siteTitle", label: "网站名称", type: "text" },
        { path: "editionLabel", label: "版本说明", type: "text" },
        { path: "birthdayPerson", label: "寿星姓名", type: "text" },
        { path: "nickname", label: "昵称", type: "text" },
        { path: "birthdayAge", label: "年龄", type: "range", min: 1, max: 100, step: 1, suffix: " 岁" },
        { path: "birthdayDate", label: "生日日期", type: "datetime" }
      ]
    },
    {
      title: "01 信封首页",
      description: "两侧小标签、左下标题与卡片文字",
      open: true,
      fields: [
        { path: "envelope.sideLeft", label: "左侧小标签", type: "text" },
        { path: "envelope.sideRight", label: "右侧小标签", type: "text" },
        { path: "envelope.statementLine1", label: "左下标题第一行", type: "text" },
        { path: "envelope.statementLine2", label: "左下标题第二行", type: "text" },
        { path: "envelope.mainCardLine1", label: "绿色主卡第一行", type: "text" },
        { path: "envelope.mainCardLine2", label: "绿色主卡第二行", type: "text" },
        { path: "envelope.mainCardMini", label: "绿色主卡小字", type: "text" },
        { path: "envelope.mainCardFoot", label: "绿色主卡底部文字", type: "text" },
        { path: "envelope.coralCardLine1", label: "珊瑚卡第一行", type: "text" },
        { path: "envelope.coralCardLine2", label: "珊瑚卡第二行", type: "text" },
        { path: "envelope.coralCardSmall", label: "珊瑚卡小字", type: "text" },
        { path: "envelope.pinkCardLine1", label: "粉色卡第一行", type: "text" },
        { path: "envelope.pinkCardLine2", label: "粉色卡第二行", type: "text" }
      ]
    },
    {
      title: "02 便利贴墙",
      description: "便利贴下方可替换的中心 PNG、Replay 与隐藏祝福",
      open: true,
      fields: [
        {
          path: "greetingCard.centerArtwork",
          label: "便利贴下方的中心艺术字 PNG（可上传替换）",
          type: "image",
          full: true,
          preserveAlpha: true,
          hint: "点击中央便利贴后显示这张图片；上传透明背景 PNG 会自动保留透明通道并居中放入中央 4×4 留白。"
        },
        { path: "greetingCard.centerArtworkAlt", label: "艺术字图片说明", type: "text" },
        { path: "greetingCard.replayLabel", label: "右下角 Replay 文案", type: "text" },
        { path: "greetingCard.stickyNoteCount", label: "便利贴数量", type: "range", min: 30, max: 72, step: 1, suffix: " 张" },
        { path: "greetingCard.stickyNotePhrases", label: "隐藏祝福短句（每行一项）", type: "lines" }
      ]
    },
    {
      title: "03 挂着的祝福卡",
      description: "挂卡标题、提示和每张卡片的文字",
      open: true,
      fields: [
        { path: "hangingWishes.items", label: "祝福卡片", type: "wishList" }
      ]
    },
    {
      title: "04 年龄生日祝福",
      description: "只保留一行文字，{age} 会替换为设置的年龄",
      open: true,
      fields: [
        { path: "age.birthdayLine", label: "年龄生日文字（{age} 自动替换年龄）", type: "text" }
      ]
    },
    {
      title: "05 撕历倒计时",
      description: "九图循环日历、标签文字与倒计时覆盖值；留空时按生日日期自动计算",
      open: true,
      fields: [
        { path: "calendar.toplineLeft", label: "顶部左侧文字", type: "text" },
        { path: "calendar.toplineRight", label: "顶部右侧文字", type: "text" },
        { path: "calendar.tornPrefix", label: "撕页计数前缀", type: "text" },
        { path: "calendar.footerText", label: "底部说明文字", type: "text" },
        { path: "calendar.cardPrefix", label: "循环页数前缀", type: "text" },
        { path: "calendar.countdownOverride", label: "倒计时覆盖值（留空自动按生日日期计算）", type: "text" }
      ]
    },
    {
      title: "页面顶部与页脚文字",
      description: "5 个页面顶部说明与页脚标注",
      open: false,
      fields: ["envelope", "notes", "wishes", "age", "calendar"].flatMap(function (scene) {
        return [
          { path: "sceneMeta." + scene + ".topTitle", label: scene + " 顶部标题", type: "text" },
          { path: "sceneMeta." + scene + ".topSubtitle", label: scene + " 顶部副标题", type: "text" },
          { path: "sceneMeta." + scene + ".footerLeft", label: scene + " 页脚左", type: "text" },
          { path: "sceneMeta." + scene + ".footerRight", label: scene + " 页脚右", type: "text" }
        ];
      })
    },
    {
      title: "背景音乐",
      description: "音乐路径、音量与开关",
      open: true,
      fields: [
        { path: "backgroundMusic.src", label: "音乐路径", type: "text", full: true },
        { path: "backgroundMusic.volume", label: "音量", type: "range", min: 0, max: 1, step: 0.01, suffix: "" },
        { path: "backgroundMusic.fadeInMs", label: "淡入时长（毫秒）", type: "number", min: 0, step: 50 },
        { path: "backgroundMusic.enabled", label: "启用背景音乐", type: "checkbox" }
      ]
    }
  ];

  function createField(field) {
    if (field.type === "textarea") return createTextareaField(field);
    if (field.type === "range") return createRangeField(field);
    if (field.type === "number") return createNumberField(field);
    if (field.type === "checkbox") return createCheckboxField(field);
    if (field.type === "lines") return createLinesField(field);
    if (field.type === "image") return createImageField(field);
    if (field.type === "wishList") return createWishListField(field);
    return createTextField(field);
  }

  function renderEditor() {
    if (!container) return;
    container.textContent = "";
    sections.forEach(function (section) {
      const details = makeElement("details", "editor-group");
      if (section.open) details.open = true;
      const summary = makeElement("summary");
      const title = makeElement("span", "group-title");
      title.append(makeElement("strong", null, section.title), makeElement("span", null, section.description));
      summary.append(title);
      const body = makeElement("div", "group-body");
      const grid = makeElement("div", "field-grid");
      section.fields.forEach(function (field) {
        grid.append(createField(field));
      });
      body.append(grid);
      details.append(summary, body);
      container.append(details);
    });
  }

  function setPreviewScene(scene) {
    previewScene = Number(scene) || 1;
    previewTabs.forEach(function (button) {
      button.classList.toggle("is-active", Number(button.getAttribute("data-scene")) === previewScene);
    });
    if (previewCaption) previewCaption.textContent = sceneNames[previewScene] || "实时预览";
    refreshPreview();
  }

  previewTabs.forEach(function (button) {
    button.addEventListener("click", function () {
      setPreviewScene(button.getAttribute("data-scene"));
    });
  });

  const refreshButton = document.getElementById("refresh-preview");
  if (refreshButton) {
    refreshButton.addEventListener("click", function () {
      refreshPreview();
      showStatus("预览已刷新");
    });
  }

  const saveButton = document.getElementById("save-config");
  if (saveButton) {
    saveButton.addEventListener("click", function () {
      window.clearTimeout(saveTimer);
      window.clearTimeout(previewTimer);
      saveToStorage(false);
      refreshPreview();
    });
  }

  const resetButton = document.getElementById("reset-all");
  if (resetButton) {
    resetButton.addEventListener("click", function () {
      if (!window.confirm("恢复到默认配置并清除当前浏览器中的修改？")) return;
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        // Ignore storage access errors and reload defaults.
      }
      window.location.reload();
    });
  }

  const exportButton = document.getElementById("export-config");
  if (exportButton) {
    exportButton.addEventListener("click", function () {
      const content =
        "/* Exported from Birthday Surprise content editor */\n" +
        "window.BIRTHDAY_CONFIG = " +
        JSON.stringify(config, null, 2) +
        ";\n";
      const blob = new Blob([content], { type: "text/javascript;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "birthday.config.js";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      showStatus("已导出 birthday.config.js");
    });
  }

  renderEditor();
  setPreviewScene(1);
})();
