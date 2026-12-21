# Hole Eaters display ads

Banner set for adult ad networks (TrafficJunky first). All JPG, all well under every network's file-size cap.

| File | Size | Where it runs | Weight |
|---|---|---|---|
| hole-eaters-315x300.jpg | 315×300 | TrafficJunky Top Right Square, Video A/B | 24 KB |
| hole-eaters-300x250.jpg | 300×250 | TrafficJunky Video A/B, Footer Square, In-player | 17 KB |
| hole-eaters-950x250.jpg | 950×250 | TrafficJunky Footer | 41 KB |
| hole-eaters-305x99.jpg | 305×99 | TrafficJunky Header, Under-player | 8 KB |
| hole-eaters-300x100.jpg | 300×100 | Mobile banner | 7 KB |
| hole-eaters-728x90.jpg | 728×90 | Leaderboard | 14 KB |
| hole-eaters-970x90.jpg | 970×90 | Large leaderboard | 18 KB |
| hole-eaters-160x600.jpg | 160×600 | Skyscraper | 26 KB |
| hole-eaters-300x600.jpg | 300×600 | Half page | 34 KB |

The TrafficJunky spots and their 300 KB cap come from TrafficJunky's media kit; the other sizes are standard IAB slots for other networks. Some third-party guides quote lower caps (75 KB for 300×100); every file here is under that too. Networks reject creatives that are off by a pixel, so upload these as they are, never resized.

## Click URL

Tag every ad so it shows up in **Admin › Stats › Promo sources** and on the accounts it brings in:

```
https://www.hole-eaters.com/?utm_source=tj-315x300&utm_campaign=philly
```

- `utm_source` is the tag shown in Promo sources (letters, numbers, `.`, `_`, `-`; 40 max). One tag per size shows which size works.
- `utm_campaign` (and any other `utm_*`) is saved on each new account's sign-up record, first touch wins.
- Use `utm_source`, not `src`, for ads: `src` only feeds Promo sources, `utm_source` feeds both.

## Copy rules

- "No email" is true because the landing's main button opens the map as a guest (ghost-first onboarding).
- Don't add video posting to an ad until video ID checks are live.
- Audience is everyone 18+; keep copy neutral ("who's near", "who's down").
