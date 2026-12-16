/* CameraAI Twin Shot - Phase 3 Video Engine */
(() => {
  const $ = id => document.getElementById(id);

  const canvas = $("videoCompositionCanvas");
  const ctx = canvas.getContext("2d");

  const previewBtn = $("startVideoPreviewBtn");
  const recordBtn = $("startRecordingBtn");
  const stopBtn = $("stopRecordingBtn");
  const status = $("videoStatus");
  const message = $("videoPreviewMessage");
  const recordedVideo = $("recordedVideo");
  const downloadBtn = $("downloadVideoBtn");

  const modeInputs = document.querySelectorAll('input[name="videoMode"]');

  canvas.width = 686;
  canvas.height = 340;

  let backStream = null;
  let frontStream = null;
  let audioStream = null;

  let backVideo = null;
  let frontVideo = null;

  let animationId = null;
  let recorder = null;
  let recordedChunks = [];
  let recordingStream = null;
  let videoBlobUrl = null;

  let running = false;

  // Dual-camera fallback: alternate cameras and preserve the last frame.
  let dualFallback = false;
  let activeSide = null;
  let switchTimer = null;
  let switching = false;

  const backHold = document.createElement("canvas");
  const frontHold = document.createElement("canvas");
  backHold.width = frontHold.width = 340;
  backHold.height = frontHold.height = 340;
  let hasBackHold = false;
  let hasFrontHold = false;

  function setStatus(text) {
    status.textContent = text;
  }

  function selectedMode() {
    return document.querySelector('input[name="videoMode"]:checked').value;
  }

  function createVideoElement(stream) {
    const video = document.createElement("video");

    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;

    return video;
  }

  async function openBackCamera(width = 340, height = 340) {
    backStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: { exact: "b7d009e00b92b1155e8eedd6724d3228d0ee8238e4dfb9944e9eb2058239d754" },
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: 20, max: 20 }
      }
    });

    backVideo = createVideoElement(backStream);
    await backVideo.play();
  }

  async function openFrontCamera(width = 340, height = 340) {
    frontStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: { exact: "1c45aff2dfa2dbf4a3492f6f54ce4af58358f29f0af3ea710ed3f6afed239fc6" },
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: 20, max: 20 }
      }
    });

    frontVideo = createVideoElement(frontStream);
    await frontVideo.play();
  }

  function waitForVideoFrame(video, timeout = 4000) {
    return new Promise((resolve, reject) => {
      const started = Date.now();

      function check() {
        if (video && video.readyState >= 2 &&
            video.videoWidth > 0 && video.videoHeight > 0) {
          resolve();
          return;
        }

        if (Date.now() - started > timeout) {
          reject(new Error("لم تصل صورة الكاميرا في الوقت المحدد."));
          return;
        }

        requestAnimationFrame(check);
      }

      check();
    });
  }

  function drawCoverTo(targetCtx, video, x, y, width, height) {
    if (!video || video.readyState < 2 ||
        !video.videoWidth || !video.videoHeight) return;

    const scale = Math.max(
      width / video.videoWidth,
      height / video.videoHeight
    );

    const sourceWidth = width / scale;
    const sourceHeight = height / scale;

    targetCtx.drawImage(
      video,
      (video.videoWidth - sourceWidth) / 2,
      (video.videoHeight - sourceHeight) / 2,
      sourceWidth,
      sourceHeight,
      x, y, width, height
    );
  }

  function saveCameraFrame(side) {
    const video = side === "back" ? backVideo : frontVideo;
    const hold = side === "back" ? backHold : frontHold;
    const holdCtx = hold.getContext("2d");

    if (!video || video.readyState < 2 ||
        !video.videoWidth || !video.videoHeight) {
      throw new Error("تعذر حفظ آخر صورة من الكاميرا.");
    }

    holdCtx.fillStyle = "#070a10";
    holdCtx.fillRect(0, 0, hold.width, hold.height);
    drawCoverTo(holdCtx, video, 0, 0, hold.width, hold.height);

    if (side === "back") hasBackHold = true;
    else hasFrontHold = true;
  }

  function stopCamera(side) {
    const stream = side === "back" ? backStream : frontStream;
    const video = side === "back" ? backVideo : frontVideo;

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }

    if (video) {
      video.pause();
      video.srcObject = null;
    }

    if (side === "back") {
      backStream = null;
      backVideo = null;
    } else {
      frontStream = null;
      frontVideo = null;
    }
  }

  const waitForCameraRelease = () =>
    new Promise(resolve => setTimeout(resolve, 380));

  async function startDualFallback() {
    dualFallback = true;
    hasBackHold = false;
    hasFrontHold = false;

    // Capture a still frame from the rear camera.
    await openBackCamera(340, 340);
    await waitForVideoFrame(backVideo);
    saveCameraFrame("back");
    stopCamera("back");
    await waitForCameraRelease();

    // Capture a still frame from the front camera.
    await openFrontCamera(340, 340);
    await waitForVideoFrame(frontVideo);
    saveCameraFrame("front");
    stopCamera("front");
    await waitForCameraRelease();

    // Keep the rear camera live initially.
    await openBackCamera(340, 340);
    await waitForVideoFrame(backVideo);
    activeSide = "back";

    if (switchTimer !== null) clearInterval(switchTimer);
    switchTimer = setInterval(switchDualCamera, 2800);
  }

  async function switchDualCamera() {
    if (!running || switching || !dualFallback) return;

    switching = true;
    const oldSide = activeSide;
    const nextSide = oldSide === "back" ? "front" : "back";

    try {
      // Preserve the last live frame before releasing this camera.
      saveCameraFrame(oldSide);
      stopCamera(oldSide);
      await waitForCameraRelease();

      if (nextSide === "back") {
        await openBackCamera(340, 340);
        await waitForVideoFrame(backVideo);
      } else {
        await openFrontCamera(340, 340);
        await waitForVideoFrame(frontVideo);
      }

      activeSide = nextSide;
      setStatus(
        nextSide === "back"
          ? "الكاميرا الخلفية حية، والأمامية محفوظة."
          : "الكاميرا الأمامية حية، والخلفية محفوظة."
      );

    } catch (error) {
      console.error("Camera alternation error:", error);

      // Try to restore the camera that was active before switching.
      stopCamera(nextSide);
      await waitForCameraRelease();

      try {
        if (oldSide === "back") {
          await openBackCamera(340, 340);
          await waitForVideoFrame(backVideo);
        } else {
          await openFrontCamera(340, 340);
          await waitForVideoFrame(frontVideo);
        }

        activeSide = oldSide;
        setStatus("تعذر التبديل؛ استعدنا الكاميرا السابقة.");

      } catch (restoreError) {
        console.error("Camera restore error:", restoreError);
        setStatus("تعذر تشغيل الكاميرتين. أوقف المعاينة ثم حاول مجدداً.");
      }

    } finally {
      switching = false;
    }
  }

  async function openMicrophone() {
    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: false
    });
  }

  function drawCover(video, x, y, width, height) {
    if (!video || video.readyState < 2 ||
        !video.videoWidth || !video.videoHeight) {
      return;
    }

    const scale = Math.max(
      width / video.videoWidth,
      height / video.videoHeight
    );

    const sourceWidth = width / scale;
    const sourceHeight = height / scale;

    const sourceX = (video.videoWidth - sourceWidth) / 2;
    const sourceY = (video.videoHeight - sourceHeight) / 2;

    ctx.drawImage(
      video,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      x,
      y,
      width,
      height
    );
  }

  function renderFrame() {
    if (!running) return;

    const halfWidth = 340;
    const separatorWidth = 6;

    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (selectedMode() === "single") {
      drawCover(backVideo, 0, 0, halfWidth, 340);
      drawCover(backVideo, 346, 0, halfWidth, 340);
    } else if (dualFallback) {
      if (backVideo) drawCover(backVideo, 0, 0, halfWidth, 340);
      else if (hasBackHold) ctx.drawImage(backHold, 0, 0, halfWidth, 340);

      if (frontVideo) drawCover(frontVideo, 346, 0, halfWidth, 340);
      else if (hasFrontHold) ctx.drawImage(frontHold, 346, 0, halfWidth, 340);
    } else {
      drawCover(backVideo, 0, 0, halfWidth, 340);
      drawCover(frontVideo, 346, 0, halfWidth, 340);
    }

    ctx.fillStyle = "#00D5FF";
    ctx.fillRect(340, 0, separatorWidth, 340);

    animationId = requestAnimationFrame(renderFrame);
  }

  async function startPreview() {
    if (running) {
      stopPreview();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("المتصفح لا يدعم تشغيل الكاميرا أو الميكروفون.");
      return;
    }

    if (!window.MediaRecorder || !canvas.captureStream) {
      setStatus("المتصفح لا يدعم تسجيل الفيديو من Canvas.");
      return;
    }

    previewBtn.disabled = true;
    setStatus("جارٍ تشغيل الكاميرا والميكروفون...");

    try {
      dualFallback = false;
      activeSide = null;

      if (selectedMode() === "dual") {
        // Use sequential camera alternation directly.
        await startDualFallback();

      } else {
        await openBackCamera(340, 340);
      }

      await openMicrophone();

      running = true;
      renderFrame();

      message.hidden = true;
      previewBtn.textContent = "إيقاف المعاينة";
      recordBtn.disabled = false;
      modeInputs.forEach(input => input.disabled = true);

      setStatus(
        selectedMode() === "single"
          ? "المعاينة الخلفية المزدوجة تعمل. الميكروفون جاهز."
          : dualFallback
            ? "وضع التناوب يعمل. يتم تبديل الكاميرا كل 2.8 ثانية."
            : "الكاميرتان تعملان معاً. الميكروفون جاهز."
      );

    } catch (error) {
      stopAllStreams();

      message.hidden = false;
      const detail = "خطأ " + (error.name || "UnknownError") +
        ": " + (error.message || "تعذر تشغيل الأجهزة.");

      message.textContent = detail;
      setStatus(detail);
      console.error(error);

    } finally {
      previewBtn.disabled = false;
    }
  }

  function stopAllStreams() {
    if (switchTimer !== null) {
      clearInterval(switchTimer);
      switchTimer = null;
    }

    switching = false;
    dualFallback = false;
    activeSide = null;
    hasBackHold = false;
    hasFrontHold = false;

    [backStream, frontStream, audioStream].forEach(stream => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    });

    backStream = null;
    frontStream = null;
    audioStream = null;

    backVideo = null;
    frontVideo = null;
  }

  function stopPreview() {
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }

    running = false;

    if (animationId !== null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    stopAllStreams();

    if (recordingStream) {
      recordingStream.getTracks().forEach(track => track.stop());
      recordingStream = null;
    }

    previewBtn.textContent = "تشغيل معاينة الفيديو";
    recordBtn.disabled = true;
    stopBtn.disabled = true;

    modeInputs.forEach(input => input.disabled = false);

    message.hidden = false;
    message.textContent = "اختر النمط ثم اضغط تشغيل معاينة الفيديو";

    setStatus("تم إيقاف المعاينة.");
  }

  function startRecording() {
    if (!running || !audioStream) {
      setStatus("شغّل المعاينة أولاً.");
      return;
    }

    if (!window.MediaRecorder) {
      setStatus("MediaRecorder غير مدعوم في هذا المتصفح.");
      return;
    }

    try {
      const canvasStream = canvas.captureStream(20);
      const tracks = [
        ...canvasStream.getVideoTracks(),
        ...audioStream.getAudioTracks()
      ];

      recordingStream = new MediaStream(tracks);

      const mimeTypes = [
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp8",
        "video/webm"
      ];

      const mimeType = mimeTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      if (!mimeType) {
        throw new Error("صيغة تسجيل الفيديو غير مدعومة.");
      }

      recordedChunks = [];

      recorder = new MediaRecorder(recordingStream, {
        mimeType,
        videoBitsPerSecond: 2500000
      });

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunks, {
          type: mimeType
        });

        if (videoBlobUrl) {
          URL.revokeObjectURL(videoBlobUrl);
        }

        videoBlobUrl = URL.createObjectURL(blob);

        recordedVideo.src = videoBlobUrl;
        recordedVideo.hidden = false;

        downloadBtn.href = videoBlobUrl;
        downloadBtn.download = "CameraAI-TwinShot-Video.webm";
        downloadBtn.hidden = false;

        setStatus("اكتمل التسجيل. يمكنك مشاهدة الفيديو أو تنزيله.");

        if (recordingStream) {
          recordingStream.getTracks().forEach(track => track.stop());
          recordingStream = null;
        }

        stopBtn.disabled = true;
        recordBtn.disabled = !running;
      };

      recorder.onerror = event => {
        console.error(event);
        setStatus("حدث خطأ أثناء تسجيل الفيديو.");
      };

      recorder.start(1000);

      recordBtn.disabled = true;
      stopBtn.disabled = false;

      recordedVideo.hidden = true;
      downloadBtn.hidden = true;

      setStatus("جارٍ تسجيل الفيديو والصوت...");

    } catch (error) {
      console.error(error);
      setStatus(error.message || "تعذر بدء التسجيل.");
    }
  }

  function stopRecording() {
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      setStatus("جارٍ إنهاء التسجيل وتجهيز الملف...");
    }
  }

  previewBtn.addEventListener("click", startPreview);
  recordBtn.addEventListener("click", startRecording);
  stopBtn.addEventListener("click", stopRecording);

  modeInputs.forEach(input => {
    input.addEventListener("change", () => {
      if (!running) {
        setStatus(
          input.value === "single"
            ? "تم اختيار النمط الأول."
            : "تم اختيار النمط الثاني."
        );
      }
    });
  });

  window.addEventListener("pagehide", () => {
    running = false;

    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }

    stopAllStreams();
  });

})();
