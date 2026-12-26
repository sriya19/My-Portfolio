// Everything the intro player shows comes from this one object.
// To use a new recording, change the paths here and nothing else.
//
//   poster   still image shown at rest (always needed)
//   idle     optional silent, looping clip shown at rest. null = the still with a slow drift
//   talking  clip with sound, played from the start on tap. null = captions only, no sound
//   captions WebVTT file whose cues are shown beside the picture
export const INTRO = {
  poster: 'assets/img/intro-poster-640.webp',
  idle: null,
  talking: null,
  captions: 'assets/video/intro-captions.vtt',
};

// The first avatar clip, cleaned with scripts/intro-clean.sh. It is not shown
// on the page because the voice is too fast and it introduces the old job
// title. Open the page with ?intro=clip to hear it and to test the player.
export const INTRO_FIRST_CLIP = {
  poster: 'assets/img/intro-poster-640.webp',
  idle: null,
  talking: 'assets/video/intro-v1-cleaned.mp4',
  captions: 'assets/video/intro-v1-cleaned.vtt',
};
