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
