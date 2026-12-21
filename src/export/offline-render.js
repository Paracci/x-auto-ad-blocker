/* Render and encode frames as fast as the browser can process them. */
(function (root) {
    'use strict';
    const FPS = 30, RATE = 48000;
    function check(cancelled) { if (cancelled()) throw new DOMException('Export cancelled', 'AbortError'); }

    // Each cycle is monotonic so the decoder can reuse its pipeline.
    function frameTimes(first, length, startFrame, count, fps = FPS) {
        if (!Number.isFinite(length) || length <= 0 || !Number.isInteger(startFrame) || startFrame < 0) throw new Error('Invalid video duration');
        const cycle = Math.floor((startFrame / fps) / length);
        const times = [];
        for (let frame = startFrame; frame < count && Math.floor((frame / fps) / length) === cycle; frame++) {
            times.push(first + Math.max(0, frame / fps - cycle * length));
        }
        return times;
    }

    function pageVideos(page) {
        const videos = new Set();
        for (const fragment of page.fragments) {
            for (const unit of fragment.units) {
                if (unit.type !== 'media') continue;
                for (const cell of unit.cells) {
                    const video = fragment.media[cell.index]?.video;
                    if (video) videos.add(video);
                }
            }
        }
        return [...videos];
    }

    async function* framesFor(track, first, length, count, cancelled) {
        const sink = new StudioCodecs.CanvasSink(track, { width: Math.min(1080, await track.getDisplayWidth()), poolSize: 1 });
        for (let frame = 0; frame < count;) {
            check(cancelled);
            const times = frameTimes(first, length, frame, count);
            if (!times.length) throw new Error('Invalid video duration');
            const endFrame = frame + times.length;
            for await (const sample of sink.canvasesAtTimestamps(times)) {
                check(cancelled); frame++;
                yield sample?.canvas || null;
            }
            if (frame !== endFrame) throw new Error('Incomplete video frames');
        }
    }

    async function mixAudio(tracks, duration, cancelled) {
        const audible = tracks.filter(t => t.audio);
        if (!audible.length) return null;
        const mix = new OfflineAudioContext(2, Math.ceil(duration * RATE), RATE);
        for (const track of audible) {
            check(cancelled);
            const length = Math.min(track.length, duration);
            const clip = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * RATE)), RATE);
            const sink = new StudioCodecs.AudioBufferSink(track.audio);
            for await (const { buffer, timestamp } of sink.buffers(track.first, track.first + length)) {
                check(cancelled);
                const offset = timestamp - track.first;
                if (offset >= length || offset + buffer.duration <= 0) continue;
                const node = clip.createBufferSource(); node.buffer = buffer; node.connect(clip.destination);
                node.start(Math.max(0, offset), Math.max(0, -offset));
            }
            const node = mix.createBufferSource(), gain = mix.createGain();
            node.buffer = await clip.startRendering(); node.loop = track.length < duration; node.loopEnd = node.buffer.duration;
            gain.gain.value = 1 / audible.length; node.connect(gain); gain.connect(mix.destination); node.start();
        }
        check(cancelled);
        return mix.startRendering();
    }

    async function formatFor(width, height, audio) {
        const quality = new StudioCodecs.Quality({ bitrate: 6000000 }), audioQuality = new StudioCodecs.Quality({ bitrate: 128000 });
        for (const format of [
            { video: 'avc', audio: 'aac', extension: 'mp4', Format: StudioCodecs.Mp4OutputFormat },
            { video: 'vp9', audio: 'opus', extension: 'webm', Format: StudioCodecs.WebMOutputFormat },
            { video: 'vp8', audio: 'opus', extension: 'webm', Format: StudioCodecs.WebMOutputFormat }
        ]) {
            if (await StudioCodecs.canEncodeVideo(format.video, { width, height, frameRate: FPS, quality }) &&
                (!audio || await StudioCodecs.canEncodeAudio(format.audio, { numberOfChannels: 2, sampleRate: RATE, quality: audioQuality }))) {
                return { ...format, quality, audioQuality };
            }
        }
        throw new Error('Offline encoders unavailable');
    }

    async function render({ page, assets, options, blobs, duration, cancelled, progress }) {
        if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') throw new Error('WebCodecs unavailable');
        const videos = pageVideos(page);
        const canvas = document.createElement('canvas');
        XPostRenderer.render(canvas, page, assets, options, true);
        const tracks = [], inputs = [], iterators = [];
        let output, audioTask;
        try {
            for (const video of videos) {
                check(cancelled);
                const blob = blobs.get(video);
                if (!blob) throw new Error('Video source unavailable');
                const input = new StudioCodecs.Input({ source: new StudioCodecs.BlobSource(blob), formats: StudioCodecs.ALL_FORMATS });
                inputs.push(input);
                const track = await input.getPrimaryVideoTrack();
                if (!track) throw new Error('Video track unavailable');
                const first = await track.getFirstTimestamp(), end = await track.computeDuration();
                if (!Number.isFinite(end - first) || end <= first) throw new Error('Invalid video duration');
                tracks.push({ video, track, first, length: end - first, audio: options.audio ? await input.getPrimaryAudioTrack() : null });
            }
            const audio = options.audio ? await mixAudio(tracks, duration, cancelled) : null;
            const format = await formatFor(canvas.width, canvas.height, Boolean(audio));
            const target = new StudioCodecs.BufferTarget();
            output = new StudioCodecs.Output({ format: new format.Format(), target });
            const source = new StudioCodecs.CanvasSource(canvas, { codec: format.video, quality: format.quality });
            output.addVideoTrack(source, { frameRate: FPS });
            const audioSource = audio ? new StudioCodecs.AudioBufferSource({ codec: format.audio, quality: format.audioQuality }) : null;
            if (audioSource) output.addAudioTrack(audioSource);
            await output.start();
            if (audioSource) { audioTask = audioSource.add(audio); audioTask.catch(() => {}); }
            const count = Math.ceil(duration * FPS);
            for (const track of tracks) iterators.push(framesFor(track.track, track.first, track.length, count, cancelled));
            for (let i = 0; i < count; i++) {
                check(cancelled);
                const frames = new Map();
                for (let j = 0; j < tracks.length; j++) {
                    const sample = await iterators[j].next();
                    frames.set(tracks[j].video, sample.value || null);
                }
                XPostRenderer.render(canvas, page, assets, options, true, frames);
                await source.add(i / FPS, Math.min(1 / FPS, duration - i / FPS));
                if (i % 12 === 0 || i === count - 1) {
                    progress(i + 1, count);
                    await new Promise(resolve => setTimeout(resolve, 0));
                }
            }
            if (audioTask) await audioTask;
            check(cancelled);
            await output.finalize();
            return { blob: new Blob([target.buffer], { type: `video/${format.extension}` }), extension: format.extension };
        } finally {
            if (output && output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
            for (const iterator of iterators) await iterator.return().catch(() => {});
            for (const input of inputs) input.dispose();
        }
    }

    const api = { frameTimes, pageVideos, render };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XOfflineExport = api;
})(globalThis);
