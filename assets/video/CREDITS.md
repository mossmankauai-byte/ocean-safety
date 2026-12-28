# Landing background video: source footage & license

The landing loop (`bg-land.mp4` / `bg-port.mp4`, 15 s seamless) is edited from three
aerial clips by **Logan Voss** (https://www.pexels.com/@logan/), all published under the
**Pexels License** (free for commercial use, no attribution required, modification allowed):

1. https://www.pexels.com/video/stunning-aerial-view-of-kauai-s-coastal-beauty-28615879/
2. https://www.pexels.com/video/stunning-aerial-view-of-tropical-coastline-28616126/
3. https://www.pexels.com/video/stunning-aerial-views-of-kauai-s-shipwreck-beach-28615727/

Edit (2026-07-18): 3 s windows from each source (QHD 2560x1440@60fps), half-speed to 30 fps,
per-clip color grade to a matched turquoise daylight look (clip 3's backlit glare compressed
and cooled), 1 s cross-dissolves, frame-exact loop trim (end frame is the source frame
immediately before the start frame). Posters are the first frame of each orientation.


## Landing montage loop (2026-07-18, replaces the aerial-only portrait loop)

`bg-port.mp4` is now an 18.4s "Mauka to Makai" montage (960x1706, seamless tail-to-head
dissolve loop). Additional Pexels-License sources beyond the three aerials above:

- https://www.pexels.com/video/x-17185543/ (fluted ridge aerial opener)
- https://www.pexels.com/video/x-34300579/ (wild-cliffs top-down)
- https://www.pexels.com/video/x-28636270/ (Wailua Falls)
- https://www.pexels.com/video/x-16271810/ (rain through palms)
- https://www.pexels.com/video/x-27861198/ (fern gully)
- https://www.pexels.com/video/x-7708933/ (hiker under tree ferns)
- https://www.pexels.com/video/x-28616147/ (beach aerial)
- https://www.pexels.com/video/x-17968531/ (snorkeler and sea turtle)
- https://www.pexels.com/video/x-10493906/ (family splashing, finale)

`bg-land.mp4` (desktop) is unchanged: still the three-aerial loop documented above.


## Widget page hero loop (2026-12-21)

`widget-hero-loop.mp4` (1280x720, 24 fps, 12 s, no audio) and `widget-hero-poster.jpg` are cut
from one clip: "Kualoa Mountains and Turquoise Ocean Aerial Video" by Key2Create on Pixabay.

- Source: https://pixabay.com/videos/ocean-turquoise-coastline-mountain-223023/
- License line on that page, read 2026-12-21: "Free for use under the Pixabay Content License"
- Downloaded file: `223023_small.mp4` (1920x1080, 30,925,915 bytes)
- Edit: seconds 15 to 27 of the source, scaled to 720p, audio removed. No color change.
- Used on `/embed/` behind the hero band, under a dark overlay.


## Widget how-to videos (2026-12-23)

`widget-how-to-map.mp4` (1280x720, 77 s, h264 with AAC stereo) and `widget-how-to-map-poster.jpg`: the full map.
`widget-how-to-cards.mp4` (1280x720, 37 s, h264, no audio) and `widget-how-to-cards-poster.jpg`: the two cards.
They replace `widget-how-to-full.mp4` and `widget-how-to.mp4`, which showed the older layout. New names, so no cached copy is served.

- Picture: screen capture of our own `/embed/` page and a made-up test page ("My Snorkel Shop"). No stock footage.
- Voice (map video only): the narration made for the first cut, voice "Noah" (ElevenLabs through fal), with two lines trimmed and one line newly generated in the same voice.
- Music (map video only): a synthesized chord bed made for this video, no license needed.
- Captions: burned into the picture. There is no separate caption track.
- Readings on screen are live readings from the evening of the recording.
- Used on `/embed/`. Both play only when pressed.


## A lighter phone loop (2026-12-27)

`bg-port.mp4` went from 2,312,706 to 1,173,310 bytes. Same cut, same picture size (720x1280), frame rate and
length: encoded again in two passes at 920 kbit/s from the file before it (commit `39b5947b`).

    ffmpeg -i old.mp4 -an -c:v libx264 -preset veryslow -profile:v high -level:v 3.1 -refs 5 -pix_fmt yuv420p \
      -b:v 920k -fps_mode passthrough -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
      -pass 1 -f null /dev/null
    (then the same line with -pass 2 -movflags +faststart bg-port.mp4)

On a slow phone connection the old file stopped five times during its first pass, this one never does.
To change the loop again, start from the old file or from the footage above, not from this one.
