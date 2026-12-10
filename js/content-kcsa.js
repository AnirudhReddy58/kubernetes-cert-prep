/* KCSA content. */
window.CERT_DATA = window.CERT_DATA || {};

window.CKA_COURSE.lessons.push(
  { id: "x1", m: "x", title: "Overview of cloud native security", mins: 15,
    body: `
<h3>The 4Cs</h3>
<p>Cloud native security is layered. Each layer depends on the security of the one outside it:</p>
<table class="tbl">
<tr><th>Layer</th><th>Examples of controls</th></tr>
<tr><td><b>Cloud</b> (or data centre)</td><td>IAM, network firewalls, encrypted disks, private control plane endpoints, hardened nodes</td></tr>
<tr><td><b>Cluster</b></td><td>API server auth/authz, RBAC, admission control, NetworkPolicies, Secrets encryption, audit logs</td></tr>
<tr><td><b>Container</b></td><td>Minimal, scanned, signed images; non-root; no privileged mode; sandboxed runtimes</td></tr>
<tr><td><b>Code</b></td><td>Secure coding, dependency scanning, TLS, secrets not in code, input validation</td></tr>
</table>
<p>You can't secure the inner layers if an outer one is compromised. If an attacker owns a node, RBAC won't save you.</p>
<h3>Cloud provider and infrastructure security</h3>
<p>The <b>shared responsibility model</b>: the provider secures the infrastructure it runs (and, for managed Kubernetes, the control plane); you secure your configuration, nodes you manage, workloads, identities and data. Use private networking for the API server, least-privilege IAM, and workload identity rather than static cloud keys.</p>
<h3>Controls and frameworks</h3>
<p>Controls are <b>preventive</b> (RBAC, admission policies, NetworkPolicies), <b>detective</b> (audit logs, Falco, scanning) or <b>corrective</b> (automated remediation, rollback). Frameworks such as CIS Benchmarks and NIST guide which controls to use (see the compliance lesson).</p>
<h3>Isolation techniques</h3>
<ul>
<li>Namespaces with RBAC and quotas (soft isolation).</li>
<li>NetworkPolicies for network segmentation.</li>
<li>Pod Security Standards, seccomp, AppArmor/SELinux, capabilities.</li>
<li>Sandboxed runtimes (gVisor, Kata) and dedicated nodes.</li>
<li>Separate clusters for the strongest isolation.</li>
</ul>
<h3>Artifact repository and image security</h3>
<p>Use private registries with access control, scan images on push, sign images (cosign/Sigstore), pin by digest, and allow only trusted registries via admission control.</p>
<h3>Workload and application code security</h3>
<p>Least-privilege ServiceAccounts, secrets from a secret store, TLS everywhere (or a mesh with mTLS), dependency and static code scanning in CI, and runtime detection.</p>`,
    keys: ["4Cs: Cloud, Cluster, Container, Code. Each depends on the outer layers.",
      "Shared responsibility: the provider secures its infrastructure; you secure configuration, workloads and data.",
      "Controls are preventive, detective or corrective.",
      "Isolation ranges from namespaces to sandboxed runtimes to separate clusters."],
    check: [
      { q: "Which is the outermost of the 4Cs?", options: ["Code", "Container", "Cluster", "Cloud"], answer: 3,
        explain: "Cloud (or data centre) is the base layer that everything else depends on." },
      { q: "Audit logging is which type of control?", options: ["Preventive", "Detective", "Corrective", "Compensating"], answer: 1,
        explain: "It detects and records activity rather than blocking it." }
    ] },

  { id: "x2", m: "x", title: "Cluster component security", mins: 18,
    body: `
<p>Each component has its own risks and hardening settings.</p>
<table class="tbl">
<tr><th>Component</th><th>Risks</th><th>Key protections</th></tr>
<tr><td><b>kube-apiserver</b></td><td>The front door: full cluster control if misconfigured</td><td>TLS; no anonymous auth; RBAC+Node authorization; admission plugins (NodeRestriction, PodSecurity); audit logging; restrict network access; encryption at rest</td></tr>
<tr><td><b>etcd</b></td><td>Holds every Secret and object</td><td>Client and peer TLS with cert auth; only the API server may connect; encrypt backups and data; restrict file permissions; isolate on the network</td></tr>
<tr><td><b>kube-controller-manager</b></td><td>Holds signing keys (ServiceAccount, cluster CA)</td><td>Bind to localhost; <code>--use-service-account-credentials</code> so each controller gets its own identity; protect key files; profiling off</td></tr>
<tr><td><b>kube-scheduler</b></td><td>Could place pods on chosen nodes</td><td>Bind to localhost; profiling off; protect its kubeconfig</td></tr>
<tr><td><b>kubelet</b></td><td>Port 10250 can exec into pods</td><td>Anonymous auth off; Webhook authorization; read-only port off; NodeRestriction; certificate rotation</td></tr>
<tr><td><b>Container runtime</b></td><td>Container escape to the node</td><td>Keep patched; rootless or user namespaces; seccomp/AppArmor; sandboxed runtimes; protect the runtime socket (mounting it into a pod gives node control)</td></tr>
<tr><td><b>kube-proxy</b></td><td>Manipulating node network rules</td><td>Protect its kubeconfig; bind metrics to localhost; keep it updated</td></tr>
<tr><td><b>Pod</b></td><td>Privileged pods, host namespaces, hostPath</td><td>Pod Security Standards; securityContext; minimal ServiceAccount</td></tr>
<tr><td><b>Container networking</b></td><td>Flat network: any pod can reach any pod</td><td>NetworkPolicies (CNI must enforce); encryption (WireGuard/IPsec, mesh mTLS)</td></tr>
<tr><td><b>Client security</b></td><td>Stolen kubeconfigs, overpowered users</td><td>Per-user credentials (OIDC/certs), short-lived tokens, protect kubeconfig files, don't share admin.conf</td></tr>
<tr><td><b>Storage</b></td><td>Data exposure, hostPath escapes</td><td>Encryption at rest for volumes; restrict hostPath; RBAC on PVCs; StorageClass with encryption</td></tr>
</table>
<h3>The API request flow</h3>
<p>Every request goes through <b>authentication</b> (X.509 client certificates, bearer tokens, OIDC, webhook) → <b>authorization</b> (Node, RBAC, Webhook, ABAC) → <b>mutating admission</b> → schema validation → <b>validating admission</b> → persisted in etcd. Securing each step matters.</p>
<h3>Certificates</h3>
<p>kubeadm creates a cluster CA in <code>/etc/kubernetes/pki</code>, plus a separate etcd CA and a front-proxy CA. Components authenticate to each other with these certificates. Protect the CA private keys: anyone with <code>ca.key</code> can mint an admin identity.</p>`,
    keys: ["API server: no anonymous auth, RBAC+Node, admission plugins, audit, encryption at rest.",
      "etcd must require TLS client certs and accept connections only from the API server.",
      "kubelet: anonymous off, Webhook authorization, read-only port off.",
      "Mounting the container runtime socket into a pod equals node access.",
      "Request flow: authentication → authorization → mutating admission → validation → validating admission → etcd."],
    check: [
      { q: "Why is mounting /run/containerd/containerd.sock into a pod dangerous?", options: ["It slows the node", "It lets the pod control every container on the node", "It disables logging", "It breaks DNS"], answer: 1,
        explain: "The runtime socket can start privileged containers and read any container, which gives full node control." },
      { q: "In what order are these applied to an API request?", options: ["Authorization, authentication, admission", "Authentication, authorization, admission", "Admission, authentication, authorization", "Authentication, admission, authorization"], answer: 1,
        explain: "Who are you, are you allowed, then admission controllers can mutate or reject." }
    ] },

  { id: "x3", m: "x", title: "The Kubernetes threat model", mins: 15,
    body: `
<h3>Trust boundaries and data flow</h3>
<p>A <b>trust boundary</b> is where data or control passes between parts with different levels of trust. In Kubernetes the main ones are:</p>
<ul>
<li>Between users/CI and the API server (internet or corporate network → cluster).</li>
<li>Between the control plane and nodes (API server ↔ kubelet).</li>
<li>Between a container and its node (the container isolation boundary).</li>
<li>Between namespaces/tenants, and between pods on the network.</li>
<li>Between the cluster and external services (cloud APIs, registries, databases).</li>
</ul>
<p>Data flows across these boundaries (API calls, image pulls, pod traffic, secrets delivery) are where attacks happen and where controls belong.</p>
<h3>Threats</h3>
<table class="tbl">
<tr><th>Threat</th><th>Examples</th><th>Mitigations</th></tr>
<tr><td><b>Persistence</b></td><td>Static pod files, malicious DaemonSets/CronJobs, mutating webhooks, long-lived tokens, modified images</td><td>RBAC restricting workload creation and webhooks; audit logs; file integrity on nodes; short-lived tokens; signed images</td></tr>
<tr><td><b>Denial of service</b></td><td>Resource exhaustion, API flooding, filling disks, fork bombs</td><td>Requests/limits, ResourceQuota, LimitRange, PID limits, API Priority and Fairness, rate limiting</td></tr>
<tr><td><b>Malicious code / compromised application</b></td><td>RCE in an app, poisoned dependency, cryptominer in an image</td><td>Image scanning and signing, read-only root fs, non-root, seccomp, runtime detection (Falco), NetworkPolicies limiting blast radius</td></tr>
<tr><td><b>Attacker on the network</b></td><td>Sniffing pod traffic, spoofing, lateral movement, reaching the metadata service</td><td>NetworkPolicies, mTLS / encryption, blocking 169.254.169.254, TLS on all components</td></tr>
<tr><td><b>Access to sensitive data</b></td><td>Reading Secrets via RBAC, etcd, backups, env vars, logs, hostPath</td><td>Least-privilege RBAC on secrets, encryption at rest, external secret stores, restrict hostPath, protect backups</td></tr>
<tr><td><b>Privilege escalation</b></td><td>Privileged pods, hostPID/hostNetwork, hostPath /, creating pods with powerful ServiceAccounts, RBAC escalate/bind/impersonate</td><td>Pod Security Standards (restricted), RBAC review, NodeRestriction, no automounted tokens, drop capabilities</td></tr>
</table>
<h3>A typical attack path</h3>
<ol>
<li>Exploit a vulnerable web app → code execution in a container.</li>
<li>Read the mounted ServiceAccount token → call the API.</li>
<li>The ServiceAccount can create pods → create a privileged pod with hostPath <code>/</code>.</li>
<li>Escape to the node → read kubelet credentials and other pods' secrets.</li>
<li>Move to the control plane or cloud account.</li>
</ol>
<p>Each step is a place to break the chain: patch and scan the app, disable token automount, restrict RBAC, enforce restricted Pod Security, and isolate nodes.</p>`,
    keys: ["Trust boundaries: users ↔ API, control plane ↔ nodes, container ↔ node, tenant ↔ tenant, cluster ↔ external.",
      "Know the six threat areas: persistence, DoS, malicious code, network attacker, sensitive data, privilege escalation.",
      "Mitigations map directly to Kubernetes features: RBAC, PSS, NetworkPolicies, quotas, encryption, audit.",
      "Attack paths chain small weaknesses; break any link."],
    check: [
      { q: "Which control best limits a single namespace exhausting cluster resources?", options: ["NetworkPolicy", "ResourceQuota", "RBAC", "Audit logging"], answer: 1,
        explain: "ResourceQuota caps total resource use per namespace (with LimitRange for per-pod defaults)." },
      { q: "A compromised pod creates a privileged pod with hostPath /. Which threat is this?", options: ["Denial of service", "Privilege escalation", "Data exfiltration only", "Persistence only"], answer: 1,
        explain: "Gaining node-level access from a pod is privilege escalation. Restricted Pod Security prevents it." }
    ] },

  { id: "x4", m: "x", title: "Platform security", mins: 15,
    body: `
<h3>Supply chain</h3>
<p>Secure every step from source to running container: protected source repositories, reproducible and isolated builds, dependency scanning, SBOMs, signing and provenance (SLSA), and verification at deploy time. The CNCF <b>Software Supply Chain Best Practices</b> paper and <b>in-toto</b> (attesting each step) are key references.</p>
<h3>Image repository</h3>
<ul>
<li>Use a private registry (e.g. <b>Harbor</b>, CNCF graduated) with RBAC, vulnerability scanning and signature support.</li>
<li>Reference images by digest; enable immutable tags where supported.</li>
<li>Use <code>imagePullSecrets</code> or node credentials for private registries; restrict who can push.</li>
<li>Consider <code>AlwaysPullImages</code> admission in multi-tenant clusters, so pods can't reuse images cached on a node without credentials.</li>
</ul>
<h3>Observability for security</h3>
<p>Collect audit logs, container and node logs, metrics and runtime events (Falco) centrally, and alert on suspicious activity: failed authentications, secret reads, exec into pods, new ClusterRoleBindings.</p>
<h3>Service mesh</h3>
<p>A service mesh (Istio, Linkerd, Cilium service mesh) gives each workload a cryptographic identity (often SPIFFE IDs) and provides <b>mutual TLS</b> automatically, plus authorisation policies at layer 7 ("service A may call GET /orders on service B").</p>
<h3>PKI</h3>
<p>Kubernetes relies on X.509 certificates: the cluster CA signs API server, kubelet and client certificates; etcd has its own CA. Manage expiry and rotation (<code>kubeadm certs check-expiration</code>, kubelet certificate rotation), protect CA keys, and use <b>cert-manager</b> to issue and renew workload certificates.</p>
<h3>Connectivity</h3>
<p>Limit who can reach the API server (private endpoints, allowlists, VPN/bastion), encrypt node-to-node traffic, and control egress from the cluster (egress gateways, NetworkPolicies).</p>
<h3>Admission control</h3>
<table class="tbl">
<tr><th>Mechanism</th><th>Use</th></tr>
<tr><td>Built-in plugins</td><td>NodeRestriction, PodSecurity, LimitRanger, ResourceQuota, AlwaysPullImages</td></tr>
<tr><td>ValidatingAdmissionPolicy</td><td>Built-in CEL rules, no webhook needed</td></tr>
<tr><td>Dynamic admission webhooks</td><td>Mutating and validating webhooks to external services</td></tr>
<tr><td>Policy engines</td><td>OPA Gatekeeper (Rego), Kyverno (YAML policies): registries, labels, signatures, best practices</td></tr>
</table>
<p>Webhooks should fail closed (<code>failurePolicy: Fail</code>) for security policies, and be highly available so they don't block the cluster.</p>`,
    keys: ["Supply chain: source → build → artifacts → deploy, secured with scanning, SBOMs, signing and verification.",
      "Use private registries like Harbor, digests and pull credentials.",
      "Service meshes provide workload identity and mTLS.",
      "PKI: protect CA keys, rotate certificates, use cert-manager for workloads.",
      "Admission control enforces policy: built-ins, ValidatingAdmissionPolicy, webhooks, Gatekeeper, Kyverno."],
    check: [
      { q: "Which tool provides policy-as-code admission control with Rego?", options: ["Kyverno", "OPA Gatekeeper", "Falco", "Harbor"], answer: 1,
        explain: "Gatekeeper uses OPA's Rego language. Kyverno policies are YAML." },
      { q: "What does a service mesh's mTLS provide?", options: ["Disk encryption", "Encrypted, mutually authenticated service-to-service traffic", "RBAC for users", "Image signing"], answer: 1,
        explain: "Both sides present certificates, so traffic is encrypted and each side knows who the other is." }
    ] },

  { id: "x5", m: "x", title: "Compliance and security frameworks", mins: 12,
    body: `
<h3>Compliance frameworks</h3>
<table class="tbl">
<tr><th>Framework</th><th>Focus</th></tr>
<tr><td>CIS Kubernetes Benchmark</td><td>Specific secure configuration checks for Kubernetes components (kube-bench automates it)</td></tr>
<tr><td>NIST SP 800-190</td><td>Application container security guide</td></tr>
<tr><td>NIST Cybersecurity Framework</td><td>Identify, Protect, Detect, Respond, Recover (plus Govern in CSF 2.0)</td></tr>
<tr><td>NSA/CISA Kubernetes Hardening Guide</td><td>Practical hardening recommendations for Kubernetes</td></tr>
<tr><td>PCI DSS, HIPAA, SOC 2, ISO 27001, GDPR</td><td>Industry and regulatory requirements for data, access and auditing</td></tr>
</table>
<h3>Threat modelling frameworks</h3>
<table class="tbl">
<tr><th>Framework</th><th>Use</th></tr>
<tr><td><b>STRIDE</b></td><td>Categorise threats: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege</td></tr>
<tr><td><b>MITRE ATT&amp;CK</b> (containers matrix)</td><td>Catalogue of real attacker tactics and techniques</td></tr>
<tr><td>Microsoft Threat Matrix for Kubernetes</td><td>ATT&amp;CK-style matrix specific to Kubernetes</td></tr>
<tr><td>PASTA, DREAD</td><td>Risk-centric process / risk scoring</td></tr>
</table>
<p>Example STRIDE mapping: spoofing → stolen ServiceAccount token; tampering → modified image; repudiation → no audit logs; information disclosure → readable Secrets; DoS → no quotas; elevation of privilege → privileged pods.</p>
<h3>Supply chain compliance</h3>
<ul>
<li><b>SLSA</b> (Supply-chain Levels for Software Artifacts): levels of build integrity and provenance.</li>
<li><b>SBOMs</b> in SPDX or CycloneDX, increasingly required by regulation and customers.</li>
<li>Signing and attestations with <b>Sigstore</b> (cosign, Rekor transparency log, Fulcio CA) and <b>in-toto</b>.</li>
</ul>
<h3>Automation and tooling</h3>
<table class="tbl">
<tr><th>Tool</th><th>Purpose</th></tr>
<tr><td>kube-bench</td><td>CIS Benchmark checks</td></tr>
<tr><td>Trivy, Grype</td><td>Image, filesystem and config scanning; SBOMs</td></tr>
<tr><td>Kubescape</td><td>Posture scanning against NSA/CISA, MITRE and CIS frameworks</td></tr>
<tr><td>kube-hunter</td><td>Penetration testing for cluster weaknesses</td></tr>
<tr><td>Falco</td><td>Runtime threat detection</td></tr>
<tr><td>OPA Gatekeeper, Kyverno</td><td>Policy enforcement (preventive compliance)</td></tr>
<tr><td>kubesec, kube-linter</td><td>Static analysis of manifests</td></tr>
</table>
<p>Compliance is continuous: scan in CI, enforce at admission, detect at runtime, and keep audit evidence.</p>`,
    keys: ["CIS Benchmark = concrete Kubernetes settings; NIST and NSA/CISA = broader guidance.",
      "STRIDE: Spoofing, Tampering, Repudiation, Information disclosure, DoS, Elevation of privilege.",
      "MITRE ATT&CK catalogues real attacker techniques.",
      "SLSA, SBOMs and Sigstore underpin supply chain compliance.",
      "Tools: kube-bench, Trivy, Kubescape, kube-hunter, Falco, Gatekeeper, Kyverno."],
    check: [
      { q: "In STRIDE, what does the R stand for?", options: ["Ransomware", "Repudiation", "Replication", "Reconnaissance"], answer: 1,
        explain: "Repudiation: denying an action happened. Audit logs counter it." },
      { q: "Which tool scans a cluster against NSA/CISA and MITRE frameworks?", options: ["Kubescape", "Helm", "etcdctl", "cosign"], answer: 0,
        explain: "Kubescape assesses posture against several frameworks." }
    ] }
);

window.CERT_DATA.kcsa = {
  flashcards: [
    { d: "overview", q: "What are the 4Cs of cloud native security?", a: "Cloud, Cluster, Container, Code. Each layer relies on the security of the outer ones." },
    { d: "overview", q: "What is the shared responsibility model?", a: "The provider secures the infrastructure it runs; you secure your configuration, workloads, identities and data." },
    { d: "overview", q: "Preventive vs detective vs corrective controls?", a: "Preventive blocks (RBAC, admission). Detective notices (audit, Falco). Corrective fixes (remediation, rollback)." },
    { d: "components", q: "How should etcd be protected?", a: "TLS with client certificate auth, only the API server connects, encryption at rest, restricted file permissions, encrypted backups, network isolation." },
    { d: "components", q: "Key kubelet security settings?", a: "Anonymous auth off, authorization mode Webhook, read-only port 0, certificate rotation, NodeRestriction on the API server." },
    { d: "components", q: "API request flow?", a: "Authentication → authorization → mutating admission → validation → validating admission → etcd." },
    { d: "fundamentals", q: "Pod Security Standards levels?", a: "Privileged (anything), Baseline (no known escalations), Restricted (hardened best practice)." },
    { d: "fundamentals", q: "Pod Security Admission modes?", a: "enforce (reject), audit (log), warn (warn the user). Set via namespace labels." },
    { d: "fundamentals", q: "Authentication methods in Kubernetes?", a: "X.509 client certificates, bearer tokens (ServiceAccount, bootstrap), OIDC, authenticating proxy, webhook token auth." },
    { d: "fundamentals", q: "Audit log levels?", a: "None, Metadata, Request, RequestResponse." },
    { d: "threat", q: "Name common persistence techniques in Kubernetes.", a: "Static pods, malicious DaemonSets/CronJobs, mutating webhooks, backdoored images, stolen long-lived tokens." },
    { d: "threat", q: "How do you limit denial-of-service inside a cluster?", a: "Requests/limits, ResourceQuota, LimitRange, PID limits, API Priority and Fairness." },
    { d: "platform", q: "What does Harbor provide?", a: "A CNCF graduated container registry with RBAC, vulnerability scanning, signing support and replication." },
    { d: "platform", q: "OPA Gatekeeper vs Kyverno?", a: "Both enforce admission policies. Gatekeeper uses Rego; Kyverno uses Kubernetes-style YAML and can also mutate and generate resources." },
    { d: "compliance", q: "What does STRIDE stand for?", a: "Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege." },
    { d: "compliance", q: "What is SLSA?", a: "Supply-chain Levels for Software Artifacts: a framework of levels for build integrity and provenance." }
  ],
  quiz: [
    { d: "overview", q: "Which layer of the 4Cs includes RBAC and NetworkPolicies?", options: ["Cloud", "Cluster", "Container", "Code"], answer: 1, explain: "These are cluster-level controls." },
    { d: "overview", q: "In managed Kubernetes, who typically secures the control plane infrastructure?", options: ["The customer", "The cloud provider", "The CNCF", "Nobody"], answer: 1, explain: "Under shared responsibility, the provider runs and secures the managed control plane." },
    { d: "overview", q: "Which offers the strongest workload isolation?", options: ["Namespaces", "Separate clusters", "Labels", "Annotations"], answer: 1, explain: "Separate clusters share no control plane or nodes." },
    { d: "overview", q: "Why reference images by digest?", options: ["Faster pulls", "The content can't change under the same reference", "Smaller images", "Required by Kubernetes"], answer: 1, explain: "Digests are content hashes; tags can be moved." },
    { d: "overview", q: "Which is a detective control?", options: ["RBAC", "Admission policy", "Runtime threat detection with Falco", "NetworkPolicy"], answer: 2, explain: "Falco detects suspicious behaviour as it happens." },
    { d: "components", q: "Which kube-apiserver setting disables unauthenticated requests?", options: ["--anonymous-auth=false", "--insecure-port=0", "--profiling=false", "--allow-privileged=false"], answer: 0, explain: "Anonymous requests are rejected with 401." },
    { d: "components", q: "Which component should be the only client of etcd?", options: ["kubelet", "kube-apiserver", "kube-scheduler", "kubectl"], answer: 1, explain: "Everything else goes through the API server." },
    { d: "components", q: "What risk does the kubelet's port 10250 pose if unauthenticated?", options: ["None", "Anyone could run commands in pods on that node", "DNS spoofing", "Image pulls fail"], answer: 1, explain: "The kubelet API supports exec, logs and more." },
    { d: "components", q: "Which authorization mode lets kubelets access only resources related to their own node?", options: ["RBAC", "Node", "ABAC", "AlwaysAllow"], answer: 1, explain: "The Node authorizer (with NodeRestriction admission) scopes kubelet permissions." },
    { d: "components", q: "Why should kube-controller-manager use --use-service-account-credentials?", options: ["Faster startup", "Each controller gets its own least-privilege identity", "It disables RBAC", "It encrypts etcd"], answer: 1, explain: "Separate identities per controller limit damage and improve auditing." },
    { d: "components", q: "What should be protected because anyone holding it can issue admin certificates?", options: ["The CoreDNS ConfigMap", "The cluster CA private key", "The kube-proxy DaemonSet", "A ServiceAccount name"], answer: 1, explain: "ca.key signs client certificates trusted by the API server." },
    { d: "components", q: "Pod-to-pod traffic is unencrypted by default. Which provides encryption?", options: ["NetworkPolicy", "Service mesh mTLS or CNI encryption (WireGuard/IPsec)", "RBAC", "ResourceQuota"], answer: 1, explain: "NetworkPolicies filter but don't encrypt." },
    { d: "fundamentals", q: "Which replaced PodSecurityPolicy?", options: ["Pod Security Admission", "NetworkPolicy", "RuntimeClass", "LimitRange"], answer: 0, explain: "PSP was removed in 1.25; PSA enforces the Pod Security Standards." },
    { d: "fundamentals", q: "Which PSA label rejects non-compliant pods?", options: ["audit", "warn", "enforce", "deny"], answer: 2, explain: "enforce rejects; audit and warn only report." },
    { d: "fundamentals", q: "Which object grants a Role's permissions to a user?", options: ["ClusterRole", "RoleBinding", "ServiceAccount", "NetworkPolicy"], answer: 1, explain: "RoleBindings connect subjects to Roles (or ClusterRoles) within a namespace." },
    { d: "fundamentals", q: "By default, how are Secrets stored in etcd?", options: ["AES encrypted", "Base64-encoded only", "Hashed", "Not stored"], answer: 1, explain: "Enable encryption at rest to protect them." },
    { d: "fundamentals", q: "What does a NetworkPolicy with podSelector {} and policyTypes [Ingress] and no rules do?", options: ["Allows all", "Denies all ingress to pods in the namespace", "Denies egress", "Nothing"], answer: 1, explain: "It's a default-deny ingress policy." },
    { d: "fundamentals", q: "Which audit level records who accessed a Secret without its contents?", options: ["None", "Metadata", "Request", "RequestResponse"], answer: 1, explain: "Metadata excludes request and response bodies." },
    { d: "fundamentals", q: "Which is NOT a Kubernetes authentication method?", options: ["X.509 client certificates", "OIDC tokens", "ServiceAccount tokens", "RoleBindings"], answer: 3, explain: "RoleBindings are for authorization." },
    { d: "threat", q: "Which is a persistence technique?", options: ["Reading a ConfigMap", "Adding a static pod manifest to a node", "Running kubectl get pods", "Scaling a Deployment"], answer: 1, explain: "Static pods are recreated by the kubelet even if deleted via the API." },
    { d: "threat", q: "A pod mounts hostPath / with privileged: true. Main risk?", options: ["DoS", "Container escape and node takeover", "DNS failure", "Slower startup"], answer: 1, explain: "Full host filesystem plus privileges enables escape." },
    { d: "threat", q: "Which API server feature protects against request floods from one client?", options: ["API Priority and Fairness", "NodeRestriction", "PodSecurity", "Audit logging"], answer: 0, explain: "APF queues and limits requests by priority level and flow." },
    { d: "threat", q: "An attacker in a pod reaches 169.254.169.254. What are they after?", options: ["Cluster DNS", "Cloud instance metadata and credentials", "etcd", "The kubelet"], answer: 1, explain: "The metadata service can return cloud IAM credentials." },
    { d: "threat", q: "Where is a trust boundary in Kubernetes?", options: ["Between two containers' log lines", "Between a container and its host node", "Inside a single process", "Between two labels"], answer: 1, explain: "Container isolation separates less-trusted workloads from the node." },
    { d: "threat", q: "Which RBAC verb lets a user grant permissions they don't have?", options: ["get", "escalate", "list", "watch"], answer: 1, explain: "escalate (and bind) allow creating roles or bindings beyond your own permissions." },
    { d: "platform", q: "Which CNCF project is a container registry with scanning?", options: ["Harbor", "Falco", "Envoy", "Vitess"], answer: 0, explain: "Harbor is a graduated registry project." },
    { d: "platform", q: "What does Sigstore's cosign do?", options: ["Scans for CVEs", "Signs and verifies container images", "Runs pods", "Encrypts etcd"], answer: 1, explain: "cosign handles signing and verification." },
    { d: "platform", q: "Which admission plugin forces image pulls with credentials every time?", options: ["AlwaysPullImages", "NodeRestriction", "LimitRanger", "PodSecurity"], answer: 0, explain: "It stops pods using images cached on a node without authorisation." },
    { d: "platform", q: "Which tool automates TLS certificates for workloads?", options: ["cert-manager", "kube-proxy", "CoreDNS", "kubeadm"], answer: 0, explain: "cert-manager issues and renews certificates from many issuers." },
    { d: "platform", q: "For security policy webhooks, which failurePolicy is safer?", options: ["Ignore", "Fail", "Retry", "Warn"], answer: 1, explain: "Fail rejects requests if the webhook can't be reached (fail closed)." },
    { d: "compliance", q: "Which document gives specific, testable Kubernetes configuration checks?", options: ["CIS Kubernetes Benchmark", "STRIDE", "MITRE ATT&CK", "SLSA"], answer: 0, explain: "kube-bench automates the CIS checks." },
    { d: "compliance", q: "In STRIDE, a stolen ServiceAccount token used to call the API is mainly...", options: ["Tampering", "Spoofing", "Repudiation", "DoS"], answer: 1, explain: "The attacker pretends to be someone else." },
    { d: "compliance", q: "Which are SBOM formats?", options: ["SPDX and CycloneDX", "OCI and CRI", "JSON and TOML", "X.509 and PEM"], answer: 0, explain: "SPDX and CycloneDX are the two main standards." },
    { d: "compliance", q: "Which NIST publication covers application container security?", options: ["SP 800-53", "SP 800-190", "SP 800-63", "FIPS 140"], answer: 1, explain: "NIST SP 800-190 is the Application Container Security Guide." }
  ],
  labs: [],
  cheatsheet: [
    { group: "Security terms", items: [
      { t: "4Cs", d: "Cloud, Cluster, Container, Code." },
      { t: "Pod Security Standards", d: "Privileged, Baseline, Restricted; enforced per namespace by Pod Security Admission (enforce, audit, warn)." },
      { t: "RBAC", d: "Role/ClusterRole (permissions) + RoleBinding/ClusterRoleBinding (who gets them). Additive only." },
      { t: "NetworkPolicy", d: "Selected pods become isolated; only allowed traffic passes. Requires a supporting CNI." },
      { t: "Encryption at rest", d: "EncryptionConfiguration + --encryption-provider-config; KMS v2 recommended." },
      { t: "Audit logging", d: "Policy levels None, Metadata, Request, RequestResponse; first matching rule wins." },
      { t: "Admission control", d: "Mutating then validating; built-ins, ValidatingAdmissionPolicy, webhooks, Gatekeeper, Kyverno." },
      { t: "RuntimeClass", d: "Selects a runtime handler, e.g. gVisor (runsc) or Kata, for stronger isolation." },
      { t: "seccomp / AppArmor / SELinux", d: "Kernel controls on syscalls / file and capability access / mandatory access control." }
    ]},
    { group: "Frameworks and tools", items: [
      { t: "CIS Benchmark / kube-bench", d: "Concrete secure settings for components, and the tool that checks them." },
      { t: "STRIDE", d: "Spoofing, Tampering, Repudiation, Information disclosure, DoS, Elevation of privilege." },
      { t: "MITRE ATT&CK", d: "Catalogue of attacker tactics and techniques, with a containers matrix." },
      { t: "SLSA / SBOM / Sigstore", d: "Build integrity levels / component inventory (SPDX, CycloneDX) / signing (cosign, Rekor, Fulcio)." },
      { t: "Trivy, Grype", d: "Vulnerability and misconfiguration scanning." },
      { t: "Kubescape", d: "Posture scanning against NSA/CISA, MITRE, CIS." },
      { t: "Falco", d: "Runtime threat detection from syscalls." },
      { t: "Harbor", d: "Registry with scanning, RBAC and signing." }
    ]}
  ],
  tips: [
    "KCSA is multiple choice and conceptual. Understand why each control exists and which threat it mitigates.",
    "Map threats to mitigations: that's the core of the Threat Model and Fundamentals domains.",
    "Know component-level hardening: API server, etcd, kubelet, controller manager, scheduler.",
    "Learn the frameworks by name and purpose: CIS, NIST, STRIDE, MITRE ATT&CK, SLSA.",
    "Recognise tools: kube-bench, Trivy, Falco, Kubescape, Gatekeeper, Kyverno, cosign, Harbor.",
    "Aim for well above 75% on the mock exam before booking."
  ]
};
