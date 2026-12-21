'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/content/video-capture.js'), 'utf8');

function fixture() {
    const track = { stopped: false, stop() { this.stopped = true; } };
    const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
    const video = new EventTarget();
    Object.assign(video, { duration: 1, currentTime: 0, paused: true, loop: true, playbackRate: 1.5,
        seekable: { length: 1, start: () => 0 }, captureStream: () => stream,
        play() {
            this.paused = false;
            this.endTimer = setTimeout(() => { this.ended = true; this.dispatchEvent(new Event('ended')); }, 25);
            return Promise.resolve();
        },
        pause() { this.paused = true; clearTimeout(this.endTimer); }
    });
    class Recorder {
        static isTypeSupported() { return true; }
        constructor() { this.state = 'inactive'; }
        start() { this.state = 'recording'; }
        stop() {
            this.state = 'inactive';
            this.ondataavailable({ data: new Blob(['video']) });
            this.onstop();
        }
    }
    const context = vm.createContext({ MediaRecorder: Recorder, Blob, AbortController, setTimeout, clearTimeout });
    vm.runInContext(source, context);
    return { video, track, record: context.XVideoCapture.record };
}

test('recording returns WebM and restores playback state and tracks', async () => {
    const { video, track, record } = fixture();
    const blob = await record(video);
    assert.equal(blob.type, 'video/webm');
    assert.ok(blob.size > 0);
    assert.equal(video.paused, true);
    assert.equal(video.loop, true);
    assert.equal(video.playbackRate, 1.5);
    assert.equal(track.stopped, true);
});

test('cancelling stops capture and restores playback state', async () => {
    const { video, track, record } = fixture();
    const controller = new AbortController();
    const result = record(video, controller.signal);
    setTimeout(() => controller.abort(), 5);
    await assert.rejects(result);
    assert.equal(video.paused, true);
    assert.equal(video.loop, true);
    assert.equal(video.playbackRate, 1.5);
    assert.equal(track.stopped, true);
});

test('live or unavailable videos are not recorded', async () => {
    const { video, track, record } = fixture();
    video.duration = Infinity;
    await assert.rejects(record(video), /unavailable/);
    assert.equal(track.stopped, false);
});

test('read a complete blob without playing the video', async () => {
    const blob = new Blob([new Uint8Array([0, 0, 0, 20, 102, 116, 121, 112]), 'video']);
    const context = vm.createContext({ Blob, AbortSignal, fetch: async () => ({ ok: true, blob: async () => blob }) });
    vm.runInContext(source, context);
    const result = await context.XVideoCapture.readBlob({ src: 'blob:https://x.com/example' });
    assert.equal(result.extension, 'mp4');
    assert.equal(result.blob, blob);
    assert.equal(await context.XVideoCapture.readBlob({ src: 'https://video.twimg.com/a.mp4' }), null);
});
