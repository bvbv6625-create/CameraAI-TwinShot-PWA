/* CameraAI Twin Shot - Phase 2 */
(() => {
  const $ = id => document.getElementById(id);

  const startBtn = $("startCameraBtn");
  const stopBtn = $("stopCameraBtn");
  const switchBtn = $("switchCameraBtn");
  const status = $("appStatus");
  const message = $("cameraMessage");
  const capture1 = $("captureShot1Btn");
  const capture2 = $("captureShot2Btn");

  const shots = [null, null];

  const compositionCanvas = $("compositionCanvas");
  const compositionEmpty = $("compositionEmpty");
  const downloadBtn = $("downloadCompositionBtn");
  const resetBtn = $("resetShotsBtn");

  function setStatus(text) {
    status.textContent = text;
  }

  function updateCameraUI(running) {
    startBtn.disabled = running;
    stopBtn.disabled = !running;
    switchBtn.disabled = !running;
    capture1.disabled = !running;
    capture2.disabled = !running;
    message.hidden = running;

    $("cameraLabel").textContent =
      TwinCamera.getFacingMode() === "environment"
        ? "الكاميرا الخلفية"
        : "الكاميرا الأمامية";
  }

  async function startCamera() {
    try {
      setStatus("جارٍ تشغيل الكاميرا...");
      await TwinCamera.start();
      updateCameraUI(true);
      setStatus("الكاميرا تعمل. يمكنك التقاط الصورتين.");
    } catch (error) {
      updateCameraUI(false);
      setStatus(error.message || "تعذر تشغيل الكاميرا.");
      console.error(error);
    }
  }

  function captureFrame() {
    const video = TwinCamera.getVideo();

    if (!video || video.readyState < 2 ||
        !video.videoWidth || !video.videoHeight) {
      throw new Error("انتظر ظهور الصورة الحية قبل الالتقاط.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.92);
  }

  function displayShot(index) {
    const number = index + 1;
    const image = $("shotImage" + number);
    const placeholder = $("shotPlaceholder" + number);
    const button = $("captureShot" + number + "Btn");

    image.src = shots[index];
    image.hidden = false;
    placeholder.hidden = true;
    button.textContent = "إعادة التقاط الصورة " + number;
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = source;
    });
  }

  function drawCover(context, image, x, y, width, height) {
    const scale = Math.max(
      width / image.width,
      height / image.height
    );

    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    const sourceX = (image.width - sourceWidth) / 2;
    const sourceY = (image.height - sourceHeight) / 2;

    context.drawImage(
      image,
      sourceX, sourceY, sourceWidth, sourceHeight,
      x, y, width, height
    );
  }

  async function renderComposition() {
    if (!shots[0] || !shots[1]) {
      compositionCanvas.hidden = true;
      compositionEmpty.hidden = false;
      downloadBtn.disabled = true;
      return;
    }

    try {
      const images = await Promise.all([
        loadImage(shots[0]),
        loadImage(shots[1])
      ]);

      const canvas = compositionCanvas;
      const context = canvas.getContext("2d");

      const targetHeight = 1200;
      const separatorWidth = 6;

      const leftWidth = Math.round(
        images[1].width * targetHeight / images[1].height
      );

      const rightWidth = Math.round(
        images[0].width * targetHeight / images[0].height
      );

      canvas.width = leftWidth + separatorWidth + rightWidth;
      canvas.height = targetHeight;

      // الصورة الثانية على اليسار
      context.drawImage(
        images[1], 0, 0, leftWidth, targetHeight
      );

      // الفاصل الأزرق السماوي
      context.fillStyle = "#00D5FF";
      context.fillRect(
        leftWidth, 0, separatorWidth, targetHeight
      );

      // الصورة الأولى على اليمين
      context.drawImage(
        images[0],
        leftWidth + separatorWidth,
        0,
        rightWidth,
        targetHeight
      );

      compositionEmpty.hidden = true;
      canvas.hidden = false;
      downloadBtn.disabled = false;

      setStatus("اكتمل دمج الصورتين بنجاح.");
    } catch (error) {
      console.error(error);
      setStatus("تعذر إنشاء الصورة المدمجة.");
    }
  }

  async function takeShot(index) {
    try {
      shots[index] = captureFrame();
      displayShot(index);
      setStatus("تم التقاط الصورة " + (index + 1) + ".");

      if (shots[0] && shots[1]) {
        await renderComposition();
      } else {
        compositionCanvas.hidden = true;
        compositionEmpty.hidden = false;
        downloadBtn.disabled = true;
      }
    } catch (error) {
      setStatus(error.message || "تعذر التقاط الصورة.");
    }
  }

  function resetShots() {
    shots[0] = null;
    shots[1] = null;

    for (let number = 1; number <= 2; number++) {
      $("shotImage" + number).hidden = true;
      $("shotImage" + number).removeAttribute("src");
      $("shotPlaceholder" + number).hidden = false;
      $("captureShot" + number + "Btn").textContent =
        "التقاط الصورة " + (number === 1 ? "الأولى" : "الثانية");
    }

    compositionCanvas.hidden = true;
    compositionEmpty.hidden = false;
    downloadBtn.disabled = true;

    setStatus("تم مسح اللقطتين. يمكنك البدء من جديد.");
  }

  startBtn.addEventListener("click", startCamera);

  stopBtn.addEventListener("click", () => {
    TwinCamera.stop();
    updateCameraUI(false);
    setStatus("تم إيقاف الكاميرا.");
  });

  switchBtn.addEventListener("click", async () => {
    try {
      setStatus("جارٍ تبديل الكاميرا...");
      await TwinCamera.switchCamera();
      updateCameraUI(true);
      setStatus("تم تبديل الكاميرا بنجاح.");
    } catch (error) {
      updateCameraUI(false);
      setStatus(error.message || "تعذر تبديل الكاميرا.");
    }
  });

  capture1.addEventListener("click", () => takeShot(0));
  capture2.addEventListener("click", () => takeShot(1));

  downloadBtn.addEventListener("click", () => {
    if (!shots[0] || !shots[1]) return;

    const link = document.createElement("a");
    link.download = "CameraAI-TwinShot.jpg";
    link.href = compositionCanvas.toDataURL("image/jpeg", 0.95);
    link.click();

    setStatus("تم تجهيز صورة JPEG للتنزيل.");
  });

  resetBtn.addEventListener("click", resetShots);

  window.addEventListener("pagehide", () => TwinCamera.stop());

  downloadBtn.disabled = true;
  updateCameraUI(false);
})();
