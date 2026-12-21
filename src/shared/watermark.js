/* Geometry shared by the editor and every export format. */
(function (root) {
    'use strict';
    const clamp = (n, min, max) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
    const position = p => ({ x: clamp(p?.x, 0, 1), y: clamp(p?.y, 0, 1) });
    const size = n => clamp(n, 5, 90);
    const opacity = n => clamp(n, 0, 100);
    const anchors = [0.04, 0.5, 0.96];
    function preset(index) {
        if (!Number.isInteger(index) || index < 0 || index > 8) throw new RangeError('Invalid placement');
        return { x: anchors[index % 3], y: anchors[Math.floor(index / 3)] };
    }
    function geometry(width, height, imageWidth, imageHeight, percent, point) {
        if (![width, height, imageWidth, imageHeight].every(n => Number.isFinite(n) && n > 0)) return null;
        const scale = Math.min(width * size(percent) / 100 / imageWidth, height / imageHeight);
        const w = imageWidth * scale, h = imageHeight * scale, p = position(point);
        return { x: (width - w) * p.x, y: (height - h) * p.y, width: w, height: h };
    }
    // Positions are fractions of the available space, so the whole image stays on the page.
    function positionAt(width, height, rect, x, y) {
        return { x: width > rect.width ? clamp(x / (width - rect.width), 0, 1) : 0,
            y: height > rect.height ? clamp(y / (height - rect.height), 0, 1) : 0 };
    }
    const api = { clamp, position, size, opacity, preset, geometry, positionAt };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XWatermark = api;
})(globalThis);
