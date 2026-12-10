/* CKAD content. */
window.CERT_DATA = window.CERT_DATA || {};

window.CKA_COURSE.lessons.push(
  { id: "d1", m: "x", title: "Defining, building and modifying container images", mins: 15,
    body: `
<p>The CKAD expects you to write a Dockerfile (or Containerfile), build an image, tag it, and sometimes export it to a file. The exam machine usually has <code>docker</code> or <code>podman</code>; the commands are the same.</p>
<h3>Dockerfile instructions</h3>
<table class="tbl">
<tr><th>Instruction</th><th>Purpose</th></tr>
<tr><td><code>FROM</code></td><td>Base image. Every build starts here; a file can have several (multi-stage).</td></tr>
<tr><td><code>WORKDIR</code></td><td>Sets the working directory for later instructions and the container</td></tr>
<tr><td><code>COPY</code> / <code>ADD</code></td><td>Copy files from the build context (ADD also extracts archives and fetches URLs; prefer COPY)</td></tr>
<tr><td><code>RUN</code></td><td>Runs a command at build time and saves the result as a layer</td></tr>
<tr><td><code>ENV</code> / <code>ARG</code></td><td>Environment variable in the image / build-time-only variable</td></tr>
<tr><td><code>EXPOSE</code></td><td>Documents the port; doesn't publish it</td></tr>
<tr><td><code>USER</code></td><td>User for later instructions and at runtime</td></tr>
<tr><td><code>ENTRYPOINT</code></td><td>The executable (Kubernetes <code>command</code> overrides it)</td></tr>
<tr><td><code>CMD</code></td><td>Default arguments, or the default command if there's no ENTRYPOINT (Kubernetes <code>args</code> overrides it)</td></tr>
</table>
<h3>Multi-stage builds</h3>
<p>Build in a full toolchain image, then copy only the result into a small runtime image. Smaller images pull faster and have fewer vulnerabilities.</p>
<pre>FROM golang:1.23 AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app .

FROM gcr.io/distroless/static:nonroot
COPY --from=build /out/app /app
USER nonroot
ENTRYPOINT ["/app"]</pre>
<h3>Build, tag, run, export</h3>
<pre>docker build -t myapp:1.0 .                    # or: podman build -t myapp:1.0 .
docker build -t myapp:1.0 -f Containerfile .
docker images
docker tag myapp:1.0 registry.example.com/team/myapp:1.0
docker push registry.example.com/team/myapp:1.0
docker run --rm -p 8080:80 myapp:1.0
docker save myapp:1.0 -o /root/myapp.tar     # export as a tarball
docker load -i /root/myapp.tar
podman save --format oci-archive -o myapp.tar myapp:1.0</pre>
<h3>Layer caching</h3>
<p>Each instruction is a layer, rebuilt only if it or an earlier layer changed. Put things that change rarely first (install dependencies), and copy your source code last. Combine related <code>RUN</code> commands and clean package caches in the same step.</p>
<h3>Using it in Kubernetes</h3>
<pre>spec:
  containers:
  - name: app
    image: registry.example.com/team/myapp:1.0
    imagePullPolicy: IfNotPresent     # Always for :latest by default
  imagePullSecrets:
  - name: regcred                      # for private registries</pre>`,
    keys: ["ENTRYPOINT is overridden by command; CMD by args.",
      "Multi-stage builds keep only runtime files in the final image.",
      "Order instructions from least to most frequently changing for good caching.",
      "docker/podman build -t, tag, push, save -o, load -i."],
    check: [
      { q: "A Dockerfile has ENTRYPOINT [\"python\"] and CMD [\"app.py\"]. A pod sets args: [\"other.py\"]. What runs?", options: ["python app.py", "python other.py", "other.py", "app.py other.py"], answer: 1,
        explain: "args replaces CMD and keeps the ENTRYPOINT." },
      { q: "Which command exports an image to a tar file?", options: ["docker export", "docker save -o", "docker commit", "docker push"], answer: 1,
        explain: "docker save writes image layers and metadata to a tarball. docker export dumps a container's filesystem." }
    ] },

  { id: "d2", m: "x", title: "Multi-container pod patterns", mins: 12,
    body: `
<p>Containers in a pod share the network (localhost) and can share volumes. That makes it natural to split helpers out of the main container.</p>
<table class="tbl">
<tr><th>Pattern</th><th>Role</th><th>Example</th></tr>
<tr><td>Init container</td><td>Runs to completion before the app starts</td><td>Wait for a database, run migrations, fetch config</td></tr>
<tr><td>Sidecar</td><td>Extends the app for its whole life</td><td>Log shipper, proxy, file syncer</td></tr>
<tr><td>Ambassador</td><td>Proxies the app's outbound connections</td><td>App talks to localhost:6379; ambassador routes to the right Redis</td></tr>
<tr><td>Adapter</td><td>Converts the app's output to a standard format</td><td>Turn custom logs or metrics into Prometheus format</td></tr>
</table>
<h3>Init containers</h3>
<pre>spec:
  initContainers:
  - name: wait-db
    image: busybox:1.36
    command: ["sh", "-c", "until nc -z db 5432; do echo waiting; sleep 2; done"]
  - name: seed
    image: busybox:1.36
    command: ["sh", "-c", "echo hello > /work/index.html"]
    volumeMounts: [{ name: work, mountPath: /work }]
  containers:
  - name: web
    image: nginx:1.27
    volumeMounts: [{ name: work, mountPath: /usr/share/nginx/html }]
  volumes:
  - name: work
    emptyDir: {}</pre>
<p>Init containers run one after another; each must exit 0. While they run, the pod shows <code>Init:0/2</code>; a failing one shows <code>Init:CrashLoopBackOff</code>. Debug with <code>kubectl logs POD -c wait-db</code>.</p>
<h3>Sidecars</h3>
<p>The classic way is a second entry under <code>containers</code>. Since Kubernetes 1.29 (stable in 1.33) there are also <b>native sidecars</b>: init containers with <code>restartPolicy: Always</code>. They start before the app, keep running beside it, and are stopped after it, which fixes ordering problems, for example in Jobs.</p>
<pre>spec:
  initContainers:
  - name: log-shipper
    image: busybox:1.36
    restartPolicy: Always            # makes it a native sidecar
    command: ["sh", "-c", "tail -F /var/log/app/app.log"]
    volumeMounts: [{ name: logs, mountPath: /var/log/app }]
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "while true; do date >> /var/log/app/app.log; sleep 2; done"]
    volumeMounts: [{ name: logs, mountPath: /var/log/app }]
  volumes:
  - name: logs
    emptyDir: {}</pre>
<h3>Working with a specific container</h3>
<pre>kubectl logs app-pod -c log-shipper
kubectl exec -it app-pod -c app -- sh
kubectl get pod app-pod -o jsonpath='{.spec.containers[*].name}'</pre>`,
    keys: ["Init containers run sequentially to completion before app containers.",
      "Sidecars run alongside the app; native sidecars are init containers with restartPolicy: Always.",
      "Ambassador proxies outbound traffic; adapter standardises output.",
      "Use -c to pick a container for logs and exec."],
    check: [
      { q: "A pod shows Init:1/2 for a long time. What's happening?", options: ["One app container crashed", "The second init container hasn't finished", "The image is missing", "The pod is being deleted"], answer: 1,
        explain: "The first init container finished; the second is still running or retrying. Check its logs with -c." },
      { q: "Which pattern converts an app's custom metrics into a standard format?", options: ["Ambassador", "Adapter", "Init", "Sidecar proxy"], answer: 1,
        explain: "An adapter normalises the app's output for consumers like Prometheus." }
    ] },

  { id: "d3", m: "x", title: "Deployment strategies: blue/green and canary", mins: 12,
    body: `
<p>Deployments give you rolling updates and Recreate. The CKAD also expects you to build <b>blue/green</b> and <b>canary</b> releases with nothing but Deployments, labels and Services.</p>
<h3>Blue/green</h3>
<p>Run two complete Deployments. The Service selector points at one; switching is a single selector change, and rolling back is switching it back.</p>
<pre># two Deployments; each pod template carries app=web plus its version label
#   web-blue:  image nginx:1.26, pod labels app=web, version=blue
#   web-green: image nginx:1.27, pod labels app=web, version=green
kubectl create deploy web-blue --image=nginx:1.26 --replicas=3 --dry-run=client -o yaml > blue.yaml
# edit blue.yaml: set selector.matchLabels and template labels to app: web, version: blue
# copy it to green.yaml with name web-green, version: green, image nginx:1.27

# Service points at blue pods
apiVersion: v1
kind: Service
metadata: { name: web }
spec:
  selector: { app: web, version: blue }
  ports: [{ port: 80, targetPort: 80 }]</pre>
<p>Make sure each Deployment's <b>pod template</b> has both labels, e.g. <code>app: web</code> plus <code>version: blue</code> or <code>green</code>. Then switch:</p>
<pre>kubectl patch svc web -p '{"spec":{"selector":{"app":"web","version":"green"}}}'
kubectl get endpoints web        # now the green pod IPs</pre>
<h3>Canary</h3>
<p>Run the new version beside the old one with a <b>shared</b> label the Service selects. Traffic splits roughly by replica count.</p>
<pre># stable: 9 replicas, labels app=web track=stable
# canary: 1 replica,  labels app=web track=canary
# Service selector: app=web   → about 10% of requests hit the canary

kubectl scale deploy web-canary --replicas=3   # increase the share
kubectl scale deploy web-stable --replicas=7
# when happy: update web-stable's image, delete web-canary</pre>
<p>A task might say "at most 20% of traffic to the new version with 10 pods in total". Answer: 8 stable + 2 canary, both matching the Service selector.</p>
<h3>Rolling update tuning</h3>
<pre>strategy:
  type: RollingUpdate
  rollingUpdate:
    maxSurge: 25%        # how many extra pods during the update
    maxUnavailable: 0    # never drop below desired capacity
minReadySeconds: 10      # wait before considering a new pod available</pre>
<p>Precise percentages, header-based routing and automatic analysis need Gateway API traffic weights, a service mesh, or tools such as Argo Rollouts.</p>`,
    keys: ["Blue/green: two Deployments, switch the Service selector.",
      "Canary: both Deployments share the selected label; replica ratio sets the traffic split.",
      "Labels must be on the pod template, not just the Deployment object.",
      "maxSurge, maxUnavailable and minReadySeconds tune rolling updates."],
    check: [
      { q: "You want 25% of traffic on a canary with 8 pods total. How many canary pods?", options: ["1", "2", "4", "6"], answer: 1,
        explain: "2 of 8 pods is 25%, if both Deployments match the Service selector." },
      { q: "In blue/green, how do you switch traffic?", options: ["Delete the blue pods", "Change the Service selector to the green label", "Scale green to zero", "Restart kube-proxy"], answer: 1,
        explain: "Changing the selector moves all traffic at once, and switching back is just as fast." }
    ] },

  { id: "d4", m: "x", title: "Probes, debugging and API deprecations", mins: 15,
    body: `
<h3>Probes in detail</h3>
<pre>livenessProbe:
  httpGet: { path: /healthz, port: 8080, httpHeaders: [{ name: X-Probe, value: "1" }] }
  initialDelaySeconds: 5    # wait after start
  periodSeconds: 10         # how often
  timeoutSeconds: 1         # per attempt
  failureThreshold: 3       # failures before acting
  successThreshold: 1
readinessProbe:
  tcpSocket: { port: 8080 }
startupProbe:               # protects slow starters
  exec: { command: ["cat", "/tmp/ready"] }
  failureThreshold: 30
  periodSeconds: 10         # up to 300s to start</pre>
<p>Use a <b>startupProbe</b> rather than a huge <code>initialDelaySeconds</code>; liveness and readiness probes only begin after it succeeds. Make liveness checks cheap and local; never make them depend on a database, or a database outage restarts every pod.</p>
<h3>Monitoring with built-in tools</h3>
<pre>kubectl get pods -w                          # watch changes
kubectl top pods --containers
kubectl get pods -o wide --sort-by=.status.containerStatuses[0].restartCount
kubectl describe pod web                     # probe failures appear in Events
kubectl get events --field-selector involvedObject.name=web</pre>
<h3>Container logs</h3>
<pre>kubectl logs web                      # current
kubectl logs web --previous           # last crashed instance
kubectl logs web -c sidecar -f --since=10m
kubectl logs -l app=web --all-containers --prefix
kubectl logs job/report               # through the owner</pre>
<h3>Debugging</h3>
<pre>kubectl exec -it web -- sh                                   # shell in a running container
kubectl debug -it web --image=busybox:1.36 --target=app      # ephemeral container (shares process namespace)
kubectl debug web -it --copy-to=web-debug --container=app -- sh   # copy of the pod with a changed command
kubectl debug node/node01 -it --image=busybox:1.36           # debug pod on a node (host fs at /host)
kubectl port-forward svc/web 8080:80                         # test from your machine
kubectl run tmp --rm -it --image=busybox:1.36 --restart=Never -- wget -qO- http://web</pre>
<h3>API deprecations</h3>
<p>APIs move from alpha (<code>v1alpha1</code>) to beta (<code>v1beta1</code>) to stable (<code>v1</code>). Deprecated versions are eventually removed, and manifests using them fail with "no matches for kind". For example, <code>extensions/v1beta1</code> Deployments and <code>networking.k8s.io/v1beta1</code> Ingress no longer exist; use <code>apps/v1</code> and <code>networking.k8s.io/v1</code>.</p>
<pre>kubectl api-versions | grep networking
kubectl api-resources | grep -i ingress      # shows the current group/version
kubectl explain ingress | head -5            # VERSION line
kubectl convert -f old.yaml --output-version apps/v1   # kubectl-convert plugin, if installed</pre>
<p>When fixing an old manifest, also check fields that changed between versions. For example, Ingress v1 uses <code>pathType</code> and <code>backend.service.name/port</code>.</p>`,
    keys: ["startupProbe protects slow starters; liveness restarts; readiness gates traffic.",
      "logs --previous, -c, -l and --all-containers cover most log questions.",
      "kubectl debug adds an ephemeral container or a debug copy of the pod.",
      "Find the current API version with api-resources or explain, and update old manifests."],
    check: [
      { q: "kubectl apply fails with: no matches for kind \"Deployment\" in version \"extensions/v1beta1\". Fix?", options: ["Install a CRD", "Change apiVersion to apps/v1 (and add a selector)", "Restart the API server", "Use kubectl create"], answer: 1,
        explain: "The old API version was removed. apps/v1 Deployments also require spec.selector." },
      { q: "An app needs up to 2 minutes to start, but its liveness probe kills it at 30s. Best fix?", options: ["Remove the liveness probe", "Add a startupProbe that allows 2 minutes", "Set periodSeconds: 1", "Use a readiness probe instead"], answer: 1,
        explain: "A startupProbe holds off the liveness probe until the app is up." }
    ] },

  { id: "sec1", m: "x", title: "Security contexts, capabilities and ServiceAccounts for apps", mins: 15,
    body: `
<p>A <b>securityContext</b> controls the Linux identity and privileges a container runs with. It can be set for the whole pod and overridden per container.</p>
<pre>spec:
  securityContext:                 # pod level
    runAsUser: 1000
    runAsGroup: 3000
    fsGroup: 2000                  # group owner of mounted volumes
    runAsNonRoot: true             # refuse to start if the image runs as root
    seccompProfile: { type: RuntimeDefault }
  containers:
  - name: app
    image: myapp:1.0
    securityContext:               # container level (wins over pod level)
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      privileged: false
      capabilities:
        drop: ["ALL"]
        add: ["NET_BIND_SERVICE"]  # bind ports below 1024
    volumeMounts:
    - { name: tmp, mountPath: /tmp }   # writable scratch with a read-only root fs
  volumes:
  - name: tmp
    emptyDir: {}</pre>
<table class="tbl">
<tr><th>Field</th><th>Effect</th></tr>
<tr><td>runAsUser / runAsGroup</td><td>UID/GID of the process</td></tr>
<tr><td>runAsNonRoot</td><td>Kubelet refuses to start the container as UID 0</td></tr>
<tr><td>fsGroup</td><td>Volumes are made group-owned by this GID</td></tr>
<tr><td>allowPrivilegeEscalation</td><td>Blocks setuid binaries from gaining more privileges</td></tr>
<tr><td>readOnlyRootFilesystem</td><td>Container can't modify its image filesystem</td></tr>
<tr><td>capabilities add/drop</td><td>Fine-grained root powers (NET_ADMIN, SYS_TIME, ...)</td></tr>
<tr><td>privileged</td><td>Nearly full host access. Avoid.</td></tr>
<tr><td>seccompProfile / appArmorProfile</td><td>Kernel-level syscall and file access restrictions</td></tr>
</table>
<p>Check what a container actually runs as:</p>
<pre>kubectl exec app -- id
kubectl exec app -- sh -c 'grep Cap /proc/1/status'</pre>
<h3>ServiceAccounts for applications</h3>
<p>Every pod runs as a ServiceAccount (the namespace's <code>default</code> unless set). Its token is mounted at <code>/var/run/secrets/kubernetes.io/serviceaccount/</code> so the app can call the API, with whatever RBAC allows.</p>
<pre>kubectl create sa reporter -n app
kubectl create role pod-lister -n app --verb=list --resource=pods
kubectl create rolebinding reporter-pods -n app --role=pod-lister --serviceaccount=app:reporter

spec:
  serviceAccountName: reporter
  automountServiceAccountToken: false    # if the app never calls the API

kubectl create token reporter -n app --duration=1h    # short-lived token for testing</pre>
<p>You can't change a running pod's ServiceAccount; edit the Deployment so new pods use it: <code>kubectl set serviceaccount deploy/web reporter</code>.</p>
<h3>Authentication, authorisation and admission</h3>
<p>Requests are authenticated (certificates, tokens), authorised (RBAC), then pass admission controllers that can mutate or reject them, for example <code>LimitRanger</code>, <code>ResourceQuota</code> and <code>PodSecurity</code>. If a pod creation is rejected, the error message names the admission plugin.</p>`,
    keys: ["Pod-level securityContext sets defaults; container-level overrides it.",
      "Hardened container: runAsNonRoot, allowPrivilegeEscalation false, readOnlyRootFilesystem, drop ALL capabilities.",
      "Pods use a ServiceAccount's token for API access; disable automount when not needed.",
      "kubectl set serviceaccount changes a Deployment's ServiceAccount."],
    check: [
      { q: "A container with readOnlyRootFilesystem: true fails writing to /tmp. Best fix?", options: ["Set privileged: true", "Mount an emptyDir at /tmp", "Run as root", "Remove the securityContext"], answer: 1,
        explain: "Give it a writable volume just where it needs one, and keep the root filesystem read-only." },
      { q: "Which capability allows binding to port 80 as a non-root user?", options: ["NET_ADMIN", "NET_BIND_SERVICE", "SYS_ADMIN", "CHOWN"], answer: 1,
        explain: "NET_BIND_SERVICE permits binding to ports below 1024." }
    ] }
);

window.CERT_DATA.ckad = {
  flashcards: [
    { d: "design", q: "ENTRYPOINT vs CMD, and how does Kubernetes override them?", a: "ENTRYPOINT is the executable; CMD gives default args. In a pod, <code>command</code> overrides ENTRYPOINT and <code>args</code> overrides CMD." },
    { d: "design", q: "How do you build, tag and export an image to a tar file?", a: "<pre>docker build -t app:1.0 .\ndocker tag app:1.0 reg.io/app:1.0\ndocker save app:1.0 -o app.tar</pre>(podman uses the same commands)" },
    { d: "design", q: "Init container vs sidecar?", a: "Init containers run to completion <i>before</i> the app. Sidecars run <i>alongside</i> it. Native sidecars are init containers with <code>restartPolicy: Always</code>." },
    { d: "design", q: "Which workload for: nightly report, per-node agent, web API, database?", a: "CronJob, DaemonSet, Deployment, StatefulSet." },
    { d: "design", q: "Ephemeral vs persistent volumes?", a: "<b>emptyDir</b>, configMap and secret volumes live with the pod. <b>PVCs</b> outlive pods and keep data." },
    { d: "deploy", q: "How do you do blue/green with plain Kubernetes?", a: "Two Deployments with different <code>version</code> labels; switch the Service selector from one to the other." },
    { d: "deploy", q: "How do you do a canary with plain Kubernetes?", a: "A second Deployment whose pods share the label the Service selects. Traffic splits by replica ratio." },
    { d: "deploy", q: "Helm: install, upgrade, list, rollback, uninstall?", a: "<pre>helm install r chart -n ns\nhelm upgrade r chart --set k=v\nhelm list -A\nhelm rollback r 1\nhelm uninstall r -n ns</pre>" },
    { d: "obs", q: "Startup vs liveness vs readiness probe?", a: "Startup: delays the others for slow starters. Liveness: restart on failure. Readiness: remove from Service endpoints on failure." },
    { d: "obs", q: "How do you find the current apiVersion for a kind?", a: "<pre>kubectl api-resources | grep -i ingress\nkubectl explain ingress</pre>" },
    { d: "obs", q: "How do you add a debugging container to a running pod?", a: "<pre>kubectl debug -it POD --image=busybox:1.36 --target=CONTAINER</pre>" },
    { d: "env", q: "Hardened container securityContext?", a: "<pre>runAsNonRoot: true\nallowPrivilegeEscalation: false\nreadOnlyRootFilesystem: true\ncapabilities:\n  drop: [\"ALL\"]</pre>" },
    { d: "env", q: "How do you stop a ServiceAccount token being mounted?", a: "<code>automountServiceAccountToken: false</code> on the pod spec or the ServiceAccount." },
    { d: "env", q: "Secret as env var vs as volume?", a: "<pre>env:\n- name: PW\n  valueFrom:\n    secretKeyRef: {name: db, key: pw}\n\nvolumes:\n- name: s\n  secret: {secretName: db}</pre>" },
    { d: "env", q: "What makes a pod creation fail with 'forbidden: exceeded quota'?", a: "A ResourceQuota in the namespace. Set requests/limits that fit, or reduce replicas." },
    { d: "net", q: "How do you expose a Deployment and test it from inside the cluster?", a: "<pre>kubectl expose deploy web --port=80 --target-port=8080\nkubectl run t --rm -it --image=busybox:1.36 --restart=Never -- wget -qO- web</pre>" }
  ],
  quiz: [
    { d: "design", q: "Which Dockerfile instruction runs a command at build time?", options: ["CMD", "RUN", "ENTRYPOINT", "EXPOSE"], answer: 1, explain: "RUN executes during the build and creates a layer. CMD and ENTRYPOINT apply at runtime." },
    { d: "design", q: "Why use a multi-stage build?", options: ["To run several apps in one container", "To keep build tools out of the final image", "To speed up kubectl", "To enable GPU access"], answer: 1, explain: "Only the files copied into the last stage end up in the final image." },
    { d: "design", q: "Which workload should run a database backup every night at 2am?", options: ["Job", "CronJob", "DaemonSet", "Deployment"], answer: 1, explain: "A CronJob creates a Job on schedule \"0 2 * * *\"." },
    { d: "design", q: "Which volume type disappears when the pod is deleted?", options: ["persistentVolumeClaim", "emptyDir", "hostPath", "nfs"], answer: 1, explain: "emptyDir lives exactly as long as the pod." },
    { d: "design", q: "Which field makes an init container a native sidecar?", options: ["sidecar: true", "restartPolicy: Always", "lifecycle: persistent", "type: Sidecar"], answer: 1, explain: "An init container with restartPolicy: Always keeps running alongside the app." },
    { d: "deploy", q: "How do you switch a blue/green release to green?", options: ["kubectl rollout undo", "Update the Service selector to the green label", "Delete the Service", "Scale green to 0"], answer: 1, explain: "The selector decides which pods receive traffic." },
    { d: "deploy", q: "A canary Deployment has 1 pod and stable has 4, both selected by the Service. Roughly what share goes to the canary?", options: ["50%", "25%", "20%", "1%"], answer: 2, explain: "1 of 5 pods = 20%." },
    { d: "deploy", q: "Which Helm command shows the values you set on an installed release?", options: ["helm show values", "helm get values", "helm status", "helm template"], answer: 1, explain: "helm get values RELEASE shows user-supplied values; helm show values shows a chart's defaults." },
    { d: "deploy", q: "What does minReadySeconds do on a Deployment?", options: ["Delays the first probe", "Requires new pods to be Ready for that long before counting as available", "Sets the rollout timeout", "Sets pod startup time"], answer: 1, explain: "It slows rollouts so a briefly-healthy pod isn't trusted too soon." },
    { d: "obs", q: "Which probe failure removes a pod from Service endpoints without restarting it?", options: ["Liveness", "Readiness", "Startup", "None"], answer: 1, explain: "Readiness gates traffic only." },
    { d: "obs", q: "What's the correct apiVersion for an Ingress today?", options: ["extensions/v1beta1", "networking.k8s.io/v1beta1", "networking.k8s.io/v1", "apps/v1"], answer: 2, explain: "The v1beta1 versions were removed in 1.22." },
    { d: "obs", q: "Which command shows logs of all containers in pods with label app=web?", options: ["kubectl logs app=web", "kubectl logs -l app=web --all-containers", "kubectl get logs web", "kubectl describe logs web"], answer: 1, explain: "-l selects pods; --all-containers includes every container." },
    { d: "obs", q: "Which command attaches a temporary debugging container to a running pod?", options: ["kubectl attach", "kubectl debug", "kubectl exec --new", "kubectl run --attach"], answer: 1, explain: "kubectl debug adds an ephemeral container." },
    { d: "env", q: "Which setting prevents a process gaining more privileges via setuid binaries?", options: ["runAsNonRoot", "allowPrivilegeEscalation: false", "readOnlyRootFilesystem", "fsGroup"], answer: 1, explain: "allowPrivilegeEscalation: false sets the no_new_privs flag." },
    { d: "env", q: "Pod-level runAsUser is 1000; the container sets runAsUser 2000. Which UID runs?", options: ["1000", "2000", "0", "It fails"], answer: 1, explain: "Container-level settings override pod-level ones." },
    { d: "env", q: "How do you make a Deployment's pods use ServiceAccount 'reporter'?", options: ["kubectl set serviceaccount deploy/web reporter", "kubectl edit sa reporter", "kubectl label deploy web sa=reporter", "kubectl create rolebinding"], answer: 0, explain: "This sets spec.template.spec.serviceAccountName and triggers a rollout." },
    { d: "env", q: "Which object makes every container in a namespace get default requests and limits?", options: ["ResourceQuota", "LimitRange", "PriorityClass", "PodDisruptionBudget"], answer: 1, explain: "LimitRange sets defaults and min/max per container." },
    { d: "env", q: "A pod fails with 'container has runAsNonRoot and image will run as root'. Best fix?", options: ["Remove runAsNonRoot", "Set runAsUser to a non-zero UID", "Use privileged: true", "Add NET_ADMIN"], answer: 1, explain: "Run as a specific non-root user (and make sure the image works that way)." },
    { d: "env", q: "How do you find which custom resource types an operator installed?", options: ["kubectl get operators", "kubectl get crd", "kubectl get apis", "helm list"], answer: 1, explain: "CRDs list the custom kinds; api-resources and explain describe them." },
    { d: "net", q: "A Service's port is 80 and targetPort 8080. Which port does the container listen on?", options: ["80", "8080", "Both", "30080"], answer: 1, explain: "targetPort is the container port." },
    { d: "net", q: "With a NetworkPolicy allowing ingress from podSelector app=web only, can pods in another namespace with app=web connect?", options: ["Yes", "No, a bare podSelector only matches the policy's own namespace", "Only on port 80", "Only if the namespace is labelled app=web"], answer: 1, explain: "Add a namespaceSelector (in the same item) to allow pods in other namespaces." },
    { d: "net", q: "An Ingress routes /api to Service api:80 but returns 503. What do you check first?", options: ["The IngressClass name", "Whether Service api has endpoints", "CoreDNS", "The node taints"], answer: 1, explain: "A 503 from the controller usually means the backend Service has no ready endpoints." }
  ],
  labs: [
    { id: "ckad-image", d: "design", title: "Build and export a container image", difficulty: "Easy",
      task: "<ul><li>In <code>/root/app</code> there's a Dockerfile. Build it as <code>myapp:2.0</code>.</li><li>Save the image as an OCI/Docker archive at <code>/root/myapp.tar</code>.</li></ul>",
      solution: `cd /root/app
docker build -t myapp:2.0 .          # or: podman build -t myapp:2.0 .
docker images | grep myapp
docker save myapp:2.0 -o /root/myapp.tar
ls -lh /root/myapp.tar` },
    { id: "ckad-sidecar", d: "design", title: "Add a logging sidecar", difficulty: "Medium",
      task: "Deployment <code>app</code> writes logs to <code>/var/log/app.log</code>. Add a sidecar <code>logger</code> (image <code>busybox:1.36</code>) that runs <code>tail -F /var/log/app.log</code>, sharing an emptyDir volume, so the logs appear in <code>kubectl logs ... -c logger</code>.",
      solution: `kubectl edit deploy app
# spec.template.spec:
  initContainers:                   # native sidecar (or add under containers)
  - name: logger
    image: busybox:1.36
    restartPolicy: Always
    command: ["sh", "-c", "tail -F /var/log/app.log"]
    volumeMounts:
    - name: logs
      mountPath: /var/log
  containers:
  - name: app
    ...
    volumeMounts:
    - name: logs
      mountPath: /var/log
  volumes:
  - name: logs
    emptyDir: {}

kubectl logs deploy/app -c logger` },
    { id: "ckad-canary", d: "deploy", title: "Canary release with plain Deployments", difficulty: "Medium",
      task: "Deployment <code>web</code> (10 replicas, label <code>app=web</code>) sits behind Service <code>web</code>. Release <code>nginx:1.27</code> as a canary that gets about 20% of traffic, keeping 10 pods in total.",
      solution: `kubectl get svc web -o jsonpath='{.spec.selector}'     # app=web
kubectl scale deploy web --replicas=8
kubectl get deploy web -o yaml > canary.yaml
# edit canary.yaml: name web-canary, replicas 2, image nginx:1.27,
# keep app: web in selector + template labels, add track: canary to both
kubectl apply -f canary.yaml
kubectl get endpoints web     # 10 pod IPs` },
    { id: "ckad-probes", d: "obs", title: "Add health probes", difficulty: "Easy",
      task: "Add to Deployment <code>api</code> (port 8080): a readiness probe <code>GET /ready</code> every 5s, a liveness probe <code>GET /healthz</code> starting after 10s, and a startup probe allowing up to 60s to start.",
      solution: `kubectl edit deploy api
        readinessProbe:
          httpGet: { path: /ready, port: 8080 }
          periodSeconds: 5
        livenessProbe:
          httpGet: { path: /healthz, port: 8080 }
          initialDelaySeconds: 10
        startupProbe:
          httpGet: { path: /healthz, port: 8080 }
          periodSeconds: 5
          failureThreshold: 12        # 12 x 5s = 60s
kubectl rollout status deploy/api` },
    { id: "ckad-security", d: "env", title: "Harden a pod with a securityContext", difficulty: "Medium",
      task: "Make Deployment <code>secure</code> run as UID 1001, refuse root, block privilege escalation, use a read-only root filesystem (with a writable <code>/tmp</code>) and drop all capabilities.",
      solution: `kubectl edit deploy secure
    spec:
      securityContext:
        runAsUser: 1001
        runAsNonRoot: true
      containers:
      - name: app
        securityContext:
          allowPrivilegeEscalation: false
          readOnlyRootFilesystem: true
          capabilities: { drop: ["ALL"] }
        volumeMounts:
        - { name: tmp, mountPath: /tmp }
      volumes:
      - { name: tmp, emptyDir: {} }
kubectl exec deploy/secure -- id` },
    { id: "ckad-config", d: "env", title: "Configure an app with a ConfigMap and Secret", difficulty: "Easy",
      task: "Create ConfigMap <code>web-cfg</code> with <code>COLOR=blue</code> and Secret <code>web-sec</code> with <code>API_KEY=abc123</code>. Create pod <code>web</code> (nginx) that gets COLOR from the ConfigMap as an env var and mounts the Secret at <code>/etc/secret</code>.",
      solution: `kubectl create cm web-cfg --from-literal=COLOR=blue
kubectl create secret generic web-sec --from-literal=API_KEY=abc123
kubectl run web --image=nginx --dry-run=client -o yaml > web.yaml
# add to the container:
    env:
    - name: COLOR
      valueFrom: { configMapKeyRef: { name: web-cfg, key: COLOR } }
    volumeMounts:
    - { name: sec, mountPath: /etc/secret, readOnly: true }
# and to spec:
  volumes:
  - name: sec
    secret: { secretName: web-sec }
kubectl apply -f web.yaml
kubectl exec web -- sh -c 'echo $COLOR; cat /etc/secret/API_KEY'` },
    { id: "ckad-cronjob", d: "design", title: "Create a CronJob with limits", difficulty: "Easy",
      task: "Create CronJob <code>cleanup</code> running <code>busybox:1.36</code> with <code>echo cleaning</code> every 15 minutes. Keep 2 successful and 1 failed job, retry at most 3 times, and kill a run after 60 seconds.",
      solution: `kubectl create cronjob cleanup --image=busybox:1.36 --schedule="*/15 * * * *" \\
  --dry-run=client -o yaml -- echo cleaning > cj.yaml
# edit:
spec:
  successfulJobsHistoryLimit: 2
  failedJobsHistoryLimit: 1
  jobTemplate:
    spec:
      backoffLimit: 3
      activeDeadlineSeconds: 60
kubectl apply -f cj.yaml
kubectl create job test-run --from=cronjob/cleanup` }
  ],
  cheatsheetFrom: { cert: "cka", groups: ["Speed setup", "Workloads", "Networking", "Troubleshooting"] },
  cheatsheet: [
    { group: "Developer extras", items: [
      { t: "Build, tag, save an image", c: "docker build -t app:1.0 .\ndocker tag app:1.0 reg.io/app:1.0\ndocker save app:1.0 -o app.tar" },
      { t: "Pod with command and env", c: "kubectl run t --image=busybox:1.36 --restart=Never --env=A=1 --command -- sh -c 'echo $A; sleep 3600'" },
      { t: "Set env / serviceaccount on a deployment", c: "kubectl set env deploy/web MODE=prod\nkubectl set env deploy/web --from=configmap/cfg\nkubectl set serviceaccount deploy/web reporter" },
      { t: "Trigger a CronJob now", c: "kubectl create job manual --from=cronjob/cleanup" },
      { t: "Debug", c: "kubectl debug -it pod --image=busybox:1.36 --target=app\nkubectl port-forward svc/web 8080:80" },
      { t: "Find API versions", c: "kubectl api-resources | grep -i <kind>\nkubectl explain <kind>" }
    ]}
  ],
  tips: [
    "CKAD is about speed: generate YAML with --dry-run=client -o yaml and use kubectl set/edit/patch for small changes.",
    "Know where fields live: securityContext (pod vs container), probes, env/envFrom, volumes vs volumeMounts.",
    "For blue/green and canary, check Service endpoints after every change.",
    "Use kubernetes.io/docs search for exact YAML: copy a working example, then adjust it.",
    "Switch context at the start of each task, and pay attention to the namespace.",
    "Practise building images with both docker and podman."
  ]
};
