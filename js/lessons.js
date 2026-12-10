/* CKA course: modules and lessons. Lesson ids use letters and digits only (no hyphens). */
window.CKA_COURSE = {
  modules: [
    { id: "found", name: "Kubernetes foundations", domain: null,
      intro: "Start here if you're new to Kubernetes. This module covers the architecture, the API object model, kubectl and Pods, which every exam domain builds on." },
    { id: "arch", name: "Cluster Architecture, Installation & Configuration", domain: "arch",
      intro: "Build and run clusters: install with kubeadm, upgrade, back up etcd, control access with RBAC, package apps with Helm and Kustomize, and extend the API." },
    { id: "workloads", name: "Workloads & Scheduling", domain: "workloads",
      intro: "Run applications: Deployments and rollouts, configuration, resource management, autoscaling, and controlling where pods land." },
    { id: "network", name: "Services & Networking", domain: "network",
      intro: "How pods talk to each other and the outside world: the network model, Services, DNS, NetworkPolicies, Ingress and Gateway API." },
    { id: "storage", name: "Storage", domain: "storage",
      intro: "Keep data beyond a container's lifetime: volumes, PersistentVolumes, claims and StorageClasses." },
    { id: "trouble", name: "Troubleshooting", domain: "trouble",
      intro: "The largest domain. A repeatable method for fixing broken workloads, nodes, control plane components and networking." }
  ],

  lessons: [
    /* ======================= FOUNDATIONS ======================= */
    { id: "f1", m: "found", title: "What Kubernetes does and how a cluster is built", mins: 10,
      body: `
<p>Kubernetes is a system that keeps your containers running the way you described them. You declare the <b>desired state</b> ("run 3 copies of this image, reachable on port 80"), and Kubernetes keeps working to make the <b>actual state</b> match it: it restarts crashed containers, replaces failed nodes' pods and rolls out new versions.</p>
<p>A cluster has two parts: the <b>control plane</b>, which makes decisions, and the <b>worker nodes</b>, which run your containers.</p>
<figure class="diagram">{{ARCH_DIAGRAM}}<figcaption>Every component talks to the API server. Only the API server talks to etcd.</figcaption></figure>
<h3>Control plane components</h3>
<table class="tbl">
<tr><th>Component</th><th>What it does</th></tr>
<tr><td><code>kube-apiserver</code></td><td>The front door. Every kubectl command and every component goes through its REST API on port 6443. It authenticates, authorises and validates requests, then stores objects in etcd.</td></tr>
<tr><td><code>etcd</code></td><td>A consistent key-value store that holds the entire cluster state. Lose etcd without a backup and you lose the cluster.</td></tr>
<tr><td><code>kube-scheduler</code></td><td>Watches for pods without a node and picks one, based on resource requests, affinity, taints and other constraints.</td></tr>
<tr><td><code>kube-controller-manager</code></td><td>Runs the control loops (Deployment, ReplicaSet, Node, Job, ServiceAccount and more controllers) that move actual state towards desired state.</td></tr>
<tr><td><code>cloud-controller-manager</code></td><td>Optional. Talks to a cloud provider for load balancers, routes and node lifecycle.</td></tr>
</table>
<h3>Node components</h3>
<table class="tbl">
<tr><th>Component</th><th>What it does</th></tr>
<tr><td><code>kubelet</code></td><td>The agent on every node. It receives pod specs, asks the container runtime to start the containers, runs probes and reports status. It runs as a <b>systemd service</b>, not a pod.</td></tr>
<tr><td>Container runtime</td><td>Pulls images and runs containers, through the CRI. Usually <code>containerd</code> or CRI-O.</td></tr>
<tr><td><code>kube-proxy</code></td><td>Programs iptables, IPVS or nftables rules so Service IPs reach the right pods. Usually a DaemonSet.</td></tr>
</table>
<p>On a <b>kubeadm</b> cluster, the control plane components themselves run as <b>static pods</b>: the kubelet on the control plane node starts them from YAML files in <code>/etc/kubernetes/manifests</code>. This matters a lot for troubleshooting.</p>
<pre>kubectl get nodes -o wide
kubectl get pods -n kube-system
ls /etc/kubernetes/manifests</pre>`,
      keys: ["Desired state goes in through the API server and is stored in etcd; controllers reconcile actual state towards it.",
        "The scheduler only chooses a node; the kubelet on that node starts the containers.",
        "On kubeadm clusters, control plane components are static pods defined in /etc/kubernetes/manifests.",
        "The kubelet is a systemd service, so you debug it with systemctl and journalctl."],
      check: [
        { q: "Which component writes to etcd?", options: ["kube-scheduler", "kube-apiserver", "kubelet", "kube-controller-manager"], answer: 1,
          explain: "Only the API server talks to etcd. Every other component reads and writes cluster state through the API server." },
        { q: "A pod has been assigned to node01. Which component starts its containers?", options: ["kube-scheduler", "kube-proxy", "The kubelet on node01", "kube-controller-manager"], answer: 2,
          explain: "The scheduler writes the node name into the pod. The kubelet on that node then tells the container runtime to start the containers." }
      ] },

    { id: "f2", m: "found", title: "Objects, YAML and the API", mins: 10,
      body: `
<p>Everything in Kubernetes is an <b>object</b> stored through the API: Pods, Deployments, Services, Nodes and so on. Each object has the same top-level shape:</p>
<pre>apiVersion: apps/v1        # API group and version
kind: Deployment           # object type
metadata:
  name: web
  namespace: shop
  labels:
    app: web
spec:                      # desired state (you write this)
  replicas: 3
  ...
status:                    # actual state (Kubernetes writes this)
  readyReplicas: 3</pre>
<h3>Labels and selectors</h3>
<p><b>Labels</b> are key/value tags on objects. <b>Selectors</b> pick objects by label. This is how a Deployment finds its pods, a Service finds its endpoints and a NetworkPolicy finds what it protects. Most "it doesn't connect" bugs are selector mismatches.</p>
<pre>kubectl get pods --show-labels
kubectl get pods -l app=web,tier!=cache
kubectl label pod web-1 env=prod</pre>
<h3>Namespaces</h3>
<p>Namespaces divide a cluster into named groups. Names must be unique within a namespace. Some resources are <b>cluster-scoped</b> and don't belong to any namespace: Nodes, PersistentVolumes, StorageClasses, ClusterRoles, Namespaces themselves.</p>
<pre>kubectl api-resources --namespaced=false
kubectl get pods -A          # all namespaces</pre>
<h3>Imperative vs declarative</h3>
<p><b>Imperative</b> commands (<code>kubectl create</code>, <code>run</code>, <code>expose</code>, <code>scale</code>) are fast for the exam. <b>Declarative</b> files with <code>kubectl apply -f</code> are how you'd manage production. In the exam, combine them: generate YAML imperatively, edit it, then apply it.</p>
<pre>kubectl create deploy web --image=nginx --replicas=3 --dry-run=client -o yaml > web.yaml
vim web.yaml
kubectl apply -f web.yaml</pre>
<h3>Finding fields</h3>
<p>You can't memorise every field. <code>kubectl explain</code> shows the schema from the live cluster, and kubernetes.io/docs is allowed during the exam.</p>
<pre>kubectl explain deployment.spec.strategy
kubectl explain pod.spec.containers --recursive | less</pre>`,
      keys: ["Every object has apiVersion, kind, metadata and spec; status is written by the system.",
        "Labels and selectors connect objects together. Check them first when things don't connect.",
        "Some resources are cluster-scoped: nodes, PVs, StorageClasses, ClusterRoles, namespaces.",
        "Generate YAML with --dry-run=client -o yaml, edit it, then apply it."],
      check: [
        { q: "Which of these is cluster-scoped?", options: ["PersistentVolumeClaim", "Service", "PersistentVolume", "ConfigMap"], answer: 2,
          explain: "PersistentVolumes are cluster-scoped. PVCs, Services and ConfigMaps live in a namespace." },
        { q: "How does a Service decide which pods receive traffic?", options: ["By pod name prefix", "By its label selector", "By namespace only", "By the Deployment name"], answer: 1,
          explain: "A Service's spec.selector matches pod labels. Ready pods that match become its endpoints." }
      ] },

    { id: "f3", m: "found", title: "kubectl essentials and the exam environment", mins: 12,
      body: `
<p>The CKA is a hands-on exam in a remote Linux desktop with a terminal and several clusters. Speed with kubectl matters as much as knowledge.</p>
<h3>Contexts: always switch first</h3>
<p>Each task tells you which cluster to use. Run the given <code>kubectl config use-context</code> command before you start every task. Working in the wrong cluster scores zero.</p>
<pre>kubectl config get-contexts
kubectl config use-context cluster2
kubectl config set-context --current --namespace=dev</pre>
<h3>Set up your shell</h3>
<pre>alias k=kubectl
export do="--dry-run=client -o yaml"
export now="--force --grace-period 0"
# vim: 2-space YAML indentation
echo 'set ts=2 sw=2 et' >> ~/.vimrc</pre>
<h3>Reading the cluster</h3>
<pre>k get pods -o wide                 # node and IP columns
k get deploy web -o yaml           # full object
k describe pod web-abc             # events at the bottom
k get events --sort-by=.metadata.creationTimestamp
k get pods -o jsonpath='{.items[*].metadata.name}'
k get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName
k get pods --sort-by=.status.startTime</pre>
<h3>Changing things</h3>
<pre>k edit deploy web                  # opens the live object in vim
k replace --force -f pod.yaml      # delete and recreate (for pod fields you can't edit)
k delete pod web $now              # delete immediately
k set image deploy/web nginx=nginx:1.27
k scale deploy web --replicas=5
k label / annotate / taint ...</pre>
<p>Most pod fields can't be changed on a running pod. When <code>k edit</code> refuses, it saves your edit to a file in <code>/tmp</code>; apply it with <code>k replace --force -f /tmp/kubectl-edit-xxxx.yaml</code>.</p>
<h3>Exam habits</h3>
<ul>
<li>Read the whole task. Note the namespace, names and any output file path.</li>
<li>Skip long tasks and come back. Every task shows its weight.</li>
<li>Verify each answer with <code>get</code>, <code>describe</code>, <code>logs</code> or <code>auth can-i</code>.</li>
<li>Use the docs search on kubernetes.io for YAML you don't remember. Copy, then adjust.</li>
</ul>`,
      keys: ["Switch context at the start of every task.",
        "Use --dry-run=client -o yaml to generate YAML instead of typing it.",
        "describe shows events; -o yaml shows the full object; jsonpath and custom-columns extract fields.",
        "When kubectl edit can't change a pod field, use replace --force with the saved file."],
      check: [
        { q: "You edited a running pod's container image with kubectl edit and it worked, but changing its resources was refused. What do you do?",
          options: ["Delete the namespace", "Apply the saved temp file with kubectl replace --force -f", "Restart the kubelet", "Use kubectl patch on the node"], answer: 1,
          explain: "The image is one of the few mutable pod fields. For the rest, kubectl edit saves your change to /tmp, and replace --force deletes and recreates the pod with it." }
      ] },

    { id: "f4", m: "found", title: "Pods in depth", mins: 12,
      body: `
<p>A <b>Pod</b> is the smallest thing Kubernetes runs: one or more containers that share a network namespace (one IP, they reach each other on <code>localhost</code>) and can share volumes. You rarely create bare pods in production. Controllers such as Deployments create them for you, but the pod spec is the same everywhere.</p>
<pre>apiVersion: v1
kind: Pod
metadata:
  name: web
  labels: { app: web }
spec:
  initContainers:              # run to completion, in order, before app containers
  - name: wait-db
    image: busybox:1.36
    command: ["sh", "-c", "until nslookup db; do sleep 2; done"]
  containers:
  - name: app
    image: nginx:1.27
    ports:
    - containerPort: 80
    env:
    - name: MODE
      value: prod
    readinessProbe:            # gate traffic: not Ready means removed from Service endpoints
      httpGet: { path: /, port: 80 }
      periodSeconds: 5
    livenessProbe:             # restart the container if this keeps failing
      httpGet: { path: /, port: 80 }
      initialDelaySeconds: 10
  - name: log-shipper          # sidecar sharing the pod's network and volumes
    image: busybox:1.36
    command: ["sh", "-c", "tail -F /var/log/nginx/access.log"]
  restartPolicy: Always        # Always | OnFailure | Never</pre>
<h3>Probes</h3>
<table class="tbl">
<tr><th>Probe</th><th>On failure</th></tr>
<tr><td>startupProbe</td><td>Holds off the other probes until the app has started; restarts it if startup never succeeds.</td></tr>
<tr><td>livenessProbe</td><td>Kills and restarts the container.</td></tr>
<tr><td>readinessProbe</td><td>Marks the pod not Ready, so Services stop sending it traffic. No restart.</td></tr>
</table>
<p>Each probe can use <code>httpGet</code>, <code>tcpSocket</code>, <code>exec</code> or <code>grpc</code>.</p>
<h3>Commands and args</h3>
<p><code>command</code> overrides the image's ENTRYPOINT; <code>args</code> overrides its CMD.</p>
<pre>k run tmp --image=busybox:1.36 --restart=Never -- sleep 3600          # args
k run tmp --image=busybox:1.36 --restart=Never --command -- sh -c "env"  # command</pre>
<h3>Pod lifecycle phases</h3>
<p><code>Pending</code> (not scheduled or images still pulling) → <code>Running</code> → <code>Succeeded</code> or <code>Failed</code>. Statuses like <code>CrashLoopBackOff</code> and <code>ImagePullBackOff</code> are container states, covered in the Troubleshooting module.</p>`,
      keys: ["Containers in a pod share one IP and can share volumes.",
        "Init containers run in order and must succeed before app containers start.",
        "Liveness failure restarts the container; readiness failure only removes it from Service endpoints.",
        "command replaces ENTRYPOINT, args replaces CMD."],
      check: [
        { q: "A pod's readiness probe fails. What happens?", options: ["The container restarts", "The pod is deleted", "The pod is removed from Service endpoints", "The node is cordoned"], answer: 2,
          explain: "Readiness controls traffic only. Liveness failures restart the container." },
        { q: "Two containers in the same pod need to talk. Which address do they use?", options: ["The Service name", "localhost", "The node IP", "They can't"], answer: 1,
          explain: "Containers in a pod share a network namespace, so they reach each other on localhost with different ports." }
      ] },

    /* ======================= ARCHITECTURE ======================= */
    { id: "a1", m: "arch", title: "Installing a cluster with kubeadm", mins: 15,
      body: `
<p><b>kubeadm</b> bootstraps a conformant cluster. It sets up certificates, generates kubeconfigs, writes the static pod manifests for the control plane and prints a join command for workers. It does <i>not</i> install the container runtime, kubelet or a network plugin.</p>
<h3>1. Prepare every node</h3>
<pre># kernel modules and sysctls for container networking
cat &lt;&lt;EOF | sudo tee /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF
sudo modprobe overlay && sudo modprobe br_netfilter
cat &lt;&lt;EOF | sudo tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sudo sysctl --system

# by default the kubelet won't start with swap on
sudo swapoff -a

# container runtime: containerd with the systemd cgroup driver
sudo apt-get install -y containerd
containerd config default | sudo tee /etc/containerd/config.toml
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
sudo systemctl restart containerd

# kubeadm, kubelet, kubectl from pkgs.k8s.io (see the docs for the repo setup)
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl</pre>
<h3>2. Initialise the control plane</h3>
<pre>sudo kubeadm init --pod-network-cidr=10.244.0.0/16 \\
  --apiserver-advertise-address=192.168.1.10

mkdir -p $HOME/.kube
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config</pre>
<h3>3. Install a CNI plugin</h3>
<p>Nodes stay <code>NotReady</code> and CoreDNS stays <code>Pending</code> until a network plugin is installed. Use the plugin's install manifest (Calico, Cilium, Flannel), making sure its pod CIDR matches <code>--pod-network-cidr</code>.</p>
<h3>4. Join workers</h3>
<pre># on the control plane (tokens expire after 24h)
kubeadm token create --print-join-command
# on each worker, as root
kubeadm join 192.168.1.10:6443 --token abc.123 --discovery-token-ca-cert-hash sha256:...</pre>
<h3>What kubeadm creates</h3>
<table class="tbl">
<tr><th>Path</th><th>Contents</th></tr>
<tr><td><code>/etc/kubernetes/manifests/</code></td><td>Static pods: kube-apiserver, etcd, kube-controller-manager, kube-scheduler</td></tr>
<tr><td><code>/etc/kubernetes/pki/</code></td><td>Cluster CA and component certificates (etcd certs in <code>pki/etcd/</code>)</td></tr>
<tr><td><code>/etc/kubernetes/*.conf</code></td><td>kubeconfigs: admin, kubelet, controller-manager, scheduler</td></tr>
<tr><td><code>/var/lib/kubelet/config.yaml</code></td><td>kubelet configuration</td></tr>
</table>
<p>For a highly available control plane, put a load balancer in front of several control plane nodes, initialise with <code>--control-plane-endpoint</code> and <code>--upload-certs</code>, and join extra control plane nodes with <code>kubeadm join ... --control-plane</code>.</p>
<pre>kubeadm certs check-expiration     # certificates last 1 year
kubeadm certs renew all</pre>`,
      keys: ["Before kubeadm: load kernel modules, set sysctls, disable swap, install and configure the container runtime.",
        "kubeadm init, then copy admin.conf to ~/.kube/config, then install a CNI.",
        "Nodes are NotReady until a CNI plugin is installed.",
        "kubeadm token create --print-join-command gives a fresh join command."],
      check: [
        { q: "After kubeadm init, the node is NotReady and CoreDNS pods are Pending. What's missing?", options: ["A worker node", "A CNI network plugin", "metrics-server", "An Ingress controller"], answer: 1,
          explain: "Without a network plugin the node reports NetworkReady=false, and CoreDNS can't be scheduled." }
      ], labs: [] },

    { id: "a2", m: "arch", title: "Upgrading a cluster", mins: 12,
      body: `
<p>Kubernetes releases a minor version about three times a year. With kubeadm you upgrade <b>one minor version at a time</b> (1.31 → 1.32, never 1.30 → 1.32), <b>control plane first</b>, then workers.</p>
<h3>Version skew rules</h3>
<ul>
<li>kubelet may be up to <b>three</b> minor versions older than kube-apiserver, never newer.</li>
<li>kubectl is supported within <b>one</b> minor version (older or newer) of the API server.</li>
<li>kube-controller-manager and kube-scheduler may be one minor version older than the API server.</li>
</ul>
<h3>Control plane node</h3>
<pre># 1. point apt at the new minor version's repo (pkgs.k8s.io is per minor version), then:
apt-mark unhold kubeadm
apt-get update && apt-get install -y kubeadm='1.32.1-*'
apt-mark hold kubeadm
kubeadm version

# 2. check and apply
kubeadm upgrade plan
kubeadm upgrade apply v1.32.1       # first control plane node only
# (other control plane nodes: kubeadm upgrade node)

# 3. drain, upgrade kubelet and kubectl, restart
kubectl drain controlplane --ignore-daemonsets
apt-mark unhold kubelet kubectl
apt-get install -y kubelet='1.32.1-*' kubectl='1.32.1-*'
apt-mark hold kubelet kubectl
systemctl daemon-reload && systemctl restart kubelet
kubectl uncordon controlplane</pre>
<h3>Each worker node</h3>
<pre># on the worker
apt-mark unhold kubeadm && apt-get install -y kubeadm='1.32.1-*' && apt-mark hold kubeadm
kubeadm upgrade node

# from the control plane
kubectl drain node01 --ignore-daemonsets --delete-emptydir-data

# back on the worker
apt-mark unhold kubelet kubectl
apt-get install -y kubelet='1.32.1-*' kubectl='1.32.1-*'
apt-mark hold kubelet kubectl
systemctl daemon-reload && systemctl restart kubelet

# from the control plane
kubectl uncordon node01</pre>
<h3>Drain, cordon and uncordon</h3>
<table class="tbl">
<tr><th>Command</th><th>Effect</th></tr>
<tr><td><code>cordon</code></td><td>Marks the node unschedulable. Existing pods stay.</td></tr>
<tr><td><code>drain</code></td><td>Cordons, then evicts pods (respecting PodDisruptionBudgets). Needs <code>--ignore-daemonsets</code>; <code>--delete-emptydir-data</code> if pods use emptyDir; <code>--force</code> for bare pods without a controller.</td></tr>
<tr><td><code>uncordon</code></td><td>Makes the node schedulable again.</td></tr>
</table>
<p>The VERSION column of <code>kubectl get nodes</code> shows the <b>kubelet</b> version, so it only changes after you upgrade and restart the kubelet.</p>`,
      keys: ["One minor version at a time; control plane first, then workers.",
        "kubeadm upgrade apply on the first control plane node; kubeadm upgrade node everywhere else.",
        "Upgrade kubeadm first, kubelet and kubectl after draining.",
        "kubectl get nodes shows kubelet versions."],
      check: [
        { q: "You ran kubeadm upgrade apply v1.32.1 but kubectl get nodes still shows v1.31. Why?", options: ["The upgrade failed", "The VERSION column shows the kubelet version, which hasn't been upgraded yet", "etcd needs restarting", "kubectl is cached"], answer: 1,
          explain: "kubeadm upgrade apply upgrades the control plane static pods. The node version comes from the kubelet, upgraded separately." },
        { q: "drain fails because a pod isn't managed by a controller. Which flag lets it continue?", options: ["--ignore-daemonsets", "--force", "--delete-emptydir-data", "--grace-period=0"], answer: 1,
          explain: "--force allows evicting bare pods, which won't be recreated anywhere." }
      ], labs: ["kubeadm-upgrade"] },

    { id: "a3", m: "arch", title: "Backing up and restoring etcd", mins: 10,
      body: `
<p>etcd holds every object in the cluster. A snapshot is a single file you can restore later. On kubeadm clusters, etcd runs as a static pod with TLS, so etcdctl needs the endpoint and three certificate files.</p>
<h3>Find the connection details</h3>
<pre>grep -E 'listen-client-urls|cert-file|key-file|trusted-ca-file|data-dir' \\
  /etc/kubernetes/manifests/etcd.yaml</pre>
<h3>Take a snapshot</h3>
<pre>ETCDCTL_API=3 etcdctl snapshot save /opt/etcd-backup.db \\
  --endpoints=https://127.0.0.1:2379 \\
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \\
  --cert=/etc/kubernetes/pki/etcd/server.crt \\
  --key=/etc/kubernetes/pki/etcd/server.key

etcdutl snapshot status /opt/etcd-backup.db -w table</pre>
<h3>Restore</h3>
<p>Restoring writes a <b>new data directory</b> from the snapshot. You then point etcd at it.</p>
<pre># etcd 3.5+: etcdutl (etcdctl snapshot restore still works but is deprecated)
etcdutl snapshot restore /opt/etcd-backup.db --data-dir /var/lib/etcd-restore

# edit the etcd static pod so its data volume uses the new directory
vi /etc/kubernetes/manifests/etcd.yaml
  volumes:
  - hostPath:
      path: /var/lib/etcd-restore     # was /var/lib/etcd
      type: DirectoryOrCreate
    name: etcd-data</pre>
<p>The kubelet notices the manifest change and recreates etcd. The API server may be unavailable for a minute; watch with <code>crictl ps</code>. Changing the hostPath is simpler than changing <code>--data-dir</code>, because the container's mount path stays the same.</p>
<h3>Tips</h3>
<ul>
<li>Run etcdctl on the node where etcd runs, or SSH to it. The task usually says which.</li>
<li>If the restore directory already exists, the restore fails. Pick a new path.</li>
<li>Some clusters run an external etcd as a systemd service: look in <code>/etc/systemd/system/etcd.service</code> instead of a static pod manifest.</li>
</ul>`,
      keys: ["Read endpoints and cert paths from /etc/kubernetes/manifests/etcd.yaml.",
        "snapshot save needs --endpoints, --cacert, --cert and --key.",
        "Restore to a new data directory, then point the etcd-data hostPath at it.",
        "The kubelet restarts etcd automatically when its manifest changes."],
      check: [
        { q: "After restoring a snapshot to /var/lib/etcd-new, nothing changed in the cluster. What did you forget?", options: ["Restarting every node", "Updating the etcd manifest to use /var/lib/etcd-new", "Running kubeadm init", "Deleting the snapshot"], answer: 1,
          explain: "Restoring only creates the directory. etcd keeps using the old one until its manifest points at the new path." }
      ], labs: ["etcd-backup"] },

    { id: "a4", m: "arch", title: "Authentication, ServiceAccounts and RBAC", mins: 15,
      body: `
<p>Every API request passes three gates: <b>authentication</b> (who are you?), <b>authorisation</b> (are you allowed?) and <b>admission control</b> (should this be changed or rejected?).</p>
<h3>Who can call the API</h3>
<ul>
<li><b>Users</b> are not Kubernetes objects. A user is whoever holds a certificate signed by the cluster CA (CN = username, O = group) or a token from an external identity provider.</li>
<li><b>ServiceAccounts</b> are objects, for workloads. Every namespace has a <code>default</code> one. Pods get a short-lived token mounted automatically.</li>
</ul>
<pre># create a user certificate via the CSR API
openssl genrsa -out jane.key 2048
openssl req -new -key jane.key -subj "/CN=jane/O=dev-team" -out jane.csr
cat &lt;&lt;EOF | kubectl apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
  name: jane
spec:
  request: $(base64 -w0 jane.csr)
  signerName: kubernetes.io/kube-apiserver-client
  usages: ["client auth"]
EOF
kubectl certificate approve jane
kubectl get csr jane -o jsonpath='{.status.certificate}' | base64 -d > jane.crt</pre>
<h3>RBAC objects</h3>
<table class="tbl">
<tr><th>Object</th><th>Scope</th><th>Purpose</th></tr>
<tr><td>Role</td><td>Namespace</td><td>A list of allowed verbs on resources in one namespace</td></tr>
<tr><td>ClusterRole</td><td>Cluster</td><td>Same, but cluster-wide or for cluster-scoped resources (nodes, PVs)</td></tr>
<tr><td>RoleBinding</td><td>Namespace</td><td>Grants a Role <i>or a ClusterRole</i> to subjects, within its namespace</td></tr>
<tr><td>ClusterRoleBinding</td><td>Cluster</td><td>Grants a ClusterRole everywhere</td></tr>
</table>
<p>RBAC only adds permissions. There are no deny rules.</p>
<pre>kubectl create role pod-reader -n dev --verb=get,list,watch --resource=pods,pods/log
kubectl create rolebinding jane-read -n dev --role=pod-reader --user=jane

kubectl create clusterrole node-viewer --verb=get,list --resource=nodes
kubectl create clusterrolebinding ops-nodes --clusterrole=node-viewer --group=ops

kubectl create sa ci -n dev
kubectl create rolebinding ci-edit -n dev --clusterrole=edit --serviceaccount=dev:ci</pre>
<h3>Check permissions</h3>
<pre>kubectl auth can-i create deployments -n dev --as=jane
kubectl auth can-i '*' '*' --as=system:serviceaccount:dev:ci -n dev
kubectl auth can-i --list --as=jane -n dev</pre>
<h3>Use a ServiceAccount in a pod</h3>
<pre>spec:
  serviceAccountName: ci
  automountServiceAccountToken: true</pre>
<p>Built-in ClusterRoles worth knowing: <code>cluster-admin</code>, <code>admin</code>, <code>edit</code>, <code>view</code>.</p>`,
      keys: ["Users are certificates or external identities; ServiceAccounts are objects for pods.",
        "Role and RoleBinding are namespaced; ClusterRole and ClusterRoleBinding are cluster-wide.",
        "A RoleBinding can grant a ClusterRole inside one namespace.",
        "Always verify with kubectl auth can-i --as."],
      check: [
        { q: "How do you refer to ServiceAccount 'ci' in namespace 'dev' with --as?", options: ["--as=ci", "--as=dev/ci", "--as=system:serviceaccount:dev:ci", "--as=serviceaccount:ci"], answer: 2,
          explain: "ServiceAccount usernames have the form system:serviceaccount:NAMESPACE:NAME." },
        { q: "To let a user list nodes, which pair do you need?", options: ["Role + RoleBinding", "ClusterRole + ClusterRoleBinding", "ClusterRole + RoleBinding", "Role + ClusterRoleBinding"], answer: 1,
          explain: "Nodes are cluster-scoped, so the permission must be granted cluster-wide." }
      ], labs: ["rbac"] },

    { id: "a5", m: "arch", title: "Helm and Kustomize", mins: 10,
      body: `
<p>Both tools manage sets of manifests, in different ways.</p>
<h3>Helm: templated packages</h3>
<p>A <b>chart</b> is a package of templates plus default <b>values</b>. Installing a chart creates a <b>release</b>, which Helm tracks with a revision history.</p>
<pre>helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update
helm search repo nginx
helm show values bitnami/nginx | less          # what you can configure

helm install web bitnami/nginx -n web --create-namespace \\
  --set replicaCount=2 -f my-values.yaml
helm list -A
helm get values web -n web
helm upgrade web bitnami/nginx -n web --set replicaCount=3
helm history web -n web
helm rollback web 1 -n web
helm uninstall web -n web

helm template web bitnami/nginx > rendered.yaml   # render without installing</pre>
<h3>Kustomize: patches over plain YAML</h3>
<p>Kustomize has no templates. A <code>kustomization.yaml</code> lists base resources and the changes to apply, and kubectl has it built in.</p>
<pre>overlays/prod/kustomization.yaml:
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
- ../../base
namespace: prod
namePrefix: prod-
commonLabels:
  env: prod
images:
- name: nginx
  newTag: "1.27"
replicas:
- name: web
  count: 5
patches:
- path: resources-patch.yaml
configMapGenerator:
- name: app-config
  literals:
  - MODE=prod</pre>
<pre>kubectl kustomize overlays/prod      # print the result
kubectl apply -k overlays/prod       # apply it
kubectl delete -k overlays/prod</pre>`,
      keys: ["Helm: chart + values → release with revisions; install, upgrade, rollback, uninstall.",
        "helm show values tells you what a chart lets you configure.",
        "Kustomize patches plain YAML through overlays; use kubectl apply -k."],
      check: [
        { q: "You need to see which values a chart accepts before installing it. Which command?", options: ["helm get values", "helm show values", "helm list", "helm status"], answer: 1,
          explain: "helm show values CHART prints the chart's default values.yaml. helm get values works on an installed release." }
      ], labs: ["helm"] },

    { id: "a6", m: "arch", title: "Extension interfaces, CRDs and operators", mins: 8,
      body: `
<p>Kubernetes delegates the low-level work to plugins through standard interfaces:</p>
<table class="tbl">
<tr><th>Interface</th><th>Plugs in</th><th>Examples</th><th>Where to look</th></tr>
<tr><td>CRI</td><td>Container runtime</td><td>containerd, CRI-O</td><td><code>crictl</code>, <code>/etc/crictl.yaml</code>, <code>systemctl status containerd</code></td></tr>
<tr><td>CNI</td><td>Pod networking</td><td>Calico, Cilium, Flannel</td><td><code>/etc/cni/net.d/</code>, <code>/opt/cni/bin/</code></td></tr>
<tr><td>CSI</td><td>Storage</td><td>AWS EBS, Ceph, local-path</td><td><code>kubectl get csidrivers</code>, StorageClass <code>provisioner</code></td></tr>
</table>
<h3>Custom resources</h3>
<p>A <b>CustomResourceDefinition (CRD)</b> adds a new object type to the API, such as <code>Certificate</code> or <code>PostgresCluster</code>. On its own a CRD only stores data. An <b>operator</b> is a controller that watches those custom objects and acts on them, for example by creating StatefulSets and backups.</p>
<pre>kubectl get crd
kubectl get crd certificates.cert-manager.io -o yaml
kubectl api-resources --api-group=cert-manager.io
kubectl explain certificate.spec
kubectl get certificates -A</pre>
<p>Operators are usually installed with Helm or a manifest. In the exam you may need to find which CRDs an operator installed, or create a custom object from an example in its docs.</p>
<h3>Admission controllers</h3>
<p>Admission plugins run after authorisation and can modify (mutating) or reject (validating) requests. Examples: <code>NamespaceLifecycle</code>, <code>LimitRanger</code>, <code>ResourceQuota</code>. They're enabled with the <code>--enable-admission-plugins</code> flag in the kube-apiserver manifest.</p>`,
      keys: ["CRI = runtime, CNI = network, CSI = storage.",
        "A CRD adds an API type; an operator is the controller that acts on it.",
        "kubectl get crd, api-resources and explain work on custom types too."],
      check: [
        { q: "You install a CRD but creating objects of that kind does nothing. Why?", options: ["CRDs need a restart of the API server", "No controller (operator) is watching that kind", "CRDs are read-only", "The namespace is wrong"], answer: 1,
          explain: "A CRD only teaches the API to store the new type. Behaviour comes from a controller." }
      ] },

    /* ======================= WORKLOADS ======================= */
    { id: "w1", m: "workloads", title: "Deployments and rolling updates", mins: 12,
      body: `
<p>A <b>Deployment</b> manages <b>ReplicaSets</b>, which manage pods. When you change the pod template (image, env, resources), the Deployment creates a new ReplicaSet and shifts pods across gradually.</p>
<pre>apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 4
  selector:
    matchLabels: { app: web }        # must match the template labels
  strategy:
    type: RollingUpdate              # or Recreate (all old pods die first)
    rollingUpdate:
      maxSurge: 1                    # extra pods allowed during the update
      maxUnavailable: 0              # pods allowed to be missing
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
      - name: nginx
        image: nginx:1.26</pre>
<h3>Rollouts</h3>
<pre>kubectl set image deploy/web nginx=nginx:1.27
kubectl annotate deploy/web kubernetes.io/change-cause="nginx 1.27"
kubectl rollout status deploy/web
kubectl rollout history deploy/web
kubectl rollout history deploy/web --revision=2
kubectl rollout undo deploy/web                  # previous revision
kubectl rollout undo deploy/web --to-revision=1
kubectl rollout restart deploy/web               # recreate pods, same spec
kubectl rollout pause deploy/web                 # batch several changes
kubectl rollout resume deploy/web</pre>
<p>Only changes to <code>spec.template</code> create a new revision. Scaling doesn't.</p>
<h3>Scaling</h3>
<pre>kubectl scale deploy web --replicas=6</pre>
<p>The default strategy values are <code>maxSurge: 25%</code> and <code>maxUnavailable: 25%</code>. Use <b>Recreate</b> when two versions must never run at once, for example because of a database schema change.</p>`,
      keys: ["Deployment → ReplicaSet → Pods. Template changes create a new ReplicaSet and revision.",
        "maxSurge and maxUnavailable control how fast a rolling update goes.",
        "rollout status / history / undo / restart / pause / resume."],
      check: [
        { q: "Which change creates a new rollout revision?", options: ["kubectl scale to 10 replicas", "Changing the container image", "Adding a label to the Deployment's metadata", "Changing spec.replicas in YAML"], answer: 1,
          explain: "Only changes inside spec.template trigger a rollout." },
        { q: "With replicas 4, maxSurge 1 and maxUnavailable 0, what's the most pods during an update?", options: ["4", "5", "8", "3"], answer: 1,
          explain: "maxSurge 1 allows one extra pod above the desired 4, and maxUnavailable 0 means none may be missing." }
      ], labs: ["rolling-update"] },

    { id: "w2", m: "workloads", title: "ConfigMaps and Secrets", mins: 10,
      body: `
<p>Keep configuration out of images. <b>ConfigMaps</b> hold plain settings; <b>Secrets</b> hold sensitive values.</p>
<pre>kubectl create configmap app-cfg --from-literal=MODE=prod --from-file=nginx.conf
kubectl create secret generic db --from-literal=user=app --from-literal=password=s3cr3t
kubectl create secret tls web-tls --cert=tls.crt --key=tls.key
kubectl create secret docker-registry regcred --docker-server=reg.example.com \\
  --docker-username=me --docker-password=pw</pre>
<h3>Using them in a pod</h3>
<pre>spec:
  containers:
  - name: app
    image: myapp:1.0
    env:
    - name: DB_PASSWORD               # one key
      valueFrom:
        secretKeyRef: { name: db, key: password }
    envFrom:
    - configMapRef: { name: app-cfg } # every key becomes a variable
    volumeMounts:
    - name: cfg
      mountPath: /etc/app             # every key becomes a file
      readOnly: true
  volumes:
  - name: cfg
    configMap:
      name: app-cfg
  imagePullSecrets:
  - name: regcred</pre>
<h3>Things to know</h3>
<ul>
<li>Secret values are <b>base64-encoded, not encrypted</b>. Anyone who can read the Secret can decode it: <code>kubectl get secret db -o jsonpath='{.data.password}' | base64 -d</code>.</li>
<li>Encryption at rest is configured with an <code>EncryptionConfiguration</code> file passed to kube-apiserver with <code>--encryption-provider-config</code>.</li>
<li>Mounted files update when the ConfigMap changes (after a short delay); <b>environment variables don't</b>. Restart the pods to pick up env changes.</li>
<li>A pod that references a missing ConfigMap or Secret stays in <code>CreateContainerConfigError</code>.</li>
</ul>`,
      keys: ["env/valueFrom for single keys, envFrom for all keys, volumes for files.",
        "Secrets are base64, not encryption.",
        "Mounted values update live; env vars need a pod restart.",
        "A missing ConfigMap or Secret causes CreateContainerConfigError."],
      check: [
        { q: "You updated a ConfigMap used via envFrom, but the app still sees old values. Why?", options: ["ConfigMaps are immutable", "Environment variables are set only at container start", "The kubelet is down", "You need a Secret instead"], answer: 1,
          explain: "Env vars are read once when the container starts. Restart the pods, e.g. kubectl rollout restart." }
      ] },

    { id: "w3", m: "workloads", title: "Resources, quotas and autoscaling", mins: 12,
      body: `
<h3>Requests and limits</h3>
<pre>resources:
  requests:            # used by the scheduler to place the pod
    cpu: 250m          # 0.25 of a core
    memory: 128Mi
  limits:              # enforced at runtime
    cpu: 500m          # throttled above this
    memory: 256Mi      # OOMKilled above this</pre>
<h3>QoS classes</h3>
<table class="tbl">
<tr><th>Class</th><th>When</th><th>Evicted</th></tr>
<tr><td>Guaranteed</td><td>Every container has CPU and memory requests equal to limits</td><td>Last</td></tr>
<tr><td>Burstable</td><td>At least one request or limit set, but not Guaranteed</td><td>Middle</td></tr>
<tr><td>BestEffort</td><td>No requests or limits at all</td><td>First</td></tr>
</table>
<h3>Namespace guardrails</h3>
<p>A <b>LimitRange</b> sets default and min/max requests and limits per container. A <b>ResourceQuota</b> caps the total for a namespace. Once a quota covers CPU or memory, every new pod must specify them, or it's rejected (a LimitRange default fixes that).</p>
<pre>apiVersion: v1
kind: ResourceQuota
metadata: { name: team-quota, namespace: dev }
spec:
  hard:
    requests.cpu: "4"
    requests.memory: 8Gi
    limits.memory: 16Gi
    pods: "20"
---
apiVersion: v1
kind: LimitRange
metadata: { name: defaults, namespace: dev }
spec:
  limits:
  - type: Container
    default:        { cpu: 500m, memory: 256Mi }   # limits
    defaultRequest: { cpu: 100m, memory: 128Mi }</pre>
<pre>kubectl describe quota -n dev        # used vs hard</pre>
<h3>Horizontal Pod Autoscaler</h3>
<p>The HPA changes a Deployment's replica count based on metrics from <b>metrics-server</b>. CPU utilisation is measured against the pods' CPU <i>requests</i>, so requests must be set.</p>
<pre>kubectl autoscale deploy web --cpu-percent=70 --min=2 --max=10
kubectl get hpa</pre>
<pre>apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: web }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: web }
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target: { type: Utilization, averageUtilization: 70 }</pre>`,
      keys: ["Requests drive scheduling; limits are enforced (CPU throttled, memory OOMKilled).",
        "QoS: Guaranteed > Burstable > BestEffort for eviction order.",
        "ResourceQuota caps a namespace; LimitRange sets per-container defaults.",
        "HPA needs metrics-server and CPU requests on the pods."],
      check: [
        { q: "An HPA shows targets as <unknown>. What's the most likely cause?", options: ["Too many replicas", "metrics-server missing or pods without CPU requests", "The Deployment uses Recreate", "The namespace has a LimitRange"], answer: 1,
          explain: "The HPA needs metrics from metrics-server and a CPU request to compute utilisation." },
        { q: "A pod has requests equal to limits for CPU and memory in every container. Its QoS class?", options: ["BestEffort", "Burstable", "Guaranteed", "Critical"], answer: 2,
          explain: "Equal requests and limits for both resources in every container gives Guaranteed." }
      ] },

    { id: "w4", m: "workloads", title: "Scheduling: selectors, affinity, taints and priority", mins: 15,
      body: `
<p>By default the scheduler picks any node with enough free requested resources. You can steer it in several ways.</p>
<h3>nodeSelector and nodeName</h3>
<pre>kubectl label node node01 disktype=ssd
spec:
  nodeSelector:
    disktype: ssd
  # nodeName: node01   # bypasses the scheduler entirely</pre>
<h3>Node affinity</h3>
<p>More expressive than nodeSelector: operators (<code>In</code>, <code>NotIn</code>, <code>Exists</code>, <code>Gt</code>), and hard or soft rules.</p>
<pre>affinity:
  nodeAffinity:
    requiredDuringSchedulingIgnoredDuringExecution:     # hard
      nodeSelectorTerms:
      - matchExpressions:
        - { key: disktype, operator: In, values: [ssd, nvme] }
    preferredDuringSchedulingIgnoredDuringExecution:    # soft
    - weight: 50
      preference:
        matchExpressions:
        - { key: zone, operator: In, values: [a] }</pre>
<h3>Pod affinity and anti-affinity</h3>
<p>Place pods relative to <i>other pods</i>, by <code>topologyKey</code> (for example one per node with <code>kubernetes.io/hostname</code>).</p>
<pre>affinity:
  podAntiAffinity:
    requiredDuringSchedulingIgnoredDuringExecution:
    - labelSelector: { matchLabels: { app: web } }
      topologyKey: kubernetes.io/hostname</pre>
<h3>Taints and tolerations</h3>
<p>Affinity <i>attracts</i> pods; taints <i>repel</i> them. A taint on a node keeps away every pod that doesn't tolerate it. A toleration only <i>allows</i> a pod onto a tainted node; it doesn't force it there. To dedicate nodes, combine a taint with node affinity or a nodeSelector.</p>
<pre>kubectl taint node node01 gpu=true:NoSchedule
kubectl taint node node01 gpu=true:NoSchedule-     # remove
kubectl describe node controlplane | grep Taints   # control planes have node-role.kubernetes.io/control-plane:NoSchedule

tolerations:
- key: gpu
  operator: Equal
  value: "true"
  effect: NoSchedule</pre>
<p>Effects: <code>NoSchedule</code>, <code>PreferNoSchedule</code>, <code>NoExecute</code> (also evicts running pods).</p>
<h3>Priority and preemption</h3>
<pre>apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata: { name: high }
value: 1000000
---
spec:
  priorityClassName: high</pre>
<p>If a high-priority pod can't fit, the scheduler may evict lower-priority pods to make room.</p>
<h3>Static pods and DaemonSets</h3>
<p><b>Static pods</b> are files in the kubelet's <code>staticPodPath</code> (usually <code>/etc/kubernetes/manifests</code>). The kubelet runs them directly; the API shows a read-only mirror with the node name appended. Delete the file to remove one. <b>DaemonSets</b> run one pod per node and ignore unschedulable marks; they need tolerations to land on tainted nodes.</p>`,
      keys: ["nodeSelector and node affinity attract pods to nodes; taints repel them.",
        "A toleration permits, it doesn't attract: combine it with affinity to dedicate nodes.",
        "Pod anti-affinity with topologyKey kubernetes.io/hostname spreads pods across nodes.",
        "Static pods live as files in the kubelet's staticPodPath; delete the file to remove them."],
      check: [
        { q: "A pod tolerates gpu=true:NoSchedule but lands on node02 instead of the tainted node01. Why?", options: ["Tolerations are ignored", "A toleration only allows the tainted node; it doesn't require it", "node01 is cordoned", "The effect should be NoExecute"], answer: 1,
          explain: "Add a nodeSelector or node affinity to make the pod go to node01." },
        { q: "You delete a static pod with kubectl but it comes straight back. How do you remove it?", options: ["kubectl delete --force", "Delete its manifest file from the kubelet's staticPodPath", "Drain the node", "Delete the namespace"], answer: 1,
          explain: "The kubelet recreates static pods from their files. Remove the file on that node." }
      ], labs: ["taints"] },

    { id: "w5", m: "workloads", title: "Other workload types: DaemonSets, StatefulSets, Jobs, CronJobs", mins: 10,
      body: `
<table class="tbl">
<tr><th>Kind</th><th>Use it for</th><th>Key behaviour</th></tr>
<tr><td>Deployment</td><td>Stateless apps</td><td>Interchangeable pods, rolling updates</td></tr>
<tr><td>DaemonSet</td><td>Node agents (logs, monitoring, CNI)</td><td>One pod per (matching) node</td></tr>
<tr><td>StatefulSet</td><td>Databases, clustered apps</td><td>Stable names (db-0, db-1), ordered start, one PVC per pod</td></tr>
<tr><td>Job</td><td>Run to completion</td><td>Retries until <code>completions</code> succeed</td></tr>
<tr><td>CronJob</td><td>Scheduled jobs</td><td>Creates a Job on a cron schedule</td></tr>
</table>
<h3>DaemonSet</h3>
<p>There's no <code>kubectl create daemonset</code>. Generate a Deployment, then change the kind and remove <code>replicas</code> and <code>strategy</code>.</p>
<pre>kubectl create deploy agent --image=fluent/fluent-bit --dry-run=client -o yaml > ds.yaml
# edit: kind: DaemonSet, delete replicas/strategy/status</pre>
<h3>StatefulSet</h3>
<pre>apiVersion: apps/v1
kind: StatefulSet
metadata: { name: db }
spec:
  serviceName: db            # a headless Service (clusterIP: None) gives db-0.db DNS names
  replicas: 3
  selector: { matchLabels: { app: db } }
  template:
    metadata: { labels: { app: db } }
    spec:
      containers:
      - name: pg
        image: postgres:16
        volumeMounts: [{ name: data, mountPath: /var/lib/postgresql/data }]
  volumeClaimTemplates:      # one PVC per pod: data-db-0, data-db-1 ...
  - metadata: { name: data }
    spec:
      accessModes: [ReadWriteOnce]
      resources: { requests: { storage: 5Gi } }</pre>
<h3>Jobs and CronJobs</h3>
<pre>kubectl create job pi --image=perl:5.34 -- perl -Mbignum=bpi -wle 'print bpi(200)'
kubectl create cronjob backup --image=busybox:1.36 --schedule="0 2 * * *" -- sh -c "date"
kubectl create job manual-run --from=cronjob/backup     # trigger now</pre>
<pre>spec:                         # Job spec fields
  completions: 5              # total successful pods needed
  parallelism: 2              # run at once
  backoffLimit: 4             # retries before the Job fails
  activeDeadlineSeconds: 120
  template:
    spec:
      restartPolicy: Never    # Job pods must use Never or OnFailure</pre>`,
      keys: ["DaemonSet: one per node. StatefulSet: stable identity and storage. Job: run to completion. CronJob: Jobs on a schedule.",
        "Create a DaemonSet by editing a generated Deployment.",
        "StatefulSets need a headless Service and use volumeClaimTemplates.",
        "kubectl create job NAME --from=cronjob/X runs a CronJob immediately."],
      check: [
        { q: "Which workload gives each pod a stable name and its own PVC?", options: ["Deployment", "DaemonSet", "StatefulSet", "Job"], answer: 2,
          explain: "StatefulSets name pods NAME-0, NAME-1 ... and create a PVC per pod from volumeClaimTemplates." }
      ] },

    /* ======================= NETWORKING ======================= */
    { id: "n1", m: "network", title: "The Kubernetes network model and CNI", mins: 8,
      body: `
<p>Kubernetes networking follows a few simple rules, and the CNI plugin is responsible for making them true:</p>
<ul>
<li>Every pod gets its own IP address.</li>
<li>Pods can reach every other pod on any node <b>without NAT</b>.</li>
<li>Agents on a node (such as the kubelet) can reach all pods on that node.</li>
</ul>
<p>There are three separate IP ranges in a cluster, and it helps to know where each is configured:</p>
<table class="tbl">
<tr><th>Range</th><th>Used for</th><th>Where it's set</th></tr>
<tr><td>Node network</td><td>Node IPs</td><td>Your infrastructure</td></tr>
<tr><td>Pod CIDR</td><td>Pod IPs</td><td><code>kubeadm init --pod-network-cidr</code>, the CNI config, controller-manager <code>--cluster-cidr</code></td></tr>
<tr><td>Service CIDR</td><td>Service ClusterIPs (virtual)</td><td>kube-apiserver <code>--service-cluster-ip-range</code></td></tr>
</table>
<pre>kubectl get nodes -o jsonpath='{.items[*].spec.podCIDR}'
grep service-cluster-ip-range /etc/kubernetes/manifests/kube-apiserver.yaml
ls /etc/cni/net.d/          # active CNI config
ls /opt/cni/bin/            # CNI plugin binaries</pre>
<h3>How Service IPs work</h3>
<p>A ClusterIP isn't attached to any interface. <b>kube-proxy</b> on every node watches Services and EndpointSlices and writes iptables, IPVS or nftables rules that rewrite traffic for the ClusterIP to one of the backing pod IPs. Some CNIs (such as Cilium) replace kube-proxy with eBPF.</p>
<pre>kubectl -n kube-system get ds kube-proxy
kubectl -n kube-system get cm kube-proxy -o yaml | grep mode</pre>`,
      keys: ["Every pod has a routable IP; pods talk without NAT.",
        "Pod CIDR and Service CIDR are different ranges configured in different places.",
        "kube-proxy turns Service IPs into node rules that forward to pod IPs."],
      check: [
        { q: "Where do you find the Service IP range on a kubeadm cluster?", options: ["/etc/cni/net.d", "--service-cluster-ip-range in the kube-apiserver manifest", "The CoreDNS ConfigMap", "kubelet config.yaml"], answer: 1,
          explain: "The API server allocates ClusterIPs from --service-cluster-ip-range." }
      ] },

    { id: "n2", m: "network", title: "Services", mins: 12,
      body: `
<p>Pods come and go and their IPs change. A <b>Service</b> gives a stable virtual IP and DNS name in front of a set of pods chosen by label selector.</p>
<pre>apiVersion: v1
kind: Service
metadata: { name: web }
spec:
  type: ClusterIP           # ClusterIP | NodePort | LoadBalancer | ExternalName
  selector: { app: web }    # pods with this label
  ports:
  - name: http
    port: 80                # the Service's port
    targetPort: 8080        # the container's port (number or named port)
    # nodePort: 30080       # NodePort/LoadBalancer only, 30000-32767</pre>
<table class="tbl">
<tr><th>Type</th><th>Reachable from</th></tr>
<tr><td>ClusterIP</td><td>Inside the cluster only (default)</td></tr>
<tr><td>NodePort</td><td>Every node's IP on the nodePort, plus a ClusterIP</td></tr>
<tr><td>LoadBalancer</td><td>An external load balancer from the cloud, plus NodePort and ClusterIP</td></tr>
<tr><td>ExternalName</td><td>A DNS CNAME to an external hostname; no proxying</td></tr>
</table>
<h3>Creating Services quickly</h3>
<pre>kubectl expose deploy web --port=80 --target-port=8080
kubectl expose pod db --port=5432 --name=db-svc
kubectl create service nodeport web --tcp=80:8080 --node-port=30080   # selector is app=web
kubectl run web --image=nginx --port=80 --expose                        # pod + Service</pre>
<h3>Endpoints</h3>
<p>The control plane keeps <b>EndpointSlices</b> listing the IPs of the <i>Ready</i> pods that match the selector. If that list is empty, the Service can't send traffic anywhere.</p>
<pre>kubectl get endpointslices -l kubernetes.io/service-name=web
kubectl get endpoints web
kubectl describe svc web</pre>
<h3>Headless Services</h3>
<p>Set <code>clusterIP: None</code> and DNS returns the pod IPs directly instead of a virtual IP. StatefulSets use this for per-pod DNS names.</p>`,
      keys: ["port is the Service's port; targetPort is the container's.",
        "NodePort range is 30000-32767; LoadBalancer builds on NodePort.",
        "No endpoints = selector mismatch or pods not Ready.",
        "Headless (clusterIP: None) returns pod IPs from DNS."],
      check: [
        { q: "curl to a Service times out. Endpoints list two pod IPs on port 80, but the app listens on 8080. What's wrong?", options: ["The selector", "targetPort", "The Service type", "kube-proxy mode"], answer: 1,
          explain: "Endpoints exist, so the selector is fine. The targetPort must be the container's port, 8080." }
      ] },

    { id: "n3", m: "network", title: "DNS with CoreDNS", mins: 8,
      body: `
<p><b>CoreDNS</b> runs as a Deployment in <code>kube-system</code> behind a Service named <code>kube-dns</code>. Every pod's <code>/etc/resolv.conf</code> points at that Service's ClusterIP.</p>
<table class="tbl">
<tr><th>Record</th><th>Name</th></tr>
<tr><td>Service</td><td><code>SERVICE.NAMESPACE.svc.cluster.local</code></td></tr>
<tr><td>Headless Service pod (StatefulSet)</td><td><code>POD.SERVICE.NAMESPACE.svc.cluster.local</code>, e.g. <code>db-0.db.prod.svc.cluster.local</code></td></tr>
<tr><td>Pod by IP</td><td><code>10-244-1-5.NAMESPACE.pod.cluster.local</code></td></tr>
</table>
<p>The search domains in resolv.conf let you shorten names: <code>web</code> works inside the same namespace, <code>web.shop</code> from another one.</p>
<pre>kubectl run tmp --rm -it --image=busybox:1.36 --restart=Never -- sh
cat /etc/resolv.conf
nslookup web.shop
nslookup kubernetes.default</pre>
<h3>Configuration</h3>
<pre>kubectl -n kube-system get cm coredns -o yaml     # the Corefile
kubectl -n kube-system get deploy coredns
kubectl -n kube-system get svc kube-dns
grep clusterDNS -A1 /var/lib/kubelet/config.yaml  # IP the kubelet writes into pods</pre>
<p>The Corefile's <code>kubernetes cluster.local ...</code> block serves cluster records; <code>forward . /etc/resolv.conf</code> sends everything else upstream. After editing the ConfigMap, CoreDNS reloads automatically (or run <code>kubectl -n kube-system rollout restart deploy coredns</code>).</p>`,
      keys: ["Services resolve as NAME.NAMESPACE.svc.cluster.local.",
        "CoreDNS = Deployment coredns + Service kube-dns in kube-system.",
        "The coredns ConfigMap holds the Corefile.",
        "Test from a temporary busybox pod with nslookup."],
      check: [
        { q: "A pod in namespace 'web' needs to reach Service 'api' in namespace 'backend'. Which name works?", options: ["api", "api.backend", "backend.api", "api.svc"], answer: 1,
          explain: "Outside its own namespace, use at least SERVICE.NAMESPACE. The search domains add .svc.cluster.local." }
      ] },

    { id: "n4", m: "network", title: "NetworkPolicies", mins: 15,
      body: `
<p>By default every pod can talk to every pod. A <b>NetworkPolicy</b> restricts traffic to and from the pods it selects. It's only enforced if the CNI supports it (Calico and Cilium do; plain Flannel doesn't).</p>
<h3>How the rules combine</h3>
<ol>
<li>A pod no policy selects allows all traffic.</li>
<li>Once any policy selects a pod for <b>Ingress</b>, only ingress that some policy allows gets in. The same goes separately for <b>Egress</b>.</li>
<li>Policies are additive. They never deny; they allow, and the isolation does the denying.</li>
</ol>
<pre>apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: api-policy, namespace: shop }
spec:
  podSelector: { matchLabels: { app: api } }     # which pods this protects
  policyTypes: [Ingress, Egress]
  ingress:
  - from:
    - podSelector: { matchLabels: { app: web } }            # pods in this namespace
    - namespaceSelector: { matchLabels: { team: ops } }     # OR any pod in ops namespaces
    ports:
    - { protocol: TCP, port: 8080 }
  egress:
  - to:
    - podSelector: { matchLabels: { app: db } }
    ports:
    - { protocol: TCP, port: 5432 }
  - ports:                                                  # allow DNS!
    - { protocol: UDP, port: 53 }
    - { protocol: TCP, port: 53 }</pre>
<h3>The AND/OR trap</h3>
<pre>from:
- namespaceSelector: { matchLabels: { team: ops } }   # two items = OR
- podSelector: { matchLabels: { app: web } }

from:
- namespaceSelector: { matchLabels: { team: ops } }   # one item = AND:
  podSelector: { matchLabels: { app: web } }          # app=web pods IN ops namespaces</pre>
<h3>Common patterns</h3>
<pre># default deny all ingress in a namespace
spec:
  podSelector: {}
  policyTypes: [Ingress]

# allow from a namespace by name (every namespace has this label automatically)
namespaceSelector:
  matchLabels: { kubernetes.io/metadata.name: monitoring }</pre>
<p>When you restrict egress, remember to allow DNS (port 53) or service names stop resolving.</p>`,
      keys: ["Selected pods become isolated; only explicitly allowed traffic gets through.",
        "Separate list items are OR; selectors in the same item are AND.",
        "podSelector: {} selects every pod in the namespace.",
        "Allow port 53 when restricting egress."],
      check: [
        { q: "After adding an egress policy, pods can reach the DB by IP but not by Service name. Why?", options: ["The DB Service is headless", "DNS (port 53) egress isn't allowed", "kube-proxy is down", "Ingress is blocked"], answer: 1,
          explain: "Name lookups go to CoreDNS on port 53, which also needs an egress rule." }
      ], labs: ["netpol"] },

    { id: "n5", m: "network", title: "Ingress and Gateway API", mins: 12,
      body: `
<p>Services expose ports. To route HTTP by host name and path, with TLS, you use <b>Ingress</b> or its successor <b>Gateway API</b>. Both need a controller installed in the cluster (for example ingress-nginx, Traefik, Envoy Gateway).</p>
<h3>Ingress</h3>
<pre>apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: shop }
spec:
  ingressClassName: nginx
  tls:
  - hosts: [shop.example.com]
    secretName: shop-tls
  rules:
  - host: shop.example.com
    http:
      paths:
      - path: /api
        pathType: Prefix          # Prefix | Exact | ImplementationSpecific
        backend:
          service: { name: api, port: { number: 80 } }
      - path: /
        pathType: Prefix
        backend:
          service: { name: web, port: { number: 80 } }</pre>
<pre>kubectl create ingress shop --class=nginx \\
  --rule="shop.example.com/api*=api:80" --rule="shop.example.com/*=web:80"
kubectl get ingressclass</pre>
<h3>Gateway API</h3>
<p>Gateway API splits responsibilities across roles and supports more than HTTP:</p>
<table class="tbl">
<tr><th>Resource</th><th>Owned by</th><th>Defines</th></tr>
<tr><td>GatewayClass</td><td>Infrastructure provider</td><td>Which controller implements gateways</td></tr>
<tr><td>Gateway</td><td>Cluster operator</td><td>Listeners: ports, protocols, hostnames, TLS, which namespaces may attach routes</td></tr>
<tr><td>HTTPRoute (also GRPCRoute, TLSRoute...)</td><td>App teams</td><td>Matching rules and backend Services</td></tr>
</table>
<pre>apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: { name: main-gw, namespace: infra }
spec:
  gatewayClassName: envoy
  listeners:
  - name: http
    protocol: HTTP
    port: 80
    allowedRoutes:
      namespaces: { from: All }
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: shop, namespace: web }
spec:
  parentRefs: [{ name: main-gw, namespace: infra }]
  hostnames: [shop.example.com]
  rules:
  - matches: [{ path: { type: PathPrefix, value: /api } }]
    backendRefs: [{ name: api, port: 80 }]
  - backendRefs:                       # traffic split
    - { name: web-v1, port: 80, weight: 90 }
    - { name: web-v2, port: 80, weight: 10 }</pre>
<pre>kubectl get gatewayclass,gateway,httproute -A
kubectl describe httproute shop -n web      # check Accepted / ResolvedRefs conditions</pre>
<p>You may be asked to migrate an Ingress to Gateway API: the Ingress's class becomes a Gateway, and each host/path rule becomes an HTTPRoute rule.</p>`,
      keys: ["Ingress and Gateway API both need a controller.",
        "Ingress: host + path rules to Services, TLS via a Secret, ingressClassName picks the controller.",
        "Gateway API: GatewayClass → Gateway (listeners) → HTTPRoute (rules), linked by parentRefs.",
        "Check HTTPRoute status conditions when routes don't work."],
      check: [
        { q: "An HTTPRoute in namespace 'web' isn't accepted by a Gateway in 'infra'. What should you check first?", options: ["The pod CIDR", "The Gateway listener's allowedRoutes namespaces", "The kubelet", "The Service type"], answer: 1,
          explain: "By default a listener only accepts routes from its own namespace. allowedRoutes controls that." }
      ], labs: ["gateway"] },

    /* ======================= STORAGE ======================= */
    { id: "s1", m: "storage", title: "Volumes", mins: 8,
      body: `
<p>A container's filesystem disappears when the container restarts. <b>Volumes</b> are defined at the pod level and mounted into containers.</p>
<table class="tbl">
<tr><th>Type</th><th>Lifetime</th><th>Use</th></tr>
<tr><td><code>emptyDir</code></td><td>Pod</td><td>Scratch space, sharing files between containers (<code>medium: Memory</code> for tmpfs)</td></tr>
<tr><td><code>hostPath</code></td><td>Node</td><td>A node directory, e.g. for node agents. Data is tied to that node; avoid for apps.</td></tr>
<tr><td><code>configMap</code> / <code>secret</code></td><td>Object</td><td>Config files</td></tr>
<tr><td><code>projected</code></td><td>Object</td><td>Several sources in one directory, including ServiceAccount tokens</td></tr>
<tr><td><code>persistentVolumeClaim</code></td><td>Independent</td><td>Real persistent storage (next lesson)</td></tr>
</table>
<pre>spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "while true; do date >> /data/log; sleep 5; done"]
    volumeMounts:
    - { name: shared, mountPath: /data }
  - name: reader
    image: busybox:1.36
    command: ["sh", "-c", "tail -F /data/log"]
    volumeMounts:
    - { name: shared, mountPath: /data, readOnly: true }
  volumes:
  - name: shared
    emptyDir: {}
  - name: host-logs
    hostPath: { path: /var/log, type: Directory }</pre>
<p>Use <code>subPath</code> to mount a single file or subdirectory from a volume without hiding the rest of the target directory.</p>`,
      keys: ["Volumes are declared on the pod and mounted per container.",
        "emptyDir lives as long as the pod; hostPath data stays on that node.",
        "Use a PVC for data that must survive pods and nodes."],
      check: [
        { q: "Two containers in a pod need to share temporary files. Which volume type?", options: ["hostPath", "emptyDir", "PersistentVolume", "secret"], answer: 1,
          explain: "emptyDir is created with the pod and visible to all its containers." }
      ] },

    { id: "s2", m: "storage", title: "PersistentVolumes, claims and StorageClasses", mins: 15,
      body: `
<p>Persistent storage separates <b>supply</b> from <b>demand</b>:</p>
<ul>
<li>A <b>PersistentVolume (PV)</b> is a piece of storage in the cluster (cluster-scoped).</li>
<li>A <b>PersistentVolumeClaim (PVC)</b> is a request for storage by a namespace's workloads.</li>
<li>A <b>StorageClass</b> describes a kind of storage and lets claims <b>dynamically provision</b> PVs through a CSI driver.</li>
</ul>
<h3>Static provisioning</h3>
<pre>apiVersion: v1
kind: PersistentVolume
metadata: { name: pv-data }
spec:
  capacity: { storage: 2Gi }
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: manual
  hostPath: { path: /mnt/data }
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: data, namespace: app }
spec:
  storageClassName: manual        # must match the PV
  accessModes: [ReadWriteOnce]
  resources: { requests: { storage: 1Gi } }   # PV must be at least this big</pre>
<h3>Dynamic provisioning</h3>
<pre>apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: ebs.csi.aws.com         # the CSI driver
reclaimPolicy: Delete
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true</pre>
<p>A PVC naming <code>storageClassName: fast</code> (or none, if fast is the default) gets a new PV created automatically.</p>
<h3>Using the claim</h3>
<pre>volumes:
- name: data
  persistentVolumeClaim: { claimName: data }</pre>
<h3>Reference</h3>
<table class="tbl">
<tr><th>Access mode</th><th>Meaning</th></tr>
<tr><td>ReadWriteOnce (RWO)</td><td>Read-write by one <b>node</b></td></tr>
<tr><td>ReadOnlyMany (ROX)</td><td>Read-only by many nodes</td></tr>
<tr><td>ReadWriteMany (RWX)</td><td>Read-write by many nodes (NFS, CephFS...)</td></tr>
<tr><td>ReadWriteOncePod (RWOP)</td><td>Read-write by one <b>pod</b></td></tr>
</table>
<table class="tbl">
<tr><th>Reclaim policy</th><th>After the PVC is deleted</th></tr>
<tr><td>Delete</td><td>PV and backing storage are deleted (default for dynamic)</td></tr>
<tr><td>Retain</td><td>PV becomes <code>Released</code>; data kept; admin cleans up (remove <code>spec.claimRef</code> to reuse)</td></tr>
</table>
<h3>Why is my PVC Pending?</h3>
<ul>
<li>No PV matches the class, access mode or size (static).</li>
<li>No default StorageClass and none named, or the provisioner isn't running (dynamic).</li>
<li><code>WaitForFirstConsumer</code>: it binds only once a pod using it is scheduled. That's expected.</li>
</ul>
<pre>kubectl get pv,pvc -A
kubectl describe pvc data -n app       # events explain why it's Pending
kubectl get sc
kubectl patch pvc data -n app -p '{"spec":{"resources":{"requests":{"storage":"5Gi"}}}}'   # expand</pre>`,
      keys: ["PV = supply (cluster-scoped), PVC = request (namespaced), StorageClass = dynamic provisioning.",
        "A PVC binds to a PV with matching class, compatible access mode and enough capacity.",
        "Retain keeps data and leaves the PV Released; Delete removes it.",
        "WaitForFirstConsumer keeps the PVC Pending until a pod uses it."],
      check: [
        { q: "A PVC requests 5Gi with class 'manual'. The only PV is 2Gi with class 'manual'. What happens?", options: ["It binds and expands the PV", "It stays Pending", "It binds with 2Gi", "The PV is resized"], answer: 1,
          explain: "A PV must have at least the requested capacity. No match, so the claim stays Pending." },
        { q: "Which access mode guarantees only a single pod can write?", options: ["ReadWriteOnce", "ReadWriteOncePod", "ReadWriteMany", "ReadOnlyMany"], answer: 1,
          explain: "RWO is per node; several pods on the same node could still mount it. RWOP is per pod." }
      ], labs: ["pvc"] },

    /* ======================= TROUBLESHOOTING ======================= */
    { id: "t1", m: "trouble", title: "A troubleshooting method and broken workloads", mins: 15,
      body: `
<p>Troubleshooting is 30% of the exam. Work from the top down, and let events and logs tell you where to look instead of guessing.</p>
<ol>
<li><b>What's broken?</b> <code>kubectl get pods -A</code>, <code>kubectl get nodes</code>, <code>kubectl get events -A --sort-by=.metadata.creationTimestamp</code></li>
<li><b>Why?</b> <code>kubectl describe</code> (events at the bottom), <code>kubectl logs</code>, <code>kubectl logs --previous</code></li>
<li><b>Fix</b> the owner (Deployment, not the pod), then <b>verify</b>.</li>
</ol>
<h3>Pod status cheat sheet</h3>
<table class="tbl">
<tr><th>Status</th><th>Meaning</th><th>Look at</th></tr>
<tr><td>Pending</td><td>Not scheduled</td><td>describe → FailedScheduling: resources, taints, affinity, nodeSelector, PVC binding. No events at all: scheduler down.</td></tr>
<tr><td>ContainerCreating (stuck)</td><td>Node-side setup failing</td><td>describe → volume mount errors, CNI errors, missing secrets for volumes</td></tr>
<tr><td>ImagePullBackOff / ErrImagePull</td><td>Can't pull image</td><td>Image name or tag typo, private registry without imagePullSecrets, registry unreachable</td></tr>
<tr><td>CreateContainerConfigError</td><td>Bad config reference</td><td>Missing ConfigMap, Secret or key in env</td></tr>
<tr><td>CrashLoopBackOff</td><td>Starts then exits, repeatedly</td><td><code>logs --previous</code>, exit code, command/args, liveness probe, missing config</td></tr>
<tr><td>OOMKilled (exit 137)</td><td>Over memory limit</td><td>Raise the limit or fix the app</td></tr>
<tr><td>Running but 0/1 Ready</td><td>Readiness probe failing</td><td>describe → probe failures; wrong port or path</td></tr>
<tr><td>Terminating (stuck)</td><td>Finalizers or node gone</td><td><code>kubectl delete pod X --force --grace-period=0</code></td></tr>
</table>
<h3>Useful commands</h3>
<pre>kubectl describe pod api -n prod | sed -n '/Events/,$p'
kubectl logs api -n prod -c app --previous --tail=50
kubectl logs deploy/api -n prod --all-containers
kubectl get pod api -o jsonpath='{.status.containerStatuses[*].lastState}'
kubectl exec -it api -- sh                     # look inside
kubectl debug -it api --image=busybox:1.36 --target=app   # ephemeral debug container
kubectl get rs -n prod                         # is the Deployment creating pods?
kubectl describe deploy api -n prod            # conditions, e.g. quota exceeded</pre>
<p>If a Deployment has no pods at all, check its ReplicaSet's events (often ResourceQuota or admission errors), then whether kube-controller-manager is running.</p>`,
      keys: ["get → describe (events) → logs → fix the owner → verify.",
        "Pending = scheduling; ContainerCreating = node-side setup; CrashLoopBackOff = the app exits.",
        "logs --previous shows why the last container died.",
        "No pods from a Deployment: check ReplicaSet events, quotas and the controller manager."],
      check: [
        { q: "A pod is CreateContainerConfigError. Most likely cause?", options: ["Wrong image tag", "A referenced ConfigMap or Secret doesn't exist", "Not enough CPU", "Bad liveness probe"], answer: 1,
          explain: "The kubelet can't build the container's config because a referenced ConfigMap, Secret or key is missing." },
        { q: "A Deployment shows 0/3 ready and there are no pods. describe rs shows 'exceeded quota'. What's the fix?", options: ["Restart the scheduler", "Set resource requests/limits that fit the quota, or raise the quota", "Delete the namespace", "Add a toleration"], answer: 1,
          explain: "ResourceQuota admission rejects the pods. Make them fit, or adjust the quota as the task allows." }
      ], labs: ["crashloop"] },

    { id: "t2", m: "trouble", title: "Troubleshooting the control plane and nodes", mins: 15,
      body: `
<h3>Control plane components</h3>
<p>On kubeadm clusters these are static pods. If the API server is down, kubectl won't work, so use the container runtime and logs on the control plane node directly.</p>
<pre>kubectl get pods -n kube-system                  # if the API works
crictl ps -a | grep -E 'apiserver|etcd|scheduler|controller'
crictl logs CONTAINER_ID
ls /var/log/pods/                                # logs survive container restarts
tail /var/log/pods/kube-system_kube-apiserver-*/kube-apiserver/*.log
journalctl -u kubelet | grep -i error | tail     # e.g. YAML errors in a manifest</pre>
<p>Typical exam breakage: a typo in a flag, a wrong certificate path, a wrong port, or a wrong image name in a file under <code>/etc/kubernetes/manifests/</code>. Fix the file, save it, and the kubelet recreates the pod (allow about a minute).</p>
<table class="tbl">
<tr><th>Symptom</th><th>Suspect</th></tr>
<tr><td>kubectl: connection refused :6443</td><td>kube-apiserver (or etcd, which it depends on)</td></tr>
<tr><td>New pods stay Pending with no events</td><td>kube-scheduler</td></tr>
<tr><td>Deployments create no ReplicaSets/pods; scaling does nothing</td><td>kube-controller-manager</td></tr>
<tr><td>Service names don't resolve</td><td>CoreDNS</td></tr>
</table>
<h3>Nodes</h3>
<pre>kubectl get nodes
kubectl describe node node01        # Conditions: Ready, MemoryPressure, DiskPressure, PIDPressure
ssh node01
systemctl status kubelet
journalctl -u kubelet -n 100 --no-pager
systemctl status containerd
crictl info | head</pre>
<table class="tbl">
<tr><th>NotReady cause</th><th>Fix</th></tr>
<tr><td>kubelet stopped or disabled</td><td><code>systemctl enable --now kubelet</code></td></tr>
<tr><td>Bad kubelet config (wrong CA file, wrong flag)</td><td>Fix <code>/var/lib/kubelet/config.yaml</code> or <code>/etc/kubernetes/kubelet.conf</code>, or the drop-in under <code>/usr/lib/systemd/system/kubelet.service.d/</code>; then <code>systemctl daemon-reload && systemctl restart kubelet</code></td></tr>
<tr><td>Container runtime down</td><td><code>systemctl restart containerd</code></td></tr>
<tr><td>Expired certificates</td><td><code>kubeadm certs check-expiration</code>, <code>kubeadm certs renew</code></td></tr>
<tr><td>Disk full</td><td><code>df -h</code>; clean up images with <code>crictl rmi --prune</code></td></tr>
</table>
<h3>Key file locations</h3>
<pre>/etc/kubernetes/manifests/           static pods
/etc/kubernetes/pki/                 certificates
/etc/kubernetes/admin.conf           admin kubeconfig
/etc/kubernetes/kubelet.conf         kubelet's kubeconfig
/var/lib/kubelet/config.yaml         kubelet config
/var/log/pods/, /var/log/containers/ container logs</pre>`,
      keys: ["When kubectl is down, use crictl, /var/log/pods and journalctl on the control plane.",
        "Fix static pod manifests in place; the kubelet recreates them.",
        "NotReady node: check kubelet status and journal, then the container runtime.",
        "After editing kubelet files: systemctl daemon-reload && systemctl restart kubelet."],
      check: [
        { q: "Scaling a Deployment from 2 to 5 does nothing, and no new ReplicaSet events appear. Which component do you check?", options: ["kube-scheduler", "kube-controller-manager", "kube-proxy", "etcd"], answer: 1,
          explain: "The ReplicaSet controller (inside kube-controller-manager) creates the pods. If it's down, nothing reacts to the new replica count." },
        { q: "A kube-apiserver manifest has a YAML syntax error. Where do you see that?", options: ["kubectl logs", "crictl logs of the apiserver container", "journalctl -u kubelet", "CoreDNS logs"], answer: 2,
          explain: "With invalid YAML no container is created at all, so only the kubelet's own logs mention the parse error." }
      ], labs: ["node-notready", "apiserver-broken"] },

    { id: "t3", m: "trouble", title: "Troubleshooting Services and networking", mins: 10,
      body: `
<p>Debug connectivity layer by layer, from inside the cluster.</p>
<pre>kubectl run tmp --rm -it --image=busybox:1.36 --restart=Never -- sh
# inside:
wget -qO- -T 3 http://POD_IP:8080        # 1. does the pod itself answer?
wget -qO- -T 3 http://SERVICE_IP:80      # 2. does the Service IP work?
nslookup web.shop                        # 3. does DNS resolve?
wget -qO- -T 3 http://web.shop           # 4. the full path</pre>
<table class="tbl">
<tr><th>Step that fails</th><th>Check</th></tr>
<tr><td>Pod IP</td><td>Is the app listening on that port? <code>kubectl logs</code>, <code>kubectl exec -- netstat -tlnp</code>. Is the pod Ready?</td></tr>
<tr><td>Service IP</td><td><code>kubectl get endpoints</code>: empty means a selector mismatch or no Ready pods. Wrong <code>targetPort</code>. kube-proxy pods running?</td></tr>
<tr><td>DNS</td><td>CoreDNS pods running? <code>kube-dns</code> Service has endpoints? Corefile edited badly? Egress NetworkPolicy blocking port 53?</td></tr>
<tr><td>Only from some pods</td><td>NetworkPolicies: <code>kubectl get netpol -A</code>, check selectors and AND/OR</td></tr>
<tr><td>Between nodes only</td><td>CNI pods healthy on every node? <code>kubectl get pods -n kube-system -o wide</code></td></tr>
</table>
<pre>kubectl get svc web -o wide; kubectl get pods -l app=web --show-labels
kubectl get endpointslices -l kubernetes.io/service-name=web -o wide
kubectl -n kube-system get pods -l k8s-app=kube-dns
kubectl -n kube-system logs -l k8s-app=kube-dns
kubectl -n kube-system get pods -l k8s-app=kube-proxy
kubectl get netpol -n shop -o yaml</pre>`,
      keys: ["Test pod IP → Service IP → DNS name, from a temporary pod.",
        "Empty endpoints mean selector mismatch or no Ready pods.",
        "DNS issues: CoreDNS pods, kube-dns endpoints, Corefile, egress port 53.",
        "Cross-node only failures point at the CNI."],
      check: [
        { q: "Pods can reach a Service by its ClusterIP but not by name. What's next?", options: ["Check the Service selector", "Check CoreDNS and DNS egress", "Recreate the Service", "Change the Service type"], answer: 1,
          explain: "The IP works, so the Service and endpoints are fine. The name resolution layer is the problem." }
      ] },

    { id: "t4", m: "trouble", title: "Monitoring, logs and events", mins: 8,
      body: `
<h3>Resource usage</h3>
<p><b>metrics-server</b> collects CPU and memory from each kubelet. It powers <code>kubectl top</code> and the HPA.</p>
<pre>kubectl top nodes
kubectl top pods -A --sort-by=memory
kubectl top pods -n prod --containers
kubectl top pods -l app=web</pre>
<p>A typical task: "write the name of the pod using the most CPU in namespace X to /opt/answer.txt".</p>
<pre>kubectl top pods -n X --sort-by=cpu --no-headers | head -1 | awk '{print $1}' > /opt/answer.txt</pre>
<h3>Logs</h3>
<pre>kubectl logs POD                         # one container
kubectl logs POD -c sidecar              # a specific container
kubectl logs POD --previous              # the last crashed instance
kubectl logs -f deploy/web               # follow, through the controller
kubectl logs -l app=web --all-containers --prefix --tail=20
kubectl logs POD --since=1h</pre>
<p>On the node, container logs are under <code>/var/log/pods/NAMESPACE_POD_UID/CONTAINER/</code> and <code>/var/log/containers/</code>. Cluster-level log shipping (a DaemonSet that reads these files) isn't built in.</p>
<h3>Events</h3>
<p>Events are short-lived (one hour by default) records of what controllers did.</p>
<pre>kubectl get events -n prod --sort-by=.metadata.creationTimestamp
kubectl get events -A --field-selector type=Warning
kubectl events --for pod/api -n prod</pre>`,
      keys: ["kubectl top needs metrics-server.",
        "logs: -c for a container, --previous for crashes, -l for many pods.",
        "Events expire quickly; sort them by creation time and filter Warnings."],
      check: [
        { q: "kubectl top returns 'Metrics API not available'. What's missing?", options: ["CoreDNS", "metrics-server", "kube-proxy", "A StorageClass"], answer: 1,
          explain: "kubectl top reads the Metrics API, which metrics-server provides." }
      ] }
  ]
};

/* Cluster architecture diagram used by lesson f1. */
window.CKA_COURSE.diagrams = {
  ARCH_DIAGRAM: `<svg viewBox="0 0 760 330" role="img" aria-label="Control plane with API server, etcd, scheduler and controller manager, connected to two worker nodes each with kubelet, kube-proxy, container runtime and pods">
  <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#7aa7ff"/></marker></defs>
  <rect x="10" y="10" width="740" height="120" rx="12" fill="#18243f" stroke="#4f8cff"/>
  <text x="26" y="34" fill="#7aa7ff" font-size="14" font-weight="700">Control plane</text>
  <g font-size="13" fill="#e6eaf2" text-anchor="middle">
    <rect x="290" y="48" width="180" height="60" rx="8" fill="#4f8cff"/><text x="380" y="75" font-weight="700" fill="#fff">kube-apiserver</text><text x="380" y="94" fill="#e6efff" font-size="11">:6443</text>
    <rect x="30" y="48" width="150" height="60" rx="8" fill="#253255" stroke="#3a4a75"/><text x="105" y="76">etcd</text><text x="105" y="94" font-size="11" fill="#94a0b8">cluster state</text>
    <rect x="510" y="48" width="105" height="60" rx="8" fill="#253255" stroke="#3a4a75"/><text x="562" y="76">scheduler</text><text x="562" y="94" font-size="11" fill="#94a0b8">picks nodes</text>
    <rect x="625" y="48" width="115" height="60" rx="8" fill="#253255" stroke="#3a4a75"/><text x="682" y="76">controller</text><text x="682" y="92">manager</text>
  </g>
  <g stroke="#7aa7ff" stroke-width="2" fill="none">
    <path d="M180 78H288" marker-end="url(#ah)" marker-start="url(#ah)"/>
    <path d="M508 78H472" marker-end="url(#ah)"/>
    <path d="M380 110V150H190V176" marker-end="url(#ah)"/>
    <path d="M380 150H570V176" marker-end="url(#ah)"/>
  </g>
  <g font-size="12" text-anchor="middle">
    <g>
      <rect x="20" y="180" width="340" height="140" rx="12" fill="#151d2e" stroke="#2b3653"/>
      <text x="36" y="202" fill="#94a0b8" font-size="13" text-anchor="start" font-weight="700">Worker node 1</text>
      <rect x="36" y="214" width="90" height="34" rx="6" fill="#253255"/><text x="81" y="235" fill="#e6eaf2">kubelet</text>
      <rect x="136" y="214" width="96" height="34" rx="6" fill="#253255"/><text x="184" y="235" fill="#e6eaf2">kube-proxy</text>
      <rect x="242" y="214" width="104" height="34" rx="6" fill="#253255"/><text x="294" y="235" fill="#e6eaf2">containerd</text>
      <rect x="36" y="262" width="94" height="44" rx="8" fill="#1d3a2c" stroke="#3fb97a"/><text x="83" y="289" fill="#bfeacf">pod</text>
      <rect x="140" y="262" width="94" height="44" rx="8" fill="#1d3a2c" stroke="#3fb97a"/><text x="187" y="289" fill="#bfeacf">pod</text>
    </g>
    <g>
      <rect x="400" y="180" width="340" height="140" rx="12" fill="#151d2e" stroke="#2b3653"/>
      <text x="416" y="202" fill="#94a0b8" font-size="13" text-anchor="start" font-weight="700">Worker node 2</text>
      <rect x="416" y="214" width="90" height="34" rx="6" fill="#253255"/><text x="461" y="235" fill="#e6eaf2">kubelet</text>
      <rect x="516" y="214" width="96" height="34" rx="6" fill="#253255"/><text x="564" y="235" fill="#e6eaf2">kube-proxy</text>
      <rect x="622" y="214" width="104" height="34" rx="6" fill="#253255"/><text x="674" y="235" fill="#e6eaf2">containerd</text>
      <rect x="416" y="262" width="94" height="44" rx="8" fill="#1d3a2c" stroke="#3fb97a"/><text x="463" y="289" fill="#bfeacf">pod</text>
    </g>
  </g>
</svg>`
};
