# Clip annotations

One YAML file per rider clip. It says who to credit, which part of the video holds the
trick, and when four events happen. The video itself is never stored here.

```yaml
schema_version: 1
id: fifty_fifty__ski__flat_box__01      # also the name of data/motion/<id>.json
trick: fifty_fifty
gear: ski                               # ski | snowboard
feature: flat_box                       # flat_box | tube
stance: null                            # snowboard only: regular | goofy (goofy is mirrored)
camera: static                          # static (tripod, even if it pans) | moving (follow cam)
crop: "882:930:0:494"                   # optional ffmpeg crop w:h:x:y, e.g. a letterboxed phone edit
speed: 2.5                              # optional m/s on the feature, used when travel isn't recovered
source:
  credit: "Rider: Jane Doe · Video: Example Channel"   # shown on the site
  creator: Example Channel
  rider: Jane Doe
  url: https://www.youtube.com/watch?v=...   # or null for a friend's clip that isn't online
  terms: Motion data used with the creator's permission (2026-12-08).
segment: {start: 12.4, end: 19.0}       # seconds in the source video
events:                                 # seconds from segment.start
  pop: 2.10          # leaves the snow (ollie or hop onto the feature)
  on_feature: 2.45   # gear touches the box or tube
  off_feature: 4.30  # gear leaves the end of the feature
  landed: 4.75       # gear back on the snow
```

## A clip that works

- One rider, one continuous shot from the approach to the landing, no cuts (an edit with
  several takes is fine: give each take its own annotation and segment)
- End the segment before the rider leaves the frame, or the tracker may jump to someone else
- The whole body in frame, from the side or at about 45°
- Normal speed: no slow motion inside the segment
- At least 2 seconds of approach before the pop and 1 second after landing
- Permission from the creator, or a licence that allows reuse with credit

## Marking events

Scrub the video frame by frame (`,` and `.` in YouTube, or any player that steps frames)
and note the time of each event, then subtract `segment.start`. Exact to a frame or two
is enough: the events anchor the phases (approach, takeoff, slide, exit) and tell the
pipeline when the gear touches snow or the feature.
