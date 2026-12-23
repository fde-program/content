/* curriculum-config.js — public, non-secret curriculum presentation config.
   Supported batches resolve to an explicit content model here; unknown batches
   never inherit another cohort's curriculum. No learner/provider input is trusted. */
(function (root, factory) {
  var config = factory();
  if (typeof module === "object" && module.exports) module.exports = config;
  root.FDE_CURRICULUM_CONFIG = config;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var partnerIdentity = "the partner cohort";
  // 2567: the first batch number this site had (Oct 14). It is still the default, so most browsers have it saved: keep it.
  // 2480: the group that started Dec 7.
  // temporary: groups whose number isn't known yet (Charles, Dec 23) are N123, then N124, N125 and up, and read these
  // same lessons. A group that needs other lessons gets its own entry in models, such as "N124", which wins.
  return Object.freeze({
    clientIdentity: partnerIdentity,
    batch: Object.freeze({
      placeholder: "2567",
      storageKey: "fde_batch_context",
      queryParameter: "batch",
      label: "Batch",
      next: Object.freeze({ id: null, label: "Next batch", status: "unconfigured" }),
      models: Object.freeze({
        "2567": Object.freeze({
          id: "ltm-2567",
          clientIdentity: partnerIdentity
        }),
        "2480": Object.freeze({
          id: "ltm-2480",
          clientIdentity: partnerIdentity
        })
      }),
      temporary: Object.freeze({
        prefix: "N",
        first: 123,
        model: Object.freeze({ id: "fde-temporary", clientIdentity: partnerIdentity })
      })
    }),
    cloudPath: Object.freeze({
      status: "evidence-lane-integrated",
      label: "AWS/GCP evidence integrated",
      options: Object.freeze(["aws", "gcp", "both"]),
      active: true
    })
  });
});
