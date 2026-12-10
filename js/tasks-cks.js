/* CKS practical exam task bank. Same format as tasks-cka.js. */
(function () {
  const R = String.raw;
  window.EXAM_TASKS = window.EXAM_TASKS || {};
  window.EXAM_TASKS.cks = [
    /* ---------------- Cluster Setup ---------------- */
    {
      id: "cks-default-deny", d: "setup", pts: 6, env: "any", title: "Default deny with DNS allowed",
      task: `<p>In namespace <code>locked</code>, create a NetworkPolicy <code>default-deny</code> that denies <b>all</b> ingress and egress traffic for every pod, except egress to port <b>53</b> (UDP and TCP) so DNS keeps working.</p>`,
      setup: R`ns locked`,
      ns: ["locked"],
      checks: [
        ["Selects all pods and has no ingress rules", R`[ "$(kubectl -n locked get netpol default-deny -o jsonpath='{.spec.podSelector}')" = "{}" ] && [ -z "$(kubectl -n locked get netpol default-deny -o jsonpath='{.spec.ingress}')" ]`],
        ["Both Ingress and Egress types", R`t=$(kubectl -n locked get netpol default-deny -o jsonpath='{.spec.policyTypes}'); echo "$t" | grep -q Ingress && echo "$t" | grep -q Egress`],
        ["Egress allows only port 53 UDP and TCP", R`p=$(kubectl -n locked get netpol default-deny -o jsonpath='{range .spec.egress[*].ports[*]}{.port}/{.protocol} {end}'); echo "$p" | grep -q "53/UDP" && echo "$p" | grep -q "53/TCP" && ! echo "$p" | grep -vq "53/"`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: default-deny, namespace: locked}
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
  egress:
  - ports:
    - {port: 53, protocol: UDP}
    - {port: 53, protocol: TCP}
EOF`
    },
    {
      id: "cks-metadata", d: "setup", pts: 5, env: "any", title: "Block the cloud metadata endpoint",
      task: `<p>Pods in namespace <code>cloud</code> must not reach the cloud metadata service at <code>169.254.169.254</code>, but may reach every other address. Create a NetworkPolicy <code>deny-metadata</code> that does this for all pods in the namespace.</p>`,
      setup: R`ns cloud`,
      ns: ["cloud"],
      checks: [
        ["Selects all pods, Egress only", R`[ "$(kubectl -n cloud get netpol deny-metadata -o jsonpath='{.spec.podSelector}/{.spec.policyTypes}')" = '{}/["Egress"]' ]`],
        ["Allows 0.0.0.0/0", R`[ "$(kubectl -n cloud get netpol deny-metadata -o jsonpath='{.spec.egress[0].to[0].ipBlock.cidr}')" = 0.0.0.0/0 ]`],
        ["Except 169.254.169.254/32", R`kubectl -n cloud get netpol deny-metadata -o jsonpath='{.spec.egress[0].to[0].ipBlock.except}' | grep -q "169.254.169.254/32"`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: deny-metadata, namespace: cloud}
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except: [169.254.169.254/32]
EOF`
    },
    {
      id: "cks-ingress-tls", d: "setup", pts: 6, env: "any", title: "Secure an Ingress with TLS",
      task: `<p>A certificate and key for <code>secure.example.com</code> are in <code>/opt/course/tls/</code> (<code>tls.crt</code>, <code>tls.key</code>).</p>
<ol><li>Create a TLS Secret <code>secure-tls</code> from them in namespace <code>tls-app</code>.</li>
<li>Change Ingress <code>secure</code> in that namespace so it serves <code>secure.example.com</code> over HTTPS with that Secret and redirects HTTP to HTTPS (annotation <code>nginx.ingress.kubernetes.io/ssl-redirect: "true"</code>).</li></ol>`,
      setup: R`ns tls-app; mkdir -p /opt/course/tls
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=secure.example.com" -keyout /opt/course/tls/tls.key -out /opt/course/tls/tls.crt 2>/dev/null
kubectl -n tls-app create service clusterip secure --tcp=80:80 --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n tls-app create ingress secure --class=nginx --rule="secure.example.com/*=secure:80" --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["tls-app"],
      checks: [
        ["Secret secure-tls is kubernetes.io/tls", R`[ "$(kubectl -n tls-app get secret secure-tls -o jsonpath='{.type}')" = kubernetes.io/tls ]`],
        ["Ingress TLS uses secure-tls for secure.example.com", R`[ "$(kubectl -n tls-app get ing secure -o jsonpath='{.spec.tls[0].secretName}/{.spec.tls[0].hosts[0]}')" = secure-tls/secure.example.com ]`],
        ["ssl-redirect annotation is true", R`[ "$(kubectl -n tls-app get ing secure -o jsonpath='{.metadata.annotations.nginx\.ingress\.kubernetes\.io/ssl-redirect}')" = true ]`]
      ],
      solution: R`kubectl -n tls-app create secret tls secure-tls --cert=/opt/course/tls/tls.crt --key=/opt/course/tls/tls.key
kubectl -n tls-app annotate ingress secure nginx.ingress.kubernetes.io/ssl-redirect="true"
kubectl -n tls-app patch ingress secure --type=merge -p '{"spec":{"tls":[{"hosts":["secure.example.com"],"secretName":"secure-tls"}]}}'`
    },
    {
      id: "cks-kube-bench", d: "setup", pts: 7, env: "node", title: "Fix CIS benchmark findings",
      task: `<p>A CIS benchmark run on the control plane reported these failures. Fix them all:</p>
<ul><li><b>1.2.x</b> API server: <code>--profiling</code> should be <code>false</code>.</li>
<li><b>1.2.x</b> API server: <code>--authorization-mode</code> should include <code>Node</code> and <code>RBAC</code>.</li>
<li><b>4.2.1</b> kubelet: anonymous authentication should be disabled.</li>
<li><b>4.2.2</b> kubelet: authorization mode should be <code>Webhook</code>.</li></ul>
<p class="muted small">Tip: <code>kube-bench run --targets master,node</code> shows the checks if kube-bench is installed.</p>`,
      checks: [
        ["API server --profiling=false", R`grep -q -- "--profiling=false" /etc/kubernetes/manifests/kube-apiserver.yaml`],
        ["API server authorization-mode has Node and RBAC", R`grep -- "--authorization-mode=" /etc/kubernetes/manifests/kube-apiserver.yaml | grep -q Node && grep -- "--authorization-mode=" /etc/kubernetes/manifests/kube-apiserver.yaml | grep -q RBAC`],
        ["kubelet anonymous auth disabled", R`grep -A2 "anonymous:" /var/lib/kubelet/config.yaml | grep -q "enabled: false"`],
        ["kubelet authorization mode Webhook", R`grep -A1 "^authorization:" /var/lib/kubelet/config.yaml | grep -q "mode: Webhook"`],
        ["API server is healthy", R`[ "$(kubectl get --raw /readyz 2>/dev/null)" = ok ]`]
      ],
      solution: R`vi /etc/kubernetes/manifests/kube-apiserver.yaml
#   - --profiling=false
#   - --authorization-mode=Node,RBAC
vi /var/lib/kubelet/config.yaml
# authentication:
#   anonymous:
#     enabled: false
# authorization:
#   mode: Webhook
systemctl restart kubelet
kubectl get nodes      # wait for the API server to come back`
    },

    /* ---------------- Cluster Hardening ---------------- */
    {
      id: "cks-rbac-least", d: "hardening", pts: 6, env: "any", title: "Reduce an over-permissive Role",
      task: `<p>ServiceAccount <code>reporter</code> in namespace <code>audit-app</code> is bound to Role <code>reporter</code>, which grants far too much. Change the Role so the ServiceAccount can only <code>get</code> and <code>list</code> <code>pods</code> and <code>pods/log</code>, nothing else.</p>`,
      setup: R`ns audit-app
kubectl -n audit-app create serviceaccount reporter --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n audit-app create role reporter --verb='*' --resource='*' --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n audit-app create rolebinding reporter --role=reporter --serviceaccount=audit-app:reporter --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["audit-app"],
      checks: [
        ["Can list pods and get pods/log, but cannot delete pods", R`a=system:serviceaccount:audit-app:reporter; [ "$(kubectl auth can-i list pods -n audit-app --as=$a)" = yes ] && [ "$(kubectl auth can-i get pods --subresource=log -n audit-app --as=$a)" = yes ] && [ "$(kubectl auth can-i delete pods -n audit-app --as=$a)" = no ]`],
        ["Cannot read secrets or create deployments", R`a=system:serviceaccount:audit-app:reporter; [ "$(kubectl auth can-i get secrets -n audit-app --as=$a)" = no ] && [ "$(kubectl auth can-i create deployments.apps -n audit-app --as=$a)" = no ]`]
      ],
      solution: R`kubectl -n audit-app get role reporter -o yaml
cat <<'EOF' | kubectl apply -f -
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: reporter, namespace: audit-app}
rules:
- apiGroups: [""]
  resources: [pods, pods/log]
  verbs: [get, list]
EOF
kubectl auth can-i --list -n audit-app --as=system:serviceaccount:audit-app:reporter`
    },
    {
      id: "cks-anon-binding", d: "hardening", pts: 5, env: "any", title: "Remove dangerous cluster-admin bindings",
      task: `<p>Someone gave cluster-admin to unauthenticated or anonymous users. Find every ClusterRoleBinding that binds <code>cluster-admin</code> to the user <code>system:anonymous</code> or the group <code>system:unauthenticated</code>, write their names to <code>/opt/course/bad-bindings.txt</code> (one per line), and delete them.</p>`,
      setup: R`mkdir -p /opt/course
kubectl create clusterrolebinding debug-access --clusterrole=cluster-admin --user=system:anonymous --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl create clusterrolebinding legacy-dashboard --clusterrole=cluster-admin --group=system:unauthenticated --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl create clusterrolebinding ops-team --clusterrole=view --group=system:unauthenticated --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      cleanup: R`kubectl delete clusterrolebinding debug-access legacy-dashboard ops-team --ignore-not-found`,
      checks: [
        ["bad-bindings.txt lists both bindings", R`grep -qx debug-access /opt/course/bad-bindings.txt && grep -qx legacy-dashboard /opt/course/bad-bindings.txt`],
        ["Both bindings are deleted", R`! kubectl get clusterrolebinding debug-access >/dev/null 2>&1 && ! kubectl get clusterrolebinding legacy-dashboard >/dev/null 2>&1`],
        ["Anonymous users can no longer delete nodes", R`[ "$(printf '{"apiVersion":"authorization.k8s.io/v1","kind":"SubjectAccessReview","spec":{"user":"system:anonymous","groups":["system:unauthenticated"],"resourceAttributes":{"verb":"delete","resource":"nodes"}}}' | kubectl create -f - -o jsonpath='{.status.allowed}')" = false ]`]
      ],
      solution: R`kubectl get clusterrolebindings -o wide | grep cluster-admin | grep -E "system:anonymous|system:unauthenticated"
printf 'debug-access\nlegacy-dashboard\n' > /opt/course/bad-bindings.txt
kubectl delete clusterrolebinding debug-access legacy-dashboard
# ops-team binds "view", not cluster-admin: leave it (or review it separately)`
    },
    {
      id: "cks-sa-token", d: "hardening", pts: 5, env: "any", title: "Stop mounting API tokens",
      task: `<p>In namespace <code>tokens</code>:</p>
<ol><li>Create a ServiceAccount <code>no-api</code> that does <b>not</b> automount its API token.</li>
<li>Change Deployment <code>frontend</code> to use <code>no-api</code>, and also disable token automounting in its pod template.</li></ol>`,
      setup: R`ns tokens; kubectl -n tokens create deployment frontend --image=nginx:1.27-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["tokens"],
      checks: [
        ["no-api has automountServiceAccountToken false", R`[ "$(kubectl -n tokens get sa no-api -o jsonpath='{.automountServiceAccountToken}')" = false ]`],
        ["frontend uses no-api", R`[ "$(kubectl -n tokens get deploy frontend -o jsonpath='{.spec.template.spec.serviceAccountName}')" = no-api ]`],
        ["Pod template disables automounting", R`[ "$(kubectl -n tokens get deploy frontend -o jsonpath='{.spec.template.spec.automountServiceAccountToken}')" = false ]`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: ServiceAccount
metadata: {name: no-api, namespace: tokens}
automountServiceAccountToken: false
EOF
kubectl -n tokens patch deploy frontend -p '{"spec":{"template":{"spec":{"serviceAccountName":"no-api","automountServiceAccountToken":false}}}}'`
    },
    {
      id: "cks-noderestriction", d: "hardening", pts: 6, env: "node", title: "Enable NodeRestriction and disable anonymous API access",
      task: `<p>On the control plane, change the kube-apiserver so that:</p>
<ul><li>the <code>NodeRestriction</code> admission plugin is enabled;</li>
<li>anonymous requests are rejected (<code>--anonymous-auth=false</code>).</li></ul>
<p>Then check that a kubelet can no longer label nodes other than its own.</p>`,
      checks: [
        ["NodeRestriction is enabled", R`grep -- "--enable-admission-plugins=" /etc/kubernetes/manifests/kube-apiserver.yaml | grep -q NodeRestriction`],
        ["--anonymous-auth=false", R`grep -q -- "--anonymous-auth=false" /etc/kubernetes/manifests/kube-apiserver.yaml`],
        ["API server is healthy", R`[ "$(kubectl get --raw /readyz 2>/dev/null)" = ok ]`]
      ],
      solution: R`vi /etc/kubernetes/manifests/kube-apiserver.yaml
#   - --enable-admission-plugins=NodeRestriction
#   - --anonymous-auth=false
# wait for the API server to restart
kubectl get nodes
# on node01, as the kubelet:
ssh node01 'KUBECONFIG=/etc/kubernetes/kubelet.conf kubectl label node controlplane test=1'   # Forbidden`
    },

    /* ---------------- System Hardening ---------------- */
    {
      id: "cks-apparmor", d: "system", pts: 7, env: "node", title: "Apply an AppArmor profile",
      task: `<p>An AppArmor profile is in <code>/opt/course/apparmor/k8s-deny-write</code> on <code>node01</code>.</p>
<ol><li>Load it on <code>node01</code> in enforce mode.</li>
<li>Create a pod <code>no-write</code> in namespace <code>armor</code> (image <code>busybox:1.36</code>, command <code>sleep 3600</code>) that runs on <code>node01</code> and uses this profile via the pod's <code>securityContext.appArmorProfile</code> field.</li></ol>`,
      setup: R`ns armor
ssh -o StrictHostKeyChecking=no node01 'mkdir -p /opt/course/apparmor && cat > /opt/course/apparmor/k8s-deny-write <<EOF
#include <tunables/global>
profile k8s-deny-write flags=(attach_disconnected) {
  #include <abstractions/base>
  file,
  deny /** w,
}
EOF' 2>/dev/null || echo "Couldn't reach node01: skip the AppArmor task"`,
      ns: ["armor"],
      checks: [
        ["Profile is loaded on node01", R`ssh node01 aa-status | grep -q k8s-deny-write`],
        ["Pod uses Localhost profile k8s-deny-write", R`[ "$(kubectl -n armor get pod no-write -o jsonpath='{.spec.securityContext.appArmorProfile.type}/{.spec.securityContext.appArmorProfile.localhostProfile}{.spec.containers[0].securityContext.appArmorProfile.type}/{.spec.containers[0].securityContext.appArmorProfile.localhostProfile}' | sed 's#^/##; s#/$##')" = Localhost/k8s-deny-write ]`],
        ["Pod runs on node01", R`[ "$(kubectl -n armor get pod no-write -o jsonpath='{.spec.nodeName}')" = node01 ]`]
      ],
      solution: R`ssh node01 apparmor_parser -q /opt/course/apparmor/k8s-deny-write
ssh node01 aa-status | grep k8s-deny-write
cat <<'EOF' | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata: {name: no-write, namespace: armor}
spec:
  nodeName: node01
  securityContext:
    appArmorProfile:
      type: Localhost
      localhostProfile: k8s-deny-write
  containers:
  - name: app
    image: busybox:1.36
    command: ["sleep", "3600"]
EOF
kubectl -n armor exec no-write -- touch /tmp/x    # Permission denied`
    },
    {
      id: "cks-seccomp", d: "system", pts: 5, env: "any", title: "Seccomp for a deployment",
      task: `<p>Make every pod of Deployment <code>api</code> in namespace <code>syscalls</code> use the container runtime's default seccomp profile, set at <b>pod</b> level. Also make the container run as a non-root user (<code>runAsNonRoot: true</code>, <code>runAsUser: 101</code>).</p>`,
      setup: R`ns syscalls; kubectl -n syscalls create deployment api --image=nginxinc/nginx-unprivileged:1.27-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["syscalls"],
      checks: [
        ["Pod seccompProfile RuntimeDefault", R`[ "$(kubectl -n syscalls get deploy api -o jsonpath='{.spec.template.spec.securityContext.seccompProfile.type}')" = RuntimeDefault ]`],
        ["runAsNonRoot true and runAsUser 101", R`[[ "$(kubectl -n syscalls get deploy api -o jsonpath='{.spec.template.spec.securityContext.runAsNonRoot}{.spec.template.spec.containers[0].securityContext.runAsNonRoot}')" =~ ^(true)+$ ]] && [[ "$(kubectl -n syscalls get deploy api -o jsonpath='{.spec.template.spec.securityContext.runAsUser}{.spec.template.spec.containers[0].securityContext.runAsUser}')" =~ ^(101)+$ ]]`]
      ],
      solution: R`kubectl -n syscalls patch deploy api -p '{"spec":{"template":{"spec":{"securityContext":{"seccompProfile":{"type":"RuntimeDefault"},"runAsNonRoot":true,"runAsUser":101}}}}}'`
    },
    {
      id: "cks-attack-surface", d: "system", pts: 5, env: "node", title: "Remove an unneeded network service",
      task: `<p>On <code>node01</code> a process is listening on TCP port <code>2121</code> that shouldn't be there. Find which binary it runs from, write its full path to <code>/opt/course/listener.txt</code> on the control plane, stop the process, and delete the binary.</p>`,
      setup: R`mkdir -p /opt/course
ssh -o StrictHostKeyChecking=no node01 'cat > /usr/local/bin/ftp-helper.sh <<EOF
#!/bin/sh
exec python3 -c "import socket,time; s=socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind((\"0.0.0.0\",2121)); s.listen(1); time.sleep(10**9)"
EOF
chmod +x /usr/local/bin/ftp-helper.sh; nohup /usr/local/bin/ftp-helper.sh >/dev/null 2>&1 &' 2>/dev/null || echo "Couldn't reach node01: skip the open port task"`,
      checks: [
        ["listener.txt names the script", R`grep -q "/usr/local/bin/ftp-helper.sh" /opt/course/listener.txt`],
        ["Nothing listens on 2121 on node01", R`! ssh node01 "ss -tlnp | grep -q ':2121 '"`],
        ["Binary is deleted", R`! ssh node01 test -e /usr/local/bin/ftp-helper.sh`]
      ],
      solution: R`ssh node01
ss -tlnp | grep 2121                 # users:(("python3",pid=1234,...))
ps -ef | grep 1234                   # parent: /bin/sh /usr/local/bin/ftp-helper.sh
ls -l /proc/1234/exe; cat /proc/1234/cmdline | tr '\0' ' '
kill 1234
rm /usr/local/bin/ftp-helper.sh
exit
echo /usr/local/bin/ftp-helper.sh > /opt/course/listener.txt`
    },

    /* ---------------- Minimize Microservice Vulnerabilities ---------------- */
    {
      id: "cks-psa", d: "micro", pts: 7, env: "any", title: "Enforce the restricted Pod Security Standard",
      task: `<p>Make namespace <code>team-red</code> <b>enforce</b> the <code>restricted</code> Pod Security Standard (latest version). Deployment <code>red-app</code> in that namespace then can't create pods: fix it so its pods are admitted. Write the warning message that you got when labelling the namespace to <code>/opt/course/psa-warning.txt</code>.</p>`,
      setup: R`ns team-red; mkdir -p /opt/course; kubectl label ns team-red pod-security.kubernetes.io/enforce- >/dev/null 2>&1
kubectl -n team-red create deployment red-app --image=nginxinc/nginx-unprivileged:1.27-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["team-red"],
      checks: [
        ["Namespace enforces restricted", R`[ "$(kubectl get ns team-red -o jsonpath='{.metadata.labels.pod-security\.kubernetes\.io/enforce}')" = restricted ]`],
        ["red-app runs as non-root with the RuntimeDefault seccomp profile", R`j='{.spec.template.spec.securityContext.runAsNonRoot}{.spec.template.spec.containers[0].securityContext.runAsNonRoot}'; [[ "$(kubectl -n team-red get deploy red-app -o jsonpath="$j")" =~ ^(true)+$ ]] && kubectl -n team-red get deploy red-app -o jsonpath='{.spec.template.spec.securityContext.seccompProfile.type}{.spec.template.spec.containers[0].securityContext.seccompProfile.type}' | grep -q RuntimeDefault`],
        ["red-app container: no privilege escalation, drops ALL capabilities", R`[ "$(kubectl -n team-red get deploy red-app -o jsonpath='{.spec.template.spec.containers[0].securityContext.allowPrivilegeEscalation}')" = false ] && kubectl -n team-red get deploy red-app -o jsonpath='{.spec.template.spec.containers[0].securityContext.capabilities.drop}' | grep -q ALL`],
        ["psa-warning.txt has the warning", R`grep -qi "violate" /opt/course/psa-warning.txt`]
      ],
      solution: R`kubectl label ns team-red pod-security.kubernetes.io/enforce=restricted 2> /opt/course/psa-warning.txt
cat /opt/course/psa-warning.txt
# Warning: existing pods in namespace "team-red" violate the new PodSecurity enforce level ...
kubectl -n team-red edit deploy red-app
    spec:
      securityContext:
        runAsNonRoot: true
        seccompProfile: {type: RuntimeDefault}
      containers:
      - name: nginx-unprivileged
        securityContext:
          allowPrivilegeEscalation: false
          capabilities: {drop: ["ALL"]}
kubectl -n team-red rollout restart deploy red-app
kubectl -n team-red get pods`
    },
    {
      id: "cks-encryption", d: "micro", pts: 8, env: "node", title: "Encrypt Secrets at rest",
      task: `<p>Configure the API server to encrypt <b>Secrets</b> in etcd with the <code>aescbc</code> provider, using a key named <code>key1</code>. Unencrypted existing data must still be readable. Put the configuration in <code>/etc/kubernetes/enc/enc.yaml</code>.</p>
<p>Then re-encrypt all existing Secrets in all namespaces.</p>`,
      checks: [
        ["--encryption-provider-config is set", R`grep -q -- "--encryption-provider-config=/etc/kubernetes/enc/enc.yaml" /etc/kubernetes/manifests/kube-apiserver.yaml`],
        ["enc.yaml uses aescbc first, then identity", R`grep -A12 "secrets" /etc/kubernetes/enc/enc.yaml | grep -m1 -E "aescbc|identity" | grep -q aescbc`],
        ["A new Secret is stored encrypted in etcd", R`kubectl create secret generic enc-check -n default --from-literal=k=v --dry-run=client -o yaml | kubectl apply -f - >/dev/null; ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key get /registry/secrets/default/enc-check | grep -q "k8s:enc:aescbc:v1:key1"`]
      ],
      solution: R`mkdir -p /etc/kubernetes/enc
KEY=$(head -c 32 /dev/urandom | base64)
cat > /etc/kubernetes/enc/enc.yaml <<EOF
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources: [secrets]
  providers:
  - aescbc:
      keys:
      - name: key1
        secret: $KEY
  - identity: {}
EOF
vi /etc/kubernetes/manifests/kube-apiserver.yaml
#   - --encryption-provider-config=/etc/kubernetes/enc/enc.yaml
# volumeMounts:  - {name: enc, mountPath: /etc/kubernetes/enc, readOnly: true}
# volumes:       - {name: enc, hostPath: {path: /etc/kubernetes/enc, type: DirectoryOrCreate}}
# wait for the API server, then rewrite every Secret so it's stored encrypted:
kubectl get secrets -A -o json | kubectl replace -f -`
    },
    {
      id: "cks-runtimeclass", d: "micro", pts: 6, env: "any", title: "Sandbox a workload with gVisor",
      task: `<p>gVisor is installed on the nodes with the containerd handler <code>runsc</code>.</p>
<ol><li>Create a RuntimeClass <code>gvisor</code> that uses this handler.</li>
<li>Make all pods of Deployment <code>untrusted</code> in namespace <code>sandbox</code> run with it.</li></ol>`,
      setup: R`ns sandbox; kubectl -n sandbox create deployment untrusted --image=nginx:1.27-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["sandbox"],
      cleanup: R`kubectl delete runtimeclass gvisor --ignore-not-found`,
      checks: [
        ["RuntimeClass gvisor uses handler runsc", R`[ "$(kubectl get runtimeclass gvisor -o jsonpath='{.handler}')" = runsc ]`],
        ["untrusted uses runtimeClassName gvisor", R`[ "$(kubectl -n sandbox get deploy untrusted -o jsonpath='{.spec.template.spec.runtimeClassName}')" = gvisor ]`]
      ],
      solution: R`cat <<'EOF' | kubectl apply -f -
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: {name: gvisor}
handler: runsc
EOF
kubectl -n sandbox patch deploy untrusted -p '{"spec":{"template":{"spec":{"runtimeClassName":"gvisor"}}}}'
kubectl -n sandbox exec deploy/untrusted -- dmesg | head -2     # gVisor kernel messages`
    },
    {
      id: "cks-secret-read", d: "micro", pts: 5, env: "any", title: "Read and rotate a Secret",
      task: `<p>In namespace <code>secrets-ops</code>:</p>
<ol><li>Write the decoded value of key <code>password</code> in Secret <code>db-old</code> to <code>/opt/course/db-old-password.txt</code>.</li>
<li>Create a Secret <code>db-new</code> with <code>user=app</code> and <code>password=N3w-Pa55</code>.</li>
<li>Make pod <code>db-client</code> use <code>db-new</code> instead of <code>db-old</code>, mounted read-only at <code>/etc/db</code>.</li></ol>`,
      setup: R`ns secrets-ops; mkdir -p /opt/course
kubectl -n secrets-ops create secret generic db-old --from-literal=user=app --from-literal=password=0ld-Pa55 --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n secrets-ops apply -f - >/dev/null <<'EOF'
apiVersion: v1
kind: Pod
metadata: {name: db-client}
spec:
  containers:
  - name: client
    image: busybox:1.36
    command: ["sleep", "3600"]
    volumeMounts: [{name: db, mountPath: /etc/db, readOnly: true}]
  volumes:
  - name: db
    secret: {secretName: db-old}
EOF`,
      ns: ["secrets-ops"],
      checks: [
        ["db-old-password.txt is 0ld-Pa55", R`grep -qx "0ld-Pa55" /opt/course/db-old-password.txt`],
        ["db-new password is N3w-Pa55", R`[ "$(kubectl -n secrets-ops get secret db-new -o jsonpath='{.data.password}' | base64 -d)" = N3w-Pa55 ]`],
        ["db-client mounts db-new read-only at /etc/db", R`v=$(kubectl -n secrets-ops get pod db-client -o jsonpath='{.spec.volumes[?(@.secret.secretName=="db-new")].name}'); [ -n "$v" ] && [ "$(kubectl -n secrets-ops get pod db-client -o jsonpath="{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].mountPath}/{.spec.containers[0].volumeMounts[?(@.name==\"$v\")].readOnly}")" = /etc/db/true ]`]
      ],
      solution: R`kubectl -n secrets-ops get secret db-old -o jsonpath='{.data.password}' | base64 -d > /opt/course/db-old-password.txt
kubectl -n secrets-ops create secret generic db-new --from-literal=user=app --from-literal=password=N3w-Pa55
kubectl -n secrets-ops get pod db-client -o yaml > db-client.yaml
sed -i 's/secretName: db-old/secretName: db-new/' db-client.yaml
kubectl replace --force -f db-client.yaml`
    },

    /* ---------------- Supply Chain Security ---------------- */
    {
      id: "cks-trivy", d: "supply", pts: 6, env: "any", title: "Remove workloads with critical vulnerabilities",
      task: `<p>Scan the images of all pods in namespace <code>scan</code> with Trivy. Delete every pod whose image has at least one <b>CRITICAL</b> vulnerability, and write their names to <code>/opt/course/critical-pods.txt</code>.</p>
<p class="muted small">Needs trivy and internet access on the machine you practise on.</p>`,
      setup: R`ns scan; mkdir -p /opt/course
kubectl -n scan run web-old --image=nginx:1.19 >/dev/null 2>&1 || true
kubectl -n scan run cache --image=redis:7.4-alpine >/dev/null 2>&1 || true
kubectl -n scan run proxy-old --image=httpd:2.4.39 >/dev/null 2>&1 || true`,
      ns: ["scan"],
      checks: [
        ["critical-pods.txt lists web-old and proxy-old", R`grep -qx web-old /opt/course/critical-pods.txt && grep -qx proxy-old /opt/course/critical-pods.txt`],
        ["Those pods are deleted, and cache (no criticals at time of writing) is kept", R`! kubectl -n scan get pod web-old >/dev/null 2>&1 && ! kubectl -n scan get pod proxy-old >/dev/null 2>&1 && kubectl -n scan get pod cache >/dev/null`]
      ],
      solution: R`kubectl -n scan get pods -o custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[0].image
for img in nginx:1.19 redis:7.4-alpine httpd:2.4.39; do
  echo "$img: $(trivy image -q --severity CRITICAL --format json "$img" | grep -c '"Severity": "CRITICAL"')"
done
# Re-check the results yourself: new CVEs appear over time.
printf 'web-old\nproxy-old\n' > /opt/course/critical-pods.txt
kubectl -n scan delete pod web-old proxy-old`
    },
    {
      id: "cks-static-analysis", d: "supply", pts: 6, env: "any", title: "Fix security issues in a Dockerfile and manifest",
      task: `<p>Fix <b>two</b> security problems in <code>/opt/course/review/Dockerfile</code> and <b>two</b> in <code>/opt/course/review/deploy.yaml</code>, without changing anything else:</p>
<ul><li>Dockerfile: the final image runs as root, and it uses a floating <code>latest</code> base tag. Run as the existing user <code>nobody</code> and use base image <code>alpine:3.20</code>.</li>
<li>deploy.yaml: the container is privileged and runs as root. Make it non-privileged and run as user <code>65534</code>.</li></ul>`,
      setup: R`mkdir -p /opt/course/review
cat > /opt/course/review/Dockerfile <<'EOF'
FROM alpine:latest
RUN apk add --no-cache curl
COPY app.sh /app/app.sh
USER root
CMD ["/app/app.sh"]
EOF
cat > /opt/course/review/deploy.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata: {name: review}
spec:
  replicas: 1
  selector: {matchLabels: {app: review}}
  template:
    metadata: {labels: {app: review}}
    spec:
      containers:
      - name: app
        image: review:1.0
        securityContext:
          privileged: true
          runAsUser: 0
EOF`,
      checks: [
        ["Dockerfile uses alpine:3.20", R`grep -q "^FROM alpine:3.20" /opt/course/review/Dockerfile`],
        ["Dockerfile runs as nobody", R`[ "$(grep "^USER" /opt/course/review/Dockerfile | tail -1)" = "USER nobody" ]`],
        ["deploy.yaml is not privileged", R`grep -q "privileged: false" /opt/course/review/deploy.yaml || ! grep -q "privileged:" /opt/course/review/deploy.yaml`],
        ["deploy.yaml runs as 65534", R`grep -q "runAsUser: 65534" /opt/course/review/deploy.yaml`]
      ],
      solution: R`sed -i 's/^FROM alpine:latest/FROM alpine:3.20/; s/^USER root/USER nobody/' /opt/course/review/Dockerfile
sed -i 's/privileged: true/privileged: false/; s/runAsUser: 0/runAsUser: 65534/' /opt/course/review/deploy.yaml`
    },
    {
      id: "cks-binaries", d: "supply", pts: 5, env: "any", title: "Verify binaries against release checksums",
      task: `<p>Three Kubernetes binaries were downloaded to <code>/opt/course/binaries/</code>. The official SHA-512 checksums are in <code>/opt/course/binaries/SHA512SUMS</code>. Delete every binary whose checksum doesn't match, and keep the others.</p>`,
      setup: R`mkdir -p /opt/course/binaries; cd /opt/course/binaries
printf 'kubelet release\n' > kubelet; printf 'kubectl release\n' > kubectl; printf 'kube-proxy release\n' > kube-proxy
sha512sum kubelet kubectl kube-proxy > SHA512SUMS
printf 'kubectl tampered\n' > kubectl`,
      checks: [
        ["Tampered kubectl is deleted", R`[ ! -e /opt/course/binaries/kubectl ] && [ -e /opt/course/binaries/SHA512SUMS ]`],
        ["Only kubectl was deleted: kubelet and kube-proxy are kept", R`[ ! -e /opt/course/binaries/kubectl ] && [ -e /opt/course/binaries/kubelet ] && [ -e /opt/course/binaries/kube-proxy ]`]
      ],
      solution: R`cd /opt/course/binaries
sha512sum -c SHA512SUMS          # kubectl: FAILED
rm kubectl`
    },
    {
      id: "cks-image-policy", d: "supply", pts: 8, env: "node", title: "Enable the ImagePolicyWebhook admission controller",
      task: `<p>An image policy webhook service is available. Its configuration is prepared in <code>/etc/kubernetes/policywebhook/</code> (<code>admission_config.yaml</code>, <code>kubeconfig.yaml</code>), but it's incomplete.</p>
<ol><li>Set the configuration so that images are <b>denied</b> if the webhook can't be reached (<code>defaultAllow: false</code>).</li>
<li>Enable the <code>ImagePolicyWebhook</code> admission plugin on the kube-apiserver with that admission configuration.</li></ol>`,
      setup: R`mkdir -p /etc/kubernetes/policywebhook
cat > /etc/kubernetes/policywebhook/admission_config.yaml <<'EOF'
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
- name: ImagePolicyWebhook
  configuration:
    imagePolicy:
      kubeConfigFile: /etc/kubernetes/policywebhook/kubeconfig.yaml
      allowTTL: 50
      denyTTL: 50
      retryBackoff: 500
      defaultAllow: true
EOF
cat > /etc/kubernetes/policywebhook/kubeconfig.yaml <<'EOF'
apiVersion: v1
kind: Config
clusters:
- name: image-checker
  cluster:
    server: https://image-checker.example.com:8443/image_policy
    insecure-skip-tls-verify: true
contexts:
- name: image-checker
  context: {cluster: image-checker, user: api-server}
current-context: image-checker
users:
- name: api-server
  user: {}
EOF`,
      checks: [
        ["defaultAllow is false", R`grep -q "defaultAllow: false" /etc/kubernetes/policywebhook/admission_config.yaml`],
        ["ImagePolicyWebhook is enabled", R`grep -- "--enable-admission-plugins=" /etc/kubernetes/manifests/kube-apiserver.yaml | grep -q ImagePolicyWebhook`],
        ["--admission-control-config-file points at the config", R`grep -q -- "--admission-control-config-file=/etc/kubernetes/policywebhook/admission_config.yaml" /etc/kubernetes/manifests/kube-apiserver.yaml`],
        ["New pods are denied while the webhook is unreachable", R`! kubectl run ipw-test --image=nginx:1.27-alpine --dry-run=server >/dev/null 2>&1`]
      ],
      solution: R`sed -i 's/defaultAllow: true/defaultAllow: false/' /etc/kubernetes/policywebhook/admission_config.yaml
vi /etc/kubernetes/manifests/kube-apiserver.yaml
#   - --enable-admission-plugins=NodeRestriction,ImagePolicyWebhook
#   - --admission-control-config-file=/etc/kubernetes/policywebhook/admission_config.yaml
# volumeMounts:  - {name: policywebhook, mountPath: /etc/kubernetes/policywebhook, readOnly: true}
# volumes:       - {name: policywebhook, hostPath: {path: /etc/kubernetes/policywebhook}}
kubectl run test --image=nginx:1.27-alpine     # denied: webhook unreachable
# Undo afterwards so the rest of your practice cluster works.`
    },
    {
      id: "cks-sbom", d: "supply", pts: 5, env: "any", title: "Generate an SBOM and find a package",
      task: `<p>Generate an SBOM for image <code>registry.k8s.io/kube-apiserver:v1.33.0</code> in <b>SPDX JSON</b> format and save it to <code>/opt/course/apiserver.spdx.json</code>. Then write the version of the Go module <code>golang.org/x/net</code> in that image to <code>/opt/course/xnet-version.txt</code>.</p>
<p class="muted small">Needs trivy (or bom) and internet access on the machine you practise on.</p>`,
      setup: R`mkdir -p /opt/course; rm -f /opt/course/apiserver.spdx.json /opt/course/xnet-version.txt`,
      checks: [
        ["SPDX JSON SBOM exists", R`grep -q '"spdxVersion"' /opt/course/apiserver.spdx.json`],
        ["xnet-version.txt has a version", R`grep -qE "v?[0-9]+\.[0-9]+\.[0-9]+" /opt/course/xnet-version.txt`]
      ],
      solution: R`trivy image --format spdx-json -o /opt/course/apiserver.spdx.json registry.k8s.io/kube-apiserver:v1.33.0
# or: bom generate --image registry.k8s.io/kube-apiserver:v1.33.0 --format json -o /opt/course/apiserver.spdx.json
grep -A3 '"name": "golang.org/x/net"' /opt/course/apiserver.spdx.json | grep versionInfo
echo v0.xx.y > /opt/course/xnet-version.txt      # the version you found`
    },

    /* ---------------- Monitoring, Logging and Runtime Security ---------------- */
    {
      id: "cks-falco", d: "runtime", pts: 7, env: "node", title: "Detect shells with Falco",
      task: `<p>Falco runs on <code>node01</code> as a systemd service. Change the output of its built-in rule <b>Terminal shell in container</b> so that it logs, in this order: time, container ID, container name and user name, e.g. <code>%evt.time,%container.id,%container.name,%user.name</code>. Put your override in <code>/etc/falco/falco_rules.local.yaml</code>.</p>
<p>Then find which pod in namespace <code>runtime</code> is spawning shells and scale its deployment to 0. Write the pod's name to <code>/opt/course/shell-pod.txt</code>.</p>`,
      setup: R`ns runtime; mkdir -p /opt/course
kubectl -n runtime create deployment quiet --image=nginx:1.27-alpine --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n runtime create deployment shelly --image=busybox:1.36 --dry-run=client -o yaml -- sh -c 'while true; do sh -c "id" >/dev/null; sleep 20; done' | kubectl apply -f - >/dev/null`,
      ns: ["runtime"],
      checks: [
        ["Override exists for Terminal shell in container", R`ssh node01 grep -q "Terminal shell in container" /etc/falco/falco_rules.local.yaml`],
        ["Output has time, container ID, container name, user name", R`ssh node01 grep -A8 "Terminal shell in container" /etc/falco/falco_rules.local.yaml | grep -q "%evt.time,%container.id,%container.name,%user.name"`],
        ["shelly is scaled to 0", R`[ "$(kubectl -n runtime get deploy shelly -o jsonpath='{.spec.replicas}')" = 0 ]`],
        ["quiet still runs", R`[ "$(kubectl -n runtime get deploy quiet -o jsonpath='{.spec.replicas}')" -ge 1 ]`],
        ["shell-pod.txt names a shelly pod", R`grep -q "^shelly-" /opt/course/shell-pod.txt`]
      ],
      solution: R`ssh node01
cat >> /etc/falco/falco_rules.local.yaml <<'EOF'
- rule: Terminal shell in container
  output: "%evt.time,%container.id,%container.name,%user.name"
  override:
    output: replace
EOF
systemctl restart falco
journalctl -u falco -f        # container IDs of the shell-spawning container
exit
# map the container ID to a pod:
ssh node01 crictl ps --id <container-id>        # shows the POD ID / name
kubectl -n runtime get pods
echo shelly-xxxxx-yyyyy > /opt/course/shell-pod.txt
kubectl -n runtime scale deploy shelly --replicas=0`
    },
    {
      id: "cks-audit", d: "runtime", pts: 8, env: "node", title: "Configure API server audit logging",
      task: `<p>Enable audit logging on the kube-apiserver:</p>
<ul><li>Policy file <code>/etc/kubernetes/audit/policy.yaml</code>, log file <code>/var/log/kubernetes/audit/audit.log</code>, keep at most <b>2</b> old log files, each up to <b>100</b> MB.</li>
<li>Log <b>Secret</b> operations at the <code>Metadata</code> level, <b>ConfigMap</b> changes in namespace <code>kube-system</code> at <code>RequestResponse</code> level, and nothing else (<code>None</code>).</li></ul>`,
      checks: [
        ["Audit flags are set", R`f=/etc/kubernetes/manifests/kube-apiserver.yaml; grep -q -- "--audit-policy-file=/etc/kubernetes/audit/policy.yaml" $f && grep -q -- "--audit-log-path=/var/log/kubernetes/audit/audit.log" $f`],
        ["maxbackup 2, maxsize 100", R`f=/etc/kubernetes/manifests/kube-apiserver.yaml; grep -q -- "--audit-log-maxbackup=2" $f && grep -q -- "--audit-log-maxsize=100" $f`],
        ["Policy: Secrets at Metadata, catch-all None", R`grep -q "level: Metadata" /etc/kubernetes/audit/policy.yaml && grep -q "secrets" /etc/kubernetes/audit/policy.yaml && tail -5 /etc/kubernetes/audit/policy.yaml | grep -q "level: None"`],
        ["Audit log is being written", R`kubectl get secrets -A >/dev/null; sleep 3; grep -q '"resource":"secrets"' /var/log/kubernetes/audit/audit.log`]
      ],
      solution: R`mkdir -p /etc/kubernetes/audit
cat > /etc/kubernetes/audit/policy.yaml <<'EOF'
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: [RequestReceived]
rules:
- level: Metadata
  resources:
  - group: ""
    resources: [secrets]
- level: RequestResponse
  namespaces: [kube-system]
  verbs: [create, update, patch, delete]
  resources:
  - group: ""
    resources: [configmaps]
- level: None
EOF
vi /etc/kubernetes/manifests/kube-apiserver.yaml
#   - --audit-policy-file=/etc/kubernetes/audit/policy.yaml
#   - --audit-log-path=/var/log/kubernetes/audit/audit.log
#   - --audit-log-maxbackup=2
#   - --audit-log-maxsize=100
# volumeMounts:
#   - {name: audit-policy, mountPath: /etc/kubernetes/audit, readOnly: true}
#   - {name: audit-log, mountPath: /var/log/kubernetes/audit}
# volumes:
#   - {name: audit-policy, hostPath: {path: /etc/kubernetes/audit, type: DirectoryOrCreate}}
#   - {name: audit-log, hostPath: {path: /var/log/kubernetes/audit, type: DirectoryOrCreate}}
tail -f /var/log/kubernetes/audit/audit.log`
    },
    {
      id: "cks-immutable", d: "runtime", pts: 6, env: "any", title: "Keep only immutable pods",
      task: `<p>Namespace <code>immutable</code> has several pods. Delete every pod that is <b>not immutable</b>: a pod counts as immutable only if <b>none</b> of its containers is privileged <b>and all</b> of its containers have a read-only root filesystem. Write the names of the deleted pods to <code>/opt/course/mutable-pods.txt</code>.</p>`,
      setup: R`ns immutable; mkdir -p /opt/course
mk() { kubectl -n immutable apply -f - >/dev/null <<EOF
apiVersion: v1
kind: Pod
metadata: {name: $1}
spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sleep", "3600"]
    securityContext: {privileged: $2, readOnlyRootFilesystem: $3}
EOF
}
mk alpha false true; mk bravo true true; mk charlie false false; mk delta false true`,
      ns: ["immutable"],
      checks: [
        ["mutable-pods.txt lists bravo and charlie only", R`[ "$(sort /opt/course/mutable-pods.txt | tr '\n' ' ')" = "bravo charlie " ]`],
        ["bravo and charlie are deleted, alpha and delta kept", R`! kubectl -n immutable get pod bravo >/dev/null 2>&1 && ! kubectl -n immutable get pod charlie >/dev/null 2>&1 && kubectl -n immutable get pod alpha >/dev/null && kubectl -n immutable get pod delta >/dev/null`]
      ],
      solution: R`kubectl -n immutable get pods -o custom-columns='NAME:.metadata.name,PRIV:.spec.containers[*].securityContext.privileged,RO:.spec.containers[*].securityContext.readOnlyRootFilesystem'
printf 'bravo\ncharlie\n' > /opt/course/mutable-pods.txt
kubectl -n immutable delete pod bravo charlie --grace-period=0 --force`
    },
    {
      id: "cks-audit-investigate", d: "runtime", pts: 5, env: "any", title: "Investigate access from audit events",
      task: `<p>An extract of the API server audit log is in <code>/opt/course/audit-extract.log</code> (JSON lines). Find the user who <b>read Secrets</b> in namespace <code>payments</code> and write their username to <code>/opt/course/secret-reader.txt</code>. Then revoke their access by deleting the RoleBinding that grants it in <code>payments</code>.</p>`,
      setup: R`ns payments-audit; mkdir -p /opt/course
cat > /opt/course/audit-extract.log <<'EOF'
{"kind":"Event","level":"Metadata","verb":"list","user":{"username":"system:serviceaccount:kube-system:replicaset-controller"},"objectRef":{"resource":"pods","namespace":"payments"}}
{"kind":"Event","level":"Metadata","verb":"get","user":{"username":"dev-mark"},"objectRef":{"resource":"configmaps","namespace":"payments","name":"app"}}
{"kind":"Event","level":"Metadata","verb":"get","user":{"username":"contractor-lee"},"objectRef":{"resource":"secrets","namespace":"payments","name":"stripe-key"}}
{"kind":"Event","level":"Metadata","verb":"list","user":{"username":"contractor-lee"},"objectRef":{"resource":"secrets","namespace":"payments"}}
{"kind":"Event","level":"Metadata","verb":"get","user":{"username":"dev-mark"},"objectRef":{"resource":"secrets","namespace":"staging","name":"db"}}
EOF
kubectl create ns payments --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n payments create role secret-reader --verb=get,list --resource=secrets --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n payments create rolebinding lee-temp-access --role=secret-reader --user=contractor-lee --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n payments create role config-reader --verb=get --resource=configmaps --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n payments create rolebinding mark-config --role=config-reader --user=dev-mark --dry-run=client -o yaml | kubectl apply -f - >/dev/null`,
      ns: ["payments-audit", "payments"],
      checks: [
        ["secret-reader.txt is contractor-lee", R`grep -qx contractor-lee /opt/course/secret-reader.txt`],
        ["contractor-lee can no longer read Secrets in payments; dev-mark's binding is untouched", R`[ "$(kubectl auth can-i get secrets -n payments --as=contractor-lee)" = no ] && kubectl -n payments get rolebinding mark-config >/dev/null`]
      ],
      solution: R`grep '"resource":"secrets","namespace":"payments"' /opt/course/audit-extract.log | grep -o '"username":"[^"]*"' | sort -u
echo contractor-lee > /opt/course/secret-reader.txt
kubectl -n payments get rolebindings -o wide | grep contractor-lee
kubectl -n payments delete rolebinding lee-temp-access`
    }
  ];
})();
