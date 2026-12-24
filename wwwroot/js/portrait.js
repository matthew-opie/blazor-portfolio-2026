// A small CPU-only preview. Keep OpenCV and the ML models off the home page.
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export async function render(photo, canvas, mode) {
    if (!photo.complete || !photo.naturalWidth) await photo.decode();
    const size = mode === "Dither" ? 152 : 440;
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(photo, 0, 0, size, size);
    const image = context.getImageData(0, 0, size, size);
    const pixels = image.data;
    const gray = new Uint8Array(size * size);
    for (let i = 0; i < gray.length; i++) {
        const k = i * 4;
        gray[i] = 0.299 * pixels[k] + 0.587 * pixels[k + 1] + 0.114 * pixels[k + 2];
    }
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const i = y * size + x;
            let value = 0;
            if (mode === "Dither") {
                const threshold = bayer[(y % 4) * 4 + x % 4] * 16 + 8;
                value = gray[i] > threshold ? 1 : 0;
            } else if (x && y && x < size - 1 && y < size - 1) {
                const a = i - size;
                const b = i + size;
                const dx = gray[a+1] - gray[a-1] + 2 * (gray[i+1] - gray[i-1]) + gray[b+1] - gray[b-1];
                const dy = gray[b-1] - gray[a-1] + 2 * (gray[b] - gray[a]) + gray[b+1] - gray[a+1];
                value = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 175);
            }
            pixels[i * 4] = 7 + value * 137;
            pixels[i * 4 + 1] = 20 + value * 218;
            pixels[i * 4 + 2] = 33 + value * 185;
        }
    }
    context.putImageData(image, 0, 0);
}
