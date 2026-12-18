pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    triggers {
        githubPush()
    }

    environment {
        DOCKERHUB_REPO = 'your-dockerhub-username/taskflow-cicd'
        APP_VERSION    = '1.0.0'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install & Test') {
            agent {
                docker {
                    image 'node:20-alpine'
                    args '-e HOME=/tmp'
                    reuseNode true
                }
            }
            steps {
                sh 'npm install'
                sh 'npm test'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build \
                      --build-arg APP_VERSION="${APP_VERSION}" \
                      --build-arg BUILD_NUMBER="${BUILD_NUMBER}" \
                      -t "${DOCKERHUB_REPO}:${BUILD_NUMBER}" \
                      -t "${DOCKERHUB_REPO}:latest" \
                      .
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-credentials',
                    usernameVariable: 'DOCKERHUB_USER',
                    passwordVariable: 'DOCKERHUB_TOKEN'
                )]) {
                    sh '''
                        echo "${DOCKERHUB_TOKEN}" | docker login -u "${DOCKERHUB_USER}" --password-stdin
                        docker push "${DOCKERHUB_REPO}:${BUILD_NUMBER}"
                        docker push "${DOCKERHUB_REPO}:latest"
                    '''
                }
            }
        }
    }

    post {
        success {
            script {
                notifySlack('SUCCESS', '#2eb67d')
            }
        }
        failure {
            script {
                notifySlack('FAILED', '#e01e5a')
            }
        }
        cleanup {
            sh '''
                docker logout || true
                docker rmi "${DOCKERHUB_REPO}:${BUILD_NUMBER}" "${DOCKERHUB_REPO}:latest" || true
            '''
            deleteDir()
        }
    }
}

def notifySlack(String status, String color) {
    withCredentials([string(credentialsId: 'slack-webhook-url', variable: 'SLACK_URL')]) {
        def payload = """{"attachments":[{"color":"${color}","text":"*TaskFlow CI ${status}*\\n${env.JOB_NAME} #${env.BUILD_NUMBER} (${currentBuild.durationString.replace(' and counting', '')})\\nImage: ${env.DOCKERHUB_REPO}:${env.BUILD_NUMBER}\\n<${env.BUILD_URL}|Open build>"}]}"""
        writeFile file: 'slack.json', text: payload
        sh 'curl -sS -X POST -H "Content-type: application/json" --data @slack.json "$SLACK_URL"'
    }
}
