/* Record an already visible, finite video when X exposes only a blob URL. */
(function (root) {
    'use strict';

    async function readBlob(video) {
        const url = [video.currentSrc, video.src].find(src => src?.startsWith('blob:'));
        if (!url) return null;
        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
            if (!response.ok) return null;
            const blob = await response.blob();
            const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
            const mp4 = String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp';
            const webm = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
            return mp4 || webm ? { blob, extension: mp4 ? 'mp4' : 'webm' } : null;
        } catch (_) { return null; }
    }

    function untilCancelled(promise, signal) {
        if (!signal) return promise;
        if (signal.aborted) return Promise.reject(signal.reason);
        return new Promise((resolve, reject) => {
            const abort = () => reject(signal.reason);
            signal.addEventListener('abort', abort, { once: true });
            const finish = callback => value => { signal.removeEventListener('abort', abort); callback(value); };
            promise.then(finish(resolve), finish(reject));
        });
    }

    async function record(video, signal) {
        if (typeof MediaRecorder === 'undefined' || typeof video?.captureStream !== 'function' ||
            !Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Video capture unavailable');

        const original = { time: video.currentTime, paused: video.paused, loop: video.loop, rate: video.playbackRate };
        const events = new AbortController();
        let stream, recorder, timer;
        try {
            video.pause();
            video.loop = false;
            video.playbackRate = 1;
            const start = video.seekable.length ? video.seekable.start(0) : 0;
            if (Math.abs(video.currentTime - start) > 0.05) {
                await untilCancelled(new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(new Error('Video seek timed out')), 10000);
                    video.addEventListener('seeked', resolve, { once: true, signal: events.signal });
                    video.addEventListener('error', () => reject(new Error('Video failed')), { once: true, signal: events.signal });
                    video.currentTime = start;
                }), signal);
                clearTimeout(timer);
            }
            stream = video.captureStream();
            await untilCancelled(Promise.race([video.play(), new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('Video playback timed out')), 10000);
            })]), signal);
            clearTimeout(timer);
            if (!stream.getVideoTracks().length) {
                await untilCancelled(new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(new Error('Video track unavailable')), 5000);
                    stream.addEventListener('addtrack', resolve, { once: true, signal: events.signal });
                    if (stream.getVideoTracks().length) resolve();
                }), signal);
                clearTimeout(timer);
            }
            if (!stream.getVideoTracks().length) throw new Error('Video track unavailable');
            const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm']
                .find(type => MediaRecorder.isTypeSupported(type));
            if (!mimeType) throw new Error('WebM recording unavailable');
            recorder = new MediaRecorder(stream, { mimeType });
            return await new Promise((resolve, reject) => {
                const chunks = [];
                const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
                const fail = () => { reject(new Error('Video recording failed')); stop(); };
                recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
                recorder.onerror = fail;
                recorder.onstop = () => {
                    const blob = new Blob(chunks, { type: 'video/webm' });
                    blob.size ? resolve(blob) : reject(new Error('Empty video recording'));
                };
                video.addEventListener('ended', stop, { once: true, signal: events.signal });
                video.addEventListener('error', fail, { once: true, signal: events.signal });
                signal?.addEventListener('abort', fail, { once: true, signal: events.signal });
                timer = setTimeout(fail, Math.ceil((video.duration - start + 20) * 1000));
                recorder.start(1000);
                if (signal?.aborted) fail();
                if (video.ended) stop();
            });
        } finally {
            clearTimeout(timer);
            events.abort();
            if (recorder && recorder.state !== 'inactive') recorder.stop();
            stream?.getTracks().forEach(track => track.stop());
            video.pause();
            video.loop = original.loop;
            video.playbackRate = original.rate;
            try { video.currentTime = original.time; } catch (_) { }
            if (!original.paused) void video.play().catch(() => {});
        }
    }

    root.XVideoCapture = { readBlob, record };
})(globalThis);
