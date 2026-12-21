/* Inspect MP4 track handlers before accepting a video download. */
(function (root) {
    'use strict';
    const LIMIT = 2 * 1024 * 1024;
    const name = (bytes, pos) => String.fromCharCode(...bytes.subarray(pos, pos + 4));
    const number = (bytes, pos) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(pos);

    function boxes(bytes, start, end) {
        const result = [];
        while (start + 8 <= end) {
            let size = number(bytes, start), header = 8;
            const type = name(bytes, start + 4);
            if (size === 1) {
                if (start + 16 > end || number(bytes, start + 8) !== 0) break;
                size = number(bytes, start + 12); header = 16;
            } else if (size === 0) size = end - start;
            if (size < header || start + size > end) break;
            result.push({ type, data: start + header, end: start + size });
            start += size;
        }
        return result;
    }

    function inspect(bytes, scan = false) {
        if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
        let moov = boxes(bytes, 0, bytes.length).find(b => b.type === 'moov');
        if (!moov && scan) {
            for (let i = 4; i + 4 <= bytes.length; i++) {
                if (bytes[i] !== 0x6d || bytes[i + 1] !== 0x6f || bytes[i + 2] !== 0x6f || bytes[i + 3] !== 0x76) continue;
                const candidate = boxes(bytes, i - 4, bytes.length)[0];
                if (candidate?.type === 'moov') { moov = candidate; break; }
            }
        }
        if (!moov) return null;
        const children = b => boxes(bytes, b.data, b.end);
        const contents = children(moov);
        if (!contents.some(b => b.type === 'mvhd')) return null;
        const tracks = [];
        for (const trak of contents.filter(b => b.type === 'trak')) {
            const parts = children(trak), tkhd = parts.find(b => b.type === 'tkhd'), mdia = parts.find(b => b.type === 'mdia');
            const media = mdia ? children(mdia) : [];
            const hdlr = media.find(b => b.type === 'hdlr');
            if (!tkhd || !hdlr || hdlr.data + 12 > hdlr.end) continue;
            const idPos = tkhd.data + (bytes[tkhd.data] === 1 ? 20 : 12);
            if (idPos + 4 > tkhd.end) continue;
            const minf = media.find(b => b.type === 'minf');
            const stbl = minf && children(minf).find(b => b.type === 'stbl');
            const sizes = stbl && children(stbl).find(b => b.type === 'stsz' || b.type === 'stz2');
            const samples = sizes && sizes.data + 12 <= sizes.end ? number(bytes, sizes.data + 8) : 0;
            const stsd = stbl && children(stbl).find(b => b.type === 'stsd');
            const codec = stsd && stsd.data + 16 <= stsd.end && number(bytes, stsd.data + 4) > 0 ? name(bytes, stsd.data + 12) : null;
            tracks.push({ id: number(bytes, idPos), type: name(bytes, hdlr.data + 8), samples, codec });
        }
        return tracks.length ? tracks : null;
    }

    function hasMediaData(bytes) {
        let pos = 0;
        while (pos + 8 <= bytes.length) {
            let size = number(bytes, pos), header = 8;
            const type = name(bytes, pos + 4);
            if (size === 1) {
                if (pos + 16 > bytes.length || number(bytes, pos + 8) !== 0) return false;
                size = number(bytes, pos + 12); header = 16;
            } else if (size === 0) size = bytes.length - pos;
            if (size < header) return false;
            if (type === 'mdat') return size > header && pos + header < bytes.length;
            pos += size;
        }
        return false;
    }

    function verifiedTracks(tracks, bytes) {
        if (!tracks || !hasMediaData(bytes)) return null;
        const top = boxes(bytes, 0, bytes.length), fragmentSamples = new Set();
        for (const moof of top.filter(b => b.type === 'moof')) {
            for (const traf of boxes(bytes, moof.data, moof.end).filter(b => b.type === 'traf')) {
                const parts = boxes(bytes, traf.data, traf.end), tfhd = parts.find(b => b.type === 'tfhd');
                if (tfhd && tfhd.data + 8 <= tfhd.end && parts.some(b => b.type === 'trun' && b.data + 8 <= b.end && number(bytes, b.data + 4) > 0)) {
                    fragmentSamples.add(number(bytes, tfhd.data + 4));
                }
            }
        }
        return tracks.filter(track => track.type !== 'vide' || track.samples > 0 || fragmentSamples.has(track.id));
    }

    async function probe(url, fetcher = fetch) {
        async function range(value) {
            const response = await fetcher(url, { headers: { Range: value }, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000) });
            if (!response.ok || !response.body) throw new Error('MP4 inspection failed');
            const reader = response.body.getReader(), chunks = [];
            let length = 0;
            try {
                while (length < LIMIT) {
                    const { value: chunk, done } = await reader.read();
                    if (done) break;
                    const part = chunk.subarray(0, LIMIT - length);
                    chunks.push(part); length += part.length;
                }
            } finally { await reader.cancel().catch(() => {}); }
            const bytes = new Uint8Array(length);
            let pos = 0; for (const chunk of chunks) { bytes.set(chunk, pos); pos += chunk.length; }
            return { bytes, partial: response.status === 206 };
        }
        try {
            const head = await range('bytes=0-' + (LIMIT - 1));
            const tracks = inspect(head.bytes);
            if (tracks) return verifiedTracks(tracks, head.bytes);
            if (!head.partial) return null;
            const tail = await range('bytes=-' + LIMIT);
            return tail.partial ? verifiedTracks(inspect(tail.bytes, true), head.bytes) : null;
        } catch (_) { return null; }
    }

    const api = { inspect, probe };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.XMP4Tracks = api;
})(globalThis);
