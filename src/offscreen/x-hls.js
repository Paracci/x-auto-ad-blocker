/* Assemble finite, unencrypted X HLS media without playing the video. */
(function (root, factory) {
    const common = typeof module !== 'undefined' && module.exports;
    const api = factory(common ? require('../shared/x-video-sources') : root.XVideoSources,
        common ? require('../shared/mp4-tracks') : root.XMP4Tracks);
    if (common) module.exports = api;
    else root.XHls = api;
})(globalThis, function (sources, mp4) {
    'use strict';
    const MAX_BYTES = 512 * 1024 * 1024;

    function attributes(line) {
        const result = {};
        for (const match of line.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)) {
            result[match[1]] = match[2].replace(/^"|"$/g, '');
        }
        return result;
    }

    function parsePlaylist(text) {
        const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (lines[0] !== '#EXTM3U') throw new Error('Invalid playlist');
        if (lines.some(s => /^#EXT-X-(?:SESSION-KEY|KEY):/.test(s) && attributes(s).METHOD !== 'NONE')) throw new Error('Encrypted streams are unsupported');
        if (lines.some(s => s.startsWith('#EXT-X-BYTERANGE:'))) throw new Error('Byte-range streams are unsupported');
        if (lines.includes('#EXT-X-DISCONTINUITY')) throw new Error('Discontinuous streams are unsupported');
        const variants = [], audio = [], segments = [];
        let init = null, duration = null;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.startsWith('#EXT-X-STREAM-INF:')) {
                if (!lines[i + 1] || lines[i + 1].startsWith('#')) throw new Error('Invalid variant');
                variants.push({ ...attributes(line), uri: lines[++i] });
            } else if (line.startsWith('#EXT-X-MEDIA:')) {
                const attr = attributes(line);
                if (attr.TYPE === 'AUDIO') audio.push(attr);
            } else if (line.startsWith('#EXT-X-MAP:')) {
                const attr = attributes(line);
                if (!attr.URI || attr.BYTERANGE || init && init !== attr.URI) throw new Error('Unsupported initialization segment');
                init = attr.URI;
            } else if (line.startsWith('#EXTINF:')) {
                duration = Number.parseFloat(line.slice(8));
                if (!Number.isFinite(duration) || duration <= 0) throw new Error('Invalid segment duration');
            } else if (!line.startsWith('#') && duration !== null) {
                segments.push({ uri: line, duration }); duration = null;
            }
        }
        const end = lines.includes('#EXT-X-ENDLIST');
        if (!variants.length && (!end || !segments.length || segments.length > 3000)) throw new Error('A finite playlist is required');
        return { variants, audio, segments, init };
    }

    function join(parts) {
        const size = parts.reduce((sum, part) => sum + part.byteLength, 0);
        if (size > MAX_BYTES) throw new Error('Video is too large');
        const out = new Uint8Array(size);
        let offset = 0;
        for (const part of parts) { out.set(part, offset); offset += part.byteLength; }
        return out;
    }

    const u32 = (b, p) => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(p);
    const put32 = (b, p, n) => new DataView(b.buffer, b.byteOffset, b.byteLength).setUint32(p, n);
    const nameAt = (b, p) => String.fromCharCode(...b.subarray(p, p + 4));
    function boxes(bytes, start = 0, end = bytes.length) {
        const out = [];
        while (start < end) {
            if (start + 8 > end) throw new Error('Invalid MP4 box');
            let size = u32(bytes, start), header = 8;
            const type = nameAt(bytes, start + 4);
            if (size === 1) {
                if (start + 16 > end || u32(bytes, start + 8) !== 0) throw new Error('MP4 box too large');
                size = u32(bytes, start + 12); header = 16;
            } else if (size === 0) size = end - start;
            if (size < header || start + size > end) throw new Error('Invalid MP4 box size');
            out.push({ type, start, data: start + header, end: start + size });
            start += size;
        }
        return out;
    }
    const children = (b, box) => boxes(b, box.data, box.end);
    const raw = (b, box) => b.slice(box.start, box.end);
    function box(type, parts) {
        const body = join(parts), out = new Uint8Array(body.length + 8);
        put32(out, 0, out.length);
        for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
        out.set(body, 8); return out;
    }
    function trackId(bytes, trak) {
        const tkhd = children(bytes, trak).find(b => b.type === 'tkhd');
        if (!tkhd) throw new Error('Missing track header');
        const p = tkhd.data + (bytes[tkhd.data] === 1 ? 20 : 12);
        return { id: u32(bytes, p), offset: p - trak.start };
    }
    function mergeInit(video, audio) {
        const vtop = boxes(video), atop = boxes(audio);
        const vm = vtop.find(b => b.type === 'moov'), am = atop.find(b => b.type === 'moov');
        if (!vm || !am) throw new Error('Missing MP4 initialization');
        const vc = children(video, vm), ac = children(audio, am);
        const used = new Set(vc.filter(b => b.type === 'trak').map(b => trackId(video, b).id));
        const ids = new Map(), tracks = [];
        for (const trak of ac.filter(b => b.type === 'trak')) {
            const { id, offset } = trackId(audio, trak);
            let next = 1; while (used.has(next)) next++;
            used.add(next); ids.set(id, next);
            const copy = raw(audio, trak); put32(copy, offset, next); tracks.push(copy);
        }
        const vext = vc.find(b => b.type === 'mvex'), aext = ac.find(b => b.type === 'mvex');
        if (!vext || !aext || !tracks.length) throw new Error('Fragmented MP4 required');
        const extra = children(audio, aext).filter(b => b.type === 'trex').map(b => {
            const id = u32(audio, b.data + 4), next = ids.get(id);
            if (!next) throw new Error('Unknown audio track');
            const copy = raw(audio, b); put32(copy, b.data + 4 - b.start, next); return copy;
        });
        const moov = box('moov', vc.flatMap(b => {
            if (b.type === 'mvex') return [...tracks, box('mvex', [...children(video, b).map(c => raw(video, c)), ...extra])];
            const copy = raw(video, b);
            if (b.type === 'mvhd') put32(copy, copy.length - 4, Math.max(...used) + 1);
            return [copy];
        }));
        const ftyp = vtop.find(b => b.type === 'ftyp');
        if (!ftyp) throw new Error('Missing MP4 file type');
        return { init: join([raw(video, ftyp), moov]), ids };
    }
    function fragments(bytes, ids, sequence) {
        const top = boxes(bytes), result = [];
        for (let i = 0; i < top.length; i++) {
            const moof = top[i];
            if (moof.type !== 'moof') continue;
            const mdat = top[++i];
            if (!mdat || mdat.type !== 'mdat') throw new Error('Unsupported MP4 fragment');
            const copy = bytes.slice(moof.start, mdat.end);
            const root = boxes(copy)[0];
            for (const child of children(copy, root)) {
                if (child.type === 'mfhd') put32(copy, child.data + 4, sequence.value++);
                if (child.type !== 'traf') continue;
                const tfhd = children(copy, child).find(b => b.type === 'tfhd');
                if (!tfhd || (u32(copy, tfhd.data) & 1)) throw new Error('Unsupported fragment offset');
                const id = u32(copy, tfhd.data + 4);
                if (ids) {
                    if (!ids.has(id)) throw new Error('Unknown fragment track');
                    put32(copy, tfhd.data + 4, ids.get(id));
                }
            }
            result.push(copy);
        }
        if (!result.length) throw new Error('Missing MP4 fragments');
        return result;
    }

    function mergeTracks(video, audio) {
        const merged = mergeInit(video.init, audio.init), sequence = { value: 1 };
        const parts = [merged.init], timed = [];
        for (const [track, ids] of [[video, null], [audio, merged.ids]]) {
            let time = 0;
            for (const segment of track.segments) {
                timed.push({ time, data: segment.data, ids }); time += segment.duration;
            }
        }
        timed.sort((a, b) => a.time - b.time);
        for (const part of timed) parts.push(...fragments(part.data, part.ids, sequence));
        return join(parts);
    }

    function validateInit(init, requiredType) {
        const top = boxes(init);
        if (!top.some(b => b.type === 'ftyp') || !top.some(b => b.type === 'moov') ||
            /pssh|encv|enca|sinf/.test(new TextDecoder('latin1').decode(init))) throw new Error('Unsupported MP4 initialization');
        const tracks = mp4.inspect(init);
        if (!tracks?.some(track => track.type === requiredType)) throw new Error(`Missing ${requiredType} track`);
        return tracks.filter(track => track.type === requiredType).map(track => track.id);
    }

    function validateSegments(segments, ids) {
        const expected = new Set(ids);
        for (const segment of segments) {
            const found = boxes(segment.data).filter(b => b.type === 'moof').some(moof =>
                children(segment.data, moof).filter(b => b.type === 'traf').some(traf => {
                    const parts = children(segment.data, traf), tfhd = parts.find(b => b.type === 'tfhd');
                    const samples = parts.filter(b => b.type === 'trun').some(b => u32(segment.data, b.data + 4) > 0);
                    return tfhd && samples && expected.has(u32(segment.data, tfhd.data + 4));
                }));
            if (!found) throw new Error('Missing media track in fragment');
        }
    }

    function tsHasVideo(bytes) {
        let pmt;
        for (let pos = 0; pos + 188 <= bytes.length && pos < 188 * 6000; pos += 188) {
            if (bytes[pos] !== 0x47) return false;
            if (!(bytes[pos + 1] & 0x40)) continue;
            const pid = ((bytes[pos + 1] & 0x1f) << 8) | bytes[pos + 2];
            const mode = (bytes[pos + 3] >> 4) & 3;
            if (!(mode & 1)) continue;
            let p = pos + 4;
            if (mode & 2) p += 1 + bytes[p];
            if (p >= pos + 188) continue;
            p += 1 + bytes[p];
            if (p + 12 > pos + 188) continue;
            const end = p + 3 + (((bytes[p + 1] & 15) << 8) | bytes[p + 2]) - 4;
            if (end > pos + 188) continue;
            if (pid === 0 && bytes[p] === 0) {
                for (let i = p + 8; i + 4 <= end; i += 4) {
                    if (bytes[i] || bytes[i + 1]) { pmt = ((bytes[i + 2] & 31) << 8) | bytes[i + 3]; break; }
                }
            } else if (pid === pmt && bytes[p] === 2) {
                const infoLength = ((bytes[p + 10] & 15) << 8) | bytes[p + 11];
                for (let i = p + 12 + infoLength; i + 5 <= end;) {
                    if ([0x01, 0x02, 0x10, 0x1b, 0x24].includes(bytes[i])) return true;
                    i += 5 + (((bytes[i + 3] & 15) << 8) | bytes[i + 4]);
                }
            }
        }
        return false;
    }

    async function assemble(url, fetcher = fetch, limit = MAX_BYTES) {
        limit = Math.min(MAX_BYTES, Number.isFinite(limit) && limit > 0 ? limit : MAX_BYTES);
        const key = sources.mediaKey(url);
        if (!key || !sources.videoURL(url, key)) throw new Error('Invalid video URL');
        let total = 0;
        function resource(path, base) {
            const resolved = new URL(path, base).href;
            if (sources.mediaKey(resolved) !== key) throw new Error('Unexpected video resource');
            return resolved;
        }
        async function read(path) {
            const response = await fetcher(path, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30000) });
            if (!response.ok) throw new Error('Video resource unavailable');
            const size = Number(response.headers?.get('content-length')) || 0;
            if (total + size > limit) throw new Error('Video is too large');
            const data = new Uint8Array(await response.arrayBuffer());
            total += data.byteLength;
            if (total > limit) throw new Error('Video is too large');
            return data;
        }
        async function playlist(path, depth = 0) {
            if (depth > 3) throw new Error('Too many playlists');
            const parsed = parsePlaylist(new TextDecoder().decode(await read(path)));
            if (!parsed.variants.length) return { parsed, path };
            const videoVariants = parsed.variants.filter(v => {
                if (v.RESOLUTION) return true;
                if (!v.CODECS) return true;
                return v.CODECS.split(',').some(codec => /^(?:avc[13]|hev1|hvc1|av01|vp0[89]|mp4v|theora)(?:\.|$)/i.test(codec.trim()));
            });
            const avc = v => /(?:^|[,\s])avc[13](?:\.|,|$)/i.test(v.CODECS || '');
            const best = videoVariants.sort((a, b) => Number(avc(b)) - Number(avc(a)) || Number(Boolean(b.RESOLUTION)) - Number(Boolean(a.RESOLUTION)) ||
                Number(b.BANDWIDTH || 0) - Number(a.BANDWIDTH || 0))[0];
            if (!best) throw new Error('No video rendition available');
            const video = await playlist(resource(best.uri, path), depth + 1);
            const group = best.AUDIO ? parsed.audio.filter(a => a['GROUP-ID'] === best.AUDIO && a.URI) : [];
            if (group.length) {
                const selected = group.find(a => a.DEFAULT === 'YES') || group[0];
                video.audio = await playlist(resource(selected.URI, path), depth + 1);
            } else if (best.AUDIO && !parsed.audio.some(a => a['GROUP-ID'] === best.AUDIO && !a.URI)) {
                throw new Error('Audio rendition unavailable');
            }
            return video;
        }
        async function load({ parsed, path }) {
            const init = parsed.init ? await read(resource(parsed.init, path)) : null;
            const segments = new Array(parsed.segments.length);
            let index = 0;
            async function worker() {
                while (index < segments.length) {
                    const i = index++, segment = parsed.segments[i];
                    segments[i] = { duration: segment.duration, data: await read(resource(segment.uri, path)) };
                }
            }
            await Promise.all(Array.from({ length: Math.min(6, segments.length) }, worker));
            return { init, segments };
        }
        const result = await playlist(url);
        const [video, audio] = await Promise.all([load(result), result.audio ? load(result.audio) : null]);
        if (audio) {
            if (!video.init || !audio.init) throw new Error('Separate audio requires fragmented MP4');
            validateSegments(video.segments, validateInit(video.init, 'vide'));
            validateSegments(audio.segments, validateInit(audio.init, 'soun'));
            return { data: mergeTracks(video, audio), extension: 'mp4', mime: 'video/mp4' };
        }
        if (video.init) {
            validateSegments(video.segments, validateInit(video.init, 'vide'));
            return { data: join([video.init, ...video.segments.map(s => s.data)]), extension: 'mp4', mime: 'video/mp4' };
        }
        if (!video.segments.every(s => s.data[0] === 0x47)) throw new Error('Unsupported segment format');
        if (!tsHasVideo(video.segments[0].data)) throw new Error('Missing video stream');
        return { data: join(video.segments.map(s => s.data)), extension: 'ts', mime: 'video/mp2t' };
    }
    return { parsePlaylist, mergeTracks, assemble };
});
