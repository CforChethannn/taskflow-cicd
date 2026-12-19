pipeline {
    agent any

    environment {
        DOCKER_IMAGE = "chethanzoom/taskflow-cicd"
        DOCKER_TAG   = "${env.BUILD_NUMBER}"
    }

    options {
        timestamps()
        timeout(time: 20, unit: 'MINUTES')
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install & Test') {
            steps {
                bat 'npm install'
                bat 'npm test'
            }
        }

        stage('Build Docker Image') {
            steps {
                bat "docker build -t ${DOCKER_IMAGE}:${DOCKER_TAG} -t ${DOCKER_IMAGE}:latest ."
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-creds',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    bat 'echo %DOCKER_PASS% | docker login -u %DOCKER_USER% --password-stdin'
                    bat "docker push ${DOCKER_IMAGE}:${DOCKER_TAG}"
                    bat "docker push ${DOCKER_IMAGE}:latest"
                }
            }
        }
    }

    post {
        success {
            slackSend(
                color: 'good',
                message: "BUILD SUCCESS: ${env.JOB_NAME} #${env.BUILD_NUMBER}\nImage: `${DOCKER_IMAGE}:${DOCKER_TAG}`\n<${env.BUILD_URL}|View Build>"
            )
        }
        failure {
            slackSend(
                color: 'danger',
                message: "BUILD FAILED: ${env.JOB_NAME} #${env.BUILD_NUMBER}\n<${env.BUILD_URL}|Check Jenkins Logs>"
            )
        }
        always {
            bat 'docker logout || exit /b 0'
        }
    }
}
