# Kubernetes CKA prep

A study app for the **Certified Kubernetes Administrator (CKA)** exam. It's a static site with no build step and no dependencies.

## Features

- **Learn**: a 26-lesson course in 6 modules, from Kubernetes foundations through every exam domain. Lessons include diagrams, YAML and command examples, key takeaways, self-check questions and links to related practice.
- **Dashboard**: your readiness score, weighted by the CKA curriculum domains, with progress for each domain.
- **Flashcards**: 39 cards across all five domains. Flip a card, mark it "Got it" or "Still learning", and filter to the cards you're still learning.
- **Practice quiz**: 10 random multiple-choice questions, each with an explanation.
- **Mock exam**: 20 questions in 30 minutes, weighted by domain, with a per-domain breakdown and answer review at the end.
- **Hands-on labs**: 12 exam-style tasks, such as etcd backup and restore, a kubeadm upgrade, RBAC, NetworkPolicies, Gateway API, PVCs and fixing broken nodes or API servers. Each has a solution you can reveal.
- **Cheat sheet**: kubectl, kubeadm, etcdctl, Helm and crictl commands you can search, with copy buttons.

Progress is stored in the browser's `localStorage`.

| Domain | Weight |
| --- | --- |
| Cluster Architecture, Installation & Configuration | 25% |
| Workloads & Scheduling | 15% |
| Services & Networking | 20% |
| Storage | 10% |
| Troubleshooting | 30% |

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

To host it, enable GitHub Pages for the repository.

## Add content

Lessons are in [`js/lessons.js`](js/lessons.js). All questions, cards, labs and commands are in [`js/data.js`](js/data.js). Add an entry to `flashcards`, `quiz`, `labs` or `cheatsheet` with a domain id (`arch`, `workloads`, `network`, `storage` or `trouble`).

> This is a study aid, not affiliated with the CNCF or the Linux Foundation. Check the official curriculum and candidate handbook for current exam details.
