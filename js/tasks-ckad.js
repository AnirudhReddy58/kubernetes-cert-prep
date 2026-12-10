/* CKAD practical exam task bank. Same format as tasks-cka.js. */
(function () {
  const R = String.raw;
  window.EXAM_TASKS = window.EXAM_TASKS || {};
  window.EXAM_TASKS.ckad = [
    /* ---------------- Application Design and Build ---------------- */
    {
      id: "ckad-init", d: "design", pts: 6, env: "any", title: "Init container that prepares content",
      task: `<p>In namespace <code>neptune</code>, create a pod <code>web-init</code>:</p>
<ul><li>An init container <code>prepare</code> (image <code>busybox:1.36</code>) writes the text <code>hello from init</code> to <code>/work/index.html</code>.</li>
<li>The main container <code>web</code> (image <code>nginx:1.27-alpine</code>) serves that file from <code>/usr/share/nginx/html</code>.</li>
<li>Share the file with an <code>emptyDir</code> volume named <code>content</code>.</li></ul>`,
      setup: R`ns neptune`,
      ns: ["neptune"],
      checks: [
        ["Init container prepare uses busybox:1.36", R`[ "$(kubectl -n neptune get pod web-init -o jsonpath='{.spec.initContainers[?(@.name=="prepare")].image}')" = busybox:1.36 ]`],
        ["prepare mounts content at /work", R`[ "$(kubectl -n neptune get pod web-init -o jsonpath='{.spec.initContainers[0].volumeMounts[?(@.name=="content")].mountPath}')" = /work ]`],
        ["web mounts content at /usr/share/nginx/html", R`[ "$(kubectl -n neptune get pod web-init -o jsonpath='{.spec.containers[?(@.name=="web")].volumeMounts[?(@.name=="content")].mountPath}')" = /usr/share/nginx/html ]`],
        ["content is an emptyDir", R`kubectl -n neptune get pod web-init -o jsonpath='{.spec.volumes[?(@.name=="content")]}' | grep -q emptyDir`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata: {name: web-init, namespace: neptune}
spec:
  initContainers:
  - name: prepare
    image: busybox:1.36
    command: ["sh", "-c", "echo 'hello from init' > /work/index.html"]
    volumeMounts:
    - {name: content, mountPath: /work}
  containers:
  - name: web
    image: nginx:1.27-alpine
    volumeMounts:
    - {name: content, mountPath: /usr/share/nginx/html}
  volumes:
  - name: content
    emptyDir: {}
EOF
kubectl -n neptune exec web-init -c web -- wget -qO- localhost`
    },
    {
      id: "ckad-job", d: "design", pts: 5, env: "any", title: "Job with parallel completions",
      task: `<p>In namespace <code>batch</code>, create a Job <code>pi</code> (image <code>perl:5.40</code>, command <code>perl -Mbignum=bpi -wle 'print bpi(200)'</code>) that must complete <b>6</b> times, runs at most <b>2</b> pods in parallel, retries at most <b>3</b> times, and is stopped if it runs longer than <b>120 seconds</b>. Finished Jobs should be deleted automatically <b>60 seconds</b> after they finish.</p>`,
      setup: R`ns batch`,
      ns: ["batch"],
      checks: [
        ["6 completions, parallelism 2", R`[ "$(kubectl -n batch get job pi -o jsonpath='{.spec.completions}/{.spec.parallelism}')" = 6/2 ]`],
        ["backoffLimit 3, activeDeadlineSeconds 120", R`[ "$(kubectl -n batch get job pi -o jsonpath='{.spec.backoffLimit}/{.spec.activeDeadlineSeconds}')" = 3/120 ]`],
        ["ttlSecondsAfterFinished 60", R`[ "$(kubectl -n batch get job pi -o jsonpath='{.spec.ttlSecondsAfterFinished}')" = 60 ]`]
      ],
      solution: R`kubectl -n batch create job pi --image=perl:5.40 --dry-run=client -o yaml -- perl -Mbignum=bpi -wle 'print bpi(200)' > pi.yaml
# add under spec:
#   completions: 6
#   parallelism: 2
#   backoffLimit: 3
#   activeDeadlineSeconds: 120
#   ttlSecondsAfterFinished: 60
kubectl apply -f pi.yaml`
    },
    {
      id: "ckad-cronjob", d: "design", pts: 5, env: "any", title: "CronJob with history limits",
      task: `<p>In namespace <code>batch-cron</code>, create a CronJob <code>cleanup</code> (image <code>busybox:1.36</code>, command <code>sh -c 'echo cleaning; date'</code>) that runs <b>every 30 minutes</b>. Keep <b>2</b> successful and <b>1</b> failed job in history, and never start a new run while the previous one is still running. The pods must never restart (<code>restartPolicy: Never</code>).</p>
<p>Then start one run straight away by creating a Job <code>cleanup-manual</code> from the CronJob.</p>`,
      setup: R`ns batch-cron`,
      ns: ["batch-cron"],
      checks: [
        ["Schedule is every 30 minutes", R`[ "$(kubectl -n batch-cron get cj cleanup -o jsonpath='{.spec.schedule}')" = "*/30 * * * *" ]`],
        ["History limits 2 and 1", R`[ "$(kubectl -n batch-cron get cj cleanup -o jsonpath='{.spec.successfulJobsHistoryLimit}/{.spec.failedJobsHistoryLimit}')" = 2/1 ]`],
        ["concurrencyPolicy Forbid", R`[ "$(kubectl -n batch-cron get cj cleanup -o jsonpath='{.spec.concurrencyPolicy}')" = Forbid ]`],
        ["Job cleanup-manual was created from the CronJob", R`[ "$(kubectl -n batch-cron get job cleanup-manual -o jsonpath='{.metadata.ownerReferences[0].name}')" = cleanup ] || kubectl -n batch-cron get job cleanup-manual -o jsonpath='{.metadata.annotations}' | grep -q cronjob.kubernetes.io/instantiate`]
      ],
      solution: R`kubectl -n batch-cron create cronjob cleanup --image=busybox:1.36 --schedule="*/30 * * * *" \
  --dry-run=client -o yaml -- sh -c 'echo cleaning; date' > cj.yaml
# add under spec:
#   successfulJobsHistoryLimit: 2
#   failedJobsHistoryLimit: 1
#   concurrencyPolicy: Forbid
# (kubectl create cronjob already sets restartPolicy: OnFailure; change it to Never)
kubectl apply -f cj.yaml
kubectl -n batch-cron create job cleanup-manual --from=cronjob/cleanup`
    },
    {
      id: "ckad-image", d: "design", pts: 6, env: "any", title: "Build and save a container image",
      task: `<p>A Dockerfile is in <code>/opt/course/image/</code>.</p>
<ol><li>Change it so the environment variable <code>APP_VERSION</code> is set to <code>1.4</code>.</li>
<li>Build the image and tag it <code>localhost:5000/greeter:1.4</code> with Docker or Podman.</li>
<li>Save the image as a tar archive to <code>/opt/course/greeter-1.4.tar</code>.</li></ol>
<p class="muted small">Needs docker or podman on the machine you practise on.</p>`,
      setup: R`mkdir -p /opt/course/image; rm -f /opt/course/greeter-1.4.tar
cat > /opt/course/image/Dockerfile <<'EOF'
FROM busybox:1.36
ENV APP_VERSION=1.0
CMD ["sh", "-c", "echo greeter $APP_VERSION; sleep 3600"]
EOF`,
      checks: [
        ["Dockerfile sets APP_VERSION=1.4", R`grep -qE "ENV APP_VERSION[= ]1\.4" /opt/course/image/Dockerfile`],
        ["/opt/course/greeter-1.4.tar is an image archive", R`tar -tf /opt/course/greeter-1.4.tar | grep -qE "manifest.json|index.json"`],
        ["Archive has the tag greeter:1.4", R`tar -xOf /opt/course/greeter-1.4.tar manifest.json index.json 2>/dev/null | grep -q "greeter:1.4"`]
      ],
      solution: R`cd /opt/course/image
sed -i 's/APP_VERSION=1.0/APP_VERSION=1.4/' Dockerfile
docker build -t localhost:5000/greeter:1.4 .        # or: podman build -t ...
docker save localhost:5000/greeter:1.4 -o /opt/course/greeter-1.4.tar
# podman: podman save -o /opt/course/greeter-1.4.tar localhost:5000/greeter:1.4`
    },
    {
      id: "ckad-pvc-deploy", d: "design", pts: 5, env: "any", title: "Persistent storage for a deployment",
      task: `<p>In namespace <code>notes</code>:</p>
<ol><li>Create a PVC <code>notes-data</code> requesting <code>1Gi</code> with access mode <code>ReadWriteOnce</code> using the cluster's default StorageClass.</li>
<li>Create a Deployment <code>notes</code> (1 replica, image <code>nginx:1.27-alpine</code>) that mounts the claim at <code>/usr/share/nginx/html</code>.</li></ol>`,
      setup: R`ns notes`,
      ns: ["notes"],
      checks: [
        ["PVC notes-data requests 1Gi RWO", R`[ "$(kubectl -n notes get pvc notes-data -o jsonpath='{.spec.resources.requests.storage}/{.spec.accessModes[0]}')" = 1Gi/ReadWriteOnce ]`],
        ["Deployment notes mounts the claim at /usr/share/nginx/html", R`v=$(kubectl -n notes get deploy notes -o jsonpath='{.spec.template.spec.volumes[?(@.persistentVolumeClaim.claimName=="notes-data")].name}'); [ -n "$v" ] && kubectl -n notes get deploy notes -o jsonpath="{.spec.template.spec.containers[0].volumeMounts[?(@.name==\"$v\")].mountPath}" | grep -qx /usr/share/nginx/html`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: notes-data, namespace: notes}
spec:
  accessModes: [ReadWriteOnce]
  resources: {requests: {storage: 1Gi}}
---
apiVersion: apps/v1
kind: Deployment
metadata: {name: notes, namespace: notes}
spec:
  replicas: 1
  selector: {matchLabels: {app: notes}}
  template:
    metadata: {labels: {app: notes}}
    spec:
      containers:
      - name: nginx
        image: nginx:1.27-alpine
        volumeMounts:
        - {name: data, mountPath: /usr/share/nginx/html}
      volumes:
      - name: data
        persistentVolumeClaim: {claimName: notes-data}
EOF`
    },
    {
      id: "ckad-adapter", d: "design", pts: 6, env: "any", title: "Adapter container for log format",
      task: `<p>Pod <code>legacy</code> in namespace <code>mars</code> writes logs in an old format to <code>/var/log/legacy/app.log</code>. Recreate it with an extra container <code>adapter</code> (image <code>busybox:1.36</code>) that runs <code>sh -c 'tail -F /var/log/legacy/app.log | sed s/^/[json-ready]/'</code> and reads the same file through a shared <code>emptyDir</code> volume <code>logs</code>. Keep the pod's name and its existing container.</p>`,
      setup: R`ns mars
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Pod
metadata: {name: legacy, namespace: mars}
spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "mkdir -p /var/log/legacy; while true; do echo \"$(date +%s)|legacy|ok\" >> /var/log/legacy/app.log; sleep 3; done"]
EOF`,
      ns: ["mars"],
      checks: [
        ["Pod legacy has containers app and adapter", R`[ "$(kubectl -n mars get pod legacy -o jsonpath='{.spec.containers[*].name}')" = "app adapter" ] || [ "$(kubectl -n mars get pod legacy -o jsonpath='{.spec.containers[*].name}')" = "adapter app" ]`],
        ["Both mount emptyDir logs at /var/log/legacy", R`[ "$(kubectl -n mars get pod legacy -o jsonpath='{.spec.containers[*].volumeMounts[?(@.name=="logs")].mountPath}')" = "/var/log/legacy /var/log/legacy" ]`],
        ["logs is an emptyDir", R`kubectl -n mars get pod legacy -o jsonpath='{.spec.volumes[?(@.name=="logs")]}' | grep -q emptyDir`]
      ],
      solution: R`kubectl -n mars get pod legacy -o yaml > legacy.yaml
# add the volume and the second container, then:
kubectl replace --force -f legacy.yaml
# relevant parts:
  containers:
  - name: app
    ...
    volumeMounts: [{name: logs, mountPath: /var/log/legacy}]
  - name: adapter
    image: busybox:1.36
    command: ["sh", "-c", "tail -F /var/log/legacy/app.log | sed s/^/[json-ready]/"]
    volumeMounts: [{name: logs, mountPath: /var/log/legacy}]
  volumes:
  - name: logs
    emptyDir: {}
kubectl -n mars logs legacy -c adapter`
    },

    /* ---------------- Application Deployment ---------------- */
    {
      id: "ckad-canary", d: "deploy", pts: 7, env: "any", title: "Canary release behind one Service",
      task: `<p>In namespace <code>canary</code>, Deployment <code>shop-v1</code> (4 replicas) is behind Service <code>shop</code>, which selects <code>app=shop</code>.</p>
<p>Create Deployment <code>shop-v2</code> with image <code>nginx:1.27-alpine</code> so that the Service sends about <b>20%</b> of traffic to v2 and 80% to v1, with <b>5 pods in total</b>. Don't change the Service. v2 pods must carry the label <code>version=v2</code>.</p>`,
      setup: R`ns canary
cat <<'EOF' | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: {name: shop-v1, namespace: canary}
spec:
  replicas: 5
  selector: {matchLabels: {app: shop, version: v1}}
  template:
    metadata: {labels: {app: shop, version: v1}}
    spec:
      containers:
      - {name: nginx, image: nginx:1.25-alpine}
---
apiVersion: v1
kind: Service
metadata: {name: shop, namespace: canary}
spec:
  selector: {app: shop}
  ports: [{port: 80, targetPort: 80}]
EOF`,
      ns: ["canary"],
      checks: [
        ["shop-v1 has 4 replicas and the Service selector is unchanged", R`[ "$(kubectl -n canary get deploy shop-v1 -o jsonpath='{.spec.replicas}')" = 4 ] && [ "$(kubectl -n canary get svc shop -o jsonpath='{.spec.selector}')" = '{"app":"shop"}' ]`],
        ["shop-v2 has 1 replica with nginx:1.27-alpine", R`[ "$(kubectl -n canary get deploy shop-v2 -o jsonpath='{.spec.replicas}/{.spec.template.spec.containers[0].image}')" = 1/nginx:1.27-alpine ]`],
        ["shop-v2 pods have app=shop and version=v2", R`[ "$(kubectl -n canary get deploy shop-v2 -o jsonpath='{.spec.template.metadata.labels.app}/{.spec.template.metadata.labels.version}')" = shop/v2 ]`]
      ],
      solution: R`kubectl -n canary scale deploy shop-v1 --replicas=4
cat <<'EOF' | kubectl apply -f -
apiVersion: apps/v1
kind: Deployment
metadata: {name: shop-v2, namespace: canary}
spec:
  replicas: 1
  selector: {matchLabels: {app: shop, version: v2}}
  template:
    metadata: {labels: {app: shop, version: v2}}
    spec:
      containers:
      - {name: nginx, image: nginx:1.27-alpine}
EOF
# 1 of 5 pods = 20%
kubectl -n canary get endpointslices -l kubernetes.io/service-name=shop`
    },
    {
      id: "ckad-rollback", d: "deploy", pts: 5, env: "any", title: "Roll back a broken release",
      task: `<p>Deployment <code>api</code> in namespace <code>release</code> was just updated and the new version is broken. Roll it back to the <b>previous</b> revision, then write the image the deployment now uses to <code>/opt/course/api-image.txt</code>.</p>`,
      setup: R`ns release; mkdir -p /opt/course; rm -f /opt/course/api-image.txt
kubectl -n release create deployment api --image=nginx:1.26-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null
sleep 2; kubectl -n release set image deploy/api nginx=nginx:1.27-alpine >/dev/null
sleep 2; kubectl -n release set image deploy/api nginx=nginx:1.27-alpine-broken >/dev/null`,
      ns: ["release"],
      checks: [
        ["Image is nginx:1.27-alpine again", R`[ "$(kubectl -n release get deploy api -o jsonpath='{.spec.template.spec.containers[0].image}')" = nginx:1.27-alpine ]`],
        ["api-image.txt says nginx:1.27-alpine", R`grep -qx "nginx:1.27-alpine" /opt/course/api-image.txt`]
      ],
      solution: R`kubectl -n release rollout history deploy/api
kubectl -n release rollout undo deploy/api
kubectl -n release get deploy api -o jsonpath='{.spec.template.spec.containers[0].image}' > /opt/course/api-image.txt`
    },
    {
      id: "ckad-helm", d: "deploy", pts: 6, env: "any", title: "Install and upgrade a Helm release",
      task: `<p>A Helm chart is in <code>/opt/course/webchart</code>.</p>
<ol><li>Install it as release <code>web</code> in namespace <code>helm-apps</code> with <code>replicaCount=2</code>.</li>
<li>Upgrade the release so it uses image tag <code>1.27-alpine</code> (value <code>image.tag</code>), keeping <code>replicaCount=2</code>.</li>
<li>Write the release's revision history to <code>/opt/course/web-history.txt</code>.</li></ol>
<p class="muted small">Needs helm on the machine you practise on.</p>`,
      setup: R`ns helm-apps; mkdir -p /opt/course; rm -rf /opt/course/webchart; helm create /opt/course/webchart >/dev/null 2>&1 || echo "helm not found: skip the Helm task"`,
      ns: ["helm-apps"],
      checks: [
        ["Release web is deployed in helm-apps", R`helm status web -n helm-apps | grep -q "STATUS: deployed"`],
        ["Release is at revision 2 or later", R`[ "$(helm status web -n helm-apps -o json | grep -o '"version":[0-9]*' | tail -1 | cut -d: -f2)" -ge 2 ]`],
        ["Deployment has 2 replicas and tag 1.27-alpine", R`kubectl -n helm-apps get deploy -l app.kubernetes.io/instance=web -o jsonpath='{.items[0].spec.replicas} {.items[0].spec.template.spec.containers[0].image}' | grep -q "^2 .*:1.27-alpine$"`],
        ["web-history.txt has the history", R`grep -q REVISION /opt/course/web-history.txt`]
      ],
      solution: R`helm install web /opt/course/webchart -n helm-apps --set replicaCount=2
helm upgrade web /opt/course/webchart -n helm-apps --reuse-values --set image.tag=1.27-alpine
helm history web -n helm-apps > /opt/course/web-history.txt`
    },
    {
      id: "ckad-kustomize", d: "deploy", pts: 5, env: "any", title: "Patch a deployment with Kustomize",
      task: `<p>Kustomize files for an app are in <code>/opt/course/kapp</code>. Without editing <code>deployment.yaml</code>, change <code>kustomization.yaml</code> so the app is deployed to namespace <code>kapp</code>, its image is <code>nginx:1.27-alpine</code>, and the container gets a memory limit of <code>128Mi</code> (use a patch). Apply it.</p>`,
      setup: R`ns kapp; mkdir -p /opt/course/kapp
cat > /opt/course/kapp/deployment.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata: {name: kapp}
spec:
  replicas: 1
  selector: {matchLabels: {app: kapp}}
  template:
    metadata: {labels: {app: kapp}}
    spec:
      containers:
      - {name: app, image: nginx:1.25-alpine}
EOF
printf 'resources:\n- deployment.yaml\n' > /opt/course/kapp/kustomization.yaml`,
      ns: ["kapp"],
      checks: [
        ["Deployment kapp runs nginx:1.27-alpine in kapp, with deployment.yaml unchanged", R`[ "$(kubectl -n kapp get deploy kapp -o jsonpath='{.spec.template.spec.containers[0].image}')" = nginx:1.27-alpine ] && grep -q "nginx:1.25-alpine" /opt/course/kapp/deployment.yaml`],
        ["Memory limit is 128Mi", R`[ "$(kubectl -n kapp get deploy kapp -o jsonpath='{.spec.template.spec.containers[0].resources.limits.memory}')" = 128Mi ]`]
      ],
      solution: R`cat > /opt/course/kapp/kustomization.yaml <<'EOF'
resources:
- deployment.yaml
namespace: kapp
images:
- name: nginx
  newTag: 1.27-alpine
patches:
- target: {kind: Deployment, name: kapp}
  patch: |-
    - op: add
      path: /spec/template/spec/containers/0/resources
      value: {limits: {memory: 128Mi}}
EOF
kubectl apply -k /opt/course/kapp`
    },
    {
      id: "ckad-bluegreen", d: "deploy", pts: 5, env: "any", title: "Blue/green switch",
      task: `<p>In namespace <code>bg</code>, Service <code>payments</code> sends traffic to Deployment <code>payments-blue</code>. Deployment <code>payments-green</code> runs the new version and is ready.</p>
<p>Switch all traffic to green by changing <b>only the Service</b>, then scale <code>payments-blue</code> to <b>0</b>.</p>`,
      setup: R`ns bg
for c in blue green; do
kubectl apply -f - >/dev/null <<EOF
apiVersion: apps/v1
kind: Deployment
metadata: {name: payments-$c, namespace: bg}
spec:
  replicas: 2
  selector: {matchLabels: {app: payments, color: $c}}
  template:
    metadata: {labels: {app: payments, color: $c}}
    spec:
      containers:
      - {name: nginx, image: nginx:1.27-alpine}
EOF
done
kubectl -n bg apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Service
metadata: {name: payments}
spec:
  selector: {app: payments, color: blue}
  ports: [{port: 80, targetPort: 80}]
EOF`,
      ns: ["bg"],
      checks: [
        ["Service selects color=green", R`[ "$(kubectl -n bg get svc payments -o jsonpath='{.spec.selector.color}')" = green ]`],
        ["payments-blue scaled to 0 while payments-green still runs", R`[ "$(kubectl -n bg get deploy payments-blue -o jsonpath='{.spec.replicas}')" = 0 ] && [ "$(kubectl -n bg get deploy payments-green -o jsonpath='{.spec.replicas}')" -ge 1 ]`]
      ],
      solution: R`kubectl -n bg get pods --show-labels
kubectl -n bg patch svc payments -p '{"spec":{"selector":{"app":"payments","color":"green"}}}'
kubectl -n bg scale deploy payments-blue --replicas=0`
    },

    /* ---------------- Application Observability and Maintenance ---------------- */
    {
      id: "ckad-probes", d: "obs", pts: 6, env: "any", title: "Add liveness and readiness probes",
      task: `<p>Add probes to the container of Deployment <code>catalog</code> in namespace <code>probes</code>:</p>
<ul><li>Readiness: HTTP GET <code>/ready</code> on port <code>8080</code>, starting after <b>5</b> seconds, every <b>10</b> seconds.</li>
<li>Liveness: TCP socket on port <code>8080</code>, starting after <b>15</b> seconds, failing after <b>3</b> failures.</li></ul>`,
      setup: R`ns probes; kubectl -n probes create deployment catalog --image=registry.k8s.io/e2e-test-images/agnhost:2.53 --dry-run=client -o yaml -- /agnhost netexec --http-port=8080 | kubectl apply -f - >/dev/null`,
      ns: ["probes"],
      checks: [
        ["Readiness: GET /ready on 8080", R`[ "$(kubectl -n probes get deploy catalog -o jsonpath='{.spec.template.spec.containers[0].readinessProbe.httpGet.path}:{.spec.template.spec.containers[0].readinessProbe.httpGet.port}')" = /ready:8080 ]`],
        ["Readiness timing 5s delay, 10s period", R`[ "$(kubectl -n probes get deploy catalog -o jsonpath='{.spec.template.spec.containers[0].readinessProbe.initialDelaySeconds}/{.spec.template.spec.containers[0].readinessProbe.periodSeconds}')" = 5/10 ]`],
        ["Liveness: TCP 8080, 15s delay, 3 failures", R`[ "$(kubectl -n probes get deploy catalog -o jsonpath='{.spec.template.spec.containers[0].livenessProbe.tcpSocket.port}/{.spec.template.spec.containers[0].livenessProbe.initialDelaySeconds}/{.spec.template.spec.containers[0].livenessProbe.failureThreshold}')" = 8080/15/3 ]`]
      ],
      solution: R`kubectl -n probes edit deploy catalog
# in the container:
        readinessProbe:
          httpGet: {path: /ready, port: 8080}
          initialDelaySeconds: 5
          periodSeconds: 10
        livenessProbe:
          tcpSocket: {port: 8080}
          initialDelaySeconds: 15
          failureThreshold: 3`
    },
    {
      id: "ckad-crash", d: "obs", pts: 5, env: "any", title: "Debug a crashing pod",
      task: `<p>Pod <code>quote</code> in namespace <code>debug</code> is in <code>CrashLoopBackOff</code>. Write the log of the <b>previous</b> (crashed) container instance to <code>/opt/course/quote-crash.log</code>, then fix the pod. The app expects its config file at <code>/config/quote.conf</code>, which comes from ConfigMap <code>quote-config</code>.</p>`,
      setup: R`ns debug; mkdir -p /opt/course
kubectl -n debug create configmap quote-config --from-literal=quote.conf="text=Keep it simple" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Pod
metadata: {name: quote, namespace: debug}
spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "cat /config/quote.conf || { echo 'missing /config/quote.conf'; exit 1; }; sleep 3600"]
    volumeMounts:
    - {name: cfg, mountPath: /etc/config}
  volumes:
  - name: cfg
    configMap: {name: quote-config}
EOF`,
      ns: ["debug"],
      checks: [
        ["Crash log saved", R`grep -q "missing /config/quote.conf" /opt/course/quote-crash.log`],
        ["ConfigMap mounted at /config", R`[ "$(kubectl -n debug get pod quote -o jsonpath='{.spec.containers[0].volumeMounts[0].mountPath}')" = /config ]`],
        ["Pod is Running", R`[ "$(kubectl -n debug get pod quote -o jsonpath='{.status.phase}')" = Running ]`]
      ],
      solution: R`kubectl -n debug logs quote --previous > /opt/course/quote-crash.log
kubectl -n debug get pod quote -o yaml > quote.yaml
sed -i 's#mountPath: /etc/config#mountPath: /config#' quote.yaml
kubectl replace --force -f quote.yaml`
    },
    {
      id: "ckad-deprecated", d: "obs", pts: 5, env: "any", title: "Fix a manifest that uses removed APIs",
      task: `<p>The manifest <code>/opt/course/old-app.yaml</code> no longer applies because it uses API versions that were removed. Update it in place to current API versions (and any fields those versions require), then apply it.</p>`,
      setup: R`ns legacy-api; mkdir -p /opt/course
cat > /opt/course/old-app.yaml <<'EOF'
apiVersion: extensions/v1beta1
kind: Deployment
metadata: {name: old-app, namespace: legacy-api}
spec:
  replicas: 2
  template:
    metadata: {labels: {app: old-app}}
    spec:
      containers:
      - {name: app, image: nginx:1.27-alpine}
---
apiVersion: policy/v1beta1
kind: PodDisruptionBudget
metadata: {name: old-app, namespace: legacy-api}
spec:
  minAvailable: 1
  selector: {matchLabels: {app: old-app}}
EOF`,
      ns: ["legacy-api"],
      checks: [
        ["File uses apps/v1 and policy/v1", R`grep -q "apiVersion: apps/v1" /opt/course/old-app.yaml && grep -q "apiVersion: policy/v1$" /opt/course/old-app.yaml`],
        ["Deployment old-app exists with a selector", R`[ "$(kubectl -n legacy-api get deploy old-app -o jsonpath='{.spec.selector.matchLabels.app}')" = old-app ]`],
        ["PDB old-app exists", R`kubectl -n legacy-api get pdb old-app >/dev/null`]
      ],
      solution: R`kubectl apply -f /opt/course/old-app.yaml      # no matches for kind ... in version ...
kubectl api-resources | grep -E "deployments|poddisruptionbudgets"
# Deployment: apps/v1 needs spec.selector
sed -i 's#extensions/v1beta1#apps/v1#; s#policy/v1beta1#policy/v1#' /opt/course/old-app.yaml
# add under the Deployment's spec:
#   selector: {matchLabels: {app: old-app}}
kubectl apply -f /opt/course/old-app.yaml`
    },
    {
      id: "ckad-notready", d: "obs", pts: 4, env: "any", title: "Find the pod that isn't ready",
      task: `<p>One pod in namespace <code>saturn</code> is running but not ready, so it gets no traffic. Write its name to <code>/opt/course/not-ready.txt</code>, and write the reason its readiness probe fails (the probe's event message) to <code>/opt/course/not-ready-reason.txt</code>.</p>`,
      setup: R`ns saturn; mkdir -p /opt/course
for i in 1 2 3; do
  if [ $i = 2 ]; then path=/healthz-wrong; else path=/; fi
  kubectl apply -f - >/dev/null <<EOF
apiVersion: v1
kind: Pod
metadata: {name: saturn-web-$i, namespace: saturn, labels: {app: saturn-web}}
spec:
  containers:
  - name: web
    image: nginx:1.27-alpine
    readinessProbe:
      httpGet: {path: $path, port: 80}
      periodSeconds: 5
EOF
done`,
      ns: ["saturn"],
      checks: [
        ["not-ready.txt names saturn-web-2", R`grep -qx "saturn-web-2" /opt/course/not-ready.txt`],
        ["Reason mentions the failing probe", R`grep -qiE "readiness|404|probe" /opt/course/not-ready-reason.txt`]
      ],
      solution: R`kubectl -n saturn get pods          # READY 0/1 on saturn-web-2
echo saturn-web-2 > /opt/course/not-ready.txt
kubectl -n saturn describe pod saturn-web-2 | grep -i readiness | tail -1 > /opt/course/not-ready-reason.txt
# Readiness probe failed: HTTP probe failed with statuscode: 404`
    },
    {
      id: "ckad-logs-multi", d: "obs", pts: 4, env: "any", title: "Logs from one container of many",
      task: `<p>Deployment <code>ingest</code> in namespace <code>pluto</code> runs pods with two containers. Write the last <b>20</b> log lines of container <code>parser</code> from <b>one</b> of its pods to <code>/opt/course/parser.log</code>, and write the names of all containers in the pod template, separated by spaces, to <code>/opt/course/ingest-containers.txt</code>.</p>`,
      setup: R`ns pluto; mkdir -p /opt/course
cat <<'EOF' | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: {name: ingest, namespace: pluto}
spec:
  replicas: 1
  selector: {matchLabels: {app: ingest}}
  template:
    metadata: {labels: {app: ingest}}
    spec:
      containers:
      - name: reader
        image: busybox:1.36
        command: ["sh", "-c", "while true; do echo reader tick; sleep 2; done"]
      - name: parser
        image: busybox:1.36
        command: ["sh", "-c", "i=0; while true; do i=$((i+1)); echo parsed record $i; sleep 1; done"]
EOF`,
      ns: ["pluto"],
      checks: [
        ["parser.log has parser lines only", R`grep -q "parsed record" /opt/course/parser.log && ! grep -q "reader tick" /opt/course/parser.log`],
        ["parser.log has at most 20 lines", R`[ "$(wc -l < /opt/course/parser.log)" -le 20 ]`],
        ["Container names listed", R`grep -q "reader" /opt/course/ingest-containers.txt && grep -q "parser" /opt/course/ingest-containers.txt`]
      ],
      solution: R`kubectl -n pluto logs deploy/ingest -c parser --tail=20 > /opt/course/parser.log
kubectl -n pluto get deploy ingest -o jsonpath='{.spec.template.spec.containers[*].name}' > /opt/course/ingest-containers.txt`
    },

    /* ---------------- Application Environment, Configuration and Security ---------------- */
    {
      id: "ckad-configmap", d: "env", pts: 5, env: "any", title: "ConfigMap as environment and file",
      task: `<p>In namespace <code>venus</code>:</p>
<ol><li>Create a ConfigMap <code>web-config</code> from the file <code>/opt/course/web.conf</code> (key <code>web.conf</code>) and the literal <code>LOG_LEVEL=debug</code>.</li>
<li>Create a pod <code>venus-web</code> (image <code>nginx:1.27-alpine</code>) that gets <b>all</b> keys of the ConfigMap that are valid variable names as environment variables, and mounts only the key <code>web.conf</code> as the file <code>/etc/web/web.conf</code>.</li></ol>`,
      setup: R`ns venus; mkdir -p /opt/course; printf 'listen=8080\nworkers=4\n' > /opt/course/web.conf`,
      ns: ["venus"],
      checks: [
        ["web-config has web.conf and LOG_LEVEL", R`kubectl -n venus get cm web-config -o jsonpath='{.data.web\.conf}' | grep -q workers=4 && [ "$(kubectl -n venus get cm web-config -o jsonpath='{.data.LOG_LEVEL}')" = debug ]`],
        ["Pod uses envFrom web-config", R`[ "$(kubectl -n venus get pod venus-web -o jsonpath='{.spec.containers[0].envFrom[0].configMapRef.name}')" = web-config ]`],
        ["Only web.conf is mounted, at /etc/web", R`v=$(kubectl -n venus get pod venus-web -o jsonpath='{.spec.volumes[?(@.configMap.name=="web-config")].name}'); kubectl -n venus get pod venus-web -o jsonpath="{.spec.volumes[?(@.name==\"$v\")].configMap.items[*].key}" | grep -qx web.conf && kubectl -n venus get pod venus-web -o jsonpath="{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].mountPath}" | grep -qx /etc/web`]
      ],
      solution: R`kubectl -n venus create configmap web-config --from-file=/opt/course/web.conf --from-literal=LOG_LEVEL=debug
cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata: {name: venus-web, namespace: venus}
spec:
  containers:
  - name: web
    image: nginx:1.27-alpine
    envFrom:
    - configMapRef: {name: web-config}     # web.conf is skipped: not a valid variable name
    volumeMounts:
    - {name: cfg, mountPath: /etc/web}
  volumes:
  - name: cfg
    configMap:
      name: web-config
      items:
      - {key: web.conf, path: web.conf}
EOF`
    },
    {
      id: "ckad-secret", d: "env", pts: 5, env: "any", title: "Use a Secret safely",
      task: `<p>In namespace <code>vault</code>, create a Secret <code>api-key</code> with key <code>token</code> and value <code>t0k3n-123</code>. Create a pod <code>client</code> (image <code>busybox:1.36</code>, command <code>sleep 3600</code>) that mounts the Secret <b>read-only</b> at <code>/run/secrets/api</code> with file mode <code>0400</code>, and exposes the token as environment variable <code>API_TOKEN</code>.</p>`,
      setup: R`ns vault`,
      ns: ["vault"],
      checks: [
        ["Secret api-key token is t0k3n-123", R`[ "$(kubectl -n vault get secret api-key -o jsonpath='{.data.token}' | base64 -d)" = t0k3n-123 ]`],
        ["Mounted read-only at /run/secrets/api", R`v=$(kubectl -n vault get pod client -o jsonpath='{.spec.volumes[?(@.secret.secretName=="api-key")].name}'); [ "$(kubectl -n vault get pod client -o jsonpath="{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].mountPath}/{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].readOnly}")" = /run/secrets/api/true ]`],
        ["defaultMode 0400 (256)", R`[ "$(kubectl -n vault get pod client -o jsonpath='{.spec.volumes[?(@.secret.secretName=="api-key")].secret.defaultMode}')" = 256 ]`],
        ["API_TOKEN from api-key/token", R`[ "$(kubectl -n vault get pod client -o jsonpath='{.spec.containers[0].env[?(@.name=="API_TOKEN")].valueFrom.secretKeyRef.key}')" = token ]`]
      ],
      solution: R`kubectl -n vault create secret generic api-key --from-literal=token=t0k3n-123
cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata: {name: client, namespace: vault}
spec:
  containers:
  - name: client
    image: busybox:1.36
    command: ["sleep", "3600"]
    env:
    - name: API_TOKEN
      valueFrom: {secretKeyRef: {name: api-key, key: token}}
    volumeMounts:
    - {name: key, mountPath: /run/secrets/api, readOnly: true}
  volumes:
  - name: key
    secret: {secretName: api-key, defaultMode: 0400}
EOF`
    },
    {
      id: "ckad-securitycontext", d: "env", pts: 6, env: "any", title: "Lock down a container",
      task: `<p>Change Deployment <code>hardened</code> in namespace <code>secure</code> so that:</p>
<ul><li>all its pods run as user <code>1000</code> and group <code>3000</code> (pod level);</li>
<li>the container <code>app</code> can't escalate privileges, has a read-only root filesystem and drops <b>all</b> capabilities.</li></ul>`,
      setup: R`ns secure; kubectl -n secure create deployment hardened --image=busybox:1.36 --dry-run=client -o yaml -- sleep 3600 | sed 's/name: busybox/name: app/' | kubectl apply -f - >/dev/null`,
      ns: ["secure"],
      checks: [
        ["Pod runAsUser 1000, runAsGroup 3000", R`[ "$(kubectl -n secure get deploy hardened -o jsonpath='{.spec.template.spec.securityContext.runAsUser}/{.spec.template.spec.securityContext.runAsGroup}')" = 1000/3000 ]`],
        ["allowPrivilegeEscalation false", R`[ "$(kubectl -n secure get deploy hardened -o jsonpath='{.spec.template.spec.containers[?(@.name=="app")].securityContext.allowPrivilegeEscalation}')" = false ]`],
        ["readOnlyRootFilesystem true", R`[ "$(kubectl -n secure get deploy hardened -o jsonpath='{.spec.template.spec.containers[?(@.name=="app")].securityContext.readOnlyRootFilesystem}')" = true ]`],
        ["Capabilities drop ALL", R`kubectl -n secure get deploy hardened -o jsonpath='{.spec.template.spec.containers[?(@.name=="app")].securityContext.capabilities.drop}' | grep -q ALL`]
      ],
      solution: R`kubectl -n secure edit deploy hardened
    spec:
      securityContext:
        runAsUser: 1000
        runAsGroup: 3000
      containers:
      - name: app
        securityContext:
          allowPrivilegeEscalation: false
          readOnlyRootFilesystem: true
          capabilities:
            drop: ["ALL"]`
    },
    {
      id: "ckad-serviceaccount", d: "env", pts: 6, env: "any", title: "ServiceAccount with limited API access",
      task: `<p>In namespace <code>jupiter</code>:</p>
<ol><li>Create a ServiceAccount <code>pod-watcher</code>.</li>
<li>Give it permission to <code>get</code>, <code>list</code> and <code>watch</code> pods in <code>jupiter</code> only (Role <code>pod-watcher</code>, RoleBinding <code>pod-watcher</code>).</li>
<li>Make Deployment <code>dashboard</code> run with this ServiceAccount.</li></ol>`,
      setup: R`ns jupiter; kubectl -n jupiter create deployment dashboard --image=nginx:1.27-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["jupiter"],
      checks: [
        ["pod-watcher can list and watch pods in jupiter", R`[ "$(kubectl auth can-i list pods -n jupiter --as=system:serviceaccount:jupiter:pod-watcher)" = yes ] && [ "$(kubectl auth can-i watch pods -n jupiter --as=system:serviceaccount:jupiter:pod-watcher)" = yes ]`],
        ["pod-watcher can get pods but not delete them", R`[ "$(kubectl auth can-i get pods -n jupiter --as=system:serviceaccount:jupiter:pod-watcher)" = yes ] && [ "$(kubectl auth can-i delete pods -n jupiter --as=system:serviceaccount:jupiter:pod-watcher)" = no ]`],
        ["dashboard uses pod-watcher", R`[ "$(kubectl -n jupiter get deploy dashboard -o jsonpath='{.spec.template.spec.serviceAccountName}')" = pod-watcher ]`]
      ],
      solution: R`kubectl -n jupiter create serviceaccount pod-watcher
kubectl -n jupiter create role pod-watcher --verb=get,list,watch --resource=pods
kubectl -n jupiter create rolebinding pod-watcher --role=pod-watcher --serviceaccount=jupiter:pod-watcher
kubectl -n jupiter set serviceaccount deploy dashboard pod-watcher`
    },
    {
      id: "ckad-quota", d: "env", pts: 6, env: "any", title: "Work within a ResourceQuota",
      task: `<p>Namespace <code>quota</code> has a ResourceQuota and a LimitRange. Create a pod <code>sized</code> (image <code>nginx:1.27-alpine</code>) whose CPU and memory <b>limits are half</b> of the LimitRange's maximum for containers, and whose requests equal its limits. Write the quota's hard limits for <code>pods</code> to <code>/opt/course/quota-pods.txt</code>.</p>`,
      setup: R`ns quota; mkdir -p /opt/course
kubectl -n quota apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: ResourceQuota
metadata: {name: team-quota}
spec:
  hard: {pods: "6", requests.cpu: "2", limits.memory: 2Gi}
---
apiVersion: v1
kind: LimitRange
metadata: {name: team-limits}
spec:
  limits:
  - type: Container
    max: {cpu: 800m, memory: 512Mi}
    default: {cpu: 200m, memory: 128Mi}
    defaultRequest: {cpu: 100m, memory: 64Mi}
EOF`,
      ns: ["quota"],
      checks: [
        ["Limits are cpu 400m, memory 256Mi", R`[ "$(kubectl -n quota get pod sized -o jsonpath='{.spec.containers[0].resources.limits.cpu}/{.spec.containers[0].resources.limits.memory}')" = 400m/256Mi ]`],
        ["Requests equal limits", R`[ "$(kubectl -n quota get pod sized -o jsonpath='{.spec.containers[0].resources.requests.cpu}/{.spec.containers[0].resources.requests.memory}')" = 400m/256Mi ]`],
        ["quota-pods.txt says 6", R`grep -qw 6 /opt/course/quota-pods.txt`]
      ],
      solution: R`kubectl -n quota describe limitrange team-limits        # max cpu 800m, memory 512Mi
kubectl -n quota run sized --image=nginx:1.27-alpine --dry-run=client -o yaml > sized.yaml
# add to the container:
#   resources:
#     requests: {cpu: 400m, memory: 256Mi}
#     limits:   {cpu: 400m, memory: 256Mi}
kubectl apply -f sized.yaml
kubectl -n quota get resourcequota team-quota -o jsonpath='{.spec.hard.pods}' > /opt/course/quota-pods.txt`
    },
    {
      id: "ckad-crd", d: "env", pts: 5, env: "any", title: "Use a custom resource",
      task: `<p>An operator installed the CRD <code>databases.stable.example.com</code>. In namespace <code>crd-app</code>, create a <code>Database</code> named <code>orders-db</code> with engine <code>postgres</code>, version <code>16</code> and <code>3</code> replicas. Use <code>kubectl explain</code> to find the field names.</p>`,
      setup: R`ns crd-app
cat <<'EOF' | kubectl apply -f - >/dev/null
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata: {name: databases.stable.example.com}
spec:
  group: stable.example.com
  scope: Namespaced
  names: {plural: databases, singular: database, kind: Database, shortNames: [db]}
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
            required: [engine]
            properties:
              engine: {type: string, enum: [postgres, mysql]}
              engineVersion: {type: string}
              replicas: {type: integer, minimum: 1}
EOF`,
      ns: ["crd-app"],
      cleanup: R`kubectl delete crd databases.stable.example.com --ignore-not-found`,
      checks: [
        ["orders-db engine postgres", R`[ "$(kubectl -n crd-app get database orders-db -o jsonpath='{.spec.engine}')" = postgres ]`],
        ["engineVersion 16 and 3 replicas", R`[ "$(kubectl -n crd-app get database orders-db -o jsonpath='{.spec.engineVersion}/{.spec.replicas}')" = 16/3 ]`]
      ],
      solution: R`kubectl explain database.spec
cat <<'EOF' | kubectl apply -f -
apiVersion: stable.example.com/v1
kind: Database
metadata: {name: orders-db, namespace: crd-app}
spec:
  engine: postgres
  engineVersion: "16"
  replicas: 3
EOF`
    },

    /* ---------------- Services and Networking ---------------- */
    {
      id: "ckad-svc-fix", d: "net", pts: 5, env: "any", title: "Fix a Service that doesn't route",
      task: `<p>Service <code>inventory</code> in namespace <code>mercury</code> should send traffic on port <code>80</code> to the <code>inventory</code> pods, which listen on port <code>9090</code>. Requests time out. Fix the Service.</p>`,
      setup: R`ns mercury
kubectl -n mercury create deployment inventory --image=registry.k8s.io/e2e-test-images/agnhost:2.53 --dry-run=client -o yaml -- /agnhost netexec --http-port=9090 | kubectl apply -f - >/dev/null
kubectl -n mercury apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Service
metadata: {name: inventory}
spec:
  selector: {app: inventory}
  ports: [{port: 80, targetPort: 8080}]
EOF`,
      ns: ["mercury"],
      checks: [
        ["Port 80 targets 9090", R`[ "$(kubectl -n mercury get svc inventory -o jsonpath='{.spec.ports[0].port}/{.spec.ports[0].targetPort}')" = 80/9090 ]`],
        ["Service has endpoints on 9090", R`kubectl -n mercury get endpointslices -l kubernetes.io/service-name=inventory -o jsonpath='{.items[*].ports[*].port}' | grep -qw 9090`]
      ],
      solution: R`kubectl -n mercury describe svc inventory      # TargetPort 8080
kubectl -n mercury patch svc inventory -p '{"spec":{"ports":[{"port":80,"targetPort":9090}]}}'
kubectl run tmp-inv --rm -i --restart=Never --image=busybox:1.36 -- wget -qO- -T2 inventory.mercury/hostname`
    },
    {
      id: "ckad-netpol-labels", d: "net", pts: 6, env: "any", title: "Make traffic allowed by existing NetworkPolicies",
      task: `<p>In namespace <code>netshop</code>, NetworkPolicies already control traffic. Pod <code>web</code> must be able to reach pod <code>db</code> on port 5432, and <code>db</code> must accept that traffic. <b>Don't change or create any NetworkPolicy</b>: change the pods' labels so the existing policies allow it.</p>`,
      setup: R`ns netshop
kubectl -n netshop run web --image=nginx:1.27-alpine --labels=app=web >/dev/null 2>&1 || true
kubectl -n netshop run db --image=nginx:1.27-alpine --labels=app=db >/dev/null 2>&1 || true
kubectl -n netshop apply -f - >/dev/null <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: default-deny}
spec: {podSelector: {}, policyTypes: [Ingress, Egress]}
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: db-ingress}
spec:
  podSelector: {matchLabels: {role: db}}
  policyTypes: [Ingress]
  ingress:
  - from: [{podSelector: {matchLabels: {db-access: "true"}}}]
    ports: [{port: 5432}]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: web-egress}
spec:
  podSelector: {matchLabels: {db-access: "true"}}
  policyTypes: [Egress]
  egress:
  - to: [{podSelector: {matchLabels: {role: db}}}]
    ports: [{port: 5432}]
  - ports: [{port: 53, protocol: UDP}, {port: 53, protocol: TCP}]
EOF`,
      ns: ["netshop"],
      checks: [
        ["web has label db-access=true", R`[ "$(kubectl -n netshop get pod web -o jsonpath='{.metadata.labels.db-access}')" = true ]`],
        ["db has label role=db, and the 3 policies are unchanged", R`[ "$(kubectl -n netshop get pod db -o jsonpath='{.metadata.labels.role}')" = db ] && [ "$(kubectl -n netshop get netpol --no-headers | wc -l)" = 3 ]`]
      ],
      solution: R`kubectl -n netshop get netpol -o yaml | less
kubectl -n netshop label pod web db-access=true
kubectl -n netshop label pod db role=db`
    },
    {
      id: "ckad-ingress", d: "net", pts: 5, env: "any", title: "Ingress for two services",
      task: `<p>In namespace <code>ingress-app</code>, create an Ingress <code>app-ingress</code> (ingress class <code>nginx</code>) that, for host <code>app.example.com</code>, sends <code>/shop</code> to Service <code>shop</code> port <code>80</code> and <code>/cart</code> to Service <code>cart</code> port <code>8080</code>. Both paths are of type <code>Prefix</code>.</p>`,
      setup: R`ns ingress-app; kubectl -n ingress-app create service clusterip shop --tcp=80:80 --dry-run=client -o yaml | kubectl apply -f - >/dev/null; kubectl -n ingress-app create service clusterip cart --tcp=8080:8080 --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["ingress-app"],
      checks: [
        ["Class nginx, host app.example.com", R`[ "$(kubectl -n ingress-app get ing app-ingress -o jsonpath='{.spec.ingressClassName}/{.spec.rules[0].host}')" = nginx/app.example.com ]`],
        ["/shop to shop:80 (Prefix)", R`[ "$(kubectl -n ingress-app get ing app-ingress -o jsonpath='{.spec.rules[0].http.paths[?(@.path=="/shop")].backend.service.name}:{.spec.rules[0].http.paths[?(@.path=="/shop")].backend.service.port.number}:{.spec.rules[0].http.paths[?(@.path=="/shop")].pathType}')" = shop:80:Prefix ]`],
        ["/cart to cart:8080 (Prefix)", R`[ "$(kubectl -n ingress-app get ing app-ingress -o jsonpath='{.spec.rules[0].http.paths[?(@.path=="/cart")].backend.service.name}:{.spec.rules[0].http.paths[?(@.path=="/cart")].backend.service.port.number}:{.spec.rules[0].http.paths[?(@.path=="/cart")].pathType}')" = cart:8080:Prefix ]`]
      ],
      solution: R`kubectl -n ingress-app create ingress app-ingress --class=nginx \
  --rule="app.example.com/shop*=shop:80" \
  --rule="app.example.com/cart*=cart:8080"`
    },
    {
      id: "ckad-expose", d: "net", pts: 4, env: "any", title: "Expose a pod and test it",
      task: `<p>Create a pod <code>echo</code> in namespace <code>earth</code> (image <code>registry.k8s.io/e2e-test-images/agnhost:2.53</code>, args <code>netexec --http-port=8080</code>) with label <code>app=echo</code>. Expose it with a ClusterIP Service <code>echo</code> on port <code>80</code>. From a temporary pod, fetch <code>http://echo.earth/hostname</code> and save the response to <code>/opt/course/echo.txt</code>.</p>`,
      setup: R`ns earth; mkdir -p /opt/course`,
      ns: ["earth"],
      checks: [
        ["Service echo port 80 to 8080", R`[ "$(kubectl -n earth get svc echo -o jsonpath='{.spec.ports[0].port}/{.spec.ports[0].targetPort}')" = 80/8080 ]`],
        ["Service selects app=echo", R`[ "$(kubectl -n earth get svc echo -o jsonpath='{.spec.selector.app}')" = echo ]`],
        ["echo.txt has the pod's hostname", R`grep -q echo /opt/course/echo.txt`]
      ],
      solution: R`kubectl -n earth run echo --image=registry.k8s.io/e2e-test-images/agnhost:2.53 --labels=app=echo -- netexec --http-port=8080
kubectl -n earth expose pod echo --port=80 --target-port=8080
kubectl run tmp-echo --rm -i --restart=Never --image=busybox:1.36 -- wget -qO- http://echo.earth/hostname > /opt/course/echo.txt
cat /opt/course/echo.txt     # echo (may include "pod default/tmp-echo deleted"; that's fine)`
    }
  ];
})();
