// 画像処理ロジック（ブラウザ版）
(() => {
  const fileInput = document.getElementById('fileInput');
  const resetBtn = document.getElementById('resetBtn');

  const rMin = document.getElementById('rMin');
  const rMax = document.getElementById('rMax');
  const gMin = document.getElementById('gMin');
  const gMax = document.getElementById('gMax');
  const bMin = document.getElementById('bMin');
  const bMax = document.getElementById('bMax');
  const rMinVal = document.getElementById('rMinVal');
  const rMaxVal = document.getElementById('rMaxVal');
  const gMinVal = document.getElementById('gMinVal');
  const gMaxVal = document.getElementById('gMaxVal');
  const bMinVal = document.getElementById('bMinVal');
  const bMaxVal = document.getElementById('bMaxVal');
  const colorPicker = document.getElementById('colorPicker');
  const eyedropBtn = document.getElementById('eyedropBtn');

  const dilateIter = document.getElementById('dilateIter');
  const erodeIter = document.getElementById('erodeIter');
  const kernelSize = document.getElementById('kernelSize');
  const dilateVal = document.getElementById('dilateVal');
  const erodeVal = document.getElementById('erodeVal');
  const kernelVal = document.getElementById('kernelVal');

  const cropScale = document.getElementById('cropScale');
  const cropVal = document.getElementById('cropVal');

  const downloadBtn = document.getElementById('downloadBtn');
  const fillModeInputs = Array.from(document.querySelectorAll('input[name="fillMode"]'));

  const srcCanvas = document.getElementById('srcCanvas');
  const outCanvas = document.getElementById('outCanvas');
  const srcCtx = srcCanvas.getContext('2d');
  const outCtx = outCanvas.getContext('2d');

  let originalImageBitmap = null;
  let lastPointerColor = { r: 0, g: 0, b: 0 };

  function hexToRgb(hex) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
    if (!m) return { r: 0, g: 0, b: 0 };
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  }

  function rgbToHex(r, g, b) {
    const toHex = (v) => v.toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function updateRangeDisplays() {
    rMinVal.textContent = rMin.value; rMaxVal.textContent = rMax.value;
    gMinVal.textContent = gMin.value; gMaxVal.textContent = gMax.value;
    bMinVal.textContent = bMin.value; bMaxVal.textContent = bMax.value;
    // min=max のときのみカラーピッカーに同期
    const rSame = Number(rMin.value) === Number(rMax.value);
    const gSame = Number(gMin.value) === Number(gMax.value);
    const bSame = Number(bMin.value) === Number(bMax.value);
    if (rSame && gSame && bSame) {
      colorPicker.value = rgbToHex(Number(rMin.value), Number(gMin.value), Number(bMin.value));
    }
  }

  function setRangesFromColor(r, g, b) {
    rMin.value = r; rMax.value = r;
    gMin.value = g; gMax.value = g;
    bMin.value = b; bMax.value = b;
    updateRangeDisplays();
  }

  function updateLabels() {
    dilateVal.textContent = dilateIter.value;
    erodeVal.textContent = erodeIter.value;
    kernelVal.textContent = kernelSize.value;
    cropVal.textContent = Number(cropScale.value).toFixed(2);
  }

  function drawSource() {
    if (!originalImageBitmap) return;
    srcCanvas.width = originalImageBitmap.width;
    srcCanvas.height = originalImageBitmap.height;
    srcCtx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
    srcCtx.drawImage(originalImageBitmap, 0, 0);
  }

  function processImage() {
    if (!originalImageBitmap) return;

    // 入力画像描画
    const w = originalImageBitmap.width;
    const h = originalImageBitmap.height;
    outCanvas.width = w;
    outCanvas.height = h;

    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(originalImageBitmap, 0, 0);

    const imgData = outCtx.getImageData(0, 0, w, h);
    const data = imgData.data; // RGBA

    // 1) RGBの範囲に入る画素を不透明、それ以外は透明に（Alpha 255 / 0）
    const rLo = Number(rMin.value), rHi = Number(rMax.value);
    const gLo = Number(gMin.value), gHi = Number(gMax.value);
    const bLo = Number(bMin.value), bHi = Number(bMax.value);
    const alphaMask = new Uint8ClampedArray(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const keep = (r >= rLo && r <= rHi) && (g >= gLo && g <= gHi) && (b >= bLo && b <= bHi);
      alphaMask[p] = keep ? 255 : 0;
    }

    // 2) 膨張 → 収縮（モルフォロジー）。カーネルは正方形。
    const k = Number(kernelSize.value);
    const kHalf = Math.floor(k / 2);
    const dilIters = Number(dilateIter.value);
    const eroIters = Number(erodeIter.value);

    function dilate(src, dst) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let maxVal = 0;
          for (let ky = -kHalf; ky <= kHalf; ky++) {
            const yy = y + ky;
            if (yy < 0 || yy >= h) continue;
            for (let kx = -kHalf; kx <= kHalf; kx++) {
              const xx = x + kx;
              if (xx < 0 || xx >= w) continue;
              const v = src[yy * w + xx];
              if (v > maxVal) maxVal = v;
              if (maxVal === 255) break;
            }
          }
          dst[y * w + x] = maxVal;
        }
      }
    }

    function erode(src, dst) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let minVal = 255;
          for (let ky = -kHalf; ky <= kHalf; ky++) {
            const yy = y + ky;
            if (yy < 0 || yy >= h) continue;
            for (let kx = -kHalf; kx <= kHalf; kx++) {
              const xx = x + kx;
              if (xx < 0 || xx >= w) continue;
              const v = src[yy * w + xx];
              if (v < minVal) minVal = v;
              if (minVal === 0) break;
            }
          }
          dst[y * w + x] = minVal;
        }
      }
    }

    let workA = alphaMask;
    let workB = new Uint8ClampedArray(w * h);

    for (let i = 0; i < dilIters; i++) {
      dilate(workA, workB);
      // swap
      const t = workA; workA = workB; workB = t;
    }
    for (let i = 0; i < eroIters; i++) {
      erode(workA, workB);
      const t = workA; workA = workB; workB = t;
    }

    // 3) マスク適用：選択色で塗る or 元の色を残す
    const fillMode = (fillModeInputs.find(i => i.checked) || { value: 'original' }).value;
    for (let p = 0, i = 0; p < workA.length; p++, i += 4) {
      const a = workA[p];
      if (a > 0) {
        if (fillMode === 'white') {
          data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255;
        } else if (fillMode === 'black') {
          data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
        } else {
          // original: RGBはそのまま、アルファを不透明
          data[i + 3] = 255;
        }
      } else {
        data[i + 3] = 0; // 透明
      }
    }

    // 4) 中央クロップ
    const scale = Number(cropScale.value);
    const newW = Math.max(1, Math.floor(w * scale));
    const newH = Math.max(1, Math.floor(h * scale));
    const left = Math.floor((w - newW) / 2);
    const top = Math.floor((h - newH) / 2);

    outCtx.putImageData(imgData, 0, 0);

    if (scale < 1.0) {
      const cropData = outCtx.getImageData(left, top, newW, newH);
      outCanvas.width = newW;
      outCanvas.height = newH;
      outCtx.putImageData(cropData, 0, 0);
    }
  }

  // 入力
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const blobURL = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      originalImageBitmap = await createImageBitmap(img);
      URL.revokeObjectURL(blobURL);
      drawSource();
      processImage();
      resetBtn.disabled = false;
      downloadBtn.disabled = false;
    };
    img.src = blobURL;
  });

  resetBtn.addEventListener('click', () => {
    fileInput.value = '';
    originalImageBitmap = null;
    srcCtx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
    outCtx.clearRect(0, 0, outCanvas.width, outCanvas.height);
    downloadBtn.disabled = true;
    resetBtn.disabled = true;
  });

  // スライダー（min/max）変更時の再描画 + 相互制約
  function enforcePair(minEl, maxEl) {
    if (Number(minEl.value) > Number(maxEl.value)) {
      // 交差したら近い方に寄せる（今回はmaxに合わせる）
      minEl.value = maxEl.value;
    }
  }
  [
    [rMin, rMax],
    [gMin, gMax],
    [bMin, bMax]
  ].forEach(([minEl, maxEl]) => {
    // ドラッグ中は表示だけ更新
    minEl.addEventListener('input', () => { enforcePair(minEl, maxEl); updateRangeDisplays(); });
    maxEl.addEventListener('input', () => { enforcePair(minEl, maxEl); updateRangeDisplays(); });
    // 離したタイミングで処理実行
    minEl.addEventListener('change', () => { enforcePair(minEl, maxEl); updateRangeDisplays(); processImage(); });
    maxEl.addEventListener('change', () => { enforcePair(minEl, maxEl); updateRangeDisplays(); processImage(); });
  });
  colorPicker.addEventListener('input', () => {
    const { r, g, b } = hexToRgb(colorPicker.value);
    setRangesFromColor(r, g, b); // 幅0に
    processImage();
  });
  // ドラッグ中はラベルのみ更新
  ;[dilateIter, erodeIter, kernelSize, cropScale].forEach(el => el.addEventListener('input', () => {
    updateLabels();
  }));
  // 離したタイミングで処理実行
  ;[dilateIter, erodeIter, kernelSize, cropScale].forEach(el => el.addEventListener('change', () => {
    updateLabels();
    processImage();
  }));

  // キャンバスクリックでスポイト
  function pickColorFromCanvas(ev) {
    if (!originalImageBitmap) return;
    const rect = srcCanvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - rect.left) * (srcCanvas.width / rect.width));
    const y = Math.floor((ev.clientY - rect.top) * (srcCanvas.height / rect.height));
    const data = srcCtx.getImageData(x, y, 1, 1).data;
    lastPointerColor = { r: data[0], g: data[1], b: data[2] };
    setRangesFromColor(lastPointerColor.r, lastPointerColor.g, lastPointerColor.b); // 幅0
    processImage();
  }
  srcCanvas.addEventListener('click', pickColorFromCanvas);

  // EyeDropper API（対応ブラウザのみ）
  eyedropBtn.addEventListener('click', async () => {
    if (!('EyeDropper' in window)) {
      alert('お使いのブラウザはEyeDropper APIに対応していません。キャンバスをクリックして取得してください。');
      return;
    }
    try {
      const eye = new window.EyeDropper();
      const res = await eye.open();
      const { r, g, b } = hexToRgb(res.sRGBHex);
      setRangesFromColor(r, g, b); // 幅0
      processImage();
    } catch (e) {
      // キャンセル時などは何もしない
    }
  });

  // ダウンロード（PNG）
  downloadBtn.addEventListener('click', () => {
    if (!outCanvas.width || !outCanvas.height) return;
    outCanvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'output_transparent.png';
      a.click();
      URL.revokeObjectURL(a.href);
    }, 'image/png');
  });

  // 初期同期
  updateRangeDisplays();
  updateLabels();
  fillModeInputs.forEach(i => i.addEventListener('change', processImage));
})();


