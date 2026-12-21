'use strict';
function box(type, ...parts) {
    const body = Buffer.concat(parts), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(out.length); out.write(type, 4, 'ascii'); body.copy(out, 8); return out;
}
function build(types, samples) {
    const tracks = types.map((type, index) => {
        const tkhd = Buffer.alloc(24); tkhd.writeUInt32BE(index + 1, 12);
        const hdlr = Buffer.alloc(12); hdlr.write(type, 8, 'ascii');
        const stsz = Buffer.alloc(12); stsz.writeUInt32BE(samples, 8);
        return box('trak', box('tkhd', tkhd), box('mdia', box('hdlr', hdlr), box('minf', box('stbl', box('stsz', stsz)))));
    });
    return Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', box('mvhd', Buffer.alloc(16)), ...tracks)]);
}
function init(...types) { return build(types, 0); }
function media(...types) { return Buffer.concat([build(types, 1), box('mdat', Buffer.from([1, 2, 3, 4]))]); }
module.exports = { box, init, media };
