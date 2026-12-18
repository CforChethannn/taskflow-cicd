# taskflow-cicd

TaskFlow CI is a small task and bug tracker (Node.js + Express) with a complete delivery pipeline:

```
GitHub push -> webhook -> Jenkins -> npm test -> docker build -> Docker Hub -> Slack
```

Every green build publishes `your-dockerhub-username/taskflow-cicd:<BUILD_NUMBER>` and `:latest`. The build number and version are baked into the image and shown in the top bar of the UI (read from `GET /health`).

## Project layout

```
taskflow-cicd/
├── src/
│   ├── app.js
│   └── public/ (index.html, style.css, script.js)
├── tests/app.test.js
├── Dockerfile
├── .dockerignore
├── Jenkinsfile
├── package.json
└── README.md
```

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | `{ status, version, build, uptime }` |
| GET | `/api/tasks` | Optional `?status=todo\|in-progress\|done` |
| POST | `/api/tasks` | `{ "title": "...", "type": "task\|bug" }` |
| PATCH | `/api/tasks/:id` | Any of `title`, `status`, `type` |
| DELETE | `/api/tasks/:id` | Returns 204 |

Environment variables: `PORT` (default 3000), `APP_VERSION` (default 1.0.0), `BUILD_NUMBER` (default local). Data is held in memory and resets on restart.

## 1. Run locally

```bash
npm install
npm test
npm start            # http://localhost:3000
```

Run `npm install` once and commit the generated `package-lock.json` so installs are reproducible.

With Docker:

```bash
docker build --build-arg APP_VERSION=1.0.0 --build-arg BUILD_NUMBER=1 -t taskflow-cicd:dev .
docker run --rm -p 3000:3000 taskflow-cicd:dev
```

## 2. Push to GitHub

1. Create an empty repository named `taskflow-cicd` under `your-github-username`.
2. Push the project:

```bash
git init -b main
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/your-github-username/taskflow-cicd.git
git push -u origin main
```

## 3. Docker Hub access token

1. Sign in at hub.docker.com and create a repository named `taskflow-cicd` (public or private).
2. Go to Account Settings -> Personal access tokens -> Generate new token.
3. Give it Read & Write permission, then copy the token. It is shown only once.
4. Replace `your-dockerhub-username` in the `Jenkinsfile` (`DOCKERHUB_REPO`) with your Docker Hub username.

## 4. Slack Incoming Webhook

1. Open https://api.slack.com/apps and choose Create New App -> From scratch.
2. In the app, open Incoming Webhooks and switch it on.
3. Choose Add New Webhook to Workspace, pick the channel for build alerts, and allow it.
4. Copy the webhook URL (`https://hooks.slack.com/services/...`).

## 5. Jenkins server

Jenkins needs Docker available to the user that runs builds.

1. Install Jenkins (LTS, Java 17 or 21) and Docker on the same host.
2. Give Jenkins access to Docker, then restart it:

```bash
sudo usermod -aG docker jenkins
sudo systemctl restart jenkins
```

3. Install these plugins under Manage Jenkins -> Plugins:
   - Git
   - GitHub
   - Pipeline
   - Docker Pipeline
   - Credentials Binding
4. Make sure the host can reach Docker Hub and `hooks.slack.com`, and that `curl` is installed.

If Jenkins itself runs in a container, mount `/var/run/docker.sock` and install the Docker CLI inside it.

## 6. Jenkins credentials

Manage Jenkins -> Credentials -> System -> Global credentials -> Add Credentials. The IDs must match the `Jenkinsfile` exactly.

| Kind | ID | Value |
| --- | --- | --- |
| Username with password | `dockerhub-credentials` | Username: your Docker Hub username. Password: the access token from step 3 |
| Secret text | `slack-webhook-url` | The webhook URL from step 4 |

## 7. Create the pipeline job

1. New Item -> name it `taskflow-cicd` -> Pipeline.
2. Under Build Triggers, tick GitHub hook trigger for GITScm polling.
3. Under Pipeline, choose Pipeline script from SCM.
   - SCM: Git
   - Repository URL: `https://github.com/your-github-username/taskflow-cicd.git`
   - Branch: `*/main`
   - Script Path: `Jenkinsfile`
4. For a private repository, add a GitHub personal access token as a Username with password credential and select it here.
5. Save, then run Build Now once to confirm the pipeline works.

## 8. GitHub webhook

1. In the GitHub repository open Settings -> Webhooks -> Add webhook.
2. Payload URL: `http://<your-jenkins-host>:8080/github-webhook/` (keep the trailing slash).
3. Content type: `application/json`.
4. Events: Just the push event. Save.
5. The webhook needs a Jenkins URL GitHub can reach. For a local Jenkins, expose it with a tunnel such as ngrok and use that URL.

Push a commit. Jenkins should start a build within seconds.

## 9. Verify the result

- Jenkins console shows the stages: Checkout, Install & Test, Build Docker Image, Push to Docker Hub.
- Docker Hub lists tags `latest` and the build number.
- Slack receives a green message on success and a red message on failure.
- Run the published image:

```bash
docker run --rm -p 3000:3000 your-dockerhub-username/taskflow-cicd:latest
curl http://localhost:3000/health
```

The `build` field in the response matches the Jenkins build number.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `permission denied` on `/var/run/docker.sock` | Add the `jenkins` user to the `docker` group and restart Jenkins |
| Webhook shows a 403 or 302 in GitHub | Confirm the URL ends in `/github-webhook/` and that anonymous webhook access is not blocked by a proxy |
| `docker login` fails | Regenerate the token with Read & Write scope and update the `dockerhub-credentials` secret |
| No Slack message | Check the `slack-webhook-url` credential ID and test the URL with curl |
| `Docker Pipeline` errors on the test stage | Install the Docker Pipeline plugin and confirm `docker` runs as the `jenkins` user |
