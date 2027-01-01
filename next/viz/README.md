# Visual templates

One look across the whole program: every lesson, video and tool should use the same building blocks, so a
learner never meets a new way to show the same kind of thing. `registry.json` lists them all.

## The rule for every new visual

Before you build a visual (a figure, an interactive, a video scene, a tour):

1. Look in `registry.json` for one that already shows this kind of thing. If one fits, use it, and add the page
   or video to its `used_in`.
2. If none fits, decide: **template** (other days or tools will want it) or **one-off** (it only makes sense
   for this one idea). Most things are templates.
3. Add an entry either way: what it shows, its inputs, where it is used, where else it could apply, and the
   decision. A one-off says why in `why_one_off`.

Templates take their colors, type and motion from `../shell.css` tokens, so they follow the platform's
light and dark themes and never set their own palette. Anything a template shows that came from a lesson page
is data: the lesson builder (`../tools/lesson-lib.cjs`) keeps only known tags and attributes, and a template
writes text, not markup, wherever it can.

## What is here

| File | Template | Used by |
| --- | --- | --- |
| `stepdiagram.js`, `.css` | A diagram that builds step by step with the reading | Later weeks, until each day gets its own figure |
| `figkit.js`, `.css`, `figs/` | A day's own figure, Day 1 quality: scorecard, ladder or budget, from a spec in `figs/<day>.js` | Week 1 Days 2 to 5, Week 2 |
| `w3/` | Week 3's visualizer: the day's map played in two views, Live trace and Sequence lanes, with a toggle (`w3viz: true` in the build) | Weeks 3 to 5 |
| `w4/` | Week 4's day maps and detail lines for the `w3/` visualizer | Week 4 |
| `v2/` | The same visualizer on the day maps of the v2 pages of Weeks 1 and 2 (built by `../tools/build-v2.cjs`) | Weeks 1 and 2, for a batch on version v2 |
| `w5/` | Week 5's day maps and detail lines, and the branching view that opens one hop at a time (`w5-hops.js`) | Week 5 |
| `cloudpath.js`, `.css` | The AWS, Google Cloud or both switch | Week 1, Days 2 and 4; Week 2, Days 2 and 3 |
| `walkthrough.js`, `.css` | The first-visit tour: page grayed out, one part highlighted at a time | Every lesson; meant for the public demo too |
| `rag.js`, `.css` | The retrieval demos: chunking, similarity, hybrid and re-ranked retrieval, vector size, precision, faithfulness, a scorecard | Week 2 |

The other templates live where they always have (`../demos.js`, `../board/`, `../tools/video.part.html`);
the registry points to them.

### Using the walkthrough elsewhere

```js
FDEViz.walkthrough.firstVisit("demo", [
  { target: "#lede", title: "Today's lesson", text: "Start with the video, then read." },
  { target: "#stepper", title: "Your path", text: "Each step is one idea." },
]);
```

`firstVisit` runs once per tour id (remembered in the browser); `start` runs it now, for a "Show the tour"
button. Steps whose target is missing or hidden are skipped. `?tour=off` in the address turns tours off.
