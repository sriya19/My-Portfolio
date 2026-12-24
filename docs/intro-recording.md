# Recording a new intro

The intro player on the home page reads one config object in `js/intro-config.js`.
When the new files are ready, drop them into `assets/video/` and change the paths
there. Nothing else needs to change.

## The script

About 22 seconds at a calm pace. Aim for 150 to 170 words a minute and leave a
short breath between sentences.

> Hi, I'm Sriya. I'm a data and analytics engineer. I build the pipelines and
> models that turn messy data into numbers people can trust. I also build AI
> tools that let you ask that data a question in plain English. Every project
> below has a demo you can try. Take a look around, and if you like what you
> see, let's talk.

## 1. Record the voice

- Use your own voice. A phone is fine.
- Hold the phone 6 to 8 inches from your mouth, slightly to one side so breath
  does not hit the microphone.
- Record in a quiet, furnished room. Sofas, curtains and rugs stop echo. Turn
  off fans and close the window.
- Do three takes and keep the calmest one. If you finish in under 20 seconds,
  it is too fast.
- Export as a 48 kHz mono WAV file. Do not add music or effects.

## 2. Make the avatar clip from that recording

- One steady medium shot: head and shoulders, with the desk and shelf behind.
- Looking at the camera.
- 24 to 30 frames per second.
- No zoom, no camera move, no cut and no watermark.
- Portrait 4:5 (for example 800 x 1000) so it matches the still on the page.
- Mouth closed and relaxed on the first and last frame, so it blends with the
  still image when the clip starts and ends.

Optional: a second, silent clip of 4 to 6 seconds where you are not talking
(a blink, a small smile). The player can loop it while nothing is playing.

## 3. Prepare the files

Normalise the sound and export for the web:

```bash
ffmpeg -i new-intro.mp4 \
  -af "highpass=f=80,loudnorm=I=-16:TP=-2:LRA=7" \
  -vf "scale=640:800:flags=lanczos,format=yuv420p" \
  -c:v libx264 -crf 23 -preset slow -movflags +faststart \
  -c:a aac -b:a 128k assets/video/intro.mp4
```

Update the caption times in `assets/video/intro-captions.vtt` so each sentence
appears when it is spoken. The file is plain text: a start time, an arrow, an
end time, then the sentence.

## 4. Switch the player over

In `js/intro-config.js`:

```js
export const INTRO = {
  poster: 'assets/img/intro-poster-640.webp',
  idle: null,                                  // or 'assets/video/intro-idle.mp4'
  talking: 'assets/video/intro.mp4',           // was null
  captions: 'assets/video/intro-captions.vtt',
};
```

With `talking` set, the button reads "Hear my intro" and the mute control
appears. While `talking` is `null`, the player shows the still and plays the
captions without sound.

## Check before publishing

- The first tap plays sound in Chrome, Safari and Firefox.
- Pause, replay, mute and captions all work, and the controls stay after the
  clip ends.
- Nothing covers your face at phone width.
- Integrated loudness is close to -16 LUFS:
  `ffmpeg -i assets/video/intro.mp4 -af ebur128 -f null -`
