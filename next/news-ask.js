/* Ask on the two news pages: which story a question is about. FDE_NEWS_ASK.about(story, page) sets it; page is "front"
   or "story". The answers come from the study assistant (ask.js), which is sent the story's id and nothing else. */
(function () {
  "use strict";
  window.FDE_NEWS_ASK = { about: function (story, page) { window.FDE_ASK_STORY = page === "story" && story ? story.id : ""; } };
})();
