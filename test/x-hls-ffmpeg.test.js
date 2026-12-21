'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { assemble } = require('../src/offscreen/x-hls');
const { probe } = require('../src/shared/mp4-tracks');

test('fragmented HLS audio and video assemble into a decodable MP4', async t => {
    const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 10000 });
    const probeTool = spawnSync('ffprobe', ['-version'], { encoding: 'utf8', timeout: 10000 });
    if (encoders.status !== 0 || probeTool.status !== 0 || !encoders.stdout.includes('libx264') || !encoders.stdout.includes(' aac ')) {
        t.skip('Optional FFmpeg and H.264/AAC encoders unavailable'); return;
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'x-hls-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
    function run(binary, args) {
        const result = spawnSync(binary, args, { cwd: dir, encoding: 'utf8', timeout: 60000 });
        if (result.status !== 0) throw new Error(`${binary}: ${result.stderr}`);
        return result.stdout;
    }
    const common = ['-hide_banner', '-loglevel', 'error', '-y'];
    run('ffmpeg', [...common, '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=24', '-t', '2', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '24', '-sc_threshold', '0', '-f', 'hls', '-hls_time', '1', '-hls_segment_type', 'fmp4', '-hls_fmp4_init_filename', 'vi.mp4', '-hls_segment_filename', 'v%d.m4s', 'v.m3u8']);
    run('ffmpeg', [...common, '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '2', '-c:a', 'aac', '-f', 'hls', '-hls_time', '1', '-hls_segment_type', 'fmp4', '-hls_fmp4_init_filename', 'ai.mp4', '-hls_segment_filename', 'a%d.m4s', 'a.m3u8']);
    const master = '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="main",DEFAULT=YES,URI="a.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="audio"\nv.m3u8';
    await assert.rejects(assemble('https://video.twimg.com/ext_tw_video/123/pu/a.m3u8', async url =>
        new Response(fs.readFileSync(path.join(dir, path.basename(new URL(url).pathname))))), /Missing vide track/);
    const output = await assemble('https://video.twimg.com/ext_tw_video/123/pu/master.m3u8', async url =>
        new Response(url.endsWith('/master.m3u8') ? master : fs.readFileSync(path.join(dir, path.basename(new URL(url).pathname)))));
    fs.writeFileSync(path.join(dir, 'merged.mp4'), output.data);
    const streams = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', 'merged.mp4'])).streams;
    assert.deepEqual(streams.map(s => s.codec_type).sort(), ['audio', 'video']);
    run('ffmpeg', ['-v', 'error', '-i', 'merged.mp4', '-f', 'null', '-']);
    const fragmented = await probe('unused', async () => new Response(output.data));
    assert.ok(fragmented.some(t => t.type === 'vide'));
    run('ffmpeg', [...common, '-i', 'merged.mp4', '-c', 'copy', '-movflags', '+faststart', 'flat.mp4']);
    const flat = await probe('unused', async () => new Response(fs.readFileSync(path.join(dir, 'flat.mp4'))));
    assert.ok(flat.some(t => t.type === 'vide' && t.samples > 0));
    run('ffmpeg', [...common, '-i', 'merged.mp4', '-vn', '-c', 'copy', 'audio.mp4']);
    const audio = await probe('unused', async () => new Response(fs.readFileSync(path.join(dir, 'audio.mp4'))));
    assert.ok(audio && !audio.some(t => t.type === 'vide'));
    run('ffmpeg', [...common, '-i', 'flat.mp4', '-c', 'copy', '-f', 'hls', '-hls_time', '1', '-hls_segment_filename', 'ts%d.ts', 'ts.m3u8']);
    const ts = await assemble('https://video.twimg.com/ext_tw_video/123/pu/ts.m3u8', async url =>
        new Response(fs.readFileSync(path.join(dir, path.basename(new URL(url).pathname)))));
    assert.equal(ts.extension, 'ts');
    fs.writeFileSync(path.join(dir, 'merged.ts'), ts.data);
    const tsStreams = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', 'merged.ts'])).streams;
    assert.deepEqual(tsStreams.map(s => s.codec_type).sort(), ['audio', 'video']);
});
