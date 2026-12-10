/* KCNA content: new lessons go into the shared lesson pool; practice items into CERT_DATA.kcna. */
window.CERT_DATA = window.CERT_DATA || {};

window.CKA_COURSE.lessons.push(
  { id: "kc1", m: "x", title: "Containers and images", mins: 10,
    body: `
<p>A <b>container</b> is an ordinary Linux process that the kernel isolates and limits. Two kernel features do the work:</p>
<ul>
<li><b>Namespaces</b> give the process its own view of the system: its own process IDs, network interfaces, mounts, hostname and users.</li>
<li><b>cgroups</b> limit and account for CPU, memory and other resources.</li>
</ul>
<p>Containers share the host's kernel, so they start in milliseconds and use far less memory than virtual machines, which each boot their own kernel. The trade-off is weaker isolation: a kernel exploit can affect every container on the host.</p>
<h3>Images</h3>
<p>An <b>image</b> is a read-only template: a stack of filesystem <b>layers</b> plus metadata such as the default command. Layers are shared between images and cached, so pulling a new version usually only downloads the layers that changed. A running container adds a thin writable layer on top, which disappears with the container.</p>
<pre>FROM python:3.12-slim          # base image
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
USER 1000                      # don't run as root
CMD ["python", "app.py"]</pre>
<p>Images are named <code>registry/repository:tag</code>, for example <code>docker.io/library/nginx:1.27</code>. A tag can be moved to a different image; a <b>digest</b> (<code>nginx@sha256:...</code>) always refers to exactly the same content.</p>
<h3>Standards</h3>
<table class="tbl">
<tr><th>Standard</th><th>Defines</th></tr>
<tr><td>OCI Image Spec</td><td>The image format, so any tool can build or run any image</td></tr>
<tr><td>OCI Runtime Spec</td><td>How to run a container from a filesystem bundle (reference implementation: <code>runc</code>)</td></tr>
<tr><td>OCI Distribution Spec</td><td>How registries store and serve images</td></tr>
<tr><td>CRI</td><td>How the kubelet talks to a container runtime (containerd, CRI-O)</td></tr>
</table>
<p>Kubernetes removed its built-in Docker support (dockershim) in v1.24. Images built with Docker still work everywhere, because they're OCI images.</p>
<h3>Runtimes in layers</h3>
<p>kubelet → <b>high-level runtime</b> via CRI (containerd, CRI-O: pulls images, manages containers) → <b>low-level runtime</b> (runc, crun: creates the namespaces and cgroups). Sandboxed runtimes such as <b>gVisor</b> and <b>Kata Containers</b> add stronger isolation.</p>`,
    keys: ["Containers are isolated processes using namespaces and cgroups; they share the host kernel.",
      "Images are layered, read-only and identified by tag or, immutably, by digest.",
      "OCI standardises images, runtimes and registries; CRI connects the kubelet to a runtime.",
      "containerd and CRI-O are high-level runtimes; runc is the common low-level runtime."],
    check: [
      { q: "Which Linux kernel feature limits how much CPU and memory a container can use?", options: ["Namespaces", "cgroups", "SELinux", "chroot"], answer: 1,
        explain: "cgroups (control groups) limit and account for resources. Namespaces isolate what the process can see." },
      { q: "Which reference always points to exactly the same image content?", options: ["nginx:latest", "nginx:1.27", "nginx@sha256:...", "nginx:stable"], answer: 2,
        explain: "A digest is a hash of the content. Tags can be moved to point at different images." }
    ] },

  { id: "kc2", m: "x", title: "Container orchestration", mins: 10,
    body: `
<p>Running one container on one machine is easy. Running hundreds across many machines raises questions an <b>orchestrator</b> answers:</p>
<table class="tbl">
<tr><th>Problem</th><th>Kubernetes answer</th></tr>
<tr><td>Where should this container run?</td><td>The scheduler places pods using resource requests and constraints</td></tr>
<tr><td>What if it crashes or a node dies?</td><td>Controllers recreate pods to match the desired replica count (self-healing)</td></tr>
<tr><td>How do clients find it?</td><td>Services give a stable IP and DNS name (service discovery and load balancing)</td></tr>
<tr><td>How do I update it safely?</td><td>Rolling updates and rollbacks</td></tr>
<tr><td>How do I handle more load?</td><td>Horizontal Pod Autoscaler, Cluster Autoscaler</td></tr>
<tr><td>Where does data live?</td><td>Volumes, PersistentVolumes and CSI drivers</td></tr>
<tr><td>How do I pass config and secrets?</td><td>ConfigMaps and Secrets</td></tr>
</table>
<h3>Declarative and reconciling</h3>
<p>You describe the desired end state, not the steps. Controllers run <b>reconciliation loops</b>: observe the current state, compare it with the desired state, act to close the gap, repeat. This is why Kubernetes recovers from failures without a human.</p>
<h3>Networking concepts</h3>
<ul>
<li>Each pod gets its own IP; pods talk to each other directly. The <b>CNI</b> plugin builds this network.</li>
<li>A <b>service mesh</b> (Istio, Linkerd) adds a proxy next to each service to handle mutual TLS, retries, traffic splitting and telemetry, without changing application code.</li>
</ul>
<h3>Security concepts</h3>
<ul>
<li><b>RBAC</b> controls who can do what through the API.</li>
<li><b>NetworkPolicies</b> limit which pods can talk.</li>
<li><b>Pod Security Standards</b> stop pods from running privileged.</li>
</ul>
<h3>Scaling</h3>
<table class="tbl">
<tr><th>Autoscaler</th><th>Scales</th></tr>
<tr><td>Horizontal Pod Autoscaler (HPA)</td><td>Number of pod replicas</td></tr>
<tr><td>Vertical Pod Autoscaler (VPA)</td><td>CPU and memory requests of pods</td></tr>
<tr><td>Cluster Autoscaler / Karpenter</td><td>Number of nodes</td></tr>
<tr><td>KEDA</td><td>Replicas based on events (queue length etc.), including to zero</td></tr>
</table>`,
    keys: ["Orchestrators handle placement, self-healing, discovery, updates, scaling, storage and config.",
      "Controllers reconcile actual state towards declared desired state in a loop.",
      "HPA scales pods out, VPA resizes pods, the Cluster Autoscaler adds nodes.",
      "A service mesh adds mTLS, traffic control and telemetry through proxies."],
    check: [
      { q: "Which component adds more nodes when pods can't be scheduled for lack of capacity?", options: ["Horizontal Pod Autoscaler", "Vertical Pod Autoscaler", "Cluster Autoscaler", "kube-scheduler"], answer: 2,
        explain: "The Cluster Autoscaler watches for unschedulable pods and adds nodes (and removes idle ones)." },
      { q: "What does a reconciliation loop do?", options: ["Runs a script once", "Repeatedly compares desired and actual state and acts on the difference", "Backs up etcd", "Rotates certificates"], answer: 1,
        explain: "Controllers observe, compare and act continuously. That's what makes Kubernetes self-healing." }
    ] },

  { id: "kc3", m: "x", title: "Cloud native architecture", mins: 12,
    body: `
<p>The CNCF defines cloud native technologies as ones that let organisations build and run <b>scalable</b> applications in modern, dynamic environments. Typical building blocks are containers, service meshes, microservices, immutable infrastructure and declarative APIs. The aim is systems that are <b>resilient, manageable and observable</b>, so engineers can make high-impact changes frequently and predictably.</p>
<h3>Characteristics</h3>
<ul>
<li><b>Microservices</b>: small services, each owning one capability and its data, deployed independently.</li>
<li><b>Immutable infrastructure</b>: you replace instead of patching in place. New image, new pods.</li>
<li><b>Declarative APIs and automation</b>: infrastructure as code, GitOps.</li>
<li><b>Resilience</b>: designed for failure with redundancy, health checks, retries and circuit breakers.</li>
<li><b>Elasticity</b>: scale out and in with demand.</li>
</ul>
<h3>Serverless</h3>
<p>Serverless means you deploy code or containers and the platform handles servers and scaling, often <b>down to zero</b> when idle, and you pay per use. On Kubernetes, <b>Knative</b> provides serverless workloads; <b>CloudEvents</b> is a CNCF spec for describing events in a common way. Functions as a Service (FaaS) is one serverless model.</p>
<h3>The CNCF and open standards</h3>
<p>The <b>Cloud Native Computing Foundation</b>, part of the Linux Foundation, hosts projects such as Kubernetes, Prometheus, Envoy, containerd, Helm and Argo. Projects move through maturity levels: <b>Sandbox → Incubating → Graduated</b>. The <b>Technical Oversight Committee (TOC)</b> decides on project acceptance and graduation; <b>Technical Advisory Groups (TAGs)</b> cover areas like security and observability. Kubernetes itself is organised into <b>Special Interest Groups (SIGs)</b>, such as SIG Network and SIG Storage, and changes are proposed as <b>KEPs</b> (Kubernetes Enhancement Proposals).</p>
<p>Open standards keep the ecosystem pluggable: OCI (images, runtimes), CRI (runtimes), CNI (networking), CSI (storage), and SMI or Gateway API (traffic).</p>
<h3>Roles</h3>
<table class="tbl">
<tr><th>Role</th><th>Focus</th></tr>
<tr><td>DevOps engineer</td><td>Automating delivery across development and operations</td></tr>
<tr><td>Site Reliability Engineer (SRE)</td><td>Reliability using SLIs, SLOs, SLAs and error budgets</td></tr>
<tr><td>Platform engineer</td><td>Building internal platforms that developers self-serve from</td></tr>
<tr><td>Cloud architect</td><td>Overall system design across cloud services</td></tr>
<tr><td>DevSecOps engineer</td><td>Building security into the delivery pipeline</td></tr>
</table>
<p><b>SLI</b>: a measurement (e.g. request latency). <b>SLO</b>: a target for it (99.9% under 300 ms). <b>SLA</b>: a contract with consequences if missed. The <b>error budget</b> is how much failure the SLO allows.</p>`,
    keys: ["Cloud native = containers, microservices, immutable infrastructure, declarative APIs, automation.",
      "Serverless scales to zero and bills per use; Knative brings it to Kubernetes.",
      "CNCF projects mature from Sandbox to Incubating to Graduated, overseen by the TOC.",
      "Kubernetes is organised into SIGs; changes are proposed as KEPs.",
      "SLI is a measurement, SLO a target, SLA a contract."],
    check: [
      { q: "What are the CNCF project maturity levels, in order?", options: ["Alpha, Beta, Stable", "Sandbox, Incubating, Graduated", "Draft, Proposed, Accepted", "Bronze, Silver, Gold"], answer: 1,
        explain: "CNCF projects enter as Sandbox, move to Incubating, then Graduated." },
      { q: "A team commits to 99.9% of requests succeeding each month. What is that?", options: ["SLI", "SLO", "SLA", "KEP"], answer: 1,
        explain: "It's an objective (target). The SLI is the measured success rate; an SLA would add contractual penalties." }
    ] },

  { id: "kc4", m: "x", title: "Cloud native observability", mins: 10,
    body: `
<p><b>Observability</b> is how well you can understand a system's internal state from what it outputs. It rests on three kinds of telemetry:</p>
<table class="tbl">
<tr><th>Signal</th><th>What it is</th><th>Typical tools</th></tr>
<tr><td>Metrics</td><td>Numbers over time: request rate, error rate, latency, CPU</td><td>Prometheus, Grafana</td></tr>
<tr><td>Logs</td><td>Timestamped event records</td><td>Fluentd, Fluent Bit, Loki, Elasticsearch</td></tr>
<tr><td>Traces</td><td>The path of one request across services, made of spans</td><td>Jaeger, Zipkin, Tempo</td></tr>
</table>
<h3>Prometheus</h3>
<p>Prometheus (CNCF graduated) <b>pulls</b> (scrapes) metrics over HTTP from <code>/metrics</code> endpoints and stores them as time series with labels. You query with <b>PromQL</b>, and <b>Alertmanager</b> routes alerts. Short-lived jobs can push to a Pushgateway. Grafana is commonly used for dashboards.</p>
<pre>rate(http_requests_total{job="api", status=~"5.."}[5m])</pre>
<p>Metric types: <b>counter</b> (only goes up), <b>gauge</b> (goes up and down), <b>histogram</b> and <b>summary</b> (distributions such as latency).</p>
<h3>OpenTelemetry</h3>
<p><b>OpenTelemetry (OTel)</b> is the CNCF standard for instrumenting code and collecting metrics, logs and traces with one set of APIs and SDKs. The <b>OTel Collector</b> receives, processes and exports telemetry to any backend, so you aren't locked to one vendor.</p>
<h3>In Kubernetes</h3>
<ul>
<li>Containers should log to stdout/stderr. The kubelet stores those logs on the node; <code>kubectl logs</code> reads them. A node-level agent (DaemonSet) ships them to central storage.</li>
<li><b>metrics-server</b> provides CPU and memory for <code>kubectl top</code> and the HPA. It isn't a monitoring system.</li>
<li>Events (<code>kubectl get events</code>) record what controllers did.</li>
</ul>
<h3>Cost management</h3>
<p>Right-size requests, autoscale, use spot/preemptible nodes for interruptible work, and attribute spend to teams with labels. <b>OpenCost</b> is a CNCF project for Kubernetes cost monitoring.</p>`,
    keys: ["Three signals: metrics, logs, traces.",
      "Prometheus scrapes (pulls) metrics and is queried with PromQL; Alertmanager sends alerts.",
      "OpenTelemetry is the vendor-neutral standard for generating and collecting telemetry.",
      "Containers log to stdout/stderr; a DaemonSet agent ships logs centrally."],
    check: [
      { q: "How does Prometheus normally collect metrics?", options: ["Applications push to it over UDP", "It scrapes HTTP endpoints (pull)", "It reads etcd", "From kubectl top"], answer: 1,
        explain: "Prometheus pulls from /metrics endpoints on a schedule. The Pushgateway exists for short-lived jobs." },
      { q: "Which signal shows the path of a single request through many services?", options: ["Metrics", "Logs", "Traces", "Events"], answer: 2,
        explain: "A trace is made of spans, one per operation, linked across services." }
    ] },

  { id: "kc5", m: "x", title: "Cloud native application delivery", mins: 10,
    body: `
<h3>CI/CD</h3>
<p><b>Continuous integration</b> builds and tests every change automatically. <b>Continuous delivery</b> keeps every change releasable; <b>continuous deployment</b> goes further and releases it automatically. A typical pipeline: commit → build image → test → scan → push to registry → deploy.</p>
<h3>GitOps</h3>
<p><b>GitOps</b> uses Git as the single source of truth for desired state. An agent in the cluster continuously <b>pulls</b> from Git and reconciles the cluster to match. Principles (from OpenGitOps):</p>
<ol>
<li><b>Declarative</b>: the desired state is expressed declaratively.</li>
<li><b>Versioned and immutable</b>: stored in Git with full history.</li>
<li><b>Pulled automatically</b>: agents pull the desired state.</li>
<li><b>Continuously reconciled</b>: agents correct drift.</li>
</ol>
<p>Benefits: every change is reviewed in a pull request, rollback is a git revert, and the cluster needs no inbound credentials from CI. The two main CNCF GitOps tools are <b>Argo CD</b> and <b>Flux</b>.</p>
<h3>Packaging and configuration</h3>
<ul>
<li><b>Helm</b>: package manager with templated charts and versioned releases.</li>
<li><b>Kustomize</b>: overlays that patch plain YAML per environment (built into kubectl).</li>
</ul>
<h3>Release strategies</h3>
<table class="tbl">
<tr><th>Strategy</th><th>How</th></tr>
<tr><td>Rolling update</td><td>Replace pods gradually (Deployment default)</td></tr>
<tr><td>Recreate</td><td>Stop all old pods, then start new ones</td></tr>
<tr><td>Blue/green</td><td>Run the new version beside the old and switch traffic at once</td></tr>
<tr><td>Canary</td><td>Send a small share of traffic to the new version, then increase</td></tr>
</table>
<p>Progressive delivery tools such as <b>Argo Rollouts</b> and <b>Flagger</b> automate canaries using metrics.</p>`,
    keys: ["CI builds and tests; CD keeps releases deployable or deploys them automatically.",
      "GitOps: declarative, versioned in Git, pulled automatically, continuously reconciled.",
      "Argo CD and Flux are CNCF GitOps tools.",
      "Canary shifts traffic gradually; blue/green switches at once."],
    check: [
      { q: "In GitOps, how do changes reach the cluster?", options: ["CI pushes with kubectl apply", "An in-cluster agent pulls from Git and reconciles", "Admins SSH in", "etcd replication"], answer: 1,
        explain: "GitOps agents such as Argo CD and Flux pull desired state from Git and correct drift." }
    ] }
);

window.CERT_DATA.kcna = {
  flashcards: [
    { d: "fund", q: "What is the smallest deployable unit in Kubernetes?", a: "A <b>Pod</b>: one or more containers that share a network namespace (one IP) and storage." },
    { d: "fund", q: "Name the control plane components.", a: "kube-apiserver, etcd, kube-scheduler, kube-controller-manager, and optionally cloud-controller-manager." },
    { d: "fund", q: "What runs on every worker node?", a: "kubelet, kube-proxy and a container runtime such as containerd." },
    { d: "fund", q: "What is a namespace used for?", a: "Dividing a cluster into named groups for organisation, access control (RBAC) and quotas. Names must be unique within a namespace." },
    { d: "fund", q: "Deployment vs StatefulSet vs DaemonSet?", a: "<b>Deployment</b>: interchangeable stateless replicas.<br><b>StatefulSet</b>: stable names and per-pod storage.<br><b>DaemonSet</b>: one pod per node." },
    { d: "fund", q: "What does a Service provide?", a: "A stable virtual IP and DNS name that load-balances to the pods matching its label selector." },
    { d: "orch", q: "What two kernel features make containers possible?", a: "<b>Namespaces</b> (isolation of what a process sees) and <b>cgroups</b> (resource limits)." },
    { d: "orch", q: "What are CRI, CNI and CSI?", a: "Interfaces for plugging in container runtimes, networking and storage." },
    { d: "orch", q: "HPA vs VPA vs Cluster Autoscaler?", a: "HPA: more or fewer pods. VPA: bigger or smaller pods. Cluster Autoscaler: more or fewer nodes." },
    { d: "orch", q: "What does a service mesh add?", a: "Sidecar or node proxies that provide mTLS, retries, traffic splitting and telemetry without code changes. Examples: Istio, Linkerd." },
    { d: "arch", q: "What are the CNCF maturity levels?", a: "Sandbox → Incubating → Graduated." },
    { d: "arch", q: "What is serverless?", a: "Running code without managing servers: the platform scales automatically (often to zero) and bills per use. Knative brings it to Kubernetes." },
    { d: "arch", q: "SLI vs SLO vs SLA?", a: "<b>SLI</b>: measured indicator. <b>SLO</b>: internal target. <b>SLA</b>: contract with penalties." },
    { d: "arch", q: "What is a KEP?", a: "A Kubernetes Enhancement Proposal: the design document process for significant changes, owned by a SIG." },
    { d: "obs", q: "What are the three pillars of observability?", a: "Metrics, logs and traces." },
    { d: "obs", q: "What is OpenTelemetry?", a: "The CNCF vendor-neutral standard (APIs, SDKs, Collector) for producing and exporting metrics, logs and traces." },
    { d: "deliv", q: "What are the four GitOps principles?", a: "Declarative, versioned and immutable, pulled automatically, continuously reconciled." },
    { d: "deliv", q: "Canary vs blue/green?", a: "<b>Canary</b> sends a small share of traffic to the new version and increases it. <b>Blue/green</b> runs both and switches all traffic at once." }
  ],
  quiz: [
    { d: "fund", q: "Which component stores all cluster data?", options: ["kube-apiserver", "etcd", "kubelet", "kube-scheduler"], answer: 1, explain: "etcd is the cluster's key-value store." },
    { d: "fund", q: "Which object keeps a set number of identical pods running and supports rolling updates?", options: ["Pod", "ReplicaSet", "Deployment", "Job"], answer: 2, explain: "Deployments manage ReplicaSets and add rolling updates and rollbacks." },
    { d: "fund", q: "What is the default Service type?", options: ["NodePort", "LoadBalancer", "ClusterIP", "ExternalName"], answer: 2, explain: "ClusterIP, reachable only inside the cluster." },
    { d: "fund", q: "Which command shows detailed information and recent events for a pod?", options: ["kubectl get pod", "kubectl describe pod", "kubectl logs", "kubectl top pod"], answer: 1, explain: "describe includes conditions and the Events section." },
    { d: "fund", q: "Which object stores non-confidential configuration as key-value pairs?", options: ["Secret", "ConfigMap", "PersistentVolume", "Annotation"], answer: 1, explain: "ConfigMaps hold plain configuration; Secrets hold sensitive data." },
    { d: "fund", q: "How are Secret values stored by default?", options: ["Encrypted with AES", "Base64-encoded", "Hashed", "In plain text files on nodes only"], answer: 1, explain: "Base64 is an encoding, not encryption. Encryption at rest must be configured." },
    { d: "fund", q: "Which workload runs a task to completion?", options: ["Deployment", "DaemonSet", "Job", "StatefulSet"], answer: 2, explain: "A Job runs pods until the required number complete successfully." },
    { d: "fund", q: "What do labels and selectors do?", options: ["Encrypt objects", "Tag objects and let other objects pick them", "Set resource limits", "Define RBAC roles"], answer: 1, explain: "Selectors on Services, Deployments and policies match labels on pods." },
    { d: "fund", q: "Which API object requests storage for a pod?", options: ["StorageClass", "PersistentVolumeClaim", "Volume", "CSIDriver"], answer: 1, explain: "A PVC is the request; it binds to a PV, often provisioned dynamically by a StorageClass." },
    { d: "fund", q: "Which component decides which node a new pod runs on?", options: ["kubelet", "kube-scheduler", "kube-proxy", "controller-manager"], answer: 1, explain: "The scheduler assigns pods to nodes." },
    { d: "fund", q: "Which object type is cluster-scoped?", options: ["Pod", "Service", "Node", "ConfigMap"], answer: 2, explain: "Nodes aren't in any namespace." },
    { d: "orch", q: "Which is a low-level container runtime?", options: ["containerd", "CRI-O", "runc", "kubelet"], answer: 2, explain: "runc creates containers per the OCI runtime spec; containerd and CRI-O sit above it." },
    { d: "orch", q: "Which organisation's specification defines the container image format?", options: ["CNCF", "OCI", "IETF", "W3C"], answer: 1, explain: "The Open Container Initiative maintains the image, runtime and distribution specs." },
    { d: "orch", q: "Which autoscaler changes pod CPU and memory requests?", options: ["HPA", "VPA", "Cluster Autoscaler", "KEDA"], answer: 1, explain: "The Vertical Pod Autoscaler adjusts requests." },
    { d: "orch", q: "What provides pod-to-pod networking in a cluster?", options: ["kube-proxy", "The CNI plugin", "CoreDNS", "The kubelet"], answer: 1, explain: "The CNI plugin assigns pod IPs and connects pods across nodes." },
    { d: "orch", q: "Which tool is a service mesh?", options: ["Prometheus", "Linkerd", "Helm", "etcd"], answer: 1, explain: "Linkerd and Istio are service meshes." },
    { d: "orch", q: "What resolves Service names to IPs inside a cluster?", options: ["etcd", "CoreDNS", "kube-proxy", "The API server"], answer: 1, explain: "CoreDNS serves cluster DNS." },
    { d: "orch", q: "Why do containers start faster than virtual machines?", options: ["They use a smaller kernel", "They share the host kernel instead of booting one", "They skip the filesystem", "They run in the browser"], answer: 1, explain: "No kernel boot: a container is just an isolated process." },
    { d: "arch", q: "Which CNCF body decides on project graduation?", options: ["SIG Architecture", "The Technical Oversight Committee", "The Linux Foundation board", "The KEP committee"], answer: 1, explain: "The TOC oversees project acceptance and maturity." },
    { d: "arch", q: "Which project provides serverless workloads on Kubernetes?", options: ["Knative", "Falco", "Harbor", "Vitess"], answer: 0, explain: "Knative Serving scales to zero and back on demand." },
    { d: "arch", q: "What is the main idea of immutable infrastructure?", options: ["Patch servers in place", "Replace components with new versions rather than modifying them", "Never update", "Store state on nodes"], answer: 1, explain: "Build a new image and redeploy instead of changing running systems." },
    { d: "arch", q: "Who owns a specific area of Kubernetes, such as networking?", options: ["A TAG", "A SIG", "The CNCF board", "A KEP"], answer: 1, explain: "Special Interest Groups own areas of the Kubernetes project." },
    { d: "arch", q: "Which is a characteristic of microservices?", options: ["One shared database for everything", "Independently deployable services", "Single binary", "Manual scaling only"], answer: 1, explain: "Each service is deployed, scaled and versioned on its own." },
    { d: "arch", q: "What is an error budget?", options: ["The money set aside for outages", "The amount of unreliability an SLO allows", "A CPU limit", "A log retention period"], answer: 1, explain: "E.g. a 99.9% SLO leaves a 0.1% error budget for risk-taking." },
    { d: "obs", q: "Which tool is commonly used with Prometheus for dashboards?", options: ["Grafana", "Jaeger", "Fluentd", "Argo CD"], answer: 0, explain: "Grafana visualises Prometheus data." },
    { d: "obs", q: "Which Prometheus metric type only increases (or resets to zero)?", options: ["Gauge", "Counter", "Histogram", "Summary"], answer: 1, explain: "Counters, such as total requests, only go up." },
    { d: "obs", q: "Which project is a distributed tracing backend?", options: ["Jaeger", "Prometheus", "Fluent Bit", "Helm"], answer: 0, explain: "Jaeger stores and displays traces." },
    { d: "obs", q: "Where should a containerised app write its logs?", options: ["To a file inside the image", "stdout and stderr", "etcd", "A ConfigMap"], answer: 1, explain: "The runtime captures stdout/stderr, and kubectl logs and log agents read them." },
    { d: "deliv", q: "Which are CNCF GitOps tools?", options: ["Argo CD and Flux", "Jenkins and Travis", "Terraform and Ansible", "Prometheus and Grafana"], answer: 0, explain: "Argo CD and Flux reconcile clusters from Git." },
    { d: "deliv", q: "What's the source of truth in GitOps?", options: ["The cluster", "A Git repository", "The CI server", "A wiki"], answer: 1, explain: "Git holds the declared desired state." },
    { d: "deliv", q: "Which deployment strategy sends a small percentage of traffic to a new version first?", options: ["Recreate", "Blue/green", "Canary", "Rolling update"], answer: 2, explain: "Canaries expose a small share of users before a full rollout." },
    { d: "deliv", q: "What does continuous integration mean?", options: ["Deploying straight to production", "Automatically building and testing every change merged to the main branch", "Running containers continuously", "Integrating with cloud APIs"], answer: 1, explain: "CI catches problems early by building and testing each change." }
  ],
  labs: [],
  cheatsheet: [
    { group: "Kubernetes terms", items: [
      { t: "Pod", d: "One or more containers sharing an IP and volumes; the unit of scheduling." },
      { t: "ReplicaSet / Deployment", d: "Keep N pods running; Deployments add rolling updates and rollbacks." },
      { t: "StatefulSet", d: "Pods with stable names, ordered start and their own storage." },
      { t: "DaemonSet", d: "One pod on every (matching) node." },
      { t: "Job / CronJob", d: "Run to completion; on a schedule." },
      { t: "Service", d: "Stable virtual IP and DNS name in front of pods. Types: ClusterIP, NodePort, LoadBalancer, ExternalName." },
      { t: "Ingress / Gateway API", d: "HTTP routing by host and path into Services." },
      { t: "ConfigMap / Secret", d: "Configuration and sensitive data for pods." },
      { t: "PV / PVC / StorageClass", d: "Storage supply, storage request, dynamic provisioning." },
      { t: "Namespace", d: "Logical partition of a cluster." },
      { t: "Label / selector", d: "Key-value tags and the queries that match them." },
      { t: "kubelet", d: "Node agent that runs pods." },
      { t: "kube-proxy", d: "Implements Service IPs on each node." },
      { t: "etcd", d: "Key-value store holding all cluster state." }
    ]},
    { group: "Cloud native terms", items: [
      { t: "CNCF", d: "Cloud Native Computing Foundation, home of Kubernetes and many other projects." },
      { t: "OCI", d: "Open Container Initiative: image, runtime and distribution specs." },
      { t: "CRI / CNI / CSI", d: "Plugin interfaces for runtimes, networking and storage." },
      { t: "Service mesh", d: "Proxies that add mTLS, traffic control and telemetry (Istio, Linkerd)." },
      { t: "Serverless", d: "Platform-managed scaling to zero, pay per use (Knative)." },
      { t: "GitOps", d: "Git as source of truth, pulled and reconciled by an agent (Argo CD, Flux)." },
      { t: "Observability", d: "Metrics (Prometheus), logs (Fluentd/Fluent Bit), traces (Jaeger), standardised by OpenTelemetry." },
      { t: "SLI / SLO / SLA", d: "Measurement / target / contract." },
      { t: "SIG / KEP / TOC", d: "Kubernetes Special Interest Group / Enhancement Proposal / CNCF Technical Oversight Committee." }
    ]}
  ],
  tips: [
    "KCNA is multiple choice: breadth beats depth. Know what each major CNCF project does in one sentence.",
    "About half the exam is Kubernetes fundamentals. Be fluent in objects, architecture and basic kubectl.",
    "Read every option. Many questions have two plausible answers where one is more precise.",
    "Learn the standards (OCI, CRI, CNI, CSI) and the CNCF maturity levels.",
    "Flag questions you're unsure of and come back. There's no penalty for guessing.",
    "Try the KCNA mock exam until you score well above 75%."
  ]
};
