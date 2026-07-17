#!/usr/bin/env groovy

// ============================================================================
// PIPELINE DEFINITION
// ============================================================================

pipeline {

    agent {
        label "${params.AGENT_LABEL}"
    }

    parameters {
        string(name: 'AGENT_LABEL', defaultValue: 'built-in', trim: true, description: 'Jenkins agent label to run on')
        string(name: 'BRANCH_NAME', defaultValue: 'Undefined', trim: true, description: 'Git branch to checkout')
        string(name: 'ENVIRONMENT', defaultValue: 'qa', trim: true, description: 'Target environment (dev, qa, stg, prod)')
        string(name: 'INVOICE_BRANCH', defaultValue: 'main', trim: true, description: 'Git branch of the aziron-invoice-ui remote to build')
    }

    options {
        buildDiscarder(logRotator(numToKeepStr: '20'))
        timestamps()
        timeout(time: 2, unit: 'HOURS')
        disableConcurrentBuilds()
    }

    environment {
        // Pipeline configuration
        PIPELINE_NAME = "deploy-aziron-ui"
        DOCKER_NETWORK = "aziron-network"
        // BRANCH_NAME = "${params.BRANCH_NAME}"
        // Build metadata
        // Use Jenkins automatic variables: CHANGE_BRANCH for PRs, BRANCH_NAME for branches
        GIT_BRANCH = "${env.CHANGE_BRANCH ?: env.BRANCH_NAME ?: params.BRANCH_NAME}"
        
        // Configuration
        ENVIRONMENT = "${params.ENVIRONMENT}"

        // SonarQube configuration
        SONAR_PROJECT_KEY = "Aziron-UI"
        SONAR_PROJECT_NAME = "Aziron UI"
        SONAR_QUALITY_GATE = "Aziron-UI-QG"

        // Repository configuration
        GIT_REPO_URL = "https://github.com/MsysTechnologiesllc/aziron-ui.git"
        GIT_REPO_OWNER = "MsysTechnologiesllc"
        GIT_REPO_NAME = "aziron-ui"
        // Invoice microfrontend remote (built and served under /invoice-mf/).
        GIT_REPO_URL_INVOICE = "https://github.com/MsysTechnologiesllc/aziron-invoice-ui.git"

        // Docker configuration
        AZIRON_UI_IMAGE_NAME = "aziron-ui"
        AZIRON_UI_CONTAINER_NAME = "aziron-ui"

        // Required Credentials (configured in Jenkins)
        // - github-api-token: GitHub API token with repo access
        // - github-user_token: GitHub token used to clone host + invoice repos
        // - sonarqube-token: SonarQube authentication token
        // - azure-client-id: Microsoft Azure Application (Client) ID for OAuth (inlined at BUILD time)
        // - azure-tenant-id: Microsoft Azure Directory (Tenant) ID for OAuth (inlined at BUILD time)
        // - gitlab-npm-token: GitLab deploy token to install @aziron/webkit from the Package Registry
        
        COVERAGE_THRESHOLD = 80
        RUN_UNIT_TESTS = 'true'
    }

    stages {
        stage('Checkout & Initialize') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    script {
                        try {
                            // Checkout
                            checkoutSourceCode()
                            
                            def gitCommitFull = sh(
                                script: "git rev-parse HEAD",
                                returnStdout: true
                            ).trim()
                            
                            def gitCommitShort = sh(
                                script: "git rev-parse --short HEAD",
                                returnStdout: true
                            ).trim()

                            def host_ip = sh(
                                script: 'ip route get 1 | awk \'{print $7}\'', 
                                returnStdout: true
                            ).trim()
                            
                            def build_ts = sh(
                                script: "date -u +%Y%m%d_%H%M%S", 
                                returnStdout: true
                            ).trim()

                            echo "DEBUG git commit full: '${gitCommitFull}'"
                            echo "DEBUG git commit short: '${gitCommitShort}'"
                            echo "DEBUG host ip before sonarUrl: '${host_ip}'"
                            echo "DEBUG build timestamp: '${build_ts}'"

                            // GitHub API requires FULL commit hash (40 chars)
                            env.GIT_COMMIT = gitCommitFull
                            env.GIT_COMMIT_SHORT = gitCommitShort
                            env.HOST_IP = host_ip
                            env.BUILD_TIMESTAMP = build_ts
                            env.SONAR_HOST_URL = "http://${host_ip}:9000"

                            echo "✅ SONAR_HOST_URL set to: ${SONAR_HOST_URL}"

                            sendGitHubStatus('01-Checkout', 'pending', 'Running Checkout & Initialize...')

                            env.VERSION = "${env.ENVIRONMENT}-${env.BUILD_NUMBER}-${gitCommitShort}"
            
                            echo "Version: ${env.VERSION}"

                            initializePipeline()
                            installNode()
                            validateEnvironment()
                        
                            sendGitHubStatus('01-Checkout', 'success', 'Checkout & Initialize passed')
                        } catch (Exception e) {
                            env.FAILED_STAGE = "Checkout & Initialize"
                            env.FAILED_ERROR = e.message
                            error "Stage failed: ${e.message}"
                        }
                    }
                }
            }
        }

        stage('Cleanup Previous Deployment') {
            steps {
                script {
                    try {
                        sendGitHubStatus('02-Cleanup', 'pending', 'Cleaning up previous deployment...')
                        cleanupPreviousDeployment()
                        sendGitHubStatus('02-Cleanup', 'success', 'Cleanup completed')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Cleanup Previous Deployment"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Build Invoice Remote') {
            steps {
                script {
                    try {
                        sendGitHubStatus('03-Build-Invoice', 'pending', 'Building invoice microfrontend remote...')
                        buildInvoiceRemote()
                        sendGitHubStatus('03-Build-Invoice', 'success', 'Invoice remote built')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Build Invoice Remote"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Build Docker Images') {
            steps {
                script {
                    try {
                        sendGitHubStatus('04-Build-Images', 'pending', 'Building Docker images...')
                        buildDockerImages()
                        sendGitHubStatus('04-Build-Images', 'success', 'Docker images built')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Build Docker Images"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Deploy Aziron UI') {
            steps {
                script {
                    try {
                        sendGitHubStatus('04-Deploy-UI', 'pending', 'Deploying UI...')
                        deployServices()
                        sendGitHubStatus('04-Deploy-UI', 'success', 'UI deployed')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Deploy Aziron UI"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Validate Deployment') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    script {
                        try {
                            sendGitHubStatus('05-Validate-Deployment', 'pending', 'Validating Deployment Health...')
                            validateDeployment()
                            sendGitHubStatus('05-Validate-Deployment', 'success', 'Deployment is healthy')
                        } catch (Exception e) {
                            env.FAILED_STAGE = "Validate Deployment"
                            env.FAILED_ERROR = e.message
                            error "Stage failed: ${e.message}"
                        }
                    }
                }
            }
        }

        stage('Run Unit Tests') {
            when {
                expression { env.ENVIRONMENT == 'qa' && env.RUN_UNIT_TESTS == 'true' }
            }
            steps {
                timeout(time: 40, unit: 'MINUTES') {
                    script {
                        try {
                            sendGitHubStatus('06-Unit-Tests', 'pending', 'Running unit tests...')
                            runUnitTests()
                            sendGitHubStatus('06-Unit-Tests', 'success', 'Unit tests passed')
                        } catch (Exception e) {
                            env.FAILED_STAGE = "Run Unit Tests"
                            env.FAILED_ERROR = e.message
                            error "Stage failed: ${e.message}"
                        }
                    }
                }
            }
        }
        
        // stage('Run E2E Tests') {
        //     when {
        //         expression { env.ENVIRONMENT == 'qa' }
        //     }
        //     steps {
        //         timeout(time: 40, unit: 'MINUTES') {
        //             script {
        //                 runE2ETests()
        //             }
        //         }
        //     }
        // }

        stage('Generate Coverage Report') {
            when {
                expression { env.ENVIRONMENT == 'qa' && env.RUN_UNIT_TESTS == 'true' }
            }
            steps {
                script {
                    try {
                        sendGitHubStatus('07-Coverage', 'pending', 'Generating coverage report...')
                        generateCoverageReport()
                        sendGitHubStatus('07-Coverage', 'success', 'Coverage report generated')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Generate Coverage Report"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                script {
                    try {
                        sendGitHubStatus('08-SonarQube-Analysis', 'pending', 'Running SonarQube Analysis...')
                        runSonarQubeAnalysis()
                        sendGitHubStatus('08-SonarQube-Analysis', 'success', 'SonarQube Analysis completed')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "SonarQube Analysis"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Setup Quality Gate') {
            steps {
                script {
                    try {
                        sendGitHubStatus('09-Setup-Quality-Gate', 'pending', 'Setting up Quality Gate...')
                        setupQualityGate()
                        sendGitHubStatus('09-Setup-Quality-Gate', 'success', 'Quality Gate setup completed')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Setup Quality Gate"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Quality Gate Check') {
            when { 
                expression { env.ENVIRONMENT == 'qa' } 
            }
            steps {
                script {
                    try {
                        sendGitHubStatus('10-Quality-Gate-Check', 'pending', 'Checking Quality Gate...')
                        checkQualityGate()
                        sendGitHubStatus('10-Quality-Gate-Check', 'success', 'Quality Gate check passed')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Quality Gate Check"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }

        stage('Display Deployment Info') {
            steps {
                script {
                    try {
                        sendGitHubStatus('11-Summary', 'pending', 'Displaying deployment info...')
                        displayDeploymentInfo()
                        sendGitHubStatus('11-Summary', 'success', 'Deployment info displayed')
                    } catch (Exception e) {
                        env.FAILED_STAGE = "Display Deployment Info"
                        env.FAILED_ERROR = e.message
                        error "Stage failed: ${e.message}"
                    }
                }
            }
        }
    }

    post {
        aborted {
            node("${params.AGENT_LABEL}") {
                script {
                    sendGitHubStatus('Pipeline', 'failure', 'Build was manually aborted')
                    echo "❌ Pipeline was manually aborted"
                }
            }
        }
        success {
            node("${params.AGENT_LABEL}") {
                script {
                  echo """
                  ═══════════════════════════════════════════════════════════════════
                  ✅ PIPELINE EXECUTION SUCCESSFUL
                  ═══════════════════════════════════════════════════════════════════
                  Build:          ${BUILD_NUMBER}
                  Environment:    ${ENVIRONMENT}
                  Version:        ${VERSION}
                  ═══════════════════════════════════════════════════════════════════
                  """
                }
            }
        }

        failure {
            node("${params.AGENT_LABEL}") {
                script {
                    def failedStage = env.FAILED_STAGE ?: 'Unknown Stage'
                    def failedError = env.FAILED_ERROR ?: 'No error details available'
                    
                    echo """
                    ╔═══════════════════════════════════════════════════════════════╗
                    ║                    ❌ PIPELINE FAILED                          ║
                    ╚═══════════════════════════════════════════════════════════════╝
                    
                    🔴 Failed Stage: ${failedStage}
                    ⚠️  Error: ${failedError}
                    
                    📋 Build Details:
                       Build Number: #${BUILD_NUMBER}
                       Environment: ${ENVIRONMENT}
                       Branch: ${GIT_BRANCH}
                       
                    🔗 View Full Logs: ${BUILD_URL}console
                    """
                    
                    // Send GitHub status with error details (limited to 140 chars)
                    def truncatedError = failedError.take(80)
                    def statusDesc = "${failedStage}: ${truncatedError}".take(140)
                    try {
                        sendGitHubStatus(failedStage, 'failure', statusDesc)
                    } catch (Exception e) {
                        echo "⚠️ Failed to send GitHub status: ${e.message}"
                    }
                }
            }
        }

        always {
            node("${params.AGENT_LABEL}") {
                script {
                    try {
                        // Archive test results and metrics as build artifacts
                        archiveArtifacts artifacts: 'unit-test-results.txt, unit-test-report.txt, failed_metrics.txt', 
                                          allowEmptyArchive: true,
                                          onlyIfSuccessful: false
                    } catch (Exception e) {
                        echo "Warning: Failed to archive artifacts: ${e.message}"
                    }
                    
                    try {
                        // Clean up unpacked Node.js folder to avoid workspace bloat
                        sh '''
                            # Remove unpacked Node.js folder if it exists
                            rm -rf node-v22.22.2-linux-x64/
                            echo "✅ Cleaned up Node.js temporary files from workspace"
                        '''
                    } catch (Exception e) {
                        echo "Warning: Failed to clean up Node.js folder: ${e.message}"
                    }
                }
                
                cleanWs()
                echo "Pipeline completed - Duration: ${currentBuild.durationString.replaceAll(' and counting', '')}"
            }
        }
    }
}

// ============================================================================
// PIPELINE FUNCTIONS
// ============================================================================

void sendGitHubStatus(String context, String state, String description) {
    try {
        // GitHub API requires FULL commit hash (40 chars), not short hash
        def commitSha = env.GIT_COMMIT?.trim()

        if (!commitSha) {
            try {
                commitSha = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
            } catch (Exception ignored) {
                commitSha = null
            }
        }
        if (!commitSha) {
            println "⚠️  Skipping GitHub status for ${context}: unable to determine commit SHA"
            return
        }
        def shortCommitSha = commitSha.length() > 7 ? commitSha.substring(0, 7) : commitSha
        
        println "📝 Sending GitHub status for ${context}: state=${state}, commit=${shortCommitSha}"
        
        def cleanDesc = description.replaceAll(/[\uD800-\uDBFF][\uDC00-\uDFFF]/, '')
        // Escape special characters in description for JSON payload
        def escapedDesc = cleanDesc.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n')
        
        withCredentials([string(credentialsId: 'github-api-token', variable: 'GH_TOKEN')]) {
            def payload = """
            {
                "state": "${state}",
                "description": "${escapedDesc}",
                "context": "${context}",
                "target_url": "${BUILD_URL}"
            }
            """
            
            def response = sh(
                script: """
                    curl -s -w "\\n%{http_code}" -X POST \\
                    -H "Authorization: token \${GH_TOKEN}" \\
                    -H "Accept: application/vnd.github.v3+json" \\
                    -H "Content-Type: application/json" \\
                    "https://api.github.com/repos/${GIT_REPO_OWNER}/${GIT_REPO_NAME}/statuses/${commitSha}" \\
                    --data-binary @- <<'EOF'
${payload}
EOF
                """,
                returnStdout: true
            ).trim()
            
            def lines = response.split('\n')
            def httpCode = lines[-1]
            def body = lines.size() > 1 ? lines[0..-2].join('\n') : ''
            
            if (httpCode == '201' || httpCode == '200') {
                println "GitHub status sent: ${context} -> ${state}"
            } else {
                println "GitHub API response (${httpCode}): ${body}"
            }
        }
    } catch (Exception e) {
        // Log but don't fail the pipeline - GitHub status updates are nice-to-have, not critical
        println "Failed to send GitHub status (non-fatal): ${e.message}"
    }
}

void initializePipeline() {
    try {
        println "═══════════════════════════════════════════════════════════════"
        println "  ${PIPELINE_NAME}"
        println "═══════════════════════════════════════════════════════════════"
        println ""
        println "  Build #${BUILD_NUMBER}"
        println "  Branch: ${GIT_BRANCH}"
        println "  Version: ${VERSION}"
        println "  Environment: ${ENVIRONMENT}"
        println ""
        println "═══════════════════════════════════════════════════════════════"
        println ""

        currentBuild.description = "Branch: ${GIT_BRANCH} | Build: #${BUILD_NUMBER} | ${VERSION}"
    } catch (Exception e) {
        error "Pipeline initialization failed: ${e.message}"
    }
}

void checkoutSourceCode() {
    try {
        println "Checking out source code from ${GIT_REPO_URL}..."

        sh '''
        git config --global --add safe.directory `pwd`
        '''

        checkout([
            $class: 'GitSCM',
            branches: [[name: "*/${GIT_BRANCH}"]],
            userRemoteConfigs: [[
                url: GIT_REPO_URL,
                credentialsId: 'github-user_token'
            ]]
        ])

        sh '''
            echo "Repository: ${GIT_REPO_URL}"
            echo "Branch: $(git rev-parse --abbrev-ref HEAD)"
            echo "Commit: $(git log -1 --oneline)"
            echo "Author: $(git log -1 --format='%an')"
            echo "Workspace: ${WORKSPACE}"
        '''

        println "✓ Source code checkout completed"
    } catch (Exception e) {
        error "Source code checkout failed: ${e.message}"
    }
}

void validateEnvironment() {
    try {
        println "Validating build environment..."

        sh '''
            echo "Docker version:"
            docker --version || exit 1

            echo ""
            echo "Docker Compose version:"
            docker compose --version || exit 1

            echo ""
            echo "Checking required tools..."
            jq --version >/dev/null 2>&1 || (echo "ERROR: jq is required but not installed" && exit 1)
            echo "✓ jq"
            
            echo ""
            echo "System resources:"
            echo "Disk available: $(df -h / | tail -1 | awk '{print $4}')"
            echo "Memory available: $(free -h | grep Mem | awk '{print $7}')"
            
            echo ""
            echo "Checking required files..."
            [ -f "package.json" ] && echo "✅ package.json found" || exit 1
            [ -f "Dockerfile" ] && echo "✅ Dockerfile found" || exit 1
        '''

        println "✓ Environment validation completed"
    } catch (Exception e) {
        error "Environment validation failed: ${e.message}"
    }
}

void cleanupPreviousDeployment() {
    try {
        sh '''#!/bin/bash
            set +e
            echo "🧹 Cleaning up previous deployments..."

            docker network disconnect -f ${DOCKER_NETWORK} ${AZIRON_UI_CONTAINER_NAME} 2>/dev/null || true

            # Remove previous containers by fixed names
            docker stop ${AZIRON_UI_CONTAINER_NAME} 2>/dev/null || true
            docker rm -f ${AZIRON_UI_CONTAINER_NAME} 2>/dev/null || true
            echo "   ✓ Containers removed"

            # Keep 2 newest versions of each image, remove older ones
            docker images --format "{{.Repository}}:{{.Tag}}" | grep "^${AZIRON_UI_IMAGE_NAME}:" | tail -n +3 | xargs -r docker rmi -f

            echo ""
            echo "✅ Cleanup completed"
        '''

        println "✓ Previous deployment cleanup completed"
    } catch (Exception e) {
        error "Cleanup failed: ${e.message}"
    }
}

void buildInvoiceRemote() {
    try {
        // Check out the invoice remote repo into a subdir of the host workspace.
        // INVOICE_BRANCH is separate from the host branch because the two repos
        // version independently.
        dir('aziron-invoice-ui') {
            checkout([
                $class: 'GitSCM',
                branches: [[name: "*/${params.INVOICE_BRANCH}"]],
                userRemoteConfigs: [[
                    url: GIT_REPO_URL_INVOICE,
                    credentialsId: 'github-user_token'
                ]]
            ])
        }

        // GITLAB_NPM_TOKEN (set below via `pnpm config set` at the user level) authorizes
        // installing @aziron/webkit from the GitLab Package Registry.
        withCredentials([
            string(credentialsId: 'gitlab-npm-token', variable: 'GITLAB_NPM_TOKEN')
        ]) {
            sh '''#!/bin/bash
                set -e
                echo "📦 Building invoice microfrontend remote..."

                # pnpm via corepack (Node was installed earlier by installNode()).
                corepack enable
                corepack prepare pnpm@latest --activate

                # gitlab.aziro.com sits behind Cloudflare and presents a Cloudflare Origin
                # cert that Node doesn't trust by default. Point Node at the committed
                # public Cloudflare Origin CA root so pnpm's TLS to the registry succeeds.
                # NODE_EXTRA_CA_CERTS *adds* to the default CAs (public npmjs.org still works).
                export NODE_EXTRA_CA_CERTS="${WORKSPACE}/ci/cf-origin-root.pem"

                cd aziron-invoice-ui

                # The project .npmrc only maps the @aziron scope to the GitLab registry.
                # pnpm refuses to expand env-var auth tokens from a committed project
                # .npmrc, so set the token at the USER level (writes ~/.npmrc, which pnpm
                # trusts). This resolves @aziron/webkit from the registry.
                pnpm config set "//gitlab.aziro.com/api/v4/projects/74/packages/npm/:_authToken" "${GITLAB_NPM_TOKEN}"

                pnpm install

                # Build with the sub-path base so remoteEntry.js and its chunks resolve
                # under /invoice-mf/ once served by the host nginx.
                VITE_INVOICE_BASE=/invoice-mf/ pnpm build

                cd ..

                # Stage the built remote where the host Dockerfile copies it from.
                rm -rf invoice-mf-dist
                cp -r aziron-invoice-ui/dist invoice-mf-dist
                echo "✅ Invoice remote staged into ./invoice-mf-dist"
                ls -la invoice-mf-dist | head -n 20
            '''
        }

        println "✓ Invoice remote build completed"
    } catch (Exception e) {
        error "Invoice remote build failed: ${e.message}"
    }
}

void buildDockerImages() {
    try {
        // Per-environment, NON-SECRET build config. There are no committed .env.<mode>
        // files; Vite inlines these VITE_* values from the build args below.
        env.BUILD_MODE = (env.ENVIRONMENT == 'prod') ? 'production' : 'staging'
        env.VITE_ENV = (env.ENVIRONMENT == 'prod') ? 'prod' : 'stg'
        // ONLY for the cross-app SSO handoff (/sso/handoff) that hands a token to a
        // SEPARATE app (e.g. Visitor Management). NOT this app's own host, and unrelated
        // to stg01/stg02. If used, set to that external app's exact origin(s), comma-
        // separated. Left empty = handoff disabled (fail-closed), safe default.
        env.VITE_EXTERNAL_REDIRECT_ALLOWLIST = ''
        // Enable invoice routes to load from the Module Federation remote built in
        // the Build Invoice Remote stage and served from /invoice-mf/remoteEntry.js.
        env.VITE_INVOICE_MFE_ENABLED = 'true'
        // Google OAuth client id is public and constant across environments.
        env.VITE_GOOGLE_CLIENT_ID = '494839151462-008elo6pc57uhb7j84k2sfslktistgir.apps.googleusercontent.com'
        echo "Build: mode=${env.BUILD_MODE} VITE_ENV=${env.VITE_ENV} invoiceMfe=${env.VITE_INVOICE_MFE_ENABLED} allowlist=${env.VITE_EXTERNAL_REDIRECT_ALLOWLIST}"

        // OAuth identifiers must be inlined at BUILD time (a static Vite bundle cannot
        // read runtime container env), so they are passed as Docker build args here.
        withCredentials([
            string(credentialsId: 'azure-client-id', variable: 'AZURE_CLIENT_ID'),
            string(credentialsId: 'azure-tenant-id', variable: 'AZURE_TENANT_ID')
        ]) {
        sh '''#!/bin/bash
            set -e

            CONFIG_FILE="nginx/default.conf"
            CONFIG_BACKUP="$(mktemp)"
            cp "${CONFIG_FILE}" "${CONFIG_BACKUP}"
            trap 'cp "${CONFIG_BACKUP}" "${CONFIG_FILE}"; rm -f "${CONFIG_BACKUP}"' EXIT

            # Change server_name
            sed -i "s/server_name stg01.aziro.com 172.30.36.100 localhost _;/server_name localhost _;/" "${CONFIG_FILE}"
            
            # Replace hardcoded IP with environment variable
            sed -i "s|proxy_pass http://172.30.36.100:8080;|proxy_pass http://${HOST_IP}:8080;|" "${CONFIG_FILE}"
            
            # Verify changes
            echo "✅ nginx config updated:"
            grep "server_name" "${CONFIG_FILE}"
            grep "proxy_pass" "${CONFIG_FILE}"
            
            echo "🏗️ Building Docker image..."
            
            docker network create "${DOCKER_NETWORK}" 2>/dev/null || echo "Network already exists"
            
            echo "[*] Building Aziron UI Image..."
            docker build \
                -t "${AZIRON_UI_IMAGE_NAME}:latest" \
                -t "${AZIRON_UI_IMAGE_NAME}:${VERSION}" \
                -f Dockerfile \
                --build-arg BUILD_MODE="${BUILD_MODE}" \
                --build-arg VITE_ENV="${VITE_ENV}" \
                --build-arg VITE_EXTERNAL_REDIRECT_ALLOWLIST="${VITE_EXTERNAL_REDIRECT_ALLOWLIST}" \
                --build-arg VITE_INVOICE_MFE_ENABLED="${VITE_INVOICE_MFE_ENABLED}" \
                --build-arg VITE_GOOGLE_CLIENT_ID="${VITE_GOOGLE_CLIENT_ID}" \
                --build-arg VITE_MICROSOFT_CLIENT_ID="${AZURE_CLIENT_ID}" \
                --build-arg VITE_MICROSOFT_TENANT_ID="${AZURE_TENANT_ID}" \
                --no-cache .
            echo "✅ Aziron UI image built (locally)"

            echo ""
            echo "📋 Built Images:"
            docker images | grep -E "(${AZIRON_UI_IMAGE_NAME})"
        '''
        }

        println "✓ Docker image build completed"
    } catch (Exception e) {
        error "Docker image build failed: ${e.message}"
    }
}

void deployServices() {
    try {
            // OAuth identifiers are baked into the static bundle at build time (see
            // buildDockerImages), so no VITE_* env is injected at container runtime.
            sh '''#!/bin/bash
                set -e
                echo "🚀 Deploying Aziron UI"

                docker run -d \
                      --name ${AZIRON_UI_CONTAINER_NAME} \
                      --restart unless-stopped \
                      --network ${DOCKER_NETWORK} \
                      -p 81:80 \
                      -e "NODE_ENV=${ENVIRONMENT}" \
                      --health-cmd='wget --no-verbose --tries=1 --spider http://localhost/health' \
                      --health-interval=30s \
                      --health-timeout=10s \
                      --health-retries=3 \
                      --health-start-period=10s \
                      ${AZIRON_UI_IMAGE_NAME}:${VERSION}
            
            MAX_WAIT_SECONDS=120
            POLL_INTERVAL_SECONDS=5
            ELAPSED_SECONDS=0
            while true; do
                HEALTH_STATUS=$(docker inspect --format '{{.State.Health.Status}}' "${AZIRON_UI_CONTAINER_NAME}" 2>/dev/null || true)
                if [ "$HEALTH_STATUS" = "healthy" ]; then
                    break
                fi
                if [ "$HEALTH_STATUS" = "unhealthy" ]; then
                    echo "❌ Container became unhealthy: ${AZIRON_UI_CONTAINER_NAME}"
                    docker inspect "${AZIRON_UI_CONTAINER_NAME}"
                    exit 1
                fi
                if [ "$ELAPSED_SECONDS" -ge "$MAX_WAIT_SECONDS" ]; then
                    echo "❌ Timed out waiting for container to become healthy: ${AZIRON_UI_CONTAINER_NAME}"
                    docker inspect "${AZIRON_UI_CONTAINER_NAME}"
                    exit 1
                fi
                sleep "$POLL_INTERVAL_SECONDS"
                ELAPSED_SECONDS=$((ELAPSED_SECONDS + POLL_INTERVAL_SECONDS))
            done

                docker ps --filter "name=^${AZIRON_UI_CONTAINER_NAME}$" --format "✅ Deployed: {{.Names}} ({{.Image}}) - {{.Status}}"
            '''
    } catch (Exception e) {
        error "Service deployment failed: ${e.message}"
    }
}

void validateDeployment() {
    try {
        sh '''#!/bin/bash
            set -e
            CONTAINER_ID=$(docker ps --filter "name=^${AZIRON_UI_CONTAINER_NAME}$" -q)
            if [ -n "$CONTAINER_ID" ]; then
                STATUS=$(docker ps --filter "name=^${AZIRON_UI_CONTAINER_NAME}$" --format "{{.Status}}")
                IMAGE=$(docker ps --filter "name=^${AZIRON_UI_CONTAINER_NAME}$" --format "{{.Image}}")
                echo "✅ Deployment validated"
                echo "   Container: ${AZIRON_UI_CONTAINER_NAME}"
                echo "   Image:     $IMAGE"
                echo "   Status:    $STATUS"
                echo "   URL:       http://${HOST_IP}:81"

                BASE_URL="http://${HOST_IP}:81"
                REMOTE_ENTRY_URL="${BASE_URL}/invoice-mf/remoteEntry.js"
                INVOICE_ROUTE_URL="${BASE_URL}/invoice-reports"
                REMOTE_ENTRY_BODY="$(mktemp)"
                INVOICE_ROUTE_BODY="$(mktemp)"
                trap 'rm -f "${REMOTE_ENTRY_BODY}" "${INVOICE_ROUTE_BODY}"' EXIT

                echo "Validating invoice remote entry: ${REMOTE_ENTRY_URL}"
                wget --quiet --output-document "${REMOTE_ENTRY_BODY}" "${REMOTE_ENTRY_URL}"
                if [ ! -s "${REMOTE_ENTRY_BODY}" ]; then
                    echo "Invoice remoteEntry.js is empty: ${REMOTE_ENTRY_URL}"
                    exit 1
                fi
                if grep -Eiq '<!doctype|<html' "${REMOTE_ENTRY_BODY}"; then
                    echo "Invoice remoteEntry.js returned HTML instead of JavaScript"
                    exit 1
                fi
                echo "Invoice remoteEntry.js is available"

                echo "Validating invoice route SPA response: ${INVOICE_ROUTE_URL}"
                wget --quiet --output-document "${INVOICE_ROUTE_BODY}" "${INVOICE_ROUTE_URL}"
                if [ ! -s "${INVOICE_ROUTE_BODY}" ]; then
                    echo "Invoice route returned an empty response: ${INVOICE_ROUTE_URL}"
                    exit 1
                fi
                if ! grep -Eq '<div id="root"|type="module"|/assets/' "${INVOICE_ROUTE_BODY}"; then
                    echo "Invoice route did not return the expected host SPA shell"
                    exit 1
                fi
                echo "Invoice route serves the host SPA shell"
            else
                echo "❌ Container not running: ${AZIRON_UI_CONTAINER_NAME}"
                exit 1
            fi
        '''
    } catch (Exception e) {
        error "Deployment validation failed: ${e.message}"
    }
}

void displayDeploymentInfo() {
    try {
        sh '''#!/bin/bash
            echo ""
            echo "╔═══════════════════════════════════════════════════════════════════╗"
            echo "║              🎉 DEPLOYMENT SUCCESSFUL                             ║"
            echo "╚═══════════════════════════════════════════════════════════════════╝"
            echo ""
            echo "📦 Deployment Details:"
            echo "   Environment:      ${ENVIRONMENT}"
            echo "   Version:          ${VERSION}"
            echo ""
            echo "📝 Built Images:"
            echo "   Aziron-UI Server:        ${AZIRON_UI_IMAGE_NAME}:${VERSION}"
            echo ""
            echo "🔗 Service URLs:"
            echo "   Aziron-UI Server:        http://${HOST_IP}:81"
            echo ""
        '''
    } catch (Exception e) {
        echo "Warning: Could not display deployment info: ${e.message}"
        return
    }
}

void runUnitTests() {
    try {
        println ""
        println "═══════════════════════════════════════════════════════════════"
        println "  RUNNING Unit TESTS WITH COVERAGE GATE"
        println "═══════════════════════════════════════════════════════════════"
        println ""

        sh '''#!/bin/bash
            set -e
            echo "Running Unit tests for QA environment..."
            echo "Environment: ${ENVIRONMENT}"
            echo "Target Server: http://${HOST_IP}:81"
            echo ""
            
            export PATH=$PWD/node-v22.22.2-linux-x64/bin:$PATH
            
            echo "--- Runtime Versions ---"
            echo "Node: $(node -v)"
            echo "NPM:  $(npm -v)"
            echo "------------------------"
            
            # Install dependencies and run unit tests once with coverage enabled
            npm install

            # Run a single Vitest invocation so the captured results and coverage
            # report come from the same test execution
            npx vitest run --coverage 2>&1 | tee unit-test-results.txt

            echo ""
            echo "✓ Unit Tests execution completed"
        '''
        
        // Extract test results and check coverage gate
        checkUnitTestsResults()
        
        println "✓ Unit tests with coverage gate completed successfully"
    } catch (Exception e) {
        error "Unit Tests execution failed: ${e.message}"
    }
}

void runE2ETests() {
    try {
        println ""
        println "═══════════════════════════════════════════════════════════════"
        println "  RUNNING E2E TESTS"
        println "═══════════════════════════════════════════════════════════════"
        println ""

        sh '''
            echo "Running E2E tests for QA environment..."
            echo "Environment: ${ENVIRONMENT}"
            echo "Target Server: http://${HOST_IP}:81"
            
            export PATH=$PWD/node-v22.22.2-linux-x64/bin:$PATH
            
            echo "--- Runtime Versions ---"
            echo "Node: $(node -v)"
            echo "NPM:  $(npm -v)"
            echo "------------------------"
            
            # Add the Logic
            mkdir -p .playwright
            export PLAYWRIGHT_BROWSERS_PATH=$(pwd)/.playwright
            npm install
            npx playwright install
            npm run test:e2e
            
            echo ""
            echo "✓ E2E Tests execution completed"
        '''

        println "✓ E2E tests completed successfully"
    } catch (Exception e) {
        error "E2E Tests execution failed: ${e.message}"
    }
}

void checkUnitTestsResults() {
    try {
        println ""
        println "═══════════════════════════════════════════════════════════════"
        println "  CHECKING UNIT TESTS (Threshold: ${COVERAGE_THRESHOLD}%)"
        println "═══════════════════════════════════════════════════════════════"
        println ""
        
        timeout(time: 5, unit: 'MINUTES') {
            sh '''#!/bin/bash
                set -e
                
                echo "📊 Unit Test Condition Check"
                echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
                echo ""
                
                # Parse test results from npm run test:unit:ui output
                # Format: "Tests  X failed | Y passed"
                
                if [ ! -f "unit-test-results.txt" ]; then
                    echo "⚠️  No test results file found"
                    exit 1
                fi
                
                TEST_OUTPUT=$(cat unit-test-results.txt 2>/dev/null || echo "")
                
                # Parse test results from vitest output
                # Format can be: "Tests  1436 passed (1436)" or "Tests  X failed | Y passed"
                # Grep patterns work with ANSI codes present
                
                # Find the Tests summary line
                TESTS_LINE=$(echo "$TEST_OUTPUT" | grep "Tests.*passed" | tail -1 || echo "")
                
                # Extract passed count
                TESTS_PASSED=$(echo "$TESTS_LINE" | grep -oE "[0-9]+ passed" | grep -oE "[0-9]+" | head -1 || echo "")
                
                # Extract failed count (may not exist if all tests pass)
                TESTS_FAILED=$(echo "$TESTS_LINE" | grep -oE "[0-9]+ failed" | grep -oE "[0-9]+" | head -1 || echo "")
                
                # Set defaults for empty values
                if [ -z "$TESTS_PASSED" ]; then
                    TESTS_PASSED=0
                fi
                if [ -z "$TESTS_FAILED" ]; then
                    TESTS_FAILED=0
                fi
                
                TOTAL_TESTS=$((TESTS_PASSED + TESTS_FAILED))
                
                if [ "$TOTAL_TESTS" -gt 0 ]; then
                    PASS_RATE=$((TESTS_PASSED * 100 / TOTAL_TESTS))
                else
                    PASS_RATE=0
                fi
                
                echo "📋 Unit Test Results Summary:"
                echo "   ✅ Tests Passed:  $TESTS_PASSED"
                echo "   ❌ Tests Failed:  $TESTS_FAILED"
                echo "   📊 Total Tests:   $TOTAL_TESTS"
                echo "   📈 Pass Rate:     ${PASS_RATE}%"
                echo ""
                
                # Gate Condition: All tests must pass (zero failures)
                echo "🎯 Gate Condition: All unit tests must pass (zero failures allowed)"
                echo ""
                
                # Create status report (build artifact)
                cat > unit-test-report.txt << EOF
=================================================================
UNIT TESTS REPORT
=================================================================
Build Number: ${BUILD_NUMBER}
Environment: ${ENVIRONMENT}
Timestamp: $(date)

TEST RESULTS:
  ✅ Tests Passed:  $TESTS_PASSED
  ❌ Tests Failed:  $TESTS_FAILED
  📊 Total Tests:   $TOTAL_TESTS
  📈 Pass Rate:     ${PASS_RATE}%

GATE CONDITION:
  Requirement: Zero test failures
  Actual Failures: $TESTS_FAILED

EOF
                
                if [ "$TESTS_FAILED" -eq 0 ]; then
                    echo "✅ SUCCESS - Unit Test PASSED"
                    echo "   All ${TOTAL_TESTS} tests passed (0 failures)"
                    echo "   Status: PASSED" >> unit-test-report.txt
                    echo ""
                else
                    echo "❌ FAILED - Unit Test Gate FAILED"
                    echo "   Failed tests: $TESTS_FAILED out of $TOTAL_TESTS"
                    echo "   Status: FAILED" >> unit-test-report.txt
                    echo ""
                    exit 1
                fi
            '''
        }
        
        println "✅ Unit test coverage gate check completed successfully"
    } catch (Exception e) {
        error "Unit test coverage gate check failed: ${e.message}"
    }
}

void runSonarQubeAnalysis() {
    try {
        println "🔍 Running SonarQube code analysis..."
        println ""
        // Create sonar-project.properties with proper variable expansion
        sh '''#!/bin/bash
            cat > sonar-project.properties << EOF
sonar.projectKey=${SONAR_PROJECT_KEY}
sonar.projectName=${SONAR_PROJECT_NAME}
sonar.projectVersion=${VERSION}
sonar.sources=src
sonar.exclusions=**/node_modules/**,**/dist/**,**/build/**,**/coverage/**,**/sonar-scanner*,**/.scannerwork/**,**/bin/**,**/*.min.js,**/vendor/**
sonar.test.inclusions=**/__tests__/**,**/*.spec.js,**/*.test.js
sonar.javascript.lcov.reportPaths=coverage/lcov.info
sonar.sourceEncoding=UTF-8
EOF
            echo "✅ sonar-project.properties created"
        '''

        // Name of tool is 'sonar-scanner'.
        withSonarQubeEnv('SonarQube') {
            sh "${tool('sonar-scanner')}/bin/sonar-scanner"
        }
       
        println "✅ SonarQube analysis completed"
        println "📊 View report: ${SONAR_HOST_URL}/dashboard?id=${SONAR_PROJECT_KEY}"
    } catch (Exception e) {
        error "SonarQube analysis failed: ${e.message}"
    }
}

void setupQualityGate() {
    try {
        println "⚙️  Setting up SonarQube Quality Gate with ${COVERAGE_THRESHOLD}% coverage threshold..."
        println ""
        
        // Use withCredentials to securely pass the token
        withCredentials([string(credentialsId: 'sonarqube-token', variable: 'SONAR_TOKEN_CRED')]) {
            // Check if quality gate already exists
            def qgExists = sh(
                script: """
                    curl -s -u "${SONAR_TOKEN_CRED}": "${SONAR_HOST_URL}/api/qualitygates/show?name=${SONAR_QUALITY_GATE}" 2>/dev/null | jq -r '.name // ""'
                """,
                returnStdout: true
            ).trim()

            if (qgExists == "${SONAR_QUALITY_GATE}") {
                println "✅ Quality Gate '${SONAR_QUALITY_GATE}' already exists"
            } else {
                println "Creating Quality Gate '${SONAR_QUALITY_GATE}'..."
                sh """
                    curl -s -X POST -u "${SONAR_TOKEN_CRED}": \\
                    "${SONAR_HOST_URL}/api/qualitygates/create" \\
                    -d "name=${SONAR_QUALITY_GATE}" || echo "Quality gate creation failed"
                """
            }
            
            // Disable ignoreSmallChanges to ensure QG always evaluates
            println "Disabling ignoreSmallChanges for project..."
            sh """
                curl -s -X POST -u "${SONAR_TOKEN_CRED}": \\
                "${SONAR_HOST_URL}/api/settings/set" \\
                -d "key=sonar.qualitygate.ignoreSmallChanges" \\
                -d "value=false" \\
                -d "component=${SONAR_PROJECT_KEY}" || echo "Setting update failed"
            """
            
            // Always remove all existing conditions (SonarQube auto-injects CAYC conditions)
            println "Removing existing conditions for clean setup..."
            sh """
                curl -s -u "${SONAR_TOKEN_CRED}": "${SONAR_HOST_URL}/api/qualitygates/show?name=${SONAR_QUALITY_GATE}" 2>/dev/null | 
                jq -r '.conditions[].id // empty' | while read id; do
                    if [ ! -z "\$id" ]; then
                        curl -s -X POST -u "${SONAR_TOKEN_CRED}": \\
                        "${SONAR_HOST_URL}/api/qualitygates/delete_condition?id=\${id}" 2>/dev/null || true
                    fi
                done
            """
            
            // Add standard coverage condition (NOT new_coverage - it gets marked as CAYC and breaks evaluation)
            println "Adding standard coverage condition (LT ${COVERAGE_THRESHOLD}%)..."
            sh """
                curl -s -X POST -u "${SONAR_TOKEN_CRED}": \\
                "${SONAR_HOST_URL}/api/qualitygates/create_condition" \\
                -d "gateName=${SONAR_QUALITY_GATE}" \\
                -d "metric=coverage" \\
                -d "op=LT" \\
                -d "error=${COVERAGE_THRESHOLD}" || echo "Coverage condition creation failed"
            """
            
            // Associate quality gate with project
            println "Associating quality gate with project..."
            sh """
                curl -s -X POST -u "${SONAR_TOKEN_CRED}": \\
                "${SONAR_HOST_URL}/api/qualitygates/select" \\
                -d "gateName=${SONAR_QUALITY_GATE}" \\
                -d "projectKey=${SONAR_PROJECT_KEY}" || echo "Association failed"
            """
        }
        
        println "✅ Quality Gate setup completed"
        println "📊 View settings: ${SONAR_HOST_URL}/admin/qualitygates"
        println ""
    } catch (Exception e) {
        error "Quality Gate setup failed: ${e.message}"
    }
}

void checkQualityGate() {
    try {
        println "✋ Checking SonarQube Quality Gate..."
        println ""
        timeout(time: 2, unit: 'MINUTES') {
            sleep(2)  // Initial delay to let QG compute
            
            withCredentials([string(credentialsId: 'sonarqube-token', variable: 'SONAR_TOKEN_CRED')]) {
                // Direct API polling (bypasses plugin limitations)
                int maxAttempts = 24
                int attempt = 0
                boolean qgComplete = false
                
                while (attempt < maxAttempts && !qgComplete) {
                    attempt++
                    
                    // Call SonarQube API directly to get quality gate status
                    def qgResponse = sh(
                        script: """
                            curl -s -u "${SONAR_TOKEN_CRED}": "${SONAR_HOST_URL}/api/qualitygates/project_status?projectKey=${SONAR_PROJECT_KEY}" 2>/dev/null | jq -r '.projectStatus.status' 2>/dev/null || echo ""
                        """,
                        returnStdout: true
                    ).trim()
                    
                    if (qgResponse == 'OK') {
                        println "✅ Quality Gate PASSED"
                        qgComplete = true
                    } else if (qgResponse == 'WARN') {
                        println "⚠️  Quality Gate WARNING"
                        println "🔗 Review: ${SONAR_HOST_URL}/dashboard?id=${SONAR_PROJECT_KEY}"
                        qgComplete = true
                    } else if (qgResponse == 'ERROR') {
                        println "❌ Quality Gate FAILED"
                        println "🔗 Review: ${SONAR_HOST_URL}/dashboard?id=${SONAR_PROJECT_KEY}"
                        error "Quality Gate failed with ERROR status"
                    } else if (qgResponse == '') {
                        println "⏳ Quality Gate still computing (attempt ${attempt}/${maxAttempts})..."
                        sleep(5)
                    } else {
                        println "⏳ QG Status: ${qgResponse} (attempt ${attempt}/${maxAttempts})..."
                        sleep(5)
                    }
                }
                
                if (!qgComplete) {
                    println "Check manually: ${SONAR_HOST_URL}/dashboard?id=${SONAR_PROJECT_KEY}"
                    error "Quality Gate check timed out after ${maxAttempts} attempts"
                }
            }
        }
    } catch (Exception e) {
        error "Quality Gate check failed: ${e.message}"
    }
}

void installNode() {
    try {
        println "📦 Setting up Node.js 22.22.2..."
        println ""
        
        sh '''#!/bin/bash
            set -e

            echo "Downloading Node.js 22.22.2..."
            
            # Download Node.js 22.22.2
            curl -L -o node-v22.22.2-linux-x64.tar.xz https://nodejs.org/dist/v22.22.2/node-v22.22.2-linux-x64.tar.xz
            
            # Extract using tar
            tar -xf node-v22.22.2-linux-x64.tar.xz
            
            # Add node folder to PATH
            export PATH=$PWD/node-v22.22.2-linux-x64/bin:$PATH
            
            # Verify installation
            echo "✅ Node.js 22.22.2 installed successfully!"
            echo "Node version: $(node --version)"
            echo "NPM version: $(npm --version)"
            
            # Cleanup
            rm -f node-v22.22.2-linux-x64.tar.xz
        '''
        
        println "✅ Node.js 22.22.2 installation completed"
    } catch (Exception e) {
        error "Node.js installation failed: ${e.message}"
    }
}

void generateCoverageReport() {
    try {
        println ""
        println "═══════════════════════════════════════════════════════════════"
        println "  GENERATING CODE COVERAGE REPORT"
        println "═══════════════════════════════════════════════════════════════"
        println ""

        sh '''#!/bin/bash
            set -e
            
            COVERAGE_FILE="coverage/coverage-summary.json"
            
            echo ""
            echo "📊 Code Coverage Analysis Report"
            echo "═══════════════════════════════════════════════════════════════════"
            echo ""
            
            # Validate file exists
            if [ ! -f "$COVERAGE_FILE" ]; then
                echo "❌ Error: Coverage report not found at $COVERAGE_FILE"
                exit 1
            fi
            
            echo "Coverage Metrics Summary (Threshold: ${COVERAGE_THRESHOLD}%):"
            echo "───────────────────────────────────────────────────────────────────"
            echo ""
            
            # Parse JSON and calculate percentages for all keys in total object
            # The script handles any number of metrics with any names
            # Each metric MUST have: total, covered, skipped, and pct properties
            # Use process substitution to avoid subshell, allowing proper variable state tracking
            while IFS=: read -r metric total covered; do
                if [ "$total" -gt 0 ]; then
                    percentage=$((covered * 100 / total))
                else
                    percentage=0
                fi
                
                # Color code and check threshold
                if [ "$percentage" -ge "$COVERAGE_THRESHOLD" ]; then
                    status="✅ PASS"
                else
                    status="❌ FAIL"
                fi
                
                printf "  %s %-20s %4d/%4d = %3d%%\n" "$status" "$metric:" "$covered" "$total" "$percentage"
                
                # Store failed metric names in workspace
                if [ "$percentage" -lt "$COVERAGE_THRESHOLD" ]; then
                    echo "$metric" >> "${WORKSPACE}/failed_metrics.txt" 2>/dev/null || true
                fi
            done < <(jq -r '.total | to_entries[] | 
              select(.value | type == "object" and has("total") and has("covered") and has("skipped") and has("pct")) |  
              "\\(.key):\\(.value.total):\\(.value.covered)"' "$COVERAGE_FILE")
            
            echo ""
            echo "───────────────────────────────────────────────────────────────────"
            
            # Calculate overall coverage
            total_statements=$(jq '.total.statements.total' "$COVERAGE_FILE")
            total_covered=$(jq '.total.statements.covered' "$COVERAGE_FILE")
            
            if [ "$total_statements" -gt 0 ]; then
                overall_percentage=$((total_covered * 100 / total_statements))
            else
                overall_percentage=0
            fi
            
            echo ""
            echo "📈 Overall Coverage: $overall_percentage% ($total_covered/$total_statements statements)"
            echo ""
            echo "═══════════════════════════════════════════════════════════════════"
            
            # Check if any metrics failed (check workspace file)
            if [ -f "${WORKSPACE}/failed_metrics.txt" ] && [ -s "${WORKSPACE}/failed_metrics.txt" ]; then
                echo "❌ COVERAGE GATE FAILED"
                echo ""
                echo "The following metrics are below ${COVERAGE_THRESHOLD}% threshold:"
                while IFS= read -r metric; do
                    echo "   • $metric"
                done < "${WORKSPACE}/failed_metrics.txt"
                echo ""
                rm -f "${WORKSPACE}/failed_metrics.txt"
                exit 1
            else
                echo "✅ COVERAGE GATE PASSED"
                echo "All metrics meet the ${COVERAGE_THRESHOLD}% threshold"
                echo ""
                rm -f "${WORKSPACE}/failed_metrics.txt"
            fi
        '''
        
        println "✅ Coverage report generation and gate check completed successfully"
    } catch (Exception e) {
        error "Coverage report generation failed: ${e.message}"
    }
}
