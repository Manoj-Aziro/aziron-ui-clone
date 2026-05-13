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
        string(name: 'ENVIRONMENT', defaultValue: 'qa', trim: true, description: 'Target environment (dev, qa, stg)')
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
        GIT_BRANCH = "${params.BRANCH_NAME}"
        HOST_IP = sh(script: 'ip route get 1 | awk \'{print $7}\'', returnStdout: true).trim()
        BUILD_TIMESTAMP = sh(script: "date -u +%Y%m%d_%H%M%S", returnStdout: true).trim()
        
        // Configuration
        ENVIRONMENT = "${params.ENVIRONMENT}"

        // SonarQube configuration
        SONAR_HOST_URL = "http://${HOST_IP}:9000"
        SONAR_PROJECT_KEY = "Aziron-UI"
        SONAR_PROJECT_NAME = "Aziron UI"
        SONAR_TOKEN = credentials('sonarqube-token')
        SONAR_QUALITY_GATE = "Aziron-UI-QG"

        // Repository configuration
        GIT_REPO_URL = "https://github.com/MsysTechnologiesllc/aziron-ui.git"
        GIT_REPO_OWNER = "MsysTechnologiesllc"
        GIT_REPO_NAME = "aziron-ui"
        GITHUB_API_TOKEN = credentials('github-api-token')

        // Docker configuration
        AZIRON_UI_IMAGE_NAME = "aziron-ui"
        CONTAINER_NAME = "aziron-ui"
	
	    COVERAGE_THRESHOLD=-1
    }

    stages {
        stage('📥 Checkout') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    checkoutSourceCode()
                    
                    def gitCommitFull = sh(
                        script: "git rev-parse HEAD",
                        returnStdout: true
                    ).trim()
                    
                    def gitCommitShort = sh(
                        script: "git rev-parse --short HEAD",
                        returnStdout: true
                    ).trim()
        
                    echo "DEBUG git commit full: '${gitCommitFull}'"
                    echo "DEBUG git commit short: '${gitCommitShort}'"
        
                    // GitHub API requires FULL commit hash (40 chars)
                    env.GIT_COMMIT = gitCommitFull
                    env.GIT_COMMIT_SHORT = gitCommitShort
                    env.VERSION = "${env.ENVIRONMENT}-${env.BUILD_NUMBER}-${gitCommitShort}"
        
                    echo "Version: ${env.VERSION}"
                    sendGitHubStatus('01-Checkout', 'success', 'Checkout passed')
                }
            }
        }
        
        stage('🏗️ Initialize') {
            agent { label "${AGENT_LABEL}" }
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    script {
                        sendGitHubStatus('02-Initialize', 'pending', 'Running Initialize...')
                        initializePipeline()
                        sendGitHubStatus('02-Initialize', 'success', 'Initialize passed')
                    }
                }
            }
        }

        stage('� Install Node 22.22.2') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('03-Install-Node', 'pending', 'Running Install Node 22.22.2...')
                    installNode()
                    sendGitHubStatus('03-Install-Node', 'success', 'Install Node 22.22.2 passed')
                }
            }
        }

        stage('✅ Validate Environment') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('04-Validate-Env', 'pending', 'Running Validate Environment...')
                    validateEnvironment()
                    sendGitHubStatus('04-Validate-Env', 'success', 'Validate Environment passed')
                }
            }
        }

        stage('🧹 Cleanup') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('05-Cleanup', 'pending', 'Running Cleanup...')
                    cleanupPreviousDeployment()
                    sendGitHubStatus('05-Cleanup', 'success', 'Cleanup passed')
                }
            }
        }

        stage('🏗️ Build Image') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('06-Build-Image', 'pending', 'Running Build Image...')
                    buildDockerImages()
                    sendGitHubStatus('06-Build-Image', 'success', 'Build Image passed')
                }
            }
        }

        stage('🚀 Deploy Aziron UI') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('07-Deploy-UI', 'pending', 'Running Deploy Aziron UI...')
                    deployServices()
                    sendGitHubStatus('07-Deploy-UI', 'success', 'Deploy Aziron UI passed')
                }
            }
        }

        stage('✅ Validate Deployment') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('08-Validate-Deploy', 'pending', 'Running Validate Deployment...')
                    validateDeployment()
                    sendGitHubStatus('08-Validate-Deploy', 'success', 'Validate Deployment passed')
                }
            }
        }

        stage('Run Unit Tests') {
            agent { label "${AGENT_LABEL}" }
            when {
                expression { env.ENVIRONMENT == 'qa' }
            }
            steps {
                timeout(time: 40, unit: 'MINUTES') {
                    script {
                        sendGitHubStatus('09-Unit-Tests', 'pending', 'Running Unit Tests...')
                        runUnitTests()
                        sendGitHubStatus('09-Unit-Tests', 'success', 'Unit Tests passed')
                    }
                }
            }
        }
        
        // stage('Run E2E Tests') {
        //     agent { label "${AGENT_LABEL}" }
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

        stage('� Generate Coverage Report') {
            agent { label "${AGENT_LABEL}" }
            when {
                expression { env.ENVIRONMENT == 'qa' }
            }
            steps {
                script {
                    sendGitHubStatus('10-Coverage', 'pending', 'Running Generate Coverage Report...')
                    generateCoverageReport()
                    sendGitHubStatus('10-Coverage', 'success', 'Coverage Report generated')
                }
            }
        }

        stage('�🔍 SonarQube Analysis') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('11-SonarQube', 'pending', 'Running SonarQube Analysis...')
                    runSonarQubeAnalysis()
                    sendGitHubStatus('11-SonarQube', 'success', 'SonarQube Analysis passed')
                }
            }
        }

        stage('⚙️  Setup Quality Gate') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('12-Setup-QG', 'pending', 'Running Setup Quality Gate...')
                    setupQualityGate()
                    sendGitHubStatus('12-Setup-QG', 'success', 'Quality Gate setup completed')
                }
            }
        }

        stage('✋ Quality Gate') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('13-Quality-Gate-Check', 'pending', 'Running Quality Gate check...')
                    checkQualityGate()
                    sendGitHubStatus('13-Quality-Gate-Check', 'success', 'Quality Gate check passed')
                }
            }
        }

        stage('�📋 Summary') {
            agent { label "${AGENT_LABEL}" }
            steps {
                script {
                    sendGitHubStatus('14-Summary', 'pending', 'Running Summary...')
                    displayDeploymentInfo()
                    sendGitHubStatus('14-Summary', 'success', 'Summary passed')
                }
            }
        }
    }

    post {
        success {
            node("${AGENT_LABEL}") {
                script {
                    echo """
                    ✅ Pipeline execution successful
                    Build: #${BUILD_NUMBER} | Environment: ${ENVIRONMENT}
                    Deployed: http://${HOST_IP}:81
                    """
                }
            }
        }

        failure {
            node("${AGENT_LABEL}") {
                script {
                    sh '''#!/bin/bash
                        set +e
                        echo "❌ Pipeline failed - performing cleanup..."
                        docker stop "${CONTAINER_NAME}" 2>/dev/null || true
                        docker network disconnect -f "${DOCKER_NETWORK}" "${CONTAINER_NAME}" 2>/dev/null || true
                        echo "Cleanup completed"
                        
                        echo """
                        ❌ Pipeline execution failed
                        Build: #${BUILD_NUMBER} | Branch: ${GIT_BRANCH}
                        Check logs: ${BUILD_URL}console
                        """
                    '''
                }
            }
        }


        always {
            node("${AGENT_LABEL}") {
                // Archive test results as build artifacts
                archiveArtifacts artifacts: 'unit-test-results.txt, unit-test-report.txt', 
                                  allowEmptyArchive: true,
                                  onlyIfSuccessful: false
                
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
        def commitSha = env.GIT_COMMIT

        println "📝 Sending GitHub status for ${context}: state=${state}, commit=${commitSha.substring(0, 7)}"
        
        withCredentials([string(credentialsId: 'github-api-token', variable: 'GH_TOKEN')]) {
            def payload = """
            {
                "state": "${state}",
                "description": "${description}",
                "context": "${context}",
                "target_url": "${BUILD_URL}"
            }
            """
            
            def response = sh(
                script: """
                    curl -s -w "\\n%{http_code}" -X POST \\
                    -H "Authorization: token \${GH_TOKEN}" \\
                    -H "Accept: application/vnd.github.v3+json" \\
                    "https://api.github.com/repos/${GIT_REPO_OWNER}/${GIT_REPO_NAME}/statuses/${commitSha}" \\
                    -d '${payload}'
                """,
                returnStdout: true
            ).trim()
            
            def lines = response.split('\n')
            def httpCode = lines[-1]
            def body = lines[0..-2].join('\n')
            
            if (httpCode == '201' || httpCode == '200') {
                println "✅ GitHub status sent: ${context} -> ${state}"
            } else {
                println "⚠️  GitHub API response (${httpCode}): ${body}"
            }
        }
    } catch (Exception e) {
        error "⚠️  Failed to send GitHub status: ${e.message}"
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

        withCredentials([string(credentialsId: 'github-api-token', variable: 'GH_TOKEN')]) {
            checkout([
                $class: 'GitSCM',
                branches: [[name: "*/${GIT_BRANCH}"]],
                userRemoteConfigs: [[
                    url: GIT_REPO_URL.replace('https://', "https://oauth2:${GH_TOKEN}@"),
                    credentialsId: 'github-api-token'
                ]]
            ])
        }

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
        sh '''
            echo "Docker version:"
            docker --version || exit 1

            echo ""
            echo "Docker Compose version:"
            docker compose --version || exit 1
            
            echo ""
            echo "System resources:"
            echo "Disk available: $(df -h / | tail -1 | awk '{print $4}')"
            echo "Memory available: $(free -h | grep Mem | awk '{print $7}')"
            
            echo ""
            echo "Checking required files..."
            [ -f "Dockerfile" ] && echo "✅ Dockerfile found" || exit 1
            [ -f "package.json" ] && echo "✅ package.json found" || exit 1
            
            echo "✅ Environment validation passed"
        '''
    } catch (Exception e) {
        error "Environment validation failed: ${e.message}"
    }
}

void cleanupPreviousDeployment() {
    try {
        sh '''#!/bin/bash
            set +e
            echo "🧹 Cleaning up previous deployments..."
            
            echo "Cleaning up port-based containers..."

            PORTS="81"

            for PORT in $PORTS; do
                CONTAINER_ID=$(docker ps -a --format '{{.ID}}' --filter "publish=${PORT}" 2>/dev/null | head -1)
                if [ ! -z "$CONTAINER_ID" ]; then
                    CONTAINER_NAME=$(docker inspect ${CONTAINER_ID} --format='{{.Name}}' 2>/dev/null | sed 's|^/||')
                    echo "  Found container on port ${PORT}: ${CONTAINER_NAME}"

                    docker stop ${CONTAINER_ID} 2>/dev/null || true
                    docker network disconnect -f ${DOCKER_NETWORK} ${CONTAINER_ID} 2>/dev/null || true
                    sleep 1
                    docker rm -f ${CONTAINER_ID} 2>/dev/null || true
                    echo "  ✓ Removed container using port ${PORT}"
                fi
            done

            sleep 2
            
            docker images --format "{{.Repository}}:{{.Tag}}" | grep "^${AZIRON_UI_IMAGE_NAME}" | xargs -r docker rmi -f
        
            # Display cleanup status
            echo ""
            echo "📊 Cleanup status:"
            docker ps | grep ${AZIRON_UI_IMAGE_NAME} || echo "✅ Container removed"
            docker images | grep ${AZIRON_UI_IMAGE_NAME} || echo "✅ Images removed"
            
            echo "✅ Cleanup completed"
        '''
    } catch (Exception e) {
        error "Cleanup failed: ${e.message}"
    }
}

void buildDockerImages() {
    try {
        sh '''#!/bin/bash
            set -e
            
            # Change server_name
            sed -i "s/server_name stg01.aziro.com 172.30.36.100 localhost _;/server_name localhost _;/" nginx/default.conf
            
            # Replace hardcoded IP with environment variable
            sed -i "s|proxy_pass http://172.30.36.100:8080;|proxy_pass http://${HOST_IP}:8080;|" nginx/default.conf
            
            # Verify changes
            echo "✅ nginx config updated:"
            grep "server_name" nginx/default.conf
            grep "proxy_pass" nginx/default.conf
            
            echo "🏗️ Building Docker image..."
            
            docker network create "${DOCKER_NETWORK}" 2>/dev/null || echo "Network already exists"
            
            echo "[*] Building Aziron UI Image..."
            docker build \
                -t "${AZIRON_UI_IMAGE_NAME}:latest" \
                -t "${AZIRON_UI_IMAGE_NAME}:${VERSION}" \
                -f Dockerfile \
                --no-cache .
            echo "✅ Aziron UI image built (locally)"
            
            # Display
            echo ""
            echo "📋 Built Images:"
            docker images | grep -E "(${AZIRON_UI_IMAGE_NAME})"
            
            echo ""
            echo "✓ Docker image build completed"
        '''
    } catch (Exception e) {
        error "Docker image build failed: ${e.message}"
    }
}

void deployServices() {
    try {
        sh '''#!/bin/bash
            set -e
            echo "🚀 Deploying Aziron UI"

            docker run -d \
                  --name ${AZIRON_UI_IMAGE_NAME} \
                  --restart unless-stopped \
                  --network ${DOCKER_NETWORK} \
                  -p 81:80 \
                  -e NODE_ENV=${ENVIRONMENT} \
                  -e VITE_API_URL=http://localhost:8080 \
                  -e VITE_MICROSOFT_CLIENT_ID=${AZURE_CLIENT_ID} \
                  -e VITE_MICROSOFT_TENANT_ID=${AZURE_TENANT_ID} \
                  --health-cmd='wget --no-verbose --tries=1 --spider http://localhost/health' \
                  --health-interval=30s \
                  --health-timeout=10s \
                  --health-retries=3 \
                  --health-start-period=10s \
                  ${AZIRON_UI_IMAGE_NAME}:latest || true
            
            sleep 30
            echo "✅ Container deployed"
            echo ""
            echo "[*] Container Status:"
            docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep -E "${AZIRON_UI_IMAGE_NAME}"
        '''
    } catch (Exception e) {
        error "Service deployment failed: ${e.message}"
    }
}

void validateDeployment() {
    try {
        sh '''#!/bin/bash
            set -e
            echo "✅ Validating deployment..."
            
            # Check service status
            echo ""
            echo "🔍 Container Status Check:"
            echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
            
            # Define required containers
            REQUIRED_CONTAINERS=("aziron-ui")
            
            # Display full container list
            echo ""
            echo "📋 All Running Containers:"
            docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Image}}" | grep -E "(aziron-ui)" || echo "   No containers found"
            
            # Check each required container
            echo ""
            echo "🔎 Detailed Container Verification:"
            FAILED_CONTAINERS=()
            
            for container in "${REQUIRED_CONTAINERS[@]}"; do
                if docker ps --filter "name=^${container}$" -q >/dev/null 2>&1; then
                    STATUS=$(docker ps --filter "name=^${container}$" --format "{{.Status}}")
                    IMAGE=$(docker ps --filter "name=^${container}$" --format "{{.Image}}")
                    PORTS=$(docker ps --filter "name=^${container}$" --format "{{.Ports}}")
                    
                    echo "   ✅ $container"
                    echo "      Image:   $IMAGE"
                    echo "      Status:  $STATUS"
                    echo "      Ports:   $PORTS"
                else
                    echo "   ❌ $container - NOT RUNNING"
                    FAILED_CONTAINERS+=("$container")
                fi
            done
            
            # Summary
            echo ""
            if [ ${#FAILED_CONTAINERS[@]} -eq 0 ]; then
                echo "✅ All required containers are running and healthy"
                echo ""
                echo "🎯 Service Endpoints:"
                echo "   • Aziron UI:                 http://${HOST_IP}:81"
            else
                echo "❌ Failed Containers: ${FAILED_CONTAINERS[*]}"
                echo "   Please check the deployment and restart missing containers"
                exit 1
            fi
            
            echo ""
            echo "✅ Validation completed"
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
        error "Warning: Could not display deployment info: ${e.message}"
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
            
            # Install dependencies and run tests with UI
            # Using Node 22 for engine compatibility (chevrotain requires >=22)
            # --legacy-peer-deps handles deprecated peer dependencies
            npm install --legacy-peer-deps

            npm i -D @vitest/ui

            # npm run test:unit:ui runs vitest with UI and captures output
            # npm run test:unit:ui 2>&1 | tee unit-test-results.txt
            npm run test:unit:ui 2>&1 | tee unit-test-results.txt

            npm run test:unit:coverage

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
            npm install --legacy-peer-deps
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
        println "  CHECKING UNIT TESTS (Threshold: 80%)"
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
                
                # Condition: Pass Rate >= 80%
                THRESHOLD=80
                echo "🎯 Gate Condition: Unit Test Pass Rate >= ${THRESHOLD}%"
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
  Threshold: ${THRESHOLD}%
  Actual:    ${PASS_RATE}%

EOF
                
                if [ "$PASS_RATE" -ge "$THRESHOLD" ]; then
                    echo "✅ SUCCESS - Unit Test PASSED"
                    echo "   Pass Rate: ${PASS_RATE}% >= ${THRESHOLD}%"
                    echo "   Status: PASSED" >> unit-test-report.txt
                    echo ""
                else
                    echo "❌ FAILED - Unit Test Coverage Gate FAILED"
                    echo "   Pass Rate: ${PASS_RATE}% < ${THRESHOLD}%"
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
        error "⚠️  SonarQube analysis failed: ${e.message}"
    }
}

void setupQualityGate() {
    try {
        println "⚙️  Setting up SonarQube Quality Gate with 80% coverage threshold..."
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
            println "Adding standard coverage condition (LT 80%)..."
            sh """
                curl -s -X POST -u "${SONAR_TOKEN_CRED}": \\
                "${SONAR_HOST_URL}/api/qualitygates/create_condition" \\
                -d "gateName=${SONAR_QUALITY_GATE}" \\
                -d "metric=coverage" \\
                -d "op=LT" \\
                -d "error=80" || echo "Coverage condition creation failed"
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
                    error "⚠️  Quality Gate check timed out after ${maxAttempts} attempts"
                }
            }
        }
    } catch (Exception e) {
        error "⚠️  Quality Gate check failed: ${e.message}"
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
        error "⚠️  Node.js installation warning: ${e.message}"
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
            FAILED_METRICS=false
            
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
            jq -r '.total | to_entries[] | 
              select(.value | type == "object" and has("total") and has("covered") and has("skipped") and has("pct")) |  
              "\\(.key):\\(.value.total):\\(.value.covered)"' "$COVERAGE_FILE" | while IFS=: read -r metric total covered; do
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
                    FAILED_METRICS=true
                fi
                
                printf "  %s %-20s %4d/%4d = %3d%%\n" "$status" "$metric:" "$covered" "$total" "$percentage"
                
                # Store failed metric names
                if [ "$percentage" -lt "$COVERAGE_THRESHOLD" ]; then
                    echo "$metric" >> /tmp/failed_metrics.txt 2>/dev/null || true
                fi
            done
            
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
            
            # Check if any metrics failed
            if [ -f /tmp/failed_metrics.txt ] && [ -s /tmp/failed_metrics.txt ]; then
                echo "❌ COVERAGE GATE FAILED"
                echo ""
                echo "The following metrics are below ${COVERAGE_THRESHOLD}% threshold:"
                while IFS= read -r metric; do
                    echo "   • $metric"
                done < /tmp/failed_metrics.txt
                echo ""
                rm -f /tmp/failed_metrics.txt
                exit 1
            else
                echo "✅ COVERAGE GATE PASSED"
                echo "All metrics meet the ${COVERAGE_THRESHOLD}% threshold"
                echo ""
                rm -f /tmp/failed_metrics.txt
            fi
        '''
        
        println "✅ Coverage report generation and gate check completed successfully"
    } catch (Exception e) {
        error "Coverage report generation failed: ${e.message}"
    }
}
