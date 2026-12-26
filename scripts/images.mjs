// Converts source images to AVIF and WebP at the sizes the page shows.
// Sources live in /src/img and are not linked from any page. Run with: npm run images
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

await mkdir('assets/img', { recursive: true });

const jobs = [
  // Intro still: the wide avatar shot, cropped to a steady medium frame.
  { src: 'src/img/avatar-wide.png', out: 'intro-poster', crop: { left: 96, top: 330, width: 640, height: 800 }, widths: [320, 640] },
  // Portrait for the About section.
  { src: 'src/img/profile.jpg', out: 'portrait', crop: { left: 490, top: 1040, width: 1900, height: 2375 }, widths: [240, 480] },
];

for (const job of jobs) {
  for (const width of job.widths) {
    const base = sharp(job.src).extract(job.crop).resize({ width });
    await base.clone().avif({ quality: 55, effort: 6 }).toFile(`assets/img/${job.out}-${width}.avif`);
    await base.clone().webp({ quality: 78 }).toFile(`assets/img/${job.out}-${width}.webp`);
  }
  console.log('converted', job.out);
}
