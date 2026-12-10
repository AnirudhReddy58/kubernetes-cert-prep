# Kubernetes certification prep

A study app for all five CNCF Kubernetes certifications: **KCNA, KCSA, CKAD, CKA and CKS**. It's a static site with no build step and no dependencies.

## Features

Pick a certification in the header. Each one has:

- **Learn**: a full course that covers every competency in that exam's official curriculum. Lessons include diagrams, YAML and command examples, key takeaways, self-check questions and links to related practice.
- **Curriculum map**: every official curriculum topic, listed with the lessons that teach it and ticked as you finish them.
- **Dashboard**: exam facts and a readiness score weighted by the exam's domains, with progress for each domain.
- **Flashcards**, **practice quiz** and a **mock exam** weighted by domain, with a per-domain breakdown and answer review.
- **Hands-on labs** (CKAD, CKA, CKS): exam-style tasks with solutions you can reveal.
- **Cheat sheet** (or a glossary for KCNA and KCSA).

| Cert | Lessons | Curriculum topics | Quiz questions | Labs |
| --- | --- | --- | --- | --- |
| KCNA | 24 | 22 | 69 | – |
| KCSA | 17 | 43 | 61 | – |
| CKAD | 24 | 23 | 65 | 12 |
| CKA | 26 | 27 | 59 | 12 |
| CKS | 16 | 26 | 55 | 13 |

Lessons and questions are shared between certifications where the curricula overlap, so progress on a shared item counts for every certification that uses it. Progress is stored in the browser's `localStorage`.

## Use it

Live site: https://anirudhreddy58.github.io/kubernetes-cert-prep/

It's an installable web app (PWA). In Chrome on Android choose **⋮ → Add to Home screen → Install**; in Safari on iPhone choose **Share → Add to Home Screen**. After the first visit it works offline.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Where the content lives

| File | Contents |
| --- | --- |
| `js/certs.js` | Exam facts, domains, weights and the curriculum topic map for each certification |
| `js/lessons.js` | The shared lesson pool and the CKA lessons |
| `js/data.js` | CKA flashcards, quiz, labs and cheat sheet |
| `js/content-kcna.js`, `content-kcsa.js`, `content-ckad.js`, `content-cks.js` | Extra lessons and practice for each certification |
| `js/app.js` | The app |

> This is a study aid, not affiliated with the CNCF or the Linux Foundation. Exam formats, weights and pass marks change: check the official curriculum and candidate handbook for current details.
