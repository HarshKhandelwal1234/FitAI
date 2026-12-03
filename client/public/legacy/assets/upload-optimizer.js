(() => {
  const maxEncodedImageBytes = 2.8 * 1024 * 1024;

  function showUploadError(input, message) {
    const card = input.closest(".meal-upload-card");
    if (!card) return;
    let notice = card.querySelector("[data-upload-error]");
    if (!notice) {
      notice = document.createElement("p");
      notice.className = "error-message";
      notice.dataset.uploadError = "true";
      notice.setAttribute("role", "alert");
      card.prepend(notice);
    }
    notice.textContent = message;
  }

  async function optimizeImage(file) {
    const bitmap = await createImageBitmap(file);
    try {
      let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const qualities = [0.82, 0.74, 0.66, 0.58];
      for (const quality of qualities) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image compression is not available in this browser.");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (!blob) throw new Error("We couldn't prepare this photo. Please try another image.");
        if (blob.size <= maxEncodedImageBytes) {
          return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
            type: "image/jpeg",
            lastModified: Date.now(),
          });
        }
        scale *= 0.8;
      }
    } finally {
      bitmap.close();
    }
    throw new Error("This photo is too large to analyze. Please choose a smaller image.");
  }

  document.addEventListener("change", async (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== "file" || !input.accept.includes("image/")) return;
    if (input.dataset.fitaiResubmit === "true") {
      delete input.dataset.fitaiResubmit;
      return;
    }
    const file = input.files?.[0];
    if (!file || file.size <= maxEncodedImageBytes) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    const notice = input.closest(".meal-upload-card")?.querySelector("[data-upload-error]");
    if (notice) notice.remove();

    try {
      const optimized = await optimizeImage(file);
      const transfer = new DataTransfer();
      transfer.items.add(optimized);
      input.files = transfer.files;
      input.dataset.fitaiResubmit = "true";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (error) {
      showUploadError(input, error.message);
    }
  }, true);
})();
