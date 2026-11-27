function drawHeart(ctx, x, y, size, color, rotation) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.beginPath();
      ctx.moveTo(0, size * 0.35);
      ctx.bezierCurveTo(
        -size * 0.85, -size * 0.2,
        -size * 0.55, -size * 0.9,
        0, -size * 0.42
      );
      ctx.bezierCurveTo(
        size * 0.55, -size * 0.9,
        size * 0.85, -size * 0.2,
        0, size * 0.35
      );
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }

    (() => {
      "use strict";

      /* 时间锁生效时不初始化任何动画与音频，锁屏由 birthday.html 内联逻辑负责。 */
      if (document.documentElement.classList.contains("birthday-locked")) return;

      const CLOUD_TEXTS = window.HER_SITE_DATA.birthdayCloudTexts;
      const button = document.getElementById("surpriseButton");
      const card = document.getElementById("birthdayCard");
      const scene = document.getElementById("canvasScene");
      const darkLayer = document.getElementById("darkLayer");
      const pinkLayer1 = document.getElementById("pinkLayer1");
      const pinkLayer2 = document.getElementById("pinkLayer2");
      const pinkLayer3 = document.getElementById("pinkLayer3");
      const canvas = document.getElementById("sceneCanvas");
      const context = canvas.getContext("2d");
      const toast = document.getElementById("toast");
      const bgm = document.getElementById("bgm");
      const musicButton = document.getElementById("musicButton");
      const volumeIcon = document.getElementById("volumeIcon");
      const muteIcon = document.getElementById("muteIcon");
      const pauseButton = document.getElementById("pauseButton");
      const pauseIcon = document.getElementById("pauseIcon");
      const playIcon = document.getElementById("playIcon");
      const messageModal = document.getElementById("messageModal");
      const messageForm = document.getElementById("messageForm");
      const messageInput = document.getElementById("messageInput");
      const dragHint = document.getElementById("dragHint");

      const TAU = Math.PI * 2;
      const REDUCED_MOTION = window.matchMedia
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const LOW_POWER_DEVICE = Boolean(
        REDUCED_MOTION
        || (navigator.deviceMemory && navigator.deviceMemory <= 4)
        || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
        || Math.min(window.innerWidth, window.innerHeight) <= 360
      );
      const FRAME_INTERVAL = 1000 / (LOW_POWER_DEVICE ? 30 : 60);
      const AMBIENT_COUNT = 56;
      const HEART_PARTICLE_COUNT = 600;
      const HEART_PATH_STEPS = 360;
      const RECALL_PATH_STEPS = 180;
      const FLIGHT_SAMPLE_STEPS = 180;
      const HEART_FONT_VARIANTS = 3;
      const SNOW_DURATION = 2;
      const HEART_DRAW_DURATION = 4;
      const HEART_BREATH_DURATION = 1.5;
      const RECALL_DURATION = 1.8;
      const GATHER_DURATION = 0.6;
      const EXPLOSION_DURATION = 2.2;
      const EXPLOSION_DRAG = 1.15;
      const FLASH_CENTER = 1;
      const FLASH_HALF = 0.075;
      const FLASH_PEAK = 0.5;
      const CLOUD_ZOOM_TARGET = 1.55;
      const HEART_REST_PROGRESS = 0.11;
      const TEXT_CACHE_SCALE = 2;
      const HEART_COLORS = ["#ff8fb0", "#ff6f9c", "#ffb3c8"];
      const AMBIENT_HEART_COLORS = ["#f5b7c9", "#f4e5a4", "#b9dbf0"];

      /* 1.8s 收回 + 0.6s 蓄势 + 2.2s 爆发 = 4.6s */
      const TRANSITION_DURATION = RECALL_DURATION
        + GATHER_DURATION
        + EXPLOSION_DURATION;

      const BASE_CLOUD_COUNT = 50;
      const MESSAGE_POOL_SIZE = 7;
      const CLOUD_ITEM_CAPACITY = BASE_CLOUD_COUNT + MESSAGE_POOL_SIZE;
      const CLOUD_NEAR_COUNT = 8;
      const CLOUD_MID_COUNT = 22;
      const CLOUD_FOCAL = 520;
      const MAX_PITCH = 24 * Math.PI / 180;
      const CLOUD_COLORS = ["#ff9ec4", "#ff7aa2", "#ffd0e0"];
      const CLOUD_LAYER_ALPHAS = [1, 0.8, 0.52];
      const CLOUD_HEART_COUNT = 18;
      const CLOUD_LIGHT_COUNT = 24;
      const BACKGROUND_SPOT_COUNT = 4;


      const ambientParticles = new Array(AMBIENT_COUNT);
      const heartParticles = new Array(HEART_PARTICLE_COUNT);
      const heartPathX = new Float32Array(HEART_PATH_STEPS + 1);
      const heartPathY = new Float32Array(HEART_PATH_STEPS + 1);
      const heartPathLengths = new Float32Array(HEART_PATH_STEPS + 1);
      const recallPathX = new Float32Array(RECALL_PATH_STEPS + 1);
      const recallPathY = new Float32Array(RECALL_PATH_STEPS + 1);
      const explosionTravel = new Float32Array(FLIGHT_SAMPLE_STEPS + 1);
      const trailX = new Float32Array(HEART_PARTICLE_COUNT * 3);
      const trailY = new Float32Array(HEART_PARTICLE_COUNT * 3);
      const ballGlowCanvas = document.createElement("canvas");
      const heartSpriteVariants = new Array(CLOUD_TEXTS.length);
      const heartPhraseIndices = new Uint8Array(HEART_PARTICLE_COUNT);
      const cloudItems = new Array(CLOUD_ITEM_CAPACITY);
      const cloudDrawOrder = new Array(CLOUD_ITEM_CAPACITY);
      const cloudHearts = new Array(CLOUD_HEART_COUNT);
      const cloudLights = new Array(CLOUD_LIGHT_COUNT);
      const backgroundSpots = new Array(BACKGROUND_SPOT_COUNT);
      const titleSprites = new Array(3);
      const titleGlowCanvas = document.createElement("canvas");
      const cloudMeasureCanvas = document.createElement("canvas");
      const cloudMeasureContext = cloudMeasureCanvas.getContext("2d");

      let hasStarted = false;
      let poolInitialized = false;
      let isPaused = false;
      let degraded = LOW_POWER_DEVICE;
      let pageActive = true;
      let sceneVisible = true;
      let viewWidth = window.innerWidth;
      let viewHeight = window.innerHeight;
      let viewPixelRatio = 1;
      let heartCenterX = viewWidth / 2;
      let heartCenterY = viewHeight / 2;
      let heartPathTotalLength = 1;
      let animationFrameId = 0;
      let lastFrameTime = 0;
      let animationTime = 0;
      let phase = "snow";
      let phaseElapsed = 0;
      let heartParticleCursor = 0;
      let pencilX = 0;
      let pencilY = 0;
      let pencilAngle = 0;
      let pencilArcProgress = 0;
      let explosionOriginX = 0;
      let explosionOriginY = 0;

      let cloudAutoRotation = 0;
      let cloudManualRotation = 0;
      let cloudPitch = 0;
      let cloudZoom = 1;
      let focusItem = null;
      let focusTargetItem = null;
      let focusTurning = false;
      let focusTurn = 0;
      let focusTurnFromYaw = 0;
      let focusTurnToYaw = 0;
      let focusTurnFromPitch = 0;
      let focusTurnToPitch = 0;
      let focusMix = 0;
      let titleFloatMix = 0;
      let titleFloatTarget = 0;
      let focusFromX = 0;
      let focusFromY = 0;
      let tapStartX = 0;
      let tapStartY = 0;
      let tapStartTime = 0;
      let tapMoved = false;
      let hintSwitched = false;
      let lastTapAt = 0;
      let cloudInertiaY = 0;
      let cloudInertiaPitch = 0;
      let cloudAutoWeight = 1;
      let cloudDragging = false;
      let hoverItem = null;
      let hoverMix = 0;
      let lastTouchX = 0;
      let lastTouchY = 0;
      let lastTouchTime = 0;
      let messageWriteCursor = 0;

      let fpsWindowStart = 0;
      let fpsFrameCount = 0;
      let lowFpsDuration = 0;
      let toastTimer = 0;

      function clamp(value, minimum, maximum) {
        return Math.max(minimum, Math.min(maximum, value));
      }

      function showToast(text) {
        window.clearTimeout(toastTimer);
        toast.textContent = text;
        toast.classList.add("visible");
        toastTimer = window.setTimeout(() => {
          toast.classList.remove("visible");
        }, 1800);
      }

      function rebuildHeartPath() {
        heartCenterX = viewWidth / 2;
        heartCenterY = viewHeight * 0.47;

        const heartScale = Math.min(viewWidth / 42, viewHeight / 44) * 0.86;
        heartPathTotalLength = 0;
        heartPathLengths[0] = 0;

        for (let i = 0; i <= HEART_PATH_STEPS; i++) {
          const t = TAU * i / HEART_PATH_STEPS;
          const x = 16 * Math.pow(Math.sin(t), 3);
          const y = 13 * Math.cos(t)
            - 5 * Math.cos(2 * t)
            - 2 * Math.cos(3 * t)
            - Math.cos(4 * t);

          heartPathX[i] = heartCenterX + x * heartScale;
          heartPathY[i] = heartCenterY - y * heartScale;

          if (i > 0) {
            const segmentX = heartPathX[i] - heartPathX[i - 1];
            const segmentY = heartPathY[i] - heartPathY[i - 1];
            heartPathTotalLength += Math.sqrt(
              segmentX * segmentX + segmentY * segmentY
            );
            heartPathLengths[i] = heartPathTotalLength;
          }
        }

        heartPathTotalLength = Math.max(1, heartPathTotalLength);

        /* 倒放轨迹预先插值，收回阶段不再计算心形方程 */
        for (let i = 0; i <= RECALL_PATH_STEPS; i++) {
          const sourcePosition = HEART_REST_PROGRESS * HEART_PATH_STEPS
            * (1 - i / RECALL_PATH_STEPS);
          const sourceIndex = Math.floor(sourcePosition);
          const sourceFraction = sourcePosition - sourceIndex;
          const nextIndex = Math.min(HEART_PATH_STEPS, sourceIndex + 1);

          recallPathX[i] = heartPathX[sourceIndex]
            + (heartPathX[nextIndex] - heartPathX[sourceIndex]) * sourceFraction;
          recallPathY[i] = heartPathY[sourceIndex]
            + (heartPathY[nextIndex] - heartPathY[sourceIndex]) * sourceFraction;
        }
      }

      function resizeCanvas() {
        viewWidth = window.innerWidth;
        viewHeight = window.innerHeight;
        viewPixelRatio = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(viewWidth * viewPixelRatio);
        canvas.height = Math.round(viewHeight * viewPixelRatio);
        canvas.style.width = viewWidth + "px";
        canvas.style.height = viewHeight + "px";

        if (context) {
          context.setTransform(viewPixelRatio, 0, 0, viewPixelRatio, 0, 0);
        }

        rebuildHeartPath();

        if (poolInitialized) {
          for (let i = 0; i < AMBIENT_COUNT; i++) {
            const particle = ambientParticles[i];
            particle.x = Math.min(particle.x, viewWidth);
            particle.y = Math.min(particle.y, viewHeight + particle.size * 2);
          }
        }
      }

      function resetAmbientParticle(particle, initial) {
        const isHeart = particle.type === 1;

        particle.size = isHeart
          ? 5 + Math.random() * 7
          : 4 + Math.random() * 6;
        particle.x = Math.random() * viewWidth;
        particle.y = initial
          ? Math.random() * viewHeight
          : -particle.size * 2 - Math.random() * Math.max(40, viewHeight * 0.12);
        particle.speed = 24 + Math.random() * 42;
        particle.swingAmplitude = 10 + Math.random() * 30;
        particle.swingSpeed = 0.45 + Math.random() * 1.1;
        particle.phase = Math.random() * TAU;
        particle.rotation = Math.random() * TAU;
        particle.rotationSpeed = (Math.random() - 0.5) * 1.8;
        particle.opacity = 0.45 + Math.random() * 0.45;

        if (isHeart) {
          particle.color = AMBIENT_HEART_COLORS[
            Math.floor(Math.random() * AMBIENT_HEART_COLORS.length)
          ];
        }
      }

      function createHeartSprite(text, fontSize, color) {
        const font = '600 ' + fontSize
          + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        cloudMeasureContext.font = font;

        const naturalWidth = cloudMeasureContext.measureText(text).width;
        const textWidth = Math.min(
          naturalWidth,
          Math.min(170, viewWidth * 0.3)
        );
        const width = Math.ceil(textWidth + 8);
        const height = Math.ceil(fontSize + 8);
        const sprite = document.createElement("canvas");
        sprite.width = Math.ceil(width * TEXT_CACHE_SCALE);
        sprite.height = Math.ceil(height * TEXT_CACHE_SCALE);

        const spriteContext = sprite.getContext("2d");
        spriteContext.scale(TEXT_CACHE_SCALE, TEXT_CACHE_SCALE);
        spriteContext.font = font;
        spriteContext.textAlign = "center";
        spriteContext.textBaseline = "middle";
        spriteContext.fillStyle = color;

        /* 每个字号变体仅在这里渲染一次，动画热路径不再调用 fillText */
        spriteContext.fillText(text, width / 2, height / 2, textWidth);

        return {
          canvas: sprite,
          width: width,
          height: height,
          fontSize: fontSize
        };
      }

      function initializeHeartSpriteVariants() {
        for (let i = 0; i < CLOUD_TEXTS.length; i++) {
          const variants = new Array(HEART_FONT_VARIANTS);
          const fontSizes = [
            9 + Math.random(),
            11 + Math.random(),
            13 + Math.random()
          ];

          for (let variant = 0; variant < HEART_FONT_VARIANTS; variant++) {
            variants[variant] = createHeartSprite(
              CLOUD_TEXTS[i],
              fontSizes[variant],
              HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)]
            );
          }
          heartSpriteVariants[i] = variants;
        }
      }

      function initializeHeartPhraseOrder() {
        /* 每 100 个粒子包含全部 50 句各两次，并在组内随机洗牌 */
        for (let block = 0; block < HEART_PARTICLE_COUNT; block += 100) {
          for (let i = 0; i < 100; i++) {
            heartPhraseIndices[block + i] = i % CLOUD_TEXTS.length;
          }
          for (let i = 99; i > 0; i--) {
            const randomIndex = Math.floor(Math.random() * (i + 1));
            const current = block + i;
            const temporary = heartPhraseIndices[current];
            heartPhraseIndices[current] = heartPhraseIndices[block + randomIndex];
            heartPhraseIndices[block + randomIndex] = temporary;
          }
        }
      }

      function renderCloudItemSprite(item) {
        const font = "600 " + item.fontSize + 'px "PingFang SC", '
          + '"Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

        cloudMeasureContext.font = font;
        const naturalWidth = cloudMeasureContext.measureText(item.text).width;
        const maxWidth = Math.max(
          40,
          viewWidth * (item.layer === 0 ? 0.82 : 0.66)
        );
        const textWidth = Math.min(naturalWidth, maxWidth);

        item.width = Math.ceil(textWidth + 22);
        item.height = Math.ceil(item.fontSize + 22);

        const sprite = document.createElement("canvas");
        sprite.width = item.width * TEXT_CACHE_SCALE;
        sprite.height = item.height * TEXT_CACHE_SCALE;

        const spriteContext = sprite.getContext("2d");
        spriteContext.scale(TEXT_CACHE_SCALE, TEXT_CACHE_SCALE);
        spriteContext.font = font;
        spriteContext.textAlign = "center";
        spriteContext.textBaseline = "middle";

        /* 近景先垫一层暗晕，压在别的句子上也读得清 */
        if (item.layer === 0) {
          spriteContext.shadowColor = "rgba(26, 4, 14, 0.95)";
          spriteContext.shadowBlur = 9;
          spriteContext.fillStyle = "rgba(30, 5, 16, 0.92)";
          spriteContext.fillText(
            item.text,
            item.width / 2,
            item.height / 2,
            textWidth
          );
        }

        /* 粉色辉光烘焙进贴图，热路径不再开 shadowBlur */
        spriteContext.shadowColor = "rgba(255, 110, 160, 0.7)";
        spriteContext.shadowBlur = 7;
        spriteContext.fillStyle = item.color;
        spriteContext.fillText(
          item.text,
          item.width / 2,
          item.height / 2,
          textWidth
        );

        item.sprite = sprite;
      }

      function makeCloudItem(text, layer) {
        return {
          active: true,
          text: text,
          layer: layer,
          x: 0,
          y: 0,
          z: 0,
          color: CLOUD_COLORS[Math.floor(Math.random() * 3)],
          floatAmplitude: 0.02,
          floatSpeed: 0.5 + Math.random() * 0.6,
          floatPhase: Math.random() * TAU,
          layerAlpha: CLOUD_LAYER_ALPHAS[layer],
          projectedZ: 0,
          projectedScale: 1,
          screenX: 0,
          screenY: 0,
          fontSize: 0,
          width: 0,
          height: 0,
          sprite: null,
          /* 每句固定的平面倾斜 + X 轴微纵深偏转，让整片词云有前后层次 */
          tilt: ((Math.random() * 2 - 1) * 6) * Math.PI / 180,
          depthTiltX: ((Math.random() * 2 - 1) * 15) * Math.PI / 180,
          /* 流光扫过的初始相位，避免所有句子同频闪 */
          shinePhase: Math.random()
        };
      }

      function createBackgroundSpot(spot) {
        const diameter = Math.ceil(spot.radius * 2);
        const sprite = document.createElement("canvas");
        sprite.width = diameter;
        sprite.height = diameter;

        const spriteContext = sprite.getContext("2d");
        const gradient = spriteContext.createRadialGradient(
          spot.radius,
          spot.radius,
          0,
          spot.radius,
          spot.radius,
          spot.radius
        );
        gradient.addColorStop(0, "rgba(145, 24, 48, 0.2)");
        gradient.addColorStop(0.5, "rgba(118, 17, 40, 0.08)");
        gradient.addColorStop(1, "rgba(80, 8, 28, 0)");
        spriteContext.fillStyle = gradient;
        spriteContext.fillRect(0, 0, diameter, diameter);
        spot.sprite = sprite;
      }

      function initializeBallGlow() {
        ballGlowCanvas.width = 256;
        ballGlowCanvas.height = 256;
        const glowContext = ballGlowCanvas.getContext("2d");
        const gradient = glowContext.createRadialGradient(
          128, 128, 0, 128, 128, 128
        );
        gradient.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        gradient.addColorStop(0.25, "rgba(255, 220, 235, 0.75)");
        gradient.addColorStop(0.58, "rgba(255, 111, 156, 0.28)");
        gradient.addColorStop(1, "rgba(255, 111, 156, 0)");
        glowContext.fillStyle = gradient;
        glowContext.fillRect(0, 0, 256, 256);
      }

      function initializePoolsAndCaches() {
        if (poolInitialized) return;

        initializeBallGlow();

        /* 阻尼位移表 (1-e^{-kt})/k：3 秒共 180 帧，热路径只做查表插值 */
        for (let i = 0; i <= FLIGHT_SAMPLE_STEPS; i++) {
          const time = i / 60;
          explosionTravel[i] = (
            1 - Math.exp(-EXPLOSION_DRAG * time)
          ) / EXPLOSION_DRAG;
        }

        for (let i = 0; i < AMBIENT_COUNT; i++) {
          ambientParticles[i] = {
            type: i % 2,
            x: 0,
            y: 0,
            size: 0,
            speed: 0,
            swingAmplitude: 0,
            swingSpeed: 0,
            phase: 0,
            rotation: 0,
            rotationSpeed: 0,
            opacity: 1,
            color: "#ffffff"
          };
          resetAmbientParticle(ambientParticles[i], true);
        }

        initializeHeartSpriteVariants();
        initializeHeartPhraseOrder();

        for (let i = 0; i < HEART_PARTICLE_COUNT; i++) {
          /* 球面均匀方向（含纵深 z）与 1~3 倍初速全部预生成 */
          const directionZ = Math.random() * 2 - 1;
          const directionAngle = Math.random() * TAU;
          const directionRadius = Math.sqrt(1 - directionZ * directionZ);
          const speedFactor = 1 + Math.random() * 2;
          const baseSpeed = 400 + Math.random() * 170;
          const speed = baseSpeed * speedFactor;
          const ballAngle = Math.random() * TAU;
          const ballRadius = Math.sqrt(Math.random());
          const recallDelay = Math.random() * 0.25;

          heartParticles[i] = {
            active: false,
            x: 0,
            y: 0,
            originX: 0,
            originY: 0,
            startX: 0,
            startY: 0,
            ballUnitX: Math.cos(ballAngle) * ballRadius,
            ballUnitY: Math.sin(ballAngle) * ballRadius,
            velocityX: Math.cos(directionAngle) * directionRadius * speed,
            velocityY: Math.sin(directionAngle) * directionRadius * speed,
            directionZ: directionZ,
            speedFactor: speedFactor,
            explosionSpin: (Math.random() - 0.5) * 1.6,
            recallDelay: recallDelay,
            recallDuration: RECALL_DURATION - recallDelay,
            fontSize: 15,
            rotation: 0,
            originRotation: 0,
            opacity: 1,
            twinklePhase: 0,
            twinkleSpeed: 0,
            depthScale: 1,
            driftPhase: 0,
            /* 非空 = 这颗粒子是某句祝福的“主角”，爆发中直接飞向词云坐标 */
            heroItem: null,
            arcSign: Math.random() < 0.5 ? -1 : 1,
            sprite: null
          };
        }

        initializeTitleSprites();
        initializeCloudItems();
        initializeCloudDecorations();
        poolInitialized = true;
      }

      /* 近景 8 条的“屏幕落点”（相对画面宽高的偏移比例），每次加载重新洗牌 */
      const CLOUD_NEAR_SLOTS = [
        [-0.20, -0.40],
        [0.20, -0.38],
        [-0.24, -0.15],
        [0.24, -0.13],
        [-0.24, 0.13],
        [0.24, 0.15],
        [-0.18, 0.38],
        [0.18, 0.40]
      ];

      function shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const temporary = array[i];
          array[i] = array[j];
          array[j] = temporary;
        }
        return array;
      }

      function getCloudFontSize(layer) {
        const compact = viewWidth < 600;
        if (layer === 0) return compact ? 19 : 26;
        if (layer === 1) return compact ? 14 : 19;
        return compact ? 11 : 15;
      }

      /* 把“屏幕落点比例”反解成椭球坐标，保证最终视野里的疏密可控 */
      function placeGreetingAtScreen(item, fractionX, fractionY) {
        const perspective = 0.64 + 0.38 * clamp(item.z + 0.8, 0, 1);
        const scaleX = viewWidth * 0.56 * perspective * CLOUD_ZOOM_TARGET;
        const scaleY = viewHeight * 0.46 * perspective * CLOUD_ZOOM_TARGET;

        item.x = clamp(fractionX * viewWidth / scaleX, -0.78, 0.78);
        item.y = clamp(fractionY * viewHeight / scaleY, -1.26, 1.26);
      }

      function prepareGreetingItem(item) {
        item.fontSize = getCloudFontSize(item.layer);
        item.layerAlpha = CLOUD_LAYER_ALPHAS[item.layer];
        item.floatAmplitude = 0.01 + Math.random() * 0.024;
        item.floatSpeed = 0.35 + Math.random() * 0.6;
        item.floatPhase = Math.random() * TAU;

        /* 越远倾斜越大，近景克制一点，叠出空间层次 */
        const tiltLimit = item.layer === 2 ? 10 : item.layer === 1 ? 8 : 5;
        item.tilt = ((Math.random() * 2 - 1) * tiltLimit) * Math.PI / 180;

        renderCloudItemSprite(item);
      }

      /* 42 个抖动网格单元：先保证覆盖，再洗牌分配，避免扎堆和空洞 */
      function buildCloudCells() {
        const columns = 6;
        const rows = 7;
        const cells = [];
        const cellWidth = 1.0 / columns;
        const cellHeight = 0.92 / rows;

        for (let row = 0; row < rows; row++) {
          for (let column = 0; column < columns; column++) {
            cells.push({
              x: -0.5 + (column + 0.5) * cellWidth
                + (Math.random() - 0.5) * cellWidth * 0.7,
              y: -0.46 + (row + 0.5) * cellHeight
                + (Math.random() - 0.5) * cellHeight * 0.7
            });
          }
        }

        return shuffleArray(cells);
      }

      function initializeCloudItems() {
        const nearSlots = shuffleArray(CLOUD_NEAR_SLOTS.slice());
        const cells = buildCloudCells();
        const colors = [];

        for (let i = 0; i < BASE_CLOUD_COUNT; i++) {
          colors.push(CLOUD_COLORS[i % CLOUD_COLORS.length]);
        }
        shuffleArray(colors);

        for (let i = 0; i < BASE_CLOUD_COUNT; i++) {
          const layer = i < CLOUD_NEAR_COUNT
            ? 0
            : i < CLOUD_NEAR_COUNT + CLOUD_MID_COUNT
              ? 1
              : 2;
          const item = makeCloudItem(CLOUD_TEXTS[i], layer);

          item.color = colors[i];

          if (layer === 0) {
            item.z = -0.14 + Math.random() * 0.22;
            prepareGreetingItem(item);

            const slot = nearSlots[i];
            placeGreetingAtScreen(
              item,
              slot[0] + (Math.random() - 0.5) * 0.024,
              slot[1] + (Math.random() - 0.5) * 0.024
            );
          } else {
            item.z = layer === 1
              ? -0.5 + Math.random() * 0.44
              : -0.78 + Math.random() * 0.3;
            prepareGreetingItem(item);

            const cell = cells[i - CLOUD_NEAR_COUNT];
            placeGreetingAtScreen(item, cell.x, cell.y);
          }

          cloudItems[i] = item;
          cloudDrawOrder[i] = item;
        }

        refineCloudLayout();

        for (let i = 0; i < MESSAGE_POOL_SIZE; i++) {
          const item = makeCloudItem("", 0);
          item.active = false;
          item.fontSize = viewWidth < 600 ? 15 : 17;

          const index = BASE_CLOUD_COUNT + i;
          cloudItems[index] = item;
          cloudDrawOrder[index] = item;
        }
      }

      /* 屏幕空间去重叠：近景当锚点，中远景沿 y 推开，并给控制区留白 */
      function refineCloudLayout() {
        const centerX = viewWidth / 2;
        const centerY = viewHeight * 0.47;
        const scaleX = viewWidth * 0.56 * CLOUD_ZOOM_TARGET;
        const scaleY = viewHeight * 0.46 * CLOUD_ZOOM_TARGET;
        const yawSamples = [0, 0.28, -0.28, 0.56, -0.56];

        function measureAt(item, cosY, sinY) {
          const rotatedX = item.x * cosY + item.z * sinY;
          const rotatedZ = -item.x * sinY + item.z * cosY;
          const perspective = 0.64
            + 0.38 * clamp((rotatedZ + 0.8) / 1, 0, 1);
          const cosTilt = Math.abs(Math.cos(item.tilt));
          const sinTilt = Math.abs(Math.sin(item.tilt));

          return {
            x: centerX + rotatedX * scaleX * perspective,
            y: centerY + item.y * scaleY * perspective,
            width: (item.width * cosTilt + item.height * sinTilt)
              * perspective * CLOUD_ZOOM_TARGET,
            height: (item.width * sinTilt + item.height * cosTilt)
              * perspective * CLOUD_ZOOM_TARGET,
            perspective: perspective
          };
        }

        for (let pass = 0; pass < 22; pass++) {
          let moved = 0;
          const samples = new Array(yawSamples.length);

          for (let s = 0; s < yawSamples.length; s++) {
            const cosY = Math.cos(yawSamples[s]);
            const sinY = Math.sin(yawSamples[s]);
            const rects = new Array(BASE_CLOUD_COUNT);

            for (let i = 0; i < BASE_CLOUD_COUNT; i++) {
              rects[i] = measureAt(cloudItems[i], cosY, sinY);
            }
            samples[s] = rects;
          }

          for (let i = 0; i < BASE_CLOUD_COUNT; i++) {
            for (let j = i + 1; j < BASE_CLOUD_COUNT; j++) {
              const itemA = cloudItems[i];
              const itemB = cloudItems[j];
              const baseRectA = samples[0][i];
              const baseRectB = samples[0][j];

              let mover = itemB;
              let moverIndex = j;
              let anchorIndex = i;

              if (itemA.layer > itemB.layer) {
                mover = itemA;
                moverIndex = i;
                anchorIndex = j;
              } else if (itemA.layer === itemB.layer
                && Math.abs(baseRectB.y - centerY)
                  < Math.abs(baseRectA.y - centerY)) {
                mover = itemA;
                moverIndex = i;
                anchorIndex = j;
              }

              let worstOverlap = 0;
              let worstRect = null;
              let worstAnchor = null;

              for (let s = 0; s < samples.length; s++) {
                const rectMover = samples[s][moverIndex];
                const other = samples[s][moverIndex === i ? j : i];

                const overlapX = (rectMover.width + other.width) / 2 + 4
                  - Math.abs(rectMover.x - other.x);
                const overlapY = (rectMover.height + other.height) / 2 + 3
                  - Math.abs(rectMover.y - other.y);

                if (overlapX <= 0 || overlapY <= 0) continue;
                if (overlapY <= worstOverlap) continue;

                worstOverlap = overlapY;
                worstRect = rectMover;
                worstAnchor = other;
              }

              if (worstOverlap <= 0) continue;

              /* 沿 y 推开，屏幕窄时比横向移动更稳 */
              const direction = worstRect.y >= worstAnchor.y ? 1 : -1;
              const push = Math.min(worstOverlap, 14) + 1;

              mover.y = clamp(
                mover.y + direction * push / (scaleY * worstRect.perspective),
                -1.24,
                1.24
              );
              moved++;
            }
          }

          for (let i = 0; i < BASE_CLOUD_COUNT; i++) {
            const item = cloudItems[i];
            const rect = measureAt(item, 1, 0);

            /* 归位时先收进画面，镜头拉近后再自然出画 */
            const halfWidth = rect.width / 2;
            const limitX = Math.max(
              0,
              (viewWidth / 2 - halfWidth - 10) / (scaleX * rect.perspective)
            );

            item.x = clamp(item.x, -limitX, limitX);
          }

          if (moved === 0) break;
        }

        for (let i = 0; i < BASE_CLOUD_COUNT; i++) {
          const item = cloudItems[i];
          item.y = clamp(item.y, -1.24, 1.24);
        }
      }

      function initializeCloudDecorations() {
        const worldRadiusX = Math.min(viewWidth * 0.38, 420);
        const worldRadiusY = Math.min(viewHeight * 0.32, 280);

        for (let i = 0; i < CLOUD_HEART_COUNT; i++) {
          cloudHearts[i] = {
            x: (Math.random() * 2 - 1) * worldRadiusX * 1.1,
            y: (Math.random() * 2 - 1) * worldRadiusY,
            z: -100 + Math.random() * 340,
            size: 7 + Math.random() * 15,
            color: HEART_COLORS[Math.floor(Math.random() * 3)],
            opacity: 0.35 + Math.random() * 0.5,
            rotation: Math.random() * TAU,
            rotationSpeed: (Math.random() - 0.5) * 0.5,
            floatPhase: Math.random() * TAU,
            floatSpeed: 0.5 + Math.random() * 0.6
          };
        }

        for (let i = 0; i < CLOUD_LIGHT_COUNT; i++) {
          cloudLights[i] = {
            x: (Math.random() * 2 - 1) * worldRadiusX * 1.15,
            y: (Math.random() * 2 - 1) * worldRadiusY,
            z: -80 + Math.random() * 400,
            size: 1.5 + Math.random() * 3,
            opacity: 0.35 + Math.random() * 0.65,
            twinklePhase: Math.random() * TAU,
            twinkleSpeed: 2 + Math.random() * 2
          };
        }

        for (let i = 0; i < BACKGROUND_SPOT_COUNT; i++) {
          const spot = {
            baseX: 0.15 + Math.random() * 0.7,
            baseY: 0.15 + Math.random() * 0.7,
            radius: 100 + Math.random() * 110,
            moveX: 30 + Math.random() * 45,
            moveY: 20 + Math.random() * 40,
            speed: 0.1 + Math.random() * 0.14,
            phase: Math.random() * TAU,
            sprite: null
          };
          createBackgroundSpot(spot);
          backgroundSpots[i] = spot;
        }
      }

      /* 中央三行大字：粉色发光描边，缓存贴图一次，热路径只 drawImage */
      function createTitleSprite(text, fontSize, fill, stroke, blur, weight) {
        const font = weight + " " + fontSize + 'px "PingFang SC", '
          + '"Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
        cloudMeasureContext.font = font;

        const naturalWidth = cloudMeasureContext.measureText(text).width;
        const padding = Math.ceil(fontSize * 0.52);
        const width = Math.ceil(naturalWidth + padding * 2);
        const height = Math.ceil(fontSize * 1.5 + padding);
        const sprite = document.createElement("canvas");
        sprite.width = Math.ceil(width * TEXT_CACHE_SCALE);
        sprite.height = Math.ceil(height * TEXT_CACHE_SCALE);

        const spriteContext = sprite.getContext("2d");
        spriteContext.scale(TEXT_CACHE_SCALE, TEXT_CACHE_SCALE);
        spriteContext.font = font;
        spriteContext.textAlign = "center";
        spriteContext.textBaseline = "middle";
        spriteContext.lineJoin = "round";

        spriteContext.shadowColor = "rgba(255, 77, 142, 0.95)";
        spriteContext.shadowBlur = blur;
        spriteContext.strokeStyle = stroke;
        spriteContext.lineWidth = Math.max(2, fontSize * 0.085);
        spriteContext.strokeText(text, width / 2, height / 2);

        spriteContext.shadowBlur = Math.max(6, blur * 0.4);
        spriteContext.fillStyle = fill;
        spriteContext.fillText(text, width / 2, height / 2);

        return {
          canvas: sprite,
          width: width,
          height: height,
          fontSize: fontSize
        };
      }

      function createTitleGlow() {
        const size = 512;
        titleGlowCanvas.width = size;
        titleGlowCanvas.height = size;

        const glowContext = titleGlowCanvas.getContext("2d");
        const gradient = glowContext.createRadialGradient(
          size / 2,
          size / 2,
          0,
          size / 2,
          size / 2,
          size / 2
        );
        gradient.addColorStop(0, "rgba(58, 13, 24, 0.94)");
        gradient.addColorStop(0.52, "rgba(58, 13, 24, 0.62)");
        gradient.addColorStop(1, "rgba(58, 13, 24, 0)");
        glowContext.fillStyle = gradient;
        glowContext.fillRect(0, 0, size, size);
      }

      function initializeTitleSprites() {
        const compact = viewWidth < 600;
        const sizes = compact ? [42, 33, 22] : [56, 43, 28];

        /* 第三行 9 个字，按窄屏再收一次，保证不出画 */
        sizes[2] = Math.min(sizes[2], (viewWidth - 56) / 9);

        const lines = [
          {
            text: "李妍琪",
            size: sizes[0],
            fill: "#ffd3e4",
            stroke: "#ff4d8e",
            blur: 18,
            weight: 800
          },
          {
            text: "生日快乐！",
            size: sizes[1],
            fill: "#ffc9dd",
            stroke: "#ff5c9a",
            blur: 15,
            weight: 800
          },
          {
            text: "现在你和我一样大了哦",
            size: sizes[2],
            fill: "#ffb6cf",
            stroke: "#ff77ad",
            blur: 10,
            weight: 700
          }
        ];

        for (let i = 0; i < 3; i++) {
          const line = lines[i];
          titleSprites[i] = createTitleSprite(
            line.text,
            line.size,
            line.fill,
            line.stroke,
            line.blur,
            line.weight
          );
        }

        createTitleGlow();
      }

      function drawSnowflake(ctx, x, y, size, rotation) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rotation);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1, size * 0.16);
        ctx.lineCap = "round";
        ctx.shadowColor = "rgba(147, 116, 190, 0.2)";
        ctx.shadowBlur = degraded ? 0 : 2;
        ctx.beginPath();

        for (let i = 0; i < 6; i++) {
          const angle = i * Math.PI / 3;
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(angle) * size, Math.sin(angle) * size);
        }

        ctx.stroke();
        ctx.restore();
      }

      function drawAmbientParticles(delta, opacityScale) {
        const limit = degraded ? AMBIENT_COUNT / 2 : AMBIENT_COUNT;

        for (let i = 0; i < limit; i++) {
          const particle = ambientParticles[i];

          if (delta > 0) {
            particle.y += particle.speed * delta;
            particle.rotation += particle.rotationSpeed * delta;

            if (particle.y - particle.size * 2 > viewHeight) {
              resetAmbientParticle(particle, false);
            }
          }

          const drawX = particle.x + Math.sin(
            animationTime * particle.swingSpeed + particle.phase
          ) * particle.swingAmplitude;

          context.globalAlpha = particle.opacity * opacityScale;

          if (particle.type === 0) {
            drawSnowflake(
              context,
              drawX,
              particle.y,
              particle.size,
              particle.rotation
            );
          } else {
            drawHeart(
              context,
              drawX,
              particle.y,
              particle.size,
              particle.color,
              particle.rotation
            );
          }
        }

        context.globalAlpha = 1;
      }

      function updatePencilPosition(progress) {
        const pathPosition = progress * HEART_PATH_STEPS;
        const index = Math.min(
          HEART_PATH_STEPS - 1,
          Math.floor(pathPosition)
        );
        const fraction = pathPosition - index;
        const nextIndex = index + 1;

        pencilX = heartPathX[index]
          + (heartPathX[nextIndex] - heartPathX[index]) * fraction;
        pencilY = heartPathY[index]
          + (heartPathY[nextIndex] - heartPathY[index]) * fraction;

        const segmentLength = heartPathLengths[nextIndex] - heartPathLengths[index];
        pencilArcProgress = (
          heartPathLengths[index] + segmentLength * fraction
        ) / heartPathTotalLength;

        const previousIndex = Math.max(0, index - 1);
        const tangentIndex = Math.min(HEART_PATH_STEPS, index + 2);
        pencilAngle = Math.atan2(
          heartPathY[tangentIndex] - heartPathY[previousIndex],
          heartPathX[tangentIndex] - heartPathX[previousIndex]
        ) - Math.PI / 2;
      }

      function getHeartParticleLimit() {
        return degraded ? HEART_PARTICLE_COUNT / 2 : HEART_PARTICLE_COUNT;
      }

      function spawnHeartParticles(targetCount) {
        const boundedTarget = Math.min(getHeartParticleLimit(), targetCount);

        while (heartParticleCursor < boundedTarget) {
          const particle = heartParticles[heartParticleCursor];
          const phraseIndex = heartPhraseIndices[heartParticleCursor];
          const variants = heartSpriteVariants[phraseIndex];
          const jitterAngle = Math.random() * TAU;
          const jitterRadius = Math.random() * 6;

          particle.active = true;
          particle.x = pencilX + Math.cos(jitterAngle) * jitterRadius;
          particle.y = pencilY + Math.sin(jitterAngle) * jitterRadius;
          particle.sprite = variants[Math.floor(Math.random() * variants.length)];
          particle.fontSize = particle.sprite.fontSize;
          particle.rotation = (Math.random() * 2 - 1) * 15 * Math.PI / 180;
          particle.opacity = 0.78 + Math.random() * 0.22;
          particle.twinklePhase = Math.random() * TAU;
          particle.twinkleSpeed = 1.4 + Math.random() * 1.6;

          heartParticleCursor++;
        }
      }

      function drawHeartParticles(ctx, scale, time, twinkle) {
        ctx.save();
        ctx.translate(heartCenterX, heartCenterY);
        ctx.scale(scale, scale);
        ctx.translate(-heartCenterX, -heartCenterY);

        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];
          if (!particle.active) continue;

          const sprite = particle.sprite;
          const drawWidth = sprite.width;
          const drawHeight = sprite.height;
          const shimmer = twinkle
            ? 0.86 + 0.14 * Math.sin(time * particle.twinkleSpeed + particle.twinklePhase)
            : 1;

          ctx.save();
          ctx.translate(particle.x, particle.y);
          ctx.rotate(particle.rotation);
          ctx.globalAlpha = particle.opacity * shimmer;
          ctx.drawImage(
            sprite.canvas,
            -drawWidth / 2,
            -drawHeight / 2,
            drawWidth,
            drawHeight
          );
          ctx.restore();
        }

        ctx.restore();
      }

      function drawPencil(ctx, x, y, rotation, opacity) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rotation);
        ctx.globalAlpha = opacity;
        ctx.lineJoin = "round";

        ctx.fillStyle = "#f4b8c2";
        ctx.fillRect(-6, -66, 12, 11);
        ctx.fillStyle = "#e7dce5";
        ctx.fillRect(-6, -57, 12, 5);

        ctx.fillStyle = "#ef7f9f";
        ctx.fillRect(-6, -52, 12, 39);
        ctx.strokeStyle = "#d65d82";
        ctx.lineWidth = 1;
        ctx.strokeRect(-6, -52, 12, 39);

        ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
        ctx.fillRect(-3.5, -49, 2, 32);

        ctx.beginPath();
        ctx.moveTo(-6, -13);
        ctx.lineTo(6, -13);
        ctx.lineTo(0, 2);
        ctx.closePath();
        ctx.fillStyle = "#b43758";
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-2.4, -3.5);
        ctx.lineTo(2.4, -3.5);
        ctx.lineTo(0, 2);
        ctx.closePath();
        ctx.fillStyle = "#7f1f3c";
        ctx.fill();

        ctx.restore();
      }

      function recordHeartOrigins() {
        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];
          particle.originX = particle.x;
          particle.originY = particle.y;
          particle.originRotation = particle.rotation;
        }
      }

      function updateRecallPencil(progress) {
        const pathPosition = progress * RECALL_PATH_STEPS;
        const index = Math.min(RECALL_PATH_STEPS - 1, Math.floor(pathPosition));
        const fraction = pathPosition - index;
        const nextIndex = index + 1;

        pencilX = recallPathX[index]
          + (recallPathX[nextIndex] - recallPathX[index]) * fraction;
        pencilY = recallPathY[index]
          + (recallPathY[nextIndex] - recallPathY[index]) * fraction;

        const previousIndex = Math.max(0, index - 1);
        pencilAngle = Math.atan2(
          recallPathY[nextIndex] - recallPathY[previousIndex],
          recallPathX[nextIndex] - recallPathX[previousIndex]
        ) - Math.PI / 2;
      }

      function updateRecallParticles() {
        const progress = Math.min(phaseElapsed / RECALL_DURATION, 1);
        updateRecallPencil(progress);

        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];
          const localProgress = clamp(
            (phaseElapsed - particle.recallDelay) / particle.recallDuration,
            0,
            1
          );
          const eased = localProgress * localProgress * localProgress;

          particle.x = particle.originX
            + (pencilX - particle.originX) * eased;
          particle.y = particle.originY
            + (pencilY - particle.originY) * eased;
        }
      }

      function getBallRadius() {
        return Math.min(viewWidth / 12, 80);
      }

      function drawBallGlow(x, y, radius, brightness) {
        const glowSize = radius * 4.2;
        context.globalAlpha = clamp(brightness, 0, 1);
        context.drawImage(
          ballGlowCanvas,
          x - glowSize / 2,
          y - glowSize / 2,
          glowSize,
          glowSize
        );
        context.globalAlpha = 1;
      }

      function updateAndDrawGatherBall() {
        const progress = Math.min(phaseElapsed / GATHER_DURATION, 1);
        const radius = getBallRadius();
        const ballX = pencilX + Math.sin(animationTime * 53) * 1.8;
        const ballY = pencilY + Math.cos(animationTime * 47) * 1.5;
        const brightness = 0.35 + progress * 0.65;

        drawBallGlow(ballX, ballY, radius, brightness);

        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];
          particle.x = ballX + particle.ballUnitX * radius;
          particle.y = ballY + particle.ballUnitY * radius;
          particle.rotation += 0.02;
        }

        drawHeartParticles(context, 1, animationTime, true);

        context.save();
        context.strokeStyle = "#ffffff";
        context.lineWidth = 1.5;
        context.shadowColor = "#ffffff";
        context.shadowBlur = degraded ? 0 : 8;

        for (let i = 0; i < 3; i++) {
          const pulse = (phaseElapsed * 2 + i / 3) % 1;
          context.globalAlpha = (1 - pulse) * 0.38 * brightness;
          context.beginPath();
          context.arc(
            ballX,
            ballY,
            radius * (0.9 + pulse * 2.1),
            0,
            TAU
          );
          context.stroke();
        }
        context.restore();
      }

      function smoothstep(edge0, edge1, value) {
        const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
      }

      function sampleExplosionTravel(time) {
        const position = Math.min(time * 60, FLIGHT_SAMPLE_STEPS);
        const index = Math.floor(position);
        const fraction = position - index;
        const nextIndex = Math.min(FLIGHT_SAMPLE_STEPS, index + 1);

        return explosionTravel[index]
          + (explosionTravel[nextIndex] - explosionTravel[index]) * fraction;
      }

      function prepareExplosion() {
        explosionOriginX = pencilX;
        explosionOriginY = pencilY;
        const radius = getBallRadius();
        const centerX = viewWidth / 2;
        const centerY = viewHeight * 0.47;
        cloudZoom = 1;

        /* 按“喷发方向”给每句挑主角粒子：朝目标飞的那颗，避免横穿画面 */
        const targetX = new Float32Array(CLOUD_TEXTS.length);
        const targetY = new Float32Array(CLOUD_TEXTS.length);

        for (let p = 0; p < CLOUD_TEXTS.length; p++) {
          const item = cloudItems[p];
          projectCloudItem(item, 1, 0, 1, 0, centerX, centerY, 0);
          targetX[p] = item.screenX;
          targetY[p] = item.screenY;
        }

        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];

          particle.heroItem = null;
          particle.startX = explosionOriginX + particle.ballUnitX * radius;
          particle.startY = explosionOriginY + particle.ballUnitY * radius;
          particle.x = particle.startX;
          particle.y = particle.startY;
          particle.rotation = particle.originRotation;
          particle.depthScale = 1;
          particle.driftPhase = Math.random() * TAU;

          const trailIndex = i * 3;
          for (let frame = 0; frame < 3; frame++) {
            trailX[trailIndex + frame] = particle.x;
            trailY[trailIndex + frame] = particle.y;
          }
        }

        /* 选“爆散终点离目标最近”的那颗：归位位移最小，也不会回穿画面中间 */
        const seekEndTravel = sampleExplosionTravel(1.8) * 0.75;
        const bestScore = new Float32Array(CLOUD_TEXTS.length).fill(Infinity);
        const bestIndex = new Int16Array(CLOUD_TEXTS.length).fill(-1);

        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];
          if (!particle.active) continue;

          const phraseIndex = heartPhraseIndices[i];
          const endX = particle.startX + particle.velocityX * seekEndTravel;
          const endY = particle.startY + particle.velocityY * seekEndTravel;
          const deltaX = targetX[phraseIndex] - endX;
          const deltaY = targetY[phraseIndex] - endY;
          const distanceSq = deltaX * deltaX + deltaY * deltaY;

          const targetXFromOrigin = targetX[phraseIndex] - explosionOriginX;
          const targetYFromOrigin = targetY[phraseIndex] - explosionOriginY;
          const backward = particle.velocityX * targetXFromOrigin
            + particle.velocityY * targetYFromOrigin < 0;

          const score = backward ? distanceSq * 4 : distanceSq;

          if (score < bestScore[phraseIndex]) {
            bestScore[phraseIndex] = score;
            bestIndex[phraseIndex] = i;
          }
        }

        for (let p = 0; p < CLOUD_TEXTS.length; p++) {
          if (bestIndex[p] >= 0) {
            heartParticles[bestIndex[p]].heroItem = cloudItems[p];
          }
        }

        /* 背景四段渐变从纯白起步，深色层在归位时同步压下来 */
        updateExplosionBackground(0);
        darkLayer.style.opacity = "0";
      }

      function updateExplosionBackground(progress) {
        pinkLayer1.style.opacity = String(smoothstep(0, 0.3, progress));
        pinkLayer2.style.opacity = String(smoothstep(0.3, 0.7, progress));
        pinkLayer3.style.opacity = String(smoothstep(0.62, 1, progress));
      }

      function drawExplosionSprite(particle, x, y, scale, alpha, rotation) {
        const sprite = particle.sprite;
        const width = sprite.width * scale;
        const height = sprite.height * scale;

        context.globalAlpha = alpha;

        if (rotation === 0) {
          context.drawImage(
            sprite.canvas,
            x - width / 2,
            y - height / 2,
            width,
            height
          );
          return;
        }

        context.save();
        context.translate(x, y);
        context.rotate(rotation);
        context.drawImage(sprite.canvas, -width / 2, -height / 2, width, height);
        context.restore();
      }

      function updateAndDrawExplosion() {
        const progress = Math.min(phaseElapsed / EXPLOSION_DURATION, 1);
        const travel = sampleExplosionTravel(phaseElapsed);
        const outMargin = 90;
        const trailFade = 1 - smoothstep(1.75, 2.15, phaseElapsed);
        const motionDecay = Math.exp(-EXPLOSION_DRAG * phaseElapsed);
        /* 非主角粒子在爆发末段淡出删减，词云只留 50 句 */
        const pruneFade = 1 - smoothstep(1.6, 2.12, phaseElapsed);
        const centerX = viewWidth / 2;
        const centerY = viewHeight * 0.47;

        /* 喷发与镜头推近同时发生，推近结束后才开始归位 */
        cloudZoom = 1 + (CLOUD_ZOOM_TARGET - 1)
          * smoothstep(0.2, 1.05, phaseElapsed);

        updateExplosionBackground(progress);
        /* 深色背景在归位的同时压下来，到词云时已完成换场 */
        darkLayer.style.opacity = String(smoothstep(0.55, 0.99, progress));

        for (let i = 0; i < heartParticleCursor; i++) {
          const particle = heartParticles[i];
          if (!particle.active) continue;

          const trailIndex = i * 3;
          trailX[trailIndex + 2] = trailX[trailIndex + 1];
          trailY[trailIndex + 2] = trailY[trailIndex + 1];
          trailX[trailIndex + 1] = trailX[trailIndex];
          trailY[trailIndex + 1] = trailY[trailIndex];
          trailX[trailIndex] = particle.x;
          trailY[trailIndex] = particle.y;

          if (particle.heroItem) {
            const item = particle.heroItem;

            /* 喷发与推近先完成，0.95 秒起收束，1.95 秒前站到词云位置 */
            const seek = smoothstep(0.95, 1.95, phaseElapsed);
            projectCloudItem(item, 1, 0, 1, 0, centerX, centerY, 0);

            /* 收着走：只飞目标方向的一小段，剩下的交给归位插值 */
            const ballisticX = particle.startX + particle.velocityX * travel * 0.85;
            const ballisticY = particle.startY + particle.velocityY * travel * 0.85;
            const deltaX = item.screenX - ballisticX;
            const deltaY = item.screenY - ballisticY;
            const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
            const arc = Math.sin(seek * Math.PI) * 26 * particle.arcSign;
            const nextX = ballisticX + deltaX * seek
              - deltaY / distance * arc;
            const nextY = ballisticY + deltaY * seek
              + deltaX / distance * arc;

            const depthT = clamp((item.projectedScale - 0.64) / 0.38, 0, 1);
            const targetAlpha = item.layerAlpha * (0.45 + 0.55 * depthT);
            const startScale = particle.sprite.fontSize * 0.9 / item.fontSize;
            const targetScale = item.projectedScale * cloudZoom;
            const drawScale = startScale
              + (targetScale - startScale) * seek;
            const rotation = particle.originRotation * (1 - seek)
              + item.tilt * seek;

            particle.x = nextX;
            particle.y = nextY;
            particle.rotation = rotation;

            const trailStrength = targetAlpha * trailFade
              * clamp(particle.speedFactor * motionDecay * 0.6, 0, 1);

            for (let frame = 2; frame >= 0; frame--) {
              drawCloudSprite(
                item,
                trailX[trailIndex + frame],
                trailY[trailIndex + frame],
                drawScale * 0.98,
                trailStrength * (0.06 + (2 - frame) * 0.05),
                rotation
              );
            }

            drawCloudSprite(
              item,
              nextX,
              nextY,
              drawScale,
              targetAlpha,
              rotation
            );
            continue;
          }

          let nextX = particle.startX + particle.velocityX * travel;
          let nextY = particle.startY + particle.velocityY * travel;

          /* 冲出屏幕的粒子直接移除，不做淡出 */
          if (
            nextX < -outMargin
            || nextX > viewWidth + outMargin
            || nextY < -outMargin
            || nextY > viewHeight + outMargin
          ) {
            particle.active = false;
            continue;
          }

          if (pruneFade <= 0.01) {
            particle.active = false;
            continue;
          }

          nextX += Math.sin(
            animationTime * 0.7 + particle.driftPhase
          ) * 4;
          nextY += Math.cos(
            animationTime * 0.6 + particle.driftPhase
          ) * 3;

          particle.x = nextX;
          particle.y = nextY;
          particle.depthScale = clamp(
            1 + particle.directionZ
              * (1 - Math.exp(-1.1 * phaseElapsed)) * 0.34,
            0.6,
            1.5
          ) * (1 - 0.2 * smoothstep(0, 0.35, phaseElapsed));
          particle.rotation = particle.originRotation
            + particle.explosionSpin
              * (1 - Math.exp(-1.3 * phaseElapsed)) / 1.3;

          /* 只取前三帧位置做残影，速度越慢残影越淡，热路径无模糊 */
          const trailStrength = particle.opacity * trailFade * pruneFade
            * clamp(particle.speedFactor * motionDecay * 0.6, 0, 1);

          for (let frame = 2; frame >= 0; frame--) {
            drawExplosionSprite(
              particle,
              trailX[trailIndex + frame],
              trailY[trailIndex + frame],
              particle.depthScale * 0.96,
              trailStrength * (0.07 + (2 - frame) * 0.06),
              particle.rotation
            );
          }

          drawExplosionSprite(
            particle,
            particle.x,
            particle.y,
            particle.depthScale,
            particle.opacity * 0.82 * pruneFade,
            particle.rotation
          );
        }

        /* 峰值（第 1 秒）叠加 0.15 秒白闪，透明度上限 0.5 */
        const flashDistance = Math.abs(phaseElapsed - FLASH_CENTER);
        if (flashDistance <= FLASH_HALF) {
          const flashAlpha = FLASH_PEAK * Math.cos(
            (flashDistance / FLASH_HALF) * Math.PI / 2
          );

          context.globalAlpha = clamp(flashAlpha, 0, FLASH_PEAK);
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, viewWidth, viewHeight);
        }

        context.globalAlpha = 1;

        if (progress >= 1) {
          finishExplosion();
          enterWordCloud();
        }
      }

      /* 主角粒子直接画目标句子的词云贴图，换场时像素级对齐 */
      function drawCloudSprite(item, x, y, scale, alpha, rotation) {
        const width = item.width * scale;
        const height = item.height * scale;

        context.globalAlpha = alpha;
        context.save();
        context.translate(x, y);
        if (rotation !== 0) context.rotate(rotation);
        context.drawImage(item.sprite, -width / 2, -height / 2, width, height);
        context.restore();
      }

      function finishExplosion() {
        /* 50 句已在爆发中归位，其余粒子已淡出，直接清场 */
        for (let i = 0; i < heartParticleCursor; i++) {
          heartParticles[i].active = false;
        }
      }

      function compareCloudDepth(a, b) {
        return a.projectedZ - b.projectedZ;
      }

      function updateCloudRotation(delta) {
        if (focusTurning) {
          focusTurn = Math.min(1, focusTurn + delta / 0.9);
          const ease = smoothstep(0, 1, focusTurn);

          cloudManualRotation = focusTurnFromYaw
            + (focusTurnToYaw - focusTurnFromYaw) * ease;
          cloudPitch = focusTurnFromPitch
            + (focusTurnToPitch - focusTurnFromPitch) * ease;
          cloudAutoWeight = 0;
          cloudInertiaY = 0;
          cloudInertiaPitch = 0;

          if (focusTurn >= 1) {
            focusTurning = false;
            focusItem = focusTargetItem;
            focusTargetItem = null;
            focusMix = 0;

            /* 记录聚焦瞬间的位置，放大时从这里滑到画面正中 */
            const totalYaw = cloudAutoRotation + cloudManualRotation;
            projectCloudItem(
              focusItem,
              Math.cos(totalYaw),
              Math.sin(totalYaw),
              Math.cos(cloudPitch),
              Math.sin(cloudPitch),
              viewWidth / 2,
              viewHeight * 0.47,
              0
            );
            focusFromX = focusItem.screenX;
            focusFromY = focusItem.screenY;
          }

          return;
        }

        if (!cloudDragging) {
          cloudManualRotation += cloudInertiaY * delta;
          cloudPitch = clamp(
            cloudPitch + cloudInertiaPitch * delta,
            -MAX_PITCH,
            MAX_PITCH
          );

          const inertiaDecay = Math.exp(-3.2 * delta);
          cloudInertiaY *= inertiaDecay;
          cloudInertiaPitch *= inertiaDecay;
          cloudAutoWeight = Math.min(1, cloudAutoWeight + delta / 1.5);
        }

        /* 整体缓慢公转 */
        cloudAutoRotation += delta * 0.05 * cloudAutoWeight;
      }

      function drawBackgroundSpots(alphaScale) {
        const limit = degraded ? 2 : BACKGROUND_SPOT_COUNT;
        const scale = alphaScale === undefined ? 1 : alphaScale;

        context.globalAlpha = scale;

        for (let i = 0; i < limit; i++) {
          const spot = backgroundSpots[i];
          const x = spot.baseX * viewWidth + Math.sin(
            animationTime * spot.speed + spot.phase
          ) * spot.moveX;
          const y = spot.baseY * viewHeight + Math.cos(
            animationTime * spot.speed * 0.83 + spot.phase
          ) * spot.moveY;

          context.drawImage(
            spot.sprite,
            x - spot.radius,
            y - spot.radius
          );
        }

        context.globalAlpha = 1;
      }

      function drawSparkle(x, y, size, alpha) {
        context.save();
        context.translate(x, y);
        context.globalAlpha = alpha;
        context.fillStyle = "#ffffff";
        context.shadowColor = "#ffffff";
        context.shadowBlur = degraded ? 0 : 4;
        context.beginPath();
        context.moveTo(0, -size * 2);
        context.lineTo(size * 0.45, -size * 0.45);
        context.lineTo(size * 2, 0);
        context.lineTo(size * 0.45, size * 0.45);
        context.lineTo(0, size * 2);
        context.lineTo(-size * 0.45, size * 0.45);
        context.lineTo(-size * 2, 0);
        context.lineTo(-size * 0.45, -size * 0.45);
        context.closePath();
        context.fill();
        context.restore();
      }

      function drawCloudDecorations(cosY, sinY, cosX, sinX, centerX, centerY, fadeIn) {
        const heartLimit = degraded ? CLOUD_HEART_COUNT / 2 : CLOUD_HEART_COUNT;
        const lightLimit = degraded ? CLOUD_LIGHT_COUNT / 2 : CLOUD_LIGHT_COUNT;

        for (let i = 0; i < heartLimit; i++) {
          const item = cloudHearts[i];
          const floatingY = item.y + Math.sin(
            animationTime * item.floatSpeed + item.floatPhase
          ) * 9;
          const rotatedX = item.x * cosY + item.z * sinY;
          const rotatedZ = -item.x * sinY + item.z * cosY;
          const rotatedY = floatingY * cosX - rotatedZ * sinX;
          const finalZ = floatingY * sinX + rotatedZ * cosX;
          const perspective = CLOUD_FOCAL / (CLOUD_FOCAL + finalZ);

          context.globalAlpha = item.opacity * clamp(
            (perspective - 0.45) / 0.75,
            0.15,
            1
          ) * fadeIn;
          drawHeart(
            context,
            centerX + rotatedX * perspective,
            centerY + rotatedY * perspective,
            item.size * perspective,
            item.color,
            item.rotation + animationTime * item.rotationSpeed
          );
        }

        for (let i = 0; i < lightLimit; i++) {
          const item = cloudLights[i];
          const rotatedX = item.x * cosY + item.z * sinY;
          const rotatedZ = -item.x * sinY + item.z * cosY;
          const rotatedY = item.y * cosX - rotatedZ * sinX;
          const finalZ = item.y * sinX + rotatedZ * cosX;
          const perspective = CLOUD_FOCAL / (CLOUD_FOCAL + finalZ);
          const twinkle = 0.35 + 0.65 * (
            0.5 + 0.5 * Math.sin(
              animationTime * item.twinkleSpeed + item.twinklePhase
            )
          );

          drawSparkle(
            centerX + rotatedX * perspective,
            centerY + rotatedY * perspective,
            item.size * perspective,
            item.opacity * twinkle * fadeIn
          );
        }

        context.globalAlpha = 1;
      }

      /* 以相机为原点做透视：z 越负越远，缩放与透明度一起衰减 */
      function projectCloudItem(
        item,
        cosY,
        sinY,
        cosX,
        sinX,
        centerX,
        centerY,
        extraZ
      ) {
        const floatingY = item.y + Math.sin(
          animationTime * item.floatSpeed + item.floatPhase
        ) * item.floatAmplitude;
        const z = item.z + extraZ;
        const rotatedX = item.x * cosY + z * sinY;
        const rotatedZ = -item.x * sinY + z * cosY;
        const rotatedY = floatingY * cosX - rotatedZ * sinX;
        const finalZ = floatingY * sinX + rotatedZ * cosX;
        const depth = clamp(finalZ + 0.8, 0, 1);
        const perspective = 0.64 + 0.38 * depth;

        item.projectedZ = finalZ;
        item.projectedScale = perspective;
        item.screenX = centerX
          + rotatedX * viewWidth * 0.56 * perspective * cloudZoom;
        item.screenY = centerY
          + rotatedY * viewHeight * 0.46 * perspective * cloudZoom;
      }

      function drawCloud(delta, fadeIn) {
        updateCloudRotation(delta);

        const rotationY = cloudAutoRotation + cloudManualRotation;
        const cosY = Math.cos(rotationY);
        const sinY = Math.sin(rotationY);
        const cosX = Math.cos(cloudPitch);
        const sinX = Math.sin(cloudPitch);
        const centerX = viewWidth / 2;
        const centerY = viewHeight * 0.47;

        drawCloudDecorations(
          cosY,
          sinY,
          cosX,
          sinX,
          centerX,
          centerY,
          Math.min(1, phaseElapsed / 0.6)
        );

        for (let i = 0; i < CLOUD_ITEM_CAPACITY; i++) {
          const item = cloudItems[i];

          if (!item.active || item === focusItem) {
            item.projectedZ = Infinity;
            continue;
          }

          projectCloudItem(
            item,
            cosY,
            sinY,
            cosX,
            sinX,
            centerX,
            centerY,
            0
          );
        }

        cloudDrawOrder.sort(compareCloudDepth);

        for (let i = 0; i < CLOUD_ITEM_CAPACITY; i++) {
          const item = cloudDrawOrder[i];
          if (!item.active || item === focusItem) continue;

          const isHovered = item === hoverItem && !focusItem && !degraded;
          const drawScale = item.projectedScale * cloudZoom
            * (isHovered ? 1 + 0.1 * hoverMix : 1);
          if (drawScale <= 0.02) continue;

          const drawWidth = item.width * drawScale;
          const drawHeight = item.height * drawScale;

          if (
            item.screenX < -drawWidth
            || item.screenX > viewWidth + drawWidth
            || item.screenY < -drawHeight
            || item.screenY > viewHeight + drawHeight
          ) {
            continue;
          }

          const depthT = clamp((item.projectedScale - 0.64) / 0.38, 0, 1);
          const depthAlpha = 0.45 + 0.55 * depthT;
          let alpha = item.layerAlpha * depthAlpha * fadeIn
            * (1 - 0.32 * focusMix);
          if (hoverMix > 0 && !focusItem) {
            alpha *= isHovered ? 1 + 0.2 * hoverMix : 1 - 0.42 * hoverMix;
          }
          alpha = Math.min(1, alpha);

          context.globalAlpha = alpha;
          context.save();
          context.translate(item.screenX, item.screenY);
          if (item.tilt !== 0) context.rotate(item.tilt);
          /* Canvas 2D 以纵向透视压缩模拟绕 X 轴的轻微偏转；降级时关闭。 */
          if (!degraded && item.depthTiltX) {
            context.transform(1, 0, 0, Math.cos(item.depthTiltX), 0, 0);
          }
          context.drawImage(
            item.sprite,
            -drawWidth / 2,
            -drawHeight / 2,
            drawWidth,
            drawHeight
          );

          /* 同色系斜向流光：裁出一条移动光带，用 lighter 提亮同一张贴图 */
          if (!degraded && drawWidth > 24) {
            const sweep = (animationTime * 0.26 + item.shinePhase) % 1;
            const bandCenter = drawWidth * (-0.62 + sweep * 1.24);
            const bandWidth = drawWidth * 0.26;

            if (
              bandCenter > -drawWidth * 0.62
              && bandCenter < drawWidth * 0.62
            ) {
              context.beginPath();
              context.rect(
                bandCenter - bandWidth / 2,
                -drawHeight / 2,
                bandWidth,
                drawHeight
              );
              context.clip();
              context.globalCompositeOperation = "lighter";
              context.globalAlpha = alpha * 0.28;
              context.drawImage(
                item.sprite,
                -drawWidth / 2,
                -drawHeight / 2,
                drawWidth,
                drawHeight
              );
            }
          }

          context.restore();
        }

        context.globalAlpha = 1;
      }

      /* 中央大字在“被点句子接管”时缩小并漂浮到上方 */
      function getTitleCardLayout() {
        const spacing = 0.86;
        let totalHeight = 0;
        let maxWidth = 0;

        for (let i = 0; i < 3; i++) {
          totalHeight += titleSprites[i].height * spacing;
          maxWidth = Math.max(maxWidth, titleSprites[i].width);
        }

        const floatEase = titleFloatMix;
        const scale = 1 - 0.52 * floatEase;
        const x = viewWidth / 2 + floatEase * (
          viewWidth * 0.19 - viewWidth / 2 + Math.sin(animationTime * 0.45) * 12
        );
        const y = viewHeight * 0.46 + floatEase * (
          viewHeight * 0.13 - viewHeight * 0.46
            + Math.cos(animationTime * 0.37) * 7
        );

        return {
          x: x,
          y: y,
          scale: scale,
          width: maxWidth * scale,
          height: totalHeight * scale
        };
      }

      function drawCenterTitle() {
        const fade = smoothstep(0.1, 0.95, phaseElapsed);
        if (fade <= 0) return;

        const layout = getTitleCardLayout();
        const pulse = 1 + 0.02 * Math.sin(animationTime * 1.7)
          * (1 - titleFloatMix);
        const spacing = 0.86;
        const scale = layout.scale * pulse;
        let totalHeight = 0;

        for (let i = 0; i < 3; i++) {
          totalHeight += titleSprites[i].height * spacing;
        }

        const glowWidth = Math.min(viewWidth * 1.08, 640) * scale;
        const glowHeight = Math.max(260, totalHeight + 80) * scale;

        context.globalAlpha = fade * (1 - titleFloatMix * 0.25);
        context.drawImage(
          titleGlowCanvas,
          layout.x - glowWidth / 2,
          layout.y - glowHeight / 2,
          glowWidth,
          glowHeight
        );

        let top = layout.y - totalHeight * scale / 2;

        for (let i = 0; i < 3; i++) {
          const sprite = titleSprites[i];
          const width = sprite.width * scale;
          const height = sprite.height * scale;
          const slotHeight = sprite.height * spacing * scale;

          context.globalAlpha = fade * (i === 2 ? 0.95 : 1);
          context.drawImage(
            sprite.canvas,
            layout.x - width / 2,
            top + (slotHeight - height) / 2,
            width,
            height
          );

          top += slotHeight;
        }

        context.globalAlpha = 1;
      }

      /* 每句被点中后放大成中心大字：按屏宽自动折成两行 */
      function getFocusSprite(item) {
        if (item.focusSprite) return item.focusSprite;

        const compact = viewWidth < 600;
        let fontSize = compact ? 42 : 50;
        const maxWidth = viewWidth * 0.82;
        const chars = Array.from(item.text);
        let lines = [item.text];

        cloudMeasureContext.font = "700 " + fontSize
          + 'px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

        if (cloudMeasureContext.measureText(item.text).width > maxWidth) {
          const middle = Math.ceil(chars.length / 2);
          lines = [
            chars.slice(0, middle).join(""),
            chars.slice(middle).join("")
          ];
        }

        let widest = 0;
        for (let i = 0; i < lines.length; i++) {
          widest = Math.max(
            widest,
            cloudMeasureContext.measureText(lines[i]).width
          );
        }

        if (widest > maxWidth) {
          fontSize = Math.max(18, Math.floor(fontSize * maxWidth / widest));
        }

        const font = "700 " + fontSize
          + 'px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
        cloudMeasureContext.font = font;

        let textWidth = 0;
        for (let i = 0; i < lines.length; i++) {
          textWidth = Math.max(
            textWidth,
            cloudMeasureContext.measureText(lines[i]).width
          );
        }

        const padding = Math.ceil(fontSize * 0.55);
        const lineHeight = fontSize * 1.28;
        const width = Math.ceil(textWidth + padding * 2);
        const height = Math.ceil(lineHeight * lines.length + padding * 1.5);
        const sprite = document.createElement("canvas");
        sprite.width = Math.ceil(width * TEXT_CACHE_SCALE);
        sprite.height = Math.ceil(height * TEXT_CACHE_SCALE);

        const spriteContext = sprite.getContext("2d");
        spriteContext.scale(TEXT_CACHE_SCALE, TEXT_CACHE_SCALE);
        spriteContext.font = font;
        spriteContext.textAlign = "center";
        spriteContext.textBaseline = "middle";
        spriteContext.lineJoin = "round";

        const firstY = padding * 0.75 + lineHeight * 0.5;

        spriteContext.shadowColor = "rgba(26, 4, 14, 0.95)";
        spriteContext.shadowBlur = Math.max(10, fontSize * 0.4);
        spriteContext.fillStyle = "rgba(30, 5, 16, 0.9)";

        for (let i = 0; i < lines.length; i++) {
          spriteContext.fillText(
            lines[i],
            width / 2,
            firstY + lineHeight * i
          );
        }

        spriteContext.shadowColor = "rgba(255, 110, 160, 0.9)";
        spriteContext.shadowBlur = Math.max(12, fontSize * 0.45);
        spriteContext.fillStyle = item.color;

        for (let i = 0; i < lines.length; i++) {
          spriteContext.fillText(
            lines[i],
            width / 2,
            firstY + lineHeight * i
          );
        }

        item.focusSprite = {
          canvas: sprite,
          width: width,
          height: height,
          fontSize: fontSize
        };

        return item.focusSprite;
      }

      /* 点击句子：空间转向它，旧中心缩小漂浮，它放大并固定 */
      function beginFocus(item) {
        if (!item || item === focusItem) return;

        if (focusItem) {
          focusItem = null;
          focusMix = 0;
        }

        const totalYaw = cloudAutoRotation + cloudManualRotation;
        const baseYaw = Math.atan2(-item.x, item.z);
        const turns = Math.round((totalYaw - baseYaw) / TAU);
        const targetTotal = baseYaw + turns * TAU;
        const radius = Math.sqrt(item.x * item.x + item.z * item.z) || 0.0001;

        focusTurnFromYaw = cloudManualRotation;
        focusTurnToYaw = targetTotal - cloudAutoRotation;
        focusTurnFromPitch = cloudPitch;
        focusTurnToPitch = clamp(
          Math.atan2(item.y, radius),
          -MAX_PITCH,
          MAX_PITCH
        );
        focusTurn = 0;
        focusTurning = true;
        focusTargetItem = item;
        titleFloatTarget = 1;
      }

      function updateFocus(delta) {
        const hoverTarget = hoverItem && !focusItem && !degraded ? 1 : 0;
        hoverMix += (hoverTarget - hoverMix) * Math.min(1, delta * 10);
        if (Math.abs(hoverTarget - hoverMix) < 0.002) hoverMix = hoverTarget;

        if (titleFloatMix !== titleFloatTarget) {
          titleFloatMix += (titleFloatTarget - titleFloatMix)
            * Math.min(1, delta * 4.5);

          if (Math.abs(titleFloatTarget - titleFloatMix) < 0.002) {
            titleFloatMix = titleFloatTarget;
          }
        }

        if (focusItem && focusMix < 1) {
          focusMix = Math.min(1, focusMix + delta / 0.55);
        }
      }

      function drawFocusedItem() {
        if (!focusItem) return;

        const item = focusItem;
        const sprite = getFocusSprite(item);
        const mix = smoothstep(0, 1, focusMix);
        const startScale = (item.fontSize * CLOUD_ZOOM_TARGET)
          / sprite.fontSize;
        const targetScale = Math.min(
          1.15,
          (viewWidth * 0.9) / sprite.width
        );
        const scale = startScale + (targetScale - startScale) * mix;
        const centerX = viewWidth / 2;
        const centerY = viewHeight * 0.47;
        const x = focusFromX + (centerX - focusFromX) * mix;
        const y = focusFromY + (centerY - focusFromY) * mix;
        const width = sprite.width * scale;
        const height = sprite.height * scale;

        context.globalAlpha = 0.92 * mix;
        context.drawImage(
          titleGlowCanvas,
          centerX - Math.min(viewWidth * 1.15, width * 1.9) / 2,
          centerY - Math.max(240, height * 1.8) / 2,
          Math.min(viewWidth * 1.15, width * 1.9),
          Math.max(240, height * 1.8)
        );

        context.globalAlpha = mix;
        context.drawImage(
          sprite.canvas,
          x - width / 2,
          y - height / 2,
          width,
          height
        );
        context.globalAlpha = 1;
      }

      function findCloudItemAt(x, y) {
        for (let i = CLOUD_ITEM_CAPACITY - 1; i >= 0; i--) {
          const item = cloudDrawOrder[i];
          if (!item.active || item === focusItem) continue;

          const hoverScale = item === hoverItem ? 1 + 0.1 * hoverMix : 1;
          const scale = item.projectedScale * cloudZoom * hoverScale;
          const halfWidth = item.width * scale / 2;
          const halfHeight = item.height * scale / 2;
          const cosTilt = Math.abs(Math.cos(item.tilt));
          const sinTilt = Math.abs(Math.sin(item.tilt));
          const boxX = halfWidth * cosTilt + halfHeight * sinTilt;
          const boxY = (halfWidth * sinTilt + halfHeight * cosTilt)
            * Math.cos(item.depthTiltX || 0);

          if (
            Math.abs(x - item.screenX) <= boxX + 5
            && Math.abs(y - item.screenY) <= boxY + 5
          ) {
            return item;
          }
        }
        return null;
      }

      function handleCloudTap(x, y) {
        if (phase !== "wordCloud" || focusTurning) return;

        const now = Date.now();
        if (now - lastTapAt < 450) return;
        lastTapAt = now;

        /* 漂浮中的中心大字：点它回中，并释放当前聚焦 */
        if (titleFloatMix > 0.4) {
          const layout = getTitleCardLayout();

          if (
            Math.abs(x - layout.x) <= layout.width / 2 + 16
            && Math.abs(y - layout.y) <= layout.height / 2 + 12
          ) {
            titleFloatTarget = 0;
            if (focusItem) {
              focusItem = null;
              focusMix = 0;
            }
            return;
          }
        }

        const tappedItem = findCloudItemAt(x, y);
        if (tappedItem) {
          hoverItem = null;
          beginFocus(tappedItem);
        }
      }

      function enterWordCloud() {
        phase = "wordCloud";
        phaseElapsed = 0;
        cloudAutoWeight = 1;
        cloudZoom = CLOUD_ZOOM_TARGET;
        darkLayer.style.opacity = "1";
        scene.classList.add("word-cloud-active");
        hintSwitched = false;
        dragHint.textContent = "可以试试拖动屏幕哦~";
        dragHint.classList.remove("hidden");
      }

      function handleTouchStart(event) {
        if (event.target.closest(".scene-controls")) return;
        if (phase !== "wordCloud" || event.touches.length !== 1) return;

        event.preventDefault();
        const touch = event.touches[0];
        cloudDragging = true;
        cloudAutoWeight = 0;
        cloudInertiaY = 0;
        cloudInertiaPitch = 0;
        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
        lastTouchTime = performance.now();
        tapStartX = touch.clientX;
        tapStartY = touch.clientY;
        tapStartTime = lastTouchTime;
        tapMoved = false;
      }

      function handleTouchMove(event) {
        if (!cloudDragging || event.touches.length !== 1) return;

        event.preventDefault();
        const touch = event.touches[0];
        const now = performance.now();
        const deltaTime = Math.max(0.008, (now - lastTouchTime) / 1000);
        const deltaX = touch.clientX - lastTouchX;
        const deltaY = touch.clientY - lastTouchY;
        const rotationDelta = deltaX * 0.006;
        const pitchDelta = deltaY * 0.004;

        if (
          Math.abs(touch.clientX - tapStartX) > 10
          || Math.abs(touch.clientY - tapStartY) > 10
        ) {
          tapMoved = true;
          if (!hintSwitched) {
            hintSwitched = true;
            dragHint.textContent = "每条祝福语都是可以点的哦";
          }
        }

        cloudManualRotation += rotationDelta;
        cloudPitch = clamp(
          cloudPitch + pitchDelta,
          -MAX_PITCH,
          MAX_PITCH
        );
        cloudInertiaY = clamp(rotationDelta / deltaTime, -4, 4);
        cloudInertiaPitch = clamp(pitchDelta / deltaTime, -2, 2);

        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
        lastTouchTime = now;
      }

      function handleTouchEnd(event) {
        if (event.target.closest(".scene-controls")) return;
        if (phase === "wordCloud") {
          event.preventDefault();
        }

        if (
          event.type === "touchend"
          && !tapMoved
          && performance.now() - tapStartTime < 500
        ) {
          const touch = event.changedTouches[0];
          if (touch) handleCloudTap(touch.clientX, touch.clientY);
        }

        cloudDragging = false;
      }

      scene.addEventListener("touchstart", handleTouchStart, { passive: false });
      scene.addEventListener("touchmove", handleTouchMove, { passive: false });
      scene.addEventListener("touchend", handleTouchEnd, { passive: false });
      scene.addEventListener("touchcancel", handleTouchEnd, { passive: false });

      /* 桌面悬停：目标句轻轻浮出，其余句子降低透明度；点按仍进入原有聚焦。 */
      scene.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse" || phase !== "wordCloud" || degraded) return;
        if (event.target.closest(".scene-controls") || focusItem || focusTurning) {
          hoverItem = null;
          scene.style.cursor = "default";
          return;
        }
        hoverItem = findCloudItemAt(event.clientX, event.clientY);
        scene.style.cursor = hoverItem ? "pointer" : "default";
      }, { passive: true });
      scene.addEventListener("pointerleave", () => {
        hoverItem = null;
        scene.style.cursor = "default";
      }, { passive: true });

      /* 桌面端用鼠标点句子 */
      scene.addEventListener("click", (event) => {
        if (phase !== "wordCloud") return;
        if (event.target.closest(".scene-controls")) return;
        handleCloudTap(event.clientX, event.clientY);
      });

      function updateMusicButton() {
        volumeIcon.hidden = bgm.muted;
        muteIcon.hidden = !bgm.muted;
        musicButton.setAttribute("aria-label", bgm.muted ? "恢复音乐" : "静音");
      }

      let bgmFadeId = 0;

      function fadeBgm(target, duration) {
        window.cancelAnimationFrame(bgmFadeId);
        const startedAt = performance.now();
        const from = bgm.volume;

        const step = (now) => {
          const progress = Math.min(1, (now - startedAt) / duration);
          bgm.volume = from + (target - from) * progress;
          if (progress < 1) {
            bgmFadeId = window.requestAnimationFrame(step);
          }
        };

        bgmFadeId = window.requestAnimationFrame(step);
      }

      function attemptBgmPlay() {
        if (bgm.muted) return;

        /* 音频从副歌前 10 秒开始，点击后第 10 秒正好进入高潮 */
        bgm.currentTime = 0;
        bgm.volume = 0.05;

        const playPromise = bgm.play();
        if (playPromise && playPromise.then) {
          playPromise.then(() => {
            fadeBgm(0.55, 2600);
          }).catch(() => {
            showToast("音乐文件缺失，先把 love-song.m4a 放进 music 文件夹吧");
          });
        }
      }

      function updatePauseButton() {
        pauseIcon.hidden = isPaused;
        playIcon.hidden = !isPaused;
        pauseButton.setAttribute("aria-label", isPaused ? "继续" : "暂停");
        pauseButton.title = isPaused ? "继续" : "暂停";
      }

      function ensureAnimationLoop() {
        if (
          hasStarted
          && !isPaused
          && pageActive
          && sceneVisible
          && !document.hidden
          && animationFrameId === 0
        ) {
          lastFrameTime = 0;
          animationFrameId = window.requestAnimationFrame(animate);
        }
      }

      function stopAnimationLoop() {
        if (animationFrameId !== 0) {
          window.cancelAnimationFrame(animationFrameId);
          animationFrameId = 0;
        }
        lastFrameTime = 0;
        fpsWindowStart = 0;
        fpsFrameCount = 0;
        lowFpsDuration = 0;
      }

      function openMessageModal() {
        messageModal.classList.add("open");
        messageModal.setAttribute("aria-hidden", "false");
        window.setTimeout(() => messageInput.focus(), 50);
      }

      function closeMessageModal() {
        messageModal.classList.remove("open");
        messageModal.setAttribute("aria-hidden", "true");
        messageInput.value = "";
      }

      function addMessageToCloud(text) {
        const index = BASE_CLOUD_COUNT + messageWriteCursor;
        const item = cloudItems[index];
        messageWriteCursor = (messageWriteCursor + 1) % MESSAGE_POOL_SIZE;

        item.active = true;
        item.text = text;
        item.layer = 0;
        item.x = (Math.random() * 2 - 1) * 0.5;
        item.y = (Math.random() * 2 - 1) * 0.9;
        item.z = -0.12 + Math.random() * 0.1;
        item.color = CLOUD_COLORS[Math.floor(Math.random() * 3)];
        item.floatAmplitude = 0.015 + Math.random() * 0.02;
        item.floatSpeed = 0.45 + Math.random() * 0.4;
        item.floatPhase = Math.random() * TAU;
        item.layerAlpha = 1;
        item.fontSize = viewWidth < 600 ? 15 : 17;
        item.tilt = ((Math.random() * 2 - 1) * 4) * Math.PI / 180;
        item.depthTiltX = ((Math.random() * 2 - 1) * 15) * Math.PI / 180;

        /* 新句子仅此处渲染一次，之后统一 drawImage；对象本身循环复用 */
        renderCloudItemSprite(item);
      }

      async function copyCurrentLink() {
        try {
          if (!navigator.clipboard || !window.isSecureContext) {
            throw new Error("Clipboard API unavailable");
          }
          await navigator.clipboard.writeText(window.location.href);
        } catch (error) {
          const input = document.createElement("textarea");
          input.value = window.location.href;
          input.style.position = "fixed";
          input.style.opacity = "0";
          document.body.appendChild(input);
          input.select();
          document.execCommand("copy");
          input.remove();
        }
        showToast("链接已复制");
      }

      document.getElementById("shareButton").addEventListener("click", async () => {
        if (navigator.share) {
          try {
            await navigator.share({
              title: document.title,
              text: "生日快乐！",
              url: window.location.href
            });
            return;
          } catch (error) {
            if (error && error.name === "AbortError") return;
          }
        }
        await copyCurrentLink();
      });

      musicButton.addEventListener("click", () => {
        bgm.muted = !bgm.muted;
        if (!bgm.muted && bgm.paused && hasStarted) {
          attemptBgmPlay();
        }
        updateMusicButton();
      });

      pauseButton.addEventListener("click", () => {
        if (!hasStarted) return;
        isPaused = !isPaused;
        updatePauseButton();

        if (isPaused) {
          stopAnimationLoop();
        } else {
          ensureAnimationLoop();
        }
      });

      document.getElementById("messageButton").addEventListener("click", openMessageModal);
      document.getElementById("messageCancel").addEventListener("click", closeMessageModal);

      messageModal.addEventListener("click", (event) => {
        if (event.target === messageModal) closeMessageModal();
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && messageModal.classList.contains("open")) {
          closeMessageModal();
        }
      });

      messageForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const text = messageInput.value.trim();
        if (!text) return;

        addMessageToCloud(text);
        closeMessageModal();
        showToast("留言已加入");
      });

      function replayAnimation() {
        stopAnimationLoop();
        closeMessageModal();

        hasStarted = false;
        isPaused = false;
        phase = "snow";
        phaseElapsed = 0;
        animationTime = 0;
        heartParticleCursor = 0;
        pencilArcProgress = 0;
        cloudAutoRotation = 0;
        cloudManualRotation = 0;
        cloudPitch = 0;
        cloudInertiaY = 0;
        cloudInertiaPitch = 0;
        cloudAutoWeight = 1;
        cloudDragging = false;
        hoverItem = null;
        hoverMix = 0;
        cloudZoom = 1;
        focusItem = null;
        focusTargetItem = null;
        focusTurning = false;
        focusTurn = 0;
        focusMix = 0;
        titleFloatMix = 0;
        titleFloatTarget = 0;
        dragHint.classList.remove("hidden");
        messageWriteCursor = 0;
        lowFpsDuration = 0;

        for (let i = 0; i < HEART_PARTICLE_COUNT; i++) {
          heartParticles[i].active = false;
        }
        for (let i = 0; i < AMBIENT_COUNT; i++) {
          resetAmbientParticle(ambientParticles[i], true);
        }
        for (let i = 0; i < MESSAGE_POOL_SIZE; i++) {
          cloudItems[BASE_CLOUD_COUNT + i].active = false;
        }

        pinkLayer1.style.opacity = "0";
        pinkLayer2.style.opacity = "0";
        pinkLayer3.style.opacity = "0";
        darkLayer.style.opacity = "0";
        cloudZoom = 1;

        document.body.classList.remove("scene-active");
        scene.classList.remove("word-cloud-active");
        scene.setAttribute("aria-hidden", "true");
        card.setAttribute("aria-hidden", "false");
        button.disabled = false;
        toast.classList.remove("visible");

        bgm.pause();
        bgm.currentTime = 0;
        updatePauseButton();
        resizeCanvas();
      }

      document.getElementById("replayButton").addEventListener("click", replayAnimation);

      function syncAnimationActivity() {
        if (document.hidden || !pageActive || !sceneVisible) {
          stopAnimationLoop();
          window.cancelAnimationFrame(bgmFadeId);
        } else {
          ensureAnimationLoop();
        }
      }

      document.addEventListener("visibilitychange", syncAnimationActivity);
      window.addEventListener("pagehide", () => {
        stopAnimationLoop();
        window.cancelAnimationFrame(bgmFadeId);
      });
      window.addEventListener("pageshow", syncAnimationActivity);

      if ("IntersectionObserver" in window) {
        const sceneObserver = new IntersectionObserver((entries) => {
          sceneVisible = entries[0].isIntersecting;
          syncAnimationActivity();
        }, { threshold: 0.01 });
        sceneObserver.observe(scene);
      }

      /* 主站切换页面时直接通知 iframe，隐藏后不再保留 60fps 循环。 */
      window.herBirthday = {
        setActive(active) {
          pageActive = Boolean(active);
          syncAnimationActivity();
        },
        getState() {
          return {
            active: pageActive && sceneVisible && !document.hidden,
            running: animationFrameId !== 0,
            degraded: degraded
          };
        }
      };

      function applyPerformanceDegrade() {
        if (degraded) return;
        degraded = true;

        const heartLimit = getHeartParticleLimit();
        for (let i = heartLimit; i < HEART_PARTICLE_COUNT; i++) {
          heartParticles[i].active = false;
        }
        heartParticleCursor = Math.min(heartParticleCursor, heartLimit);
        hoverItem = null;
        hoverMix = 0;
        for (let i = 0; i < CLOUD_ITEM_CAPACITY; i++) {
          if (cloudItems[i]) cloudItems[i].depthTiltX = 0;
        }
        context.shadowBlur = 0;
        showToast("已自动切换流畅模式");
      }

      function trackPerformance(timestamp) {
        if (degraded) return;

        if (fpsWindowStart === 0) {
          fpsWindowStart = timestamp;
          fpsFrameCount = 0;
        }

        fpsFrameCount++;
        const windowDuration = (timestamp - fpsWindowStart) / 1000;

        if (windowDuration >= 1) {
          const fps = fpsFrameCount / windowDuration;
          lowFpsDuration = fps < 40
            ? lowFpsDuration + windowDuration
            : 0;

          fpsWindowStart = timestamp;
          fpsFrameCount = 0;

          if (lowFpsDuration >= 3) {
            applyPerformanceDegrade();
          }
        }
      }

      function easeInOutSine(progress) {
        return -(Math.cos(Math.PI * progress) - 1) / 2;
      }

      function renderFrame(delta) {
        if (!context) return;

        context.clearRect(0, 0, viewWidth, viewHeight);
        phaseElapsed += delta;

        if (phase === "snow") {
          drawAmbientParticles(delta, 1);

          if (phaseElapsed >= SNOW_DURATION) {
            phase = "heart";
            phaseElapsed -= SNOW_DURATION;
          }
          return;
        }

        if (phase === "heart") {
          const linearProgress = Math.min(
            phaseElapsed / HEART_DRAW_DURATION,
            1
          );
          const easedProgress = easeInOutSine(linearProgress);

          updatePencilPosition(easedProgress);
          spawnHeartParticles(Math.floor(
            getHeartParticleLimit() * pencilArcProgress
          ));

          drawAmbientParticles(delta, 1);
          drawHeartParticles(context, 1, animationTime, true);
          drawPencil(context, pencilX, pencilY, pencilAngle, 1);

          if (phaseElapsed >= HEART_DRAW_DURATION) {
            updatePencilPosition(1);
            spawnHeartParticles(getHeartParticleLimit());
            recordHeartOrigins();
            updatePencilPosition(HEART_REST_PROGRESS);
            phase = "heartBreath";
            phaseElapsed -= HEART_DRAW_DURATION;
          }
          return;
        }

        if (phase === "heartBreath") {
          const breathScale = 1 + 0.03 * Math.sin(
            TAU * Math.min(phaseElapsed, HEART_BREATH_DURATION)
            / HEART_BREATH_DURATION
          );

          drawAmbientParticles(delta, 1);
          drawHeartParticles(context, breathScale, animationTime, true);
          drawPencil(context, pencilX, pencilY, pencilAngle, 1);

          if (phaseElapsed >= HEART_BREATH_DURATION) {
            recordHeartOrigins();
            phase = "recall";
            phaseElapsed -= HEART_BREATH_DURATION;
          }
          return;
        }

        if (phase === "recall") {
          drawAmbientParticles(delta, 1);
          updateRecallParticles();
          drawHeartParticles(context, 1, animationTime, true);
          drawPencil(context, pencilX, pencilY, pencilAngle, 1);

          if (phaseElapsed >= RECALL_DURATION) {
            updateRecallPencil(1);
            phase = "gather";
            phaseElapsed -= RECALL_DURATION;
          }
          return;
        }

        if (phase === "gather") {
          drawAmbientParticles(delta, 1);
          updateAndDrawGatherBall();

          if (phaseElapsed >= GATHER_DURATION) {
            phase = "explode";
            phaseElapsed -= GATHER_DURATION;
            prepareExplosion();
          }
          return;
        }

        if (phase === "explode") {
          drawAmbientParticles(delta, 1);
          updateAndDrawExplosion();
          return;
        }

        if (phase === "wordCloud") {
          updateFocus(delta);
          drawBackgroundSpots(Math.min(1, phaseElapsed / 0.8));
          drawCloud(delta, 1);
          drawCenterTitle();
          drawFocusedItem();
        }
      }

      function animate(timestamp) {
        animationFrameId = window.requestAnimationFrame(animate);

        if (lastFrameTime === 0) {
          lastFrameTime = timestamp;
          return;
        }

        const elapsed = timestamp - lastFrameTime;
        if (elapsed < FRAME_INTERVAL - 0.5) return;

        lastFrameTime = timestamp - (elapsed % FRAME_INTERVAL);
        const delta = Math.min(elapsed / 1000, 0.05);
        animationTime += delta;
        renderFrame(delta);
        trackPerformance(timestamp);
      }

      button.addEventListener("click", () => {
        if (hasStarted) return;

        hasStarted = true;
        button.disabled = true;
        resizeCanvas();
        initializePoolsAndCaches();
        attemptBgmPlay();

        document.body.classList.add("scene-active");
        scene.setAttribute("aria-hidden", "false");

        if (context) {
          renderFrame(0);
          ensureAnimationLoop();
        }

        window.setTimeout(() => {
          card.setAttribute("aria-hidden", "true");
        }, 800);
      });

      window.addEventListener("resize", resizeCanvas, { passive: true });
      updateMusicButton();
      updatePauseButton();
      resizeCanvas();
      /* 粒子与词云贴图等到用户真正点击后再创建，打开生日卡片不做重型初始化。 */
    })();
