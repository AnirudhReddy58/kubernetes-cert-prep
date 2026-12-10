/* CKA practical exam task bank.
   Each task: d = domain, pts = relative weight, env = "any" (any cluster) or "node"
   (needs a kubeadm cluster with root on the control plane and ssh to node01),
   setup = bash that creates the starting state, checks = [description, bash test],
   solution = a model answer. */
(function () {
  const R = String.raw;
  window.EXAM_TASKS = window.EXAM_TASKS || {};
  window.EXAM_TASKS.cka = [
    /* ---------------- Cluster Architecture, Installation & Configuration ---------------- */
    {
      id: "cka-etcd-backup", d: "arch", pts: 7, env: "node", title: "Back up etcd",
      task: `<p>Take a snapshot of the cluster's etcd database and save it to <code>/opt/course/etcd-snapshot.db</code>.</p>
<p>etcd is reachable at <code>https://127.0.0.1:2379</code>. Use the certificates in <code>/etc/kubernetes/pki/etcd/</code>: CA <code>ca.crt</code>, client cert <code>server.crt</code> and key <code>server.key</code>.</p>
<p>Then write the snapshot's revision and total key count, as reported by a snapshot status command in table format, to <code>/opt/course/etcd-snapshot-status.txt</code>.</p>`,
      setup: R`mkdir -p /opt/course; rm -f /opt/course/etcd-snapshot.db /opt/course/etcd-snapshot-status.txt`,
      checks: [
        ["Snapshot file /opt/course/etcd-snapshot.db exists and is not empty", R`[ -s /opt/course/etcd-snapshot.db ]`],
        ["Status file has the snapshot status table", R`grep -qiE "revision|total" /opt/course/etcd-snapshot-status.txt`]
      ],
      solution: R`ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /opt/course/etcd-snapshot.db

# etcdutl is the current tool for offline snapshot inspection (etcdctl snapshot status also works, with a warning)
etcdutl snapshot status /opt/course/etcd-snapshot.db -w table > /opt/course/etcd-snapshot-status.txt
cat /opt/course/etcd-snapshot-status.txt`
    },
    {
      id: "cka-kubeadm-upgrade", d: "arch", pts: 8, env: "node", title: "Upgrade the control plane with kubeadm",
      task: `<p>The control plane node runs an older Kubernetes version than the one available in the configured package repository.</p>
<p>Upgrade <b>only the control plane node</b> (kubeadm, the control plane components, kubelet and kubectl) to the newest <b>patch</b> or next <b>minor</b> version that <code>kubeadm upgrade plan</code> offers. Drain the node before upgrading kubelet and make it schedulable again afterwards. Do not upgrade the worker nodes.</p>`,
      checks: [
        ["Control plane kubelet version matches the API server version", R`cp=$(kubectl get nodes -l node-role.kubernetes.io/control-plane -o jsonpath='{.items[0].status.nodeInfo.kubeletVersion}'); sv=$(kubectl get --raw /version | grep gitVersion | cut -d'"' -f4); [ -n "$cp" ] && [ "$cp" = "$sv" ]`],
        ["Control plane node is Ready", R`kubectl get nodes -l node-role.kubernetes.io/control-plane --no-headers | grep -qw Ready`],
        ["Control plane node is schedulable again (uncordoned)", R`[ -z "$(kubectl get nodes -l node-role.kubernetes.io/control-plane -o jsonpath='{.items[0].spec.unschedulable}')" ]`]
      ],
      solution: R`# On the control plane node (Debian/Ubuntu). Pick the version kubeadm upgrade plan shows.
apt-get update
apt-cache madison kubeadm            # list available versions
apt-mark unhold kubeadm && apt-get install -y kubeadm='1.34.2-1.1' && apt-mark hold kubeadm
kubeadm upgrade plan
kubeadm upgrade apply v1.34.2

kubectl drain controlplane --ignore-daemonsets
apt-mark unhold kubelet kubectl && apt-get install -y kubelet='1.34.2-1.1' kubectl='1.34.2-1.1' && apt-mark hold kubelet kubectl
systemctl daemon-reload && systemctl restart kubelet
kubectl uncordon controlplane
kubectl get nodes`
    },
    {
      id: "cka-rbac-sa", d: "arch", pts: 6, env: "any", title: "RBAC for a deployment pipeline",
      task: `<p>In namespace <code>cicd</code>:</p>
<ol><li>Create a ServiceAccount <code>deploy-bot</code>.</li>
<li>Create a ClusterRole <code>deployment-manager</code> that allows only <code>create</code>, <code>get</code>, <code>list</code>, <code>update</code> and <code>delete</code> on <code>deployments</code>, <code>statefulsets</code> and <code>daemonsets</code>.</li>
<li>Bind the ClusterRole to the ServiceAccount so that it applies <b>only in namespace <code>cicd</code></b>.</li></ol>`,
      setup: R`ns cicd`,
      ns: ["cicd"],
      cleanup: R`kubectl delete clusterrole deployment-manager --ignore-not-found`,
      checks: [
        ["deploy-bot can create deployments in cicd", R`[ "$(kubectl auth can-i create deployments -n cicd --as=system:serviceaccount:cicd:deploy-bot)" = yes ]`],
        ["deploy-bot can delete daemonsets in cicd", R`[ "$(kubectl auth can-i delete daemonsets.apps -n cicd --as=system:serviceaccount:cicd:deploy-bot)" = yes ]`],
        ["Access is limited to cicd: can update statefulsets in cicd, cannot create deployments in default", R`[ "$(kubectl auth can-i update statefulsets.apps -n cicd --as=system:serviceaccount:cicd:deploy-bot)" = yes ] && [ "$(kubectl auth can-i create deployments -n default --as=system:serviceaccount:cicd:deploy-bot)" = no ]`],
        ["No extra permissions: can list deployments, cannot read secrets or patch", R`a=system:serviceaccount:cicd:deploy-bot; [ "$(kubectl auth can-i list deployments.apps -n cicd --as=$a)" = yes ] && [ "$(kubectl auth can-i get secrets -n cicd --as=$a)" = no ] && [ "$(kubectl auth can-i patch deployments.apps -n cicd --as=$a)" = no ]`]
      ],
      solution: R`kubectl -n cicd create serviceaccount deploy-bot
kubectl create clusterrole deployment-manager \
  --verb=create,get,list,update,delete \
  --resource=deployments,statefulsets,daemonsets
# A RoleBinding (not a ClusterRoleBinding) limits the ClusterRole to one namespace
kubectl -n cicd create rolebinding deploy-bot-binding \
  --clusterrole=deployment-manager --serviceaccount=cicd:deploy-bot
kubectl auth can-i create deployments -n cicd --as=system:serviceaccount:cicd:deploy-bot`
    },
    {
      id: "cka-csr-user", d: "arch", pts: 7, env: "any", title: "Give a new user access with a certificate",
      task: `<p>A private key for user <code>jane</code> is in <code>/opt/course/jane.key</code>.</p>
<ol><li>Create a CertificateSigningRequest named <code>jane</code> for user <code>jane</code> (CN <code>jane</code>) with signer <code>kubernetes.io/kube-apiserver-client</code> and expiry of 1 day, and approve it.</li>
<li>Save the issued certificate to <code>/opt/course/jane.crt</code>.</li>
<li>Create a Role <code>pod-reader</code> in namespace <code>dev</code> that can <code>get</code>, <code>list</code> and <code>watch</code> pods, and bind it to user <code>jane</code> with RoleBinding <code>jane-pod-reader</code>.</li></ol>`,
      setup: R`ns dev; mkdir -p /opt/course; [ -f /opt/course/jane.key ] || openssl genrsa -out /opt/course/jane.key 2048 2>/dev/null; kubectl delete csr jane --ignore-not-found >/dev/null`,
      ns: ["dev"],
      cleanup: R`kubectl delete csr jane --ignore-not-found`,
      checks: [
        ["CSR jane is approved", R`kubectl get csr jane -o jsonpath='{.status.conditions[*].type}' | grep -q Approved`],
        ["/opt/course/jane.crt is a certificate for CN jane", R`openssl x509 -in /opt/course/jane.crt -noout -subject | grep -q "CN *= *jane"`],
        ["jane can list and watch pods in dev, but not delete them", R`[ "$(kubectl auth can-i list pods -n dev --as=jane)" = yes ] && [ "$(kubectl auth can-i watch pods -n dev --as=jane)" = yes ] && [ "$(kubectl auth can-i delete pods -n dev --as=jane)" = no ]`]
      ],
      solution: R`openssl req -new -key /opt/course/jane.key -subj "/CN=jane" -out /opt/course/jane.csr
cat <<EOF | kubectl apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
  name: jane
spec:
  request: $(base64 -w0 < /opt/course/jane.csr)
  signerName: kubernetes.io/kube-apiserver-client
  expirationSeconds: 86400
  usages: ["client auth"]
EOF
kubectl certificate approve jane
kubectl get csr jane -o jsonpath='{.status.certificate}' | base64 -d > /opt/course/jane.crt

kubectl -n dev create role pod-reader --verb=get,list,watch --resource=pods
kubectl -n dev create rolebinding jane-pod-reader --role=pod-reader --user=jane`
    },
    {
      id: "cka-helm-argocd", d: "arch", pts: 6, env: "any", title: "Install a Helm chart without its CRDs",
      task: `<p>Argo CD's CRDs are already managed separately, so the chart must not install them.</p>
<ol><li>Add the Helm repository <code>argo</code> at <code>https://argoproj.github.io/argo-helm</code>.</li>
<li>Generate the manifests for chart <code>argo/argo-cd</code>, release name <code>argocd</code>, namespace <code>argocd</code>, with CRD installation disabled (<code>crds.install=false</code>), and save them to <code>/opt/course/argo-helm.yaml</code>.</li>
<li>Install the chart with the same settings as release <code>argocd</code> in namespace <code>argocd</code>.</li></ol>
<p class="muted small">Needs helm and internet access on the machine you practise on.</p>`,
      setup: R`ns argocd; mkdir -p /opt/course; rm -f /opt/course/argo-helm.yaml`,
      ns: ["argocd"],
      checks: [
        ["/opt/course/argo-helm.yaml has the rendered manifests", R`grep -q "kind: Deployment" /opt/course/argo-helm.yaml`],
        ["The rendered manifests contain no CRDs", R`[ -s /opt/course/argo-helm.yaml ] && ! grep -q "kind: CustomResourceDefinition" /opt/course/argo-helm.yaml`],
        ["Helm release argocd is deployed in argocd", R`helm status argocd -n argocd 2>/dev/null | grep -q "STATUS: deployed"`]
      ],
      solution: R`helm repo add argo https://argoproj.github.io/argo-helm
helm repo update
helm template argocd argo/argo-cd -n argocd --set crds.install=false > /opt/course/argo-helm.yaml
helm install argocd argo/argo-cd -n argocd --set crds.install=false
helm list -n argocd`
    },
    {
      id: "cka-kustomize", d: "arch", pts: 5, env: "any", title: "Deploy with a Kustomize overlay",
      task: `<p>A Kustomize base is in <code>/opt/course/kustomize/base</code>.</p>
<p>Create an overlay in <code>/opt/course/kustomize/prod</code> that uses the base and sets: namespace <code>prod</code>, name prefix <code>prod-</code>, 3 replicas for Deployment <code>web</code>, and the common label <code>env: prod</code>. Apply the overlay to the cluster.</p>`,
      setup: R`ns prod; mkdir -p /opt/course/kustomize/base; rm -rf /opt/course/kustomize/prod
cat > /opt/course/kustomize/base/deployment.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels: {app: web}
  template:
    metadata:
      labels: {app: web}
    spec:
      containers:
      - name: nginx
        image: nginx:1.27-alpine
EOF
cat > /opt/course/kustomize/base/kustomization.yaml <<'EOF'
resources:
- deployment.yaml
EOF`,
      ns: ["prod"],
      checks: [
        ["/opt/course/kustomize/prod/kustomization.yaml exists", R`[ -f /opt/course/kustomize/prod/kustomization.yaml ]`],
        ["Deployment prod-web exists in prod with 3 replicas", R`[ "$(kubectl -n prod get deploy prod-web -o jsonpath='{.spec.replicas}')" = 3 ]`],
        ["prod-web carries label env=prod", R`[ "$(kubectl -n prod get deploy prod-web -o jsonpath='{.metadata.labels.env}')" = prod ]`]
      ],
      solution: R`mkdir -p /opt/course/kustomize/prod
cat > /opt/course/kustomize/prod/kustomization.yaml <<'EOF'
resources:
- ../base
namespace: prod
namePrefix: prod-
labels:
- pairs:
    env: prod
  includeSelectors: false
  includeTemplates: true
replicas:
- name: web
  count: 3
EOF
kubectl kustomize /opt/course/kustomize/prod     # preview
kubectl apply -k /opt/course/kustomize/prod`
    },
    {
      id: "cka-crd", d: "arch", pts: 5, env: "any", title: "Work with a CustomResourceDefinition",
      task: `<p>An operator added a CRD to the cluster.</p>
<ol><li>Write the names of all CRDs in the API group <code>data.example.com</code> to <code>/opt/course/crds.txt</code>, one per line.</li>
<li>Using <code>kubectl explain</code>, find the field that sets the backup schedule, then create a <code>Backup</code> named <code>nightly</code> in namespace <code>ops</code> that runs at <code>0 2 * * *</code> and keeps <code>7</code> copies.</li></ol>`,
      setup: R`ns ops; mkdir -p /opt/course; rm -f /opt/course/crds.txt
cat <<'EOF' | kubectl apply -f -
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: backups.data.example.com
spec:
  group: data.example.com
  scope: Namespaced
  names: {plural: backups, singular: backup, kind: Backup}
  versions:
  - name: v1
    served: true
    storage: true
    schema:
      openAPIV3Schema:
        type: object
        properties:
          spec:
            type: object
            properties:
              cronSchedule: {type: string, description: "When to run the backup, in cron format"}
              retain: {type: integer, description: "How many backups to keep"}
EOF`,
      ns: ["ops"],
      cleanup: R`kubectl delete crd backups.data.example.com --ignore-not-found`,
      checks: [
        ["/opt/course/crds.txt lists backups.data.example.com", R`grep -q "^backups.data.example.com" /opt/course/crds.txt`],
        ["Backup nightly has cronSchedule 0 2 * * *", R`[ "$(kubectl -n ops get backup nightly -o jsonpath='{.spec.cronSchedule}')" = "0 2 * * *" ]`],
        ["Backup nightly retains 7 copies", R`[ "$(kubectl -n ops get backup nightly -o jsonpath='{.spec.retain}')" = 7 ]`]
      ],
      solution: R`kubectl get crd -o name | grep data.example.com | cut -d/ -f2 > /opt/course/crds.txt
kubectl explain backup.spec
cat <<'EOF' | kubectl apply -f -
apiVersion: data.example.com/v1
kind: Backup
metadata:
  name: nightly
  namespace: ops
spec:
  cronSchedule: "0 2 * * *"
  retain: 7
EOF`
    },
    {
      id: "cka-cri-sysctl", d: "arch", pts: 5, env: "node", title: "Prepare a node's kernel settings for Kubernetes",
      task: `<p>On <code>node01</code>, make these kernel settings take effect now <b>and</b> persist across reboots, in the file <code>/etc/sysctl.d/k8s.conf</code>:</p>
<ul><li><code>net.ipv4.ip_forward = 1</code></li><li><code>net.bridge.bridge-nf-call-iptables = 1</code></li><li><code>net.bridge.bridge-nf-call-ip6tables = 1</code></li></ul>
<p>The <code>br_netfilter</code> module must also be loaded at boot (<code>/etc/modules-load.d/k8s.conf</code>).</p>`,
      checks: [
        ["/etc/sysctl.d/k8s.conf on node01 sets ip_forward", R`ssh node01 grep -qE "^net.ipv4.ip_forward *= *1" /etc/sysctl.d/k8s.conf`],
        ["bridge-nf-call-iptables is 1 now on node01", R`[ "$(ssh node01 sysctl -n net.bridge.bridge-nf-call-iptables)" = 1 ]`],
        ["br_netfilter loads at boot on node01", R`ssh node01 grep -q br_netfilter /etc/modules-load.d/k8s.conf`]
      ],
      solution: R`ssh node01
cat <<EOF > /etc/modules-load.d/k8s.conf
br_netfilter
EOF
modprobe br_netfilter
cat <<EOF > /etc/sysctl.d/k8s.conf
net.ipv4.ip_forward = 1
net.bridge.bridge-nf-call-iptables = 1
net.bridge.bridge-nf-call-ip6tables = 1
EOF
sysctl --system
exit`
    },

    /* ---------------- Workloads & Scheduling ---------------- */
    {
      id: "cka-rollout", d: "workloads", pts: 5, env: "any", title: "Rolling update with a safe strategy",
      task: `<p>Deployment <code>api</code> in namespace <code>rollout</code> runs <code>nginx:1.25-alpine</code>.</p>
<ol><li>Change its update strategy so it never has fewer than the desired number of pods available during an update and adds at most one extra pod at a time.</li>
<li>Update the image to <code>nginx:1.27-alpine</code>.</li>
<li>Write the rollout history of the deployment to <code>/opt/course/api-history.txt</code>.</li></ol>`,
      setup: R`ns rollout; mkdir -p /opt/course; kubectl -n rollout create deployment api --image=nginx:1.25-alpine --replicas=3 --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["rollout"],
      checks: [
        ["maxUnavailable is 0", R`[ "$(kubectl -n rollout get deploy api -o jsonpath='{.spec.strategy.rollingUpdate.maxUnavailable}')" = 0 ]`],
        ["maxSurge is 1", R`[ "$(kubectl -n rollout get deploy api -o jsonpath='{.spec.strategy.rollingUpdate.maxSurge}')" = 1 ]`],
        ["Image is nginx:1.27-alpine", R`[ "$(kubectl -n rollout get deploy api -o jsonpath='{.spec.template.spec.containers[0].image}')" = nginx:1.27-alpine ]`],
        ["/opt/course/api-history.txt has the rollout history", R`grep -q REVISION /opt/course/api-history.txt`]
      ],
      solution: R`kubectl -n rollout patch deploy api -p '{"spec":{"strategy":{"type":"RollingUpdate","rollingUpdate":{"maxSurge":1,"maxUnavailable":0}}}}'
kubectl -n rollout set image deploy/api nginx=nginx:1.27-alpine
kubectl -n rollout rollout status deploy/api
kubectl -n rollout rollout history deploy/api > /opt/course/api-history.txt`
    },
    {
      id: "cka-config", d: "workloads", pts: 6, env: "any", title: "Configure a pod with a ConfigMap and a Secret",
      task: `<p>In namespace <code>config</code>:</p>
<ol><li>Create a ConfigMap <code>app-config</code> with key <code>app.properties</code> whose value is <code>mode=production</code>.</li>
<li>Create a Secret <code>db-creds</code> with <code>username=admin</code> and <code>password=S3cr3t!</code>.</li>
<li>Create a pod <code>app</code> (image <code>busybox:1.36</code>, command <code>sleep 3600</code>) that mounts <code>app-config</code> at <code>/etc/app</code> and gets environment variable <code>DB_PASSWORD</code> from the Secret's <code>password</code> key.</li></ol>`,
      setup: R`ns config`,
      ns: ["config"],
      checks: [
        ["ConfigMap app-config has app.properties", R`kubectl -n config get cm app-config -o jsonpath='{.data.app\.properties}' | grep -q "mode=production"`],
        ["Secret db-creds password is S3cr3t!", R`[ "$(kubectl -n config get secret db-creds -o jsonpath='{.data.password}' | base64 -d)" = 'S3cr3t!' ]`],
        ["Pod app mounts app-config at /etc/app", R`v=$(kubectl -n config get pod app -o jsonpath='{.spec.volumes[?(@.configMap.name=="app-config")].name}'); [ -n "$v" ] && kubectl -n config get pod app -o jsonpath="{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].mountPath}" | grep -qx /etc/app`],
        ["DB_PASSWORD comes from db-creds/password", R`[ "$(kubectl -n config get pod app -o jsonpath='{.spec.containers[0].env[?(@.name=="DB_PASSWORD")].valueFrom.secretKeyRef.name}')" = db-creds ]`]
      ],
      solution: R`kubectl -n config create configmap app-config --from-literal=app.properties=mode=production
kubectl -n config create secret generic db-creds --from-literal=username=admin --from-literal='password=S3cr3t!'
cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: app
  namespace: config
spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sleep", "3600"]
    env:
    - name: DB_PASSWORD
      valueFrom:
        secretKeyRef: {name: db-creds, key: password}
    volumeMounts:
    - name: cfg
      mountPath: /etc/app
  volumes:
  - name: cfg
    configMap: {name: app-config}
EOF`
    },
    {
      id: "cka-hpa", d: "workloads", pts: 5, env: "any", title: "Autoscale a deployment",
      task: `<p>Create a HorizontalPodAutoscaler <code>web</code> in namespace <code>scale</code> for Deployment <code>web</code>. It must keep between <b>2</b> and <b>6</b> replicas, target <b>60%</b> average CPU utilisation, and wait <b>30 seconds</b> before scaling down (scale-down stabilisation window).</p>`,
      setup: R`ns scale
cat <<'EOF' | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: {name: web, namespace: scale}
spec:
  replicas: 1
  selector: {matchLabels: {app: web}}
  template:
    metadata: {labels: {app: web}}
    spec:
      containers:
      - name: web
        image: nginx:1.27-alpine
        resources: {requests: {cpu: 50m}}
EOF`,
      ns: ["scale"],
      checks: [
        ["HPA web targets deployment web", R`[ "$(kubectl -n scale get hpa web -o jsonpath='{.spec.scaleTargetRef.name}')" = web ]`],
        ["Min 2, max 6 replicas", R`[ "$(kubectl -n scale get hpa web -o jsonpath='{.spec.minReplicas}/{.spec.maxReplicas}')" = 2/6 ]`],
        ["Targets 60% CPU", R`[ "$(kubectl -n scale get hpa web -o jsonpath='{.spec.metrics[0].resource.target.averageUtilization}')" = 60 ]`],
        ["Scale-down window is 30 seconds", R`[ "$(kubectl -n scale get hpa web -o jsonpath='{.spec.behavior.scaleDown.stabilizationWindowSeconds}')" = 30 ]`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: web
  namespace: scale
spec:
  scaleTargetRef: {apiVersion: apps/v1, kind: Deployment, name: web}
  minReplicas: 2
  maxReplicas: 6
  metrics:
  - type: Resource
    resource:
      name: cpu
      target: {type: Utilization, averageUtilization: 60}
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 30
EOF
# kubectl autoscale deploy web -n scale --min=2 --max=6 --cpu-percent=60 creates the rest, then edit in behavior`
    },
    {
      id: "cka-schedule", d: "workloads", pts: 6, env: "any", title: "Schedule a pod onto tainted GPU nodes",
      task: `<p>GPU nodes are labelled <code>accelerator=nvidia</code> and tainted <code>gpu=true:NoSchedule</code>.</p>
<p>Create a pod <code>trainer</code> in namespace <code>ml</code> (image <code>busybox:1.36</code>, command <code>sleep 3600</code>) that <b>must</b> run on a node labelled <code>accelerator=nvidia</code> (use required node affinity) and tolerates the GPU taint.</p>`,
      setup: R`ns ml`,
      ns: ["ml"],
      checks: [
        ["Required node affinity on accelerator=nvidia", R`kubectl -n ml get pod trainer -o jsonpath='{.spec.affinity.nodeAffinity.requiredDuringSchedulingIgnoredDuringExecution.nodeSelectorTerms[*].matchExpressions[*]}' | grep -q accelerator`],
        ["Tolerates gpu=true:NoSchedule", R`kubectl -n ml get pod trainer -o jsonpath='{.spec.tolerations[?(@.key=="gpu")].effect}' | grep -q NoSchedule`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: trainer
  namespace: ml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
        - matchExpressions:
          - {key: accelerator, operator: In, values: [nvidia]}
  tolerations:
  - {key: gpu, operator: Equal, value: "true", effect: NoSchedule}
  containers:
  - name: trainer
    image: busybox:1.36
    command: ["sleep", "3600"]
EOF
# To try it for real: kubectl label node node01 accelerator=nvidia; kubectl taint node node01 gpu=true:NoSchedule`
    },
    {
      id: "cka-priority", d: "workloads", pts: 5, env: "any", title: "PriorityClass for a critical workload",
      task: `<p>Create a PriorityClass <code>high-priority</code> for user workloads whose value is exactly <b>one less</b> than the highest existing user-defined PriorityClass (ignore the built-in <code>system-*</code> classes).</p>
<p>Then make Deployment <code>busybox-logger</code> in namespace <code>priority</code> use it.</p>`,
      setup: R`ns priority
kubectl create priorityclass medium --value=1000 --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl create priorityclass important --value=50000 --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n priority create deployment busybox-logger --image=busybox:1.36 --dry-run=client -o yaml -- sh -c 'while true; do date; sleep 5; done' | kubectl apply -f - >/dev/null`,
      ns: ["priority"],
      cleanup: R`kubectl delete priorityclass medium important high-priority --ignore-not-found`,
      checks: [
        ["PriorityClass high-priority has value 49999", R`[ "$(kubectl get priorityclass high-priority -o jsonpath='{.value}')" = 49999 ]`],
        ["busybox-logger uses high-priority", R`[ "$(kubectl -n priority get deploy busybox-logger -o jsonpath='{.spec.template.spec.priorityClassName}')" = high-priority ]`]
      ],
      solution: R`kubectl get priorityclass --sort-by=.value     # highest user-defined: important = 50000
kubectl create priorityclass high-priority --value=49999 --description="One below important"
kubectl -n priority patch deploy busybox-logger -p '{"spec":{"template":{"spec":{"priorityClassName":"high-priority"}}}}'`
    },
    {
      id: "cka-sidecar", d: "workloads", pts: 6, env: "any", title: "Add a log sidecar to a deployment",
      task: `<p>Deployment <code>synergy</code> in namespace <code>logs</code> writes its log to <code>/var/log/synergy.log</code>, which nobody can see with <code>kubectl logs</code>.</p>
<p>Add a <b>native sidecar</b> container named <code>log-shipper</code> (image <code>busybox:1.36</code>, command <code>sh -c 'tail -n+1 -F /var/log/synergy.log'</code>). Share the log directory between both containers with an <code>emptyDir</code> volume named <code>logs</code> mounted at <code>/var/log</code>. Keep the existing container as it is otherwise.</p>`,
      setup: R`ns logs
cat <<'EOF' | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: {name: synergy, namespace: logs}
spec:
  replicas: 1
  selector: {matchLabels: {app: synergy}}
  template:
    metadata: {labels: {app: synergy}}
    spec:
      containers:
      - name: app
        image: busybox:1.36
        command: ["sh", "-c", "mkdir -p /var/log; while true; do echo \"$(date) synergy ok\" >> /var/log/synergy.log; sleep 5; done"]
EOF`,
      ns: ["logs"],
      checks: [
        ["log-shipper is an init container with restartPolicy Always", R`[ "$(kubectl -n logs get deploy synergy -o jsonpath='{.spec.template.spec.initContainers[?(@.name=="log-shipper")].restartPolicy}')" = Always ]`],
        ["emptyDir volume logs exists", R`kubectl -n logs get deploy synergy -o jsonpath='{.spec.template.spec.volumes[?(@.name=="logs")]}' | grep -q emptyDir`],
        ["app container mounts logs at /var/log", R`[ "$(kubectl -n logs get deploy synergy -o jsonpath='{.spec.template.spec.containers[?(@.name=="app")].volumeMounts[?(@.name=="logs")].mountPath}')" = /var/log ]`],
        ["log-shipper mounts logs at /var/log", R`[ "$(kubectl -n logs get deploy synergy -o jsonpath='{.spec.template.spec.initContainers[?(@.name=="log-shipper")].volumeMounts[?(@.name=="logs")].mountPath}')" = /var/log ]`]
      ],
      solution: R`kubectl -n logs edit deploy synergy
# under spec.template.spec add:
      initContainers:
      - name: log-shipper
        image: busybox:1.36
        restartPolicy: Always          # makes it a native sidecar
        command: ["sh", "-c", "tail -n+1 -F /var/log/synergy.log"]
        volumeMounts:
        - {name: logs, mountPath: /var/log}
      volumes:
      - name: logs
        emptyDir: {}
# and in the app container:
        volumeMounts:
        - {name: logs, mountPath: /var/log}

kubectl -n logs logs deploy/synergy -c log-shipper`
    },

    /* ---------------- Services & Networking ---------------- */
    {
      id: "cka-nodeport", d: "network", pts: 4, env: "any", title: "Expose a deployment on a NodePort",
      task: `<p>Deployment <code>front</code> in namespace <code>web</code> serves HTTP on container port <code>8080</code>.</p>
<p>First add a named container port <code>http</code> (8080/TCP) to the deployment. Then create a Service <code>front-svc</code> of type <code>NodePort</code> that exposes port <code>80</code>, targets the named port <code>http</code>, and uses node port <code>30080</code>.</p>`,
      setup: R`ns web; kubectl -n web create deployment front --image=registry.k8s.io/e2e-test-images/agnhost:2.53 --replicas=2 --dry-run=client -o yaml -- /agnhost netexec --http-port=8080 | kubectl apply -f - >/dev/null`,
      ns: ["web"],
      checks: [
        ["Container port http 8080 is declared", R`[ "$(kubectl -n web get deploy front -o jsonpath='{.spec.template.spec.containers[0].ports[?(@.name=="http")].containerPort}')" = 8080 ]`],
        ["front-svc is a NodePort on 30080", R`[ "$(kubectl -n web get svc front-svc -o jsonpath='{.spec.type}/{.spec.ports[0].nodePort}')" = NodePort/30080 ]`],
        ["front-svc port 80 targets http", R`[ "$(kubectl -n web get svc front-svc -o jsonpath='{.spec.ports[0].port}/{.spec.ports[0].targetPort}')" = 80/http ]`],
        ["front-svc selects the front pods", R`[ "$(kubectl -n web get svc front-svc -o jsonpath='{.spec.selector.app}')" = front ]`]
      ],
      solution: R`kubectl -n web patch deploy front --type=json -p '[{"op":"add","path":"/spec/template/spec/containers/0/ports","value":[{"name":"http","containerPort":8080,"protocol":"TCP"}]}]'
cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Service
metadata: {name: front-svc, namespace: web}
spec:
  type: NodePort
  selector: {app: front}
  ports:
  - {port: 80, targetPort: http, nodePort: 30080}
EOF
curl -s http://<node-ip>:30080/hostname`
    },
    {
      id: "cka-netpol", d: "network", pts: 6, env: "any", title: "Restrict traffic to a backend",
      task: `<p>In namespace <code>backend</code>, create a NetworkPolicy <code>api-allow</code> for pods labelled <code>app=api</code> that allows ingress <b>only</b> on TCP port <code>8080</code> and <b>only</b> from pods labelled <code>role=frontend</code> in namespaces labelled <code>tier=frontend</code>. All other ingress to those pods must be denied. Don't restrict egress.</p>`,
      setup: R`ns backend; ns frontend; kubectl label ns frontend tier=frontend --overwrite >/dev/null`,
      ns: ["backend", "frontend"],
      checks: [
        ["Policy selects app=api", R`[ "$(kubectl -n backend get netpol api-allow -o jsonpath='{.spec.podSelector.matchLabels.app}')" = api ]`],
        ["Only Ingress policy type", R`[ "$(kubectl -n backend get netpol api-allow -o jsonpath='{.spec.policyTypes}')" = '["Ingress"]' ]`],
        ["One peer with BOTH namespaceSelector tier=frontend and podSelector role=frontend", R`[ "$(kubectl -n backend get netpol api-allow -o jsonpath='{.spec.ingress[0].from[0].namespaceSelector.matchLabels.tier}/{.spec.ingress[0].from[0].podSelector.matchLabels.role}')" = frontend/frontend ]`],
        ["Port 8080/TCP only", R`[ "$(kubectl -n backend get netpol api-allow -o jsonpath='{.spec.ingress[0].ports[0].port}')" = 8080 ]`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: api-allow, namespace: backend}
spec:
  podSelector: {matchLabels: {app: api}}
  policyTypes: [Ingress]
  ingress:
  - from:
    - namespaceSelector: {matchLabels: {tier: frontend}}   # same list item = AND
      podSelector: {matchLabels: {role: frontend}}
    ports:
    - {protocol: TCP, port: 8080}
EOF`
    },
    {
      id: "cka-netpol-choose", d: "network", pts: 5, env: "any", title: "Pick the least permissive NetworkPolicy",
      task: `<p>Pods labelled <code>app=frontend</code> in namespace <code>shop</code> must be able to reach pods labelled <code>app=backend</code> in namespace <code>shop-api</code> on port <code>80</code>. A default deny policy is already in place in <code>shop-api</code>; don't change or delete it.</p>
<p>Three candidate policies are in <code>/opt/course/netpol/</code>. Apply the <b>one</b> that allows this traffic and is the <b>least permissive</b>.</p>`,
      setup: R`ns shop; ns shop-api; mkdir -p /opt/course/netpol
kubectl -n shop-api apply -f - >/dev/null <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: default-deny}
spec: {podSelector: {}, policyTypes: [Ingress]}
EOF
cat > /opt/course/netpol/policy-a.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: policy-a, namespace: shop-api}
spec:
  podSelector: {matchLabels: {app: backend}}
  policyTypes: [Ingress]
  ingress:
  - from:
    - namespaceSelector: {}
EOF
cat > /opt/course/netpol/policy-b.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: policy-b, namespace: shop-api}
spec:
  podSelector: {matchLabels: {app: backend}}
  policyTypes: [Ingress]
  ingress:
  - from:
    - namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: shop}}
      podSelector: {matchLabels: {app: frontend}}
    ports:
    - {protocol: TCP, port: 80}
EOF
cat > /opt/course/netpol/policy-c.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: policy-c, namespace: shop-api}
spec:
  podSelector: {matchLabels: {app: backend}}
  policyTypes: [Ingress]
  ingress:
  - from:
    - namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: shop}}
    - podSelector: {matchLabels: {app: frontend}}
    ports:
    - {protocol: TCP, port: 80}
EOF`,
      ns: ["shop", "shop-api"],
      checks: [
        ["policy-b is applied and default-deny is still there", R`kubectl -n shop-api get netpol policy-b >/dev/null && kubectl -n shop-api get netpol default-deny >/dev/null`],
        ["policy-b is the only candidate applied", R`kubectl -n shop-api get netpol policy-b >/dev/null && ! kubectl -n shop-api get netpol policy-a >/dev/null 2>&1 && ! kubectl -n shop-api get netpol policy-c >/dev/null 2>&1`]
      ],
      solution: R`# a: allows every namespace, every port   -> too open
# c: two separate peers = OR: anything in shop, OR frontend pods in shop-api -> too open
# b: frontend pods AND namespace shop, port 80 only -> least permissive
kubectl apply -f /opt/course/netpol/policy-b.yaml`
    },
    {
      id: "cka-ingress", d: "network", pts: 5, env: "any", title: "Route HTTP traffic with an Ingress",
      task: `<p>In namespace <code>store</code>, create an Ingress <code>store</code> with ingress class <code>nginx</code> for host <code>store.example.com</code>:</p>
<ul><li>path <code>/api</code> (Prefix) to Service <code>api</code> port <code>8080</code></li><li>path <code>/</code> (Prefix) to Service <code>web</code> port <code>80</code></li></ul>`,
      setup: R`ns store; kubectl -n store create service clusterip api --tcp=8080:8080 --dry-run=client -o yaml | kubectl apply -f - >/dev/null; kubectl -n store create service clusterip web --tcp=80:80 --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["store"],
      checks: [
        ["Ingress class nginx and host store.example.com", R`[ "$(kubectl -n store get ing store -o jsonpath='{.spec.ingressClassName}/{.spec.rules[0].host}')" = nginx/store.example.com ]`],
        ["/api routes to api:8080", R`[ "$(kubectl -n store get ing store -o jsonpath='{.spec.rules[0].http.paths[?(@.path=="/api")].backend.service.name}:{.spec.rules[0].http.paths[?(@.path=="/api")].backend.service.port.number}')" = api:8080 ]`],
        ["/ routes to web:80", R`[ "$(kubectl -n store get ing store -o jsonpath='{.spec.rules[0].http.paths[?(@.path=="/")].backend.service.name}:{.spec.rules[0].http.paths[?(@.path=="/")].backend.service.port.number}')" = web:80 ]`]
      ],
      solution: R`kubectl -n store create ingress store --class=nginx \
  --rule="store.example.com/api*=api:8080" \
  --rule="store.example.com/*=web:80"
kubectl -n store get ing store -o yaml`
    },
    {
      id: "cka-gateway", d: "network", pts: 7, env: "any", title: "Migrate an Ingress to the Gateway API",
      task: `<p>The Gateway API CRDs are installed and a GatewayClass <code>nginx</code> exists. Ingress <code>legacy</code> in namespace <code>gw</code> exposes <code>web.example.com</code> over HTTPS using Secret <code>web-tls</code>.</p>
<ol><li>Create a Gateway <code>web-gateway</code> in <code>gw</code> (class <code>nginx</code>) with an HTTPS listener on port <code>443</code> for hostname <code>web.example.com</code> that terminates TLS with Secret <code>web-tls</code>.</li>
<li>Create an HTTPRoute <code>web-route</code> attached to it that sends <code>/</code> to Service <code>web</code> port <code>80</code>.</li>
<li>Delete the Ingress <code>legacy</code>.</li></ol>`,
      setup: R`kubectl get crd gateways.gateway.networking.k8s.io >/dev/null 2>&1 || kubectl apply -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.3.0/standard-install.yaml >/dev/null
ns gw
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata: {name: nginx}
spec: {controllerName: gateway.nginx.org/nginx-gateway-controller}
EOF
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=web.example.com" -keyout /tmp/web.key -out /tmp/web.crt 2>/dev/null
kubectl -n gw create secret tls web-tls --cert=/tmp/web.crt --key=/tmp/web.key --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n gw create service clusterip web --tcp=80:80 --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n gw create ingress legacy --class=nginx --rule="web.example.com/*=web:80,tls=web-tls" --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["gw"],
      cleanup: R`kubectl delete gatewayclass nginx --ignore-not-found`,
      checks: [
        ["Gateway web-gateway uses class nginx", R`[ "$(kubectl -n gw get gateway web-gateway -o jsonpath='{.spec.gatewayClassName}')" = nginx ]`],
        ["HTTPS listener on 443 for web.example.com", R`[ "$(kubectl -n gw get gateway web-gateway -o jsonpath='{.spec.listeners[0].protocol}/{.spec.listeners[0].port}/{.spec.listeners[0].hostname}')" = HTTPS/443/web.example.com ]`],
        ["Listener terminates TLS with web-tls", R`[ "$(kubectl -n gw get gateway web-gateway -o jsonpath='{.spec.listeners[0].tls.certificateRefs[0].name}')" = web-tls ]`],
        ["HTTPRoute web-route attaches to web-gateway and sends to web:80", R`[ "$(kubectl -n gw get httproute web-route -o jsonpath='{.spec.parentRefs[0].name}/{.spec.rules[0].backendRefs[0].name}:{.spec.rules[0].backendRefs[0].port}')" = web-gateway/web:80 ]`],
        ["Ingress legacy is deleted", R`! kubectl -n gw get ingress legacy >/dev/null 2>&1`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: {name: web-gateway, namespace: gw}
spec:
  gatewayClassName: nginx
  listeners:
  - name: https
    protocol: HTTPS
    port: 443
    hostname: web.example.com
    tls:
      mode: Terminate
      certificateRefs:
      - {kind: Secret, name: web-tls}
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: web-route, namespace: gw}
spec:
  parentRefs:
  - name: web-gateway
  hostnames: ["web.example.com"]
  rules:
  - matches:
    - path: {type: PathPrefix, value: /}
    backendRefs:
    - {name: web, port: 80}
EOF
kubectl -n gw delete ingress legacy`
    },
    {
      id: "cka-dns", d: "network", pts: 4, env: "any", title: "Check service DNS from inside the cluster",
      task: `<p>A Service <code>db</code> exists in namespace <code>data</code>.</p>
<p>Run a temporary pod with image <code>busybox:1.36</code> and use <code>nslookup</code> to resolve the Service's fully qualified domain name. Save the full nslookup output to <code>/opt/course/dns.txt</code>. Then write just the FQDN to <code>/opt/course/dns-name.txt</code>.</p>`,
      setup: R`ns data; mkdir -p /opt/course; kubectl -n data create service clusterip db --tcp=5432:5432 --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["data"],
      checks: [
        ["dns-name.txt has db.data.svc.cluster.local", R`grep -q "db.data.svc.cluster.local" /opt/course/dns-name.txt`],
        ["dns.txt resolves to the Service's ClusterIP", R`grep -q "$(kubectl -n data get svc db -o jsonpath='{.spec.clusterIP}')" /opt/course/dns.txt`]
      ],
      solution: R`kubectl run dnstest --rm -i --restart=Never --image=busybox:1.36 -- nslookup db.data.svc.cluster.local > /opt/course/dns.txt
cat /opt/course/dns.txt
echo db.data.svc.cluster.local > /opt/course/dns-name.txt`
    },

    /* ---------------- Storage ---------------- */
    {
      id: "cka-pv-pvc", d: "storage", pts: 6, env: "any", title: "Static PersistentVolume, claim and pod",
      task: `<ol><li>Create a PersistentVolume <code>logs-pv</code>: capacity <code>1Gi</code>, access mode <code>ReadWriteOnce</code>, <code>hostPath</code> <code>/mnt/logs</code>, reclaim policy <code>Retain</code>, storage class <code>manual</code>.</li>
<li>In namespace <code>storage</code>, create a PVC <code>logs-pvc</code> requesting <code>500Mi</code> that binds to it.</li>
<li>Create a pod <code>logger</code> (image <code>busybox:1.36</code>, command <code>sleep 3600</code>) in <code>storage</code> that mounts the claim at <code>/var/log/app</code>.</li></ol>`,
      setup: R`ns storage`,
      ns: ["storage"],
      cleanup: R`kubectl delete pv logs-pv --ignore-not-found`,
      checks: [
        ["PV logs-pv is 1Gi, RWO, Retain, class manual", R`[ "$(kubectl get pv logs-pv -o jsonpath='{.spec.capacity.storage}/{.spec.accessModes[0]}/{.spec.persistentVolumeReclaimPolicy}/{.spec.storageClassName}')" = 1Gi/ReadWriteOnce/Retain/manual ]`],
        ["PVC logs-pvc is bound to logs-pv", R`[ "$(kubectl -n storage get pvc logs-pvc -o jsonpath='{.spec.volumeName}/{.status.phase}')" = logs-pv/Bound ]`],
        ["Pod logger mounts the claim at /var/log/app", R`v=$(kubectl -n storage get pod logger -o jsonpath='{.spec.volumes[?(@.persistentVolumeClaim.claimName=="logs-pvc")].name}'); [ -n "$v" ] && kubectl -n storage get pod logger -o jsonpath="{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].mountPath}" | grep -qx /var/log/app`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: PersistentVolume
metadata: {name: logs-pv}
spec:
  capacity: {storage: 1Gi}
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: manual
  hostPath: {path: /mnt/logs}
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: logs-pvc, namespace: storage}
spec:
  storageClassName: manual
  accessModes: [ReadWriteOnce]
  resources: {requests: {storage: 500Mi}}
---
apiVersion: v1
kind: Pod
metadata: {name: logger, namespace: storage}
spec:
  containers:
  - name: logger
    image: busybox:1.36
    command: ["sleep", "3600"]
    volumeMounts:
    - {name: logs, mountPath: /var/log/app}
  volumes:
  - name: logs
    persistentVolumeClaim: {claimName: logs-pvc}
EOF`
    },
    {
      id: "cka-sc-default", d: "storage", pts: 5, env: "any", title: "Make a new default StorageClass",
      task: `<p>Create a StorageClass <code>fast-local</code> with provisioner <code>rancher.io/local-path</code>, reclaim policy <code>Delete</code>, volume binding mode <code>WaitForFirstConsumer</code> and volume expansion allowed.</p>
<p>Make it the cluster's <b>only</b> default StorageClass. Don't delete any other StorageClass.</p>`,
      cleanup: R`kubectl delete sc fast-local --ignore-not-found`,
      checks: [
        ["fast-local uses rancher.io/local-path with WaitForFirstConsumer", R`[ "$(kubectl get sc fast-local -o jsonpath='{.provisioner}/{.volumeBindingMode}')" = rancher.io/local-path/WaitForFirstConsumer ]`],
        ["Volume expansion is allowed", R`[ "$(kubectl get sc fast-local -o jsonpath='{.allowVolumeExpansion}')" = true ]`],
        ["fast-local is the only default StorageClass", R`[ "$(kubectl get sc -o jsonpath='{range .items[?(@.metadata.annotations.storageclass\.kubernetes\.io/is-default-class=="true")]}{.metadata.name} {end}')" = "fast-local " ]`]
      ],
      solution: R`kubectl get sc        # note the current default
cat <<'EOF' | kubectl apply -f -
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast-local
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: rancher.io/local-path
reclaimPolicy: Delete
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
EOF
# remove the default flag from the old default (e.g. local-path or standard)
kubectl patch sc <old-default> -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"false"}}}'`
    },
    {
      id: "cka-retained-pv", d: "storage", pts: 6, env: "any", title: "Reuse a retained volume",
      task: `<p>A MariaDB deployment in namespace <code>mariadb</code> was deleted by mistake, but its PersistentVolume <code>mariadb-pv</code> was kept (Retain).</p>
<ol><li>Create a PVC <code>mariadb</code> in namespace <code>mariadb</code> (access mode <code>ReadWriteOnce</code>, storage <code>250Mi</code>) that binds to the existing PV.</li>
<li>Edit <code>/opt/course/mariadb-deploy.yaml</code> so the deployment uses that PVC for its volume, then apply it.</li></ol>`,
      setup: R`ns mariadb; mkdir -p /opt/course
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: PersistentVolume
metadata: {name: mariadb-pv}
spec:
  capacity: {storage: 250Mi}
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: ""
  hostPath: {path: /mnt/mariadb}
EOF
cat > /opt/course/mariadb-deploy.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata: {name: mariadb, namespace: mariadb}
spec:
  replicas: 1
  selector: {matchLabels: {app: mariadb}}
  template:
    metadata: {labels: {app: mariadb}}
    spec:
      containers:
      - name: mariadb
        image: mariadb:11.4
        env:
        - {name: MARIADB_ROOT_PASSWORD, value: changeme}
        volumeMounts:
        - {name: data, mountPath: /var/lib/mysql}
      volumes:
      - name: data
        emptyDir: {}     # replace this
EOF`,
      ns: ["mariadb"],
      cleanup: R`kubectl delete pv mariadb-pv --ignore-not-found`,
      checks: [
        ["PVC mariadb is bound to mariadb-pv", R`[ "$(kubectl -n mariadb get pvc mariadb -o jsonpath='{.spec.volumeName}')" = mariadb-pv ]`],
        ["Deployment mariadb uses claim mariadb", R`[ "$(kubectl -n mariadb get deploy mariadb -o jsonpath='{.spec.template.spec.volumes[?(@.name=="data")].persistentVolumeClaim.claimName}')" = mariadb ]`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: mariadb, namespace: mariadb}
spec:
  storageClassName: ""          # match the PV (no class) so the default class isn't used
  volumeName: mariadb-pv
  accessModes: [ReadWriteOnce]
  resources: {requests: {storage: 250Mi}}
EOF
# A Released PV keeps its old claimRef. If the PVC stays Pending, clear it:
kubectl patch pv mariadb-pv --type=json -p '[{"op":"remove","path":"/spec/claimRef"}]'

# in /opt/course/mariadb-deploy.yaml:
      volumes:
      - name: data
        persistentVolumeClaim: {claimName: mariadb}
kubectl apply -f /opt/course/mariadb-deploy.yaml`
    },

    /* ---------------- Troubleshooting ---------------- */
    {
      id: "cka-fix-image", d: "trouble", pts: 4, env: "any", title: "Fix a deployment that won't start",
      task: `<p>Deployment <code>checkout</code> in namespace <code>payments</code> has no ready pods. Find out why and fix it so all replicas become ready. The intended image is <b>nginx 1.27 on Alpine</b>.</p>`,
      setup: R`ns payments; kubectl -n payments create deployment checkout --image=nginx:1.27-alpinee --replicas=2 --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["payments"],
      checks: [
        ["Image is nginx:1.27-alpine", R`[ "$(kubectl -n payments get deploy checkout -o jsonpath='{.spec.template.spec.containers[0].image}')" = nginx:1.27-alpine ]`],
        ["2/2 replicas ready", R`[ "$(kubectl -n payments get deploy checkout -o jsonpath='{.status.readyReplicas}')" = 2 ]`]
      ],
      solution: R`kubectl -n payments get pods                 # ImagePullBackOff / ErrImagePull
kubectl -n payments describe pod -l app=checkout | grep -A5 Events
kubectl -n payments set image deploy/checkout nginx=nginx:1.27-alpine
kubectl -n payments rollout status deploy/checkout`
    },
    {
      id: "cka-pending", d: "trouble", pts: 5, env: "any", title: "Fix pods stuck in Pending",
      task: `<p>Pods of Deployment <code>reporting</code> in namespace <code>finance</code> stay <code>Pending</code>. Find the cause and fix the deployment so its pods are scheduled. Each pod really needs about <code>100m</code> CPU and <code>128Mi</code> memory; set requests to exactly those values.</p>`,
      setup: R`ns finance
cat <<'EOF' | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: {name: reporting, namespace: finance}
spec:
  replicas: 2
  selector: {matchLabels: {app: reporting}}
  template:
    metadata: {labels: {app: reporting}}
    spec:
      containers:
      - name: report
        image: busybox:1.36
        command: ["sleep", "3600"]
        resources:
          requests: {cpu: "64", memory: 256Gi}
EOF`,
      ns: ["finance"],
      checks: [
        ["CPU request is 100m", R`[ "$(kubectl -n finance get deploy reporting -o jsonpath='{.spec.template.spec.containers[0].resources.requests.cpu}')" = 100m ]`],
        ["Memory request is 128Mi", R`[ "$(kubectl -n finance get deploy reporting -o jsonpath='{.spec.template.spec.containers[0].resources.requests.memory}')" = 128Mi ]`],
        ["No reporting pods are Pending", R`! kubectl -n finance get pods -l app=reporting --no-headers | grep -q Pending`]
      ],
      solution: R`kubectl -n finance describe pod -l app=reporting | grep -A3 Events    # Insufficient cpu / memory
kubectl -n finance set resources deploy reporting --requests=cpu=100m,memory=128Mi
kubectl -n finance get pods -w`
    },
    {
      id: "cka-svc-endpoints", d: "trouble", pts: 5, env: "any", title: "Fix a Service with no endpoints",
      task: `<p>Service <code>orders</code> in namespace <code>shop-orders</code> returns connection errors. The pods behind it are running. Find the problem and fix the <b>Service</b> (not the deployment) so it routes to the deployment's pods on their port <code>8080</code>.</p>`,
      setup: R`ns shop-orders
kubectl -n shop-orders create deployment orders --image=registry.k8s.io/e2e-test-images/agnhost:2.53 --replicas=2 --dry-run=client -o yaml -- /agnhost netexec --http-port=8080 | kubectl apply -f - >/dev/null
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Service
metadata: {name: orders, namespace: shop-orders}
spec:
  selector: {app: order}
  ports:
  - {port: 80, targetPort: 80}
EOF`,
      ns: ["shop-orders"],
      checks: [
        ["Service selects app=orders", R`[ "$(kubectl -n shop-orders get svc orders -o jsonpath='{.spec.selector.app}')" = orders ]`],
        ["targetPort is 8080", R`[ "$(kubectl -n shop-orders get svc orders -o jsonpath='{.spec.ports[0].targetPort}')" = 8080 ]`],
        ["Service has endpoints", R`kubectl -n shop-orders get endpointslices -l kubernetes.io/service-name=orders -o jsonpath='{.items[*].endpoints[*].addresses[*]}' | grep -q .`]
      ],
      solution: R`kubectl -n shop-orders get endpointslices -l kubernetes.io/service-name=orders    # no endpoints
kubectl -n shop-orders get pods --show-labels                                   # app=orders, port 8080
kubectl -n shop-orders patch svc orders -p '{"spec":{"selector":{"app":"orders"},"ports":[{"port":80,"targetPort":8080}]}}'
kubectl -n shop-orders get endpointslices -l kubernetes.io/service-name=orders`
    },
    {
      id: "cka-logs", d: "trouble", pts: 4, env: "any", title: "Extract errors from container logs",
      task: `<p>Pod <code>legacy-app</code> in namespace <code>monitoring</code> has two containers. Write every log line from the container <code>worker</code> that contains <code>ERROR</code> to <code>/opt/course/worker-errors.log</code>.</p>`,
      setup: R`ns monitoring; mkdir -p /opt/course
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Pod
metadata: {name: legacy-app, namespace: monitoring}
spec:
  containers:
  - name: web
    image: busybox:1.36
    command: ["sh", "-c", "while true; do echo 'INFO web ok'; echo 'ERROR web decoy'; sleep 10; done"]
  - name: worker
    image: busybox:1.36
    command: ["sh", "-c", "i=0; while true; do i=$((i+1)); echo \"INFO job $i done\"; [ $((i % 3)) -eq 0 ] && echo \"ERROR job $i failed: timeout\"; sleep 2; done"]
EOF`,
      ns: ["monitoring"],
      checks: [
        ["File has ERROR lines from worker", R`grep -q "ERROR job" /opt/course/worker-errors.log`],
        ["File has only ERROR lines, none from the web container", R`[ -s /opt/course/worker-errors.log ] && ! grep -v ERROR /opt/course/worker-errors.log | grep -q . && ! grep -q "web decoy" /opt/course/worker-errors.log`]
      ],
      solution: R`kubectl -n monitoring logs legacy-app -c worker | grep ERROR > /opt/course/worker-errors.log`
    },
    {
      id: "cka-kubelet", d: "trouble", pts: 7, env: "node", order: 1, title: "Fix a NotReady worker node",
      task: `<p>Node <code>node01</code> is <code>NotReady</code>. SSH to it, find out why, and fix it so it becomes <code>Ready</code>. Make sure the fix survives a reboot.</p>`,
      setup: R`# breaks the kubelet on node01 (needs ssh access to node01)
ssh -o StrictHostKeyChecking=no node01 'systemctl stop kubelet && systemctl disable kubelet' 2>/dev/null || echo "Couldn't reach node01: skip the NotReady node task"`,
      checks: [
        ["node01 is Ready", R`kubectl get node node01 --no-headers | grep -qw Ready`],
        ["kubelet is enabled on node01", R`[ "$(ssh node01 systemctl is-enabled kubelet)" = enabled ]`]
      ],
      solution: R`kubectl get nodes
kubectl describe node node01 | grep -A8 Conditions    # "Kubelet stopped posting node status"
ssh node01
systemctl status kubelet          # inactive (dead), disabled
journalctl -u kubelet --no-pager | tail
systemctl enable --now kubelet
exit
kubectl get nodes -w`
    },
    {
      id: "cka-apiserver", d: "trouble", pts: 8, env: "node", order: 2, title: "Bring the API server back",
      task: `<p>Someone edited the kube-apiserver manifest and now <code>kubectl</code> can't reach the cluster. Fix the API server so the cluster works again.</p>
<p class="muted small">A backup of the original manifest is in <code>/opt/course/kube-apiserver.yaml.bak</code>, but in the exam you won't have one: try to fix it from the logs first.</p>`,
      setup: R`# breaks the API server: run LAST, on the control plane node
mkdir -p /opt/course
cp /etc/kubernetes/manifests/kube-apiserver.yaml /opt/course/kube-apiserver.yaml.bak
sed -i 's/--etcd-servers=https:\/\/127.0.0.1:2379/--etcd-servers=https:\/\/127.0.0.1:2380/' /etc/kubernetes/manifests/kube-apiserver.yaml`,
      checks: [
        ["API server is healthy", R`[ "$(kubectl get --raw /readyz 2>/dev/null)" = ok ]`],
        ["etcd-servers points at port 2379", R`grep -q -- "--etcd-servers=https://127.0.0.1:2379" /etc/kubernetes/manifests/kube-apiserver.yaml`]
      ],
      solution: R`kubectl get nodes                     # connection refused
crictl ps -a | grep kube-apiserver     # exiting / restarting
crictl logs <container-id> 2>&1 | tail # "connection refused" to 127.0.0.1:2380
ls /var/log/pods/ | grep apiserver; tail /var/log/pods/kube-system_kube-apiserver-*/kube-apiserver/*.log
# 2380 is etcd's PEER port; clients use 2379
vi /etc/kubernetes/manifests/kube-apiserver.yaml      # --etcd-servers=https://127.0.0.1:2379
# the kubelet recreates the static pod; wait 30-60s
kubectl get nodes`
    },
    {
      id: "cka-static-pod", d: "trouble", pts: 5, env: "node", title: "Create a static pod",
      task: `<p>On <code>node01</code>, create a static pod named <code>static-web</code> (image <code>nginx:1.27-alpine</code>) that the kubelet runs directly. Its container port is <code>80</code>.</p>`,
      checks: [
        ["Mirror pod static-web-node01 exists", R`kubectl get pod static-web-node01 -n default >/dev/null`],
        ["Manifest is in node01's static pod path", R`ssh node01 grep -rl "name: static-web" /etc/kubernetes/manifests/ | grep -q .`]
      ],
      solution: R`ssh node01
grep staticPodPath /var/lib/kubelet/config.yaml      # usually /etc/kubernetes/manifests
cat > /etc/kubernetes/manifests/static-web.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata: {name: static-web}
spec:
  containers:
  - name: web
    image: nginx:1.27-alpine
    ports: [{containerPort: 80}]
EOF
exit
kubectl get pods -o wide | grep static-web          # static-web-node01`
    },
    {
      id: "cka-crashloop", d: "trouble", pts: 5, env: "any", title: "Fix a CrashLoopBackOff",
      task: `<p>Pod <code>db-client</code> in namespace <code>support</code> keeps restarting. Find out why from its logs and fix it so it runs. The container should run <code>sleep 3600</code> after printing the connection string from the environment variable <code>DB_URL</code>, whose value must be <code>postgres://db:5432/app</code>.</p>`,
      setup: R`ns support
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Pod
metadata: {name: db-client, namespace: support}
spec:
  containers:
  - name: client
    image: busybox:1.36
    command: ["sh", "-c", "[ -n \"$DB_URL\" ] || { echo 'fatal: DB_URL not set'; exit 1; }; echo connecting to $DB_URL; sleep 3600"]
    env:
    - {name: DB_ULR, value: "postgres://db:5432/app"}
EOF`,
      ns: ["support"],
      checks: [
        ["DB_URL is set to postgres://db:5432/app", R`[ "$(kubectl -n support get pod db-client -o jsonpath='{.spec.containers[0].env[?(@.name=="DB_URL")].value}')" = postgres://db:5432/app ]`],
        ["Pod is Running", R`[ "$(kubectl -n support get pod db-client -o jsonpath='{.status.phase}')" = Running ]`]
      ],
      solution: R`kubectl -n support logs db-client --previous     # fatal: DB_URL not set
kubectl -n support get pod db-client -o yaml > /tmp/db-client.yaml
# fix the typo DB_ULR -> DB_URL (env can't be changed on a running pod, so replace it)
sed -i 's/DB_ULR/DB_URL/' /tmp/db-client.yaml
kubectl replace --force -f /tmp/db-client.yaml`
    },
    {
      id: "cka-events", d: "trouble", pts: 4, env: "any", title: "Investigate with events and resource usage",
      task: `<p>Write a command to <code>/opt/course/events.sh</code> that lists all events in <b>all</b> namespaces sorted by their <code>metadata.creationTimestamp</code>. Then run it and save its output to <code>/opt/course/events.txt</code>.</p>`,
      setup: R`mkdir -p /opt/course; rm -f /opt/course/events.sh /opt/course/events.txt`,
      checks: [
        ["events.sh lists events in all namespaces sorted by creation time", R`grep -q "events" /opt/course/events.sh && grep -qE "(-A|--all-namespaces)" /opt/course/events.sh && grep -q "sort-by=.metadata.creationTimestamp" /opt/course/events.sh`],
        ["events.txt has the output", R`grep -q "NAMESPACE" /opt/course/events.txt`]
      ],
      solution: R`echo 'kubectl get events -A --sort-by=.metadata.creationTimestamp' > /opt/course/events.sh
sh /opt/course/events.sh > /opt/course/events.txt`
    }
  ];
})();
