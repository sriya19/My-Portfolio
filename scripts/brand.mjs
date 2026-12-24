// Builds favicon.ico and the Apple touch icon from assets/img/favicon.svg.
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';

const svg = await readFile('assets/img/favicon.svg');
await sharp(svg, { density: 300 }).resize(180, 180).png().toFile('assets/img/apple-touch-icon.png');
const png32 = await sharp(svg, { density: 300 }).resize(32, 32).png().toBuffer();

// An .ico file can simply wrap one PNG image.
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6); header.writeUInt8(32, 7); header.writeUInt8(0, 8); header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
header.writeUInt32LE(png32.length, 14); header.writeUInt32LE(22, 18);
await writeFile('favicon.ico', Buffer.concat([header, png32]));
console.log('favicon.ico and apple-touch-icon.png written');
