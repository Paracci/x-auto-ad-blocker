'use strict';
document.getElementById('run').onclick = async () => {
    const result = document.getElementById('result'); result.textContent = 'Generating source';
    try {
        const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 180;
        const ctx = canvas.getContext('2d'), target = new StudioCodecs.BufferTarget();
        const output = new StudioCodecs.Output({ format: new StudioCodecs.WebMOutputFormat(), target });
        const video = new StudioCodecs.CanvasSource(canvas, { codec: 'vp8', quality: new StudioCodecs.Quality({ bitrate: 500000 }) });
        const audio = new StudioCodecs.AudioBufferSource({ codec: 'opus', quality: new StudioCodecs.Quality({ bitrate: 96000 }) });
        output.addVideoTrack(video); output.addAudioTrack(audio); await output.start();
        const buffer = new AudioBuffer({ numberOfChannels: 2, length: 48000, sampleRate: 48000 });
        for (let c = 0; c < 2; c++) {
            const samples = buffer.getChannelData(c);
            for (let i = 0; i < samples.length; i++) samples[i] = 0.1 * Math.sin(i * 2 * Math.PI * 440 / 48000);
        }
        const audioDone = audio.add(buffer);
        for (let i = 0; i < 30; i++) {
            ctx.fillStyle = i % 2 ? '#1d9bf0' : '#e85'; ctx.fillRect(0, 0, 320, 180);
            await video.add(i / 30, 1 / 30);
        }
        await audioDone; await output.finalize();
        const source = {}, blobs = new WeakMap([[source, new Blob([target.buffer], { type: 'video/webm' })]]);
        const assets = new Map([['1000:0', { video: source, width: 320, height: 180 }]]);
        const logo = document.createElement('canvas'); logo.width = 100; logo.height = 50;
        const logoCtx = logo.getContext('2d'); logoCtx.fillStyle = '#ff00ff'; logoCtx.fillRect(0, 0, 100, 50);
        const options = { theme: 'dark', maxHeight: 1080, media: true, stats: true, source: true, audio: true,
            watermark: { image: logo, size: 20, opacity: 100, position: XWatermark.preset(0) } };
        const post = { id: '1000', name: 'Test', handle: '@test', text: 'Offline export', url: 'https://x.com/test/status/1000',
            media: [{ type: 'video', width: 320, height: 180 }] };
        const page = XPostRenderer.layout([post], assets, options)[0];
        const sampleY = page.fragments[0].y + 94 + 40 + 100;
        const start = performance.now();
        const rendered = await XOfflineExport.render({ page, assets, options, blobs,
            duration: 4, cancelled: () => false, progress: (n, total) => { result.textContent = `Encoding ${n}/${total}`; } });
        const elapsed = (performance.now() - start) / 1000;
        const input = new StudioCodecs.Input({ source: new StudioCodecs.BlobSource(rendered.blob), formats: StudioCodecs.ALL_FORMATS });
        const videoTrack = await input.getPrimaryVideoTrack(), audioTrack = await input.getPrimaryAudioTrack();
        const duration = await input.computeDuration(), colors = new Set(); let watermark = false;
        if (videoTrack) {
            const sink = new StudioCodecs.CanvasSink(videoTrack);
            for (const time of [0.01, 0.04, 0.08, 0.12]) {
                const frame = await sink.getCanvas(time), pixels = frame?.canvas.getContext('2d').getImageData(200, sampleY, 1, 1).data;
                if (pixels) colors.add(pixels[0] > pixels[2] ? 'warm' : 'cool');
            }
            const frame = await sink.getCanvas(0.2), canvas = frame.canvas;
            const rect = XWatermark.geometry(canvas.width, canvas.height, 100, 50, 20, options.watermark.position);
            const pixel = canvas.getContext('2d').getImageData(Math.round(rect.x + rect.width / 2), Math.round(rect.y + rect.height / 2), 1, 1).data;
            watermark = pixel[0] > 150 && pixel[2] > 150 && pixel[1] < 100;
        }
        const sound = audioTrack && await new StudioCodecs.AudioBufferSink(audioTrack).getBuffer(0.2);
        const audible = Boolean(sound?.buffer.getChannelData(0).some(x => Math.abs(x) > 0.01));
        input.dispose();
        result.textContent = `${colors.size > 1 && audible && watermark && duration >= 3.9 ? 'PASS' : 'FAIL'} · ${rendered.extension} · motion ${colors.size > 1} · audio ${audible} · watermark ${watermark} · ${duration.toFixed(2)}s output · ${elapsed.toFixed(2)}s processing`;
    } catch (error) { result.textContent = 'FAIL · ' + error.message; }
};
