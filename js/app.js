(function () {
      "use strict";

      var DATA = window.HER_SITE_DATA;
      if (!DATA) throw new Error("js/data.js must load before js/app.js");
      var CONFIG = DATA.config;
      var DEFAULT_BLESSINGS = DATA.defaultBlessings;
      var POKE_LINES = DATA.pokeLines;
      var TASKS = DATA.tasks;
      var SWEET_WORDS = DATA.sweetWords;
      var KEYWORD_REPLIES = DATA.keywordReplies;

      /* ============================================================
       * 配置：改这里就能换成你们的日期和称呼
       * ============================================================ */


      var SCREEN_IDS = ["home", "birthdays", "birthday", "memories", "period", "surprise"];

      var el = {
        app: document.getElementById("app"),
        days: document.getElementById("days"),
        timerDate: document.getElementById("timerDate"),
        bgHearts: document.getElementById("bgHearts"),
        modal: document.getElementById("modal"),
        modalEmoji: document.getElementById("modalEmoji"),
        modalTitle: document.getElementById("modalTitle"),
        modalText: document.getElementById("modalText"),
        modalYes: document.getElementById("modalYes"),
        modalNo: document.getElementById("modalNo"),
        modalTag: document.getElementById("modalTag"),
        modalNote: document.getElementById("modalNote"),
        passModal: document.getElementById("passModal"),
        passCard: document.getElementById("passCard"),
        passInput: document.getElementById("passInput"),
        passError: document.getElementById("passError"),
        passSubmit: document.getElementById("passSubmit"),
        chatCard: document.getElementById("chatCard"),
        chatList: document.getElementById("chatList"),
        chatForm: document.getElementById("chatForm"),
        chatInput: document.getElementById("chatInput"),
        chatToggle: document.getElementById("chatToggle"),
        birthdayGrid: document.getElementById("birthdayGrid"),
        memoryGrid: document.getElementById("memoryGrid"),
        memoryModule: document.getElementById("memoryModule"),
        memoryLock: document.getElementById("memoryLock"),
        surpriseBtn: document.getElementById("surpriseBtn"),
        surpriseTag: document.getElementById("surpriseTag"),
        surpriseTitle: document.getElementById("surpriseTitle"),
        surpriseBody: document.getElementById("surpriseBody"),
        rerollBtn: document.getElementById("rerollBtn"),
        hugBtn: document.getElementById("hugBtn"),
        birthdayModule: document.getElementById("birthdayModule"),
        birthdayCountdown: document.getElementById("birthdayCountdown"),
        birthdayFrame: document.getElementById("birthdayFrame"),
        musicBtn: document.getElementById("musicBtn"),
        musicIcon: document.getElementById("musicIcon"),
        iosInstallTip: document.getElementById("iosInstallTip"),
        iosInstallClose: document.getElementById("iosInstallClose"),
        toast: document.getElementById("toast")
      };

      /* ============================================================
       * 小工具
       * ============================================================ */
      function pad2(value) {
        return value < 10 ? "0" + value : String(value);
      }

      function startOfDay(date) {
        var copy = new Date(date.getTime());
        copy.setHours(0, 0, 0, 0);
        return copy;
      }

      function dateKey(date) {
        return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
      }

      function randomPick(list) {
        return list[Math.floor(Math.random() * list.length)];
      }

      function showToast(text) {
        el.toast.textContent = text;
        el.toast.classList.add("is-show");
        window.clearTimeout(showToast.timer);
        showToast.timer = window.setTimeout(function () {
          el.toast.classList.remove("is-show");
        }, 1800);
      }

      function safeGet(key) {
        try {
          return window.localStorage.getItem(key);
        } catch (error) {
          return null;
        }
      }

      function safeSet(key, value) {
        try {
          window.localStorage.setItem(key, value);
        } catch (error) {
          /* 隐私模式下忽略 */
        }
      }

      /* ============================================================
       * 视口高度：兼容微信底部工具栏与键盘
       * ============================================================ */
      function syncViewport() {
        var viewport = window.visualViewport;
        var height = viewport ? viewport.height : window.innerHeight;
        document.documentElement.style.setProperty("--app-h", height + "px");
      }

      window.addEventListener("resize", syncViewport);
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", syncViewport);
      }
      syncViewport();

      /* ============================================================
       * 计时器
       * ============================================================ */
      var startDate = new Date(CONFIG.startDate.year, CONFIG.startDate.month - 1, CONFIG.startDate.day);
      var dayNumberAnimation = 0;

      function getDays() {
        var diff = startOfDay(new Date()).getTime() - startOfDay(startDate).getTime();
        return Math.floor(diff / 86400000) + 1;
      }

      function renderDays(animate) {
        var days = getDays();
        var from = animate ? Math.max(1, days - 120) : days;

        window.cancelAnimationFrame(dayNumberAnimation);

        if (!animate) {
          el.days.textContent = days;
        } else {
          var startedAt = performance.now();
          var step = function (now) {
            var progress = Math.min(1, (now - startedAt) / 900);
            var eased = 1 - Math.pow(1 - progress, 3);
            el.days.textContent = Math.round(from + (days - from) * eased);
            if (progress < 1) {
              dayNumberAnimation = window.requestAnimationFrame(step);
            } else {
              el.days.textContent = days;
            }
          };
          dayNumberAnimation = window.requestAnimationFrame(step);
        }

        el.timerDate.textContent =
          "从 " + CONFIG.startDate.year + " 年 " +
          CONFIG.startDate.month + " 月 " +
          CONFIG.startDate.day + " 日开始";
      }

      function scheduleMidnightRefresh() {
        var now = new Date();
        var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 10);
        window.setTimeout(function () {
          renderDays(false);
          scheduleMidnightRefresh();
        }, Math.max(2000, next.getTime() - now.getTime()));
      }

      document.addEventListener("visibilitychange", function () {
        document.body.classList.toggle("is-page-hidden", document.hidden);
        if (document.hidden) {
          window.cancelAnimationFrame(dayNumberAnimation);
          window.cancelAnimationFrame(audioFade);
        } else {
          renderDays(false);
          syncViewport();
        }
      });

      window.addEventListener("pagehide", function () {
        window.cancelAnimationFrame(dayNumberAnimation);
        window.cancelAnimationFrame(audioFade);
      });

      /* ============================================================
       * 背景漂浮的心
       * ============================================================ */
      function buildBackgroundHearts() {
        var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) return;

        var lowPower = (navigator.deviceMemory && navigator.deviceMemory <= 4)
          || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
          || window.innerWidth <= 360;
        var count = lowPower ? 8 : 16;
        var hearts = ["♡", "❤", "✦", "✧", "♡"];
        var fragment = document.createDocumentFragment();

        for (var i = 0; i < count; i++) {
          var span = document.createElement("span");
          span.className = "bg-heart";
          span.textContent = hearts[i % hearts.length];
          span.style.left = (Math.random() * 96 + 2) + "%";
          span.style.fontSize = (10 + Math.random() * 12) + "px";
          span.style.animationDuration = (12 + Math.random() * 12) + "s";
          span.style.animationDelay = (-Math.random() * 20) + "s";
          span.style.opacity = String(0.35 + Math.random() * 0.5);
          fragment.appendChild(span);
        }

        el.bgHearts.appendChild(fragment);

        if ("IntersectionObserver" in window) {
          var heartObserver = new IntersectionObserver(function (entries) {
            el.bgHearts.classList.toggle("is-in-view", entries[0].isIntersecting);
          }, { threshold: 0.01 });
          heartObserver.observe(el.bgHearts);
        } else {
          el.bgHearts.classList.add("is-in-view");
        }
      }

      /* ============================================================
       * 屏幕切换
       * ============================================================ */
      var currentScreen = "home";

      function pageForType(type) {
        if (type === "birthday") return "birthday";
        if (type === "period") return "period";
        return "surprise";
      }

      function stopBirthdayBgm() {
        var frame = el.birthdayFrame;
        if (!frame) return;

        var stopped = false;

        try {
          if (frame.contentWindow && frame.contentWindow.herBirthday) {
            frame.contentWindow.herBirthday.setActive(false);
          }
          var doc = frame.contentDocument
            || (frame.contentWindow && frame.contentWindow.document);
          var bgm = doc && doc.getElementById("bgm");

          if (bgm) {
            bgm.pause();
            bgm.currentTime = 0;
            stopped = true;
          }
        } catch (error) {
          stopped = false;
        }

        /* 跨域 / 取不到文档时，直接清空 iframe，确保声音停掉 */
        if (!stopped) {
          frame.removeAttribute("src");
          frame.removeAttribute("srcdoc");
          frame.removeAttribute("data-loaded");
        }
      }

      function openBirthdayFrame() {
        var frame = el.birthdayFrame;
        if (!frame || frame.getAttribute("data-loaded") === "1") return;

        /* 独立生日页只在首次进入时加载，主页不再携带整份动画源码。 */
        frame.addEventListener("load", function () {
          if (currentScreen === "birthday" && frame.contentWindow.herBirthday) {
            frame.contentWindow.herBirthday.setActive(true);
          }
        });
        frame.setAttribute("src", frame.getAttribute("data-src"));
        frame.setAttribute("data-loaded", "1");
      }

      function showScreen(name, updateHash) {
        if (SCREEN_IDS.indexOf(name) === -1) name = "home";

        if (name === "memories" && !isMemoryUnlocked()) {
          openPassModal();
          return;
        }

        var previousScreen = currentScreen;
        currentScreen = name;
        document.body.setAttribute("data-screen", name);

        if (previousScreen === "birthday" && name !== "birthday") {
          stopBirthdayBgm();
        }

        var screens = document.querySelectorAll(".screen");
        for (var i = 0; i < screens.length; i++) {
          screens[i].classList.toggle("is-active", screens[i].id === "screen-" + name);
        }

        if (name === "home") {
          renderDays(false);
          renderBirthdayModule();
        }
        if (name === "surprise") {
          renderSurprise(null);
        }
        if (name === "birthdays") {
          renderBirthdayGrid();
        }
        if (name === "memories") {
          renderMemoryGrid();
        }
        if (name === "birthday") {
          if (siteAudio && !siteAudio.paused) siteAudio.pause();
          openBirthdayFrame();
          if (el.birthdayFrame.contentWindow && el.birthdayFrame.contentWindow.herBirthday) {
            el.birthdayFrame.contentWindow.herBirthday.setActive(true);
          }
        }

        if (updateHash !== false) {
          try {
            var target = name === "home" ? window.location.pathname + window.location.search : "#" + name;
            window.history.replaceState(null, "", target);
          } catch (error) {
            /* file:// 下可能不支持，忽略 */
          }
        }
      }

      document.addEventListener("click", function (event) {
        var back = event.target.closest("[data-back]");
        if (back) {
          showScreen("home");
        }
      });

      window.addEventListener("hashchange", function () {
        var name = window.location.hash.replace("#", "");
        if (SCREEN_IDS.indexOf(name) !== -1) {
          showScreen(name, false);
        }
      });

      /* ============================================================
       * 每日弹窗：生日 > 生理期 > 默认，每天只弹一次
       * ============================================================ */
      /* ============================================================
       * 祝福语：优先读 祝福语.txt，读不到就用内置默认
       * ============================================================ */


      var blessings = DEFAULT_BLESSINGS;
      var blessingsReady = Promise.resolve(DEFAULT_BLESSINGS);

      function parseBlessings(text) {
        var result = { daily: [], period: [] };
        var current = "";
        var lines = String(text || "").split(/\r?\n/);

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line || line.charAt(0) === "#") continue;

          if (line === "[平时]" || line.toLowerCase() === "[daily]") {
            current = "daily";
            continue;
          }
          if (line === "[生理期]" || line.toLowerCase() === "[period]") {
            current = "period";
            continue;
          }
          if (!current) continue;

          result[current].push(line);
        }

        return result;
      }

      function loadBlessings() {
        if (typeof fetch !== "function") return Promise.resolve(DEFAULT_BLESSINGS);

        return fetch("祝福语.txt", { cache: "no-store" })
          .then(function (response) {
            if (!response.ok) throw new Error("no blessings file");
            return response.text();
          })
          .then(function (text) {
            var parsed = parseBlessings(text);
            if (!parsed.daily.length || !parsed.period.length) {
              throw new Error("empty blessings");
            }
            blessings = parsed;
            return parsed;
          })
          .catch(function () {
            blessings = DEFAULT_BLESSINGS;
            return DEFAULT_BLESSINGS;
          });
      }

      var HISTORY_MONTH = 30 * 24 * 60 * 60 * 1000;

      function readHistory() {
        try {
          return JSON.parse(safeGet(CONFIG.storage.blessingHistory) || "{}") || {};
        } catch (error) {
          return {};
        }
      }

      function saveHistory(history) {
        safeSet(CONFIG.storage.blessingHistory, JSON.stringify(history));
      }

      function pickBlessing(pool) {
        var lines = blessings[pool] && blessings[pool].length
          ? blessings[pool]
          : DEFAULT_BLESSINGS[pool];
        var history = readHistory();
        var now = Date.now();

        var available = lines.filter(function (line) {
          return !history[line] || now - history[line] > HISTORY_MONTH;
        });

        if (!available.length) {
          for (var i = 0; i < lines.length; i++) {
            delete history[lines[i]];
          }
          available = lines.slice();
        }

        var picked = available[Math.floor(Math.random() * available.length)];
        history[picked] = now;

        Object.keys(history).forEach(function (key) {
          if (now - history[key] > HISTORY_MONTH * 2) delete history[key];
        });
        saveHistory(history);

        return picked;
      }

      var dailyType = "default";
      var popupMode = "blessing";
      var birthdayPopupPending = false;

      function pickDailyType() {
        var now = new Date();
        var month = now.getMonth() + 1;
        var day = now.getDate();

        if (month === CONFIG.birthday.month && day === CONFIG.birthday.day) {
          return "birthday";
        }
        if (day >= CONFIG.period.start && day <= CONFIG.period.end) {
          return "period";
        }
        return "default";
      }

      function openBlessingPopup(force, forceType) {
        var today = dateKey(new Date());
        var shown = safeGet(CONFIG.storage.popupDate);

        if (!force && shown === today) return;

        var type = forceType || pickDailyType();
        dailyType = type;
        var isPeriod = type === "period";
        var copy = isPeriod
          ? {
              emoji: "🧸",
              title: "今天也要好好照顾自己",
              tag: "今天是生理期哦",
              note: "不许逞强，也不许偷偷喝冰的。"
            }
          : {
              emoji: "💌",
              title: "今天也想对你说",
              tag: "",
              note: "每天只来打扰你一次。"
            };

        popupMode = "blessing";
        birthdayPopupPending = type === "birthday";

        el.modalEmoji.textContent = copy.emoji;
        el.modalTag.hidden = !copy.tag;
        el.modalTag.textContent = copy.tag;
        el.modalTitle.textContent = copy.title;
        el.modalText.textContent = pickBlessing(isPeriod ? "period" : "daily");
        el.modalNote.textContent = copy.note;
        el.modalNo.hidden = true;
        el.modalYes.textContent = "收下啦";
        el.modal.classList.add("is-open");
        el.modal.setAttribute("aria-hidden", "false");

        safeSet(CONFIG.storage.popupDate, today);
      }

      function openBirthdayPopup() {
        popupMode = "birthday";

        el.modalEmoji.textContent = "🎂";
        el.modalTag.hidden = true;
        el.modalTitle.textContent = "生日快乐呀";
        el.modalText.textContent = "今天是你来到这个世界的日子。我准备了一点小惊喜，要看看吗？";
        el.modalNote.textContent = "今天还有一份生日惊喜。";
        el.modalNo.hidden = false;
        el.modalYes.textContent = "是";
        el.modal.classList.add("is-open");
        el.modal.setAttribute("aria-hidden", "false");
      }

      function closeModal() {
        el.modal.classList.remove("is-open");
        el.modal.setAttribute("aria-hidden", "true");
      }

      function afterBlessingClosed() {
        closeModal();

        if (birthdayPopupPending) {
          birthdayPopupPending = false;
          window.setTimeout(openBirthdayPopup, 280);
        }
      }

      el.modalYes.addEventListener("click", function () {
        if (popupMode === "birthday") {
          closeModal();
          showScreen("birthday");
        } else {
          afterBlessingClosed();
        }
      });

      el.modalNo.addEventListener("click", function () {
        if (popupMode === "birthday") {
          closeModal();
          showScreen("home");
        } else {
          afterBlessingClosed();
        }
      });

      el.modal.addEventListener("click", function (event) {
        if (event.target !== el.modal) return;

        if (popupMode === "birthday") {
          closeModal();
        } else {
          afterBlessingClosed();
        }
      });

      /* ============================================================
       * 回忆密码
       * ============================================================ */
      var MEMORY_PASSWORD_HASH = DATA.memoryPasswordHash;

      function isMemoryUnlocked() {
        return safeGet(CONFIG.storage.memoriesUnlocked) === "1";
      }

      function openPassModal() {
        el.passError.hidden = true;
        el.passInput.value = "";
        el.passModal.classList.add("is-open");
        el.passModal.setAttribute("aria-hidden", "false");
        window.setTimeout(function () {
          el.passInput.focus();
        }, 260);
      }

      function closePassModal() {
        el.passModal.classList.remove("is-open");
        el.passModal.setAttribute("aria-hidden", "true");
      }

      function sha256(value) {
        if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) {
          return Promise.reject(new Error("Secure context required"));
        }
        var bytes = new TextEncoder().encode(value);
        return window.crypto.subtle.digest("SHA-256", bytes).then(function (buffer) {
          return Array.from(new Uint8Array(buffer), function (byte) {
            return byte.toString(16).padStart(2, "0");
          }).join("");
        });
      }

      function rejectPass() {
        el.passError.hidden = false;
        el.passCard.classList.remove("shake");
        void el.passCard.offsetWidth;
        el.passCard.classList.add("shake");
        el.passInput.focus();
        el.passInput.select();
      }

      async function submitPass() {
        if (el.passSubmit.disabled) return;
        var value = el.passInput.value.replace(/\s/g, "");
        el.passSubmit.disabled = true;

        try {
          var hash = await sha256(value);
          if (hash === MEMORY_PASSWORD_HASH) {
            safeSet(CONFIG.storage.memoriesUnlocked, "1");
            closePassModal();
            showScreen("memories");
            return;
          }
          rejectPass();
        } catch (error) {
          showToast("请通过网站链接打开，再输入密码");
        } finally {
          el.passSubmit.disabled = false;
        }
      }

      el.passSubmit.addEventListener("click", submitPass);

      el.passInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          submitPass();
        }
      });

      el.passInput.addEventListener("input", function () {
        el.passError.hidden = true;
      });

      el.passModal.addEventListener("click", function (event) {
        if (event.target === el.passModal) closePassModal();
      });

      if (el.memoryLock) {
        el.memoryLock.addEventListener("click", function () {
          safeSet(CONFIG.storage.memoriesUnlocked, "");
          showScreen("home");
          showToast("回忆已经锁上啦");
        });
      }

      /* ============================================================
       * 首页按钮
       * ============================================================ */
      el.surpriseBtn.addEventListener("click", function () {
        showScreen(pageForType(pickDailyType()));
      });

      el.birthdayModule.addEventListener("click", function () {
        showScreen("birthdays");
      });

      if (el.memoryModule) {
        el.memoryModule.addEventListener("click", function () {
          showScreen("memories");
        });
      }

      function renderBirthdayModule() {
        if (!el.birthdayCountdown) return;
        var days = daysUntilBirthday();
        el.birthdayCountdown.textContent = days === 0
          ? "就是今天！"
          : "还有 " + days + " 天";
      }

      /* 戳戳与占位模块 */
      var pokeIndex = 0;

      var pokeModule = document.getElementById("pokeModule");
      var pokeHint = document.getElementById("pokeHint");

      if (pokeModule) {
        pokeModule.addEventListener("click", function () {
          spawnFloatingEmoji("💗", pokeModule);
          pokeHint.textContent = POKE_LINES[pokeIndex % POKE_LINES.length];
          pokeIndex += 1;
        });
      }

      var lazyTiles = document.querySelectorAll(".tile-lazy");
      for (var lazyIndex = 0; lazyIndex < lazyTiles.length; lazyIndex++) {
        lazyTiles[lazyIndex].addEventListener("click", function () {
          showToast("这个模块还在路上~");
        });
      }

      /* 生日年册：一格一年，第 1 格是已经做好的惊喜页 */
      var BIRTHDAY_PAGES = 1;
      var BIRTHDAY_CELLS = 6;

      /* 第一份生日惊喜要到解锁日当天 0 点才能打开；
         sessionStorage 覆盖仅供自动化测试使用。 */
      function isBirthdayLocked() {
        var unlock = CONFIG.birthdayUnlock;
        if (!unlock) return false;
        var unlockAt = new Date(unlock.year, unlock.month - 1, unlock.day).getTime();
        if (Date.now() >= unlockAt) return false;
        try {
          return sessionStorage.getItem("her_birthday_unlock_override") !== "1";
        } catch (error) {
          return true;
        }
      }

      function renderBirthdayGrid() {
        if (!el.birthdayGrid) return;

        var startYear = CONFIG.startDate.year;
        var firstYear = startYear;
        var birthdayThisYear = new Date(
          startYear,
          CONFIG.birthday.month - 1,
          CONFIG.birthday.day
        );
        var start = new Date(
          CONFIG.startDate.year,
          CONFIG.startDate.month - 1,
          CONFIG.startDate.day
        );

        if (birthdayThisYear.getTime() < start.getTime()) {
          firstYear = startYear + 1;
        }

        el.birthdayGrid.innerHTML = "";

        for (var i = 0; i < BIRTHDAY_CELLS; i++) {
          var year = firstYear + i;
          var waitingUnlock = i < BIRTHDAY_PAGES && isBirthdayLocked();
          var unlocked = i < BIRTHDAY_PAGES && !waitingUnlock;
          var cell = document.createElement("button");

          cell.type = "button";
          cell.className = "bd-cell " + (unlocked ? "is-active" : "is-locked");
          cell.setAttribute("data-index", String(i));

          var emoji = document.createElement("span");
          emoji.className = "bd-cell-emoji";
          emoji.textContent = unlocked ? "🎂" : "🔒";

          var label = document.createElement("span");
          label.className = "bd-cell-label";
          label.innerHTML = waitingUnlock
            ? "12月10日<br>解锁哦～"
            : "陪你过的<br>第 " + (i + 1) + " 个生日~";

          var yearLabel = document.createElement("span");
          yearLabel.className = "bd-cell-year";
          yearLabel.textContent = year + "." + CONFIG.birthday.month + "." + CONFIG.birthday.day;

          cell.appendChild(emoji);
          cell.appendChild(label);
          cell.appendChild(yearLabel);

          cell.addEventListener("click", function (event) {
            var index = Number(event.currentTarget.getAttribute("data-index"));

            if (index < BIRTHDAY_PAGES && !isBirthdayLocked()) {
              showScreen("birthday");
            } else if (index < BIRTHDAY_PAGES) {
              showToast("12 月 10 日才解锁哦～");
            } else {
              showToast("这一格还没到哦～");
            }
          });

          el.birthdayGrid.appendChild(cell);
        }
      }

      /* 回忆时间轴由 memories.js 独立管理；密码解锁状态沿用本页小锁。 */
      function renderMemoryGrid() {
        if (window.herMemories) window.herMemories.render();
      }

      /* ============================================================
       * 留言板折叠
       * ============================================================ */
      function setChatExpanded(expanded) {
        el.chatCard.classList.toggle("is-collapsed", !expanded);
        el.chatToggle.setAttribute("aria-label", expanded ? "收起留言" : "展开留言");

        if (expanded) {
          window.setTimeout(scrollChatToEnd, 60);
        }
      }

      el.chatToggle.addEventListener("click", function (event) {
        event.preventDefault();
        setChatExpanded(el.chatCard.classList.contains("is-collapsed"));
      });

      /* ============================================================
       * 随机小惊喜
       * ============================================================ */




      var surpriseType = null;

      function daysUntilBirthday() {
        var now = startOfDay(new Date());
        var target = new Date(now.getFullYear(), CONFIG.birthday.month - 1, CONFIG.birthday.day);

        if (target.getTime() < now.getTime()) {
          target = new Date(now.getFullYear() + 1, CONFIG.birthday.month - 1, CONFIG.birthday.day);
        }

        return Math.round((target.getTime() - now.getTime()) / 86400000);
      }

      function renderSurprise(forcedType) {
        var types = ["task", "words", "countdown"];
        var type = forcedType;

        if (!type) {
          type = randomPick(types);
          if (types.length > 1 && type === surpriseType) {
            type = randomPick(types.filter(function (item) { return item !== surpriseType; }));
          }
        }

        surpriseType = type;

        if (type === "task") {
          el.surpriseTag.textContent = "今日任务";
          el.surpriseTitle.textContent = "给今天留一点小期待";
          el.surpriseBody.innerHTML = '<p class="surprise-body">' + randomPick(TASKS) + "</p>";
        } else if (type === "words") {
          el.surpriseTag.textContent = "想对你说";
          el.surpriseTitle.textContent = "有些话，攒了很久";
          el.surpriseBody.innerHTML = '<p class="surprise-body">' + randomPick(SWEET_WORDS) + "</p>";
        } else {
          var days = daysUntilBirthday();
          var daysTogether = getDays();
          el.surpriseTag.textContent = "倒计时";
          el.surpriseTitle.textContent = "离你的生日还有";
          el.surpriseBody.innerHTML =
            '<div class="countdown"><b>' + days + "<small>天</small></b></div>" +
            '<p class="surprise-body">我们已经一起走过 ' + daysTogether + " 天啦。</p>";
        }
      }

      el.rerollBtn.addEventListener("click", function () {
        renderSurprise(null);
      });

      /* ============================================================
       * 生理期页的小抱抱
       * ============================================================ */
      el.hugBtn.addEventListener("click", function () {
        spawnFloatingEmoji("💗", el.hugBtn);
        el.hugBtn.textContent = "抱住啦，痛痛飞走";
        window.setTimeout(function () {
          el.hugBtn.textContent = "再抱一个";
        }, 2200);
      });

      function spawnFloatingEmoji(symbol, anchor) {
        var rect = anchor.getBoundingClientRect();
        var host = anchor.parentElement;

        for (var i = 0; i < 8; i++) {
          var heart = document.createElement("span");
          heart.className = "fx-heart";
          heart.textContent = symbol;
          heart.style.left = (rect.left + rect.width / 2 - 10 + (Math.random() - 0.5) * 90) + "px";
          heart.style.top = (rect.top - 6) + "px";
          heart.style.position = "fixed";
          heart.style.setProperty("--dx", ((Math.random() - 0.5) * 40) + "px");
          heart.style.animationDelay = (i * 0.05) + "s";
          document.body.appendChild(heart);
          window.setTimeout(function (node) {
            return function () {
              node.remove();
            };
          }(heart), 1700);
        }

        void host;
      }

      /* ============================================================
       * 留言板
       * ============================================================ */


      var messages = [];

      function loadMessages() {
        var raw = safeGet(CONFIG.storage.messages);
        if (!raw) return [];

        try {
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
          return [];
        }
      }

      function saveMessages() {
        try {
          safeSet(CONFIG.storage.messages, JSON.stringify(messages.slice(-120)));
        } catch (error) {
          /* 忽略 */
        }
      }

      function appendBubble(role, text) {
        if (role === "system") {
          var system = document.createElement("div");
          system.className = "system";
          system.textContent = text;
          el.chatList.appendChild(system);
          return;
        }

        var row = document.createElement("div");
        row.className = "chat-row " + role;

        if (role === "bot") {
          var avatar = document.createElement("div");
          avatar.className = "avatar";
          avatar.textContent = "🐰";
          row.appendChild(avatar);
        }

        var bubble = document.createElement("div");
        bubble.className = "bubble";
        bubble.textContent = text;
        row.appendChild(bubble);

        el.chatList.appendChild(row);
      }

      function renderChat() {
        el.chatList.innerHTML = "";

        messages.forEach(function (message) {
          appendBubble(message.role, message.text);
        });

        scrollChatToEnd();
      }

      function scrollChatToEnd() {
        el.chatList.scrollTop = el.chatList.scrollHeight;
      }

      function pushMessage(role, text, persist) {
        messages.push({ role: role, text: text, ts: Date.now() });

        if (messages.length > 120) {
          messages = messages.slice(-120);
        }

        if (persist !== false) saveMessages();
        appendBubble(role, text);
        scrollChatToEnd();
      }

      function findReply(text) {
        var lower = text.toLowerCase();

        for (var i = 0; i < KEYWORD_REPLIES.length; i++) {
          var rule = KEYWORD_REPLIES[i];
          for (var j = 0; j < rule.words.length; j++) {
            if (lower.indexOf(rule.words[j].toLowerCase()) !== -1) {
              return rule;
            }
          }
        }

        return null;
      }

      function chatEffect(kind) {
        var rect = el.chatList.getBoundingClientRect();
        var symbols = kind === "stars" ? ["✦", "✧", "⭐"] : ["💗", "💕", "♡"];

        for (var i = 0; i < 10; i++) {
          var node = document.createElement("span");
          node.className = "fx-heart";
          node.textContent = randomPick(symbols);
          node.style.left = (rect.left + rect.width * (0.2 + Math.random() * 0.6)) + "px";
          node.style.top = (rect.top + rect.height * 0.45) + "px";
          node.style.position = "fixed";
          node.style.fontSize = (14 + Math.random() * 10) + "px";
          node.style.setProperty("--dx", ((Math.random() - 0.5) * 60) + "px");
          node.style.animationDelay = (i * 0.04) + "s";
          document.body.appendChild(node);

          window.setTimeout(function (target) {
            return function () {
              target.remove();
            };
          }(node), 1600);
        }
      }

      function sendMessage(text) {
        var value = text.trim();
        if (!value) return;

        setChatExpanded(true);
        pushMessage("user", value);
        el.chatInput.value = "";
        el.chatInput.focus();

        var reply = findReply(value);

        window.setTimeout(function () {
          if (reply) {
            pushMessage("bot", reply.text);
            chatEffect(reply.effect);
          } else {
            pushMessage("system", "系统提示：该内容已被外星人拦截");
          }
        }, 420);
      }

      el.chatForm.addEventListener("submit", function (event) {
        event.preventDefault();
        sendMessage(el.chatInput.value);
      });

      var chatBlurTimer = 0;

      el.chatInput.addEventListener("focus", function () {
        window.clearTimeout(chatBlurTimer);
        document.body.classList.add("chat-focus");
        setChatExpanded(true);
        window.setTimeout(scrollChatToEnd, 260);
      });

      el.chatInput.addEventListener("blur", function () {
        /* 等本次点击完成再收起，避免发送按钮在 mousedown 与 mouseup 之间移位。 */
        window.clearTimeout(chatBlurTimer);
        chatBlurTimer = window.setTimeout(function () {
          if (!el.chatCard.contains(document.activeElement)) {
            document.body.classList.remove("chat-focus");
          }
        }, 140);
      });

      function initMessages() {
        messages = loadMessages();

        if (!messages.length) {
          messages.push({
            role: "bot",
            text: "欢迎来到留言板，今天想对我说什么呀？",
            ts: Date.now()
          });
          saveMessages();
        }
      }

      /* ============================================================
       * 音乐：静音进入，点右上角打开选歌面板
       * ============================================================ */
      var siteAudio = document.getElementById("siteAudio");
      var musicSheet = document.getElementById("musicSheet");
      var musicClose = document.getElementById("musicClose");
      var musicTrack = document.getElementById("musicTrack");
      var trackAction = document.getElementById("trackAction");
      var musicHint = document.getElementById("musicHint");
      var audioFade = 0;

      /* iOS Safari 把 audio.volume 视为只读（恒为 1），淡入在该平台无效。
         检测后跳过音量设置与渐变动效，避免无效动画与误导性代码路径。 */
      var IS_IOS_NO_VOLUME = /iPad|iPhone|iPod/.test(navigator.userAgent)
        || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

      function updateTrackState() {
        var playing = siteAudio && !siteAudio.paused && !siteAudio.ended;
        trackAction.textContent = playing ? "暂停" : "播放";
        el.musicBtn.classList.toggle("is-off", !playing);
        el.musicBtn.setAttribute(
          "aria-label",
          playing ? "正在播放，点击选歌" : "音乐，点击选歌"
        );
      }

      function openMusicSheet() {
        musicSheet.classList.add("is-open");
        musicSheet.setAttribute("aria-hidden", "false");
        updateTrackState();
      }

      function closeMusicSheet() {
        musicSheet.classList.remove("is-open");
        musicSheet.setAttribute("aria-hidden", "true");
      }

      function fadeSiteAudio(target, duration) {
        if (IS_IOS_NO_VOLUME) {
          /* iOS 上无法通过脚本调音量，保持系统音量直接播放。 */
          return;
        }
        window.cancelAnimationFrame(audioFade);
        var startedAt = performance.now();
        var from = siteAudio.volume;

        function step(now) {
          var progress = Math.min(1, (now - startedAt) / duration);
          siteAudio.volume = from + (target - from) * progress;
          if (progress < 1) {
            audioFade = window.requestAnimationFrame(step);
          }
        }

        audioFade = window.requestAnimationFrame(step);
      }

      function playSiteAudio() {
        if (!siteAudio.getAttribute("src")) {
          siteAudio.setAttribute("src", siteAudio.getAttribute("data-src"));
          siteAudio.load();
        }
        siteAudio.currentTime = 0;
        if (!IS_IOS_NO_VOLUME) siteAudio.volume = 0.04;

        var promise = siteAudio.play();

        if (promise && promise.then) {
          promise.then(function () {
            fadeSiteAudio(0.55, 2400);
            musicHint.hidden = true;
            updateTrackState();
          }).catch(function () {
            musicHint.hidden = false;
            showToast("这首歌暂时放不了，先用网易云听吧~");
            updateTrackState();
          });
        } else {
          fadeSiteAudio(0.55, 2400);
          updateTrackState();
        }
      }

      el.musicBtn.addEventListener("click", function (event) {
        event.stopPropagation();
        openMusicSheet();
      });

      musicTrack.addEventListener("click", function () {
        if (!siteAudio) return;

        if (siteAudio.paused) {
          playSiteAudio();
        } else {
          siteAudio.pause();
          updateTrackState();
        }
      });

      musicClose.addEventListener("click", closeMusicSheet);

      musicSheet.addEventListener("click", function (event) {
        if (event.target === musicSheet) closeMusicSheet();
      });

      siteAudio.addEventListener("play", updateTrackState);
      siteAudio.addEventListener("pause", updateTrackState);
      siteAudio.addEventListener("error", function () {
        if (musicSheet.classList.contains("is-open")) {
          showToast("音频文件缺失或格式不支持，先用网易云听吧~");
        }
      });

      /* 切到后台时暂停，省电也避免微信里后台串音 */
      document.addEventListener("visibilitychange", function () {
        if (document.hidden && siteAudio && !siteAudio.paused) {
          siteAudio.pause();
        }
      });


      document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;
        if (musicSheet.classList.contains("is-open")) closeMusicSheet();
        if (el.passModal.classList.contains("is-open")) closePassModal();
        if (el.modal.classList.contains("is-open")) closeModal();
      });

      function initIosInstallTip() {
        if (!el.iosInstallTip) return;
        var ua = navigator.userAgent || "";
        var isIOS = /iPad|iPhone|iPod/.test(ua)
          || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
        var isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|MicroMessenger/.test(ua);
        var standalone = window.navigator.standalone === true
          || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
        var dismissedAt = Number(safeGet(CONFIG.storage.iosInstallDismissedAt)) || 0;
        var recentlyDismissed = Date.now() - dismissedAt < 7 * 86400000;
        if (!isIOS || !isSafari || standalone || recentlyDismissed) return;

        el.iosInstallTip.hidden = false;
        el.iosInstallClose.addEventListener("click", function () {
          safeSet(CONFIG.storage.iosInstallDismissedAt, String(Date.now()));
          el.iosInstallTip.hidden = true;
        });
      }

      function registerOfflineSupport() {
        if (!("serviceWorker" in navigator) || !/^https?:$/.test(window.location.protocol)) return;
        window.addEventListener("load", function () {
          navigator.serviceWorker.register("./sw.js").catch(function () {
            /* 离线能力不可用时，网站仍按普通静态页运行。 */
          });
        });
      }

      /* ============================================================
       * 启动
       * ============================================================ */
      function init() {
        document.body.classList.toggle("is-page-hidden", document.hidden);
        buildBackgroundHearts();
        initIosInstallTip();
        initMessages();
        renderChat();
        renderDays(true);
        scheduleMidnightRefresh();
        renderSurprise(null);
        renderBirthdayModule();
        renderBirthdayGrid();
        renderMemoryGrid();
        updateTrackState();

        var hash = window.location.hash.replace("#", "");

        if (SCREEN_IDS.indexOf(hash) !== -1) {
          showScreen(hash, false);
          return;
        }

        showScreen("home", false);

        blessingsReady = loadBlessings();

        if (!document.hidden) {
          blessingsReady.then(function () {
            window.setTimeout(function () {
              openBlessingPopup(false);
            }, 650);
          });
        }
      }

      init();
      registerOfflineSupport();

      /* 供调试：在控制台可调用 window.herSite.resetPopup() 重置今天的弹窗 */
      window.herSite = {
        resetPopup: function () {
          safeSet(CONFIG.storage.popupDate, "");
          safeSet(CONFIG.storage.blessingHistory, "{}");
          showToast("今日弹窗和抽签记录已重置");
        },
        openPopup: function () {
          openBlessingPopup(true);
        },
        previewPopup: function (type) {
          if (type === "birthday") {
            openBlessingPopup(true, "birthday");
          } else if (type === "period") {
            openBlessingPopup(true, "period");
          } else {
            openBlessingPopup(true, "default");
          }
        },
        lockMemories: function () {
          safeSet(CONFIG.storage.memoriesUnlocked, "");
          showToast("回忆已锁定");
        }
      };
    })();