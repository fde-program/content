/* Public config: no secrets here. Unknown batches never inherit another cohort's curriculum. */
(function (root, factory) {
  var config = factory();
  if (typeof module === "object" && module.exports) module.exports = config;
  root.FDE_CURRICULUM_CONFIG = config;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var partnerIdentity = "the partner cohort";
  // 2567 is the default most browsers have saved: keep it.
  // temporary: a group whose real number isn't known yet is 1234, then 1235, 1236 and up, and reads these same
  // lessons.
  // A group that needs other lessons gets its own entry in models, which wins.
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
        }),
        "2512": Object.freeze({
          id: "fde-2512",
          clientIdentity: partnerIdentity
        })
      }),
      temporary: Object.freeze({
        first: 1234, last: 1299,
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
