# Cloud path picker

The hub lets a learner choose AWS, GCP or Both. The choice shows in a summary line, can be shared as `?cloud=aws|gcp|both` (that tab only), and is remembered when chosen in the picker. Day pages then show the chosen cloud's blocks and hide the other's.

## Sub-features

- `cloud-pick` changes the path from the hub's "Choose your cloud path" group.
- `cloud-summary` updates the status line that says what the choice means.
- `cloud-link` opens with the path from `?cloud=` without saving it.
- `cloud-saved` keeps a picker choice under `fde_cloud_path` for later pages.
- `cloud-cert-link` links to the certifications page that maps each path.
- `cloud-practice` is one short practice per week on `next/certifications.html#practice-w1` to `#practice-w5`. The Resources menu opens this week's.

## How to get to it (user POV)

- On `index.html`, use the "Choose your cloud path" radios.
- Open a link such as `index.html?cloud=gcp`.
- On a day page, use the compact "Cloud path" picker.

## Driving it with control.mjs

Preconditions:

- `doctor` passes. Use `--sign-in`.

- **Pick GCP.** `drive --path index.html --sign-in --step 'check role=radio name="GCP"' --step 'expect text="GCP is your primary implementation plane"' --step 'storage key=fde_cloud_path' --step 'shot name=gcp'`. The stored value is `gcp`.
- **Shared link.** `drive --path "index.html?cloud=aws" --sign-in --step 'expect text="AWS is your primary implementation plane"' --step 'storage key=fde_cloud_path'`. The stored value stays empty, because a link does not save.
- **Both.** `--step 'check role=radio name="Both"' --step 'expect text="Every AWS and GCP block is shown in full"'`.
- **Certifications.** `--step 'click role=link name="How the paths map to AWS and Google Cloud certifications"' --step 'expect role=heading'`.

## Gotchas

- The page can hold two pickers (hub and compact). With two, add `nth=0` to the radio.
- The sign-in reload keeps `?cloud=` on the URL. If it doesn't, the link journey fails, and that is a real finding.
- A saved choice outlives the drive only inside that drive's browser. Every drive starts with none.
