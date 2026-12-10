/* CKS content (several lessons are shared with KCSA). */
window.CERT_DATA = window.CERT_DATA || {};

window.CKA_COURSE.lessons.push(
  { id: "c1", m: "x", title: "Cluster setup: CIS benchmarks, Ingress TLS, metadata and binaries", mins: 18,
    body: `
<h3>Restrict cluster-level access with NetworkPolicies</h3>
<p>Start every namespace from <b>default deny</b>, then allow only what's needed. Remember that NetworkPolicies are only enforced by a CNI that supports them.</p>
<pre>apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: prod }
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
# then allow DNS for everyone
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: allow-dns, namespace: prod }
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
      podSelector: { matchLabels: { k8s-app: kube-dns } }
    ports:
    - { protocol: UDP, port: 53 }
    - { protocol: TCP, port: 53 }</pre>
<h3>CIS Kubernetes Benchmark with kube-bench</h3>
<p>The <b>CIS Benchmark</b> is a checklist of secure settings for the API server, controller manager, scheduler, etcd and kubelet. <b>kube-bench</b> (by Aqua) runs those checks and prints a remediation for each failure.</p>
<pre>kube-bench run --targets master          # control plane checks
kube-bench run --targets node            # kubelet checks
kube-bench run --targets master --check 1.2.16   # a single check</pre>
<p>Typical findings and fixes:</p>
<table class="tbl">
<tr><th>Component</th><th>Setting</th><th>Where</th></tr>
<tr><td>kube-apiserver</td><td><code>--anonymous-auth=false</code>, <code>--profiling=false</code>, <code>--authorization-mode=Node,RBAC</code>, <code>--enable-admission-plugins=...NodeRestriction</code>, audit log flags</td><td><code>/etc/kubernetes/manifests/kube-apiserver.yaml</code></td></tr>
<tr><td>kube-controller-manager / scheduler</td><td><code>--profiling=false</code>, <code>--bind-address=127.0.0.1</code></td><td>their static pod manifests</td></tr>
<tr><td>etcd</td><td><code>--client-cert-auth=true</code>, <code>--auto-tls=false</code>, data dir permissions 700</td><td><code>etcd.yaml</code></td></tr>
<tr><td>kubelet</td><td><code>authentication.anonymous.enabled: false</code>, <code>authorization.mode: Webhook</code>, <code>readOnlyPort: 0</code>, <code>protectKernelDefaults: true</code></td><td><code>/var/lib/kubelet/config.yaml</code>, then restart kubelet</td></tr>
<tr><td>Files</td><td>Manifests and kubeconfigs 600 (or stricter), owned by root</td><td><code>chmod</code>/<code>chown</code></td></tr>
</table>
<h3>Ingress with TLS</h3>
<pre>openssl req -x509 -nodes -days 365 -newkey rsa:2048 \\
  -keyout tls.key -out tls.crt -subj "/CN=secure.example.com"
kubectl create secret tls secure-tls --cert=tls.crt --key=tls.key -n web

spec:
  ingressClassName: nginx
  tls:
  - hosts: [secure.example.com]
    secretName: secure-tls
  rules:
  - host: secure.example.com
    http: ...

curl -kv https://secure.example.com --resolve secure.example.com:443:NODE_IP</pre>
<p>ingress-nginx redirects HTTP to HTTPS by default once TLS is configured.</p>
<h3>Protect node metadata and endpoints</h3>
<p>Cloud VMs expose an instance metadata service at <code>169.254.169.254</code> that can hand out cloud credentials. Block pods from reaching it with an egress policy that allows everything except that address:</p>
<pre>egress:
- to:
  - ipBlock:
      cidr: 0.0.0.0/0
      except: [169.254.169.254/32]</pre>
<p>Also protect node endpoints: kubelet port 10250 requires authentication and authorisation (anonymous off, Webhook mode), and the read-only port 10255 should be off.</p>
<h3>Verify platform binaries</h3>
<p>Compare downloaded binaries against the published checksums before using them:</p>
<pre>sha512sum kubernetes-server-linux-amd64.tar.gz
# compare with the value on the release page / CHANGELOG
echo "EXPECTEDHASH  kubectl" | sha512sum --check
kubectl version --client; kubelet --version</pre>`,
    keys: ["Default-deny NetworkPolicies everywhere, then allow what's needed (including DNS).",
      "kube-bench checks CIS settings and suggests a fix for each failure.",
      "TLS Ingress: kubectl create secret tls, then tls.hosts + secretName.",
      "Block 169.254.169.254 with an ipBlock except to protect cloud metadata.",
      "Verify binaries with sha512sum against the release checksums."],
    check: [
      { q: "kube-bench reports the kubelet allows anonymous requests. Where do you fix it?", options: ["kube-apiserver.yaml", "/var/lib/kubelet/config.yaml (authentication.anonymous.enabled: false)", "The CoreDNS ConfigMap", "etcd.yaml"], answer: 1,
        explain: "Set it in the kubelet config, then systemctl restart kubelet." },
      { q: "How do you stop pods from reaching the cloud metadata endpoint?", options: ["Delete the node", "Egress NetworkPolicy with ipBlock except 169.254.169.254/32", "Disable CoreDNS", "Use a NodePort"], answer: 1,
        explain: "Allow egress to 0.0.0.0/0 except the metadata address for the selected pods." }
    ] },

  { id: "c2", m: "x", title: "Cluster hardening: RBAC, ServiceAccounts, API access and upgrades", mins: 15,
    body: `
<h3>Least-privilege RBAC</h3>
<ul>
<li>Grant only the verbs and resources needed, in the narrowest scope (Role over ClusterRole).</li>
<li>Avoid wildcards (<code>*</code>) and dangerous permissions: <code>secrets</code> get/list, <code>pods/exec</code>, <code>create pods</code> (can mount any ServiceAccount), <code>escalate</code>, <code>bind</code>, <code>impersonate</code>, and anything on nodes/proxy.</li>
<li>Review who has <code>cluster-admin</code>.</li>
</ul>
<pre>kubectl get clusterrolebindings -o wide | grep cluster-admin
kubectl auth can-i --list --as=system:serviceaccount:app:web -n app
kubectl describe role,rolebinding -n app</pre>
<h3>ServiceAccounts</h3>
<ul>
<li>Don't use the <code>default</code> ServiceAccount for apps; create one per app with only the rights it needs.</li>
<li>Disable token mounting where pods don't call the API: <code>automountServiceAccountToken: false</code> on the ServiceAccount (affects all its pods) or the pod.</li>
<li>Since 1.24, ServiceAccounts don't get long-lived Secret tokens automatically; pods get short-lived, auto-rotated projected tokens.</li>
</ul>
<pre>apiVersion: v1
kind: ServiceAccount
metadata: { name: default, namespace: app }
automountServiceAccountToken: false</pre>
<h3>Restrict access to the API</h3>
<table class="tbl">
<tr><th>Control</th><th>How</th></tr>
<tr><td>No anonymous access</td><td><code>--anonymous-auth=false</code> (note: health checks may need it, or allow /livez only)</td></tr>
<tr><td>Authorization</td><td><code>--authorization-mode=Node,RBAC</code> (never AlwaysAllow)</td></tr>
<tr><td>Node isolation</td><td><code>NodeRestriction</code> admission plugin: kubelets can only modify their own Node and pods</td></tr>
<tr><td>Network</td><td>Don't expose 6443 publicly; firewall to admin networks; don't expose the insecure port (removed in modern versions)</td></tr>
<tr><td>Kubeconfigs</td><td>Protect admin.conf; issue per-user certificates or OIDC instead of sharing</td></tr>
</table>
<pre># check whether the API allows anonymous requests from a pod or node
curl -k https://KUBERNETES_API:6443/api/v1/namespaces
# 401 = anonymous disabled; 403 = anonymous allowed but unauthorised</pre>
<p>After editing the kube-apiserver manifest, wait for the pod to restart and check it's healthy: <code>crictl ps | grep apiserver</code>.</p>
<h3>Upgrade to avoid vulnerabilities</h3>
<p>Each minor release is supported for about 14 months; patch releases contain security fixes. Upgrade with kubeadm one minor at a time (see the CKA upgrade lesson). The exam may ask you to upgrade a node to a specific patch version.</p>`,
    keys: ["Least privilege: narrow Roles, no wildcards, watch secrets, pods/exec, escalate, bind, impersonate.",
      "Per-app ServiceAccounts; automountServiceAccountToken: false when not needed.",
      "API server: anonymous-auth false, Node,RBAC authorization, NodeRestriction admission.",
      "Keep clusters on supported patch releases."],
    check: [
      { q: "Which admission plugin stops a kubelet from modifying other nodes' objects?", options: ["PodSecurity", "NodeRestriction", "LimitRanger", "AlwaysPullImages"], answer: 1,
        explain: "NodeRestriction limits what each kubelet can change to its own Node and its pods." },
      { q: "Which RBAC permission lets a user effectively gain any ServiceAccount's rights in a namespace?", options: ["get configmaps", "create pods", "list services", "watch events"], answer: 1,
        explain: "Anyone who can create pods can run a pod as any ServiceAccount in that namespace and use its token." }
    ] },

  { id: "c3", m: "x", title: "System hardening: OS footprint, IAM, network, AppArmor and seccomp", mins: 18,
    body: `
<h3>Minimise the host OS footprint</h3>
<ul>
<li>Use minimal, container-optimised OSes where possible (e.g. Bottlerocket, Talos, Flatcar).</li>
<li>Remove or disable unneeded packages and services: <code>systemctl list-units --type=service --state=running</code>, <code>systemctl disable --now SERVICE</code>, <code>apt remove PACKAGE</code>.</li>
<li>Find and close unexpected listening ports: <code>ss -tlpn</code> or <code>netstat -tlpn</code>, then stop the owning process/service.</li>
<li>Remove unneeded users and SUID binaries; disable unused kernel modules (<code>/etc/modprobe.d/blacklist.conf</code>).</li>
</ul>
<h3>Least-privilege identity and access</h3>
<ul>
<li>Nodes and pods should get only the cloud IAM permissions they need; use workload identity (per-pod cloud roles) rather than node-wide credentials.</li>
<li>Restrict SSH access, disable root login and password auth, use sudo instead of shared root.</li>
</ul>
<h3>Minimise external network access</h3>
<p>Firewall nodes so only the necessary ports are reachable (6443 from admins and nodes, 10250 from the control plane, NodePorts only if used). Use <code>ufw</code> or cloud security groups.</p>
<h3>AppArmor</h3>
<p>AppArmor profiles limit what files, capabilities and network access a program has. Profiles must be <b>loaded on the node</b> where the pod runs.</p>
<pre># on the node
apparmor_parser -q /etc/apparmor.d/k8s-deny-write   # load (enforce)
aa-status | grep k8s-deny-write

# in the pod (Kubernetes 1.30+ field)
spec:
  containers:
  - name: app
    securityContext:
      appArmorProfile:
        type: Localhost
        localhostProfile: k8s-deny-write
# older clusters: annotation
#   container.apparmor.security.beta.kubernetes.io/app: localhost/k8s-deny-write</pre>
<p>A pod referencing a profile that isn't loaded fails to start (Blocked / CreateContainerError).</p>
<h3>seccomp</h3>
<p>seccomp filters which <b>system calls</b> a container may make. <code>RuntimeDefault</code> is the runtime's sensible default profile; custom profiles go in the kubelet's seccomp directory, <code>/var/lib/kubelet/seccomp/</code>.</p>
<pre>securityContext:
  seccompProfile:
    type: RuntimeDefault            # or Localhost / Unconfined

securityContext:
  seccompProfile:
    type: Localhost
    localhostProfile: profiles/audit.json   # relative to /var/lib/kubelet/seccomp/</pre>
<pre>{ "defaultAction": "SCMP_ACT_ERRNO",
  "architectures": ["SCMP_ARCH_X86_64"],
  "syscalls": [ { "names": ["read", "write", "exit", "exit_group", "futex"], "action": "SCMP_ACT_ALLOW" } ] }</pre>
<p><code>SCMP_ACT_LOG</code> logs instead of blocking, which helps when building a profile.</p>`,
    keys: ["Remove unneeded packages, services, users and open ports from nodes.",
      "Use least-privilege IAM and workload identity; restrict SSH.",
      "AppArmor profiles must be loaded on the node; reference them with appArmorProfile (or the annotation).",
      "seccomp RuntimeDefault for everything; custom profiles live under /var/lib/kubelet/seccomp/."],
    check: [
      { q: "A pod with a Localhost AppArmor profile won't start. What's the likely cause?", options: ["The image is too big", "The profile isn't loaded on the node the pod was scheduled to", "seccomp is disabled", "The namespace lacks a label"], answer: 1,
        explain: "AppArmor profiles are per node. Load it with apparmor_parser on every node that can run the pod, or pin the pod." },
      { q: "Where do Localhost seccomp profile paths resolve from by default?", options: ["/etc/seccomp", "/var/lib/kubelet/seccomp/", "/etc/kubernetes/seccomp", "The container image"], answer: 1,
        explain: "localhostProfile is relative to the kubelet's seccomp directory." }
    ] },

  { id: "c4", m: "x", title: "Pod Security Standards and Pod Security Admission", mins: 12,
    body: `
<p>The <b>Pod Security Standards</b> define three levels of pod restrictions:</p>
<table class="tbl">
<tr><th>Level</th><th>Allows</th></tr>
<tr><td><b>Privileged</b></td><td>Anything. For trusted system workloads.</td></tr>
<tr><td><b>Baseline</b></td><td>Blocks known privilege escalations: no privileged containers, hostNetwork/hostPID/hostIPC, hostPath volumes, host ports, added dangerous capabilities, or unsafe sysctls.</td></tr>
<tr><td><b>Restricted</b></td><td>Baseline plus hardening: runAsNonRoot, allowPrivilegeEscalation: false, drop ALL capabilities (only NET_BIND_SERVICE may be added), seccomp RuntimeDefault or Localhost, limited volume types.</td></tr>
</table>
<p><b>Pod Security Admission (PSA)</b> is the built-in admission controller that enforces these levels <b>per namespace using labels</b>. It replaced PodSecurityPolicy, which was removed in 1.25.</p>
<table class="tbl">
<tr><th>Mode</th><th>Effect on violating pods</th></tr>
<tr><td><code>enforce</code></td><td>Rejected</td></tr>
<tr><td><code>audit</code></td><td>Allowed, recorded in the audit log</td></tr>
<tr><td><code>warn</code></td><td>Allowed, warning shown to the user</td></tr>
</table>
<pre>kubectl label ns prod \\
  pod-security.kubernetes.io/enforce=restricted \\
  pod-security.kubernetes.io/enforce-version=latest \\
  pod-security.kubernetes.io/warn=restricted \\
  pod-security.kubernetes.io/audit=restricted

# dry-run: what would break?
kubectl label --dry-run=server --overwrite ns prod pod-security.kubernetes.io/enforce=restricted</pre>
<p>Enforcement applies to <b>pods</b>. A Deployment whose pods violate the policy is still created, but its ReplicaSet can't create pods; look at <code>kubectl describe rs</code> or events for "violates PodSecurity".</p>
<p>A cluster-wide default can be set with an <code>AdmissionConfiguration</code> file for the PodSecurity plugin (passed via <code>--admission-control-config-file</code>), including exempt namespaces, users or runtime classes.</p>
<p>For rules beyond the three levels (allowed registries, required labels), use policy engines: <b>OPA Gatekeeper</b>, <b>Kyverno</b>, or built-in <b>ValidatingAdmissionPolicy</b> (CEL expressions).</p>`,
    keys: ["Three levels: Privileged, Baseline, Restricted.",
      "PSA enforces them per namespace with pod-security.kubernetes.io/MODE=LEVEL labels.",
      "Modes: enforce rejects, audit logs, warn warns.",
      "Violations by controllers show up in ReplicaSet events, not on the Deployment."],
    check: [
      { q: "Which label rejects pods that don't meet Restricted in namespace prod?", options: ["pod-security.kubernetes.io/audit=restricted", "pod-security.kubernetes.io/enforce=restricted", "security=restricted", "psa/level=restricted"], answer: 1,
        explain: "The enforce mode rejects; audit and warn only report." },
      { q: "Which is allowed under Baseline but not Restricted?", options: ["privileged: true", "hostNetwork: true", "Running as root", "hostPath volumes"], answer: 2,
        explain: "Baseline doesn't require non-root; Restricted requires runAsNonRoot. The others are blocked by both." }
    ] },

  { id: "c5", m: "x", title: "Managing Secrets securely and encryption at rest", mins: 12,
    body: `
<p>By default, Secrets are stored in etcd <b>unencrypted</b> (only base64). Anyone with etcd access, or an etcd backup, can read them.</p>
<h3>Encryption at rest</h3>
<pre># /etc/kubernetes/enc/enc.yaml
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources: [secrets]
  providers:
  - aescbc:                    # first provider encrypts new writes
      keys:
      - name: key1
        secret: BASE64_32_BYTE_KEY     # head -c 32 /dev/urandom | base64
  - identity: {}               # still able to read old unencrypted data</pre>
<p>Add <code>--encryption-provider-config=/etc/kubernetes/enc/enc.yaml</code> to kube-apiserver and mount the directory into the pod (volume + volumeMount, hostPath). Providers: <code>identity</code> (none), <code>aescbc</code>, <code>aesgcm</code>, <code>secretbox</code>, and <code>kms</code> (v2), which keeps keys in an external KMS and is the recommended production option.</p>
<p>Existing Secrets stay unencrypted until rewritten:</p>
<pre>kubectl get secrets -A -o json | kubectl replace -f -</pre>
<p>Verify by reading etcd directly. Encrypted values start with <code>k8s:enc:aescbc:v1:key1</code>:</p>
<pre>ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 \\
  --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt \\
  --key=/etc/kubernetes/pki/etcd/server.key \\
  get /registry/secrets/default/my-secret | hexdump -C | head</pre>
<h3>Other Secret practices</h3>
<ul>
<li>Restrict <code>get/list/watch</code> on secrets with RBAC; <code>list</code> returns contents too.</li>
<li>Prefer mounting Secrets as files over env vars (env vars leak into logs, crash dumps and child processes).</li>
<li>Use external secret managers (Vault, cloud secret managers) via the Secrets Store CSI driver or External Secrets Operator.</li>
<li>Mark static Secrets <code>immutable: true</code> to prevent accidental changes.</li>
</ul>
<p>Reading a secret in the exam: <code>kubectl get secret s -o jsonpath='{.data.password}' | base64 -d</code>.</p>`,
    keys: ["Secrets are only base64 in etcd until encryption at rest is configured.",
      "EncryptionConfiguration + --encryption-provider-config; the first provider encrypts.",
      "Rewrite existing Secrets to encrypt them; verify with etcdctl get.",
      "Limit secret access with RBAC; prefer volumes over env vars; consider KMS or external managers."],
    check: [
      { q: "You added an EncryptionConfiguration with aescbc first. Old Secrets still show plain text in etcd. Why?", options: ["aescbc doesn't work", "Existing Secrets are only encrypted when they're rewritten", "etcd needs a restart", "identity must be first"], answer: 1,
        explain: "Replace all Secrets (kubectl get secrets -A -o json | kubectl replace -f -) to rewrite them encrypted." }
    ] },

  { id: "c6", m: "x", title: "Isolation: multi-tenancy, sandboxed runtimes and pod-to-pod encryption", mins: 12,
    body: `
<h3>Multi-tenancy</h3>
<p>Kubernetes namespaces are a soft boundary. To isolate tenants within one cluster, layer controls:</p>
<ul>
<li>Namespace per tenant, with RBAC scoped to it.</li>
<li>ResourceQuota and LimitRange to stop one tenant starving others.</li>
<li>Default-deny NetworkPolicies between namespaces.</li>
<li>Pod Security Admission (restricted) to stop host access.</li>
<li>Dedicated nodes with taints/tolerations and node affinity for sensitive tenants.</li>
<li>Stronger isolation: sandboxed runtimes, or separate clusters (hard multi-tenancy).</li>
</ul>
<h3>Sandboxed containers with RuntimeClass</h3>
<p>Normal containers share the host kernel. <b>gVisor</b> (runsc) intercepts syscalls with a user-space kernel; <b>Kata Containers</b> runs each pod in a lightweight VM. A <b>RuntimeClass</b> maps a name to a configured runtime handler.</p>
<pre>apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: { name: gvisor }
handler: runsc              # must match the handler configured in containerd
---
apiVersion: v1
kind: Pod
metadata: { name: sandboxed }
spec:
  runtimeClassName: gvisor
  containers:
  - { name: app, image: nginx:1.27 }</pre>
<pre>kubectl exec sandboxed -- dmesg     # gVisor prints its own kernel messages
kubectl exec sandboxed -- uname -r</pre>
<h3>Pod-to-pod encryption with Cilium</h3>
<p>Cilium can transparently encrypt traffic between nodes using <b>WireGuard</b> or <b>IPsec</b>, with no application changes. With Helm:</p>
<pre>helm upgrade cilium cilium/cilium -n kube-system --reuse-values \\
  --set encryption.enabled=true --set encryption.type=wireguard
cilium encryption status
kubectl -n kube-system exec ds/cilium -- cilium-dbg encrypt status</pre>
<p>Cilium also supports mutual authentication between workloads. A service mesh (Istio, Linkerd) can provide mTLS at layer 7 instead, with identities per workload.</p>`,
    keys: ["Multi-tenancy layers namespaces, RBAC, quotas, NetworkPolicies, PSA and dedicated nodes.",
      "RuntimeClass selects sandboxed runtimes like gVisor (runsc) or Kata.",
      "Cilium encrypts pod traffic with WireGuard or IPsec transparently.",
      "Service meshes provide mTLS between workloads."],
    check: [
      { q: "Which object lets a pod choose gVisor?", options: ["PodSecurityPolicy", "RuntimeClass", "SecurityContext", "StorageClass"], answer: 1,
        explain: "Set spec.runtimeClassName to a RuntimeClass whose handler is runsc." }
    ] },

  { id: "c7", m: "x", title: "Supply chain security", mins: 18,
    body: `
<p>Your supply chain is everything that goes into what runs: source code, dependencies, base images, build systems, registries and deployment tooling. Attackers target any weak link.</p>
<h3>Minimise base image footprint</h3>
<ul>
<li>Use minimal bases: <code>distroless</code>, <code>alpine</code>, <code>-slim</code> variants, or <code>scratch</code> for static binaries.</li>
<li>Multi-stage builds so compilers and package managers aren't shipped.</li>
<li>Pin versions (better: digests), don't use <code>:latest</code>.</li>
<li>Run as non-root (<code>USER</code>), remove shells and package managers where possible.</li>
</ul>
<h3>Understand your supply chain</h3>
<ul>
<li><b>SBOM</b> (Software Bill of Materials): a list of every component in an artifact, in SPDX or CycloneDX format. Generate with <code>syft</code> or <code>trivy</code>.</li>
<li>Secure CI/CD: protected branches, reviewed changes, isolated build runners, least-privilege pipeline credentials.</li>
<li>Use trusted artifact repositories (e.g. Harbor) with scanning and access control.</li>
<li><b>SLSA</b> is a framework of levels for build integrity and provenance.</li>
</ul>
<pre>trivy image --format cyclonedx --output sbom.json nginx:1.27
syft nginx:1.27 -o spdx-json > sbom.spdx.json
trivy sbom sbom.json                      # scan an SBOM</pre>
<h3>Scan images</h3>
<pre>trivy image nginx:1.27
trivy image --severity HIGH,CRITICAL nginx:1.27
trivy image --severity CRITICAL --exit-code 1 myapp:1.0   # fail CI on criticals
# find vulnerable images running in a namespace
kubectl get pods -n app -o jsonpath='{range .items[*]}{.spec.containers[*].image}{"\\n"}{end}' | sort -u</pre>
<h3>Secure the supply chain: allowed registries and signatures</h3>
<p>Sign images with <b>cosign</b> (Sigstore) and verify signatures before running them:</p>
<pre>cosign sign --key cosign.key reg.example.com/app@sha256:...
cosign verify --key cosign.pub reg.example.com/app:1.0</pre>
<p>Enforce at admission:</p>
<ul>
<li><b>ImagePolicyWebhook</b> admission plugin: the API server asks an external service to approve each image. Configured with <code>--enable-admission-plugins=...,ImagePolicyWebhook</code> and <code>--admission-control-config-file</code>, which points at a kubeconfig for the webhook. <code>defaultAllow: false</code> makes it fail closed.</li>
<li><b>Kyverno</b>, <b>OPA Gatekeeper</b> or <b>ValidatingAdmissionPolicy</b> rules such as "images must come from reg.example.com" or "images must be signed".</li>
</ul>
<pre>apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata: { name: allowed-registries }
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - { apiGroups: [""], apiVersions: [v1], operations: [CREATE, UPDATE], resources: [pods] }
  validations:
  - expression: "object.spec.containers.all(c, c.image.startsWith('reg.example.com/'))"
    message: "images must come from reg.example.com"
# plus a ValidatingAdmissionPolicyBinding to activate it</pre>
<h3>Static analysis of workloads and images</h3>
<pre>kubesec scan pod.yaml             # risk score and advice for a manifest
kube-linter lint deploy.yaml      # best-practice checks
trivy config ./manifests/         # misconfiguration scanning
hadolint Dockerfile               # Dockerfile linting</pre>
<p>Typical static-analysis findings: privileged containers, missing securityContext, root user, missing resource limits, <code>:latest</code> tags, secrets in env, writable root filesystem.</p>`,
    keys: ["Minimal, pinned, non-root base images built with multi-stage Dockerfiles.",
      "SBOMs (SPDX, CycloneDX) record what's in an image; trivy and syft generate them.",
      "Scan images with trivy; filter by --severity.",
      "Enforce registries and signatures at admission: ImagePolicyWebhook, Kyverno, Gatekeeper, ValidatingAdmissionPolicy.",
      "Static analysis: kubesec, kube-linter, trivy config, hadolint."],
    check: [
      { q: "Which command lists only HIGH and CRITICAL vulnerabilities in an image?", options: ["trivy image --severity HIGH,CRITICAL IMG", "kubesec scan IMG", "cosign verify IMG", "kube-bench IMG"], answer: 0,
        explain: "trivy filters by severity. kubesec scans manifests, cosign verifies signatures." },
      { q: "With ImagePolicyWebhook, what happens if the webhook is unreachable and defaultAllow is false?", options: ["Pods are allowed", "Pods are rejected", "The API server crashes", "Only system pods are rejected"], answer: 1,
        explain: "defaultAllow: false fails closed: no approval, no pod." }
    ] },

  { id: "c8", m: "x", title: "Runtime security: behaviour detection, audit logs and immutability", mins: 18,
    body: `
<h3>Behavioural analytics with Falco</h3>
<p><b>Falco</b> (CNCF graduated) watches kernel syscalls and Kubernetes events and alerts when behaviour matches rules: a shell spawned in a container, writes below <code>/etc</code>, reading sensitive files, unexpected outbound connections, package managers running in production.</p>
<pre>systemctl status falco
journalctl -u falco -f            # or: cat /var/log/syslog | grep falco
ls /etc/falco/                     # falco.yaml, falco_rules.yaml, falco_rules.local.yaml</pre>
<p>Put your changes in <code>falco_rules.local.yaml</code> (it overrides the defaults):</p>
<pre>- rule: Shell in container
  desc: A shell was started inside a container
  condition: spawned_process and container and proc.name in (bash, sh)
  output: "shell started (user=%user.name container=%container.name image=%container.image.repository cmd=%proc.cmdline)"
  priority: WARNING</pre>
<p>Exam tasks often ask you to find which pod triggered an alert and act on it, for example by scaling its Deployment to zero. Map the container ID from the alert to a pod with <code>crictl ps</code> / <code>crictl inspect</code>.</p>
<h3>Detecting threats and phases of an attack</h3>
<p>Frameworks like <b>MITRE ATT&amp;CK</b> (with its containers matrix) describe attack phases:</p>
<table class="tbl">
<tr><th>Phase</th><th>Kubernetes examples</th></tr>
<tr><td>Initial access</td><td>Vulnerable app, exposed dashboard, leaked kubeconfig</td></tr>
<tr><td>Execution</td><td><code>kubectl exec</code>, new pods, cron jobs</td></tr>
<tr><td>Persistence</td><td>Backdoor container, static pod, mutating webhook, new ServiceAccount token</td></tr>
<tr><td>Privilege escalation</td><td>Privileged pod, hostPath mount of /, node access</td></tr>
<tr><td>Credential access</td><td>Reading Secrets, ServiceAccount tokens, cloud metadata</td></tr>
<tr><td>Discovery and lateral movement</td><td>Querying the API, scanning the pod network</td></tr>
<tr><td>Impact</td><td>Crypto-mining, data theft, deletion</td></tr>
</table>
<p>Detection sources: Falco (runtime), audit logs (API activity), network flow logs, container and node logs.</p>
<h3>Immutable containers</h3>
<p>A container that can't change at runtime can't be easily tampered with:</p>
<pre>securityContext:
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false
  runAsNonRoot: true
# writable paths only where needed, via emptyDir</pre>
<p>Also avoid <code>privileged</code>, host namespaces and writable hostPath mounts. Find pods that aren't immutable:</p>
<pre>kubectl get pods -A -o json | jq -r '.items[] | select(.spec.containers[].securityContext.readOnlyRootFilesystem != true) | .metadata.namespace + "/" + .metadata.name'</pre>
<h3>Kubernetes audit logs</h3>
<p>Audit logging records who did what through the API. An <b>audit policy</b> decides what's logged at which level:</p>
<table class="tbl">
<tr><th>Level</th><th>Records</th></tr>
<tr><td>None</td><td>Nothing</td></tr>
<tr><td>Metadata</td><td>User, verb, resource, timestamp (no bodies)</td></tr>
<tr><td>Request</td><td>Metadata + request body</td></tr>
<tr><td>RequestResponse</td><td>Metadata + request and response bodies</td></tr>
</table>
<pre># /etc/kubernetes/audit/policy.yaml
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: [RequestReceived]
rules:
- level: None                     # rules match in order: first match wins
  resources: [{ group: "", resources: [events] }]
- level: Metadata
  resources: [{ group: "", resources: [secrets, configmaps] }]   # never log secret bodies
- level: RequestResponse
  verbs: [delete]
  resources: [{ group: "", resources: [pods] }]
- level: Metadata                 # catch-all</pre>
<pre># kube-apiserver flags
- --audit-policy-file=/etc/kubernetes/audit/policy.yaml
- --audit-log-path=/var/log/kubernetes/audit/audit.log
- --audit-log-maxage=30
- --audit-log-maxbackup=10
- --audit-log-maxsize=100
# and hostPath volumes + volumeMounts for the policy file and log directory</pre>
<pre>tail -f /var/log/kubernetes/audit/audit.log | jq 'select(.objectRef.resource=="secrets") | {user: .user.username, verb, ns: .objectRef.namespace}'</pre>`,
    keys: ["Falco detects suspicious runtime behaviour; customise falco_rules.local.yaml.",
      "MITRE ATT&CK phases help you investigate: access, execution, persistence, escalation, credential access, lateral movement, impact.",
      "Immutable containers: readOnlyRootFilesystem, no privilege escalation, non-root.",
      "Audit policy rules match first-to-last; levels None, Metadata, Request, RequestResponse.",
      "Audit needs --audit-policy-file, --audit-log-path and mounted volumes on the API server."],
    check: [
      { q: "An audit policy should never log Secret contents. Which level do you use for secrets?", options: ["RequestResponse", "Request", "Metadata", "None is the only option"], answer: 2,
        explain: "Metadata records who accessed which Secret without including bodies." },
      { q: "Where should you add a custom Falco rule so updates don't overwrite it?", options: ["falco_rules.yaml", "falco_rules.local.yaml", "falco.yaml", "/etc/kubernetes/manifests"], answer: 1,
        explain: "falco_rules.local.yaml is loaded after the defaults and is meant for local changes." }
    ] }
);

window.CERT_DATA.cks = {
  flashcards: [
    { d: "setup", q: "What does kube-bench do?", a: "Runs the CIS Kubernetes Benchmark checks against control plane and node components, and prints remediations for failures." },
    { d: "setup", q: "How do you block pods from the cloud metadata service?", a: "Egress NetworkPolicy with <pre>ipBlock:\n  cidr: 0.0.0.0/0\n  except: [169.254.169.254/32]</pre>" },
    { d: "setup", q: "How do you verify a Kubernetes binary?", a: "<pre>sha512sum kubelet</pre>and compare with the checksum published for that release." },
    { d: "hardening", q: "Key kube-apiserver hardening flags?", a: "<code>--anonymous-auth=false</code>, <code>--authorization-mode=Node,RBAC</code>, <code>--enable-admission-plugins=NodeRestriction,...</code>, <code>--profiling=false</code>, audit flags." },
    { d: "hardening", q: "How do you stop ServiceAccount tokens being mounted for a whole ServiceAccount?", a: "Set <code>automountServiceAccountToken: false</code> on the ServiceAccount object." },
    { d: "hardening", q: "Which RBAC permissions are dangerous?", a: "secrets get/list/watch, pods/exec, create pods, escalate, bind, impersonate, nodes/proxy, wildcards." },
    { d: "system", q: "How do you load an AppArmor profile and use it?", a: "<pre>apparmor_parser -q /etc/apparmor.d/profile\naa-status</pre>Pod: <code>securityContext.appArmorProfile: {type: Localhost, localhostProfile: NAME}</code>" },
    { d: "system", q: "Where do custom seccomp profiles live?", a: "Under the kubelet's <code>/var/lib/kubelet/seccomp/</code>; reference with <code>seccompProfile: {type: Localhost, localhostProfile: profiles/x.json}</code>." },
    { d: "system", q: "How do you find and stop an unnecessary listening service on a node?", a: "<pre>ss -tlpn\nsystemctl disable --now SERVICE</pre>" },
    { d: "micro", q: "What are the three Pod Security Standards levels?", a: "Privileged, Baseline, Restricted." },
    { d: "micro", q: "How do you enforce Restricted on a namespace?", a: "<pre>kubectl label ns prod pod-security.kubernetes.io/enforce=restricted</pre>" },
    { d: "micro", q: "How do you enable encryption at rest for Secrets?", a: "EncryptionConfiguration file → <code>--encryption-provider-config</code> on kube-apiserver (mount it), then rewrite existing secrets." },
    { d: "micro", q: "What is a RuntimeClass?", a: "An object mapping a name to a runtime handler (e.g. runsc for gVisor). Pods select it with <code>runtimeClassName</code>." },
    { d: "supply", q: "What is an SBOM and which formats exist?", a: "A Software Bill of Materials listing an artifact's components. Formats: SPDX and CycloneDX." },
    { d: "supply", q: "How do you scan an image for critical vulnerabilities?", a: "<pre>trivy image --severity CRITICAL nginx:1.27</pre>" },
    { d: "supply", q: "Tools for static analysis of manifests?", a: "kubesec, kube-linter, trivy config (and hadolint for Dockerfiles)." },
    { d: "supply", q: "How do you restrict which registries images come from?", a: "Admission control: ImagePolicyWebhook, Kyverno, OPA Gatekeeper, or ValidatingAdmissionPolicy." },
    { d: "runtime", q: "What are the audit levels?", a: "None, Metadata, Request, RequestResponse." },
    { d: "runtime", q: "Which kube-apiserver flags enable auditing?", a: "<code>--audit-policy-file</code>, <code>--audit-log-path</code>, plus maxage/maxbackup/maxsize, and hostPath volumes for both." },
    { d: "runtime", q: "What makes a container immutable?", a: "<code>readOnlyRootFilesystem: true</code>, no privilege escalation, non-root, no privileged mode or writable host mounts." }
  ],
  quiz: [
    { d: "setup", q: "Which tool checks a cluster against the CIS Kubernetes Benchmark?", options: ["trivy", "kube-bench", "falco", "kubesec"], answer: 1, explain: "kube-bench implements the CIS checks." },
    { d: "setup", q: "Where do you configure TLS for an Ingress?", options: ["In the Service", "spec.tls with hosts and a TLS Secret", "In the IngressClass", "kube-apiserver flags"], answer: 1, explain: "spec.tls lists hosts and the kubernetes.io/tls Secret holding the cert and key." },
    { d: "setup", q: "What's the cloud instance metadata IP to protect?", options: ["10.96.0.1", "169.254.169.254", "127.0.0.1", "192.168.0.1"], answer: 1, explain: "169.254.169.254 serves instance metadata and often credentials." },
    { d: "setup", q: "Which kubelet setting disables the unauthenticated read-only port?", options: ["readOnlyPort: 0", "anonymous: true", "authorization: AlwaysAllow", "port: 10250"], answer: 0, explain: "readOnlyPort: 0 turns off port 10255." },
    { d: "hardening", q: "Which authorization mode should never be used in production?", options: ["RBAC", "Node", "Webhook", "AlwaysAllow"], answer: 3, explain: "AlwaysAllow approves every request." },
    { d: "hardening", q: "Since Kubernetes 1.24, how do pods get ServiceAccount tokens?", options: ["Long-lived Secrets created automatically", "Short-lived projected tokens that rotate", "No tokens at all", "From etcd directly"], answer: 1, explain: "Bound, projected tokens with expiry are mounted by default." },
    { d: "hardening", q: "A user can create pods in a namespace. Why is that sensitive?", options: ["Pods use CPU", "They can run a pod as any ServiceAccount there and use its token", "Pods can delete nodes", "It's not sensitive"], answer: 1, explain: "Pod creation implies access to every ServiceAccount (and mounted Secret) in the namespace." },
    { d: "hardening", q: "Why upgrade clusters regularly?", options: ["To get new kubectl colours", "Patch releases fix security vulnerabilities and old minors lose support", "To reset RBAC", "To rotate etcd"], answer: 1, explain: "Unsupported versions no longer get security fixes." },
    { d: "system", q: "Which tool filters the system calls a container may use?", options: ["AppArmor", "seccomp", "SELinux", "cgroups"], answer: 1, explain: "seccomp filters syscalls; AppArmor and SELinux control file and capability access." },
    { d: "system", q: "Which command shows which processes listen on which ports?", options: ["ps aux", "ss -tlpn", "lsmod", "df -h"], answer: 1, explain: "ss (or netstat) -tlpn shows TCP listening sockets with owning processes." },
    { d: "system", q: "A pod with appArmorProfile Localhost 'deny-write' is stuck. On which node must the profile be loaded?", options: ["Control plane only", "The node where the pod is scheduled", "All nodes except workers", "It's stored in etcd"], answer: 1, explain: "Profiles are loaded into each node's kernel." },
    { d: "micro", q: "Which Pod Security level forbids running as root?", options: ["Privileged", "Baseline", "Restricted", "None"], answer: 2, explain: "Restricted requires runAsNonRoot." },
    { d: "micro", q: "Which PSA mode lets violating pods run but shows the user a warning?", options: ["enforce", "audit", "warn", "dry-run"], answer: 2, explain: "warn shows a warning; audit only records an annotation in the audit log." },
    { d: "micro", q: "In an EncryptionConfiguration, which provider is used to encrypt new data?", options: ["The last one", "The first one", "identity always", "A random one"], answer: 1, explain: "The first provider encrypts writes; all listed providers can decrypt reads." },
    { d: "micro", q: "Which runtime gives each pod its own lightweight VM?", options: ["runc", "gVisor", "Kata Containers", "containerd"], answer: 2, explain: "Kata uses lightweight VMs; gVisor uses a user-space kernel." },
    { d: "micro", q: "Which can Cilium use to encrypt pod-to-pod traffic?", options: ["WireGuard or IPsec", "SSH tunnels", "TLS in kube-proxy", "etcd encryption"], answer: 0, explain: "Cilium supports transparent WireGuard or IPsec encryption." },
    { d: "supply", q: "Which is a minimal base image approach?", options: ["ubuntu:latest", "distroless", "Full JDK image", "Image with build tools"], answer: 1, explain: "Distroless images contain only the app's runtime dependencies." },
    { d: "supply", q: "Which tool signs container images?", options: ["cosign", "trivy", "falco", "kubesec"], answer: 0, explain: "cosign (Sigstore) signs and verifies images." },
    { d: "supply", q: "Which tool gives a security risk score for a Kubernetes manifest?", options: ["kubesec", "kube-bench", "etcdctl", "crictl"], answer: 0, explain: "kubesec scan returns a score and advice." },
    { d: "supply", q: "Which built-in API object can reject pods using CEL expressions?", options: ["PodSecurityPolicy", "ValidatingAdmissionPolicy", "NetworkPolicy", "RuntimeClass"], answer: 1, explain: "ValidatingAdmissionPolicy evaluates CEL rules in the API server." },
    { d: "supply", q: "Which formats are SBOM standards?", options: ["SPDX and CycloneDX", "YAML and JSON", "OCI and CRI", "PEM and DER"], answer: 0, explain: "SPDX and CycloneDX are the two main SBOM formats." },
    { d: "runtime", q: "Which tool detects a shell being spawned in a running container?", options: ["trivy", "Falco", "kube-bench", "Helm"], answer: 1, explain: "Falco watches syscalls at runtime." },
    { d: "runtime", q: "Audit rules: the first rule matches secrets at None, a later one at RequestResponse. What gets logged for secrets?", options: ["RequestResponse", "Nothing", "Metadata", "Both"], answer: 1, explain: "The first matching rule wins." },
    { d: "runtime", q: "Which audit level includes request and response bodies?", options: ["Metadata", "Request", "RequestResponse", "Full"], answer: 2, explain: "RequestResponse logs both bodies." },
    { d: "runtime", q: "Which setting stops a process from changing files in the container image?", options: ["runAsNonRoot", "readOnlyRootFilesystem: true", "fsGroup", "privileged: false"], answer: 1, explain: "The root filesystem becomes read-only." },
    { d: "runtime", q: "An attacker adds a manifest to /etc/kubernetes/manifests on a node. Which attack phase is this?", options: ["Initial access", "Persistence", "Discovery", "Impact"], answer: 1, explain: "A static pod survives deletion through the API: a persistence technique." }
  ],
  labs: [
    { id: "cks-kubebench", d: "setup", title: "Fix CIS benchmark findings", difficulty: "Medium",
      task: "kube-bench reports: kube-apiserver profiling enabled; kubelet anonymous auth enabled; kubelet authorization mode AlwaysAllow. Fix all three.",
      solution: `# API server
vi /etc/kubernetes/manifests/kube-apiserver.yaml
    - --profiling=false
# wait for the apiserver to restart
watch crictl ps

# kubelet (on each node)
vi /var/lib/kubelet/config.yaml
authentication:
  anonymous:
    enabled: false
authorization:
  mode: Webhook
systemctl restart kubelet

kube-bench run --targets master,node | grep -E 'FAIL|profiling|anonymous'` },
    { id: "cks-metadata", d: "setup", title: "Block access to cloud metadata", difficulty: "Easy",
      task: "In namespace <code>app</code>, pods must not reach <code>169.254.169.254</code>, but all other egress must keep working.",
      solution: `cat <<EOF | kubectl apply -f -
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-metadata
  namespace: app
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except: [169.254.169.254/32]
EOF` },
    { id: "cks-sa", d: "hardening", title: "Lock down a ServiceAccount", difficulty: "Easy",
      task: "Create ServiceAccount <code>backend</code> in <code>app</code> with token automounting disabled. Make Deployment <code>backend</code> use it. Ensure it can only <code>get</code> ConfigMaps in <code>app</code>.",
      solution: `kubectl -n app create sa backend
kubectl -n app patch sa backend -p '{"automountServiceAccountToken": false}'
kubectl -n app set serviceaccount deploy/backend backend
kubectl -n app create role cm-reader --verb=get --resource=configmaps
kubectl -n app create rolebinding backend-cm --role=cm-reader --serviceaccount=app:backend
kubectl auth can-i list secrets -n app --as=system:serviceaccount:app:backend   # no` },
    { id: "cks-apparmor", d: "system", title: "Apply an AppArmor profile", difficulty: "Medium",
      task: "A profile <code>k8s-deny-write</code> exists at <code>/etc/apparmor.d/k8s-deny-write</code> on <code>node01</code>. Load it and run pod <code>writer</code> (busybox, sleep 3600) on node01 with that profile.",
      solution: `ssh node01
apparmor_parser -q /etc/apparmor.d/k8s-deny-write
aa-status | grep k8s-deny-write
exit

cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: writer
spec:
  nodeName: node01
  containers:
  - name: writer
    image: busybox
    command: ["sleep", "3600"]
    securityContext:
      appArmorProfile:
        type: Localhost
        localhostProfile: k8s-deny-write
EOF
kubectl exec writer -- touch /tmp/x    # should be denied` },
    { id: "cks-psa", d: "micro", title: "Enforce Pod Security Standards", difficulty: "Easy",
      task: "Enforce the <code>restricted</code> level on namespace <code>team</code>. Then fix Deployment <code>api</code> there so its pods are admitted.",
      solution: `kubectl label ns team pod-security.kubernetes.io/enforce=restricted --overwrite
kubectl -n team rollout restart deploy api
kubectl -n team describe rs | grep -i violates     # see what's wrong

kubectl -n team edit deploy api
    spec:
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        seccompProfile: { type: RuntimeDefault }
      containers:
      - name: api
        securityContext:
          allowPrivilegeEscalation: false
          capabilities: { drop: ["ALL"] }
kubectl -n team get pods` },
    { id: "cks-encrypt", d: "micro", title: "Encrypt Secrets at rest", difficulty: "Hard",
      task: "Configure the API server to encrypt Secrets with aescbc using a new key, and make sure all existing Secrets are encrypted.",
      solution: `mkdir -p /etc/kubernetes/enc
head -c 32 /dev/urandom | base64          # KEY
cat > /etc/kubernetes/enc/enc.yaml <<EOF
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources: [secrets]
  providers:
  - aescbc:
      keys:
      - name: key1
        secret: KEY
  - identity: {}
EOF

vi /etc/kubernetes/manifests/kube-apiserver.yaml
    - --encryption-provider-config=/etc/kubernetes/enc/enc.yaml
  volumeMounts:
  - { name: enc, mountPath: /etc/kubernetes/enc, readOnly: true }
  volumes:
  - { name: enc, hostPath: { path: /etc/kubernetes/enc, type: DirectoryOrCreate } }

# after the API server is back:
kubectl get secrets -A -o json | kubectl replace -f -
# verify one value starts with k8s:enc:aescbc:v1:key1 in etcd` },
    { id: "cks-gvisor", d: "micro", title: "Run a pod in gVisor", difficulty: "Easy",
      task: "The runsc handler is configured in containerd. Create RuntimeClass <code>gvisor</code> and run pod <code>sandbox</code> (nginx) with it.",
      solution: `cat <<EOF | kubectl apply -f -
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc
---
apiVersion: v1
kind: Pod
metadata:
  name: sandbox
spec:
  runtimeClassName: gvisor
  containers:
  - name: nginx
    image: nginx
EOF
kubectl exec sandbox -- dmesg | head -3     # gVisor messages` },
    { id: "cks-trivy", d: "supply", title: "Find and remove vulnerable images", difficulty: "Medium",
      task: "In namespace <code>legacy</code>, delete every pod whose image has CRITICAL vulnerabilities according to trivy.",
      solution: `kubectl -n legacy get pods -o custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image
for img in $(kubectl -n legacy get pods -o jsonpath='{.items[*].spec.containers[*].image}' | tr ' ' '\\n' | sort -u); do
  echo "== $img"; trivy image --severity CRITICAL --quiet "$img" | grep -E 'Total|CRITICAL' | head -2
done
kubectl -n legacy delete pod <pods-with-critical-images>` },
    { id: "cks-audit", d: "runtime", title: "Enable audit logging", difficulty: "Hard",
      task: "Enable audit logging to <code>/var/log/kubernetes/audit.log</code>, keeping 5 backups. Log Secret access at Metadata, pod deletions at RequestResponse, and nothing else.",
      solution: `mkdir -p /etc/kubernetes/audit
cat > /etc/kubernetes/audit/policy.yaml <<EOF
apiVersion: audit.k8s.io/v1
kind: Policy
rules:
- level: Metadata
  resources: [{ group: "", resources: [secrets] }]
- level: RequestResponse
  verbs: [delete]
  resources: [{ group: "", resources: [pods] }]
- level: None
EOF

vi /etc/kubernetes/manifests/kube-apiserver.yaml
    - --audit-policy-file=/etc/kubernetes/audit/policy.yaml
    - --audit-log-path=/var/log/kubernetes/audit.log
    - --audit-log-maxbackup=5
  volumeMounts:
  - { name: audit-policy, mountPath: /etc/kubernetes/audit, readOnly: true }
  - { name: audit-log, mountPath: /var/log/kubernetes }
  volumes:
  - { name: audit-policy, hostPath: { path: /etc/kubernetes/audit, type: Directory } }
  - { name: audit-log, hostPath: { path: /var/log/kubernetes, type: DirectoryOrCreate } }

tail -f /var/log/kubernetes/audit.log` },
    { id: "cks-falco", d: "runtime", title: "Investigate a Falco alert", difficulty: "Medium",
      task: "Falco is running on node01 and alerting on a shell spawned in a container. Find the pod responsible and scale its Deployment to 0.",
      solution: `ssh node01
journalctl -u falco --since "10 min ago" | grep -i shell
# note container_id or container name from the output
crictl ps --id <container-id>
crictl inspect <container-id> | grep -E 'io.kubernetes.pod.(name|namespace)'
exit
kubectl -n <ns> get pod <pod> -o jsonpath='{.metadata.ownerReferences[0].name}'   # ReplicaSet
kubectl -n <ns> scale deploy <deployment> --replicas=0` }
  ],
  cheatsheet: [
    { group: "Hardening checks", items: [
      { t: "CIS benchmark", c: "kube-bench run --targets master\nkube-bench run --targets node" },
      { t: "API server flags to know", c: "--anonymous-auth=false\n--authorization-mode=Node,RBAC\n--enable-admission-plugins=NodeRestriction\n--profiling=false\n--encryption-provider-config=...\n--audit-policy-file=... --audit-log-path=..." },
      { t: "Kubelet hardening (config.yaml)", c: "authentication.anonymous.enabled: false\nauthorization.mode: Webhook\nreadOnlyPort: 0" },
      { t: "Who has cluster-admin", c: "kubectl get clusterrolebindings -o wide | grep cluster-admin" },
      { t: "Pod Security Admission", c: "kubectl label ns prod pod-security.kubernetes.io/enforce=restricted" }
    ]},
    { group: "Node security", items: [
      { t: "Listening ports and services", c: "ss -tlpn\nsystemctl list-units --type=service --state=running\nsystemctl disable --now SERVICE" },
      { t: "AppArmor", c: "apparmor_parser -q /etc/apparmor.d/PROFILE\naa-status" },
      { t: "seccomp profile directory", c: "/var/lib/kubelet/seccomp/" },
      { t: "Verify a binary", c: "sha512sum /usr/bin/kubelet" }
    ]},
    { group: "Supply chain", items: [
      { t: "Scan images", c: "trivy image --severity HIGH,CRITICAL IMAGE" },
      { t: "SBOM", c: "trivy image --format cyclonedx -o sbom.json IMAGE\nsyft IMAGE -o spdx-json" },
      { t: "Static analysis", c: "kubesec scan pod.yaml\nkube-linter lint deploy.yaml\ntrivy config ./manifests" },
      { t: "Sign and verify", c: "cosign sign --key cosign.key IMAGE\ncosign verify --key cosign.pub IMAGE" }
    ]},
    { group: "Runtime and audit", items: [
      { t: "Falco", c: "journalctl -u falco -f\nvi /etc/falco/falco_rules.local.yaml\nsystemctl restart falco" },
      { t: "Container to pod", c: "crictl ps --id ID\ncrictl inspect ID | grep io.kubernetes.pod" },
      { t: "Read audit log", c: "tail -f /var/log/kubernetes/audit/audit.log | jq '{user: .user.username, verb, res: .objectRef.resource}'" },
      { t: "Encrypt existing secrets", c: "kubectl get secrets -A -o json | kubectl replace -f -" }
    ]}
  ],
  cheatsheetFrom: { cert: "cka", groups: ["Speed setup", "Troubleshooting"] },
  tips: [
    "CKS requires an active CKA. Make sure your admin skills are fast, because CKS tasks build on them.",
    "Many tasks edit the kube-apiserver manifest. Back it up first (cp to /root) and watch it restart with crictl ps.",
    "When a manifest change breaks the API server, check /var/log/pods and journalctl -u kubelet.",
    "Know the tools: kube-bench, trivy, kubesec, falco, apparmor_parser, cosign. Read their --help in the exam.",
    "For audit and encryption tasks, don't forget the hostPath volumes and volumeMounts.",
    "Restricted Pod Security needs: runAsNonRoot, no privilege escalation, drop ALL, seccomp RuntimeDefault."
  ]
};
