/**
 * Chart Learning App - Logic
 * チャート画像を少しずつめくる練習ツール (めくり / 自動再生 / ズーム / ペイント)
 */

document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('chartCanvas');
    const ctx = canvas.getContext('2d');
    const fileInput = document.getElementById('chartUpload');
    const imageInput = document.getElementById('imageUpload');
    const nextBtn = document.getElementById('nextDayBtn');
    const prevBtn = document.getElementById('prevDayBtn');
    const autoPlayBtn = document.getElementById('autoPlayBtn');
    const autoRewindBtn = document.getElementById('autoRewindBtn');
    const messageEl = document.getElementById('overlay-message');

    // Make overlay message clickable
    if (messageEl && (fileInput || imageInput)) {
        messageEl.addEventListener('click', () => {
            (fileInput || imageInput).click();
        });
    }

    const currentStepEl = document.getElementById('currentStep');

    const stepDecBtn = document.getElementById('stepDec');
    const stepIncBtn = document.getElementById('stepInc');
    const stepSizeInput = document.getElementById('stepSizeInput');
    const speedDecBtn = document.getElementById('speedDecBtn');
    const speedIncBtn = document.getElementById('speedIncBtn');
    const speedValueInput = document.getElementById('speedValueInput');

    const zoomOutBtn = document.getElementById('zoomOut');
    const zoomInBtn = document.getElementById('zoomIn');
    const zoomLevelInput = document.getElementById('zoomLevelInput');
    const resetCurrentBtn = document.getElementById('resetCurrentBtn');
    const loopFolderBtn = document.getElementById('loopFolderBtn');
    const loopImageBtn = document.getElementById('loopImageBtn');
    const maskResetBtn = document.getElementById('maskResetBtn');
    const maskRevealBtn = document.getElementById('maskRevealBtn');

    // Inline text input elements
    const canvasTextInputWrapper = document.getElementById('canvasTextInputWrapper');
    const canvasTextInput = document.getElementById('canvasTextInput');
    const canvasTextConfirmBtn = document.getElementById('canvasTextConfirmBtn');
    const canvasTextCancelBtn = document.getElementById('canvasTextCancelBtn');

    // Image navigation elements
    const imageNavArea = document.getElementById('imageNavArea');
    const prevImageBtn = document.getElementById('prevImageBtn');
    const nextImageBtn = document.getElementById('nextImageBtn');
    const imageIndexLabel = document.getElementById('imageIndexLabel');

    // App State
    let appState = {
        image: null,
        visibleWidth: 0,
        totalWidth: 0,
        height: 0,
        stepSize: 23,
        currentStep: 0,
        gridOrigin: 46,     // めくり位置の基準 (ここから送り幅ごとに止まる)
        slideTarget: null,  // めくりアニメーションの到達位置
        isFinished: false,
        scale: 1.0,
        isAutoFit: true,

        // Paint State
        paintColor: null,
        strokes: [],
        autoPlayRestartTimer: null,
        loadToken: 0,
        paintTool: 'pencil',
        paintFill: false,
        paintWidth: 2,
        movingStroke: null,
        currentStroke: null,
        isPainting: false,

        // Animation
        animating: false,
        animationFrameId: null,
        autoPlaying: false, // 画像の切替待ちも含めて自動めくり中か
        isLoadingImage: false,
        autoPlayInterval: null,
        autoRewindInterval: null,
        autoPlaySpeed: 600,

        // Dragging State
        isDraggingMask: false,
        wasDraggingMask: false,

        // Multi-image (folder) state
        imageFiles: [],
        imageFileIndex: 0,
        imageFile: null,

        // Loop mode: null | 'folder' | 'image'
        loopMode: null,

        // rAF flag
        drawPending: false,
    };

    // ==========================================
    //  EVENT LISTENERS
    // ==========================================
    if (fileInput) {
        fileInput.addEventListener('change', handleFilesSelected);
    }
    // Disable context menu on canvas to avoid interference with clicks/touches
    if (canvas) {
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    if (imageInput) imageInput.addEventListener('change', handleFilesSelected);
    if (nextBtn) nextBtn.addEventListener('click', handleNextDay);
    if (prevBtn) prevBtn.addEventListener('click', handlePrevDay);
    if (autoPlayBtn) autoPlayBtn.addEventListener('click', toggleAutoPlay);
    if (autoRewindBtn) autoRewindBtn.addEventListener('click', toggleAutoRewind);
    if (resetCurrentBtn) resetCurrentBtn.addEventListener('click', resetCurrentImage);
    if (maskResetBtn) maskResetBtn.addEventListener('click', handleMaskReset);
    if (maskRevealBtn) maskRevealBtn.addEventListener('click', handleMaskReveal);

    // === INLINE TEXT INPUT MANAGEMENT ===
    let currentTextInputCoords = null;

    function isTextInputOpen() {
        return canvasTextInputWrapper && !canvasTextInputWrapper.classList.contains('hidden');
    }

    function openTextInput(coords, e) {
        if (!canvasTextInputWrapper || !canvasTextInput) return;
        // 自動めくりが入力欄を閉じてしまうため、入力中は止める
        stopAutoPlay();
        stopAutoRewind();
        currentTextInputCoords = coords;

        const container = canvas.parentElement;
        const containerRect = container.getBoundingClientRect();

        let clientX = e.clientX;
        let clientY = e.clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else if (e.changedTouches && e.changedTouches.length > 0) {
            clientX = e.changedTouches[0].clientX;
            clientY = e.changedTouches[0].clientY;
        }

        const relX = (clientX !== undefined ? clientX : containerRect.left + 50) - containerRect.left + container.scrollLeft;
        const relY = (clientY !== undefined ? clientY : containerRect.top + 50) - containerRect.top + container.scrollTop;

        canvasTextInputWrapper.classList.remove('hidden');
        canvasTextInput.value = '';

        const boxWidth = 230;
        const boxHeight = 36;
        let posX = relX - 10;
        let posY = relY - boxHeight - 8;

        if (posY < container.scrollTop + 5) {
            posY = relY + 12;
        }
        if (posX + boxWidth > container.scrollLeft + container.clientWidth - 10) {
            posX = container.scrollLeft + container.clientWidth - boxWidth - 10;
        }
        if (posX < container.scrollLeft + 5) {
            posX = container.scrollLeft + 5;
        }

        canvasTextInputWrapper.style.left = `${posX}px`;
        canvasTextInputWrapper.style.top = `${posY}px`;

        setTimeout(() => {
            if (canvasTextInput) canvasTextInput.focus();
        }, 50);
    }

    function confirmTextInput() {
        if (!isTextInputOpen()) return;
        const txt = canvasTextInput ? canvasTextInput.value.trim() : '';
        if (txt && currentTextInputCoords) {
            const fontSizeMap = { 2: 18, 4: 24, 7: 32 };
            appState.strokes.push({
                type: 'text',
                color: appState.paintColor || '#ef4444',
                fontSize: toImagePx(fontSizeMap[appState.paintWidth] || 20),
                text: txt,
                points: [{ x: currentTextInputCoords.x, y: currentTextInputCoords.y }]
            });
            drawCanvas();
        }
        closeTextInput();
        setPaintTool('pencil');
    }

    function cancelTextInput() {
        if (!isTextInputOpen()) return;
        closeTextInput();
        setPaintTool('pencil');
    }

    function closeTextInput() {
        if (!canvasTextInputWrapper) return;
        canvasTextInputWrapper.classList.add('hidden');
        if (canvasTextInput) canvasTextInput.value = '';
        currentTextInputCoords = null;
    }

    function setPaintTool(tool) {
        appState.paintTool = tool;
        toolBtns.forEach(b => {
            if (b.dataset.tool !== 'fill') {
                const isActive = b.dataset.tool === tool;
                b.classList.toggle('active', isActive);
                b.setAttribute('aria-pressed', String(isActive));
            }
        });
        updateCursorStyle();
    }

    if (canvasTextInputWrapper) {
        canvasTextInputWrapper.addEventListener('click', (e) => e.stopPropagation());
        canvasTextInputWrapper.addEventListener('mousedown', (e) => e.stopPropagation());
        canvasTextInputWrapper.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }
    if (canvasTextConfirmBtn) {
        canvasTextConfirmBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            confirmTextInput();
        });
    }
    if (canvasTextCancelBtn) {
        canvasTextCancelBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            cancelTextInput();
        });
    }
    if (canvasTextInput) {
        canvasTextInput.addEventListener('keydown', (e) => {
            if (e.isComposing || e.keyCode === 229) return; // 日本語変換の確定 Enter は無視
            if (e.key === 'Enter') {
                e.preventDefault();
                confirmTextInput();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelTextInput();
            }
        });
    }

    // === PAINT EVENT LISTENERS ===
    const colorBtns = document.querySelectorAll('.color-btn');
    colorBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.currentTarget;
            const wasActive = target.classList.contains('active');
            colorBtns.forEach(b => b.classList.remove('active'));
            if (wasActive) {
                appState.paintColor = null; // 再クリックでペイントオフ
                closeTextInput();
                if (appState.paintTool === 'text') {
                    setPaintTool('pencil');
                }
            } else {
                target.classList.add('active');
                appState.paintColor = target.dataset.color || null;
            }
            updateCursorStyle();
        });
    });
    // ツールボタン (鉛筆/線/四角/丸/塗りつぶし/文字/移動)
    const toolBtns = document.querySelectorAll('.tool-btn');
    toolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tool = btn.dataset.tool;
            if (tool === 'fill') {
                appState.paintFill = !appState.paintFill;
                btn.classList.toggle('active', appState.paintFill);
                btn.setAttribute('aria-pressed', String(appState.paintFill));
                return;
            }

            // すでに文字ツールが選択されている状態で文字ボタンを再クリックした場合は解除して鉛筆に戻す
            if (appState.paintTool === 'text' && tool === 'text') {
                closeTextInput();
                setPaintTool('pencil');
                return;
            }

            if (isTextInputOpen()) {
                closeTextInput();
            }

            // 文字ツール選択時に色が未選択なら、自動で最初の色（赤）を有効化
            if (tool === 'text' && !appState.paintColor) {
                const redBtn = document.querySelector('.color-btn[data-color="#ef4444"]');
                if (redBtn) {
                    colorBtns.forEach(b => b.classList.remove('active'));
                    redBtn.classList.add('active');
                    appState.paintColor = '#ef4444';
                }
            }

            setPaintTool(tool);
        });
    });
    const strokeWidthBtn = document.getElementById('strokeWidthBtn');
    if (strokeWidthBtn) {
        const widthSteps = [
            { width: 2, label: '細', title: '線の太さ: 細' },
            { width: 4, label: '中', title: '線の太さ: 中' },
            { width: 7, label: '太', title: '線の太さ: 太' }
        ];
        let widthIdx = 0;
        strokeWidthBtn.addEventListener('click', () => {
            widthIdx = (widthIdx + 1) % widthSteps.length;
            const cur = widthSteps[widthIdx];
            appState.paintWidth = cur.width;
            strokeWidthBtn.textContent = cur.label;
            strokeWidthBtn.title = cur.title;
        });
    }
    const undoPaintBtn = document.getElementById('undoPaintBtn');
    if (undoPaintBtn) {
        undoPaintBtn.addEventListener('click', () => {
            if (appState.strokes.length) {
                appState.strokes.pop();
                drawCanvas();
            }
        });
    }
    const clearPaintBtn = document.getElementById('clearPaintBtn');
    if (clearPaintBtn) {
        clearPaintBtn.addEventListener('click', () => {
            appState.strokes = [];
            drawCanvas();
        });
    }

    // Step Control
    if (stepDecBtn) stepDecBtn.addEventListener('click', () => adjustStep(-1));
    if (stepIncBtn) stepIncBtn.addEventListener('click', () => adjustStep(1));
    if (stepSizeInput) stepSizeInput.addEventListener('change', (e) => {
        setStepSize(parseInt(e.target.value) || 1);
    });

    function adjustSpeed(delta) {
        let val = appState.autoPlaySpeed / 1000 + delta;
        val = Math.max(0.1, Math.min(2.0, Math.round(val * 10) / 10));

        if (speedValueInput) speedValueInput.value = val.toFixed(1);
        appState.autoPlaySpeed = Math.round(val * 1000);

        // 再生中なら新しいスピードでタイマーを再起動
        if (appState.autoPlayInterval) {
            startAutoPlay(true);
        } else if (appState.autoRewindInterval) {
            stopAutoRewind();
            startAutoRewind(true);
        }
    }

    if (speedDecBtn) speedDecBtn.addEventListener('click', () => adjustSpeed(0.1));
    if (speedIncBtn) speedIncBtn.addEventListener('click', () => adjustSpeed(-0.1));
    if (speedValueInput) {
        speedValueInput.addEventListener('change', (e) => {
            let val = parseFloat(e.target.value);
            if (isNaN(val)) val = 0.6;
            val = Math.max(0.1, Math.min(2.0, Math.round(val * 10) / 10));
            e.target.value = val.toFixed(1);
            appState.autoPlaySpeed = Math.round(val * 1000);

            // 再生中なら新しいスピードでタイマーを再起動
            if (appState.autoPlayInterval) {
                startAutoPlay(true);
            } else if (appState.autoRewindInterval) {
                stopAutoRewind();
                startAutoRewind(true);
            }
        });
    }

    // Zoom Control
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => handleZoom(-0.1));
    if (zoomInBtn) zoomInBtn.addEventListener('click', () => handleZoom(0.1));
    if (zoomLevelInput) {
        zoomLevelInput.addEventListener('change', (e) => {
            let val = parseInt(e.target.value);
            if (isNaN(val)) val = Math.round((appState.scale || 1.0) * 100);
            const minVal = Math.max(5, Math.floor(computeFitScale() * 100));
            val = Math.max(minVal, Math.min(500, val));
            e.target.value = val;
            appState.scale = val / 100;
            appState.isAutoFit = Math.abs(appState.scale - computeFitScale()) < 0.005;
            if (appState.image) drawCanvas();
        });
    }

    // 長押し連続調整 (スマホ・タブレット・PCでの + / - ボタン操作をスムーズにする)
    function bindHoldRepeat(btn, actionFn) {
        if (!btn) return;
        let delayTimer = null;
        let repeatTimer = null;
        let didRepeat = false;

        const clearTimers = () => {
            if (delayTimer) { clearTimeout(delayTimer); delayTimer = null; }
            if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
        };

        const startHold = (e) => {
            if (btn.disabled) return;
            if (e.type === 'mousedown' && e.button !== 0) return;
            clearTimers();
            didRepeat = false;
            delayTimer = setTimeout(() => {
                didRepeat = true;
                actionFn();
                repeatTimer = setInterval(() => {
                    if (btn.disabled) { clearTimers(); return; }
                    actionFn();
                }, 80);
            }, 380);
        };

        btn.addEventListener('touchstart', startHold, { passive: true });
        btn.addEventListener('touchend', clearTimers);
        btn.addEventListener('touchcancel', clearTimers);
        btn.addEventListener('mousedown', startHold);
        btn.addEventListener('mouseup', clearTimers);
        btn.addEventListener('mouseleave', clearTimers);
        btn.addEventListener('click', (e) => {
            if (didRepeat) {
                e.preventDefault();
                e.stopImmediatePropagation();
                didRepeat = false;
            }
        }, true);
    }

    bindHoldRepeat(stepDecBtn, () => adjustStep(-1));
    bindHoldRepeat(stepIncBtn, () => adjustStep(1));
    bindHoldRepeat(zoomOutBtn, () => handleZoom(-0.1));
    bindHoldRepeat(zoomInBtn, () => handleZoom(0.1));
    bindHoldRepeat(speedDecBtn, () => adjustSpeed(0.1));
    bindHoldRepeat(speedIncBtn, () => adjustSpeed(-0.1));

    // Image navigation buttons
    if (prevImageBtn) prevImageBtn.addEventListener('click', () => navigateImage(-1));
    if (nextImageBtn) nextImageBtn.addEventListener('click', () => navigateImage(1));

    // Loop buttons
    if (loopFolderBtn) loopFolderBtn.addEventListener('click', () => toggleLoopMode('folder'));
    if (loopImageBtn) loopImageBtn.addEventListener('click', () => toggleLoopMode('image'));

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        const tag = e.target.tagName;
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
        // ボタンにフォーカスがある時の Space / Enter はボタン自身の動作に任せる (二重発火防止)
        if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            if (appState.strokes.length) { e.preventDefault(); appState.strokes.pop(); drawCanvas(); }
            return;
        }

        if (e.key === 'ArrowRight' || e.key === ' ') {
            if (appState.image && nextBtn && !nextBtn.disabled) {
                e.preventDefault();
                // 押しっぱなしの時はアニメーションを待ち、右端では次の画像へ飛ばさない
                if (e.repeat && (appState.animating || appState.isFinished)) return;
                handleNextDay();
            }
        }
        if (e.key === 'ArrowLeft') {
            if (appState.image && prevBtn && !prevBtn.disabled) {
                e.preventDefault();
                handlePrevDay();
            }
        }
        if (e.key === 'Escape') {
            if (isTextInputOpen()) cancelTextInput();
            else if (appState.paintTool === 'text') setPaintTool('pencil');
            stopAutoPlay();
            stopAutoRewind();
        }
    });

    function handleViewportResize() {
        if (!appState.image) return;
        if (isTextInputOpen()) return;
        if (appState.isAutoFit) {
            appState.scale = computeFitScale(appState.image);
            if (zoomLevelInput) zoomLevelInput.value = Math.round(appState.scale * 100);
        }
        requestDrawCanvas();
    }

    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', () => {
        setTimeout(handleViewportResize, 100);
    });
    if (typeof ResizeObserver !== 'undefined' && canvas && canvas.parentElement) {
        let lastObsW = 0;
        let lastObsH = 0;
        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const w = Math.round(entry.contentRect.width);
                const h = Math.round(entry.contentRect.height);
                if (w !== lastObsW || h !== lastObsH) {
                    lastObsW = w;
                    lastObsH = h;
                    handleViewportResize();
                }
            }
        });
        ro.observe(canvas.parentElement);
    }

    // ==========================================
    //  GESTURE STATE & TOUCH / MOUSE CONTROLS
    // ==========================================
    const gestureState = {
        isPinching: false,
        startDist: 0,
        startScale: 1.0,
        startCenter: { x: 0, y: 0 },
        initialScroll: { left: 0, top: 0 },
        pivotImg: { x: 0, y: 0 },

        // 1本指スワイプ移動（パン）
        isOneFingerPan: false,
        touch1Start: { x: 0, y: 0, time: 0 },
        touch1Last: { x: 0, y: 0 }
    };

    const mousePanState = {
        isPanning: false,
        startX: 0,
        startY: 0,
        startScrollLeft: 0,
        startScrollTop: 0
    };

    function handleTouchStart(e) {
        if (!appState.image) return;

        // 2本指操作: ピンチズーム & 2本指パン移動
        if (e.touches.length >= 2) {
            if (e.cancelable) e.preventDefault();

            // 1本指操作を安全にキャンセル
            if (appState.isDraggingMask) {
                endMaskDrag();
            }
            if (appState.isPainting) {
                appState.isPainting = false;
                appState.currentStroke = null;
            }
            if (appState.movingStroke) {
                appState.movingStroke = null;
            }
            gestureState.isOneFingerPan = false;

            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
            const center = {
                x: (t1.clientX + t2.clientX) / 2,
                y: (t1.clientY + t2.clientY) / 2
            };

            const container = canvas.parentElement;
            const canvasRect = canvas.getBoundingClientRect();
            const currentScale = appState.scale || 1.0;

            gestureState.isPinching = true;
            gestureState.startDist = Math.max(10, dist);
            gestureState.startScale = currentScale;
            gestureState.startCenter = { ...center };
            gestureState.initialScroll = {
                left: container ? container.scrollLeft : 0,
                top: container ? container.scrollTop : 0
            };
            gestureState.pivotImg = {
                x: (center.x - canvasRect.left) * (appState.image.width / canvasRect.width),
                y: (center.y - canvasRect.top) * (appState.image.height / canvasRect.height)
            };
            return;
        }

        // 1本指操作
        if (e.touches.length === 1) {
            if (gestureState.isPinching) return;

            const t = e.touches[0];
            gestureState.touch1Start = { x: t.clientX, y: t.clientY, time: Date.now() };
            gestureState.touch1Last = { x: t.clientX, y: t.clientY };
            gestureState.isOneFingerPan = false;

            const coords = screenToImageCoords(e);
            const scale = appState.scale || 1.0;
            const threshold = 30 / scale;

            // ペイントツール有効時（または移動ツール使用時）は描画・図形移動を最優先（緑ライン付近でもマスクに吸われない）
            if (appState.paintColor || (appState.paintTool === 'move' && appState.strokes.length > 0)) {
                handleCanvasMouseDown(e);
                return;
            }

            if (isTextInputOpen()) {
                closeTextInput();
            }

            // マスク境界付近: マスクドラッグ優先（未完了時のみ）
            if (!appState.isFinished && Math.abs(coords.x - appState.visibleWidth) < threshold) {
                handleCanvasMouseDown(e);
                return;
            }

            // 通常時: 1本指スワイプ移動（パン）
            gestureState.isOneFingerPan = true;
        }
    }

    function handleTouchMove(e) {
        if (!appState.image) return;

        // 2本指ピンチズーム & 2本指パン移動
        if (e.touches.length >= 2 && gestureState.isPinching) {
            if (e.cancelable) e.preventDefault();

            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
            const center = {
                x: (t1.clientX + t2.clientX) / 2,
                y: (t1.clientY + t2.clientY) / 2
            };

            const container = canvas.parentElement;

            // 拡大縮小計算 (画面フィット倍率〜5.0)
            const fitScale = computeFitScale(appState.image);
            const minScale = Math.min(0.2, fitScale);
            const scaleRatio = dist / gestureState.startDist;
            let newScale = gestureState.startScale * scaleRatio;
            // ピンチアウト時は画像全体が収まる fitScale でピタッと止まるようにする
            if (gestureState.startScale >= fitScale - 0.005) {
                newScale = Math.max(fitScale, Math.min(5.0, newScale));
            } else {
                newScale = Math.max(minScale, Math.min(5.0, newScale));
            }
            appState.scale = newScale;
            appState.isAutoFit = Math.abs(newScale - fitScale) < 0.005;
            if (zoomLevelInput) zoomLevelInput.value = Math.round(appState.scale * 100);

            drawCanvas();

            // ピボット位置を維持しつつ、2本指の移動をスクロールに反映
            if (container) {
                const newRect = canvas.getBoundingClientRect();
                const currentPivotScreenX = newRect.left + gestureState.pivotImg.x * (newRect.width / appState.image.width);
                const currentPivotScreenY = newRect.top + gestureState.pivotImg.y * (newRect.height / appState.image.height);
                container.scrollLeft += currentPivotScreenX - center.x;
                container.scrollTop += currentPivotScreenY - center.y;
            }
            return;
        }

        // 1本指操作
        if (e.touches.length === 1) {
            if (gestureState.isPinching) return;

            const t = e.touches[0];
            const dx = t.clientX - gestureState.touch1Last.x;
            const dy = t.clientY - gestureState.touch1Last.y;
            gestureState.touch1Last = { x: t.clientX, y: t.clientY };

            // マスクドラッグ中の場合
            if (appState.isDraggingMask) {
                handleCanvasMouseMove(e);
                return;
            }

            // ペイント中または図形移動中の場合
            if (appState.isPainting || appState.movingStroke) {
                handleCanvasMouseMove(e);
                return;
            }

            // 1本指スワイプ移動（パン）
            if (gestureState.isOneFingerPan) {
                if (e.cancelable) e.preventDefault();
                const container = canvas.parentElement;
                if (container) {
                    container.scrollLeft -= dx;
                    container.scrollTop -= dy;
                }
            }
        }
    }

    function handleTouchEnd(e) {
        if (gestureState.isPinching) {
            if (e.type === 'touchcancel' || !e.touches || e.touches.length === 0) {
                gestureState.isPinching = false;
            }
            return;
        }

        if (appState.isDraggingMask) {
            handleCanvasMouseUp(e);
            return;
        }

        if (appState.isPainting || appState.movingStroke) {
            handleCanvasMouseUp(e);
            return;
        }

        if (gestureState.isOneFingerPan) {
            gestureState.isOneFingerPan = false;
            if (e.type === 'touchcancel') return;

            const touch = (e.changedTouches && e.changedTouches[0]) || null;
            if (!touch) return;

            const dx = touch.clientX - gestureState.touch1Start.x;
            const dy = touch.clientY - gestureState.touch1Start.y;
            const dt = Date.now() - gestureState.touch1Start.time;

            // ズームインして画像をパン移動している最中はフリックめくり誤爆を防ぐ
            const container = canvas.parentElement;
            const isZoomedPan = !appState.isAutoFit && container && (container.scrollWidth > container.clientWidth + 4);

            // 素早いフリック操作のみ「めくり」を発動（ゆっくりドラッグした場合は画像移動のみ）
            const isHorizontalFlick = !isZoomedPan && dt < 350 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && (Math.abs(dx) / dt > 0.35);

            if (isHorizontalFlick) {
                if (dx < 0) {
                    // 左フリック: 次の日
                    if (nextBtn && !nextBtn.disabled) {
                        handleNextDay();
                    }
                } else {
                    // 右フリック: 前の日
                    if (prevBtn && !prevBtn.disabled) {
                        handlePrevDay();
                    }
                }
            }
        }
    }

    // Canvas event handlers
    canvas.addEventListener('mousemove', handleCanvasMouseMove);
    canvas.addEventListener('mousedown', handleCanvasMouseDown);
    window.addEventListener('mouseup', handleCanvasMouseUp);
    canvas.addEventListener('mouseleave', handleCanvasMouseLeave);

    // Touch support for mobile (ピンチズーム & スワイプ移動)
    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd);
    canvas.addEventListener('touchcancel', handleTouchEnd);

    // PCトラックパッドピンチ (Ctrl+Wheel) または Ctrl+マウスホイールでのズーム
    if (canvas && canvas.parentElement) {
        canvas.parentElement.addEventListener('wheel', (e) => {
            if (!appState.image) return;
            if (e.ctrlKey) {
                e.preventDefault();
                const zoomDelta = -e.deltaY * 0.005;
                handleZoom(zoomDelta, { x: e.clientX, y: e.clientY });
            }
        }, { passive: false });
    }

    // ==========================================
    //  COORDINATE HELPERS
    // ==========================================
    function screenToImageCoords(e) {
        let clientX = e.clientX;
        let clientY = e.clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else if (e.changedTouches && e.changedTouches.length > 0) {
            clientX = e.changedTouches[0].clientX;
            clientY = e.changedTouches[0].clientY;
        }

        const rect = canvas.getBoundingClientRect();
        if (appState.image && rect.width > 0 && rect.height > 0) {
            const imgX = (clientX - rect.left) * (appState.image.width / rect.width);
            const imgY = (clientY - rect.top) * (appState.image.height / rect.height);
            return { x: imgX, y: imgY };
        }
        const scaleX = canvas.width / (rect.width || 1);
        const scaleY = canvas.height / (rect.height || 1);
        const imgX = (clientX - rect.left) * scaleX / (appState.scale || 1.0);
        const imgY = (clientY - rect.top) * scaleY / (appState.scale || 1.0);
        return { x: imgX, y: imgY };
    }

    // ==========================================
    //  MOUSE TRACKING
    // ==========================================
    function requestDrawCanvas() {
        if (appState.drawPending) return;
        appState.drawPending = true;
        requestAnimationFrame(() => {
            appState.drawPending = false;
            drawCanvas();
        });
    }

    // 今のマスク位置から、カウント・完了状態・ボタンを更新する
    function syncMaskState() {
        const rawSteps = (appState.visibleWidth - getMinVisible()) / appState.stepSize;
        appState.currentStep = Math.max(0, Math.floor(rawSteps + 1e-6));
        updateStepLabel();
        appState.isFinished = appState.visibleWidth >= appState.totalWidth;
        updateNavButtons();
    }

    function endMaskDrag() {
        appState.isDraggingMask = false;
        if (!appState.wasDraggingMask) return; // 触れただけなら何も変えない
        // 離した位置を新しい基準にする (足に合わせて微調整した位置を保つ)
        if (appState.visibleWidth < appState.totalWidth) appState.gridOrigin = appState.visibleWidth;
        syncMaskState();
    }

    // ==========================================
    //  STEP POSITION - めくり位置の計算
    // ==========================================
    function getMinVisible() {
        return appState.stepSize * 2;
    }

    // 位置は毎回「基準 + 送り幅 x 整数」で求め、端やアニメ途中から動かしてもズレないようにする
    function nextStopFrom(x) {
        const n = Math.floor((x - appState.gridOrigin) / appState.stepSize + 1e-6) + 1;
        return Math.min(appState.totalWidth, appState.gridOrigin + n * appState.stepSize);
    }

    function prevStopFrom(x) {
        const n = Math.ceil((x - appState.gridOrigin) / appState.stepSize - 1e-6) - 1;
        return Math.max(getMinVisible(), appState.gridOrigin + n * appState.stepSize);
    }

    function updateStepLabel() {
        if (currentStepEl) currentStepEl.textContent = appState.currentStep;
    }

    function canGoToNextImage() {
        return appState.loopMode !== null || appState.imageFileIndex + 1 < appState.imageFiles.length;
    }

    function updateNavButtons() {
        if (!appState.image) return;
        const atEnd = appState.isFinished && !canGoToNextImage();
        if (prevBtn) prevBtn.disabled = appState.visibleWidth <= getMinVisible();
        if (nextBtn) nextBtn.disabled = atEnd;
        if (autoPlayBtn) autoPlayBtn.disabled = atEnd;
    }

    // 画面上で size px に見える太さを画像座標に直す (縮小表示でも細くなりすぎないように)
    function toImagePx(size) {
        return size / Math.min(1, computeFitScale());
    }

    function handleCanvasMouseMove(e) {
        if (!appState.image) return;
        const coords = screenToImageCoords(e);

        // PC マウスドラッグ移動の処理
        if (mousePanState.isPanning) {
            const dx = e.clientX - mousePanState.startX;
            const dy = e.clientY - mousePanState.startY;
            const container = canvas.parentElement;
            if (container) {
                container.scrollLeft = mousePanState.startScrollLeft - dx;
                container.scrollTop = mousePanState.startScrollTop - dy;
            }
            return;
        }

        // --- Dragging Logic ---
        if (appState.isDraggingMask) {
            if (e.cancelable) e.preventDefault();
            let newWidth = coords.x;
            if (newWidth < 0) newWidth = 0;
            if (newWidth > appState.totalWidth) newWidth = appState.totalWidth;

            appState.visibleWidth = newWidth;
            appState.wasDraggingMask = true; // Mark as dragged
            syncMaskState();
            requestDrawCanvas();
            return; // Skip other hover checks during drag
        }

        // --- Cursor Hover Logic ---
        const scale = appState.scale || 1.0;
        const threshold = 15 / scale;

        // 移動ツール: 選択した図形をドラッグ移動
        if (appState.movingStroke) {
            if (e.cancelable) e.preventDefault();
            const m = appState.movingStroke;
            const dx = coords.x - m.last.x, dy = coords.y - m.last.y;
            m.stroke.points.forEach(p => { p.x += dx; p.y += dy; });
            m.last = { x: coords.x, y: coords.y };
            requestDrawCanvas();
            return;
        }

        // If paint mode is active, handle drawing
        if (appState.isPainting && appState.currentStroke) {
            if (e.cancelable) e.preventDefault();
            const cs = appState.currentStroke;
            if (cs.type === 'pen') {
                const lastPt = cs.points[cs.points.length - 1];
                const minDist = 0.5 / (appState.scale || 1.0);
                if (!lastPt || Math.hypot(coords.x - lastPt.x, coords.y - lastPt.y) >= minDist) {
                    cs.points.push({ x: coords.x, y: coords.y });
                }
            } else {
                cs.points[1] = { x: coords.x, y: coords.y };
            }
            requestDrawCanvas();
            return; // skip other hover logic while drawing
        }

        // If mouse is near the edge of the mask (ペイント中は描画優先のため切り替えない)
        if (!appState.paintColor && Math.abs(coords.x - appState.visibleWidth) < threshold) {
            canvas.style.cursor = 'ew-resize';
        } else {
            // Revert to default or crosshair
            updateCursorStyle();
        }
    }

    function handleCanvasMouseDown(e) {
        if (!appState.image) return;
        appState.wasDraggingMask = false; // Reset drag status
        const coords = screenToImageCoords(e);
        const scale = appState.scale || 1.0;
        // 閾値を少し大きくしてタッチしやすくする
        const threshold = (e.touches ? 30 : 15) / scale;

        // PC 右クリック・中ボタンドラッグでパン移動（ペイント中でも色解除せずに移動可能）
        if (!e.touches && (e.button === 1 || e.button === 2)) {
            const container = canvas.parentElement;
            if (container) {
                if (e.cancelable) e.preventDefault();
                mousePanState.isPanning = true;
                mousePanState.startX = e.clientX;
                mousePanState.startY = e.clientY;
                mousePanState.startScrollLeft = container.scrollLeft;
                mousePanState.startScrollTop = container.scrollTop;
                canvas.style.cursor = 'grabbing';
            }
            return;
        }

        // Start dragging if close to the edge (ペイント・移動中はマスクより優先)
        if (!appState.isFinished && !appState.paintColor && !(appState.paintTool === 'move' && appState.strokes.length > 0) && Math.abs(coords.x - appState.visibleWidth) < threshold) {
            if (isTextInputOpen()) closeTextInput();
            stopAutoPlay();
            stopAutoRewind();
            settleSlide();
            appState.isDraggingMask = true;
            canvas.style.cursor = 'ew-resize';
            if (e.cancelable) e.preventDefault(); // Prevent text selection
            return;
        }

        // 移動ツールは色が未選択でも既存図形を移動可能
        if (appState.paintTool === 'move' && appState.strokes.length > 0) {
            if (e.cancelable) e.preventDefault();
            if (isTextInputOpen()) closeTextInput();
            const hitTol = (e.touches ? 24 : 12) / scale;
            const hit = findStrokeAt(coords.x, coords.y, hitTol);
            if (hit) {
                appState.movingStroke = { stroke: hit, last: { x: coords.x, y: coords.y } };
                return;
            }
        }

        // PC マウスドラッグによるパン移動（ペイントなし・マスク端なし時）
        if (!e.touches && !appState.paintColor) {
            const container = canvas.parentElement;
            if (container) {
                mousePanState.isPanning = true;
                mousePanState.startX = e.clientX;
                mousePanState.startY = e.clientY;
                mousePanState.startScrollLeft = container.scrollLeft;
                mousePanState.startScrollTop = container.scrollTop;
                canvas.style.cursor = 'grabbing';
            }
        }

        // Handle painting
        if (appState.paintColor) {
            const tool = appState.paintTool;
            if (e.cancelable) e.preventDefault();
            if (tool === 'text') {
                if (isTextInputOpen()) {
                    cancelTextInput();
                    return;
                }
                openTextInput(coords, e);
                return;
            }
            if (isTextInputOpen()) {
                closeTextInput();
            }
            if (tool === 'move') {
                return;
            }
            appState.isPainting = true;
            appState.currentStroke = {
                type: tool === 'pencil' ? 'pen' : tool,
                fill: appState.paintFill,
                color: appState.paintColor,
                lineWidth: toImagePx(appState.paintWidth || 2),
                points: [{ x: coords.x, y: coords.y }]
            };
        } else if (isTextInputOpen()) {
            closeTextInput();
        }
    }

    function handleCanvasMouseUp(e) {
        if (mousePanState.isPanning) {
            mousePanState.isPanning = false;
            updateCursorStyle();
        }
        if (appState.movingStroke) {
            appState.movingStroke = null;
            drawCanvas();
        }
        if (appState.isDraggingMask) {
            endMaskDrag();
            updateCursorStyle(); // Revert cursor
            drawCanvas();
        }
        if (appState.isPainting) {
            appState.isPainting = false;
            if (appState.currentStroke) {
                const cs = appState.currentStroke;
                if (cs.type === 'pen' || cs.points.length >= 2) appState.strokes.push(cs);
                appState.currentStroke = null;
            }
            updateCursorStyle();
            drawCanvas();
        }
    }

    function handleCanvasMouseLeave() {
        appState.movingStroke = null;
        if (appState.isPainting) {
            appState.isPainting = false;
            if (appState.currentStroke) {
                const cs = appState.currentStroke;
                if (cs.type === 'pen' || cs.points.length >= 2) appState.strokes.push(cs);
                appState.currentStroke = null;
            }
        }
        if (appState.paintColor) {
            drawCanvas();
        }
    }

    // ==========================================
    //  CANDLE WIDTH CALIBRATION
    // ==========================================

    // ==========================================
    //  PRICE READING FROM CLICK
    // ==========================================

    function updateCursorStyle() {
        if (appState.paintColor) {
            canvas.style.cursor = appState.paintTool === 'text' ? 'text' : 'crosshair';
        } else {
            canvas.style.cursor = 'grab';
        }
        canvas.style.touchAction = 'none'; // ピンチズームとスワイプ移動をJSで完全制御
    }

    // ==========================================
    //  ZOOM & AUTO-FIT SCALE
    // ==========================================
    function computeFitScale(img = appState.image) {
        const container = canvas ? canvas.parentElement : null;
        if (!container || !img || !img.width || !img.height) return 0.7;

        const style = window.getComputedStyle(container);
        const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);

        const availW = Math.max(50, container.clientWidth - padX);
        const availH = Math.max(50, container.clientHeight - padY);

        // PC・スマホ・タブレットすべてで画像全体（横幅・縦幅とも）がキャンバス領域に収まる倍率を算出
        const fit = Math.min(availW / img.width, availH / img.height);
        return Math.max(0.05, Math.min(5.0, fit));
    }

    function handleZoom(delta, originPoint = null) {
        if (!appState.image) return;
        const fitScale = computeFitScale(appState.image);
        const minScale = Math.min(0.2, fitScale);
        const oldScale = appState.scale || 1.0;
        let newScale = oldScale + delta;

        // ズームアウト時に fitScale を跨ぐ場合は、画面ぴったりフィット倍率にスナップ
        if (delta < 0 && oldScale > fitScale + 0.002 && newScale <= fitScale + 0.02) {
            newScale = fitScale;
        } else if (delta < 0 && oldScale >= fitScale - 0.002) {
            newScale = Math.max(fitScale, newScale);
        } else {
            newScale = Math.max(minScale, Math.min(5.0, newScale));
        }

        if (Math.abs(newScale - oldScale) < 0.001) return;

        const container = canvas.parentElement;
        let pivotImgX, pivotImgY, originScreenX, originScreenY;

        if (container) {
            const containerRect = container.getBoundingClientRect();
            const canvasRect = canvas.getBoundingClientRect();
            if (originPoint) {
                originScreenX = originPoint.x;
                originScreenY = originPoint.y;
            } else {
                originScreenX = containerRect.left + container.clientWidth / 2;
                originScreenY = containerRect.top + container.clientHeight / 2;
            }
            if (canvasRect.width > 0 && canvasRect.height > 0) {
                pivotImgX = (originScreenX - canvasRect.left) * (appState.image.width / canvasRect.width);
                pivotImgY = (originScreenY - canvasRect.top) * (appState.image.height / canvasRect.height);
            }
        }

        const isFit = Math.abs(newScale - fitScale) < 0.005;
        appState.isAutoFit = isFit;
        appState.scale = isFit ? fitScale : (Math.round(newScale * 1000) / 1000);
        if (zoomLevelInput) zoomLevelInput.value = Math.round(appState.scale * 100);
        drawCanvas();

        if (container && pivotImgX !== undefined) {
            if (isFit) {
                container.scrollLeft = 0;
                container.scrollTop = 0;
            } else {
                const newRect = canvas.getBoundingClientRect();
                const currentPivotScreenX = newRect.left + pivotImgX * (newRect.width / appState.image.width);
                const currentPivotScreenY = newRect.top + pivotImgY * (newRect.height / appState.image.height);
                container.scrollLeft += currentPivotScreenX - originScreenX;
                container.scrollTop += currentPivotScreenY - originScreenY;
            }
        }
    }

    function adjustStep(delta) {
        setStepSize(appState.stepSize + delta);
    }

    function setStepSize(val) {
        settleSlide();
        appState.stepSize = Math.max(1, Math.min(200, val));
        if (stepSizeInput) stepSizeInput.value = appState.stepSize;
        if (!appState.image) return;
        // 今の位置を基準に、新しい送り幅でめくれるようにする
        if (appState.visibleWidth < appState.totalWidth) appState.gridOrigin = appState.visibleWidth;
        updateNavButtons();
        drawCanvas();
    }

    // ==========================================
    //  IMAGE UPLOAD & INIT
    // ==========================================
    function cancelSlideAnimation() {
        if (appState.animationFrameId) {
            cancelAnimationFrame(appState.animationFrameId);
            appState.animationFrameId = null;
        }
        appState.animating = false;
        appState.slideTarget = null;
    }

    // アニメーション途中なら、到達位置まで一気に進めて終わらせる
    function settleSlide() {
        const target = appState.slideTarget;
        cancelSlideAnimation();
        if (target === null) return;
        appState.visibleWidth = target;
        if (target >= appState.totalWidth) finishGame();
    }

    function isImageFile(f) {
        if (!f) return false;
        if (f.type && f.type.startsWith('image/')) return true;
        return /\.(jpe?g|png|gif|webp|bmp|svg|avif|heic|heif)$/i.test(f.name || '');
    }

    function handleFilesSelected(e) {
        const files = Array.from(e.target.files).filter(isImageFile);
        e.target.value = '';
        if (files.length === 0) return;

        files.sort((a, b) => {
            const pathA = a.webkitRelativePath || a.name;
            const pathB = b.webkitRelativePath || b.name;
            return pathA.localeCompare(pathB, undefined, { numeric: true });
        });

        stopAutoPlay();
        stopAutoRewind();
        appState.imageFiles = files;
        loadImageAt(0);
    }

    // 画像を切り替える。読み込み後、自動めくり中のままなら再生を続ける
    function loadImageAt(index) {
        const file = appState.imageFiles[index];
        if (!file) return;
        appState.imageFileIndex = index;
        updateImageNavUI();
        const token = ++appState.loadToken;
        appState.isLoadingImage = true;
        loadImageFile(file, img => {
            if (token !== appState.loadToken) return; // 古い読み込みは破棄
            appState.isLoadingImage = false;
            initGame(img, file);
            if (appState.autoPlaying) scheduleAutoPlayRestart();
        }, () => {
            if (token !== appState.loadToken) return;
            appState.isLoadingImage = false;
            const wasPlaying = appState.autoPlaying;
            stopAutoPlay();
            alert('画像を読み込めませんでした' + (wasPlaying ? '。自動めくりを停止しました' : '') + ': ' + file.name);
        });
    }

    // File から Image を読み込む (ObjectURL 使用・失敗時はエラー通知)
    function loadImageFile(file, onLoaded, onFail) {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); onLoaded(img); };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            console.error('画像の読み込みに失敗しました:', file && file.name);
            onFail();
        };
        img.src = url;
    }

    function navigateImage(delta) {
        const newIndex = appState.imageFileIndex + delta;
        if (newIndex < 0 || newIndex >= appState.imageFiles.length) return;
        settleSlide();
        stopAutoPlay();
        stopAutoRewind();
        loadImageAt(newIndex);
    }

    function updateImageNavUI() {
        const total = appState.imageFiles.length;
        const idx = appState.imageFileIndex;
        if (imageNavArea) imageNavArea.classList.toggle('visible', total > 0);
        if (imageIndexLabel) imageIndexLabel.textContent = `${idx + 1} / ${total}`;
        if (prevImageBtn) prevImageBtn.disabled = idx <= 0;
        if (nextImageBtn) nextImageBtn.disabled = idx >= total - 1;
    }

    // 描いた線は画像ファイルごとに覚えておき、同じ画像に戻った時に復元する
    const strokesByFile = new WeakMap();

    function initGame(img, file) {
        cancelSlideAnimation();
        closeTextInput();
        stopAutoRewind();

        if (appState.imageFile) strokesByFile.set(appState.imageFile, appState.strokes);
        const isSameImage = appState.image === img;
        appState.imageFile = file;
        appState.strokes = strokesByFile.get(file) || [];
        appState.currentStroke = null;
        appState.movingStroke = null;
        appState.isPainting = false;
        appState.isDraggingMask = false;

        appState.image = img;
        appState.totalWidth = img.width;
        appState.height = img.height;

        if (messageEl) messageEl.style.display = 'none';
        canvas.parentElement.classList.add('has-image');

        // 画像全体が収まる倍率にする (同じ画像の繰り返し中は手動ズームを保つ)
        if (!isSameImage || appState.isAutoFit) {
            appState.isAutoFit = true;
            appState.scale = computeFitScale(img);
            if (zoomLevelInput) zoomLevelInput.value = Math.round(appState.scale * 100);
        }

        [autoRewindBtn, resetCurrentBtn, loopFolderBtn, loopImageBtn, maskResetBtn, maskRevealBtn].forEach(btn => {
            if (btn) btn.disabled = false;
        });
        updateCursorStyle();

        moveMaskToStart();
        const container = canvas.parentElement;
        container.scrollLeft = 0;
        if (!isSameImage) container.scrollTop = 0;
    }

    function moveMaskToStart() {
        appState.visibleWidth = Math.min(getMinVisible(), appState.totalWidth);
        appState.gridOrigin = getMinVisible();
        syncMaskState();
        drawCanvas();
    }

    // めくったカウントのみ0にリセット（マスク・ペイントは維持）
    function resetCurrentImage() {
        if (!appState.image) return;
        appState.currentStep = 0;
        updateStepLabel();
        drawCanvas();
    }

    // ==========================================
    //  MASK JUMP BUTTONS - マスクを左端 / 右端に瞬時移動
    // ==========================================
    function handleMaskReset() {
        if (!appState.image) return;
        cancelSlideAnimation();
        stopAutoPlay();
        stopAutoRewind();
        moveMaskToStart();
        autoScrollToCurrentPosition(true);
    }

    function handleMaskReveal() {
        const container = canvas.parentElement;
        if (!appState.image || !container) return;

        settleSlide();
        stopAutoPlay();
        stopAutoRewind();

        let viewportRightX = appState.totalWidth;

        // ユーザーが手動でズームインして横スクロールが発生している場合のみ、現在表示中の右端座標を計算
        if (!appState.isAutoFit && container.scrollWidth > container.clientWidth + 4) {
            const containerRect = container.getBoundingClientRect();
            const canvasRect = canvas.getBoundingClientRect();
            const style = window.getComputedStyle(container);
            const padRight = parseFloat(style.paddingRight) || 0;
            const visibleRightScreenX = containerRect.right - padRight;
            if (canvasRect.width > 0) {
                viewportRightX = (visibleRightScreenX - canvasRect.left) * (appState.image.width / canvasRect.width);
            }
            // すでに現在の表示範囲右端までめくられている状態で再度押した場合は画像右端まで全開にする
            if (appState.visibleWidth >= viewportRightX - 2) {
                viewportRightX = appState.totalWidth;
            }
        }

        // 画像の右端を超えないように調整
        if (viewportRightX >= appState.totalWidth - 2) {
            viewportRightX = appState.totalWidth;
        }

        // マスクを表示範囲の右端に移動
        appState.visibleWidth = viewportRightX;

        syncMaskState();
        drawCanvas();
    }

    // ==========================================
    //  DRAW CANVAS
    // ==========================================
    function drawCanvas() {
        if (!appState.image) return;

        const scale = appState.scale || 1.0;
        const cssWidth = Math.max(1, Math.floor(appState.image.width * scale));
        const cssHeight = Math.max(1, Math.floor(appState.image.height * scale));

        // iOS / iPadOS Safari のキャンバス上限 (4096px / 約1677万画素) を超えないよう DPR を自動調整
        const maxCanvasDim = 4096;
        const maxCanvasArea = 16000000;
        let dpr = Math.min(window.devicePixelRatio || 1, 3);
        if (cssWidth * dpr > maxCanvasDim) dpr = maxCanvasDim / cssWidth;
        if (cssHeight * dpr > maxCanvasDim) dpr = Math.min(dpr, maxCanvasDim / cssHeight);
        if ((cssWidth * dpr) * (cssHeight * dpr) > maxCanvasArea) {
            dpr = Math.min(dpr, Math.sqrt(maxCanvasArea / (cssWidth * cssHeight)));
        }

        const targetWidth = Math.max(1, Math.round(cssWidth * dpr));
        const targetHeight = Math.max(1, Math.round(cssHeight * dpr));

        let resized = false;
        if (canvas.width !== targetWidth) {
            canvas.width = targetWidth;
            resized = true;
        }
        if (canvas.height !== targetHeight) {
            canvas.height = targetHeight;
            resized = true;
        }
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        if (!resized) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        ctx.save();
        ctx.scale(targetWidth / appState.image.width, targetHeight / appState.image.height);

        ctx.drawImage(appState.image, 0, 0);

        if (!appState.isFinished) {
            // 縮小表示でも読めるよう、画面上の大きさを基準に描く
            const px = 1 / Math.min(1, scale);

            ctx.fillStyle = 'rgb(30, 10, 60)';
            ctx.fillRect(
                appState.visibleWidth, 0,
                appState.totalWidth - appState.visibleWidth, appState.height
            );

            // Cutting Edge line
            ctx.shadowColor = '#4CAF50';
            ctx.shadowBlur = 8;
            ctx.strokeStyle = '#4CAF50';
            ctx.lineWidth = 2.5 * px;
            ctx.beginPath();
            ctx.moveTo(appState.visibleWidth, 0);
            ctx.lineTo(appState.visibleWidth, appState.height);
            ctx.stroke();
            ctx.shadowBlur = 0;

            // Day label (足を隠さないようマスク側に出し、右端で入らない時だけ左側に出す)
            if (appState.currentStep > 0) {
                const stepLabel = `Day ${appState.currentStep}`;
                ctx.font = `bold ${12 * px}px "Helvetica Neue", Arial, sans-serif`;
                const pillW = ctx.measureText(stepLabel).width + 12 * px;
                let pillX = appState.visibleWidth + 4 * px;
                if (pillX + pillW > appState.totalWidth) pillX = appState.visibleWidth - pillW - 4 * px;
                ctx.fillStyle = 'rgba(76, 175, 80, 0.9)';
                roundRect(ctx, pillX, 6 * px, pillW, 22 * px, 4 * px);
                ctx.fill();
                ctx.fillStyle = '#fff';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(stepLabel, pillX + 6 * px, 17.5 * px);
            }
        }

        drawPaintStrokes();

        ctx.restore();
    }

    // ==========================================
    //  AUTO SCROLL - 緑のラインが常に画面内に見えるようスクロール追従
    // ==========================================
    function autoScrollToCurrentPosition(instant = false) {
        const container = canvas.parentElement;
        if (!container || !appState.image) return;

        // 画像全体が画面内に収まっている場合はスクロール不要
        if (appState.isAutoFit || container.scrollWidth <= container.clientWidth + 4) {
            if (container.scrollLeft !== 0) container.scrollLeft = 0;
            return;
        }

        const scale = appState.scale || 1.0;
        const edgePositionPx = appState.visibleWidth * scale;
        const containerWidth = container.clientWidth;

        // 緑のラインをコンテナの右端から少し手前（30%の位置）に表示
        const targetScroll = edgePositionPx - containerWidth * 0.7;

        // スクロール位置の乖離が大きい場合に追従 (左右両方向)
        if (instant) {
            container.scrollLeft = Math.max(0, targetScroll);
        } else if (Math.abs(container.scrollLeft - targetScroll) > 5) {
            container.scrollTo({
                left: Math.max(0, targetScroll),
                behavior: 'smooth'
            });
        }
    }

    function drawPaintStrokes() {
        const allStrokes = [...appState.strokes];
        if (appState.currentStroke) {
            allStrokes.push(appState.currentStroke);
        }

        ctx.textAlign = 'left'; // Day ラベル等の設定を引き継がない
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        allStrokes.forEach(stroke => {
            if (!stroke.points || stroke.points.length === 0) return;
            const type = stroke.type || 'pen';
            const lw = stroke.lineWidth || (stroke.color === '#ffffff' ? 6 : 2);

            if (type === 'text') {
                const fs = stroke.fontSize || 20;
                ctx.font = `bold ${fs}px "Noto Sans JP", sans-serif`;
                ctx.textBaseline = 'top';
                ctx.fillStyle = stroke.color;
                ctx.fillText(stroke.text, stroke.points[0].x, stroke.points[0].y);
                return;
            }

            ctx.beginPath();
            if (type === 'pen') {
                const pts = stroke.points;
                if (pts.length === 1) {
                    ctx.fillStyle = stroke.color;
                    ctx.arc(pts[0].x, pts[0].y, lw / 2, 0, Math.PI * 2);
                    ctx.fill();
                    return;
                }
                ctx.strokeStyle = stroke.color;
                ctx.lineWidth = lw;
                ctx.moveTo(pts[0].x, pts[0].y);
                if (pts.length === 2) {
                    ctx.lineTo(pts[1].x, pts[1].y);
                } else {
                    for (let i = 1; i < pts.length - 1; i++) {
                        const midX = (pts[i].x + pts[i + 1].x) / 2;
                        const midY = (pts[i].y + pts[i + 1].y) / 2;
                        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
                    }
                    const last = pts[pts.length - 1];
                    ctx.lineTo(last.x, last.y);
                }
                ctx.stroke();
                return;
            }

            if (stroke.points.length < 2) return;
            const a = stroke.points[0], b = stroke.points[1];
            ctx.strokeStyle = stroke.color;
            ctx.fillStyle = stroke.color;
            ctx.lineWidth = lw;
            if (type === 'line') {
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            } else if (type === 'rect') {
                ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
                if (stroke.fill) { ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; }
                ctx.stroke();
            } else if (type === 'circle') {
                ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
                if (stroke.fill) { ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; }
                ctx.stroke();
            }
        });
    }

    // 指定座標にある描画オブジェクト(上に描いたもの優先)を探す
    function findStrokeAt(x, y, tol) {
        const distSeg = (p, a, b) => {
            const dx = b.x - a.x, dy = b.y - a.y;
            const l2 = dx * dx + dy * dy;
            let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
            t = Math.max(0, Math.min(1, t));
            return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
        };
        const pt = { x, y };
        for (let i = appState.strokes.length - 1; i >= 0; i--) {
            const s = appState.strokes[i];
            const pts = s.points;
            if (!pts || !pts.length) continue;
            const type = s.type || 'pen';
            if (type === 'text') {
                const fs = s.fontSize || 20;
                ctx.font = `bold ${fs}px "Noto Sans JP", sans-serif`;
                const w = ctx.measureText(s.text).width;
                if (x >= pts[0].x - tol && x <= pts[0].x + w + tol && y >= pts[0].y - tol && y <= pts[0].y + fs + 4 + tol) return s;
            } else if (type === 'rect' || type === 'circle') {
                if (pts.length < 2) continue;
                const minX = Math.min(pts[0].x, pts[1].x) - tol, maxX = Math.max(pts[0].x, pts[1].x) + tol;
                const minY = Math.min(pts[0].y, pts[1].y) - tol, maxY = Math.max(pts[0].y, pts[1].y) + tol;
                if (x >= minX && x <= maxX && y >= minY && y <= maxY) return s;
            } else {
                if (pts.length === 1 && Math.hypot(x - pts[0].x, y - pts[0].y) <= tol) return s;
                for (let k = 1; k < pts.length; k++) {
                    if (distSeg(pt, pts[k - 1], pts[k]) <= tol) return s;
                }
            }
        }
        return null;
    }

    // ==========================================
    //  DRAWING HELPERS
    // ==========================================
    function roundRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    // ==========================================
    //  GAME LOGIC
    // ==========================================
    function handleNextDay() {
        if (!appState.image || appState.isLoadingImage) return;
        closeTextInput();
        settleSlide(); // 連打・高速再生でも1回ずつ確実に進める
        if (appState.isFinished) {
            // すでに全表示なら、次の画像を読み込んで停止（自動再生はしない）
            stopAutoPlay();
            goToNextImage();
            return;
        }

        stopAutoRewind();
        const target = nextStopFrom(appState.visibleWidth);
        appState.currentStep++;
        updateStepLabel();
        animateSlide(appState.visibleWidth, target);
    }

    function handlePrevDay() {
        if (!appState.image) return;
        closeTextInput();
        settleSlide();
        stopAutoPlay();
        if (appState.visibleWidth <= getMinVisible()) return;

        appState.isFinished = false;
        if (appState.currentStep > 0) appState.currentStep--;
        updateStepLabel();
        appState.visibleWidth = prevStopFrom(appState.visibleWidth);

        updateNavButtons();
        drawCanvas();
        autoScrollToCurrentPosition(true);

        if (appState.visibleWidth <= getMinVisible()) stopAutoRewind();
    }

    function animateSlide(fromWidth, toWidth) {
        appState.animating = true;
        appState.slideTarget = toWidth;
        updateNavButtons();
        if (prevBtn) prevBtn.disabled = false;
        // 自動めくりの間隔より長くならないようにする
        const duration = appState.autoPlaying ? Math.min(200, appState.autoPlaySpeed * 0.7) : 200;
        const startTime = performance.now();

        function step(timestamp) {
            if (!appState.animating) return; // 外部からキャンセルされた場合は即中断

            const progress = Math.max(0, Math.min((timestamp - startTime) / duration, 1));
            if (progress < 1) {
                const eased = 1 - Math.pow(1 - progress, 3);
                appState.visibleWidth = fromWidth + (toWidth - fromWidth) * eased;
                appState.animationFrameId = requestAnimationFrame(step);
            } else {
                settleSlide();
            }
            drawCanvas();
            autoScrollToCurrentPosition(true);
        }

        appState.animationFrameId = requestAnimationFrame(step);
    }

    function finishGame() {
        appState.isFinished = true;
        updateNavButtons();
        drawCanvas();
    }

    // ==========================================
    //  AUTO PLAY / AUTO REWIND
    // ==========================================
    // 画リピ/全リピ時の再開タイマー (停止操作で確実にキャンセルできるよう保持する)
    function scheduleAutoPlayRestart() {
        clearTimeout(appState.autoPlayRestartTimer);
        appState.autoPlayRestartTimer = setTimeout(() => {
            appState.autoPlayRestartTimer = null;
            startAutoPlay();
        }, 300);
    }

    function toggleAutoPlay() {
        if (appState.autoPlaying) {
            stopAutoPlay();
        } else {
            startAutoPlay();
        }
    }

    function toggleAutoRewind() {
        if (appState.autoRewindInterval) {
            stopAutoRewind();
        } else {
            startAutoRewind();
        }
    }

    function startAutoPlay(skipFirst = false) {
        if (!appState.image) return;

        stopAutoRewind();
        clearInterval(appState.autoPlayInterval);
        appState.autoPlayInterval = null;
        appState.autoPlaying = true;
        if (autoPlayBtn) {
            autoPlayBtn.textContent = '停止';
            autoPlayBtn.classList.add('playing');
        }
        if (appState.isLoadingImage) return; // 読み込み完了後に再生が始まる

        // すでに完了状態の場合は、次の画像へ進んで再生を開始する
        if (appState.isFinished) {
            goToNextImage();
            return;
        }

        // 最初の1回を即時実行
        if (!skipFirst) handleNextDay();

        appState.autoPlayInterval = setInterval(() => {
            settleSlide();
            if (appState.isFinished) {
                goToNextImage();
                return;
            }
            handleNextDay();
        }, appState.autoPlaySpeed);
    }

    // 次の画像へ切り替える (リピート設定に従う)。自動めくり中なら再生を続ける
    function goToNextImage() {
        clearInterval(appState.autoPlayInterval);
        appState.autoPlayInterval = null;

        const hasNext = appState.imageFileIndex + 1 < appState.imageFiles.length;
        let nextIndex = -1;
        if (appState.loopMode === 'image') nextIndex = appState.imageFileIndex;
        else if (hasNext) nextIndex = appState.imageFileIndex + 1;
        else if (appState.loopMode === 'folder') nextIndex = 0;

        if (nextIndex < 0) {
            stopAutoPlay();
        } else if (nextIndex === appState.imageFileIndex) {
            // 同じ画像なら読み込み直さず最初に戻す
            initGame(appState.image, appState.imageFile);
            if (appState.autoPlaying) scheduleAutoPlayRestart();
        } else {
            loadImageAt(nextIndex);
        }
    }

    function stopAutoPlay() {
        appState.autoPlaying = false;
        if (appState.autoPlayRestartTimer) {
            clearTimeout(appState.autoPlayRestartTimer);
            appState.autoPlayRestartTimer = null;
        }
        if (appState.autoPlayInterval) {
            clearInterval(appState.autoPlayInterval);
            appState.autoPlayInterval = null;
        }
        if (autoPlayBtn) {
            autoPlayBtn.textContent = 'めくり';
            autoPlayBtn.classList.remove('playing');
        }
    }

    function startAutoRewind(skipFirst = false) {
        if (!appState.image || appState.visibleWidth <= getMinVisible()) return;

        stopAutoPlay();

        // 最初の1回を即時実行
        if (!skipFirst) handlePrevDay();

        appState.autoRewindInterval = setInterval(() => {
            if (appState.visibleWidth <= getMinVisible()) {
                stopAutoRewind();
                return;
            }
            handlePrevDay();
        }, appState.autoPlaySpeed);

        if (autoRewindBtn) {
            autoRewindBtn.textContent = '停止';
            autoRewindBtn.classList.add('playing');
        }
    }

    function stopAutoRewind() {
        if (appState.autoRewindInterval) {
            clearInterval(appState.autoRewindInterval);
            appState.autoRewindInterval = null;
        }
        if (autoRewindBtn) {
            autoRewindBtn.textContent = 'もどり';
            autoRewindBtn.classList.remove('playing');
        }
    }

    // ループモードのトグル（排他制御）
    function toggleLoopMode(mode) {
        if (appState.loopMode === mode) {
            // 同じボタンをもう一度 → OFF
            appState.loopMode = null;
        } else {
            appState.loopMode = mode;
        }
        // ボタン表示を更新
        if (loopFolderBtn) loopFolderBtn.classList.toggle('loop-active', appState.loopMode === 'folder');
        if (loopImageBtn) loopImageBtn.classList.toggle('loop-active', appState.loopMode === 'image');

        updateNavButtons(); // 右端で切り替えた時に「次」「めくり」の有効状態を合わせる
    }

    // ==========================================
    //  RESULTS OVERLAY
    // ==========================================

});
