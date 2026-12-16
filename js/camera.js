/* Camera engine - Phase 1 */
window.TwinCamera = (() => {
  let stream = null;
  let facingMode = "environment";
  const video = () => document.getElementById("cameraPreview");

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("المتصفح لا يدعم الوصول إلى الكاميرا. استخدم HTTPS أو localhost.");
    }
    stop();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    });
    const element = video();
    element.srcObject = stream;
    await element.play();
    return stream;
  }

  function stop() {
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    const element = video();
    if (element) element.srcObject = null;
  }

  async function switchCamera() {
    facingMode = facingMode === "environment" ? "user" : "environment";
    return start();
  }

  function isRunning() {
    return Boolean(stream && stream.getVideoTracks().some(track => track.readyState === "live"));
  }

  function getVideo() { return video(); }
  function getFacingMode() { return facingMode; }

  return { start, stop, switchCamera, isRunning, getVideo, getFacingMode };
})();
