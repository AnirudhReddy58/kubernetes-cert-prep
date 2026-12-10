/* CKA study content. Domains and weights follow the CNCF CKA curriculum (2025 revision). */
window.CKA = {
  domains: [
    { id: "arch", name: "Cluster Architecture, Installation & Configuration", weight: 25,
      summary: "kubeadm install and upgrades, etcd backup and restore, RBAC, Helm, Kustomize, CRDs and operators, CNI/CSI/CRI." },
    { id: "workloads", name: "Workloads & Scheduling", weight: 15,
      summary: "Deployments, rollouts, ConfigMaps and Secrets, autoscaling, resource limits, scheduling with affinity, taints and tolerations." },
    { id: "network", name: "Services & Networking", weight: 20,
      summary: "Services, NetworkPolicies, Ingress, Gateway API, CoreDNS and pod-to-pod connectivity." },
    { id: "storage", name: "Storage", weight: 10,
      summary: "StorageClasses, dynamic provisioning, PersistentVolumes and claims, access modes and reclaim policies." },
    { id: "trouble", name: "Troubleshooting", weight: 30,
      summary: "Troubleshoot clusters, nodes, components, workloads and networking. Monitor resource usage and read logs." }
  ],

  flashcards: [
    // Cluster Architecture
    { d: "arch", q: "Where does kubeadm put the control plane static pod manifests?", a: "<code>/etc/kubernetes/manifests</code><br><br>The kubelet watches this directory (set by <code>staticPodPath</code> in <code>/var/lib/kubelet/config.yaml</code>) and runs every manifest it finds there." },
    { d: "arch", q: "How do you take an etcd snapshot?", a: "<pre>ETCDCTL_API=3 etcdctl snapshot save /opt/backup.db \\\n  --endpoints=https://127.0.0.1:2379 \\\n  --cacert=/etc/kubernetes/pki/etcd/ca.crt \\\n  --cert=/etc/kubernetes/pki/etcd/server.crt \\\n  --key=/etc/kubernetes/pki/etcd/server.key</pre>The certificate paths are in <code>/etc/kubernetes/manifests/etcd.yaml</code>." },
    { d: "arch", q: "What is the order of steps to upgrade a kubeadm control plane node?", a: "1. Upgrade the <code>kubeadm</code> package<br>2. <code>kubeadm upgrade plan</code><br>3. <code>kubeadm upgrade apply v1.X.Y</code><br>4. <code>kubectl drain</code> the node<br>5. Upgrade <code>kubelet</code> and <code>kubectl</code><br>6. <code>systemctl daemon-reload && systemctl restart kubelet</code><br>7. <code>kubectl uncordon</code>" },
    { d: "arch", q: "What is the difference between a Role and a ClusterRole?", a: "A <b>Role</b> grants permissions inside one namespace.<br>A <b>ClusterRole</b> applies cluster-wide and can cover cluster-scoped resources such as nodes and PVs. A RoleBinding can also reference a ClusterRole to grant its permissions in a single namespace." },
    { d: "arch", q: "How do you check whether a user or ServiceAccount can do something?", a: "<pre>kubectl auth can-i create deployments --as=jane -n dev\nkubectl auth can-i list pods \\\n  --as=system:serviceaccount:dev:app-sa -n dev</pre>" },
    { d: "arch", q: "Which command prints the join command for a new worker node?", a: "<pre>kubeadm token create --print-join-command</pre>Run it on the control plane, then run its output on the worker." },
    { d: "arch", q: "What do Helm and Kustomize each do?", a: "<b>Helm</b> installs templated charts as releases: <code>helm install</code>, <code>upgrade</code>, <code>rollback</code>, <code>uninstall</code>.<br><b>Kustomize</b> patches plain YAML with overlays and is built into kubectl: <code>kubectl apply -k dir/</code>." },
    { d: "arch", q: "What are CRI, CNI and CSI?", a: "<b>CRI</b>: the Container Runtime Interface, for example containerd or CRI-O.<br><b>CNI</b>: the Container Network Interface, for example Calico, Cilium or Flannel.<br><b>CSI</b>: the Container Storage Interface, for storage drivers." },
    { d: "arch", q: "How do you list the custom resource types installed in a cluster?", a: "<pre>kubectl get crd\nkubectl api-resources --api-group=&lt;group&gt;\nkubectl explain &lt;kind&gt;.spec</pre>" },

    // Workloads & Scheduling
    { d: "workloads", q: "How do you roll back a Deployment to the previous revision?", a: "<pre>kubectl rollout history deploy/web\nkubectl rollout undo deploy/web\nkubectl rollout undo deploy/web --to-revision=2</pre>" },
    { d: "workloads", q: "What do resource requests and limits do?", a: "<b>Requests</b> are what the scheduler uses to place a pod on a node.<br><b>Limits</b> are enforced at runtime: going over the CPU limit throttles the container, and going over the memory limit gets it OOMKilled." },
    { d: "workloads", q: "What is the difference between a taint and node affinity?", a: "A <b>taint</b> on a node repels pods unless they have a matching <b>toleration</b>.<br><b>Node affinity</b> on a pod attracts it to nodes with matching labels.<br>To dedicate nodes to certain pods, use both." },
    { d: "workloads", q: "What are the three taint effects?", a: "<code>NoSchedule</code>: new pods without a toleration are not scheduled.<br><code>PreferNoSchedule</code>: the scheduler avoids the node when it can.<br><code>NoExecute</code>: running pods without a toleration are also evicted." },
    { d: "workloads", q: "How do you create a ConfigMap and load it into a pod as environment variables?", a: "<pre>kubectl create configmap app-cfg --from-literal=MODE=prod</pre>In the pod spec:<pre>envFrom:\n- configMapRef:\n    name: app-cfg</pre>" },
    { d: "workloads", q: "Which command creates a HorizontalPodAutoscaler?", a: "<pre>kubectl autoscale deploy web --min=2 --max=10 --cpu-percent=70</pre>It needs metrics-server, and the pods need CPU requests set." },
    { d: "workloads", q: "How do you pin a pod to a specific node in the simplest way?", a: "Use <code>nodeSelector</code> with a node label, or set <code>nodeName</code> directly. <code>nodeName</code> skips the scheduler completely." },
    { d: "workloads", q: "What is the difference between a DaemonSet and a Deployment?", a: "A DaemonSet runs one pod on each eligible node, for example a log agent or CNI agent. A Deployment runs N replicas wherever the scheduler places them." },

    // Services & Networking
    { d: "network", q: "What are the Service types?", a: "<code>ClusterIP</code> (default, internal only)<br><code>NodePort</code> (a port on every node, 30000–32767)<br><code>LoadBalancer</code> (an external load balancer from the cloud provider)<br><code>ExternalName</code> (a DNS CNAME)" },
    { d: "network", q: "What is the DNS name of Service <code>api</code> in namespace <code>shop</code>?", a: "<code>api.shop.svc.cluster.local</code><br><br>Pods in the same namespace can just use <code>api</code>." },
    { d: "network", q: "What happens once a pod is selected by a NetworkPolicy?", a: "The pod becomes <b>isolated</b> for each policy type listed in <code>policyTypes</code> (Ingress, Egress). It then accepts only the traffic that some policy allows. Pods that no policy selects allow all traffic." },
    { d: "network", q: "Write a default-deny ingress NetworkPolicy.", a: "<pre>apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: default-deny-ingress\nspec:\n  podSelector: {}\n  policyTypes:\n  - Ingress</pre>" },
    { d: "network", q: "How do you expose a Deployment as a Service from the command line?", a: "<pre>kubectl expose deploy web --port=80 --target-port=8080 --type=NodePort</pre>" },
    { d: "network", q: "Gateway API: what is the role of GatewayClass, Gateway and HTTPRoute?", a: "<b>GatewayClass</b>: which controller implements the gateways (set up by the infrastructure provider).<br><b>Gateway</b>: the listeners, meaning ports, protocols and hostnames (owned by the cluster operator).<br><b>HTTPRoute</b>: the routing rules from paths and hosts to Services (owned by app developers)." },
    { d: "network", q: "Where is CoreDNS configured?", a: "In the <code>coredns</code> ConfigMap in <code>kube-system</code>, which holds the Corefile. CoreDNS runs as a Deployment behind the <code>kube-dns</code> Service." },
    { d: "network", q: "What does a Service without endpoints usually mean?", a: "Its <code>selector</code> matches no Ready pods. Compare <code>kubectl get endpoints svc-name</code> with the pod labels, and check readiness probes." },

    // Storage
    { d: "storage", q: "What are the PV access modes?", a: "<code>ReadWriteOnce</code> (RWO): one node<br><code>ReadOnlyMany</code> (ROX)<br><code>ReadWriteMany</code> (RWX)<br><code>ReadWriteOncePod</code> (RWOP): one pod" },
    { d: "storage", q: "What is the difference between the Retain and Delete reclaim policies?", a: "<b>Retain</b>: the PV and its data stay after the PVC is deleted. The PV becomes <code>Released</code> and an admin must clean it up by hand.<br><b>Delete</b>: the PV and its backing storage are removed. This is the default for dynamic provisioning." },
    { d: "storage", q: "What does <code>volumeBindingMode: WaitForFirstConsumer</code> do?", a: "It delays binding and provisioning until a pod that uses the PVC is scheduled, so the volume is created in that pod's zone or node. The PVC stays <code>Pending</code> until then, which is expected." },
    { d: "storage", q: "What are the conditions for a PVC to bind to a static PV?", a: "Matching <code>storageClassName</code>, compatible access modes, a PV capacity at least the size requested, and a matching selector if one is set." },
    { d: "storage", q: "What is an emptyDir volume?", a: "Scratch space that is created when a pod starts on a node and deleted when the pod leaves it. Containers in the same pod can share it." },
    { d: "storage", q: "How do you mark a StorageClass as the default?", a: "<pre>kubectl patch sc standard -p \\\n'{\"metadata\":{\"annotations\":{\"storageclass.kubernetes.io/is-default-class\":\"true\"}}}'</pre>" },

    // Troubleshooting
    { d: "trouble", q: "A node is NotReady. What do you check first?", a: "<pre>kubectl describe node node01\nssh node01\nsystemctl status kubelet\njournalctl -u kubelet -n 50</pre>The usual causes are a stopped kubelet, a bad kubelet config or certificates, a container runtime that is down, or a broken CNI." },
    { d: "trouble", q: "How do you see the logs of a container that crashed and restarted?", a: "<pre>kubectl logs pod-name --previous\nkubectl logs pod-name -c container-name -p</pre>" },
    { d: "trouble", q: "The API server is down, so kubectl doesn't work. How do you debug it?", a: "On the control plane node:<pre>crictl ps -a | grep kube-apiserver\ncrictl logs &lt;container-id&gt;\nls /var/log/pods/\njournalctl -u kubelet</pre>Then look for typos in <code>/etc/kubernetes/manifests/kube-apiserver.yaml</code>." },
    { d: "trouble", q: "What are the common reasons a pod is stuck in Pending?", a: "Not enough CPU or memory, taints with no matching toleration, a nodeSelector or affinity no node satisfies, an unbound PVC, or a scheduler that isn't running." },
    { d: "trouble", q: "What does CrashLoopBackOff mean and how do you approach it?", a: "The container starts and then keeps exiting. Read <code>kubectl logs --previous</code> and the exit code in <code>kubectl describe pod</code>. Exit code 137 means OOMKilled. Also check the command, args, config and probes." },
    { d: "trouble", q: "How do you see which pods and nodes use the most resources?", a: "<pre>kubectl top nodes\nkubectl top pods -A --sort-by=memory</pre>This requires metrics-server." },
    { d: "trouble", q: "How do you list cluster events in time order?", a: "<pre>kubectl get events -A --sort-by=.metadata.creationTimestamp</pre>" },
    { d: "trouble", q: "How do you test DNS and connectivity from inside the cluster?", a: "<pre>kubectl run tmp --rm -it --image=busybox:1.36 --restart=Never -- sh\nnslookup kubernetes.default\nwget -qO- http://svc-name.ns:80</pre>" }
  ],

  quiz: [
    // arch
    { d: "arch", q: "Which file tells you the certificate paths to use with etcdctl on a kubeadm cluster?",
      options: ["/etc/kubernetes/admin.conf", "/etc/kubernetes/manifests/etcd.yaml", "/var/lib/kubelet/config.yaml", "/etc/etcd/etcd.conf"],
      answer: 1, explain: "The etcd static pod manifest holds the --cert-file, --key-file and --trusted-ca-file flags that point to the files under /etc/kubernetes/pki/etcd/." },
    { d: "arch", q: "During a kubeadm upgrade, which command upgrades the configuration on worker nodes?",
      options: ["kubeadm upgrade apply", "kubeadm upgrade node", "kubeadm join --upgrade", "kubectl upgrade node"],
      answer: 1, explain: "Run 'kubeadm upgrade apply' on the first control plane node and 'kubeadm upgrade node' on the other control plane nodes and the workers." },
    { d: "arch", q: "A RoleBinding in namespace 'dev' refers to the ClusterRole 'view'. What does the subject get?",
      options: ["Read access across the whole cluster", "Read access only in 'dev'", "No access, because a RoleBinding can't reference a ClusterRole", "Write access in 'dev'"],
      answer: 1, explain: "A RoleBinding can reference a ClusterRole, and the permissions then apply only inside the RoleBinding's namespace." },
    { d: "arch", q: "Which command rolls back a Helm release to revision 2?",
      options: ["helm undo myapp 2", "helm rollback myapp 2", "helm upgrade myapp --revision 2", "helm history myapp --set 2"],
      answer: 1, explain: "'helm rollback RELEASE REVISION'. Use 'helm history RELEASE' to list the revisions." },
    { d: "arch", q: "After 'etcdctl snapshot restore --data-dir /var/lib/etcd-new', what else is needed?",
      options: ["Nothing, because etcd reloads automatically", "Point the etcd manifest's hostPath volume at /var/lib/etcd-new", "Run kubeadm reset", "Restart every worker node"],
      answer: 1, explain: "Change the etcd-data hostPath in /etc/kubernetes/manifests/etcd.yaml to the new directory. The kubelet then recreates the etcd static pod with the restored data." },
    { d: "arch", q: "Which command applies a Kustomize directory?",
      options: ["kubectl apply -f kustomization.yaml", "kubectl apply -k ./overlay", "kubectl kustomize apply ./overlay", "kustomize install ./overlay"],
      answer: 1, explain: "'kubectl apply -k <dir>' builds the kustomization and applies it. 'kubectl kustomize <dir>' only prints the output." },

    // workloads
    { d: "workloads", q: "A container goes over its memory limit. What happens?",
      options: ["It is throttled", "It is OOMKilled", "The pod is evicted to another node", "Nothing, because limits are only advisory"],
      answer: 1, explain: "Memory can't be compressed, so going over the limit gets the container OOMKilled (exit code 137). Only CPU is throttled." },
    { d: "workloads", q: "Which taint effect evicts pods that are already running and don't tolerate it?",
      options: ["NoSchedule", "PreferNoSchedule", "NoExecute", "Evict"],
      answer: 2, explain: "NoExecute affects running pods as well as new ones. NoSchedule only affects scheduling." },
    { d: "workloads", q: "The scheduler uses which field to decide where a pod fits?",
      options: ["resources.limits", "resources.requests", "priorityClassName only", "The node's actual usage from metrics-server"],
      answer: 1, explain: "The scheduler compares the sum of requests against each node's allocatable capacity. Actual usage is not considered." },
    { d: "workloads", q: "Which command changes the image of the 'nginx' container in deployment 'web'?",
      options: ["kubectl set image deploy/web nginx=nginx:1.27", "kubectl update deploy/web --image=nginx:1.27", "kubectl rollout image web nginx:1.27", "kubectl patch image web nginx:1.27"],
      answer: 0, explain: "'kubectl set image deploy/NAME CONTAINER=IMAGE' starts a rolling update." },
    { d: "workloads", q: "What does 'requiredDuringSchedulingIgnoredDuringExecution' node affinity mean?",
      options: ["A soft preference", "A hard rule at scheduling time. Running pods aren't evicted if labels change later", "The pod is evicted when the labels stop matching", "It applies only to DaemonSets"],
      answer: 1, explain: "'required' is a hard rule. 'IgnoredDuringExecution' means a later label change doesn't affect pods that are already running." },
    { d: "workloads", q: "A Secret is mounted as a volume. How do its values appear in the container?",
      options: ["Base64-encoded", "Decoded, one file per key", "Encrypted", "As environment variables"],
      answer: 1, explain: "Each key becomes a file that contains the decoded value." },

    // network
    { d: "network", q: "Which port range does a NodePort Service use by default?",
      options: ["1–1024", "8000–9000", "30000–32767", "Any free port"],
      answer: 2, explain: "The kube-apiserver flag --service-node-port-range defaults to 30000-32767." },
    { d: "network", q: "A NetworkPolicy has podSelector {} and policyTypes [Ingress] with no ingress rules. What does it do?",
      options: ["Allows all ingress", "Denies all ingress to every pod in the namespace", "Denies all egress", "Nothing"],
      answer: 1, explain: "An empty podSelector selects every pod in the namespace. Listing Ingress with no rules allows no inbound traffic, so this is a default deny." },
    { d: "network", q: "In a NetworkPolicy 'from' list, what does one entry with both namespaceSelector and podSelector mean?",
      options: ["Either selector matching is enough (OR)", "Pods that match podSelector inside namespaces that match namespaceSelector (AND)", "It's invalid", "The podSelector is ignored"],
      answer: 1, explain: "Both selectors in one list item means AND. As separate list items ('- namespaceSelector' and '- podSelector') they mean OR. This is a common exam trap." },
    { d: "network", q: "A Service shows no endpoints. What is the most likely cause?",
      options: ["The kube-proxy version", "The Service selector doesn't match the pod labels, or the pods aren't Ready", "The Service type is ClusterIP", "CoreDNS is down"],
      answer: 1, explain: "Endpoints list the Ready pods that match the selector. Compare the selector with 'kubectl get pods --show-labels'." },
    { d: "network", q: "In Gateway API, which resource maps hostnames and paths to backend Services?",
      options: ["GatewayClass", "Gateway", "HTTPRoute", "IngressClass"],
      answer: 2, explain: "An HTTPRoute attaches to a Gateway through parentRefs and sends traffic to backendRefs." },
    { d: "network", q: "Which component programs the Service virtual IPs on each node, through iptables, IPVS or nftables?",
      options: ["kubelet", "kube-proxy", "CoreDNS", "kube-controller-manager"],
      answer: 1, explain: "kube-proxy watches Services and EndpointSlices and programs node rules. Some CNIs, such as Cilium, can replace it." },

    // storage
    { d: "storage", q: "A PVC is Pending and its StorageClass uses WaitForFirstConsumer. What is most likely?",
      options: ["The provisioner is broken", "No pod using the PVC has been scheduled yet", "The access mode is wrong", "The PVC is too large"],
      answer: 1, explain: "With WaitForFirstConsumer, binding waits until a pod that uses the claim is scheduled. Pending is normal before that." },
    { d: "storage", q: "Which access mode lets exactly one pod mount the volume read-write?",
      options: ["ReadWriteOnce", "ReadWriteOncePod", "ReadOnlyMany", "ReadWriteMany"],
      answer: 1, explain: "RWO limits the volume to one node, so several pods on that node could share it. RWOP limits it to one pod." },
    { d: "storage", q: "A PVC bound to a PV with reclaimPolicy Retain is deleted. What state is the PV in?",
      options: ["Available", "Released", "Deleted", "Failed"],
      answer: 1, explain: "The PV becomes Released and keeps its claimRef, so new claims can't bind to it. To reuse it, an admin removes the claimRef." },
    { d: "storage", q: "Which field in a PVC requests a particular StorageClass?",
      options: ["spec.class", "spec.storageClassName", "metadata.annotations.storageclass", "spec.provisioner"],
      answer: 1, explain: "spec.storageClassName. If it's left out, the default StorageClass is used. Setting it to \"\" disables dynamic provisioning." },
    { d: "storage", q: "Which volume type shares scratch space between containers in a pod and is deleted with the pod?",
      options: ["hostPath", "emptyDir", "persistentVolumeClaim", "configMap"],
      answer: 1, explain: "emptyDir lives as long as the pod does. hostPath data stays on the node." },

    // trouble
    { d: "trouble", q: "kubectl returns 'connection refused' on port 6443. Where do you look first?",
      options: ["CoreDNS logs", "The kube-apiserver container and its static pod manifest on the control plane", "The worker node's kube-proxy", "The scheduler logs"],
      answer: 1, explain: "Port 6443 is the API server. Use 'crictl ps -a' and 'crictl logs' on the control plane, and check /etc/kubernetes/manifests/kube-apiserver.yaml for errors." },
    { d: "trouble", q: "A container's exit code is 137. What usually caused it?",
      options: ["A configuration error", "OOMKilled or SIGKILL", "Image pull failure", "Liveness probe success"],
      answer: 1, explain: "137 = 128 + 9 (SIGKILL), most often because the container went over its memory limit." },
    { d: "trouble", q: "Pods are created but none are ever scheduled, and every pod stays Pending with no events. What do you suspect?",
      options: ["kube-proxy", "kube-scheduler is down", "etcd is full", "The CNI"],
      answer: 1, explain: "When the scheduler is down, no pod gets a node and no FailedScheduling events are written. Check its static pod in kube-system." },
    { d: "trouble", q: "A Deployment is created, but no ReplicaSet or pods ever appear. Which component do you suspect?",
      options: ["kube-scheduler", "kube-controller-manager", "kubelet", "CoreDNS"],
      answer: 1, explain: "The Deployment and ReplicaSet controllers run inside kube-controller-manager." },
    { d: "trouble", q: "How do you read kubelet logs on a systemd node?",
      options: ["kubectl logs kubelet", "journalctl -u kubelet", "cat /var/log/kubelet.log, always", "crictl logs kubelet"],
      answer: 1, explain: "The kubelet runs as a systemd service rather than a pod, so read its logs with journalctl." },
    { d: "trouble", q: "A pod shows ImagePullBackOff. What is NOT a likely cause?",
      options: ["A typo in the image name or tag", "Missing imagePullSecrets for a private registry", "The registry can't be reached", "The container went over its CPU limit"],
      answer: 3, explain: "CPU limits only apply once the container is running. Image pull problems come from the image name, credentials or the network." }
  ],

  labs: [
    { id: "etcd-backup", d: "arch", title: "Back up and restore etcd", difficulty: "Hard",
      task: "<ul><li>Save an etcd snapshot to <code>/opt/etcd-backup.db</code>.</li><li>Restore it to <code>/var/lib/etcd-restore</code> and point the cluster at the restored data.</li></ul>",
      solution: `# Find the cert paths
grep -E 'cert|key|trusted' /etc/kubernetes/manifests/etcd.yaml

ETCDCTL_API=3 etcdctl snapshot save /opt/etcd-backup.db \\
  --endpoints=https://127.0.0.1:2379 \\
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \\
  --cert=/etc/kubernetes/pki/etcd/server.crt \\
  --key=/etc/kubernetes/pki/etcd/server.key

# Restore (newer etcd versions: etcdutl snapshot restore)
ETCDCTL_API=3 etcdctl snapshot restore /opt/etcd-backup.db \\
  --data-dir /var/lib/etcd-restore

# Point the etcd static pod at the new data dir
vi /etc/kubernetes/manifests/etcd.yaml
#   volumes:
#   - hostPath:
#       path: /var/lib/etcd-restore   # <- change
#     name: etcd-data

# Wait for etcd and the API server to come back
watch crictl ps` },
    { id: "kubeadm-upgrade", d: "arch", title: "Upgrade the control plane with kubeadm", difficulty: "Hard",
      task: "Upgrade the control plane node <code>controlplane</code> by one minor version (for example 1.31 to 1.32), including kubelet and kubectl.",
      solution: `# On controlplane. Check the docs for the package repo change between minor versions.
apt-mark unhold kubeadm
apt-get update && apt-get install -y kubeadm='1.32.x-*'
apt-mark hold kubeadm

kubeadm upgrade plan
kubeadm upgrade apply v1.32.x

kubectl drain controlplane --ignore-daemonsets

apt-mark unhold kubelet kubectl
apt-get install -y kubelet='1.32.x-*' kubectl='1.32.x-*'
apt-mark hold kubelet kubectl
systemctl daemon-reload && systemctl restart kubelet

kubectl uncordon controlplane
kubectl get nodes` },
    { id: "rbac", d: "arch", title: "RBAC for a ServiceAccount", difficulty: "Medium",
      task: "<ul><li>Create ServiceAccount <code>deployer</code> in namespace <code>apps</code>.</li><li>Allow it to <code>create</code>, <code>list</code> and <code>update</code> Deployments in <code>apps</code> only.</li><li>Check the result with <code>kubectl auth can-i</code>.</li></ul>",
      solution: `kubectl create ns apps
kubectl -n apps create sa deployer
kubectl -n apps create role deploy-mgr \\
  --verb=create,list,update --resource=deployments
kubectl -n apps create rolebinding deploy-mgr-binding \\
  --role=deploy-mgr --serviceaccount=apps:deployer

kubectl auth can-i create deployments -n apps \\
  --as=system:serviceaccount:apps:deployer   # yes
kubectl auth can-i delete deployments -n apps \\
  --as=system:serviceaccount:apps:deployer   # no` },
    { id: "helm", d: "arch", title: "Install a Helm chart with custom values", difficulty: "Easy",
      task: "Add the Bitnami repo and install the chart <code>bitnami/nginx</code> as release <code>web</code> in namespace <code>web</code> with <code>replicaCount=2</code>.",
      solution: `helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update
helm search repo bitnami/nginx
helm install web bitnami/nginx -n web --create-namespace \\
  --set replicaCount=2
helm list -n web
kubectl -n web get deploy` },
    { id: "rolling-update", d: "workloads", title: "Rolling update and rollback", difficulty: "Easy",
      task: "<ul><li>Create Deployment <code>web</code> with <code>nginx:1.26</code> and 3 replicas.</li><li>Update it to <code>nginx:1.27</code> and record why.</li><li>Roll it back.</li></ul>",
      solution: `kubectl create deploy web --image=nginx:1.26 --replicas=3
kubectl set image deploy/web nginx=nginx:1.27
kubectl annotate deploy/web kubernetes.io/change-cause="bump to 1.27"
kubectl rollout status deploy/web
kubectl rollout history deploy/web
kubectl rollout undo deploy/web` },
    { id: "taints", d: "workloads", title: "Dedicate a node with taints and tolerations", difficulty: "Medium",
      task: "Taint <code>node01</code> with <code>gpu=true:NoSchedule</code>. Create pod <code>trainer</code> (image <code>busybox</code>, command <code>sleep 3600</code>) that tolerates the taint and runs only on node01.",
      solution: `kubectl taint node node01 gpu=true:NoSchedule
kubectl label node node01 gpu=true

cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: trainer
spec:
  nodeSelector:
    gpu: "true"
  tolerations:
  - key: gpu
    operator: Equal
    value: "true"
    effect: NoSchedule
  containers:
  - name: trainer
    image: busybox
    command: ["sleep", "3600"]
EOF
kubectl get pod trainer -o wide` },
    { id: "netpol", d: "network", title: "Restrict traffic with a NetworkPolicy", difficulty: "Medium",
      task: "In namespace <code>shop</code>, allow ingress to pods labelled <code>app=db</code> on TCP 5432 <b>only</b> from pods labelled <code>app=api</code>.",
      solution: `cat <<EOF | kubectl apply -f -
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-allow-api
  namespace: shop
spec:
  podSelector:
    matchLabels:
      app: db
  policyTypes:
  - Ingress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          app: api
    ports:
    - protocol: TCP
      port: 5432
EOF` },
    { id: "gateway", d: "network", title: "Route traffic with Gateway API", difficulty: "Medium",
      task: "A Gateway <code>main-gw</code> already exists in namespace <code>infra</code>. Create an HTTPRoute in namespace <code>web</code> that sends <code>/app</code> on host <code>shop.example.com</code> to Service <code>web-svc</code> on port 80.",
      solution: `cat <<EOF | kubectl apply -f -
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: web-route
  namespace: web
spec:
  parentRefs:
  - name: main-gw
    namespace: infra
  hostnames:
  - shop.example.com
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /app
    backendRefs:
    - name: web-svc
      port: 80
EOF
# The Gateway's listener must allow routes from namespace web (allowedRoutes).` },
    { id: "pvc", d: "storage", title: "Mount a PersistentVolumeClaim", difficulty: "Easy",
      task: "Create a 1Gi PVC <code>data</code> using StorageClass <code>standard</code>, and pod <code>writer</code> (image <code>busybox</code>) that mounts it at <code>/data</code>.",
      solution: `cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data
spec:
  storageClassName: standard
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: writer
spec:
  containers:
  - name: writer
    image: busybox
    command: ["sh", "-c", "date > /data/out; sleep 3600"]
    volumeMounts:
    - name: data
      mountPath: /data
  volumes:
  - name: data
    persistentVolumeClaim:
      claimName: data
EOF
kubectl get pvc data` },
    { id: "node-notready", d: "trouble", title: "Fix a NotReady worker node", difficulty: "Medium",
      task: "<code>node01</code> reports <code>NotReady</code>. Find the cause and fix it.",
      solution: `kubectl describe node node01 | grep -A8 Conditions
ssh node01
systemctl status kubelet          # inactive? failed?
journalctl -u kubelet -n 50 --no-pager

# Common fixes:
systemctl enable --now kubelet    # kubelet stopped
systemctl restart containerd      # runtime down
vi /var/lib/kubelet/config.yaml   # bad config, e.g. wrong CA path
systemctl daemon-reload && systemctl restart kubelet
exit
kubectl get nodes -w` },
    { id: "apiserver-broken", d: "trouble", title: "Repair a broken kube-apiserver", difficulty: "Hard",
      task: "Someone edited the kube-apiserver manifest and kubectl no longer works. Restore the API server.",
      solution: `# kubectl is unavailable, so use the container runtime
crictl ps -a | grep apiserver
crictl logs <container-id> 2>&1 | tail -20
ls /var/log/pods/ | grep apiserver
cat /var/log/pods/kube-system_kube-apiserver-*/kube-apiserver/*.log | tail

# If no container appears at all, the YAML may not parse:
journalctl -u kubelet | grep -i apiserver | tail

vi /etc/kubernetes/manifests/kube-apiserver.yaml   # fix the flag or path typo
# The kubelet picks up the change automatically; wait about 30-60s
watch crictl ps` },
    { id: "crashloop", d: "trouble", title: "Debug a CrashLoopBackOff pod", difficulty: "Easy",
      task: "Pod <code>api</code> in namespace <code>prod</code> is in CrashLoopBackOff. Find out why and save the error line to <code>/opt/api-error.txt</code>.",
      solution: `kubectl -n prod describe pod api | grep -A5 "Last State"
kubectl -n prod logs api --previous
kubectl -n prod logs api --previous | grep -i error > /opt/api-error.txt
# Fix the cause (wrong command, missing ConfigMap or Secret, failing probe),
# then edit the owning Deployment:
kubectl -n prod get pod api -o jsonpath='{.metadata.ownerReferences[0].name}'` }
  ],

  cheatsheet: [
    { group: "Speed setup", items: [
      { t: "Alias and completion", c: "alias k=kubectl\nsource <(kubectl completion bash)\ncomplete -o default -F __start_kubectl k" },
      { t: "Dry-run YAML shortcut", c: "export do=\"--dry-run=client -o yaml\"\nk run nginx --image=nginx $do > pod.yaml" },
      { t: "Switch context (do this for every task)", c: "kubectl config use-context <ctx>\nkubectl config current-context" },
      { t: "Set the default namespace", c: "kubectl config set-context --current --namespace=dev" },
      { t: "Look up field docs", c: "kubectl explain pod.spec.containers.resources --recursive" }
    ]},
    { group: "Workloads", items: [
      { t: "Run a pod", c: "kubectl run web --image=nginx --port=80 --labels=app=web" },
      { t: "Create a deployment", c: "kubectl create deploy web --image=nginx --replicas=3" },
      { t: "Scale", c: "kubectl scale deploy web --replicas=5" },
      { t: "Update the image", c: "kubectl set image deploy/web nginx=nginx:1.27" },
      { t: "Rollout status, history and undo", c: "kubectl rollout status deploy/web\nkubectl rollout history deploy/web\nkubectl rollout undo deploy/web" },
      { t: "Set resources", c: "kubectl set resources deploy web --requests=cpu=100m,memory=128Mi --limits=memory=256Mi" },
      { t: "Autoscale", c: "kubectl autoscale deploy web --min=2 --max=10 --cpu-percent=70" },
      { t: "Create a Job or CronJob", c: "kubectl create job once --image=busybox -- echo hi\nkubectl create cronjob tick --image=busybox --schedule='*/5 * * * *' -- date" },
      { t: "Create a ConfigMap or Secret", c: "kubectl create cm cfg --from-literal=K=V --from-file=app.conf\nkubectl create secret generic db --from-literal=password=s3cr3t" }
    ]},
    { group: "Scheduling and nodes", items: [
      { t: "Taint and untaint", c: "kubectl taint node node01 key=val:NoSchedule\nkubectl taint node node01 key=val:NoSchedule-" },
      { t: "Label a node", c: "kubectl label node node01 disk=ssd" },
      { t: "Cordon, drain, uncordon", c: "kubectl cordon node01\nkubectl drain node01 --ignore-daemonsets --delete-emptydir-data\nkubectl uncordon node01" },
      { t: "Static pod path", c: "grep staticPodPath /var/lib/kubelet/config.yaml   # /etc/kubernetes/manifests" }
    ]},
    { group: "Networking", items: [
      { t: "Expose a deployment", c: "kubectl expose deploy web --port=80 --target-port=8080 --type=ClusterIP" },
      { t: "Check endpoints", c: "kubectl get endpoints web\nkubectl get endpointslices -l kubernetes.io/service-name=web" },
      { t: "Temporary debug pod", c: "kubectl run tmp --rm -it --image=busybox:1.36 --restart=Never -- sh" },
      { t: "Create an ingress", c: "kubectl create ingress web --class=nginx --rule=\"shop.example.com/app*=web:80\"" },
      { t: "Check the CoreDNS config", c: "kubectl -n kube-system get cm coredns -o yaml" }
    ]},
    { group: "Cluster admin", items: [
      { t: "Join command for workers", c: "kubeadm token create --print-join-command" },
      { t: "Upgrade plan", c: "kubeadm upgrade plan" },
      { t: "Certificate expiry", c: "kubeadm certs check-expiration" },
      { t: "etcd snapshot", c: "ETCDCTL_API=3 etcdctl snapshot save /opt/snap.db --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key" },
      { t: "etcd snapshot status", c: "etcdutl snapshot status /opt/snap.db -w table" },
      { t: "RBAC roles", c: "kubectl create role r --verb=get,list --resource=pods -n dev\nkubectl create rolebinding rb --role=r --user=jane -n dev\nkubectl auth can-i list pods --as=jane -n dev" },
      { t: "Helm basics", c: "helm repo add NAME URL && helm repo update\nhelm install REL CHART -n NS --create-namespace --set k=v\nhelm upgrade REL CHART --reuse-values\nhelm rollback REL 1\nhelm uninstall REL -n NS" },
      { t: "Kustomize", c: "kubectl kustomize ./overlay\nkubectl apply -k ./overlay" }
    ]},
    { group: "Troubleshooting", items: [
      { t: "Events in time order", c: "kubectl get events -A --sort-by=.metadata.creationTimestamp" },
      { t: "Logs, including the previous container", c: "kubectl logs pod -c ctr --previous --tail=50" },
      { t: "Resource usage", c: "kubectl top nodes\nkubectl top pods -A --sort-by=cpu" },
      { t: "kubelet service", c: "systemctl status kubelet\njournalctl -u kubelet -n 50 --no-pager" },
      { t: "Containers without kubectl", c: "crictl ps -a\ncrictl logs <id>\ncrictl pods" },
      { t: "Component health", c: "kubectl get pods -n kube-system\nkubectl get --raw='/readyz?verbose'" },
      { t: "JSONPath output", c: "kubectl get nodes -o jsonpath='{.items[*].status.addresses[?(@.type==\"InternalIP\")].address}'" },
      { t: "Custom columns", c: "kubectl get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName" }
    ]}
  ],

  tips: [
    "Switch to the context each task gives you before you start it. Working in the wrong cluster is the most common way to lose points.",
    "Use generators (<code>kubectl create ... --dry-run=client -o yaml</code>) instead of writing YAML from scratch.",
    "Troubleshooting is 30% of the exam. Practise without kubectl too, using crictl, journalctl and static pod manifests.",
    "Flag hard tasks and come back to them later. Many tasks are worth few points and are quick.",
    "Use kubernetes.io/docs as your reference, and know where the etcd, kubeadm upgrade and NetworkPolicy pages are.",
    "Check your work with <code>kubectl get</code>, <code>describe</code> or <code>auth can-i</code> before you move on."
  ]
};
